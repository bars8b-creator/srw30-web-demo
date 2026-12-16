import {applyScopeKey} from './game-apply-review.mjs';
const bundleSessions=new WeakMap();

export function bundleKey(status){
  const data={project_id:status.project_id,revision:status.revision};
  if(status.draft_pending&&status.draft_id)Object.assign(data,{draft_id:status.draft_id,draft_revision:status.draft_revision});
  return data;
}

export function summarize(groups){
  const lines=[];
  for(const [key,name] of [['new','신규 미션'],['intermission','인터미션'],['chart','차트 조건·설정'],['removed','차트 제외']]){
    const rows=groups[key];
    lines.push(name+' · '+rows.length+'개');
    for(const row of rows){
      lines.push('  '+row.title+'  ['+row.id+']'+(row.kind?' · '+row.kind:''));
      if(row.added?.length)lines.push('    추가  '+row.added.join(', '));
      if(row.removed?.length)lines.push('    제외  '+row.removed.join(', '));
    }
  }
  if(groups.junctions)lines.push('분기점 · '+groups.junctions+'개');
  return lines.join('\n');
}

function registrationSummary(report,groups){
  if(report.status!=='REGISTRATION_PREVIEW_ONLY')return '등록 검사 중단 · '+(report.reason||'등록 내용을 확인할 수 없습니다.');
  const lines=[`본문 합성 검사 · 원본 ${report.original_count}개 유지, 사본 ${report.copies}개, 독립 전투 ${report.independent}개`];
  const rows=groups.new.filter(row=>row.kind==='독립 전투');
  const proof=report.progression,parents=proof?.verified_parents;
  // This is a decoded first-clear gate, not a replay or a guarantee of route order.
  const matched=['INDEPENDENT_FIRST_CLEAR_ONLY','INDEPENDENT_FIRST_CLEAR_AND_TWO_FOLLOWUPS','INDEPENDENT_SELECTED_FOLLOWUPS'].includes(proof?.scope)&&proof.runtime==='NOT_RUN'&&
    report.game_writes===0&&report.save_writes===0&&/^[a-f0-9]{64}$/.test(proof.missions_sha256)&&
    rows.length>0&&rows.length===report.independent&&new Set(rows.map(row=>row.id)).size===rows.length&&
    parents&&typeof parents==='object'&&!Array.isArray(parents)&&Object.keys(parents).length===rows.length&&
    rows.every(({id})=>Object.hasOwn(parents,id)&&typeof parents[id]==='string'&&parents[id].trim()&&parents[id]!==id);
  if(matched){
    const titles=new Map([...groups.chart,...groups.intermission,...groups.new].map(row=>[row.id,row.title]));
    const label=id=>titles.get(id)&&titles.get(id)!==id?titles.get(id)+' ['+id+']':id;
    lines.push('미션 표 대조 완료 · 선행 미션 1회 클리어 조건');
    for(const {id} of rows)lines.push('  '+label(parents[id])+' → '+label(id));
  }else lines.push('선행 조건 미확인');
  lines.push('후속 분기·실제 게임 등록·해금·실행 미확인');
  return lines.join('\n');
}

export function linkedPatches(projects,chart,hero,dirtyId){
  const groups=new Map(),suggestions=new Map();
  if(!chart||!['male','female'].includes(hero))return suggestions;
  for(const row of projects){
    const link=row.patch_link;
    if(link?.chart!==chart||link.hero!==hero||!link.mission)continue;
    if(!groups.has(link.mission))groups.set(link.mission,[]);
    groups.get(link.mission).push(row.project_id);
  }
  for(const [mission,ids] of groups)for(const id of ids)
    suggestions.set(id,{mission,duplicate:ids.length>1,select:ids.length===1&&id!==dirtyId});
  return suggestions;
}

