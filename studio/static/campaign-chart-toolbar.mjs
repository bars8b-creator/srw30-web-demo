export function mountChartToolbar(button, groups, doc) {
  let expanded = true;
  function render() {
    for (const group of groups) group.hidden = !expanded;
    button.setAttribute('aria-expanded', String(expanded));
    button.textContent = expanded ? '도구 접기' : '도구 펼치기';
  }
  button.onclick = () => {
    if (expanded && groups.some(group => group.contains(doc.activeElement))) button.focus();
    expanded = !expanded;
    render();
  };
  render();
}
