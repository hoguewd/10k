// Cloudflare Worker (with static assets): lets Jamie's and Yazmi's trackers see whether the other's run is done.
// Serves /api/buddy; everything else falls through to the site's files. Needs one KV namespace bound as BUDDY.
// Each record is stored under a hash of the shared code, so only someone who knows the code can read or write it.
// A record holds only: the date, and whether that day's run is none / pending / done.
const NAMES=['jamie','yazmi'];
const STATES=['none','pending','done'];
const reply=(o,status=200)=>new Response(JSON.stringify(o),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
const cleanCode=c=>String(c||'').trim().toLowerCase();
const okCode=c=>c.length>=6&&c.length<=64;
async function slot(code,who){
  const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('gi10k-buddy:'+code));
  return 'p:'+[...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,40)+':'+who;
}
async function buddy(request,env){
  if(!env.BUDDY) return reply({error:'not-set-up'},501);
  if(request.method==='POST'){
    let b; try{ b=await request.json(); }catch(e){ return reply({error:'bad-json'},400); }
    const code=cleanCode(b.code), who=String(b.who||'').toLowerCase();
    if(!okCode(code)||!NAMES.includes(who)) return reply({error:'bad-request'},400);
    if(b.clear===true){ await env.BUDDY.delete(await slot(code,who)); return reply({ok:true}); }
    if(!/^\d{4}-\d{2}-\d{2}$/.test(String(b.date))||!STATES.includes(b.state)) return reply({error:'bad-request'},400);
    await env.BUDDY.put(await slot(code,who),JSON.stringify({date:b.date,state:b.state,at:Date.now()}),{expirationTtl:1209600});
    return reply({ok:true});
  }
  if(request.method==='GET'){
    const code=cleanCode(request.headers.get('x-buddy-code')), who=String(new URL(request.url).searchParams.get('who')||'').toLowerCase();
    if(!okCode(code)||!NAMES.includes(who)) return reply({error:'bad-request'},400);
    const raw=await env.BUDDY.get(await slot(code,who));
    return reply(raw?JSON.parse(raw):{});          // {} means nothing from them yet
  }
  return reply({error:'method'},405);
}

export default {
  async fetch(request,env){
    if(new URL(request.url).pathname==='/api/buddy') return buddy(request,env);
    return env.ASSETS?env.ASSETS.fetch(request):new Response('Not found',{status:404});
  }
};
