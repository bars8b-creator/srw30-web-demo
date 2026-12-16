export const ZOOM_LEVELS=Object.freeze([100,150,200,250,300,350,400]);
export function zoomPercent(value){const number=Number(value);return ZOOM_LEVELS.includes(number)?number:100;}
export function setGridZoom(state,value){state.zoom=zoomPercent(value);return state.zoom;}
export function stepGridZoom(state,direction){const index=ZOOM_LEVELS.indexOf(zoomPercent(state.zoom));return setGridZoom(state,ZOOM_LEVELS[Math.max(0,Math.min(ZOOM_LEVELS.length-1,index+Math.sign(direction)))]);}
export function wheelZoomDirection(event){
  if(!event.ctrlKey||!Number.isFinite(event.deltaY)||event.deltaY===0)return 0;
  event.preventDefault();return event.deltaY<0?1:-1;
}
export function zoomControls(state){
  const percent=zoomPercent(state.zoom);
  const icon=sign=>`<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6M6.5 10h7${sign==='+'?'M10 6.5v7':''}"/></svg>`;
  return `<div class="grid-zoom-controls" role="group" aria-label="맵 배율"><button data-op="grid-zoom-in" aria-label="맵 확대" title="돋보기 + · 50% 확대" ${percent===400?'disabled':''}>${icon('+')}</button><button data-op="grid-zoom-out" aria-label="맵 축소" title="돋보기 − · 50% 축소" ${percent===100?'disabled':''}>${icon('-')}</button><label>배율<select id="grid-zoom" title="100%는 화면에 맞춘 크기입니다.">${ZOOM_LEVELS.map(p=>`<option value="${p}" ${p===percent?'selected':''}>${p}%</option>`).join('')}</select></label></div>`;
}
