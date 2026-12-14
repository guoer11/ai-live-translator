import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
const source=stripTypeScriptTypes(readFileSync(new URL('../supabase/functions/article-translate/index.ts',import.meta.url),'utf8'));
test('article requests no longer reserve a daily or monthly budget; family authorization still required',async()=>{
 let handler, upstream=0, auth=0;
 const fetch=async url=>{
  if(url.endsWith('/functions/v1/realtime-session')){auth++;return Response.json({userId:'family',email:'family@example.invalid'});}
  if(url==='https://api.openai.com/v1/responses'){upstream++;return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({blocks:[{id:'0:0',translation:'測試'}]})}]}],usage:{input_tokens:100,output_tokens:100}});}
  throw Error('Unexpected request '+url);
 };
 vm.runInNewContext(source,{Deno:{env:{get:k=>({SUPABASE_URL:'https://test.invalid',OPENAI_API_KEY:'mock'})[k]},serve:f=>{handler=f;}},fetch,Response,AbortSignal,TextDecoder,URL,Set,Object,JSON,Number,Math});
 const body=JSON.stringify({model:'gpt-6.1-terra',language:'ja',effort:'medium',prompt:'translate',terms:[],blocks:[{id:'0:0',text:'テスト'}]});
 const request=(headers={})=>new Request('https://test.invalid/translate',{method:'POST',headers,body});
 assert.equal((await handler(request())).status,401);
 assert.equal((await handler(request({origin:'https://untrusted.invalid',authorization:'Bearer mock'}))).status,403);
 assert.equal(upstream,0);
 for(let i=0;i<20;i++){const r=await handler(request({authorization:'Bearer mock'}));assert.equal(r.status,200);const data=await r.json();assert.equal(data.blocks[0].translation,'測試');assert.ok(data.costUsd>0);}
 assert.equal(auth,20);assert.equal(upstream,20);
});
