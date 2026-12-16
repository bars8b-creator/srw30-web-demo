import {fitCamera,zoomCamera,installChartWheel,seriesLabel,missionHeading,workChips,cardHeight} from './campaign-view.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const routeNames={ground:'지상 시작 경로',space:'우주 시작 경로'};
export function releaseLayout(review,route='both'){
  const result={nodes:[],lanes:[],bounds:{left:0,top:0,right:600,bottom:400}};let top=0;
  for(const [key,data] of Object.entries(review.routes)){
    if(route!=='both'&&key!==route)continue;
    const max=Math.max(0,...Object.values(data.nodes).map(n=>n.phase??0)),rows=new Map(),rowStep=Math.max(180,...Object.values(review.missions).map(n=>cardHeight(n)+24));
    const ids=Object.keys(data.nodes).filter(id=>data.nodes[id].reason!=='OTHER_START_BRANCH').sort((a,b)=>(data.nodes[a].phase??max+1)-(data.nodes[b].phase??max+1)||a.localeCompare(b));
    for(const id of ids){
      const n=data.nodes[id],column=id===review.terminal?max+2:n.phase??max+1,row=rows.get(column)??0;rows.set(column,row+1);
      result.nodes.push({id,route:key,key:`${key}:${id}`,phase:n.phase,column,x:150+column*300,y:top+140+row*rowStep,title:review.missions[id]?.title??id,series_titles:review.missions[id]?.series_titles??[],category:review.missions[id]?.category??'unknown'});
    }
    const height=200+Math.max(1,...rows.values())*rowStep;
    result.lanes.push({route:key,top,bottom:top+height,max,pending:ids.filter(id=>data.nodes[id].phase===null).length});
    top+=height+80;result.bounds.right=Math.max(result.bounds.right,150+(max+2)*300+140);
  }
  result.bounds.bottom=top;return result;
}
export function directClearLinks(review,layout){
  const keys=new Map(layout.nodes.map(n=>[n.key,n])),seen=new Set(),edges=[];
  for(const target of layout.nodes)for(const p of review.conditions[target.id]?.opening.rows??[]){
    const source=keys.get(`${target.route}:${p.target}`),key=`${target.key}:${p.target}`;
    if(p.opcode!==2||p.operand!==1||!source||seen.has(key))continue;
    seen.add(key);edges.push({source,target,route:target.route,group:p.group});
  }
  return edges;
}
export function mountReleaseView({api,onSelect,notify}){
  const $=id=>document.getElementById(id),svg=$('release-canvas');let review=null,layout=null,selected=null,camera={x:0,y:0,w:1000,h:550},drag=null,active=false,pending=null,evidenceKey=null,fitted=false;
  function point(event){const p=svg.createSVGPoint();p.x=event.clientX;p.y=event.clientY;return p.matrixTransform(svg.getScreenCTM().inverse())}
  function fit(){if(!layout)return;const r=svg.getBoundingClientRect();camera=fitCamera(layout.bounds,r.width,r.height,60);fitted=true;draw()}
  function focus(){if(!layout)return;const n=layout.nodes.find(n=>n.key===selected)??layout.nodes.find(n=>n.id===review.routes[n.route].root);if(!n)return;selected=n.key;const r=svg.getBoundingClientRect(),height=cardHeight(n),w=Math.max(1000,(height+80)*Math.max(1,r.width)/Math.max(1,r.height)),h=w*Math.max(1,r.height)/Math.max(1,r.width);camera={x:n.x-w/2,y:n.y+(height-70)/2-h/2,w,h};draw();inspect(n)}
  function zoom(factor,anchor){camera=zoomCamera(camera,factor,anchor);draw()}
  function draw(){
    if(!layout)return;svg.setAttribute('viewBox',`${camera.x} ${camera.y} ${camera.w} ${camera.h}`);
    $('release-zoom').textContent=(100000/camera.w).toFixed(1)+'%';
    $('release-guides').innerHTML=layout.lanes.map(l=>`<g><rect x="0" y="${l.top}" width="${layout.bounds.right}" height="${l.bottom-l.top}" fill="${l.route==='ground'?'#19354a':'#232c50'}"/><text x="25" y="${l.top+35}" class="release-lane">${routeNames[l.route]} · 배치 후보 ${review.routes[l.route].assigned}개 · 조건 미연결 ${l.pending}개</text>${Array.from({length:l.max+3},(_,i)=>`<path d="M${150+i*300} ${l.top+72}V${l.bottom}" stroke="#8aabc028"/><text x="${90+i*300}" y="${l.top+70}">${i===l.max+1?'시점 확인 대기':i===l.max+2?'진엔딩 · 종료 기준':'근거 단계 '+i}</text>`).join('')}</g>`).join('');
    $('release-links').innerHTML=directClearLinks(review,layout).map(({source:a,target:b,group})=>`<path d="M${a.x+120},${a.y}C${a.x+200},${a.y} ${b.x-200},${b.y} ${b.x-120},${b.y}" class="release-edge"><title>원본 클리어 참조 · ${group}묶음 · OR 조건 가능</title></path>`).join('');
    $('release-cards').innerHTML=layout.nodes.map(n=>`<g class="release-node ${selected===n.key?'selected':''} ${n.phase===null?'pending':''}" data-release-key="${esc(n.key)}" tabindex="0" role="button" aria-label="${esc(routeNames[n.route]+' · '+n.title)}" transform="translate(${n.x},${n.y})"><rect x="-120" y="-35" width="240" height="${cardHeight(n)}" rx="5"/><text x="-108" y="-18" class="release-kind">${n.id===review.terminal?'진엔딩 · 종료 기준':n.phase===null?'시점 확인 대기':'조건부 배치 후보'}</text>${missionHeading(n,{left:-108,top:-1,width:216})}${workChips(n,{left:-108,top:44,width:216})}<title>${esc(n.title+' · '+n.id+' · '+routeNames[n.route]+'\n참전작품: '+seriesLabel(n))}</title></g>`).join('');
  }
  const guardNames={auxiliary_state:'원본 보조 상태 검사',timer_updates:'타이머의 유효 갱신 횟수',native_predicate:'격추 수·클리어 수 등 원본 조건',script_branch:'특정 스크립트 경로의 플래그 요청',choice_slot:'대화 선택 슬롯',intermission_event:'차트 밖 이벤트 경유'};
  function conditionRows(rows){return rows.length?rows.map(p=>`<li><b>${p.group}</b> · ${p.opcode===2?'미션 클리어: '+esc(review.missions[p.target]?.title??p.target):p.opcode===30?'진행 플래그 #'+p.operand:'원본 조건 종류 '+p.opcode+' · 값 '+p.operand}<small>보조 상태 ${esc(p.aux.join('/'))}</small></li>`).join(''):'<li>원본 조건 없음</li>'}
  function inspect(n){
    const data=review.routes[n.route].nodes[n.id],conditions=review.conditions[n.id],guards=data.recipe?.guards??[],events=data.recipe?.events??[];
    $('release-detail').innerHTML=`<h3>${esc(n.title)}</h3><p>${routeNames[n.route]} · ${data.phase===null?'배치 시점 확인 대기':'근거 단계 '+data.phase+' · 조건부 후보'}</p><p class="small">이 카드는 두 경로에서 같은 미션 ID를 공유합니다. 원본 검토는 저장된 편집 연결선을 변경하지 않습니다.</p>${data.recipe?`<details open><summary>이 후보에 남은 조건 ${guards.length}개</summary><ul>${guards.map(g=>`<li>${esc(guardNames[g.kind]??g.kind)}${g.kind==='timer_updates'?' · '+g.count+'회 (플레이 화수와 다름)':g.kind==='choice_slot'?' · 슬롯 '+g.count+' (선택 문구 대응 미확정)':''}<small>${esc(g.key)}</small></li>`).join('')||'<li>추가로 연결된 조건 없음 · 실행 검증은 별도</li>'}</ul></details>`:'<p>반대 경로 조건 또는 연결하지 못한 진행 조건이 남아 있습니다. 임의의 해금 시점을 넣지 않았습니다.</p>'}<details><summary>원본 공개·폐쇄 조건</summary><p class="small">A 중 하나 또는 (B 모두 + C 중 하나). C가 없으면 B 모두. 폐쇄 조건을 먼저 검사합니다.</p><h4>공개</h4><ul>${conditionRows(conditions.opening.rows)}</ul><h4>폐쇄</h4><ul>${conditionRows(conditions.closing.rows)}</ul><pre>${esc(JSON.stringify(conditions,null,2))}</pre></details><details><summary>한 조건 조합의 경유 근거 ${events.length}개</summary><ul>${events.map(e=>{const info=review.events[e],kind={complete:'클리어',close:'자동 폐쇄',automatic:'자동 이벤트',timer:'타이머',script_branch:'스크립트 분기',choice_slot:'선택 슬롯'}[info?.kind]??e;return `<li>${esc(kind+' · '+(review.missions[info?.record]?.title??info?.record??e))}</li>`}).join('')}</ul></details><p class="small">원본 근거 조합을 제한된 범위에서 탐색한 결과입니다. 실제 동시 선택·최단 해금 시점·전체 경로의 게임 실행은 아직 확정하지 않았습니다.</p><code>${esc(n.id)}</code>`;
  }
  function choose(key){const n=layout?.nodes.find(n=>n.key===key);if(!n)return;selected=key;draw();inspect(n);onSelect(n.id)}
  async function load(){
    if(pending)return pending;
    $('release-status').textContent='지상·우주 원본 조건을 연결하는 중…';
    pending=(async()=>{try{const result=await api('/api/campaign/release-review'),next=result.review,key=JSON.stringify([next.source_fingerprint,next.script_evidence_key]);
      if(evidenceKey!==key){fitted=false;evidenceKey=key}review=next;layout=releaseLayout(review,$('release-route').value);
      if(!layout.nodes.some(n=>n.key===selected))selected=layout.nodes.find(n=>n.id===review.routes[n.route].root)?.key??null;
      $('release-status').textContent=`${Object.keys(review.missions).length}개 원본 전투 미션 · 지상·우주 분기 근거 · 후보 배치, 실행 미검증`;
      $('release-summary').textContent=`${review.script_evidence==='SOURCE_BOUND_STATIC_REQUESTS'?'스크립트 근거 일치':'스크립트 근거 미연결'} · 탐색 상한 ${review.max_plans}개 조합 · 일부 조합 생략 가능`;
      if(active&&!fitted)fit();else draw();search();const n=layout.nodes.find(n=>n.key===selected);if(n)inspect(n);
    }catch(e){$('release-status').textContent=e.message;notify(e.message)}finally{pending=null}})();return pending;
  }
  $('release-route').onchange=()=>{if(!review)return;layout=releaseLayout(review,$('release-route').value);if(!layout.nodes.some(n=>n.key===selected))selected=layout.nodes.find(n=>n.id===review.routes[n.route].root)?.key;fit();search();const n=layout.nodes.find(n=>n.key===selected);if(n)inspect(n)};
  $('release-fit').onclick=fit;$('release-focus').onclick=focus;$('release-zoom-in').onclick=()=>zoom(.8);$('release-zoom-out').onclick=()=>zoom(1.25);
  function search(){const query=$('release-search').value.trim().toLocaleLowerCase(),matches=layout?.nodes.filter(n=>`${n.title} ${n.id}`.toLocaleLowerCase().includes(query))??[];
    $('release-search-results').innerHTML=query?matches.slice(0,24).map(n=>`<button data-release-result="${esc(n.key)}">${esc(n.title)} · ${routeNames[n.route]}</button>`).join('')||'<p>검색 결과 없음</p>':''}
  $('release-search').oninput=search;
  $('release-search-results').onclick=event=>{const key=event.target.closest('[data-release-result]')?.dataset.releaseResult;if(key){choose(key);focus();$('release-search-results').innerHTML=''}};
  svg.onkeydown=event=>{const key=event.target.closest('[data-release-key]')?.dataset.releaseKey;if(key&&['Enter',' '].includes(event.key)){event.preventDefault();choose(key)}};
  svg.onpointerdown=event=>{const key=event.target.closest('[data-release-key]')?.dataset.releaseKey;if(key){choose(key);return}drag={x:event.clientX,y:event.clientY,camera:{...camera}};svg.setPointerCapture(event.pointerId)};
  svg.onpointermove=event=>{if(!drag)return;const r=svg.getBoundingClientRect();camera={...drag.camera,x:drag.camera.x-(event.clientX-drag.x)*drag.camera.w/r.width,y:drag.camera.y-(event.clientY-drag.y)*drag.camera.h/r.height};draw()};
  svg.onpointerup=svg.onpointercancel=()=>{drag=null};
  installChartWheel(svg,(f,event)=>zoom(f,point(event)),event=>{camera.x+=event.deltaX*camera.w/Math.max(1,svg.clientWidth);camera.y+=event.deltaY*camera.h/Math.max(1,svg.clientHeight);draw()});
  new ResizeObserver(()=>{if(!active||!layout)return;const r=svg.getBoundingClientRect();if(r.width<=0||r.height<=0)return;camera={...camera,h:camera.w*r.height/r.width};draw()}).observe(svg);
  return {setVisible(value){active=value;if(active)return load()}};
}
