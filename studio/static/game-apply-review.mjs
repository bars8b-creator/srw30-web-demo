const stageText={
  pending:'대기',checking:'확인 중',ready:'확인됨',running:'진행 중',saved:'저장됨',
  applied:'게임 파일 반영 완료',unchanged:'추가 파일 변경 없음',prepared:'슬롯 준비 완료',
  skipped:'요청 안 함',failed:'실패',blocked:'중단',unknown:'결과 확인 필요'
};
const applyLabels=['save','preflight','game','slot'];
const stepLabels={save:'편집본 저장',preflight:'적용 전 확인',game:'Steam 게임 파일 적용',slot:'세이브 슬롯 준비'};
const patchLabels={save:'현재 편집 스냅샷',preflight:'파일 준비 확인',game:'패치 파일 생성',slot:'ModTool 가져오기'};
const runtimeLimit='실게임 판정: 이 검사는 실제 등록·해금·전투 실행을 확인한 결과가 아닙니다.';
export function independentApplyReview(response){
  const proof=response?.registration,p=proof?.progression;
  const rows=proof?.independent===1?[proof.registered_mission]:
    Array.isArray(proof?.registered_missions)?proof.registered_missions:[];
  const row=rows.at(-1),ids=new Set(rows.map(item=>item?.id));
  const parent=p?.verified_parents?.[rows[0]?.id];
  const missionId=id=>typeof id==='string'&&/^m\d_\d{2}_[0-9a]\d{3}$/.test(id);
  const hash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
  const lines=['신규 미션 · 적용 전 출력 후보 검사'];
  const valid=proof?.status==='REGISTRATION_PREVIEW_ONLY'&&rows.length>0&&rows.length===proof.independent&&
    proof.game_writes===0&&proof.save_writes===0&&p?.runtime==='NOT_RUN'&&
    ['INDEPENDENT_FIRST_CLEAR_ONLY','INDEPENDENT_FIRST_CLEAR_AND_TWO_FOLLOWUPS','INDEPENDENT_SELECTED_FOLLOWUPS'].includes(p.scope)&&
    hash(proof.recipe_sha256)&&hash(proof.content_sha256)&&hash(p.missions_sha256)&&
    ids.size===rows.length&&missionId(parent)&&!ids.has(parent)&&
    Object.keys(p.verified_parents).length===rows.length&&
    rows.every((item,i)=>missionId(item?.id)&&typeof item.title==='string'&&item.title.trim()&&
      (!i||p.verified_parents[item.id]===rows[i-1].id))&&
    (p.scope!=='INDEPENDENT_FIRST_CLEAR_AND_TWO_FOLLOWUPS'||parent==='m0_01_1001');
  if(!valid)return [...lines,'제목·후속 해금·원본 조건 보존: 확인 근거 미전달 또는 불일치',runtimeLimit].join('\n');
  lines[0]='신규 독립 미션 · 적용 전 출력 후보 검사';
  for(const [i,item] of rows.entries())lines.push((rows.length===1?'신규 제목: ':String(i+1)+'. ')+item.title+' ['+item.id+']');
  const gate=p.outgoing_gates,targets=gate?.targets;
  const names=new Map((Array.isArray(response.groups?.chart)?response.groups.chart:[]).map(item=>[item.id,item.title]));
  lines.push('선행 미션: '+(names.get(parent)||parent));
  const selected=p.scope==='INDEPENDENT_SELECTED_FOLLOWUPS'&&gate?.after_mission===row.id&&
    hash(gate.condition_sha256)&&Array.isArray(targets)&&targets.length>0&&new Set(targets).size===targets.length&&
    targets.every(id=>/^m\d_\d{2}_[0-9a]\d{3}$/.test(id)&&id!==parent&&!ids.has(id));
  const confirmed=selected||p.scope==='INDEPENDENT_FIRST_CLEAR_AND_TWO_FOLLOWUPS'&&gate?.after_mission===row.id&&
    hash(gate.condition_sha256)&&Array.isArray(targets)&&targets.length===2&&new Set(targets).size===2&&
    ['m0_01_0102','m0_01_0203'].every(id=>targets.includes(id));
  if(confirmed){
    lines.push('완료 후 추가 해금 조건 대상:');
    for(const id of targets){const title=names.get(id);lines.push('  '+(typeof title==='string'&&title.trim()?title+' ['+id+']':id));}
    // The server checks original rows and reads the appended conditions back.
    lines.push('원본 조건 유지: 서버 합성 검사에서 확인 · 각 후속에 신규 미션 클리어 조건만 추가');
  }else if(p.scope==='INDEPENDENT_FIRST_CLEAR_ONLY'&&!gate)lines.push('후속 미션에 추가한 조건 없음');
  else lines.push('두 후속 해금·원본 조건 보존: 확인 근거 없음');
  return [...lines,runtimeLimit].join('\n');
}
export function applySourceFingerprint(status){
  if(!status||typeof status.current_sha256!=='string'||status.expected_current!==true)return null;
  return JSON.stringify([status.game_path,status.target,status.state,status.trial_id??null,status.current_sha256,
    (status.outputs??[]).map(({target,current_sha256,expected_current})=>[target,current_sha256,expected_current]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))]);
}
export function applyScopeKey(status){
  return JSON.stringify([status?.project_id??null,status?.revision??null,status?.draft_id??null,status?.draft_revision??null]);
}
export function chartApplyOutcome(result){
  if(result?.cancelled)return null;
  const slot=result?.slot;
  return {
    save:result?.saved===true?'saved':'unknown',
    preflight:result?.preflight===true?'ready':result?.preflight===false?'blocked':'unknown',
    game:result?.game_output==='APPLIED'?'applied':result?.game_output==='UNCHANGED'?'unchanged':result?.error&&result?.apply_requested===false?'blocked':'unknown',
    slot:slot?.status==='READY'?'prepared':slot?.status==='FAILED'?'failed':slot?.status==='SKIPPED'?'skipped':'unknown',
    slotDetail:slot?.message??'',notice:result?.error??result?.warning??''
  };
}
export function createGameApplyReview(find){
  const dialog=find('game-apply-review');
  const next=find('game-apply-review-confirm');
  const close=find('game-apply-review-close');
  const details=find('game-apply-review-comparison');
  let state={},newMissionReview=false;
  function paint(){
    const patch=state.mode==='mission-patch',title=patch?'미션 패치 파일 준비':'게임 적용 전 검수';find('game-apply-review-title').textContent=title;
    for(const button of dialog.querySelectorAll?.('.studio-window-titlebar button')??[]){const action=button.textContent.trim()==='×'?'닫기':'확대·복원';button.title=title+' '+action;button.setAttribute('aria-label',title+' '+action);}
    const section=dialog.querySelector?.('.game-apply-review-panels section'),note=section?.querySelector('p:not([id])'),heading=section?.querySelector('strong'),summary=details.querySelector?.('summary');
    if(note)note.textContent=patch?'모드 자동 등록은 실행 중인 모드툴을 사용합니다. 홈의 파일 생성만으로는 게임·세이브를 변경하지 않습니다.':'게임을 완전히 종료해야 적용할 수 있습니다. 파일을 바꾸기 전에 백업합니다.';
    if(heading)heading.textContent=patch?'패치 파일과 가져오기':'적용 대상과 복구';
    section?.setAttribute('aria-label',patch?'패치 파일과 가져오기':'적용 대상과 복구');
    if(summary)summary.textContent=patch?'현재 편집값 / 패치 파일 구성':'원본과 편집값 / 출력 검사';
    for(const key of applyLabels){
      const value=state[key]??'pending', node=find('game-apply-review-'+key);
      node.textContent=({snapshot:'편집본 저장 안 함',patch_created:'패치 파일 생성 완료',patch_unchanged:'동일 패치 파일 재사용',registered:'모드 등록 확인',not_run:'가져오기 미실행'})[value]??stageText[value]??stageText.unknown;
      if(node.previousElementSibling)node.previousElementSibling.textContent=(patch?patchLabels:stepLabels)[key];
      node.dataset.stage=value;
    }
    find('game-apply-review-context').textContent=state.context??'';
    find('game-apply-review-target').textContent=state.target??'연결된 Steam SRW30 설치';
    const detail=state.detail??'아직 출력할 변경을 검증하지 않았습니다.';
    find('game-apply-review-detail').textContent=!patch&&(newMissionReview||state.registrationReview)?
      detail+'\n\n'+independentApplyReview(state.registrationReview):detail;
    find('game-apply-review-slot-detail').textContent=state.slotDetail??'';
    find('game-apply-review-notice').textContent=state.notice??'';
  }
  function update(values){
    // A new comparison without its own proof must not inherit a previous successful proof.
    if(Object.hasOwn(values,'detail')&&!Object.hasOwn(values,'registrationReview'))state.registrationReview=null;
    state={...state,...values};paint();
  }
  function finish(values){
    update(values);next.hidden=true;close.textContent='닫기';
    close.onclick=()=>dialog.close();
    if(!dialog.open)dialog.showModal();
    close.focus();
  }
  return {
    start(values){state={...values};newMissionReview=values.mode!=='mission-patch'&&values.slot==='pending';details.open=false;paint();},
    update,finish,
    get:(key)=>state[key],
    async confirm(values){
      update(values);details.open=Boolean(values.expand);next.textContent=values.confirmLabel??'게임에 적용';next.hidden=false;next.disabled=state.preflight!=='ready';close.textContent='취소';
      return new Promise(resolve=>{
        let chosen=false; next.onclick=()=>{if(!next.disabled){chosen=true;dialog.close();}};
        close.onclick=()=>dialog.close();
        dialog.addEventListener('close',()=>resolve(chosen),{once:true});
        dialog.showModal();close.focus();
      });
    }
  };
}
