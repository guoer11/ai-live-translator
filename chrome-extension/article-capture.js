// Executed in Chrome's isolated world. No page scripts or network data are trusted.
// Keep node references only in the isolated world, never expose auth or article data to page JS.
export function captureArticle(selectionOnly=false,captureId='') {
  const old=globalThis.__ptcgArticleV032;
  if(old){for(const e of old.entries){e.translation?.remove();if(e.sourceWrapper?.isConnected)e.sourceWrapper.replaceWith(...e.sourceWrapper.childNodes);if(e.hidden){if(e.oldDisplay)e.node.style.setProperty('display',e.oldDisplay,e.oldPriority);else e.node.style.removeProperty('display');}}delete globalThis.__ptcgArticleV032;}
  const title=document.title,url=location.href,blocks=[],entries=[];
  const state={captureId,url,entries,selectionOnly};let total=0,truncated=false,rootCount=0;
  const visible=el=>!el.closest('nav,footer,aside,script,style,form,[hidden],[aria-hidden="true"]')&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden';
  function add(el,text,kind='p',keepOriginal=false){
    if(!text)return;
    total+=text.length;if(total>120000||blocks.length>=1200){truncated=true;return;}
    const index=blocks.length;blocks.push({kind,text});entries.push({index,node:el,text,keepOriginal:keepOriginal||!!el.querySelector('a,img,picture,video,audio,iframe,svg,math,button,input,select,textarea,[contenteditable]')});
  }
  if(selectionOnly){
    const selection=window.getSelection(),text=selection?.toString().trim()||'';
    const n=selection?.anchorNode;const el=(n?.nodeType===1?n:n?.parentElement)?.closest('p,li,h1,h2,h3,h4,h5,h6,blockquote,pre,td,th,[data-testid="tweetText"]')||(n?.nodeType===1?n:n?.parentElement);
    if(el&&el!==document.body&&visible(el))add(el,text,'p',true);
  }else{
    const bodies=Array.from(document.querySelectorAll('.note-common-styles__textnote-body')).filter(visible);
    const first=bodies[0];
    const article=first?.closest('article')||document.querySelector('article');
    const main=first?.closest('main')||document.querySelector('main');
    // Scan the complete enclosing article and any additional NOTE text bodies.
    const roots=[...new Set([article||(!bodies.length?(main||document.body):null),...bodies].filter(Boolean))].filter((el,i,all)=>!all.some(other=>other!==el&&other.contains(el)));
    rootCount=bodies.length||roots.length;
    const seen=new Set();
    const selector='h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,td,th,img,[data-testid="tweetText"]';
    const nested='h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,td,th,[data-testid="tweetText"]';
    const heading=document.querySelector('article h1,main h1');
    if(heading&&!roots.some(root=>root.contains(heading))&&visible(heading))add(heading,heading.innerText?.trim(),'h');
    for(const root of roots)for(const el of root.querySelectorAll(selector)){
      if(truncated)break;
      if(seen.has(el)||!visible(el))continue;seen.add(el);
      if(el.tagName==='IMG'){
        const src=el.currentSrc||el.src;if(/^https?:\/\//.test(src)&&el.naturalWidth>=80){if(blocks.length>=1200){truncated=true;break;}blocks.push({kind:'img',src,alt:el.alt||''});}
        continue;
      }
      if(el.querySelector(nested))continue;
      add(el,el.innerText?.trim(),/^H[1-6]$/.test(el.tagName)?'h':/^(TD|TH)$/.test(el.tagName)?'tr':'p');
      if(truncated)break;
    }
    if(!entries.length&&!truncated){for(const root of roots){if(root!==document.body&&visible(root))add(root,root.innerText?.trim(),'p',true);if(truncated)break;}}
  }
  if(!truncated&&entries.length)globalThis.__ptcgArticleV032=state;
  return {title,url,blocks,truncated,selectionOnly,captureId,rootCount};
}

// Translate only the exact document/capture, using textContent. The original
// HTML is retained, not replaced or reconstructed; no executable HTML inserted.
export function applyArticlePage(captureId,updates,view='zh'){
 const state=globalThis.__ptcgArticleV032;
 if(!state||state.url!==location.href||(captureId!==null&&state.captureId!==captureId))return {ok:false,error:'原網頁已重新整理或切換，請從工具列重新擷取文章。'};
 if(!['zh','both','original'].includes(view))return {ok:false,error:'不支援的顯示方式。'};
 function restore(e){
  if(e.sourceWrapper)e.sourceWrapper.style.setProperty('display','contents');
  if(e.hidden){if(e.oldDisplay)e.node.style.setProperty('display',e.oldDisplay,e.oldPriority);else e.node.style.removeProperty('display');e.hidden=false;}
 }
 if(view==='original'){
  for(const e of state.entries){restore(e);if(e.translation)e.translation.hidden=true;}
  return {ok:true,applied:0,missing:0,retained:0};
 }
 const map=new Map(updates.map(x=>[x.index,x]));let applied=0,missing=0,retained=0;
 for(const e of state.entries){
  if(!e.node.isConnected){e.translation?.remove();missing++;continue;}
  const item=map.get(e.index);
  // Untranslated paragraphs are always visible; clear superseded results.
  if(!item||typeof item.text!=='string'||!item.text.trim()){restore(e);if(e.translation)e.translation.hidden=true;continue;}
  if(!e.translation||!e.translation.isConnected){
   const nested=/^(LI|TD|TH)$/.test(e.node.tagName);
   const tag=nested?'span':/^(H[1-6]|P|BLOCKQUOTE|PRE)$/.test(e.node.tagName)?e.node.tagName:'div';
   const el=document.createElement(tag);
   el.setAttribute('lang','zh-Hant');
   el.setAttribute('data-ptcg-translation','v032');
   if(!nested&&typeof e.node.className==='string')el.className=e.node.className;
   el.style.setProperty('white-space','pre-wrap');
   el.style.setProperty('overflow-wrap','anywhere');
   if(nested){el.style.setProperty('display','block');if(!e.keepOriginal&&e.node.childNodes?.length&&!e.sourceWrapper){const wrapper=document.createElement('span');wrapper.setAttribute('data-ptcg-original','v035');wrapper.style.setProperty('display','contents');wrapper.append(...Array.from(e.node.childNodes));e.node.append(wrapper);e.sourceWrapper=wrapper;}e.node.append(el);}else{e.node.insertAdjacentElement('afterend',el);}
   e.translation=el;e.nested=nested;
  }
  e.translation.textContent=item.text;
  if(item.warning)e.translation.setAttribute('title','詞彙保護備援：此段可能較不自然。');else e.translation.removeAttribute('title');
  e.translation.hidden=false;
  // Do not hide hyperlinks, images, list bullets or table cells; keep those
  // original blocks readable alongside their translated text.
  if(view==='zh'&&!e.keepOriginal&&!e.nested){
    if(!e.hidden){e.oldDisplay=e.node.style.getPropertyValue('display');e.oldPriority=e.node.style.getPropertyPriority('display');e.node.style.setProperty('display','none','important');e.hidden=true;}
  }else{restore(e);if(view==='zh'&&e.sourceWrapper&&!e.keepOriginal)e.sourceWrapper.style.setProperty('display','none','important');else if(view==='zh')retained++;}
  applied++;
 }
 return {ok:missing<state.entries.length,applied,missing,retained,error:missing===state.entries.length?'原文章內容已更新，請重新擷取。':undefined};
}
