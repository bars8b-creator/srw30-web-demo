// Fold only the visual series groups. Never reset checks, filters or roster drafts.
const lists='#roster-selected,#roster-pool';
const headingSelector='.series-heading:not([data-roster-fold])';
const suffix=/\s*·\s*\d+\s*$/u;
const seriesName=label=>String(label).replace(suffix,'').trim();
export function seriesFoldKey(side,sortie,label){return JSON.stringify([side,sortie,seriesName(label)]);}

export function mountRosterSeriesFold(doc=document){
 const scope=doc.body;
 if(!scope||scope.dataset.rosterSeriesFold)return;
 scope.dataset.rosterSeriesFold='true';
 const collapsed=new Map();let id=0,scheduled=false;
 function updateCount(body,count){
  const selected=body.querySelectorAll('input[type="checkbox"]:checked:not(:disabled)').length;
  count.textContent=selected?'선택 '+selected:'';
  count.hidden=!selected;
 }
 function decorate(root){
  const side=root.id==='roster-selected'?'left':'right';
  for(const heading of root.querySelectorAll(headingSelector)){
   const items=[];let cursor=heading.nextElementSibling;
   while(cursor?.matches('label')){items.push(cursor);cursor=cursor.nextElementSibling;}
   if(!items.length)continue;
   const label=heading.textContent.trim();
   const key=seriesFoldKey(side,heading.closest('[data-sortie-kind]')?.dataset.sortieKind??'',label);
   heading.dataset.rosterFold='true';
   const body=doc.createElement('div');body.className='roster-series-body';body.id='roster-series-rows-'+(++id);
   heading.after(body);body.append(...items);
   const button=doc.createElement('button');button.type='button';button.className='roster-series-toggle';
   button.setAttribute('aria-controls',body.id);button.setAttribute('aria-label',label);
   const arrow=doc.createElement('span');arrow.className='roster-fold-icon';arrow.setAttribute('aria-hidden','true');
   const name=doc.createElement('span');name.className='roster-series-name';name.textContent=label;
   const count=doc.createElement('span');count.className='roster-series-count';
   const action=doc.createElement('span');action.className='roster-series-action';action.setAttribute('aria-hidden','true');
   const render=()=>{
    const open=!collapsed.get(key);
    body.hidden=!open;button.setAttribute('aria-expanded',String(open));
    arrow.textContent=open?'▾':'▸';action.textContent=open?'접기':'펼치기';
    updateCount(body,count);
   };
   button.addEventListener('click',()=>{collapsed.set(key,!collapsed.get(key));render();});
   body.addEventListener('change',()=>updateCount(body,count));
   button.append(arrow,name,count,action);heading.replaceChildren(button);render();
  }
 }
 const refresh=()=>{scheduled=false;doc.querySelectorAll(lists).forEach(decorate);};
 refresh();
 const Observer=doc.defaultView.MutationObserver;
 new Observer(records=>{
  if(scheduled)return;
  const relevant=records.some(r=>r.target.closest?.(lists)||[...r.addedNodes].some(n=>n.matches?.(lists)||n.querySelector?.(lists)));
  if(relevant){scheduled=true;doc.defaultView.requestAnimationFrame(refresh);}
 }).observe(scope,{childList:true,subtree:true});
}
if(typeof document!=='undefined')mountRosterSeriesFold();
