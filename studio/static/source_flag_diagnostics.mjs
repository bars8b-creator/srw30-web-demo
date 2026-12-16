const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function flagDisplayMarkup({label,symbol,expected}){
  const state=typeof expected==='boolean'?expected?' · 켜짐':' · 꺼짐':'';
  return `${esc(label??'뜻 미확인 플래그')}${state} <code>${esc(symbol)}</code>`;
}

function markerMarkup(title,marker){
  if(!marker)return `<p>${title} 원문 없음</p>`;
  const source=[marker.command,...marker.args].filter(Boolean).join(', ');
  return `<p><strong>${title} ${esc(marker.line)}행</strong> · ${esc(marker.label)} · ${esc(marker.display_value)} <code>${esc(source)}</code></p>`;
}

export function sourceFlagBranchesMarkup(tables){
  if(!tables.length)return '';
  const statuses={MISMATCH:'분기 시작·종료의 원문 불일치',MISSING_END:'종료 원문 미확인',MISSING_BEGIN:'시작 원문 미확인'};
  return `<details><summary>원본 플래그 조건</summary>${tables.map(({table,branches})=>
    `<details><summary>${esc(table)} · ${branches.length}건</summary>${branches.map(({start,end,status})=>
      `<div>${statuses[status]?`<strong>${statuses[status]}</strong>`:''}${markerMarkup('시작',start)}${markerMarkup('종료',end)}</div>`
    ).join('')}</details>`
  ).join('')}</details>`;
}
