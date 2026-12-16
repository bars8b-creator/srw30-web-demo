import {junctionStages} from './campaign-view.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={choice:'하나 선택',automatic:'자동 결정',parallel:'동시 진행',all:'모두 완료',any:'하나 이상'};
const finite=point=>point&&Number.isFinite(point.x)&&Number.isFinite(point.y);
const criterionCount=node=>!node?0:node.all?node.all.reduce((n,x)=>n+criterionCount(x),0):node.any?node.any.reduce((n,x)=>n+criterionCount(x),0):1;

export function junctionLayouts(boot,coords){
  const stages=junctionStages(boot),nodes=new Map(boot.nodes.map(n=>[n.id,n]));
  return Object.entries(boot.project.state.junctions??{}).map(([id,gate])=>{
    const inputs=(gate.inputs??[]).filter(mid=>nodes.has(mid)&&finite(coords[mid])).map(mid=>({id:mid,...coords[mid]}));
    const paths=(gate.paths??[]).filter(path=>nodes.has(path.target)&&finite(coords[path.target])).map(path=>({...path,...coords[path.target]}));
    const x=Number.isFinite(stages[id])?120+stages[id]*320:Number.isFinite(gate.x)?gate.x:440;
    const y=Number.isFinite(gate.y)?gate.y:inputs.length?inputs.reduce((sum,p)=>sum+p.y,0)/inputs.length:180;
    return {...gate,id,x,y,inputs,paths,kindLabel:labels[gate.kind]??'분기점',
      needs_connection:Boolean(gate.needs_connection||!inputs.length||!paths.length||inputs.length!==(gate.inputs??[]).length||paths.length!==(gate.paths??[]).length)};
  });
}

export function junctionMarkup(boot,coords,selectedId=null,readonly=false){
  const names=new Map(boot.nodes.map(n=>[n.id,n.title??n.id]));
  return junctionLayouts(boot,coords).map(gate=>{
    const {id,x,y}=gate;
    const edge=(mid,d,direction)=>`<path class="edge junction-edge" data-junction-edge-id="${esc(id)}" data-junction-mission-id="${esc(mid)}" data-junction-direction="${direction}" d="${d}" marker-end="url(#arrow)"/>`;
    const inputs=gate.inputs.map(point=>edge(point.id,`M${point.x+100} ${point.y}C${point.x+170} ${point.y},${x-140} ${y},${x-42} ${y}`,'in')).join('');
    const outputs=gate.paths.map(path=>{
      const extra=path.condition?.mission_ids??[],condition=extra.length?` · ${path.condition.mode==='any'?'하나 이상':'모두 완료'}: ${extra.map(mid=>names.get(mid)??mid).join(', ')}`:'';
      const count=criterionCount(path.condition?.criteria),criteria=count?` · 수치·상태 조건 ${count}개`:'';
      const conditions=extra.filter(mid=>finite(coords[mid])).map(mid=>{const a=coords[mid];return `<path class="edge junction-condition-edge" data-junction-condition-id="${esc(id)}" data-junction-path-target="${esc(path.target)}" data-junction-condition-source="${esc(mid)}" d="M${a.x+100} ${a.y}C${a.x+180} ${a.y-60},${path.x-180} ${path.y-60},${path.x-100} ${path.y}"><title>추가 완료 조건: ${esc(names.get(mid)??mid)}</title></path>`}).join('');
      return conditions+edge(path.target,`M${x+42} ${y}C${x+140} ${y},${path.x-170} ${path.y},${path.x-100} ${path.y}`,'out')+
        `<text class="edge-label junction-path-label" x="${(x+42+path.x-100)/2}" y="${(y+path.y)/2-14}" text-anchor="middle">${esc(path.label||names.get(path.target)||path.target)}${esc(condition)}${esc(criteria)}</text>`;
    }).join('');
    const ports=readonly?'':['in','out'].map(kind=>`<circle class="junction-port" cx="${x+(kind==='in'?-42:42)}" cy="${y}" r="8" data-junction-port-id="${esc(id)}" data-junction-port-kind="${kind}" role="button" tabindex="0" aria-label="${esc(gate.title)} ${kind==='in'?'들어오는':'나가는'} 연결"/>`).join('');
    const title=gate.title??'분기점';
    return inputs+outputs+`<g class="path-fork authored-junction${selectedId===id?' selected':''}${gate.needs_connection?' incomplete':''}" data-junction-id="${esc(id)}" role="button" tabindex="0" aria-label="${esc(title)} 분기점 선택"><path d="M${x-42} ${y}L${x} ${y-32}L${x+42} ${y}L${x} ${y+32}Z"/><text x="${x}" y="${y+5}" text-anchor="middle">${esc(gate.kindLabel)}</text><text class="gate-caption" x="${x}" y="${y-56}" text-anchor="middle">${esc(title)}</text>${gate.needs_connection?`<text class="junction-incomplete" x="${x}" y="${y+64}" text-anchor="middle">연결 필요</text>`:''}<title>${esc(title)} · ${esc(gate.kindLabel)}${gate.kind==='choice'?' · 경로 중 하나를 선택합니다.':''}</title>${ports}</g>`;
  }).join('');
}
