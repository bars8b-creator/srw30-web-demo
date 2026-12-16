const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const groups=['A','B','C'];
export const conditionGroupLabels={A:'단독 허용 · OR',B:'필수 묶음 · AND',C:'선택 묶음 · OR',opaque:'특수 조건'};

export function progressionSummary(view,id){
  const requests=view.progression_contract?.missions?.[id]?.requests??[];
  if(!requests.length)return view.project?.state?.missions?.[id]?.native_lifecycle?'원본 공개·폐쇄·긴급 전환 설정 수정':'원본 조건 유지 · 편집한 선행 없음';
  const label=mid=>view.nodes.find(n=>(n.logical_id??n.id)===mid)?.title??mid;
  const gates=view.project?.state?.junctions??{};
  return requests.map(r=>r.needs_connection?'연결 필요':
    `${r.junction_id?(gates[r.junction_id]?.title??'분기'):'선행'} · ${r.mode==='any'?'하나 이상':'모두'}: ${r.mission_ids.map(label).join(', ')||'연결 없음'}`).join(' / ');
}

// A visible route is not necessarily a MISSION-CLEAR requirement. Bind only
// source-hashed rows from the opening array, never a guessed route predecessor.
export function progressionEdgeBinding(view,edge){
  const logical=id=>view.nodes.find(n=>n.id===id)?.logical_id??id;
  const source=logical(edge.source),target=logical(edge.target);
  const refs=(view.progression_contract?.references??[]).filter(r=>!r.superseded&&r.source===source&&r.target===target);
  const labels=[...new Set(refs.map(r=>conditionGroupLabels[r.selector_group]??conditionGroupLabels.opaque))];
  return {source,target,conditionIds:[...new Set(refs.map(r=>r.condition_id))],
    label:labels.length?labels.join(' / '):'경로 관계',kind:refs.length?'condition':'route'};
}

export function conditionSections(rows,native=[],logic=[]){
  const effective=rows.map(row=>{const scalar=native.find(p=>p.id===row.id&&p.raw_sha256===row.raw_sha256),
    group=logic.find(p=>p.id===row.id&&p.raw_sha256===row.raw_sha256);
    return {...row,effective_operand:scalar?.operand??row.operand,
      selector_group:group?groups[group.selector]:row.selector_group};});
  return [0,1].flatMap(array=>[...groups,'opaque'].map(group=>({array,group,
    rows:effective.filter(r=>r.array_index===array&&(groups.includes(r.selector_group)?r.selector_group:'opaque')===group)
  })).filter(section=>section.rows.length));
}

export function conditionSectionsMarkup(rows,renderRow,{native=[],logic=[],focused=[]}={}){
  return conditionSections(rows,native,logic).map(section=>`<fieldset class="native-condition-group"><legend>${section.array===0?'공개':'종료'} · ${conditionGroupLabels[section.group]}</legend>${section.rows.map(row=>`<div class="native-condition-row${focused.includes(row.id)?' condition-focused':''}" data-condition-row="${esc(row.id)}" tabindex="-1">${renderRow(row)}</div>`).join('')}</fieldset>`).join('');
}

export const rulePhases=['언제 플레이할 수 있나?','언제 플레이할 수 없게 되나?','미션이 끝날 때 뭐가 바뀌나?'];
const subjects=['미션 조건','파일럿 조건','기체 조건','참전·스토리 상태','부대·자원 조건','기타·원본 확인'];
function subject(row){
 const n=row.opcode;
 if([2,3,4,5].includes(n))return 0;
 if([7,8,9,10,15,16].includes(n))return 1;
 if([18,28].includes(n))return 2;
 if(n===30)return 3;
 if([6,11,12,13,14,17,19,20,21,22,23,24,25].includes(n))return 4;
 return 5;
}
export function missionRuleRows(rows,renderRow,{native=[],logic=[],focused=[],expanded=new Map(),phase}={}){
 const fields=conditionSections(rows,native,logic).filter(x=>x.array===phase).flatMap(x=>x.rows.map(row=>({...row,group:x.group})));
 return subjects.map((label,k)=>{const items=fields.filter(x=>subject(x)===k);if(!items.length)return '';
  return '<fieldset class="native-condition-group"><legend>'+label+'</legend>'+items.map(row=>{
   const key='native:'+row.id, focus=focused.includes(row.id), opened=expanded.get(key)===true||focus;
   return '<details class="native-condition-row'+(focus?' condition-focused':'')+'" data-rule-collapse="'+esc(key)+'" data-condition-row="'+esc(row.id)+'" tabindex="-1"'+(opened?' open':'')+'><summary>'+esc(row.label||row.tag||'원본 조건')+' <small>'+esc(conditionGroupLabels[row.group])+'</small></summary>'+renderRow(row)+'</details>';
  }).join('')+'</fieldset>';
 }).join('');
}

export function openingPathsMarkup(rows,{native=[],logic=[],targets={},capabilities={},invalid=new Set(),protectedMission=false,additional=false,replaced=false}={}){
 const sections=conditionSections(rows,native,logic).filter(s=>s.array===0);
 const opening=sections.flatMap(s=>s.rows);
 const of=group=>sections.find(s=>s.group===group)?.rows??[];
 if(invalid.size&&opening.some(r=>invalid.has(r.id)))return '<p>편집 기준값을 확인하세요. 유효한 값을 입력하면 요약을 표시합니다.</p>';
 const known=group=>of(group).filter(r=>r.opcode!=null);
 const A=known('A'),B=known('B'),C=known('C');
 const label=r=>{
  const name=r.label||r.canonical_tag||r.tag||'원본 조건',display=(targets[r.id]??[]).join(' / ');
  const cap=capabilities[r.id],operand=cap?.raw_sha256===r.raw_sha256&&cap?.unit==='기'&&Number.isInteger(r.effective_operand)?r.effective_operand+'기 이상':'';
  return esc([name,display,operand].filter(Boolean).join(' · '));
 };
 const out=[];
 if(A.length)out.push('<p data-opening-path="solo"><strong>단독 해금</strong> · 다음 중 하나: '+A.map(label).join(' / ')+'</p>');
 if(B.length||C.length){
  const pieces=[];
  if(B.length)pieces.push('필수 조건 모두: '+B.map(label).join(' / '));
  if(C.length)pieces.push('선택 조건 중 하나: '+C.map(label).join(' / '));
  out.push('<p data-opening-path="combined"><strong>'+(A.length?'또는 ':'')+(B.length&&C.length?'복합 해금':B.length?'필수 해금':'선택 해금')+'</strong> · '+pieces.join(' + ')+'</p>');
 }
 if(protectedMission||opening.some(r=>r.opcode==null)||of('opaque').length)out.push('<p class="mission-summary-caution">보호·해석 미확인 조건은 상세에서 확인하세요. 이 요약은 게임의 최종 판정이 아닙니다.</p>');
 if(replaced)out.push('<p class="mission-summary-caution">대체된 선행 조건은 미션의 선행 설정에서 확인하세요.</p>');
 if(additional)out.push('<p class="mission-summary-caution">추가 조건이 있습니다. 아래 추가 조건에서 확인하세요.</p>');
 return out.join('')||'<p>요약할 원본 해금 조건이 없습니다.</p>';
}
