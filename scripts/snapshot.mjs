import pg from 'pg';
import { randomBytes, scryptSync, createHash } from 'node:crypto';

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: {rejectUnauthorized:false} });
async function send(path,body,headers={}) {
  const response=await fetch('https://fvn-native-v1.fvn-lamsong.workers.dev/'+path,{
    method:'POST',redirect:'error',headers:{Authorization:process.env.FVN_MIGRATION_KEY,...headers},body
  });
  if(!response.ok) throw Error('Import status '+response.status);
  return response.text();
}
await client.connect();
try {
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const data={};
  for(const name of ['cms_entries','cms_editor_invites','dealer_requests','cms_private.accounts']){
    data[name.replace('cms_private.','cms_')]=(await client.query('SELECT * FROM '+name)).rows;
  }
  const salt=randomBytes(32).toString('hex');
  const verifier=scryptSync(process.env.CMS_ADMIN_PASSWORD,salt,64,{N:32768,r:8,p:1,maxmem:67108864}).toString('hex');
  data.owner_config=[{id:1,username:process.env.CMS_ADMIN_USER,email:process.env.CMS_ADMIN_EMAIL,salt,verifier}];
  data.media_manifest=[];
  for(const {id} of (await client.query('SELECT id FROM cms_media')).rows){
    const {body,content_type}=(await client.query('SELECT body,content_type FROM cms_media WHERE id=$1',[id])).rows[0];
    const sha=createHash('sha256').update(body).digest('hex');
    if(await send('image/'+id,body,{'Content-Type':content_type,Digest:sha})!==sha) throw Error('Image transfer');
    data.media_manifest.push({id,sha,size:body.length});
  }
  await client.query('COMMIT');
  await send('snapshot',JSON.stringify(data),{'Content-Type':'application/json'});
  console.log('Snapshot complete',Object.entries(data).map(([k,v])=>[k,v.length]));
} finally {await client.end()}
