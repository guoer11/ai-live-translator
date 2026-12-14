import test from 'node:test';import assert from 'node:assert/strict';import {BASE_TERMS,protectTerms,restoreTerms,normalizeTerms,makeBatches} from '../chrome-extension/ptcg-glossary.js';import {makeDocx} from '../chrome-extension/article-docx.js';
test('longest term and repeated term preservation',()=>{const {masked,map}=protectTerms('メガルカリオZex と ルカリオ、メガルカリオZex',BASE_TERMS);assert.equal(map.size,2);assert.equal(restoreTerms(masked,map),'超級路卡利歐Zex と ルカリオ、超級路卡利歐Zex');assert.throws(()=>restoreTerms('oops',map));});
test('custom validation and splitting',()=>{assert.throws(()=>normalizeTerms({a:42}));const text='あ'.repeat(9000);const b=makeBatches([{text},{kind:'img'}]);assert.ok(b.length>=3);assert.equal(b.flat().map(x=>x.text).join(''),text);assert.ok(b.every(x=>x.reduce((n,y)=>n+y.text.length,0)<=3500));});
test('docx is ZIP',async()=>{const b=makeDocx({title:'測試',url:'https://example.com',blocks:[{text:'原文'}]},{'0:0':'譯文'});const a=new Uint8Array(await b.arrayBuffer());assert.deepEqual([...a.slice(0,4)],[80,75,3,4]);assert.ok(a.length>500);});

import {translateLocal,termRows} from '../chrome-extension/ptcg-glossary.js';
test('local fallback keeps terms even when translation engine destroys all markers',async()=>{const calls=[];const result=await translateLocal('前ドラパルトex後ドラパルトex',{ 'ドラパルトex':'多龍巴魯托ex' },async text=>{calls.push(text);return text.includes('ZXQ')?'標記遺失':text;});assert.equal(result.text,'前多龍巴魯托ex後多龍巴魯托ex');assert.equal(result.fallback,true);assert.ok(calls.length>1);});
test('local exact marker restoration and collisions',async()=>{const r=await translateLocal('ZXQ0QXZ ドラパルトex',{ 'ドラパルトex':'多龍巴魯托ex' },async t=>t);assert.equal(r.text,'ZXQ0QXZ 多龍巴魯托ex');assert.equal(r.fallback,false);});
test('dictionary list honors custom precedence and source filter',()=>{const rows=termRows({a:'A',b:'B'},{a:'AA'},{a:'自訂'},'','custom');assert.deepEqual(rows,[{jp:'a',tw:'自訂',source:'custom'}]);});

import {extensionPage,articleDraftKey} from '../chrome-extension/article-message-policy.js';
import {inlineResults} from '../chrome-extension/article-inline-results.js';
test('article extension tab and side panel share trusted auth route; webpage cannot use it',()=>{const id='example';assert.equal(extensionPage({id,url:'chrome-extension://example/article.html',tab:{id:5}},id),'article');assert.equal(extensionPage({id,url:'chrome-extension://example/article.html'},id),'article');assert.equal(extensionPage({id,url:'chrome-extension://example/popup.html'},id),'popup');assert.equal(extensionPage({id,url:'https://note.com/article.html',tab:{id:6}},id),null);assert.equal(extensionPage({id:'other',url:'chrome-extension://example/article.html'},id),null);assert.equal(extensionPage({id,url:'chrome-extension://example/article.html.evil'},id),null);assert.notEqual(articleDraftKey(1),articleDraftKey(2));});
test('inline results preserve paragraph order and do not show incomplete split paragraph',()=>{const blocks=[{text:'a'.repeat(4000)},{kind:'img',src:'x'},{text:'abc'}];const partial=inlineResults(blocks,{'0:0':'甲','2:0':'丙'});assert.deepEqual(partial,[{index:2,text:'丙',warning:false}]);assert.deepEqual(inlineResults(blocks,{'0:0':'甲','0:1':'乙','2:0':'丙'},{'0:1':true}),[{index:0,text:'甲乙',warning:true},{index:2,text:'丙',warning:false}]);});

