import {missionTypeCode,missionTypeLabel,missionTypeSearch} from './mission-type-labels.mjs';
// View coordinates never create progression edges or infer protagonist routes.
export function chartViewData(boot,mode){
  if(mode==='edited'&&boot.editable_timeline)return boot.editable_timeline;
  if(mode!=='original')return boot;
  if(!boot.original_timeline)throw Error('원본 진행 근거를 불러오지 못했습니다.');
  return boot.original_timeline;
}
export const logicalMissionId=(boot,id)=>boot.nodes.find(n=>n.id===id)?.logical_id??id;
export function logicalOperation(boot,operation){
  const op=structuredClone(operation),id=value=>logicalMissionId(boot,value),ids=values=>values.map(id);
  for(const key of ['mission_id','source','target'])if(typeof op[key]==='string')op[key]=id(op[key]);
  if(Array.isArray(op.mission_ids))op.mission_ids=ids(op.mission_ids);
  if(op.kind==='set_junction'||op.kind==='create_junction'){
    const fields=op.kind==='set_junction'?op.values:op;
    if(fields&&Array.isArray(fields.inputs))fields.inputs=ids(fields.inputs);
    for(const path of fields?.paths??[]){path.target=id(path.target);if(path.condition?.mission_ids)path.condition.mission_ids=ids(path.condition.mission_ids)}
  }
  return op;
}
export const fixed=(boot,id)=>Object.values(boot.anchors).includes(logicalMissionId(boot,id));
function timelineRules(boot){
  const stored=boot.project.state.missions??{},result={...stored},representatives=new Map();
  for(const n of boot.nodes){const id=n.logical_id??n.id;if(!representatives.has(id)||n.id===id)representatives.set(id,n.id)}
  for(const n of boot.nodes){const row=stored[n.logical_id??n.id];if(!row)continue;
    result[n.id]=row.prerequisites?{...row,prerequisites:{...row.prerequisites,mission_ids:row.prerequisites.mission_ids.map(id=>representatives.get(id)??id)}}:row;
  }
  return result;
}
export function connectionOperation(boot,source,target){
  if(!boot.nodes.some(n=>n.id===source)||!boot.nodes.some(n=>n.id===target))throw Error('활성 미션끼리 연결하세요.');
  source=logicalMissionId(boot,source);target=logicalMissionId(boot,target);
  if(source===target)throw Error('자기 자신에게 연결할 수 없습니다.');
  if(source===boot.anchors.terminal||target===boot.anchors.start)throw Error('고정된 시작·마지막 미션의 진행 방향을 유지하세요.');
  if(boot.edited_edges.some(e=>logicalMissionId(boot,e.source)===source&&logicalMissionId(boot,e.target)===target))throw Error('이미 연결된 선행 미션입니다.');
  return {kind:'connect',source,target};
}
function activePathForks(boot){
  const ids=new Set(boot.nodes.map(n=>n.id)),rules=timelineRules(boot);
  return (boot.timeline_forks??[]).filter(f=>f.branches?.length&&[f.source,...f.branches.map(b=>b.target)]
    .every(id=>ids.has(id)&&!Object.hasOwn(rules[id]??{},'prerequisites')));
}
export function activeTimelineSections(boot){
  const ids=new Set(boot.nodes.map(n=>n.id)),rules=timelineRules(boot);
  return (boot.timeline_sections??[]).filter(s=>s.members?.length&&s.members.every(id=>
    ids.has(id)&&!Object.hasOwn(rules[id]??{},'prerequisites')));
}
function activeEnding(boot){
  const e=boot.timeline_ending;if(!e)return null;
  const ids=new Set(boot.nodes.map(n=>n.id)),rules=timelineRules(boot);
  const members=[...e.finales,e.prelude,...e.chain,...e.finale_edges.map(link=>link.source)];
  if(!members.every(id=>ids.has(id)&&!Object.hasOwn(rules[id]??{},'prerequisites')))return null;
  return activePathForks(boot).some(f=>e.finale_edges.every(link=>f.branches.some(b=>b.target===link.source)))?e:null;
}
function timelinePlan(boot){
  const stage={},ids=new Set(boot.nodes.map(n=>n.id)),rules=timelineRules(boot);
  for(const n of boot.nodes)if(Number.isInteger(n.timeline_stage)&&!rules[n.id]?.prerequisites?.mission_ids.length)stage[n.id]=n.timeline_stage;
  if(ids.has(boot.anchors.start))stage[boot.anchors.start]=0;
  for(let pass=0;pass<boot.nodes.length;pass++){
    let changed=false;
    for(const n of boot.nodes){
      if(fixed(boot,n.id))continue;
      const rule=rules[n.id]?.prerequisites;if(!rule?.mission_ids.length)continue;
      const levels=rule.mission_ids.map(id=>stage[id]);
      const known=levels.filter(Number.isFinite);
      const next=rule.mode==='any'&&known.length?Math.min(...known)+1:known.length===levels.length?Math.max(...known)+1:null;
      if(next!==null&&stage[n.id]!==next){stage[n.id]=next;changed=true;}
    }
    if(!changed)break;
  }
  const relative={},lanes={};
  const sections=activeTimelineSections(boot);
  let sectionWidth=0;
  for(const section of sections){
    section.members.forEach((id,index)=>{relative[id]=sectionWidth+(section.levels?.[id]??index);lanes[id]=section.lanes?.[id]??0;});
    sectionWidth+=Math.max(...section.members.map((id,index)=>section.levels?.[id]??index))+2;
  }
  const relativeForks=activePathForks(boot).filter(f=>![f.source,...f.branches.map(b=>b.target)].every(id=>Number.isFinite(stage[id])));
  for(const [index,fork] of relativeForks.entries()){
    relative[fork.source]=sectionWidth+index*4;lanes[fork.source]=(fork.branches.length-1)/2;
    fork.branches.forEach((branch,lane)=>{relative[branch.target]=sectionWidth+index*4+2;lanes[branch.target]=lane;});
  }
  const junctionSlots=new Set(relativeForks.map((_,index)=>sectionWidth+index*4+1));
  const ending=activeEnding(boot);
  const connectedEnding=!!ending&&[...ending.finales,...ending.chain].every(id=>Number.isFinite(stage[id]));
  if(ending&&!connectedEnding){
    for(const link of ending.finale_edges){relative[link.target]=relative[link.source]+1;lanes[link.target]=lanes[link.source];}
    const base=Math.max(...ending.finales.map(id=>relative[id])),center=ending.finales.reduce((sum,id)=>sum+lanes[id],0)/ending.finales.length;
    if(!Number.isFinite(stage[ending.prelude])){relative[ending.prelude]=base;lanes[ending.prelude]=Math.max(...ending.finales.map(id=>lanes[id]))+1;}
    junctionSlots.add(base+1);junctionSlots.add(base+2);
    ending.chain.forEach((id,index)=>{relative[id]=base+3+index;lanes[id]=center;});
  }
  const nativeTailSeeds=new Set(Object.keys(relative));
  // User-authored successors of a late fork stay after that fork as well.
  for(let pass=0;pass<boot.nodes.length;pass++){
    let changed=false;
    for(const n of boot.nodes){
      if(fixed(boot,n.id)||Number.isFinite(stage[n.id])||nativeTailSeeds.has(n.id))continue;
      const rule=rules[n.id]?.prerequisites;if(!rule?.mission_ids.length)continue;
      const tail=rule.mission_ids.map(id=>relative[id]).filter(Number.isFinite);
      if(!tail.length)continue;
      if(rule.mode==='any'&&rule.mission_ids.some(id=>Number.isFinite(stage[id])))continue;
      if(rule.mode==='all'&&!rule.mission_ids.every(id=>Number.isFinite(stage[id])||Number.isFinite(relative[id])))continue;
      let next=(rule.mode==='any'?Math.min(...tail):Math.max(...tail))+1;
      while(junctionSlots.has(next))next++;
      if(relative[n.id]!==next){relative[n.id]=next;changed=true;}
    }
    if(!changed)break;
  }
  const last=Math.max(0,...Object.entries(stage).filter(([id])=>id!==boot.anchors.terminal).map(([,v])=>v));
  const pending=last+1,waiting=boot.nodes.filter(n=>n.id!==boot.anchors.terminal&&stage[n.id]===undefined&&relative[n.id]===undefined).length;
  const columns=Math.max(1,Math.ceil(waiting/8));
  for(const [id,offset] of Object.entries(relative))stage[id]=pending+columns+1+offset;
  const end=Math.max(last,...Object.values(stage))+2;
  if(ids.has(boot.anchors.terminal)){
    if(ending?.chain.at(-1)===boot.anchors.terminal)stage[boot.anchors.terminal]=Math.max(stage[boot.anchors.terminal],
        ...Object.entries(stage).filter(([id])=>id!==boot.anchors.terminal).map(([,value])=>value+1),
        ...(connectedEnding&&waiting?[pending+columns]:[]));
    else stage[boot.anchors.terminal]=end;
  }
  return authoredJunctionPlan(boot,{stage,pending,columns,relative,lanes});
}
// This is only a placement lower bound, not a test of condition satisfaction.
function criteriaPlacementBound(expr,stage){
  if(!expr||typeof expr!=='object'||Array.isArray(expr))return undefined;
  const keys=Object.keys(expr);
  if(keys.length===1&&(keys[0]==='all'||keys[0]==='any')){
    const children=expr[keys[0]];
    if(!Array.isArray(children)||!children.length)return undefined;
    const values=children.map(child=>criteriaPlacementBound(child,stage)),known=values.filter(Number.isFinite);
    return keys[0]==='any'?(known.length?Math.min(...known):undefined):
      (known.length===values.length?Math.max(...known):undefined);
  }
  if(keys.length===1&&keys[0]==='native_ref'){
    const ref=expr.native_ref;
    return ref&&typeof ref==='object'&&!Array.isArray(ref)&&Object.keys(ref).length===2&&typeof ref.id==='string'&&ref.id.length>0&&ref.id.length<=400&&typeof ref.raw_sha256==='string'&&/^[0-9a-f]{64}$/.test(ref.raw_sha256)?0:undefined;
  }
  if(keys.length!==4||!['type','target','comparison','value'].every(key=>Object.hasOwn(expr,key))||
      !expr.target||typeof expr.target!=='object'||Array.isArray(expr.target))return undefined;
  const {type,target,comparison:op,value}=expr,max=2147483647;
  const numeric=['pilot_kills','total_kills','robot_upgrade','mission_clear_count'];
  const targetKeys=Object.keys(target),identity=(v,prefix)=>typeof v==='string'&&new RegExp(`^${prefix}[A-Za-z0-9_]{1,76}$`).test(v);
  const validTarget=type==='mission_clear_count'?targetKeys.length===1&&typeof target.mission_id==='string'&&target.mission_id.length>0&&target.mission_id.length<=100:
    type==='total_kills'?targetKeys.length===0:
    type==='pilot_kills'?targetKeys.length===1&&Array.isArray(target.pilot_ids)&&target.pilot_ids.length>0&&target.pilot_ids.length<=100&&new Set(target.pilot_ids).size===target.pilot_ids.length&&target.pilot_ids.every(id=>identity(id,'pid_')):
    type==='robot_upgrade'?targetKeys.length===2&&identity(target.robot_id,'rid_')&&['hp','en','armor','mobility','accuracy','weapons','all'].includes(target.stat):
    type==='robot_custom'?targetKeys.length===1&&identity(target.robot_id,'rid_'):
    type==='global_flag'?targetKeys.length===1&&Number.isInteger(target.flag_id)&&target.flag_id>=0&&target.flag_id<=0x501:false;
  if(!validTarget)return undefined;
  if(['robot_custom','global_flag'].includes(type))return ['eq','ne'].includes(op)&&typeof value==='boolean'?0:undefined;
  if(!numeric.includes(type)||!['eq','ne','gt','gte','lt','lte','between'].includes(op))return undefined;
  const integer=v=>Number.isInteger(v)&&v>=0&&v<=max;
  if(op==='between'?!Array.isArray(value)||value.length!==2||!value.every(integer)||value[0]>value[1]:!integer(value))return undefined;
  if(type!=='mission_clear_count')return 0;
  const matches=n=>op==='eq'?n===value:op==='ne'?n!==value:op==='gt'?n>value:op==='gte'?n>=value:
    op==='lt'?n<value:op==='lte'?n<=value:n>=value[0]&&n<=value[1];
  if(matches(0))return 0;
  const bounds=op==='between'?value:[value];
  if(![1,max,...bounds.flatMap(v=>[v-1,v,v+1])].some(n=>integer(n)&&n>0&&matches(n)))return undefined;
  return stage[target.mission_id];
}
// Readiness comes exclusively from references. Coordinates are never prerequisites.
function authoredJunctionPlan(boot,original){
  const gates=Object.entries(boot.project.state.junctions??{}).filter(([,g])=>g.inputs?.length||g.paths?.length);
  if(!gates.length)return original;
  const ids=new Set(boot.nodes.map(n=>n.id)),rules=timelineRules(boot),stage={},gateLevels={},incoming=new Map();
  for(const [id,gate] of gates)for(const path of gate.paths??[]){
    if(!ids.has(path.target))continue;
    const requirements=incoming.get(path.target)??[];requirements.push({id,path});incoming.set(path.target,requirements);
  }
  for(const [id,value] of Object.entries(original.stage))if(id!==boot.anchors.terminal&&
      !rules[id]?.prerequisites?.mission_ids?.length&&!incoming.has(id))stage[id]=value;
  if(ids.has(boot.anchors.start))stage[boot.anchors.start]=0;
  const ready=(members,mode)=>{
    if(!members?.length)return undefined;
    const values=members.map(id=>stage[id]),known=values.filter(Number.isFinite);
    return mode==='any'&&known.length?Math.min(...known):known.length===values.length?Math.max(...known):undefined;
  };
  // Starting with proven sources makes ALL cycles unresolved. ANY can become
  // proven through an independent alternative; later alternatives only lower
  // an already proven earliest stage, so cycles cannot grow or oscillate.
  const publish=(map,id,value)=>{
    if(!Number.isFinite(value)||Number.isFinite(map[id])&&map[id]<=value)return false;
    map[id]=value;return true;
  };
  for(let pass=0;pass<(boot.nodes.length+gates.length)*2;pass++){
    let changed=false;
    for(const [id,gate] of gates){
      const level=ready(gate.inputs,gate.kind==='any'?'any':'all');
      changed=publish(gateLevels,id,level)||changed;
    }
    for(const n of boot.nodes){
      if(fixed(boot,n.id))continue;
      const rule=rules[n.id]?.prerequisites,requirements=incoming.get(n.id)??[],levels=[];
      if(rule?.mission_ids?.length)levels.push(ready(rule.mission_ids,rule.mode));
      for(const {id,path} of requirements){
        levels.push(gateLevels[id]);
        if(path.condition?.mission_ids?.length)levels.push(ready(path.condition.mission_ids,path.condition.mode));
        if(path.condition?.criteria!=null)levels.push(criteriaPlacementBound(path.condition.criteria,stage));
      }
      if(levels.length&&levels.every(Number.isFinite))changed=publish(stage,n.id,Math.max(...levels)+1)||changed;
    }
    if(!changed)break;
  }
  // A diamond gets a column immediately after its readiness level. Inserting
  // that column shifts later cards, preserving every original guide's order.
  const slots=[...new Set(Object.values(gateLevels))].sort((a,b)=>a-b);
  const column=value=>value+slots.filter(slot=>slot<value).length;
  const junctions=Object.fromEntries(Object.entries(gateLevels).map(([id,value])=>[id,column(value)+1]));
  for(const id of Object.keys(stage))stage[id]=column(stage[id]);
  const lanes={...original.lanes};
  for(const [,gate] of gates)(gate.paths??[]).forEach((path,lane)=>{if(ids.has(path.target))lanes[path.target]=lane;});
  const relative=Object.fromEntries(Object.entries(original.relative).filter(([id])=>Number.isFinite(stage[id])));
  const pending=Math.max(0,...Object.values(stage),...Object.values(junctions))+1;
  const waiting=boot.nodes.filter(n=>n.id!==boot.anchors.terminal&&!Number.isFinite(stage[n.id])).length;
  const columns=Math.max(1,Math.ceil(waiting/8));
  if(ids.has(boot.anchors.terminal))stage[boot.anchors.terminal]=pending+columns;
  return {stage,pending,columns,relative,lanes,junctions};
}
export const timelineStages=boot=>timelinePlan(boot).stage;
export const junctionStages=boot=>timelinePlan(boot).junctions??{};
export const timelinePendingStage=boot=>timelinePlan(boot).pending;
export function timelinePlacementSummary(boot){
  const {stage,relative}=timelinePlan(boot),logical=n=>n.logical_id??n.id;
  const awaiting=boot.nodes.filter(n=>stage[n.id]===undefined||Object.hasOwn(relative,n.id)||n.timeline_timing_pending||
            n.id===boot.anchors.terminal&&boot.ending_binding==='UNVERIFIED_SOURCE_ANCHOR');
  const partial=boot.nodes.filter(n=>Object.hasOwn(relative,n.id)||n.timeline_timing_pending);
  return {awaiting:new Set(awaiting.map(logical)).size,partial:new Set(partial.map(logical)).size};
}
export function missionLinkRoute(source,target,coords,nodes){
  const a=coords[source],b=coords[target],mid=(a.x+b.x)/2;
  const between=nodes.filter(n=>n.id!==source&&n.id!==target&&coords[n.id]&&
    coords[n.id].x>Math.min(a.x,b.x)+125&&coords[n.id].x<Math.max(a.x,b.x)-125);
  if(b.x>a.x&&between.length){
    const y=Math.min(a.y-78,b.y-78,...between.map(n=>coords[n.id].y-78))-24;
    return {d:`M${a.x+99},${a.y}H${a.x+130}V${y}H${b.x-130}V${b.y}H${b.x-100}`,
            labelX:mid,labelY:y-9};
  }
  return {d:`M${a.x+99},${a.y}H${mid}V${b.y}H${b.x-100}`,labelX:mid,labelY:(a.y+b.y)/2-9};
}
function placementRows(boot){
  const plan=timelinePlan(boot),stages=plan.stage,end=boot.anchors.terminal;
  const {pending,columns}=plan,rows=new Map(),result={};let waiting=0;
  const rowStep=Math.max(190,...boot.nodes.map(n=>cardHeight(n)+34));
  const placements=boot.nodes.map(n=>{
    const stage=stages[n.id],index=stage===undefined?waiting++:0;
    const column=n.id===end?(plan.junctions||Object.keys(plan.relative).length?stages[end]:pending+columns):stage??pending+Math.floor(index/8);
    const sourceLane=stage!==undefined?(Number.isFinite(n.timeline_lane)?n.timeline_lane:plan.lanes[n.id]??0):0;
    return {n,column,saved:boot.project.state.layout[n.logical_id??n.id]?.y,automatic:180+(stage===undefined?index%8:sourceLane)*rowStep};
  });
  const groups=new Map();for(const item of placements){const id=item.n.logical_id??item.n.id;if(!groups.has(id))groups.set(id,[]);groups.get(id).push(item)}
  for(const [id,items] of groups){
    const anchor=items.find(item=>item.n.id===id)??items[0],used=new Map();
    for(const item of [anchor,...items.filter(x=>x!==anchor)]){
      let offset=Math.max(0,item.automatic-anchor.automatic);const taken=used.get(item.column)??[];
      while(taken.some(v=>Math.abs(v-offset)<rowStep-12))offset+=rowStep;
      taken.push(offset);used.set(item.column,taken);item.offset=offset;
      if(item.saved!=null)item.saved=Math.max(0,item.saved+offset);
    }
  }
  return {placements,rowStep};
}
export function logicalLayoutY(boot,id,y){
  const item=placementRows(boot).placements.find(p=>p.n.id===id);
  return Math.max(0,Math.min(1000000,Math.round(y-(item?.offset??0))));
}
export function positions(boot){
  const {placements,rowStep}=placementRows(boot),rows=new Map(),result={};
  for(const {column,saved} of placements){
    if(saved==null)continue;
    const used=rows.get(column)??[];used.push(saved);rows.set(column,used);
  }
  for(const {n,column,saved,automatic} of placements){
    const used=rows.get(column)??[];let y=saved??automatic;
    if(saved==null){
      while(used.some(v=>Math.abs(v-y)<rowStep-12))y+=rowStep;
      used.push(y);rows.set(column,used);
    }
    result[n.id]={x:120+column*320,y};
  }
  return result;
}
export function pathForkLayout(boot,coords,visible=new Set(boot.nodes.map(n=>n.id))){
  return activePathForks(boot).filter(f=>visible.has(f.source)&&coords[f.source]).map(f=>{
    const branches=f.branches.filter(b=>visible.has(b.target)&&coords[b.target]).map(b=>({...b,...coords[b.target]}));
    if(!branches.length)return null;
    const source=coords[f.source];
    return {...f,sourcePosition:source,branches,x:(source.x+Math.min(...branches.map(b=>b.x)))/2,y:source.y};
  }).filter(Boolean);
}
export function pathForkMarkup(fork){
  const {x,y}=fork,a=fork.sourcePosition;
  const wires=`<path class="edge native" d="M${a.x+100} ${a.y}H${x-62}"/>`+fork.branches.map(b=>
    `<path class="edge native" d="M${x+62} ${y}C${x+130} ${y},${b.x-160} ${b.y},${b.x-100} ${b.y}"/><text class="edge-label" x="${(x+62+b.x-100)/2}" y="${(y+b.y)/2-12}">${escapeSvg(b.label)}</text>`).join('');
  return wires+`<g class="path-fork" data-fork="${escapeSvg(fork.id)}" role="img" aria-label="${escapeSvg(fork.label)}"><path d="M${x-62} ${y}L${x} ${y-40}L${x+62} ${y}L${x} ${y+40}Z"/><text x="${x}" y="${y+5}" text-anchor="middle">${escapeSvg(fork.label)}</text><title>원본 조건에 따라 갈라지는 경로 · 두 번 눌러 확대</title></g>`;
}
export function endingGateLayout(boot,coords,visible=new Set(boot.nodes.map(n=>n.id))){
  const ending=activeEnding(boot);if(!ending)return null;
  const {gate}=ending,members=[...ending.finales,ending.prelude,gate.target];
  if(!members.every(id=>visible.has(id)&&coords[id]))return null;
  const target=coords[gate.target],left=Math.max(...ending.finales.map(id=>coords[id].x));
  return {...gate,ending,members,parents:ending.finales.map(id=>({id,...coords[id]})),
    preludePosition:coords[ending.prelude],targetPosition:target,
    orX:left+(target.x-left)/3,x:left+(target.x-left)*2/3,y:target.y};
}
export function endingGateMarkup(gate){
  const {x,y,orX,preludePosition:p,targetPosition:t}=gate;
  const paths=gate.parents.map(a=>`<path class="edge native" d="M${a.x+100} ${a.y}C${orX-100} ${a.y},${orX-100} ${y},${orX-60} ${y}"/>`).join('')+
    `<path class="edge native" d="M${orX+60} ${y}H${x-62}"/><path class="edge native" d="M${p.x+100} ${p.y}C${x-130} ${p.y},${x-130} ${y+40},${x} ${y+40}"/><path class="edge native" d="M${x+62} ${y}H${t.x-100}"/>`;
  return paths+`<g class="path-fork ending-gate" data-ending-gate="${escapeSvg(gate.id)}" role="img" aria-label="${escapeSvg(gate.label)}"><rect x="${orX-60}" y="${y-26}" width="120" height="52" rx="10"/><text x="${orX}" y="${y+5}" text-anchor="middle">하나 이상</text><text class="gate-caption" x="${orX}" y="${y-42}" text-anchor="middle">본편 엔딩</text><path d="M${x-62} ${y}L${x} ${y-40}L${x+62} ${y}L${x} ${y+40}Z"/><text x="${x}" y="${y+5}" text-anchor="middle">모두 충족</text><text class="gate-caption" x="${x-80}" y="${p.y-12}" text-anchor="middle">열린 문 클리어</text><title>본편 엔딩 중 하나와 열린 문 완료가 모두 필요 · 두 번 눌러 확대</title></g>`;
}
export function visibleCards(nodes,coords,camera){
  return nodes.filter(n=>{const p=coords[n.id];return p&&p.x>camera.x-140&&p.x<camera.x+camera.w+140&&p.y+cardHeight(n)-78>camera.y-22&&p.y<camera.y+camera.h+100});
}
export function seriesLabel(node){
  const names=[...new Set((node.series_titles??[]).filter(s=>typeof s==='string'&&s.trim()).map(s=>s.trim()))];
  return names.join(' / ')||(node.created?'참전작품 미지정':'참전작품 확인 중');
}
export function seriesLines(node,width=18,maxLines=3){
  const names=[...new Set((node.series_titles??[]).filter(s=>typeof s==='string'&&s.trim()).map(s=>s.trim()))];
  if(!names.length)return [seriesLabel(node)];
  const shown=names.length>maxLines?[...names.slice(0,maxLines-1),'외 '+(names.length-maxLines+1)+'작품']:names;
  return shown.map(name=>cardLines(name,width,1)[0]);
}
export function cardLines(value,width=18,maxLines=3){
  const chars=Array.from(value),lines=[];
  for(let i=0;i<Math.min(chars.length,width*maxLines);i+=width)lines.push(chars.slice(i,i+width).join(''));
  if(chars.length>width*maxLines)lines[lines.length-1]+='…';return lines;
}
const escapeSvg=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const workNames=node=>[...new Set((node.series_titles??[]).filter(s=>typeof s==='string'&&s.trim()).map(s=>s.trim()))];
export const cardHeight=node=>168+Math.max(0,workNames(node).length-3)*22;
export function missionHeading(node,{left=-88,top=-42,width=176}={}){
  const type=missionType(node),label=missionTypeLabel(type),badgeWidth=Math.max(38,label.length*11+10);
  const chars=Array.from(node.title??''),firstSize=Math.max(3,Math.floor((width-badgeWidth-8)/15));
  const first=chars.slice(0,firstSize).join(''),second=cardLines(chars.slice(firstSize).join(''),Math.floor(width/15),1)[0]??'';
  return `<g class="mission-type type-${type}" transform="translate(${left},${top})"><rect width="${badgeWidth}" height="21" rx="6"/><text x="${badgeWidth/2}" y="15" text-anchor="middle">${label}</text><title>미션 유형: ${type==='combat'?'일회성 전투':label}</title></g><text class="mission-title" x="${left+badgeWidth+8}" y="${top+15}">${escapeSvg(first)}</text>${second?`<text class="mission-title" x="${left}" y="${top+35}">${escapeSvg(second)}</text>`:''}`;
}
export function workChips(node,{left=-90,top=8,width=180}={}){
  const names=workNames(node),unknown=!names.length;
  return (unknown?[seriesLabel(node)]:names).map((name,i)=>`<g class="series-chip${unknown?' unknown':''}" transform="translate(${left},${top+i*22})"><rect width="${width}" height="19" rx="3"/><text class="series" x="${width/2}" y="13" text-anchor="middle">${escapeSvg(cardLines(name,Math.floor((width-12)/10),1)[0])}</text><title>${escapeSvg(name)}</title></g>`).join('');
}
export function newMissionPosition(coords,camera){
  const x=Math.max(380,Math.min(1000000,Math.round(camera.x+camera.w/2)));
  let y=Math.max(0,Math.min(1000000,Math.round(camera.y+camera.h/2)));
  const near=Object.values(coords).filter(p=>Math.abs(p.x-x)<240);
  while(near.some(p=>Math.abs(p.y-y)<170)&&y<999820)y+=180;
  return {x,y};
}
export const missionType=node=>missionTypeCode(node.category);
export function filterNodes(boot,{query='',category='all',categories=null,status='all'}={}){
  const q=query.trim().toLocaleLowerCase();
  return boot.nodes.filter(n=>(!q||[n.id,n.title,missionTypeSearch(n.category),...n.contexts,...n.original_titles,...(n.series_titles??[])].join(' ').toLocaleLowerCase().includes(q))&&
    (category==='all'||n.category===category)&&(!categories||categories.includes(missionType(n)))&&
    (status==='all'||status==='edited'&&n.edited||status==='unlinked'&&!n.contexts.length||
     status==='locked'&&n.locked||status==='split'&&n.group||status==='general'&&!n.group));
}
export function insertionAt(boot,id,point,coords){
  if(fixed(boot,id)||boot.nodes.find(n=>n.id===id)?.locked)return null;
  for(const edge of boot.edited_edges){
    if(edge.source===id||edge.target===id)continue;
    const a=coords[edge.source],b=coords[edge.target];if(!a||!b)continue;
    const mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
    if(Math.hypot(point.x-mx,point.y-my)<50)return {kind:'insert_between',source:edge.source,target:edge.target,mission_id:id,x:point.x,y:point.y};
  }
  return null;
}

