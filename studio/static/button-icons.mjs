// Adds a decorative glyph without changing the button label, action, or box styling.
const rules=[
 [/새로.?고침|다시.?불러|재연결/,'refresh'],
 [/취소|닫기|^접기$/,'close'],
 [/되돌리|복원|실행.?취소|원복|초기화/,'undo'],
 [/검토|검사|확인|점검/,'check'],
 [/저장|내보내기/,'save'],
 [/폴더|찾아보기|열기|불러오기|가져오기/,'folder'],
 [/검색|찾기/,'search'],[/적용|반영/,'apply'],
 [/시나리오 차트|원본 차트|편집 차트/,'chart'],
 [/장면|대사|연출|데모/,'scene'],
 [/중지|정지/,'stop'],[/재생|실행|시작/,'play'],
 [/삭제|제거|제외/,'minus'],[/추가|만들기|생성|등록/,'plus'],
 [/^파일럿$/,'pilot'],[/^기체$|^전함$/,'unit'],
 [/선택|목록|명단/,'list'],[/설정|관리|조건|진단/,'settings'],
 [/편집|수정/,'edit'],[/안내|정보|상세|도움말/,'info'],[/^홈$/,'home'],
];
export function iconFor(s){return rules.find(([pattern])=>pattern.test(s))?.[1]??'more'}
export function needsIcon(s,hasIcon=false){return !hasIcon&&/[\p{L}]/u.test(s)&&!/[←→↑↓◀▶▲▼×✕✖]/u.test(s)}
const control='button,.back-links a';
const graphical='[role=gridcell],[role=grid],.map-cell,.grid-cell,.battle-cell,.map-grid,.battle-map-grid,.campaign-node,.edge-label,.ui-icon-only,[draggable=true]';
function refresh(button,doc){
 const glyph=button.querySelector(':scope > .studio-button-glyph');
 const s=button.textContent.replace(/\s+/g,' ').trim();
 const css=doc.defaultView;
 const pseudo=side=>{const st=css.getComputedStyle(button,side);const c=st.content;return (c!='none'&&c!='normal'&&c!='""'&&c!=="''")||(c!='none'&&st.backgroundImage!='none');};
 const hasIcon=!!button.querySelector('svg,img,i,.icon,[class$="-icon"],[data-icon]')||pseudo('::before')||pseudo('::after');
 if(button.closest(graphical)||!needsIcon(s,hasIcon)){glyph?.remove();return;}
 const node=glyph??doc.createElement('span');
 node.className='studio-button-glyph'; node.setAttribute('aria-hidden','true');
 node.dataset.glyph=iconFor(s);
 node.toggleAttribute('data-flex',css.getComputedStyle(button).display.includes('flex'));
 if(!glyph)button.prepend(node);
}
export function installButtonIcons(doc=document){
 const root=doc.body;if(!root||root.dataset.studioButtonIcons)return;
 root.dataset.studioButtonIcons='1';
 const scan=n=>{if(n.matches?.(control))refresh(n,doc);n.querySelectorAll?.(control).forEach(b=>refresh(b,doc));};
 scan(root);
 const todo=new Set();let scheduled=false;
 new MutationObserver(records=>{
  for(const rec of records){
   const parent=rec.target.nodeType===1?rec.target:rec.target.parentElement;
   const button=parent?.closest(control);if(button)todo.add(button);
   for(const node of rec.addedNodes??[])if(node.nodeType===1&&!node.classList.contains('studio-button-glyph'))todo.add(node);
  }
  if(!scheduled&&todo.size){scheduled=true;doc.defaultView.requestAnimationFrame(()=>{scheduled=false;const batch=[...todo];todo.clear();for(const n of batch)if(n.isConnected)scan(n);});}
 }).observe(root,{subtree:true,childList:true,characterData:true});
}
if(typeof document!=='undefined')installButtonIcons();
