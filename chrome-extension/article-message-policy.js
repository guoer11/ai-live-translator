// Extension pages in ordinary tabs also have sender.tab. Never use that
// property alone to decide whether a sender is an untrusted webpage.
export function extensionPage(sender,extensionId){
 if(sender?.id!==extensionId||typeof sender.url!=='string')return null;
 const prefix='chrome-extension://'+extensionId+'/';
 if(!sender.url.startsWith(prefix))return null;
 const path=sender.url.slice(prefix.length);
 return path==='popup.html'?'popup':path==='article.html'?'article':null;
}
export function articleDraftKey(windowId){if(!Number.isInteger(windowId)||windowId<0)throw Error('找不到 Chrome 視窗。');return 'ptcgArticleDraft:'+windowId;}
