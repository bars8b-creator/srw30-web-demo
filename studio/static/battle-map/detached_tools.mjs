// Detached windows mirror owner controls; the owner remains the only document writer.
const controls='button,input,select,textarea,summary,[role=button]';
function controlKey(el,index){
 return JSON.stringify([index,el.tagName,el.type,el.id,el.name,el.getAttribute('aria-label'),el.disabled===true,el.readOnly===true,
  Object.entries(el.dataset).filter(([k])=>!k.startsWith('tool')).sort(),el.closest('label')?.firstChild?.textContent?.trim(),
  el.tagName==='SELECT'?[...el.options].map(o=>[o.value,o.disabled]):el.tagName==='BUTTON'?el.textContent:null]);
}
export class ToolEventQueue{
 constructor(send){this.send=send;this.pending=[];this.flight=null;this.serial=0;this.revision=0;this.keys=[];}
 push(event){
  const last=this.pending.at(-1);
  if(['input','change'].includes(event.type)&&last?.type===event.type&&last.controlKey===event.controlKey)this.pending[this.pending.length-1]=event;
  else this.pending.push(event);
  this.flush();
 }
 accept(snapshot){
  this.revision=snapshot.revision;this.keys=snapshot.control_keys;
  if(this.flight&&snapshot.reply?.request===this.flight.request){
   if(!snapshot.reply.accepted&&(this.flight.event.retries??0)<3)this.pending.unshift({...this.flight.event,retries:(this.flight.event.retries??0)+1});
   this.flight=null;
  }
 }
 flush(){
  if(this.flight||!this.revision)return;
  while(this.pending.length){
   const event=this.pending.shift();if(this.keys[event.index]!==event.controlKey)continue;
   this.flight={request:++this.serial,event};
   this.send({...event,kind:'event',revision:this.revision,request:this.flight.request});return;
  }
 }
 latest(index,key){return [...(this.flight?[this.flight.event]:[]),...this.pending].reverse().find(e=>e.index===index&&e.controlKey===key&&['input','change'].includes(e.type));}
 clear(){this.pending=[];this.flight=null;this.revision=0;this.keys=[];}
}
function patchMirror(target,source){
 if(target.nodeType!==source.nodeType||target.nodeName!==source.nodeName){target.replaceWith(source.cloneNode(true));return;}
 if(target.nodeType!==1){if(target.nodeValue!==source.nodeValue)target.nodeValue=source.nodeValue;return;}
 for(const a of [...target.attributes])if(!source.hasAttribute(a.name))target.removeAttribute(a.name);
 for(const a of source.attributes)if(target.getAttribute(a.name)!==a.value)target.setAttribute(a.name,a.value);
 [...source.childNodes].forEach((next,i)=>{const old=target.childNodes[i];if(old)patchMirror(old,next);else target.append(next.cloneNode(true));});
 while(target.childNodes.length>source.childNodes.length)target.lastChild.remove();
 if(['INPUT','SELECT','TEXTAREA'].includes(target.tagName)&&target.type!=='file'&&target.value!==source.value)target.value=source.value;
 if(target.tagName==='INPUT')target.checked=source.checked;
}
export function sameToolDocument(before,after){
 const a=before?.battle_workspace,b=after?.battle_workspace;
 return !!a&&!!b&&typeof before.project_id==='string'&&before.project_id===after.project_id&&
  before.story_protagonist===after.story_protagonist&&a.mission_id===b.mission_id&&
  a.editor_story_protagonist===b.editor_story_protagonist&&JSON.stringify(a.source_context)===JSON.stringify(b.source_context);
}
export function validPacket(p,revision,count){
 return p&&p.kind==='event'&&p.revision===revision&&Number.isInteger(p.index)&&p.index>=0&&p.index<count&&['click','input','change','keydown'].includes(p.type)&&typeof p.value==='string'&&p.value.length<=20000;
}
export function bindDetached(root,state,isCurrent=()=>true){
 const view=root.ownerDocument.defaultView;
 const peer=state.toolsPeer??={id:crypto.randomUUID().replaceAll('-',''),revision:0};
 peer.root=root;peer.isCurrent=isCurrent;
 peer.scope=JSON.stringify([state.toolOwner,state.wave,state.unit,state.settings]);
 const windowURL='/srw30-web-demo/studio/static/detached-tools.html#'+peer.id;
 root.parentElement.querySelector('[data-open-tools]')?.setAttribute('data-tools-url',windowURL);
 const snapshot=()=>{
  if(!peer.channel)return;
  if(!peer.root?.isConnected||!peer.isCurrent()){peer.channel.postMessage({kind:'inactive'});return;}
  const body=peer.root.querySelector('.battle-floating-body');if(!body)return;
  const copy=body.cloneNode(true),real=[...body.querySelectorAll(controls)],clones=[...copy.querySelectorAll(controls)];
  const keys=real.map((el,i)=>peer.scope+controlKey(el,i));
  real.forEach((el,i)=>{const twin=clones[i];twin.dataset.toolControl=String(i);
   twin.dataset.toolKey=keys[i];
   if(el.tagName==='INPUT'){twin.setAttribute('value',el.value);twin.toggleAttribute('checked',el.checked);}
   if(el.tagName==='TEXTAREA')twin.textContent=el.value;
   if(el.tagName==='SELECT')[...twin.options].forEach((o,j)=>o.toggleAttribute('selected',el.options[j].selected));
  });
  peer.controls=real;peer.revision++;
  peer.channel.postMessage({kind:'snapshot',revision:peer.revision,html:copy.innerHTML,control_keys:keys,reply:peer.reply});
 };
 peer.snapshot=snapshot;
 const attach=()=>{state.floatingTools.detached=false;root.hidden=!!state.floatingTools.closed;};
 if(!peer.channel){
  peer.channel=new BroadcastChannel('srw30-tools-'+peer.id);
  peer.channel.onmessage=event=>{
   const p=event.data;
   if(p?.kind==='ready'){peer.ready=true;if(state.floatingTools.detached&&peer.root)peer.root.hidden=true;peer.snapshot();return;}
   if(p?.kind==='closed'){peer.ready=false;state.floatingTools.detached=false;state.floatingTools.closed=true;if(peer.root)peer.root.hidden=true;return;}
   if(!peer.root?.isConnected||!peer.isCurrent()){peer.snapshot();return;}
   const reject=()=>{if(Number.isSafeInteger(p?.request))peer.reply={request:p.request,accepted:false};peer.snapshot();};
   if(!validPacket(p,peer.revision,peer.controls?.length??0)||!Number.isSafeInteger(p.request)||p.request<1){reject();return;}
   const el=peer.controls[p.index];if(!el?.isConnected||el.disabled||el.readOnly||p.controlKey!==peer.scope+controlKey(el,p.index)){reject();return;}
   if(['INPUT','SELECT','TEXTAREA'].includes(el.tagName)){el.value=p.value;if(el.type==='checkbox'||el.type==='radio')el.checked=p.checked===true;}
   if(p.type==='click')el.click();
   else if(p.type==='keydown'&&['Enter',' ','Escape','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(p.key))el.dispatchEvent(new KeyboardEvent('keydown',{key:p.key,bubbles:true}));
   else if(p.type!=='keydown')el.dispatchEvent(new Event(p.type,{bubbles:true}));
   peer.reply={request:p.request,accepted:true};setTimeout(()=>peer.snapshot(),0);
  };
 }
 peer.observer?.disconnect();peer.observer=new MutationObserver(()=>{clearTimeout(peer.timer);peer.timer=setTimeout(snapshot,35);});
 peer.observer.observe(root,{childList:true,subtree:true,attributes:true});
 peer.detach=async()=>{
  try{
   if(view.pywebview?.api?.open_tools)await view.pywebview.api.open_tools(peer.id);
   else {peer.window=view.open('/srw30-web-demo/studio/static/detached-tools.html#'+peer.id,'srw30-tools-'+peer.id,'popup,width=500,height=680');if(!peer.window)throw new Error('팝업 창을 허용한 뒤 다시 누르세요.');}
   state.floatingTools.detached=true;state.floatingTools.closed=false;root.hidden=!!peer.ready;setTimeout(snapshot,100);
  }catch(error){attach();view.alert(error.message);}
 };
 root.hidden=!!(state.floatingTools.closed||state.floatingTools.detached&&peer.ready);
 if(state.floatingTools.detached)setTimeout(snapshot,0);
 return peer.detach;
}

export function runDetached(){
 const id=location.hash.slice(1);if(!/^[a-f0-9]{32}$/.test(id))return;
 const channel=new BroadcastChannel('srw30-tools-'+id),body=document.querySelector('#tools-body');
 const queue=new ToolEventQueue(packet=>channel.postMessage(packet));
 channel.onmessage=({data:p})=>{
  if(p?.kind==='inactive'){queue.clear();body.innerHTML='<p>편집 대상이 변경됐습니다. 현재 미션에서 편집 도구를 다시 여세요.</p>';return;}
  if(p?.kind!=='snapshot'||typeof p.html!=='string'||p.html.length>4000000||!Array.isArray(p.control_keys))return;
  const active=document.activeElement,index=active?.dataset.toolControl,selection=typeof active?.selectionStart==='number'?[active.selectionStart,active.selectionEnd]:null;
  queue.accept(p);
  const copy=body.cloneNode(false);copy.innerHTML=p.html;
  for(const el of copy.querySelectorAll('[data-tool-control]')){
   const pending=queue.latest(Number(el.dataset.toolControl),el.dataset.toolKey);
   if(pending&&['INPUT','SELECT','TEXTAREA'].includes(el.tagName)){el.value=pending.value;if(el.type==='checkbox'||el.type==='radio')el.checked=pending.checked===true;}
  }
  const scroll=body.scrollTop;patchMirror(body,copy);body.scrollTop=scroll;
  const next=index!=null?body.querySelector(`[data-tool-control="${index}"]`):null;
  if(next){next.focus({preventScroll:true});if(selection&&typeof next.setSelectionRange==='function'&&['text','search','textarea'].includes(next.type))next.setSelectionRange(...selection);}
  queue.flush();
 };
 for(const type of ['click','input','change','keydown'])body.addEventListener(type,event=>{
  const target=event.target.closest('[data-tool-control]');if(!target)return;
  if(type==='click'&&!target.matches('button,summary,[role=button]'))return;
  if(type==='keydown'&&!['Enter',' ','Escape','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
  if(type==='click')event.preventDefault();
  queue.push({index:Number(target.dataset.toolControl),controlKey:target.dataset.toolKey,type,value:String(target.value??''),checked:target.checked===true,key:event.key});
 });
 document.querySelector('#fold').onclick=()=>{body.hidden=!body.hidden;document.querySelector('#fold').textContent=body.hidden?'펼치기':'접기';window.pywebview?.api?.fold_tools?.(id,body.hidden);};
 document.querySelector('#close').onclick=()=>window.pywebview?.api?.close_tools?window.pywebview.api.close_tools(id):window.close();
 addEventListener('pagehide',()=>{channel.postMessage({kind:'closed'});channel.close();});
 channel.postMessage({kind:'ready'});
}
