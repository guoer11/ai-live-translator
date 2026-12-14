const $ = id => document.getElementById(id);
document.querySelector('.version').textContent = `V${chrome.runtime.getManifest().version}`;
let running = false;
let signedIn = false;

function setStatus(text, error = false) {
  $('status').textContent = text;
  $('status').classList.toggle('error', error);
}

function sourceLabel(state = {}) {
  if (!state.running) return '';
  if (state.source === 'caption') return state.captionKind === 'automatic' ? '來源：自動字幕' : '來源：官方字幕';
  return '來源：音訊備援';
}

function render(state = {}) {
  running = !!state.running;
  signedIn = !!state.email;
  $('source').textContent = sourceLabel(state);
  $('account').textContent = state.email || '尚未登入';
  $('login').hidden = signedIn;
  $('logout').hidden = !signedIn;
  $('toggle').textContent = running ? '停止翻譯' : '開始翻譯目前分頁';
  $('toggle').classList.toggle('running', running);
  $('language').disabled = running;
  $('size').disabled = running;
  $('caption-display').disabled = running;
  $('toggle').disabled = !signedIn && !running;
  if (state.language) $('language').value = state.language;
  if (state.size) $('size').value = state.size;
  if (state.captionDisplay) $('caption-display').value = state.captionDisplay;
  if (state.message) setStatus(state.message, !!state.error);
  else if (running) setStatus(state.source === 'caption'
    ? (state.captionDisplay === 'bilingual'
      ? '翻譯中，原文與繁中會一起顯示在 YouTube 字幕位置。'
      : '翻譯中，繁中會顯示在 YouTube 原字幕位置。')
    : '翻譯中，字幕會顯示在影片下方。');
  else setStatus('準備就緒');
}

async function send(message) {
  const response = await chrome.runtime.sendMessage(message);
  if (!response?.ok) throw new Error(response?.error || '操作失敗，請再試一次。');
  return response;
}

$('login').addEventListener('click', async () => {
  $('login').disabled = true;
  setStatus('正在開啟 Google 登入…');
  try { render((await send({ type: 'LOGIN' })).state); }
  catch (error) { setStatus(error.message, true); }
  finally { $('login').disabled = false; }
});

$('logout').addEventListener('click', async () => {
  try { render((await send({ type: 'LOGOUT' })).state); }
  catch (error) { setStatus(error.message, true); }
});

$('toggle').addEventListener('click', async () => {
  $('toggle').disabled = true;
  setStatus(running ? '正在停止…' : '正在判斷字幕來源並連線…');
  try {
    const type = running ? 'STOP_TRANSLATION' : 'START_TRANSLATION';
    const response = await send({
      type,
      language: $('language').value,
      size: $('size').value,
      captionDisplay: $('caption-display').value,
    });
    render(response.state);
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    $('toggle').disabled = false;
  }
});

for (const id of ['language', 'size', 'caption-display']) {
  $(id).addEventListener('change', () => chrome.storage.local.set({ [`pref_${id}`]: $(id).value }));
}

(async () => {
  const prefs = await chrome.storage.local.get(['pref_language', 'pref_size', 'pref_caption-display']);
  if (prefs.pref_language) $('language').value = prefs.pref_language;
  if (prefs.pref_size) $('size').value = prefs.pref_size;
  if (prefs['pref_caption-display']) $('caption-display').value = prefs['pref_caption-display'];
  try { render((await send({ type: 'GET_STATUS' })).state); }
  catch (error) { setStatus(error.message, true); }
})();
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'session' && changes.translator_extension_state_v1)
    send({ type: 'GET_STATUS' }).then(r => render(r.state)).catch(() => {});
});


let articleTab=null;
const articleButtons=['article-all','article-selection','article-restore'];
for(const id of articleButtons)$(id).disabled=true;
chrome.tabs.query({active:true,currentWindow:true}).then(([tab])=>{articleTab=tab||null;for(const id of articleButtons)$(id).disabled=!tab?.id;}).catch(e=>{$('article-status').textContent=e.message;});
function openArticle(selectionOnly){
 const status=$('article-status');
 if(!articleTab?.id||!/^https?:\/\//i.test(articleTab.url||'')){status.textContent='請先開啟要翻譯的文章網頁。';return;}
 // Call both APIs within the actual click handler; popup may close when side panel opens.
 const capture=chrome.runtime.sendMessage({type:'ARTICLE_CAPTURE',tabId:articleTab.id,selectionOnly});
 const opened=chrome.sidePanel.open({windowId:articleTab.windowId});
 Promise.all([capture,opened]).then(([r])=>{if(!r?.ok)throw Error(r?.error||'文章擷取失敗');status.textContent='已擷取 '+r.count+' 段文字，請在側邊欄開始翻譯。';}).catch(e=>{status.textContent=e.message;});
}
$('article-all').addEventListener('click',()=>openArticle(false));
$('article-selection').addEventListener('click',()=>openArticle(true));
$('article-restore').addEventListener('click',async()=>{try{await send({type:'ARTICLE_RESTORE_ACTIVE',tabId:articleTab.id});$('article-status').textContent='已還原原文。';}catch(e){$('article-status').textContent=e.message;}});
$('auth-check').addEventListener('click',async()=>{try{setStatus((await send({type:'AUTH_DIAGNOSTIC'})).message);}catch(e){setStatus(e.message,true);}});
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.translator_extension_auth_v1)send({type:'GET_STATUS'}).then(r=>render(r.state)).catch(()=>{});});