export function zoomCamera(camera,factor,anchor={x:camera.x+camera.w/2,y:camera.y+camera.h/2}){
  if(!Number.isFinite(factor)||factor<=0)return {...camera};
  const w=Math.max(80,Math.min(2000000,camera.w*factor)),ratio=w/camera.w;
  return {x:anchor.x-(anchor.x-camera.x)*ratio,y:anchor.y-(anchor.y-camera.y)*ratio,w,h:camera.h*ratio};
}
export function fitCamera(bounds,width,height,padding=120){
  const aspect=Math.max(1,width)/Math.max(1,height);
  const w=Math.max(80,bounds.right-bounds.left+padding*2,(bounds.bottom-bounds.top+padding*2)*aspect);
  const h=w/aspect,cx=(bounds.left+bounds.right)/2,cy=(bounds.top+bounds.bottom)/2;
  return {x:cx-w/2,y:cy-h/2,w,h};
}
export function installChartWheel(target,zoom,pan){
  const handler=event=>{
    event.preventDefault();
    if(event.ctrlKey){
      event.stopPropagation();
      if(!event.deltaY)return;
      const unit=event.deltaMode===1?16:event.deltaMode===2?Math.max(1,target.clientHeight??500):1;
      const delta=Math.max(-400,Math.min(400,event.deltaY*unit));
      zoom(Math.exp(delta*.0015),event);
    }else pan(event);
  };
  target.addEventListener('wheel',handler,{passive:false});
  return ()=>target.removeEventListener('wheel',handler);
}

