export function automaticDemoTables(source) {
  if(source?.flow?.status!=='STATIC_CALL_CHAIN'||source.flow.runtime!=='NOT_RUN')return null;
  const result={};
  if(source.flow.phases){
    if(source.flow.automatic!==true)return null;
    for(const kind of ['opening','ending']){
      const phase=source.flow.phases[kind];
      if(!phase||!Array.isArray(phase.tables)||!['STATIC_CALL_CHAIN','NO_DIRECT_DEMO'].includes(phase.status)||
         (phase.status==='NO_DIRECT_DEMO'&&phase.tables.length)||
         (phase.status==='STATIC_CALL_CHAIN'&&!phase.tables.length)||
         !phase.tables.every(table=>source.tables.includes(table)))return null;
      result[kind]=phase.tables.length===1?phase.tables[0]:[...phase.tables];
    }
    return result;
  }
  if(!Array.isArray(source.flow.bindings))return null;
  for(const [kind,role] of [['opening','opening_candidate'],['ending','ending_candidate']]) {
    const rows=source.flow.bindings.filter(row=>row.role===role);
    if(rows.length!==1||rows[0].status!=='STATIC_CALL_CHAIN'||rows[0].runtime!=='NOT_RUN'||
       !source.tables.includes(rows[0].table))return null;
    result[kind]=rows[0].table;
  }
  return result.opening===result.ending?null:result;
}

export function selectResourceCode(target,kind,code,resources) {
  if(!['bgm','sfx'].includes(kind))throw new Error('지원하지 않는 음원 종류입니다.');
  let selection={mode:target.origin==='source'?'source':'none',asset_id:null};
  if(code) {
    const matches=(resources?.by_kind?.[kind]??[]).filter(row=>row.code_raw===code);
    if(matches.length!==1)throw new Error('현재 미션에서 확인되지 않은 음원 코드입니다.');
    if(matches[0].selectable===false)throw new Error('이 음원의 시나리오 코드 연결은 아직 확인되지 않았습니다.');
    selection={mode:'source_code',asset_id:null,code_raw:code,numeric_code:matches[0].source_definition?.value??null};
  }
  target[kind==='bgm'?'bgm_selection':'sfx_selection']=selection;
}