export async function openBundle({api,current,projects,apply,dirtyId,automatic=false}){
  const initial=current(),scope=applyScopeKey(initial),key=bundleKey(initial);
  const dialog=document.getElementById('game-bundle');
  if(dialog.open)return;
  bundleSessions.get(dialog)?.cleanup?.();
  const session={};bundleSessions.set(dialog,session);
  const ownsDialog=()=>bundleSessions.get(dialog)===session;
  const get=name=>dialog.querySelector('[data-bundle="'+name+'"]');
  const list=get('list'),note=get('note'),next=get('next'),detail=get('detail');
  const registration=get('registration');
  const auto=get('auto');
  registration.hidden=true;
  get('recheck').hidden=true;
  get('shares').value='';
  list.replaceChildren();
  const entries=[];
  for(const project of projects){
    const label=document.createElement('label'),input=document.createElement('input');
    input.type='checkbox';input.value=project.project_id;
    input.disabled=project.project_id===dirtyId;
    label.append(input,document.createTextNode(' '+project.name+' · '+project.project_id+(input.disabled?' (먼저 저장하세요)':'')));
    list.append(label);
    entries.push({label,input});
  }
  const active=()=>current()?.ready&&!current()?.saving&&scope===applyScopeKey(current());
  const selected=()=>[...list.querySelectorAll('input:checked')].map(i=>i.value);
  let checked=null,busy=false,finished=false,exported=false;
  const valid=()=>{if(!ownsDialog()||!dialog.open||!active())throw Error('차트가 변경됐습니다. 닫고 다시 확인하세요.');};
  function stale(){
    checked=null;
    detail.textContent='차트가 변경되어 이전 검사 결과를 사용할 수 없습니다.';
    note.textContent='차트가 변경됐습니다. 닫고 다시 확인하세요.'+
      (exported?'\n이미 생성된 파일은 남아 있습니다. 새 차트 검사 전에는 가져오기·차트 적용에 사용하지 마세요.':'');
  }
  function failure(error){
    if(!ownsDialog()||!dialog.open)return;
    if(!active())stale();else note.textContent=error.message;
  }
  function canApply(){return current()?.game_apply_available===true;}
  function requireApply(){
    valid();
    if(!canApply())throw Error(current()?.game_apply_reason||'게임 적용 가능 여부를 다시 확인하세요.');
  }
  function refresh(){
    if(!ownsDialog())return;
    const has=selected().length>0;
    auto.hidden=!has||finished;
    auto.disabled=busy||!active()||!canApply()||!!key.draft_id;
    auto.title=key.draft_id?'차트를 저장한 뒤 다시 여세요.':'모드툴을 실행한 상태에서 진행하세요.';
    next.disabled=busy||finished||!active()||(!has&&!canApply());
    next.textContent=has?(checked?'패치 묶음 만들기':'선택한 패치 검사'):'차트 적용 검토';
    get('cancel').disabled=busy;
    registration.disabled=busy||!active();
    get('verify').disabled=busy||!finished||!checked||!active()||!canApply();
    get('recheck').hidden=!(finished&&checked&&active()&&canApply());
    list.disabled=busy||finished;
  }
  function instructions(){
    note.textContent=selected().length?(key.draft_id?'차트 저장 후 자동 등록할 수 있습니다.':'자동 등록은 모드툴에서 패치를 가져온 뒤 차트를 적용합니다. 파일만 만들려면 선택한 패치 검사를 누르세요.'):
      current()?.game_apply_reason||(!current()?.has_new_mission?'신규 미션이 없는 차트는 여기서 새 슬롯을 만들지 않습니다.':'기존 미션 패치를 함께 준비하려면 저장본을 선택하세요.');
  }
  // The host validates the embedded chart. A message is only a wake-up:
  // always re-read the host's current status instead of using the payload.
  const view=dialog.ownerDocument?.defaultView;
  function syncStatus(event){
    if(!ownsDialog()||!dialog.open||event.origin!==view.location.origin||event.data?.kind!=='campaign-status'||
       event.data.project_id!==key.project_id)return;
    if(!active())stale();
    else if(!busy&&!finished&&!selected().length)instructions();
    refresh();
  }
  if(view){
    function closed(){
      // Native close events are queued; an immediate reopening owns a new session.
      if(dialog.open)return;
      session.cleanup();
      if(ownsDialog())bundleSessions.delete(dialog);
    }
    session.cleanup=()=>{
      view.removeEventListener('message',syncStatus);
      dialog.removeEventListener('close',closed);
    };
    view.addEventListener('message',syncStatus);
    dialog.addEventListener('close',closed);
  }
  list.onchange=()=>{checked=null;instructions();refresh();};
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  get('verify').onclick=async()=>{
    if(busy||!finished||!checked)return;
    try{
      requireApply();busy=true;refresh();
      note.textContent='가져온 패치 대조 중… 차트 적용은 실행하지 않았습니다.';
      const files=[...get('shares').files];
      if(files.length!==checked.patches.length)throw Error('미션마다 한 파일씩 선택하세요.');
      const shares=await Promise.all(files.map(f=>f.text()));
      requireApply();
      const result=await api('/api/game-bundle-verify',{...key,documents:selected(),plan_id:checked.plan_id,shares});
      requireApply();
      if(result.state!=='SHARE_CONTENT_MATCH'||result.plan_id!==checked.plan_id)throw Error('패치 내용을 확인할 수 없습니다.');
      dialog.close();
      await apply();
    }catch(e){failure(e);}
    finally{busy=false;refresh();}
  };
  get('cancel').onclick=()=>dialog.close();
  auto.onclick=async()=>{
    if(busy||finished||auto.disabled||auto.hidden)return;
    try{
      requireApply();
      const documents=selected();
      if(!documents.length||key.draft_id)throw Error('차트를 먼저 저장하고 기존 미션을 선택하세요.');
      busy=true;refresh();
      note.textContent='기존 미션과 차트의 변경 범위를 확인합니다.';
      const result=await api('/api/game-bundle-review',{...key,documents});
      requireApply();
      if(!result.plan_id||result.patches?.length!==documents.length||JSON.stringify(selected())!==JSON.stringify(documents))
        throw Error('현재 선택한 미션과 검사 결과가 다릅니다.');
      const summary=result.patches.map(p=>p.name+' ['+p.id+']').join('\n');
      dialog.close();
      await apply({documents,plan_id:result.plan_id},summary);
    }catch(e){failure(e);}
    finally{busy=false;refresh();}
  };
  next.onclick=async()=>{
    if(busy||finished)return;
    try{
      valid();
      const documents=selected();
      if(!documents.length){
        requireApply();
        dialog.close();
        await apply();
        return;
      }
      busy=true;refresh();
      const request={...key,documents};
      if(!checked){
        note.textContent='원본과 패치 대조 중…';
        const result=await api('/api/game-bundle-review',request);
        valid();
        if(!result.plan_id||result.patches.length!==documents.length)throw Error('선택한 미션을 모두 확인할 수 없습니다.');
        checked=result;
        note.textContent=result.patches.map(p=>p.name+' · '+p.id+' ('+p.members.join(', ')+')').join('\n')+
          '\n공식 가져오기 전 기존 패치를 보관하세요. 이 단계는 패치 파일만 생성합니다.';
      }else{
        const plan_id=checked.plan_id;
        const result=await api('/api/game-bundle-export',{...request,plan_id});
        if(!['PATCH_CREATED','PATCH_UNCHANGED'].includes(result.state)||result.plan_id!==plan_id||
           result.import_status!=='NOT_RUN'||!result.path||!Array.isArray(result.patches)||
           result.patches.length!==documents.length)throw Error('패치 묶음 생성 결과를 확인할 수 없습니다.');
        exported=true;valid();finished=true;
        get('recheck').hidden=!current()?.game_apply_available;
        note.textContent=(result.state==='PATCH_UNCHANGED'?'기존 패치 묶음 확인':'패치 묶음 생성')+' · '+result.patches.length+'건\n'+result.path+
          '\nModTool의 패치 가져오기에서 각 파일을 확인하세요. 차트 등록·세이브 준비는 실행하지 않았습니다.'+
          (get('recheck').hidden?'\n'+(current()?.game_apply_reason||'차트 적용 대기 중'):'');
      }
    }catch(e){checked=null;failure(e);}
    finally{busy=false;refresh();}
  };
  get('title').textContent=initial.name||'현재 차트';
  let chartSummary='',registrationError=null;
  registration.onclick=async()=>{
    if(busy)return;
    detail.textContent=chartSummary;
    if(note.textContent===registrationError)instructions();
    try{
      valid();busy=true;refresh();
      registration.textContent='본문 합성 검사 중…';
      const result=await api('/api/game-bundle-registration',{...key,documents:[]});
      valid();
      const report=result.registration;
      if(!report)throw Error('독립 전투 등록 정보를 확인할 수 없습니다.');
      chartSummary=summarize(result.groups);
      detail.textContent=chartSummary+'\n\n'+registrationSummary(report,result.groups);
      detail.scrollTop=detail.scrollHeight;
    }catch(e){registrationError=e.message;failure(e);}
    finally{if(ownsDialog())registration.textContent='신규 미션 합성 검사';busy=false;refresh();}
  };
  detail.textContent='차트 내역을 읽고 있습니다.';
  note.textContent='';
  let proceed=false;
  busy=true;refresh();dialog.showModal();
  try{
    const result=await api('/api/game-bundle-review',{...key,documents:[]});
    valid();chartSummary=summarize(result.groups);detail.textContent=chartSummary;
    const linked=linkedPatches(projects,key.project_id,result.story_protagonist,dirtyId);
    for(const {label,input} of entries){
      const link=linked.get(input.value);
      if(!link){
        label.append(document.createTextNode(' · 현재 차트·주인공 자동 연결 미확인 · 직접 선택 후 검사'));
        continue;
      }
      input.checked=link.select;
      label.append(document.createTextNode(' · '+link.mission+(link.duplicate?' · 사본 중 하나만 선택':link.select?' · 차트 연결':' · 미저장')));
    }
    instructions();
    if(linked.size)note.textContent='현재 차트와 주인공이 같은 편집본 중 '+selected().length+'개를 선택했습니다. 중복 사본과 미저장 문서는 제외했습니다. 자동 등록하려면 차트를 저장하고 모드툴을 열어 두세요.';
    else if(entries.length)note.textContent+='\n현재 차트·주인공의 자동 연결 정보가 없습니다. 이전 저장본은 직접 선택한 뒤 검사하세요.';
    registration.hidden=!result.groups.new.some(r=>r.kind==='독립 전투');
    // Only a unique, saved attachment for each mission can skip manual selection.
    proceed=automatic&&canApply()&&!key.draft_id&&!current().draft_pending&&
      linked.size>0&&linked.size===selected().length&&[...linked.values()].every(row=>row.select);
  }catch(e){finished=true;if(ownsDialog()&&dialog.open)detail.textContent=e.message;}
  finally{busy=false;refresh();}
  if(proceed&&ownsDialog()&&dialog.open)await auto.onclick();
}