export function placementEvidenceMarkup(node,awaiting){
  const continuity=node.timeline_opening_continuity;
  const joined=continuity?.path_count?`<details class="timeline-evidence"><summary>초반부터 이어진 조건부 경로</summary><p class="small">지상·우주의 초반 ${escapeSvg(continuity.path_count)}개 경로에서 나온 미션 상태와 플래그를 초기화하지 않고, 펜타고나·케레스와 이후 ${escapeSvg(continuity.cohort_terminal_paths)}개 완료 순서까지 이어 계산했습니다.</p><p class="small">초기 상태·완료 허용·외부 사건 고정을 가정한 필드 계산입니다. 실제 강제 출격 시점과 전체 게임 경로는 별도 확인합니다.</p></details>`:'';
  const post=node.timeline_post_ceres_continuity;
  const postMarkup=post?`<details class="timeline-evidence"><summary>케레스 이후 동시 선택 · 조건부</summary><p class="small">앞선 ${escapeSvg(post.entry_path_count)}개 경로의 상태를 이어 지르크스탄과 케레스 이후 3개 미션의 동시 선택, Factor005가 다음 처리 대상 완료 시 갱신되는 시나리오를 계산했습니다. 종료 경로 ${escapeSvg(post.terminal_path_count)}개 중 우뚝 솟은 빛 긴급 후보 ${escapeSvg(post.light_boundary_paths)}개, Factor 갱신 대기 ${escapeSvg(post.factor_wait_paths)}개입니다.</p><p class="small">Factor 갱신 대상 포함 여부는 가정입니다. 우뚝 솟은 빛 긴급 후보에서 멈추며 자동 출격·완료는 계산하지 않았습니다. 전체 최초 공개 시기는 확인 대기입니다.</p></details>`:'';
  const postLight=node.timeline_post_light_continuity;
  const postLightMarkup=postLight?`<details class="timeline-evidence"><summary>우뚝 솟은 빛 이후 · 조건부 갱신</summary><p class="small">원본 ${escapeSvg(postLight.source_record_count)}개 기록의 같은 상태를 이어 긴급 후보 ${escapeSvg(postLight.urgent_entry_count)}개 경계에서 선택 목록 제한을 조건부로 계산했습니다. 사용자 선택과 완료 허용을 외부 입력으로 둔 다음 1회 완료 ${escapeSvg(postLight.next_completion_paths)}개 경우에서 Factor000 갱신과 우주를 달리는 섬광의 타이머 3 공개를 대조했습니다.</p><p class="small">목록 순서·처리 대상·완료 허용은 가정이며 자동 출격과 전체 공개 시기를 확인한 결과는 아닙니다.</p></details>`:'';
  const finish=node.timeline_post_light_finish;
  const finishMarkup=finish?`<details class="timeline-evidence"><summary>잔스칼 잠입까지 · 남은 선택 대조</summary><p class="small">원본 ${escapeSvg(finish.source_record_count)}개 상태를 초반부터 보존하고, 정한 대상 안의 남은 선택 ${escapeSvg(finish.terminal_path_count)}개 순서를 계산했습니다. 합류 조건이 없는 미션은 완료시키지 않습니다.</p><p class="small">새로운 날개는 격추수 조건에 따라 먼저 열릴 수 있어 뒤에 고정하지 않습니다. 이 계산에서는 외부 사건과 수치 변화를 고정했으며, 정화로 넘어가려면 기존 새로운 날개 완료 상태가 필요합니다. 전체 게임 경로는 확인 대기입니다.</p></details>`:'';
  const context=node.timeline_pending_context;
  const statusLabels={OPENING_TRUE_CLOSING_FALSE:'공개 조건 성립',OPENING_NOT_SATISFIED:'공개 조건 미충족',CLOSING_SATISFIED:'폐쇄 조건 성립',INPUTS_REQUIRED:'추가 입력 필요'};
  const contextMarkup=context?`<details class="timeline-evidence"><summary>진행 상태에서 조건 대조</summary><p class="small">같은 상태를 이어 계산한 ${escapeSvg(context.context_count)}개 상태와 이 미션의 조건을 대조했습니다. ${Object.entries(context.status_counts??{}).map(([key,count])=>`${escapeSvg(statusLabels[key]??key)} ${escapeSvg(count)}`).join(' · ')}</p><p class="small">읽지 않은 진행 정보·수치는 미확인으로 남깁니다. 미션 자체의 과거 상태를 재구성한 결과가 아니므로 공개 시점·선택 가능 여부를 확정하지 않습니다.</p></details>`:'';
  const first=(node.timeline_first_release_windows??[]).filter(row=>row.status==='PROVEN_IN_EXPLICIT_WINDOW');
  const releases=first.length?`<details class="timeline-evidence"><summary>구간 내 첫 공개 시점 · 조건부 순서 대조</summary><p class="small">가정한 초기 상태·플래그·완료 허용 조건에서, 이 구간 안의 모든 완료 순서를 계산했습니다.</p><ul>${first.map(row=>`<li>${escapeSvg(row.label)}: ${row.min_completion_count===null?'이 입력에서는 공개되지 않음':row.min_completion_count===0&&row.max_completion_count===0?'구간 진입 시 공개':`추가 완료 ${escapeSvg(row.min_completion_count)}~${escapeSvg(row.max_completion_count)}회에서 처음 공개`} · 공개 없이 끝나는 순서 ${escapeSvg(row.never_opened_path_count)}개</li>`).join('')}</ul><p class="small">게임 시작부터의 최초 회차와 전체 도달성은 별도 확인합니다.</p></details>`:'';
  const window=node.timeline_upstream_window;
  const upstream=window?.status==='SOURCE_BOUND_CONDITIONAL_WINDOW'?`<details class="timeline-evidence"><summary>선행 구간 검증 · 조건부</summary><p class="small">${escapeSvg(window.summary_text)}</p><p class="small">최초 공개 시기·게임 실행은 별도 확인</p></details>`:'';
  const evidence=node.timeline_evidence;if(!evidence)return upstream+releases+joined+postMarkup+postLightMarkup+finishMarkup+contextMarkup;
  const inputs=evidence.inputs??[],opening=inputs.filter(e=>e.array_index===0).length;
  const audit=node.timeline_pending_audit;
  const reasons=awaiting?`<p class="small">시기 확인 대기: ${escapeSvg(audit?.summary_text??evidence.reasons_text)}</p>`:'';
  const windows=audit?.progression_evidence?.windows;
  const progression=Array.isArray(windows)?`<p class="small">${windows.length?`확인된 연속 구간 ${escapeSvg(windows.length)}개`:'확인된 연속 구간 없음'} · 전체 시기 확인 대기</p>`:'';
  const identified=audit?`<details class="timeline-evidence"><summary>개별 규명 결과 · ${audit.rule_status==='VERIFIED_CONDITIONAL_RULE'?'원본 조건식 확인':'조건 확인 중'}</summary><p class="small">공개: ${escapeSvg(audit.opening_text)}</p><p class="small">폐쇄: ${escapeSvg(audit.closing_text)}</p><p class="small">남은 확인: ${escapeSvg(audit.remaining_text)}</p>${progression}</details>`:'';
  return `${reasons}${identified}${upstream}${releases}${joined}${postMarkup}${postLightMarkup}${finishMarkup}${contextMarkup}<details class="timeline-evidence"><summary>원본 조건 추적 · 공개 ${opening}개 · 폐쇄 ${inputs.length-opening}개</summary><p class="small">발생처만으로 선행 미션을 확정하지 않습니다. 공개·폐쇄 조건의 결합과 발생 시점을 함께 확인합니다.</p><ol class="parts">${inputs.map(e=>`<li>${e.array_index===0?'공개':'폐쇄'} · ${escapeSvg(e.description)}</li>`).join('')||'<li>별도 조건 없음 · 시작 처리 확인</li>'}</ol></details>`;
}

export function timelineStageLabel(boot,stages,stage,fallback){
  return boot.nodes.some(n=>n.timeline_timing_pending&&stages[n.id]===stage)?'조건부 미션':fallback;
}
