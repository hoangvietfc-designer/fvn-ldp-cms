import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './legacy-proxy.js';

const base = 'https://thegioilamsong.vn';
const origin = 'https://fvn-ldp-cms.vercel.app';
const cookie = 'fvn_cms_session=sample';
const request = (path, init) => worker.fetch(new Request(base + path, init), {}, {});

test('CMS and previews bypass public storage and only forward the CMS cookie', async t => {
  t.mock.method(globalThis, 'fetch', (url, init) => {
    assert.equal(init.headers.get('cookie'), cookie);
    assert.equal(init.cache, 'no-store');
    return new Response('ok');
  });
  for (const path of ['/cms/', '/admin/accounts','/cms-login.css','/cms/article-editor.js','/api/cms/dealer-requests?page=2','/?cms-preview=home%2Flanding','/media/'+'a'.repeat(36)]) {
    const res = await request(path, {headers: {cookie: 'unrelated=abc; '+cookie}});
    assert.equal(res.headers.get('cache-control'),'private, no-store');
    assert.equal(await res.text(),'ok');
  }
});

test('same-origin form, cookie and redirect stay on primary domain', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, origin+'/admin/login');
    assert.equal(init.headers.get('origin'),origin);
    assert.equal(await new Response(init.body).text(),'example');
    return new Response(null,{status:303,headers:{Location:origin+'/admin','Set-Cookie':cookie+'; Secure; HttpOnly; Path=/'}});
  });
  for (const headers of [{},{origin:'https://example.org'},{origin:base,'sec-fetch-site':'cross-site'}]) {
    assert.equal((await request('/admin/login',{method:'POST',headers})).status,403);
  }
  assert.equal(mock.mock.callCount(),0);
  const res=await request('/admin/login',{method:'POST',headers:{origin:base},body:'example'});
  assert.equal(res.headers.get('location'),base+'/admin');
  assert.ok(res.headers.get('set-cookie').startsWith(cookie));
});