import {applyArticlePage} from '../chrome-extension/article-capture.js';
import vm from 'node:vm';
test('original page updates are reversible, preserve interactive blocks, and reject stale captures',()=>{
 const style=()=>{const values=new Map();return {setProperty:(k,v,p='')=>values.set(k,[v,p]),getPropertyValue:k=>values.get(k)?.[0]||'',getPropertyPriority:k=>values.get(k)?.[1]||'',removeProperty:k=>values.delete(k)};};
 const node=tag=>({tagName:tag,className:'',isConnected:true,style:style(),hidden:false,attributes:{},children:[],setAttribute(k,v){this.attributes[k]=v;},removeAttribute(k){delete this.attributes[k];},append(n){this.children.push(n);},insertAdjacentElement(_,n){this.sibling=n;},remove(){this.isConnected=false;}});
 const normal=node('P'),interactive=node('P'),cell=node('TD');normal.style.setProperty('display','block');
 const state={captureId:'a',url:'https://note.com/a',entries:[{index:0,node:normal,text:'原文'},{index:1,node:interactive,text:'リンク',keepOriginal:true},{index:2,node:cell,text:'表'}]};
 const context=vm.createContext({location:{href:state.url},document:{createElement:node},__ptcgArticleV032:state});
 const apply=vm.runInContext('('+applyArticlePage.toString()+')',context);
 const updates=[{index:0,text:'譯文'},{index:1,text:'連結'},{index:2,text:'表格'}];
 assert.equal(apply('wrong',updates,'zh').ok,false);
 assert.equal(apply('a',updates,'zh').applied,3);
 assert.equal(normal.style.getPropertyValue('display'),'none');assert.equal(normal.sibling.textContent,'譯文');
 assert.equal(interactive.style.getPropertyValue('display'),'');assert.equal(cell.children[0].textContent,'表格');
 assert.equal(apply('a',updates,'original').ok,true);assert.equal(normal.style.getPropertyValue('display'),'block');assert.equal(normal.sibling.hidden,true);
 assert.equal(apply('a',updates,'both').applied,3);assert.equal(normal.sibling.hidden,false);assert.equal(normal.style.getPropertyValue('display'),'block');
 context.location.href='https://note.com/b';assert.equal(apply('a',updates,'zh').ok,false);
});

import {captureArticle} from '../chrome-extension/article-capture.js';
import {articleProgress,reuseExactPieces} from '../chrome-extension/article-inline-results.js';
test('NOTE capture includes separately rendered appendices',()=>{
 const make=(tag,text='')=>({tagName:tag,innerText:text,children:[],getClientRects:()=>[{}],querySelector:()=>null,closest(q){return q==='article'?scope:null;},contains(el){return el===this||this.children.some(x=>x.contains(el));},querySelectorAll(){return this.children.flatMap(x=>[x,...x.querySelectorAll()]);}});
 const a=make('P','前半'),b=make('H2','12月13日追記'),c=make('P','後半');
 const first=make('DIV'),second=make('DIV'),scope=make('ARTICLE');first.children=[a];second.children=[c];scope.children=[first,b,second];
 scope.querySelectorAll=()=>[a,b,c];
 const context=vm.createContext({document:{title:'NOTE',querySelectorAll:()=>[first,second],querySelector:q=>q==='article'?scope:null,body:scope},location:{href:'https://note.com/a'},getComputedStyle:()=>({visibility:'visible'})});
 const result=vm.runInContext('('+captureArticle.toString()+')',context)(false,'id');
 assert.equal(result.rootCount,2);assert.deepEqual(Array.from(result.blocks,x=>x.text),['前半','12月13日追記','後半']);
});
test('resume cache matches exact source rather than shifted paragraph numbers',()=>{
 const r=reuseExactPieces([{id:'5:0',text:'前半',key:'a'},{id:'6:0',text:'新段',key:'b'}],{a:{source:'前半',translation:'譯文',warning:true},b:{source:'不同',translation:'不應使用'}});
 assert.deepEqual(r,{results:{'5:0':'譯文'},warnings:{'5:0':true}});
 assert.deepEqual(articleProgress([{text:'a'},{text:'b'},{kind:'img'}],{'0:0':'甲'}),{total:2,complete:1,remaining:1});
});

import {mergeMissingPieces} from '../chrome-extension/article-inline-results.js';
test('free supplement does not replace paid translations',()=>{const results={'0:0':'專業譯文'},warnings={};mergeMissingPieces(results,warnings,{results:{'0:0':'低品質','1:0':'補翻'},warnings:{'0:0':true,'1:0':true}});assert.deepEqual(results,{'0:0':'專業譯文','1:0':'補翻'});assert.deepEqual(warnings,{'1:0':true});});

import {repairKnownJapanese,hasJapaneseKana} from '../chrome-extension/ptcg-glossary.js';
test('known leftover card attacks are repaired deterministically from the matching source',()=>{const terms={'クルーエルアロー':'殘酷箭','ジェットヘッド':'噴射頭擊','プリズムエッジ':'稜鏡刀鋒','まんようしぐれ':'萬葉陣雨'};const text='クルーエルアロー、ジェットヘッド、プリズムエッジ、まんようしぐれ';assert.equal(repairKnownJapanese(text,'使用クルーエルアロー及ジェットヘッド，接著プリズムエッジ、まんようしぐれ',terms),'使用殘酷箭及噴射頭擊，接著稜鏡刀鋒、萬葉陣雨');assert.equal(repairKnownJapanese('別の文','ジェットヘッド',terms),'ジェットヘッド');assert.equal(hasJapaneseKana('還有まんようしぐれ'),true);assert.equal(hasJapaneseKana('萬葉陣雨'),false);});
