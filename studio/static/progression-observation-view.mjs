export function formatProgressionObservation(response, {missionId, missionTitle, structure, windows} = {}) {
  const observation=response?.observation??{}, rows=observation.rows??{}, lines=[];
  const value=v=>Number.isInteger(v)?String(v):'확인 불가';
  const status=observation.status;
  if(status==='NOT_RUNNING'){
    lines.push('게임이 실행되어 있지 않습니다. 미션 선택 화면을 연 뒤 다시 대조하세요.');
  }else if(typeof status==='string' && (status.includes('MISMATCH')||status.includes('CODE_CHANGED'))){
    lines.push('게임 상태 읽기 검사를 통과하지 못했습니다. 이전 값을 사용하지 않습니다.');
  }else if(status==='OBSERVED'){
    lines.push('관측 상태: 관측됨');
    lines.push(`게임의 미션 기록: ${value(observation.active_rows)}개 · 원본 자료와 대조한 기록: ${value(observation.observed_rows)} / ${value(observation.requested_rows)}개`);
    lines.push(Number.isInteger(observation.observed_flag_count)
      ? `현재 진행 플래그 ${observation.observed_flag_count}개를 함께 읽었습니다.`
      : '현재 진행 플래그 수는 확인할 수 없습니다.');
    if(observation.manager_lookup_scope==='RAW_LOOKUP_VECTOR_NOT_REFRESH_OR_TIMER_MEMBERSHIP'&&Array.isArray(observation.lookup_entries))
      lines.push(`조회 목록 ${observation.lookup_entries.length}개의 원시 순서·메타데이터를 읽었습니다. 실제 갱신 순서·출격 순서는 미확정입니다.`);
    if(response.protagonist_matches===false)lines.push('게임과 프로젝트의 주인공이 다릅니다. 비교 결과를 같은 진행 상태로 해석할 수 없습니다.');
    else if(response.protagonist_matches!==true)lines.push('게임과 프로젝트의 주인공 일치 여부를 확인할 수 없습니다.');
    else lines.push('게임과 프로젝트의 주인공이 일치합니다.');
    const pending=response.pending_condition_comparison;
    if(response.protagonist_matches===true&&pending?.status==='CURRENT_NON_ATOMIC_PREDICATES'){
      const labels={OPENING_TRUE_CLOSING_FALSE:'공개 조건 성립',OPENING_NOT_SATISFIED:'공개 조건 미충족',CLOSING_SATISFIED:'폐쇄 조건 성립',INPUTS_REQUIRED:'추가 입력 필요'};
      lines.push(`현재 미션 조건 대조: ${value(pending.mission_count)}개 · ${Object.entries(pending.status_counts??{}).map(([key,count])=>`${labels[key]??key} ${value(count)}`).join(' · ')}`);
      lines.push('현재 기록을 읽은 시점의 조건 대조입니다. 격추수·개조·보유 판정 등 읽지 않은 값은 미확인으로 남기며, 최초 공개 시점·선택 가능 여부는 확정하지 않습니다.');
    }
    if(response.opening_comparison?.observed_first_branch==='MATCHED_FIELDS')lines.push('초반 두 갈래의 공개 상태가 원본 조건부 경로와 일치합니다. 이후 선택 순서를 게임에서 실행한 결과는 아닙니다.');
    const post=response.post_ceres_comparison;
    if(response.protagonist_matches===true&&post?.status==='CURRENT_FIELDS_ONLY'){
      if(post.past_opening_boundary===true)lines.push('초반 경계 플래그가 기록된 상태입니다. 현재 필드만 비교하고 과거 진행을 초기화하지 않습니다.');
      const boundary={OBSERVED_URGENT_FIELDS:'긴급 후보 필드 관측',OBSERVED_COMPLETED_FIELDS:'완료 횟수 필드 관측',OTHER_OBSERVED_FIELDS:'현재 필드 관측'}[post.light_boundary?.status];
      if(boundary)lines.push(`우뚝 솟은 빛: ${boundary}. 과거 최초 공개 시기·자동 출격은 확정하지 않습니다.`);
      const factor=post.rows?.Factor005;
      if(factor)lines.push(`Factor005 원시 타이머 ${value(factor.timer)} · 클리어 ${value(factor.clear_count)}회. 다음 갱신 시점의 증거와는 구분합니다.`);
    }
    if(missionId){
      const row=Object.hasOwn(rows,missionId)?rows[missionId]:null;
      if(row?.status==='RAW_FIELDS_ONLY'||row?.status==='OBSERVED'){
        const urgent=row.clear_count===0&&row.availability===4&&row.timer===65535&&Number.isInteger(row.flags)&&(row.flags&0x10)!==0;
        const state=row.clear_count>0?'완료 횟수 필드':urgent?'긴급 후보 필드':({0:'비공개',1:'공개',2:'닫힘',4:'공개·카운터 상태'}[row.availability]??'확인 불가');
        lines.push(`선택 미션: ${missionTitle??missionId} · 관측 상태: ${state} · 클리어 ${value(row.clear_count)}회`);
      }
      else lines.push(`선택 미션: ${missionTitle??missionId} · 현재 상태 확인 불가`);
    }else lines.push('선택한 미션이 없습니다.');
  }else lines.push('현재 게임 상태를 확인할 수 없습니다.');
  if(structure?.status==='STRUCTURE_CHECKED'){
    const starts=structure.start_ids??[], reachable=structure.terminal_reachable_by_start??{};
    const connected=starts.length===2&&starts.every(id=>reachable[id]===true);
    lines.push(`차트 연결 구조: 카드 ${structure.card_count}개 · 연결 ${structure.edge_count}개 · ${connected?'두 시작점에서 종점까지 연결됨':'시작점별 종점 연결 확인 필요'}. 실제 게임 진행 가능성 검증과는 별도입니다.`);
  }
  if(windows?.verified_window_count)lines.push(`첫 공개 조건부 계산: ${windows.verified_window_count}개 구간 · ${windows.terminal_paths_checked}개 완료 순서. 시작 상태와 외부 조건은 가정한 입력입니다.`);
  lines.push('현재 기록만으로 실제 선택 가능 여부를 확정하지 않습니다. 이 검사는 게임과 세이브를 변경하지 않습니다.');
  return lines;
}
