// Run after npm run build. No production database is needed.
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';

async function render(path, id, data) {
  const results = [{ id, published: JSON.stringify(data) }];
  const env = { DB: { prepare: () => ({ all: async () => ({ results }) }) } };
  const response = await worker.fetch(new Request('https://localhost' + path), env);
  assert.equal(response.status, 200);
  return response.text();
}

const product = data => render('/san-pham/tomato.html', 'product/tomato', data);
const empty = await product({ specs: [] });
assert.match(empty, /class="spec-request"/);
assert.match(empty, /class="catalog-comparison catalog-dimensions"/);
assert.match(empty, /<th scope="col">Độ dày<\/th>/);
const extra = await product({specColumns:[{label:'Khổ & dài'}], specs:[{code:'A',size:'',thickness:'',cells:[{value:'<test>'}]}]});
assert.match(extra, /Khổ &amp; dài/);
assert.match(extra, /&lt;test&gt;/);
const filled = await product({ specs: [{ code: 'TEST-01', size: '123 mm', thickness: '0.5 mm' }] });
assert.match(filled, /TEST-01<\/th><td>123 mm<\/td><td>0.5 mm/);
assert.doesNotMatch(filled, /class="spec-request"/);

const home = data => render('/', 'home/landing', data);
const previous = { image: '/assets/hero-nha-pho.webp' };
assert.match(await home(previous), /fvn-hien.webp/);
assert.doesNotMatch(await home({ ...previous, _presentationVersion: 1 }), /fvn-hien.webp/);
assert.match(await home({ image: '/assets/custom-example.webp' }), /custom-example.webp/);

const figures = await home({});
assert.equal((figures.match(/class="value-number"/g) || []).length, 4);
assert.match(figures, /20\+<\/span> năm/);
assert.match(figures, /4<\/span> màu sắc/);
const custom = await home({ values: [{ heading: 'Xưởng FVN', body: 'Chống nước, chống cháy lan, chống mối mọt.' }] });
assert.match(custom, /<dt>Xưởng FVN<\/dt>/);
console.log('Presentation checks passed');
