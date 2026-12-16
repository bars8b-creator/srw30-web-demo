/** Pure source-view helpers: no saved campaign layout, writes or path search. */
import {missionTypeLabel,missionTypeSearch} from './mission-type-labels.mjs';
export const TYPES=Object.fromEntries(['key','side','ship','dlc','frontline','relic','combat','unknown'].map(code=>[code,missionTypeLabel(code)]));
export const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export function filterNativeNodes(graph,{types=Object.keys(TYPES).filter(type=>type!=='unknown'),query=''}={}){
  const allowed=new Set(types),text=query.trim().toLocaleLowerCase();
  return (graph.display_nodes??[]).filter(node=>node.category in TYPES&&allowed.has(node.category)&&
    (!text||[node.id,node.title,missionTypeSearch(node.category),...(node.series_titles??[]),...(node.contexts??[])].join(' ').toLocaleLowerCase().includes(text)));
}
export function nativeLayout(nodes){
  const columns=Math.max(1,Math.min(4,Math.ceil(Math.sqrt(nodes.length||1))));
  return {nodes:nodes.map((node,index)=>({...node,x:40+(index%columns)*356,y:55+Math.floor(index/columns)*170,w:328,h:142})),
    edges:[],ordering:'PRESENTATION_ONLY',bounds:{left:0,top:0,right:Math.max(420,columns*356+40),bottom:Math.max(260,Math.ceil(nodes.length/columns)*170+65)}};
}
export function openingRouteLayout(graph,visibleNodes){
  const available=new Map(visibleNodes.map(n=>[n.id,n])),nodes=[],edges=[],labels=[];
  let base=70,right=420;
  for(const window of graph.opening_windows?.windows??[]){
    const positions=new Map(),links=new Map(),paths=window.paths??[];
    for(const [lane,path] of paths.entries()){
      path.missions.forEach((id,depth)=>{
        if(!available.has(id))return;
        const key=`${window.id}:${depth}:${id}`;
        if(!positions.has(key))positions.set(key,{id,key,depth,ys:[]});
        positions.get(key).ys.push(base+lane*190);
        if(depth&&available.has(path.missions[depth-1])){
          const source=`${window.id}:${depth-1}:${path.missions[depth-1]}`;
          links.set(`${source}>${key}`,{source,target:key});
        }
      });
    }
    if(!positions.size)continue;
    labels.push({x:40,y:base-25,text:`${window.label} · 첫 미션 이후의 두 선택 순서`});
    for(const item of positions.values()){
      const original=available.get(item.id);
      const node={...original,displayTitle:item.id===window.start?`${original.title} (${window.label})`:original.title,
        key:item.key,x:40+item.depth*356,
        y:item.ys.reduce((a,b)=>a+b,0)/item.ys.length,w:328,h:142};
      nodes.push(node);right=Math.max(right,node.x+node.w+40);
    }
    edges.push(...links.values());base+=Math.max(1,paths.length)*190+85;
  }
  return {nodes,edges,labels,ordering:'SOURCE_BOUND_OPENING_WINDOWS',
    bounds:{left:0,top:0,right,bottom:Math.max(260,base-50)}};
}
export function titleOf(graph,id){
  return graph.display_nodes?.find(node=>node.id===id)?.title??graph.nodes?.find(node=>node.mission_id===id)?.titles?.[0]??id;
}
export function flagLabel(graph,flag){
  const names=graph.flag_constant_names?.[String(flag)]??[];
  const known={'RIGHT_ROUTE_flag':'라이트 결정','CLREUM_Selection_flag':'칼리움 질문','CLREUM_Rejection_flag':'칼리움 거부','CLREUM_join_flag':'칼리움 가입'};
  return `#${flag}${names.length?' · '+(known[names[0]]??names[0]):''}`;
}
export function guardText(guard,graph){
  if(!guard)return '실행 조건 미해독';
  if(guard.op==='flag')return `${guard.flag_id} = ${guard.equals?'켜짐':'꺼짐'}`;
  if(guard.op==='all'||guard.op==='any')return (guard.args??[]).map(g=>guardText(g,graph)).join(guard.op==='all'?' 그리고 ':' 또는 ');
  return '실제 실행 조건 추가 해독 필요';
}
export function conditionModel(graph,id,arrayIndex=0){
  const record=graph.records?.[id],array=record?.conditions?.[arrayIndex];
  const groups={A:[],B:[],C:[],opaque:[]};
  for(const entry of array?.entries??[])(groups[entry.selector_group]??groups.opaque).push({...entry});
  return {id,array_index:arrayIndex,groups,entries:(array?.entries??[]).map(e=>({...e})),
    formula:array?.formula??'ANY(A) OR (ALL(B) AND (ANY(C) if C else HAS(B)))',
    empty:!(array?.entries?.length),opaque:groups.opaque.length>0||
      (array?.entries??[]).some(e=>e.opcode==null),runtime:'NOT_RUN',
    auxiliary_state:'원본 보조 상태 유지 · 실제 입력 별도'};
}
export function conditionText(graph,entry){
  if(entry.opcode===30)return `${flagLabel(graph,entry.operand)} 켜짐`;
  if(entry.opcode===2&&entry.name_fields?.[0]===entry.entry_id?.split(':')[0])return `자기참조 특수 판정 · 기준 ${entry.operand}`;
  if(entry.opcode===2)return `${titleOf(graph,entry.name_fields?.[0]??'')} · 클리어 횟수 ≥ ${entry.operand}`;
  return `${entry.tag||'미해독 조건'} · ${entry.name_fields?.[0]||'원본 입력'} / 기준 ${entry.operand}`;
}
export function conditionBrief(graph,id,arrayIndex=0){
  const model=conditionModel(graph,id,arrayIndex);
  if(model.empty)return arrayIndex?'폐쇄 조건 배열 없음':'원본 공개 배열 비어 있음';
  return ['A','B','C'].filter(k=>model.groups[k].length).map(k=>
    `${k}[${model.groups[k].map(e=>e.opcode===30?'#'+e.operand:e.opcode===2?'완료참조':e.tag).join(k==='B'?' ∧ ':' ∨ ')}]`).join(' + ')+(model.opaque?' · 미해독 포함':'');
}
export function caruleumBranches(graph){
  const ids=['m0_08_0201','m0_08_0202','m0_08_0203'];
  return {targets:ids.filter(id=>graph.records?.[id]).map(id=>({id,title:titleOf(graph,id),opening:conditionModel(graph,id,0),closing:conditionModel(graph,id,1)})),
    question:(graph.choices??[]).find(c=>c.context==='m0_08_0111a'&&c.source?.table==='t_048'&&c.raw_command?.slots?.[1]===439)??null,
    join:(graph.script_inputs??[]).find(c=>c.owner==='m0_08_0111'&&c.writes?.some(w=>w.flag_id===440))??null,
    simultaneous_availability:'NOT_PROVEN',commutativity:'NOT_PROVEN'};
}
export function renderConditionDiagram(graph,id,arrayIndex=0){
  const model=conditionModel(graph,id,arrayIndex),rows=model.entries,height=Math.max(260,rows.length*76+100);
  const endY=height/2,labels={A:'하나 이상',B:'모두',C:'하나 이상'},groups={};
  rows.forEach((e,index)=>(groups[e.selector_group??'opaque']??=[]).push({entry:e,y:80+index*76}));
  const paths=[],shapes=[];
  for(const [group,items] of Object.entries(groups)){
    const y=items.reduce((sum,item)=>sum+item.y,0)/items.length;
    for(const {entry:e,y:ey} of items){
      paths.push(`<path class="condition-wire ${arrayIndex?'close-wire':''}" d="M342 ${ey} C375 ${ey},375 ${y},408 ${y}"/>`);
      const label=conditionText(graph,e),short=label.length>30?label.slice(0,29)+'…':label;
      shapes.push(`<g data-occurrence="${esc(e.entry_id)}"><rect class="input-node" x="18" y="${ey-26}" width="324" height="52" rx="7"/><text class="input-text" x="30" y="${ey-4}">${esc(short)}</text><text class="input-id" x="30" y="${ey+14}">${esc(e.entry_id)} · ${esc(group)}</text><title>${esc(label)}</title></g>`);
    }
    shapes.push(`<rect class="gate-node" x="408" y="${y-24}" width="104" height="48" rx="8"/><text class="gate-text" x="460" y="${y-3}">${esc(group)}</text><text class="gate-sub" x="460" y="${y+14}">${labels[group]??'원문 유지'}</text>`);
    paths.push(`<path class="condition-wire" d="M512 ${y} C540 ${y},540 ${endY},564 ${endY}"/>`);
  }
  if(!rows.length)shapes.push(`<text class="input-text" x="36" y="${endY-12}">조건 배열이 비어 있습니다.</text><text class="input-id" x="36" y="${endY+12}">${arrayIndex?'배열 자체는 폐쇄를 요구하지 않습니다.':'외부 gate·상태·타이머 판정은 별도입니다.'}</text>`);
  shapes.push(`<rect class="combiner-node" x="564" y="${endY-33}" width="140" height="66" rx="9"/><text class="gate-text" x="634" y="${endY-8}">${arrayIndex?'폐쇄 판정':'공개 판정'}</text><text class="gate-sub" x="634" y="${endY+13}">${model.opaque?'원본 미해독 유지':'A 또는 (B 그리고 C*)'}</text>`);
  paths.push(`<path class="condition-wire ${arrayIndex?'close-wire':''}" d="M704 ${endY}H749"/>`);
  const title=titleOf(graph,id);shapes.push(`<rect class="output-node ${arrayIndex?'closure-node':''}" x="749" y="${endY-39}" width="240" height="78" rx="8"/><text class="output-heading" x="762" y="${endY-12}">${arrayIndex?'폐쇄 경로':'공개 경로'}</text><text class="input-text" x="762" y="${endY+10}">${esc(title.length>17?title.slice(0,16)+'…':title)}</text><text class="input-id" x="762" y="${endY+27}">${esc(id)}</text>`);
  return `<svg class="condition-diagram" viewBox="0 0 1010 ${height}" role="img" aria-label="${esc(title)} ${arrayIndex?'폐쇄':'공개'} 원본 조건"><text class="diagram-label" x="18" y="26">원본 입력 → 조건 결합 → ${arrayIndex?'폐쇄':'공개'} 경로 · 완료/실행을 확정하는 선이 아닙니다.</text>${paths.join('')}${shapes.join('')}</svg>`;
}
export function createNativeChartClient({project_id,token,fetcher=globalThis.fetch}){
  return {async load(){
    const response=await fetcher('/api/campaign/native-chart',{method:'POST',headers:{'Content-Type':'application/json','X-Editor-Token':token},body:JSON.stringify({project_id})});
    const result=await response.json();if(!response.ok)throw new Error(result.error??'원본 자료를 불러오지 못했습니다.');
    if(!result.chart?.records)throw new Error('원본 차트 응답을 확인할 수 없습니다.');
    return result.chart;
  }};
}
