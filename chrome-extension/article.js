import {BASE_TERMS,DEFAULT_PROMPT,normalizeTerms,matchedTerms,translateLocal,termRows,makeBatches} from './ptcg-glossary.js';
import {applyArticlePage} from './article-capture.js';
import {articleDraftKey} from './article-message-policy.js';
import {inlineResults} from './article-inline-results.js';
import {makeDocx} from './article-docx.js';
const $=id=>document.getElementById(id);
const status=s=>$('status').textContent=s;
const prefs=await chrome.storage.local.get(['ptcgCustom','ptcgPrompt','ptcgCatalog','ptcgCatalogDate']);
const currentWindow=await chrome.windows.getCurrent();
const draftKey=articleDraftKey(currentWindow.id);
let custom=prefs.ptcgCustom||{},catalog=prefs.ptcgCatalog||{},doc=null,results={},warnings={},stop=false,running=false,pendingDraft=null;
let lastPage=null;
$('prompt').value=prefs.ptcgPrompt||DEFAULT_PROMPT;$('custom').value=JSON.stringify(custom,null,2);
const terms=()=>Object.assign(Object.create(null),catalog,BASE_TERMS,custom);
let page=0;
function updateTerms(){
 $('terms-count').textContent='有效詞彙 '+Object.keys(terms()).length+' 筆（卡牌同步：'+Object.keys(catalog).length+'；'+(prefs.ptcgCatalogDate||'尚未同步')+'）';
 const rows=termRows(catalog,BASE_TERMS,custom,$('search').value,$('term-source').value);const size=30;
 page=Math.max(0,Math.min(page,Math.ceil(rows.length/size)-1));$('term-page').textContent=(rows.length?page+1:0)+' / '+Math.ceil(rows.length/size)+' 頁，共 '+rows.length+' 筆';$('term-prev').disabled=page===0;$('term-next').disabled=(page+1)*size>=rows.length;
 const table=document.createElement('table'),head=document.createElement('tr');for(const label of ['原詞','繁中譯名','來源','操作']){const th=document.createElement('th');th.textContent=label;head.append(th);}table.append(head);
 for(const r of rows.slice(page*size,(page+1)*size)){const tr=document.createElement('tr');for(const v of [r.jp,r.tw,{custom:'自訂',base:'專案預設',catalog:'卡牌資料庫'}[r.source]]){const td=document.createElement('td');td.textContent=v;tr.append(td);}const td=document.createElement('td'),btn=document.createElement('button');btn.textContent='修改';btn.onclick=()=>{$('term-jp').value=r.jp;$('term-tw').value=r.tw;$('term-jp').focus();};td.append(btn);tr.append(td);table.append(tr);}$('matches').replaceChildren(table);
}
updateTerms();$('search').oninput=()=>{page=0;updateTerms();};$('term-source').onchange=()=>{page=0;updateTerms();};$('term-prev').onclick=()=>{page--;updateTerms();};$('term-next').onclick=()=>{page++;updateTerms();};
async function persistCustom(next){custom=normalizeTerms(next);$('custom').value=JSON.stringify(custom,null,2);await chrome.storage.local.set({ptcgCustom:custom});updateTerms();}
$('term-save').onclick=async()=>{try{if(running)return;const jp=$('term-jp').value.trim(),tw=$('term-tw').value.trim();await persistCustom({...custom,[jp]:tw});status('已儲存自訂詞彙；下次翻譯生效。');}catch(e){status(e.message);}};
$('term-remove').onclick=async()=>{try{if(running)return;const next={...custom};delete next[$('term-jp').value.trim()];await persistCustom(next);status('已移除自訂覆蓋，恢復預設詞庫。');}catch(e){status(e.message);}};
const rates={ 'gpt-6-luna':[0.2,1], 'gpt-5.4-mini':[1.5,9], 'gpt-6.1-terra':[1,5], 'gpt-6.2-sol':[2,10] };
function estimate(){const engine=$('engine').value;$('effort-label').hidden=engine==='local';$('effort').disabled=engine==='local';const r=rates[engine];if(!r||!doc){$('estimate').textContent='本機翻譯不使用 API 額度。';return;}const batches=makeBatches(doc.blocks),dict=$('ptcg').checked?terms():{};let input=0,output=0;for(const batch of batches){const t=batch.map(x=>x.text).join('\n');input+=Math.ceil((t.length+$('prompt').value.length+JSON.stringify(matchedTerms(t,dict)).length)/1.5)+500;output+=Math.ceil(t.length/1.5)*($('effort').value==='low'?1.4:$('effort').value==='medium'?2:3)+100;} $('estimate').textContent='粗估文字費用 US$'+((input*r[0]+output*r[1])/1000000).toFixed(4)+'；實際依 tokens、模型定價及重試而異。';}
$('engine').onchange=estimate;$('effort').onchange=estimate;$('ptcg').onchange=estimate;$('prompt').oninput=estimate;
async function authMessage(type){const r=await chrome.runtime.sendMessage({type});if(!r?.ok)throw Error(r?.error||'登入服務無法使用');return r;}
async function refreshAccount(){try{const r=await authMessage('GET_STATUS');$('account').textContent=r.state?.email?'已登入 '+r.state.email:'尚未登入（本機模式可直接使用）';$('article-login').hidden=!!r.state?.email;}catch(e){$('account').textContent=e.message;}}
$('article-login').onclick=async()=>{try{$('article-login').disabled=true;status('開啟 Google 登入…');await authMessage('LOGIN');await refreshAccount();status('登入成功，可同步卡名及使用專業模式。');}catch(e){status(e.message);}finally{$('article-login').disabled=false;}};
$('auth-check').onclick=async()=>{try{status((await authMessage('AUTH_DIAGNOSTIC')).message);}catch(e){status(e.message);}};
refreshAccount();estimate();
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.translator_extension_auth_v1)refreshAccount();});
async function send(type,payload){const r=await chrome.runtime.sendMessage({type,payload});if(!r?.ok)throw Error(r?.error||'操作失敗');return r.data;}
function render(){const main=$('article');main.replaceChildren();if(!$('preview').open)return;main.dataset.view=$('view').value;if(!doc)return;doc.blocks.forEach((b,i)=>{const el=document.createElement('article');el.dataset.kind=b.kind;if(b.kind==='img'){const im=document.createElement('img');im.src=b.src;im.alt=b.alt;im.loading='lazy';im.referrerPolicy='no-referrer';el.append(im);}else{for(const [cls,text] of [['original',b.text],['translated',Object.entries(results).filter(([key])=>key.split(':')[0]===String(i)).sort((a,b)=>Number(a[0].split(':')[1])-Number(b[0].split(':')[1])).map(x=>x[1]).join('')]]){const p=document.createElement('p');p.className=cls;p.textContent=text;el.append(p);if(cls==='translated'&&Object.keys(warnings).some(k=>k.split(':')[0]===String(i))){const note=document.createElement('small');note.className='translated';note.textContent='※ 詞彙保護備援：卡名保留，語句可能較不自然。';el.append(note);}}}main.append(el);});}
async function publishPage(view=$('view').value){
 if(!doc?.captureId||!doc.tabId)throw Error('請從原文章的工具列重新擷取。');
 const target={tabId:doc.tabId,...(doc.documentId?{documentIds:[doc.documentId]}:{})};
 let r;try{[r]=await chrome.scripting.executeScript({target,func:applyArticlePage,args:[doc.captureId,inlineResults(doc.blocks,results,warnings),view]});}catch{throw Error('無法存取原文章，請回到該頁重新點擊擴充功能。');}
 if(!r?.result?.ok)throw Error(r?.result?.error||'原文章已變更，請重新擷取。');
 lastPage=r.result;
 $('page-info').textContent=view==='original'?'已還原原文。':'原網頁已顯示 '+lastPage.applied+' 段譯文'+(lastPage.retained?'；'+lastPage.retained+' 段保留原文連結、清單或表格。':'。')+(lastPage.missing?' '+lastPage.missing+' 段網頁內容已變更，未覆蓋。':'');
}
function loadDraft(next){
 doc=next?.blocks?next:null;results={};warnings={};lastPage=null;
 $('title').textContent=doc?.title||'請從原文章開啟翻譯';
 $('source').removeAttribute('href');if(doc&&/^https?:\/\//.test(doc.url))$('source').href=doc.url;
 $('run').disabled=!doc;$('export').disabled=!doc;$('page-info').textContent='';
 status(next?.loading?'正在擷取目前網頁…':next?.error|| (doc?'已擷取 '+doc.blocks.filter(x=>x.text).length+' 個文字段落；按開始翻譯，譯文直接顯示於原網頁。':'請在要翻譯的文章頁點工具列的「在原網頁翻譯文章」。'));
 render();estimate();
}
let draftChangedDuringLoad=false;
chrome.storage.onChanged.addListener((changes,area)=>{
 if(area!=='session'||!changes[draftKey])return;
 draftChangedDuringLoad=true;
 const next=changes[draftKey].newValue||{};
 if(running){pendingDraft=next;stop=true;status('已收到新的文章，停止舊文章後切換。');}
 else loadDraft(next);
});
const initialDraft=(await chrome.storage.session.get(draftKey))[draftKey];if(!draftChangedDuringLoad)loadDraft(initialDraft);
$('view').onchange=async()=>{render();if(!doc)return;try{await publishPage();}catch(e){status(e.message);}};
$('preview').ontoggle=render;
$('restore').onclick=async()=>{if(!doc)return;try{$('view').value='original';await publishPage('original');render();}catch(e){status(e.message);}};
$('save').onclick=async()=>{try{custom=normalizeTerms(JSON.parse($('custom').value));await chrome.storage.local.set({ptcgCustom:custom,ptcgPrompt:$('prompt').value});updateTerms();status('已儲存');}catch(e){status(e.message);}};
function download(blob,name){const a=document.createElement('a');const url=URL.createObjectURL(blob);a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('backup').onclick=()=>download(new Blob([JSON.stringify({custom,prompt:$('prompt').value},null,2)],{type:'application/json'}),'ptcg-glossary.json');
$('import').onchange=async()=>{try{const data=JSON.parse(await $('import').files[0].text());custom=normalizeTerms(data.custom||data);if(typeof data.prompt==='string')$('prompt').value=data.prompt;$('custom').value=JSON.stringify(custom,null,2);await chrome.storage.local.set({ptcgCustom:custom,ptcgPrompt:$('prompt').value});updateTerms();status('已匯入');}catch(e){status(e.message);}};
$('sync').onclick=async()=>{try{$('sync').disabled=true;status('同步中…');const data=await send('ARTICLE_CATALOG');catalog=normalizeTerms(Object.fromEntries(data.terms));prefs.ptcgCatalogDate=new Date().toLocaleString('zh-TW');await chrome.storage.local.set({ptcgCatalog:catalog,ptcgCatalogDate:prefs.ptcgCatalogDate});updateTerms();status('已同步 '+Object.keys(catalog).length+' 筆卡名。');}catch(e){status(e.message);}finally{$('sync').disabled=false;}};
$('stop').onclick=()=>{stop=true;status('正在完成目前批次，後續批次將停止。');};
$('clear').onclick=async()=>{if(running)return;await chrome.storage.local.remove('ptcgArticleCache');results={};warnings={};render();try{if(doc)await publishPage('original');}catch{}status('已清除本機快取');};
$('export').onclick=()=>{if(!doc)return;download(makeDocx(doc,results),doc.title.replace(/[\\/:*?"<>|]/g,'_').slice(0,90)+'.docx');};
$('run').onclick=async()=>{
 if(!doc||running)return;if($('view').value==='original')$('view').value='zh';const engine=$('engine').value,lang=$('lang').value,effort=$('effort').value,ptcg=$('ptcg').checked,prompt=$('prompt').value;
 try{custom=normalizeTerms(JSON.parse($('custom').value));}catch(e){status(e.message);return;}
 const dictionary=ptcg?terms():{},batches=makeBatches(doc.blocks);
 if(engine!=='local'&&!confirm('專業翻譯會把文章文字送往 OpenAI 並消耗既有 API 額度。開始？'))return;
 running=true;stop=false;$('run').disabled=true;$('stop').disabled=false;let translator,cost=0,completed=0;results={};warnings={};render();
 try{
 await publishPage();
 const cacheKey=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['v031',doc.blocks.map(b=>b.text||b.src),engine,lang,effort,ptcg,prompt,dictionary]))))).map(x=>x.toString(16).padStart(2,'0')).join('');
 const old=(await chrome.storage.local.get('ptcgArticleCache')).ptcgArticleCache||{};
 if(old.key===cacheKey){results=old.results||{};warnings=old.warnings||{};render();await publishPage();if(batches.every(b=>b.every(x=>Object.hasOwn(results,x.id)))){status('已讀取完整本機快取，未重新計費。');$('cost').textContent='本次 API 費用 US$0';return;}}
 if(engine==='local'){
 if(!('Translator' in self))throw Error('此 Chrome 版本／裝置未提供內建 Translator API。請更新 Chrome 或選專業模式。');
 const options={sourceLanguage:lang,targetLanguage:'zh-Hant'};
 if(await Translator.availability(options)==='unavailable')throw Error('此裝置不支援指定語言的本機翻譯。');
 translator=await Translator.create({...options,monitor(m){m.addEventListener('downloadprogress',e=>status('下載本機模型 '+Math.round(e.loaded*100)+'%'));}});
 }
 for(const batch of batches){
 if(stop)break;await publishPage();const pending=batch.filter(x=>!Object.hasOwn(results,x.id));if(!pending.length){completed++;continue;}
 status('翻譯批次 '+(completed+1)+' / '+batches.length);
 if(engine==='local'){
 for(const item of pending){if(stop)break;const translated=await translateLocal(item.text,dictionary,t=>translator.translate(t));results[item.id]=translated.text;if(translated.fallback)warnings[item.id]=true;}
 }else{
 const relevant=matchedTerms(pending.map(x=>x.text).join('\n'),dictionary);
 const data=await send('ARTICLE_TRANSLATE',{model:engine,language:lang,effort,ptcg,prompt:ptcg?prompt:'忠實完整翻譯為台灣繁體中文，不摘要或加入內容。',terms:relevant,blocks:pending});
 for(const item of data.blocks)results[item.id]=item.translation;
 cost+=Number(data.costUsd)||0;
 $('cost').textContent='本次成功回應估計費用 US$'+cost.toFixed(4)+'（不含失敗請求）';
 }
 completed++;render();await chrome.storage.local.set({ptcgArticleCache:{key:cacheKey,results,warnings}});if(!stop)await publishPage();
 }
 status(stop?'已停止，可再次開始接續快取。':'翻譯完成 '+completed+' / '+batches.length+' 批次。'+(Object.keys(warnings).length?' '+Object.keys(warnings).length+' 段使用詞彙備援。':''));
 }catch(e){status('翻譯暫停：'+e.message);}finally{translator?.destroy?.();running=false;$('run').disabled=false;$('stop').disabled=true;render();if(pendingDraft){const next=pendingDraft;pendingDraft=null;loadDraft(next);}}
};
