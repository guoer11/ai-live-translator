// Runs in the active tab's isolated world; only captures visible, already readable DOM.
export function captureArticle(selectionOnly=false) {
  const title=document.title, url=location.href;
  if(selectionOnly) return {title,url,blocks:[{kind:'p',text:window.getSelection()?.toString().trim()||''}],selectionOnly:true};
  const root=document.querySelector('.note-common-styles__textnote-body')||document.querySelector('article')||document.querySelector('main')||document.body;
  const selector='h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,tr,img,[data-testid="tweetText"]';
  const blocks=[]; let total=0,truncated=false;
  for(const el of root.querySelectorAll(selector)){
    if(el.closest('nav,footer,aside,script,style,form,[hidden],[aria-hidden="true"]')||!el.getClientRects().length||getComputedStyle(el).visibility==='hidden')continue;
    if(el.tagName!=='IMG' && el.querySelector(selector.replace(',img','')))continue;
    if(el.tagName==='IMG'){
      const src=el.currentSrc||el.src;
      if(/^https?:\/\//.test(src)&&el.naturalWidth>=80)blocks.push({kind:'img',src,alt:el.alt||''});
      continue;
    }
    const text=el.innerText?.trim(); if(!text)continue;
    total+=text.length;
    if(total>120000||blocks.length>=1200){truncated=true;break;}
    blocks.push({kind:/^H[1-6]$/.test(el.tagName)?'h':el.tagName==='TR'?'tr':'p',text});
  }
  if(!blocks.some(b=>b.text)){const text=root.innerText?.trim()||'';if(text.length>120000)truncated=true;else if(text)blocks.push({kind:'p',text});}
  return {title,url,blocks,truncated};
}
