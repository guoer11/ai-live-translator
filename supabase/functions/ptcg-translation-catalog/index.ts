// Deploy ONLY to chouguoer card-analysis project. No public table grants.
const origin='chrome-extension://mdbnahpneomonfndhcnkeeldjbebkfhj';
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, content-type, apikey','Access-Control-Allow-Methods':'GET, OPTIONS','Cache-Control':'no-store','Content-Type':'application/json','Vary':'Origin'};
const json=(code:number,body:unknown)=>new Response(JSON.stringify(body),{status:code,headers:cors});
Deno.serve(async req=>{
 if(req.headers.get('origin')&&req.headers.get('origin')!==origin)return json(403,{error:'來源未授權'});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='GET')return json(405,{error:'不支援的方法'});
 const authorization=req.headers.get('authorization')||'';
 if(!/^Bearer \S+$/i.test(authorization)||authorization.length>8192)return json(401,{error:'請先登入家庭帳號'});
 try{
 const auth=await fetch('https://mflhfttirywdsqvjhvhl.supabase.co/functions/v1/realtime-session',{headers:{Authorization:authorization},signal:AbortSignal.timeout(10000)});
 if(!auth.ok)return json(auth.status===401?401:403,{error:'家庭帳號未獲授權'});
 const verified=await auth.json();if(!verified.userId||!verified.email)return json(403,{error:'家庭帳號未獲授權'});
 const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');if(!url||!key)return json(503,{error:'資料庫未設定'});
 const terms=new Map<string,string>(),counts={names:0,attacks:0,abilities:0};
 for(const table of ['card_name_by_name','ptcg_translation_gameplay_terms']){let finished=false;for(let offset=0;offset<20000;offset+=500){
 const u=new URL(url+'/rest/v1/'+table);u.search=new URLSearchParams({select:table==='card_name_by_name'?'jp_name,zh_name':'jp_name,zh_name,kind',order:'jp_name.asc',limit:'500',offset:String(offset)}).toString();
 const r=await fetch(u,{headers:{apikey:key,Authorization:'Bearer '+key},signal:AbortSignal.timeout(15000)});if(!r.ok)return json(503,{error:'卡名／招式／特性資料讀取失敗'});
 const rows=await r.json();for(const x of rows){if(typeof x.jp_name!=='string'||typeof x.zh_name!=='string'||!x.jp_name.trim()||!x.zh_name.trim())continue;if(table==='card_name_by_name'){counts.names++;terms.set(x.jp_name,x.zh_name);}else{if(x.kind==='attack')counts.attacks++;else if(x.kind==='ability')counts.abilities++;if(!terms.has(x.jp_name))terms.set(x.jp_name,x.zh_name);}}
 if(rows.length<500){finished=true;break;}
 }if(!finished||terms.size>20000)return json(413,{error:'詞庫超出測試版上限'});}
 return json(200,{terms:Array.from(terms),counts});
 }catch{return json(503,{error:'卡名同步暫時無法使用'});}
});
