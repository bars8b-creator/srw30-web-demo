const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hash = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const text = value => typeof value === 'string' && value.length > 0;
const conditionCap = cap => text(cap?.id) && text(cap?.record_id) && hash(cap?.raw_sha256);
const timerCap = cap => text(cap?.record_id) && hash(cap?.header_sha256) && Number.isInteger(cap?.value);
const keys = (obj, names) => obj && typeof obj === 'object' && !Array.isArray(obj) && Object.keys(obj).sort().join(',') === [...names].sort().join(',');

export const emptyLifecycle = () => ({omit_conditions: [], timer: null});

const progressionEdits = new Set(['set_prerequisites','connect','disconnect','disconnect_original',
  'insert_between','create_junction','set_junction','remove_junction','connect_junction','disconnect_junction']);

export function preserveNativeConditions(operation) {
  return progressionEdits.has(operation?.kind)
    ? {...operation,preserve_native_conditions:true}
    : operation;
}

export function lifecycleConditionChange(values, cap, keep) {
  if (!conditionCap(cap) || typeof keep !== 'boolean') throw Error('수정 가능한 원본 조건을 선택하세요.');
  const next = structuredClone(values ?? emptyLifecycle());
  next.omit_conditions = next.omit_conditions.filter(row => row.id !== cap.id);
  if (!keep) next.omit_conditions.push({id: cap.id, raw_sha256: cap.raw_sha256});
  next.omit_conditions.sort((a, b) => a.id.localeCompare(b.id));
  return next;
}

export function lifecycleTimerChange(values, cap, value) {
  if (!timerCap(cap)) throw Error('수정 가능한 원본 타이머를 선택하세요.');
  const next = structuredClone(values ?? emptyLifecycle());
  next.timer = value === cap.value ? null : {header_sha256: cap.header_sha256, value};
  return next;
}

export function validateLifecycle(values, catalog, owner) {
  const errors = [];
  if ((!keys(values, ['omit_conditions', 'timer']) && !keys(values, ['omit_conditions', 'timer', 'preserve_conditions'])) ||
      ('preserve_conditions' in values && typeof values.preserve_conditions !== 'boolean') ||
      !Array.isArray(values.omit_conditions) || values.omit_conditions.length > 200) return ['조건과 타이머 편집 형식이 올바르지 않습니다.'];
  const seen = new Set();
  for (const row of values.omit_conditions) {
    const cap = catalog?.conditions?.[row?.id];
    if (!keys(row, ['id', 'raw_sha256']) || !conditionCap(cap) || cap.id !== row.id || cap.record_id !== owner || cap.raw_sha256 !== row.raw_sha256 || seen.has(row.id)) errors.push('원본 조건의 미션·위치·내용 연결이 다릅니다.');
    seen.add(row?.id);
  }
  if (values.timer !== null) {
    const timer = values.timer, cap = catalog?.timers?.[owner];
    if (!keys(timer, ['header_sha256', 'value']) || !Number.isInteger(timer?.value) || timer.value < 0 || timer.value > 32767) errors.push('긴급 전환 횟수는 0부터 32767까지 정수로 입력하세요.');
    if (!timerCap(cap) || cap.record_id !== owner || cap.header_sha256 !== timer?.header_sha256) errors.push('원본 타이머의 미션·내용 연결이 다릅니다.');
  }
  return [...new Set(errors)];
}

export function lifecycleConditionMarkup(row, cap, values) {
  if (!conditionCap(cap) || row?.id !== cap.id || row?.record_id !== cap.record_id || row?.raw_sha256 !== cap.raw_sha256) return '';
  const omitted = (values?.omit_conditions ?? []).some(item => item.id === cap.id && item.raw_sha256 === cap.raw_sha256);
  return `<label><input type="checkbox" data-lifecycle-condition="${esc(cap.id)}" data-lifecycle-target="${esc(cap.record_id)}"${omitted ? '' : ' checked'}>원본 제한 유지</label>`;
}

export function lifecycleTimerMarkup(cap, values) {
  if (!timerCap(cap)) return '';
  const value = values?.timer?.header_sha256 === cap.header_sha256 ? values.timer.value : cap.value;
  return `<label>긴급 전환 횟수 <input type="number" min="0" max="32767" step="1" value="${esc(value)}" data-lifecycle-timer="${esc(cap.record_id)}"></label><button type="button" data-lifecycle-timer-reset="${esc(cap.record_id)}">원본으로</button><small>0은 즉시 전환</small>`;
}
