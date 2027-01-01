import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

const files = (await readdir('public', { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => path.join(entry.parentPath, entry.name))
  .sort();

const assets = Object.fromEntries(await Promise.all(files.map(async (file) => {
  const route = '/' + path.relative('public', file).split(path.sep).join('/');
  const bytes = await readFile(file);
  const type = types[path.extname(file)];
  if (!type) throw new Error(`Missing MIME type for ${file}`);
  return [route, { type, content: bytes.toString('base64') }];
})));

const articleEditor = await build({
  entryPoints: ['src/cms-article-editor.js'], bundle: true, format: 'esm',
  target: 'es2022', minify: true, legalComments: 'eof', write: false,
});
assets['/cms/article-editor.js'] = { type: types['.js'], content: Buffer.from(articleEditor.outputFiles[0].contents).toString('base64') };

const [seed, schema, cms, access, publicCms, richText, seo, worker] = await Promise.all(
  ['cms-seed.json', 'cms-schema.json', 'cms.js', 'cms-access.js', 'cms-public.js', 'cms-rich-text.js', 'seo.js', 'index.js'].map(file => readFile('worker/' + file, 'utf8')),
);
const data = JSON.stringify(JSON.parse(seed));
const kinds = JSON.stringify(JSON.parse(schema));
await mkdir('dist/server', { recursive: true });
// Keep HTML templates out of Vercel's static output so the worker can render CMS data.
await mkdir('dist/vercel-static', { recursive: true });
await copyFile('public/style.css', 'dist/vercel-static/style.css');
await mkdir('dist/.openai', { recursive: true });
await copyFile('.openai/hosting.json', 'dist/.openai/hosting.json');
const source = `import { normalizeArticleHtml } from './src/article-html.js';\nconst assetIndex = ${JSON.stringify(assets)};\nconst cmsSeed = ${data};\nconst cmsKinds = ${kinds};\n\n${cms}\n\n${access}\n\n${publicCms}\n\n${richText}\n\n${seo}\n\n${worker}`;
const workerBundle = await build({
  stdin: { contents: source, resolveDir: process.cwd(), sourcefile: 'fvn-worker.js' },
  bundle: true, format: 'esm', target: 'es2022', write: false,
});
await writeFile('dist/server/index.js', workerBundle.outputFiles[0].contents);
if (process.env.VERCEL_ENV === 'production' && process.env.FVN_MIGRATION_KEY) await import('./snapshot.mjs');
