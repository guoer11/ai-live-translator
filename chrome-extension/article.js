import {BASE_TERMS,DEFAULT_PROMPT,normalizeTerms,matchedTerms,protectTerms,restoreTerms,makeBatches} from './ptcg-glossary.js';
import {makeDocx} from './article-docx.js';
const $=id=>document.getElementById(id);
const status=s=>$('status').textContent=s;
const prefs=await chrome.storage.local.get(['ptcgCustom','ptcgPrompt','ptcgCatalog','ptcgCatalogDate']);
let custom=prefs.ptcgCustom||{},catalog=prefs.ptcgCatalog||{},doc=(await chrome.storage.session.get('articleDraft')).articleDraft,results={},stop=false,running=false;
$('prompt').value=prefs.ptcgPrompt||DEFAULT_PROMPT;$('custom').value=JSON.stringify(custom,null,2);
const terms=()=>Object.assign(Object.create(null),catalog,BASE_TERMS,custom);
function updateTerms(){ $('terms-count').textContent='有效詞彙 '+Object.keys(terms()).length+' 筆（卡牌同步：'+Object.keys(catalog).length+'；'+(prefs.ptcgCatalogDate||'尚未同步')+'）'; const q=$('search').value.toLowerCase(); $('matches').textContent=q?Object.entries(terms()).filter(x=>x.join(' ').toLowerCase().includes(q)).slice(0,100).map(x=>x.join(' → ')).join('\n'):'';}
updateTerms();$('search').oninput=updateTerms;
async function send(type,payload){const r=await chrome.runtime.sendMessage({type,payload});if(!r?.ok)throw Error(r?.error||'操作失敗');return r.data;}
function render(){const main=$('article');main.replaceChildren();main.dataset.view=$('view').value;if(!doc)return;doc.blocks.forEach((b,i)=>{const el=document.createElement('article');el.dataset.kind=b.kind;if(b.kind==='img'){const im=document.createElement('img');im.src=b.src;im.alt=b.alt;im.loading='lazy';im.referrerPolicy='no-referrer';el.append(im);}else{for(const [cls,text] of [['original',b.text],['translated',Object.entries(results).filter(([key])=>key.split(':')[0]===String(i)).sort((a,b)=>Number(a[0].split(':')[1])-Number(b[0].split(':')[1])).map(x=>x[1]).join('')]]){const p=document.createElement('p');p.className=cls;p.textContent=text;el.append(p);}}main.append(el);});}
if(doc){$('title').textContent=doc.title;if(/^https?:\/\//.test(doc.url))$('source').href=doc.url;status('已擷取 '+doc.blocks.filter(x=>x.text).length+' 個文字段落；請選擇翻譯引擎。');render();}else status('沒有文章，請從工具列重新開啟。');
$('view').onchange=render;
$('save').onclick=async()=>{try{custom=normalizeTerms(JSON.parse($('custom').value));await chrome.storage.local.set({ptcgCustom:custom,ptcgPrompt:$('prompt').value});updateTerms();status('已儲存');}catch(e){status(e.message);}};
function download(blob,name){const a=document.createElement('a');const url=URL.createObjectURL(blob);a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('backup').onclick=()=>download(new Blob([JSON.stringify({custom,prompt:$('prompt').value},null,2)],{type:'application/json'}),'ptcg-glossary.json');
$('import').onchange=async()=>{try{const data=JSON.parse(await $('import').files[0].text());custom=normalizeTerms(data.custom||data);if(typeof data.prompt==='string')$('prompt').value=data.prompt;$('custom').value=JSON.stringify(custom,null,2);await chrome.storage.local.set({ptcgCustom:custom,ptcgPrompt:$('prompt').value});updateTerms();status('已匯入');}catch(e){status(e.message);}};
$('sync').onclick=async()=>{try{$('sync').disabled=true;status('同步中…');const data=await send('ARTICLE_CATALOG');catalog=normalizeTerms(Object.fromEntries(data.terms));prefs.ptcgCatalogDate=new Date().toLocaleString('zh-TW');await chrome.storage.local.set({ptcgCatalog:catalog,ptcgCatalogDate:prefs.ptcgCatalogDate});updateTerms();status('已同步 '+Object.keys(catalog).length+' 筆卡名。');}catch(e){status(e.message);}finally{$('sync').disabled=false;}};
$('stop').onclick=()=>{stop=true;status('正在完成目前批次，後續批次將停止。');};
$('clear').onclick=async()=>{if(running)return;await chrome.storage.local.remove('ptcgArticleCache');results={};render();status('已清除本機快取');};
$('export').onclick=()=>{if(!doc)return;download(makeDocx(doc,results),doc.title.replace(/[\\/:*?"<>|]/g,'_').slice(0,90)+'.docx');};
$('run').onclick=async()=>{
 if(!doc||running)return;const engine=$('engine').value,lang=$('lang').value,ptcg=$('ptcg').checked,prompt=$('prompt').value;
 try{custom=normalizeTerms(JSON.parse($('custom').value));}catch(e){status(e.message);return;}
 const dictionary=ptcg?terms():{},batches=makeBatches(doc.blocks);
 if(engine!=='local'&&!confirm('專業翻譯會把文章文字送往 OpenAI 並消耗既有 API 額度。開始？'))return;
 running=true;stop=false;$('run').disabled=true;$('stop').disabled=false;let translator,cost=0,completed=0;results={};render();
 try{
 const cacheKey=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([doc.blocks.map(b=>b.text||b.src),engine,lang,ptcg,prompt,dictionary]))))).map(x=>x.toString(16).padStart(2,'0')).join('');
 const old=(await chrome.storage.local.get('ptcgArticleCache')).ptcgArticleCache||{};
 if(old.key===cacheKey){results=old.results||{};render();if(batches.every(b=>b.every(x=>Object.hasOwn(results,x.id)))){status('已讀取完整本機快取，未重新計費。');$('cost').textContent='本次 API 費用 US$0';return;}}
 if(engine==='local'){
 if(!('Translator' in self))throw Error('此 Chrome 版本／裝置未提供內建 Translator API。請更新 Chrome 或選專業模式。');
 const options={sourceLanguage:lang,targetLanguage:'zh-Hant'};
 if(await Translator.availability(options)==='unavailable')throw Error('此裝置不支援指定語言的本機翻譯。');
 translator=await Translator.create({...options,monitor(m){m.addEventListener('downloadprogress',e=>status('下載本機模型 '+Math.round(e.loaded*100)+'%'));}});
 }
 for(const batch of batches){
 if(stop)break;const pending=batch.filter(x=>!Object.hasOwn(results,x.id));if(!pending.length){completed++;continue;}
 status('翻譯批次 '+(completed+1)+' / '+batches.length);
 if(engine==='local'){
 for(const item of pending){if(stop)break;const {masked,map}=protectTerms(item.text,dictionary);results[item.id]=restoreTerms(await translator.translate(masked),map);}
 }else{
 const relevant=matchedTerms(pending.map(x=>x.text).join('\n'),dictionary);
 const data=await send('ARTICLE_TRANSLATE',{model:engine,language:lang,ptcg,prompt:ptcg?prompt:'忠實完整翻譯為台灣繁體中文，不摘要或加入內容。',terms:relevant,blocks:pending});
 for(const item of data.blocks)results[item.id]=item.translation;
 cost+=Number(data.costUsd)||0;
 $('cost').textContent='本次成功回應估計費用 US$'+cost.toFixed(4)+'（不含失敗請求）';
 }
 completed++;render();await chrome.storage.local.set({ptcgArticleCache:{key:cacheKey,results}});
 }
 status(stop?'已停止，可再次開始接續快取。':'翻譯完成 '+completed+' / '+batches.length+' 批次。');
 }catch(e){status('翻譯暫停：'+e.message);}finally{translator?.destroy?.();running=false;$('run').disabled=false;$('stop').disabled=true;render();}
};
