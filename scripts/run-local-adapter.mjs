import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

async function loadDotEnv() {
  try {
    const text = await readFile(new URL('../.env', import.meta.url), 'utf8');
    for (const line of text.split('\n')) {
      const match = /^([A-Z_][A-Z0-9_]*)=(.*)$/.exec(line.trim());
      if (match && !(match[1] in process.env)) process.env[match[1]] = match[2];
    }
  } catch {}
}
await loadDotEnv();
process.env.CMS_ADMIN_EMAIL ??= 'owner@fvn.local';
process.env.CMS_ADMIN_USER ??= 'fvn-owner';
process.env.CMS_ADMIN_PASSWORD ??= 'local-test-only';

const { default: handler } = await import('../api/index.js');
const port = Number(process.argv[2] || 4199);
createServer((req, res) => {
  handler(req, res).catch((error) => {
    console.error(error);
    res.writeHead(500).end();
  });
}).listen(port, '127.0.0.1', () => console.log(`Local (adapter Vercel): http://127.0.0.1:${port}/  (user: ${process.env.CMS_ADMIN_USER} / pass: ${process.env.CMS_ADMIN_PASSWORD})`));
