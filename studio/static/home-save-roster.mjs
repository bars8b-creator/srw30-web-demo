import {saveSlotLabel} from './campaign-game-saves.mjs';

export function ownedSaveLabel(slot, rootLabel='') {
  const display=slot.files?.lpi?.display;
  const rowLabel=saveSlotLabel(slot);
  const label=slot.files?.lpi?.mtime_ns?rowLabel.replace(' · ',' · 파일 수정 '):rowLabel;
  return [rootLabel, label, Number.isInteger(display?.cleared)?`미션 ${display.cleared}개 클리어`:'', display?.location].filter(Boolean).join(' · ');
}
const notices={
  NOT_RUNNING:'SRW30을 실행하고 이 슬롯을 불러온 뒤 다시 눌러줘.',
  NOT_READY:'전략 페이즈가 열리면 다시 눌러줘.',
  ROSTER_NOT_READY:'현재 아군 명단을 아직 확인하지 못했어.',
  CATALOG_NOT_READY:'게임·모드 자료 준비가 끝난 뒤 다시 눌러줘.',
  BINARY_MISMATCH:'현재 게임 버전에서 명단을 확인할 수 없어.',
  LOADED_CODE_MISMATCH:'현재 실행 구성에서 명단 읽기를 확인할 수 없어.',
};
export function mountHomeSaveRoster({api,doc=document,storage=localStorage}) {
  const get=id=>doc.getElementById(id), dlg=get('home-roster-dialog');
  const choose=get('home-roster-choice'), select=get('home-roster-slot'), load=get('home-roster-load'), prepare=get('home-roster-choices');
  const status=get('home-roster-state'), note=get('home-roster-note'), list=get('home-roster-list');
  let catalog=null, activePath='', epoch=0;
  const selected=()=>catalog?.slots[Number(select.value)];
  function reset() {catalog=null;list.replaceChildren();select.replaceChildren();prepare.hidden=true;status.textContent='세이브 미연동 · 기존 방식으로 편집';note.textContent='';}
  function open(prompt=false) {
    if(!activePath||dlg.open)return;
    note.textContent='';choose.hidden=!prompt;prepare.hidden=true;dlg.showModal();
    if(!prompt)void fetchSlots();
  }
  async function fetchSlots() {
    const revision=++epoch;
    choose.hidden=true;prepare.hidden=false;load.disabled=true;list.replaceChildren();select.replaceChildren();
    note.textContent='저장 슬롯을 확인하는 중…';
    try {
      const next=await api('/api/game-home-roster',{});
      if(epoch!==revision||!dlg.open)return;
      catalog=next;
      const empty=doc.createElement('option');empty.value='';empty.textContent=next.slots.length?'저장 슬롯 선택':'불러올 수 있는 전략 페이즈 저장 없음';select.append(empty);
      next.slots.forEach((row,i)=>{const option=doc.createElement('option');option.value=String(i);option.textContent=ownedSaveLabel(row,next.roots.find(r=>r.id===row.root_id)?.label);select.append(option);});
      note.textContent=next.slots.length?'슬롯을 하나 골라줘.':'게임에서 전략 페이즈를 저장하면 여기 표시돼.';
    } catch(error) {if(epoch===revision&&dlg.open)note.textContent=error.message;}
  }
  function dismiss() {++epoch;dlg.close();}
  const remember=()=>{try{storage.setItem('srw30-home-roster-invitation',activePath);}catch{}};
  get('home-roster-open').onclick=()=>open();
  get('home-roster-skip').onclick=()=>{remember();dismiss();};
  get('home-roster-yes').onclick=()=>{remember();void fetchSlots();};
  get('home-roster-close').onclick=dismiss;
  dlg.addEventListener('cancel',()=>{++epoch;});
  select.onchange=()=>{
    ++epoch;
    const row=select.value===''?null:selected();list.replaceChildren();
    load.disabled=!row;
    status.textContent=row?`${ownedSaveLabel(row)} · 게임에서 불러오기 대기`:'세이브 미연동 · 기존 방식으로 편집';
    note.textContent=row?'게임에서 이 슬롯을 불러와 전략 페이즈에 들어간 뒤, 아래 버튼을 눌러줘.':'슬롯을 하나 골라줘.';
  };
  load.onclick=async()=>{
    const row=select.value===''?null:selected();if(!row)return;
    const revision=++epoch;
    const restore=()=>{if(epoch===revision&&dlg.open)load.disabled=false;};
    load.disabled=true; list.replaceChildren(); note.textContent='현재 게임의 아군 명단을 확인하는 중…';
    status.textContent=`${ownedSaveLabel(row)} · 명단 확인 중`;
    try {
      const result=await api('/api/game-home-roster',{root_id:row.root_id,slot:row.slot,token:catalog.token,load_confirmed:true});
      if(epoch!==revision||!dlg.open)return;
      if(result.status!=='CURRENT_GAME_ROSTER'){
        status.textContent=`${ownedSaveLabel(row)} · 명단 미확인`;
        note.textContent=notices[result.status]??'현재 게임 명단을 확인하지 못했어. 전략 페이즈에서 다시 시도해줘.';
        return;
      }
      for(const entry of result.rows){const line=doc.createElement('li');line.textContent=`${entry.robot} · ${entry.pilot}`;list.append(line);}
      status.textContent=`${ownedSaveLabel(row)} · 현재 게임 명단 ${result.rows.length}쌍`;
      note.textContent='게임에 현재 불러온 명단이야. 슬롯 일치는 자동 확인하지 않아.';
    } catch(error) {
      if(epoch===revision&&dlg.open){status.textContent=`${ownedSaveLabel(row)} · 명단 미확인`;note.textContent=error.message;}
    } finally {restore();}
  };
  return {connected(path,{prompt=false}={}){
    const next=path||'';
    if(next!==activePath){++epoch;if(dlg.open)dlg.close();activePath=next;reset();}
    get('home-roster-open').disabled=!activePath;
    let greeted=null;try{greeted=storage.getItem('srw30-home-roster-invitation');}catch{}
    if(prompt&&activePath&&greeted!==activePath)open(true);
  }};
}

