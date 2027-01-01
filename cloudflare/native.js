import app from '../dist/server/index.js';
import { handleCmsLogin, isCmsSameOrigin, readCmsSession } from '../server/cms-login.js';
import { handleCmsAccounts } from '../server/cms-accounts-page.js';

const primary = 'https://thegioilamsong.vn';
const privateHeaders = { 'Cache-Control':'private, no-store', 'X-Robots-Tag':'noindex' };
const admin = new Set(['/admin','/admin/','/cms','/cms/','/cms/index.html']);

function media(kv) {
  async function get(id) {
    const { value, metadata } = await kv.getWithMetadata(id,'arrayBuffer');
    return value && { body:value, size:value.byteLength, httpMetadata:metadata };
  }
  return { get, head:get, put:(id,bytes,options)=>kv.put(id,bytes,{metadata:options.httpMetadata}) };
}

async function serve(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const read = ['GET','HEAD'].includes(request.method);
  const cms = /^\/(admin|cms|api\/cms)(\/|$)/.test(path);
  const preview = url.searchParams.has('cms-preview');
  const secondary = url.hostname.endsWith('.workers.dev');
  if (url.hostname === 'www.thegioilamsong.vn' || url.protocol !== 'https:' ||
      (secondary && (cms || preview) && !env.STAGING)) {
    return Response.redirect(primary + path + url.search, 308);
  }
  const headers = new Headers(request.headers);
  headers.delete('oai-authenticated-user-id');
  headers.delete('oai-authenticated-user-email');
  if (!read && !isCmsSameOrigin(headers,url)) return new Response(null,{status:403,headers:privateHeaders});
  const db = {prepare:sql=>env.DB.prepare(sql.replaceAll('cms_private.accounts','cms_accounts'))};
  const needsAuth = cms || preview || (path.startsWith('/media/') && headers.has('cookie'));
  const owner = needsAuth ? await env.DB.prepare('SELECT * FROM owner_config WHERE id=1').first() : null;
  const password = env.SESSION_KEY;
  const session = owner ? await readCmsSession(headers,password,db) : null;
  if (['/admin/login','/admin/logout','/admin/accounts'].includes(path)) {
    if (!owner || !password) return new Response(null,{status:503,headers:privateHeaders});
    const res = {
      writeHead(status, h){this.init={status,headers:h};},
      end(body){this.response=new Response(read && request.method==='HEAD' ? null : body,this.init);}
    };
    if (path === '/admin/accounts') await handleCmsAccounts(request,res,url,headers,{db,session,ownerUsername:owner.username});
    else await handleCmsLogin(request,res,url,headers,{username:owner.username,password,session,db,owner});
    return res.response;
  }
  if (admin.has(path) && !session) return new Response(null,{status:303,headers:{...privateHeaders,Location:'/admin/login'}});
  if (path.startsWith('/api/cms') && !session) return Response.json({message:'Vui lòng đăng nhập tại /admin.'},{status:401,headers:privateHeaders});
  if (session) {
    headers.set('oai-authenticated-user-id',session.id || 'fvn-vercel-owner');
    headers.set('oai-authenticated-user-email',session.role==='owner' ? owner.email : session.username+'@fvn.local');
  }
  const response = await app.fetch(new Request(request,{headers}),{
    DB:db, CMS_MEDIA:media(env.MEDIA), SEO_ORIGIN:primary,
    CMS_ADMIN_EMAIL:owner?.email, CMS_SESSION_ROLE:session?.role
  });
  if (cms || preview || session || secondary) {
    const copy = new Response(response.body,response);
    if (cms || preview || session) for(const [key,value] of Object.entries(privateHeaders)) copy.headers.set(key,value);
    if (secondary) copy.headers.set('X-Robots-Tag','noindex');
    return copy;
  }
  return response;
}

export default {async fetch(request,env){
  try {return await serve(request,env);}
  catch(error){console.error(error.name);return new Response('Dịch vụ tạm thời gián đoạn.',{status:503,headers:privateHeaders});}
}};
