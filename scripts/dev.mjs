import { createServer } from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import './build.mjs';

const { default: worker } = await import('../dist/server/index.js');
const db = new DatabaseSync(':memory:');
for (const file of (await readdir('drizzle')).filter(name => name.endsWith('.sql')).sort()) {
  db.exec(await readFile(`drizzle/${file}`, 'utf8'));
}

const media = new Map();
const previewEmail = 'cms-preview@fvn.test';

const env = {
  DB: {
    prepare(sql) {
      const statement = db.prepare(sql);
      function query(args) {
        return {
          run: async () => ({ meta: { changes: Number(statement.run(...args).changes) } }),
          all: async () => ({ results: statement.all(...args) }),
          first: async () => statement.get(...args) ?? null,
        };
      }
      return { ...query([]), bind: (...args) => query(args) };
    },
  },
  CMS_ADMIN_EMAIL: previewEmail,
  CMS_MEDIA: {
    async put(id, body, { httpMetadata }) {
      media.set(id, { body: body.slice(), size: body.byteLength, httpMetadata });
    },
    async get(id) { return media.get(id); },
    async head(id) { return media.get(id); },
  },
};

const args = process.argv.slice(2);
const portOption = args.indexOf('--port');
const port = Number(process.env.PORT || (portOption >= 0 ? args[portOption + 1] : 4173));

const server = createServer(async (incoming, outgoing) => {
  const method = incoming.method;
  // The local preview uses an example owner so the CMS can be exercised offline.
  const headers = new Headers(incoming.headers);
  headers.set('oai-authenticated-user-id', 'fvn-local-owner');
  headers.set('oai-authenticated-user-email', previewEmail);
  const init = { method, headers };
  if (method !== 'GET' && method !== 'HEAD') {
    init.body = Readable.toWeb(incoming);
    init.duplex = 'half';
  }
  try {
    const request = new Request(new URL(incoming.url, `http://${incoming.headers.host}`), init);
    const response = await worker.fetch(request, env);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    outgoing.writeHead(500).end();
  }
});
server.listen(port, '0.0.0.0', () => console.log(`Local: http://127.0.0.1:${port}/`));
