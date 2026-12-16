import {koreanMenuName} from '../menu-korean-labels.mjs';
import {anonymousDummyLabel,hiddenAnonymousDummy} from "../anonymous-dummy-labels.mjs";
import {unitDisplayData} from './unit_display_data.mjs';
import {catalogEntry,installedRobotImage} from './installed_catalog.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const japanese=/[\u3040-\u30ff\u3400-\u9fff]/;
export function koreanName(w,id){
  if(!id)return '미연결';
  const installed=catalogEntry(w,id);if(installed){
    const presentation={...installed,id,robot_id:installed.robot_id??installed.id};
    if(hiddenAnonymousDummy(presentation))return "???";
    const dummy=anonymousDummyLabel(presentation,installed.name);
    if(dummy)return dummy;
    const raw=koreanMenuName(presentation,installed.name),kind=String(id).startsWith('pid_')?'파일럿':'기체';
    const name=raw==='???'||installed.name_status==='SOURCE_ANONYMOUS'?'정체불명 '+kind:raw&&!/^(pid_|rid_)/.test(raw)?raw:'이름 미확인 '+kind;
    const source=installed.source_tag??/^\[(VXT|Y|V|X|T|30)\]/i.exec(name)?.[1]??'확인중';
    return `[${source}] ${name.replace(/^\[(?:VXT|Y|V|X|T|30)\]\s*/i,'')}`;
  }
  const label=w.catalog_labels?.[id];
  const raw=label??unitDisplayData.names[id]??'';
  if(/^(pid_|rid_)/.test(id)){
    const name=koreanMenuName({id},raw);
    if(name&&name!=='이름 미확인'&&name!==id)return name;
  }
  return label&&!japanese.test(label)?label:label?'한국어 이름 미등록':String(id).startsWith('pid_')?'이름 미확인 파일럿':String(id).startsWith('rid_')?'이름 미확인 기체':id;
}
const textTranslations={
  '敵の全滅。':'적 전멸.',
  '[p1:豹馬]の撃墜。':'효마 격추.',
  'いずれかの味方ユニットの撃墜。':'아군 기체 중 하나라도 격추.',
  '味方戦艦の撃墜。\n[p1:豹馬]の撃墜。':'아군 전함 격추.\n효마 격추.',
  '[r1:ドライストレーガー]の撃墜。\n[p1:ジェイデッカー]の撃墜。':'드라이스트레가 격추.\n제이데커 격추.'
};
let objectiveLabels={};
export function setObjectiveLabels(labels){objectiveLabels=labels??{};}
export function koreanText(text,sourceStatus){
  if(sourceStatus==='draft')return String(text??'');
  return objectiveLabels[text]??textTranslations[text]??String(text??'').split('\n').map(line=>objectiveLabels[line]??textTranslations[line]??(japanese.test(line)?'한국어 목표 문구 연결 필요':line)).join('\n');
}
export function mapUnitImage(id){const row=installedRobotImage(id);return row?.image?row:unitDisplayData.robots[id];}
export function unitImageMarkup(id,name){
  const sprite=mapUnitImage(id);
  if(!sprite)return '';
  return `<img class="unit-name-icon" src="${esc(sprite.image)}" loading="lazy" alt="" aria-hidden="true">`;
}
