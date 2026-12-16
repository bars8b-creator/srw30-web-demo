const action=(id,label)=>({id,label});
function noticeStyles(doc){
  if(!doc.head||doc.getElementById('dismissible-notice-styles'))return;
  const link=doc.createElement('link');link.id='dismissible-notice-styles';link.rel='stylesheet';link.href='/srw30-web-demo/studio/static/notice-dismiss.css';doc.head.append(link);
}
function closeButton(root,afterClose=()=>{}){
  const button=root.ownerDocument.createElement('button');button.type='button';button.className='notice-close';
  button.textContent='×';button.title='안내 닫기';button.setAttribute('aria-label','안내 닫기');
  button.onclick=e=>{e.preventDefault();e.stopPropagation();root.hidden=true;afterClose();};return button;
}
export function renderClosableMessage(root,message){
  noticeStyles(root.ownerDocument);const text=root.ownerDocument.createElement('span');text.textContent=String(message??'');
  root.replaceChildren(text,closeButton(root));root.classList.add('dismissible-notice');root.hidden=false;
}
export function mountDismissibleNotices(root){
  const doc=root.ownerDocument??root;noticeStyles(doc);
  if(typeof MutationObserver!=='function'||!root.querySelectorAll)return ()=>{};
  const texts=new WeakMap();
  const apply=()=>{
    for(const el of root.querySelectorAll('#notice,.notice,.notice-box,.error-text,.dialog-error,[id$="-error"],[role="alert"],#toast')){
      const text=[...el.childNodes].filter(n=>!n.classList?.contains('notice-close')).map(n=>n.textContent).join('').trim();
      if(!text){texts.set(el,'');continue;}
      const hasClose=[...el.children].some(n=>n.classList.contains('notice-close'));
      if(texts.has(el)&&(texts.get(el)!==text||!hasClose))el.hidden=false;
      texts.set(el,text);
      if(!el.classList.contains('dismissible-notice'))el.classList.add('dismissible-notice');
      if(!hasClose)el.append(closeButton(el));
    }
  };
  const observer=new MutationObserver(apply);observer.observe(root,{childList:true,subtree:true});apply();return ()=>observer.disconnect();
}
export function noticeActions(message,error=false){
  const text=String(message??'');
  if(/새 기준|새 미션|미션.*선택|주인공.*(미지정|선택|다른 경로)/.test(text))return [action('missions','미션 선택 열기')];
  if(/기체.?파일럿.*(변경|연결)|목록.*다시 연결|선택 목록 기준|스냅샷|자료.*재연결/.test(text))return [action('home','홈')];
  if(/미해독|미지원|지원.*전|연결 전|확인 전|상세설정|편성|배치|퇴각|경험치/.test(text))return [action('home','홈')];
  if(/게임.*(종료|적용|백업|원복)|전체 초기화/.test(text))return [action('game','게임 적용 관리')];
  if(/저장|작업본.*열/.test(text)&&!error)return [action('projects','저장 작업 관리')];
  return [action('home','홈')];
}

export function remedyButtons(document,actions,onAction){
  const row=document.createElement('div');row.className='notice-actions';
  for(const a of actions){const button=document.createElement('button');button.type='button';button.textContent=a.label;button.dataset.remedy=a.id;button.onclick=e=>{e.preventDefault();e.stopPropagation();onAction(a.id,button);};row.append(button);}
  return row;
}

export function renderNotice(root,message,error,onAction){
  noticeStyles(root.ownerDocument);
  const p=root.ownerDocument.createElement('p');p.textContent=String(message??'');
  root.replaceChildren(p,remedyButtons(root.ownerDocument,noticeActions(message,error),onAction),closeButton(root));
  root.className=(error?'error ':'')+'dismissible-notice';root.hidden=false;
}

export function focusDialogSettings(dialog){
  const fields=[...dialog.querySelectorAll('input,select,textarea')].filter(e=>!e.disabled&&e.getClientRects().length);
  const field=fields.find(e=>e.matches(':invalid,[aria-invalid="true"]'))??fields[0];
  if(!field)return false;
  field.scrollIntoView({block:'nearest'});field.focus({preventScroll:true});return true;
}

export function attachHelpActions(root,onAction){
  const stopNotices=mountDismissibleNotices(root);
  const done=new WeakMap();
  const apply=()=>{
    for(const p of root.querySelectorAll('p.hint.error,.battle-unresolved,.grid-note.error,.battle-map-state.error p,.unit-details-message.error')){
      const text=p.textContent.trim(),previous=done.get(p);
      if(!text){previous?.row.remove();done.delete(p);continue;}
      if(previous?.text===text||p.closest('#notice')||p.parentElement?.classList.contains('notice-actions'))continue;
      const dialog=p.closest('dialog');
      const actions=dialog?[action('dialog-settings','설정 항목 확인')]:noticeActions(text,true);
      previous?.row.remove();const row=remedyButtons(root.ownerDocument??root,actions,dialog?()=>focusDialogSettings(dialog):onAction);
      if(previous)p.hidden=false;
      const close=closeButton(p,()=>{row.hidden=true;});close.className='notice-inline-close';row.append(close);
      done.set(p,{text,row});p.after(row);
    }
  };
  const observer=new MutationObserver(apply);observer.observe(root,{childList:true,subtree:true});apply();return ()=>{observer.disconnect();stopNotices();};
}
