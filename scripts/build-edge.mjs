import './build.mjs';
import { build } from 'esbuild';
await build({entryPoints:['cloudflare/native.js'],outfile:'dist/edge.mjs',bundle:true,format:'esm',
  platform:'node',target:'es2022',minify:true,external:['node:*'],define:{'process.env.NODE_ENV':'"production"'}});
