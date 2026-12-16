const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const kindNames={choice:'하나 선택',parallel:'동시 진행',all:'모두 완료 후 합류',any:'하나 이상 완료 후 합류'};

export function mountMissionProgression({panel,getDocument,request,onChanged,onChart}){
  let loadedOwner=null,loadedCapsule=null,serial=0,syncSerial=0;const appliedVersions=new Map();
  const current=(owner,capsule)=>owner===getDocument()&&owner?.campaign_workspace===capsule;
  function render(profile){
    panel.hidden=false;
    if(profile.status!=='BOUND'){panel.innerHTML='<p>이 미션의 차트 연결을 확인해야 합니다.</p>';return;}
    const title=id=>esc(profile.titles?.[id]??id),members=(ids,mode)=>`${mode==='any'?'하나 이상':'모두'}: ${ids.map(title).join(' · ')||'추가 조건 없음'}`;
    panel.innerHTML=`<h3>차트 진행 조건</h3><p>적용본 · 개정 ${esc(profile.revision)}</p>${profile.missions.map(row=>`<div class="mission-progress-rule"><p>선행 ${row.prerequisites?members(row.prerequisites.mission_ids,row.prerequisites.mode):'원본 유지'}</p>${row.junctions.map(g=>`<p><strong>${esc(g.title)} · ${kindNames[g.kind]}</strong><br>${members(g.inputs,g.kind==='any'?'any':'all')}${g.kind==='choice'?`<br>경로 선택: ${esc(g.path.label)}`:''}${g.path.condition.mission_ids.length?`<br>추가 ${members(g.path.condition.mission_ids,g.path.condition.mode)}`:''}</p>`).join('')}${row.needs_connection?'<p class="warning">차트 연결을 완료하세요.</p>':''}</div>`).join('')}<p class="hint">${profile.native_output.status==='CONDITIONS_COMPILED'?'진행 조건 작성 검사 완료 · 게임 반영 대기':'게임 진행 반영 준비 중'+(profile.native_output.blockers?.[0]?.message?': '+esc(profile.native_output.blockers[0].message):'')}</p><button data-open-chart>차트에서 수정</button>`;
    const button=panel.querySelector('[data-open-chart]');if(button)button.onclick=()=>onChart?.();
  }
  async function refresh(){
    const owner=getDocument(),capsule=owner?.campaign_workspace;
    if(!capsule){serial++;loadedOwner=null;loadedCapsule=null;panel.hidden=true;panel.innerHTML='';return;}
    const latest=appliedVersions.get(capsule.project.project_id);
    if(latest>capsule.project.revision)return applied(capsule.project.project_id,latest);
    if(owner===loadedOwner&&capsule===loadedCapsule)return;
    const ticket=++serial;panel.hidden=false;panel.innerHTML='<p>차트 적용본의 진행 조건을 확인하고 있습니다.</p>';
    try{const profile=await request('/api/campaign/story-progress',{document:owner});
      if(ticket!==serial||!current(owner,capsule))return;
      if(profile.needs_refresh)return applied(profile.project_id,profile.canonical_revision);
      loadedOwner=owner;loadedCapsule=capsule;render(profile);
    }catch(error){if(ticket===serial&&current(owner,capsule))panel.innerHTML=`<p>차트 조건 확인 실패: ${esc(error.message)}</p>`;}
  }
  async function applied(projectId,revision){
    appliedVersions.set(projectId,Math.max(revision,appliedVersions.get(projectId)??0));
    const owner=getDocument(),capsule=owner?.campaign_workspace;
    if(capsule?.project?.project_id!==projectId)return;
    const ticket=++syncSerial;serial++;panel.hidden=false;panel.innerHTML='<p>새 차트 적용본을 연결하고 있습니다.</p>';
    try{const result=await request('/api/campaign/attach-story',{project_id:projectId,document:owner});
      if(ticket!==syncSerial||!current(owner,capsule))return;
      const next=result.document.campaign_workspace;
      if(next.project.project_id!==projectId||!Number.isSafeInteger(next.project.revision)||next.project.revision<revision)throw Error('최신 차트 개정을 다시 확인하세요.');
      owner.campaign_workspace=next;loadedOwner=owner;loadedCapsule=next;onChanged?.(owner);render(result.mission_progression);if(result.mission_progression.needs_refresh)return applied(projectId,result.mission_progression.canonical_revision);
    }catch(error){if(ticket===syncSerial&&current(owner,capsule)){loadedOwner=null;loadedCapsule=null;panel.innerHTML=`<p>차트 적용본 연결 실패: ${esc(error.message)}</p><button data-retry-chart>다시 연결</button>`;panel.querySelector('[data-retry-chart]').onclick=()=>applied(projectId,revision);}}
  }
  return {refresh,applied};
}

export function acceptIntermissionCommit(event,frame,origin){
  const data=event.data;if(!frame||event.source!==frame.contentWindow||event.origin!==origin||data?.kind!=='intermission-project-saved'||!Number.isSafeInteger(data.revision)||data.revision<0)return null;
  const url=new URL(frame.src,origin);
  if(url.origin!==origin||url.pathname!=='/srw30-web-demo/studio/intermission.html'||data.project_id!==url.searchParams.get('project')||data.mission_id!==url.searchParams.get('mission'))return null;
  return {projectId:data.project_id,revision:data.revision};
}
