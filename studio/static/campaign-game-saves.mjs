export const saveModeLabel=mode=>mode==='continue'?'컨티뉴 (미션 중)':'게임 불러오기 (인터미션)';
export const slotNumber=value=>`#${String(value).padStart(3,'0')}`;
export function saveSlotLabel(row){
  const stamp=row.files?.lpi?.mtime_ns;
  const date=stamp?new Date(stamp/1e6).toLocaleString('ko-KR'):'';
  const name=row.mode==='continue'&&row.slot===0?'현재 중단 저장':slotNumber(row.slot);
  return `${name}${row.available?'':' · 파일 확인 필요'}${date?' · '+date:''}`;
}
export function targetState(catalog,root,mode,source,target,replace){
  if(!Number.isInteger(source)||!Number.isInteger(target)||target<0||target>999)return {ok:false,text:'저장할 슬롯 번호를 입력하세요.'};
  if(mode==='continue'&&target===0)return {ok:false,text:'보관 슬롯은 1번부터 선택하세요.'};
  if(source===target)return {ok:false,text:'원본과 다른 슬롯을 선택하세요.'};
  const row=catalog.slots.find(s=>s.root_id===root&&s.mode===mode&&s.slot===target);
  if(!row)return {ok:true,occupied:false,text:`새 슬롯 ${slotNumber(target)}`};
  if(!row.available)return {ok:false,occupied:false,text:'파일이 완성되지 않은 슬롯입니다. 다른 번호를 선택하세요.'};
  return {ok:Boolean(replace),occupied:true,text:`기존 슬롯 ${slotNumber(target)}${replace?' · 교체 선택됨':' · 교체 확인 필요'}`};
}
export function saveSessionMessage(session){
  if(session.mode==='continue')return `${slotNumber(session.target_slot)} 보관 완료. 게임에서 Continue를 선택하세요.${session.warning?' '+session.warning:''}`;
  return `${saveModeLabel(session.mode)} · ${slotNumber(session.target_slot)} 준비 완료. 게임에서 이 슬롯을 직접 불러오세요.${session.warning?' '+session.warning:''}`;
}
export function mountGameSavePicker({api,document:doc=document}){
  const dialog=doc.createElement('dialog');dialog.className='mission-dialog game-save-dialog';
  dialog.innerHTML=`<div class="save-dialog-title"><h2>게임 적용 · 세이브 선택</h2><button type="button" data-close aria-label="세이브 선택 닫기">×</button></div>
    <label>시작 방식<select data-mode><option value="intermission">게임 불러오기 (인터미션)</option><option value="continue">컨티뉴 (미션 중)</option></select></label>
    <label>저장 위치<select data-root></select></label>
    <label>불러올 세이브<select data-source></select></label>
    <label>저장할 슬롯<input data-target type="number" min="0" max="999" step="1"></label>
    <p data-target-status role="status"></p>
    <label data-replace-wrap hidden class="save-replace"><input data-replace type="checkbox">이 슬롯의 기존 저장을 교체</label>
    <p class="small" data-description></p>
    <p data-error role="alert"></p><div class="save-dialog-actions"><button type="button" data-confirm>슬롯 준비하고 적용</button><button type="button" data-only>세이브 준비 없이 게임에 적용</button><button type="button" data-close>취소</button></div>`;
  doc.body.append(dialog);
  const get=name=>dialog.querySelector(`[data-${name}]`);
  let catalog=null,resolve=null,freshIntermission=false;
  const option=(value,text,disabled=false)=>{const e=doc.createElement('option');e.value=value;e.textContent=text;e.disabled=disabled;return e;};
  function finish(value){if(!resolve)return;const done=resolve;resolve=null;dialog.close();done(value);}
  function paintTarget(){
    const source=get('source').value===''?NaN:Number(get('source').value),target=get('target').value===''?NaN:Number(get('target').value);
    const state=targetState(catalog,get('root').value,get('mode').value,source,target,!freshIntermission&&get('replace').checked);
    get('target-status').textContent=state.text;get('replace-wrap').hidden=freshIntermission||!state.occupied;
    get('confirm').disabled=!state.ok||!catalog.slots.some(s=>s.root_id===get('root').value&&s.mode===get('mode').value&&s.slot===source&&s.available);
  }
  function paintSource(){
    const rid=get('root').value,mode=get('mode').value;
    get('description').textContent=mode==='continue'?'선택한 중단 저장을 보관 슬롯에 복사하고 게임의 Continue로 불러올 수 있게 준비합니다.':'원본 세이브는 보존합니다. 게임 실행 후 준비한 슬롯을 직접 불러오세요.';
    const rows=catalog.slots.filter(s=>s.root_id===rid&&s.mode===mode);
    get('source').replaceChildren(...rows.map(s=>option(String(s.slot),saveSlotLabel(s),!s.available)));
    const first=rows.find(s=>s.available);if(first)get('source').value=String(first.slot);
    else{const empty=option('',mode==='continue'?'미션 중 저장이 없습니다.':'인터미션 저장이 없습니다.',true);empty.selected=true;get('source').replaceChildren(empty);}
    const next=catalog.recommendations.find(s=>s.root_id===rid&&s.mode===mode);
    get('target').value=next?String(next.slot):'';get('replace').checked=false;paintTarget();
  }
  for(const button of dialog.querySelectorAll('[data-close]'))button.onclick=()=>finish(null);
  dialog.addEventListener('cancel',event=>{event.preventDefault();finish(null);});
  get('mode').onchange=paintSource;get('root').onchange=paintSource;
  get('source').onchange=()=>{get('replace').checked=false;paintTarget();};
  get('target').oninput=()=>{get('replace').checked=false;paintTarget();};get('replace').onchange=paintTarget;
  get('only').onclick=()=>finish({selection:null});
  get('confirm').onclick=()=>{paintTarget();if(get('confirm').disabled)return;finish({selection:{root_id:get('root').value,mode:get('mode').value,
    source_slot:Number(get('source').value),target_slot:Number(get('target').value),token:catalog.token,replace:!freshIntermission&&get('replace').checked}});};
  return {async open({launch=false,freshIntermission:required=false}={}){
    if(resolve)return null;
    freshIntermission=required;
    catalog=await api('/api/campaign/game-save-catalog');
    get('root').replaceChildren(...catalog.roots.filter(r=>r.available).map(r=>option(r.id,r.label)));
    const preferred=catalog.slots.find(s=>s.mode==='intermission'&&s.available)||catalog.slots.find(s=>s.available);
    if(preferred){get('root').value=preferred.root_id;get('mode').value=freshIntermission?'intermission':preferred.mode;}
    else get('mode').value='intermission';
    get('error').textContent='';get('confirm').textContent=launch?'슬롯 준비':'슬롯 준비하고 적용';get('only').hidden=launch||freshIntermission;get('mode').disabled=freshIntermission;
    paintSource();dialog.showModal();return new Promise(done=>{resolve=done;});
  }};
}
