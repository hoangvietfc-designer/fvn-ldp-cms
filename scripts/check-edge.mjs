import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {randomBytes,scryptSync} from 'node:crypto';
import worker from '../dist/edge.mjs';

const sql=new DatabaseSync(':memory:');
sql.exec(readFileSync('cloudflare/schema.sql','utf8'));
const secret=()=>randomBytes(24).toString('hex');
const username='owner',password=secret(),salt=secret();
sql.prepare('INSERT INTO owner_config VALUES (1,?,?,?,?)').run(username,'owner@example.com',salt,
  scryptSync(password,salt,64,{N:32768,r:8,p:1,maxmem:67108864}).toString('hex'));
function prepare(query,args=[]) {
  const stmt=sql.prepare(query);
  return {bind:(...v)=>prepare(query,v),first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})};
}
const env={DB:{prepare},SESSION_KEY:secret()};
const origin='https://thegioilamsong.vn';
let cookie='';
const get=(path,body)=>worker.fetch(new Request(origin+path,{method:body?'POST':'GET',body,headers:{origin,cookie,
  ...(typeof body==='string'?{'Content-Type':'application/json'}:{})}}),env);
assert.equal((await get('/api/cms')).status,401);
const login=await get('/admin/login',new URLSearchParams({username,password}));
assert.equal(login.status,303);
cookie=login.headers.get('Set-Cookie').split(';')[0];
assert.match(login.headers.get('Set-Cookie'),/Secure/);
assert.equal((await get('/admin/accounts')).status,200);
const list=await (await get('/api/cms')).json();
assert.equal(list.role,'owner');
const product=list.records.find(x=>x.id==='product/tomato');
const cover = product.data.swatches[0].image;
product.data.swatches[0].projectPhotos = [
  {image:'/assets/nha-mai-nhat.webp', caption:'Hiên "A"'},
  {image:'/assets/nha-pho-ban-cong.webp', caption:'Ban công'},
];
delete product.data.swatches[1].projectPhotos; // Existing records without galleries.
product.data.specColumns=[{label:'Khối lượng'}];
product.data.specs=[{code:'TEST',size:'',thickness:'0.5 mm',cells:[{value:'1 kg'}]}];
assert.equal((await get('/api/cms',JSON.stringify({...product,action:'publish'}))).status,200);
const page=await (await get('/san-pham/tomato.html')).text();
assert.ok(page.includes('Khối lượng') && page.includes('0.5 mm') && page.includes('1 kg'));
const saved=(await (await get('/api/cms')).json()).records.find(x=>x.id===product.id);
assert.equal(saved.data.swatches[0].image, cover);
assert.deepEqual(saved.data.swatches[0].projectPhotos, product.data.swatches[0].projectPhotos);
assert.deepEqual(saved.data.swatches[1].projectPhotos, []);
assert.ok(page.includes('data-project-photos="[{&quot;image&quot;:&quot;/assets/nha-mai-nhat.webp'));
assert.ok(page.includes('data-project-photos="[]"'));
assert.deepEqual(saved.data.specs,product.data.specs);
assert.deepEqual(saved.data.specColumns,product.data.specColumns);
const doc=list.records.find(x=>x.id==='home/landing');
assert.equal(doc.data.heroText,'off');
assert.ok(!(await (await get('/')).text()).includes('shell introduction'));
doc.data.heroText='on';
doc.data.heroMobile='/assets/nha-mai-nhat.webp';
doc.data.heroSlides[0].mobile='/assets/fvn-hien.webp';
doc.data.headline='Test preview';
const save=await get('/api/cms',JSON.stringify({...doc,action:'save'}));
assert.equal(save.status,200);
const preview=await (await get('/?cms-preview=home%2Flanding')).text();
assert.ok(preview.includes('Test preview'));
assert.equal(preview.split('media="(max-width: 767px)"').length,3);
assert.doesNotMatch(await (await get('/')).text(),/Test preview/);
assert.equal((await get('/admin/logout',new URLSearchParams())).status,303);
console.log('Passed: session, accounts, save, private preview, public isolation and logout');
