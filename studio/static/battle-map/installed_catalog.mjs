import {koreanMenuName} from '../menu-korean-labels.mjs';
import {installedCatalog as bundledCatalog} from './installed_catalog_data.mjs';
let installedCatalog=bundledCatalog;
export function setInstalledCatalog(value,workspace){
  const binding=value?.binding,expected=workspace?.installed_catalog;
  const record=v=>v&&typeof v==='object'&&!Array.isArray(v);
  if(!record(value)||!record(binding)||!expected||binding.schema!==expected.schema||binding.sha256!==expected.sha256)
    throw new Error('업데이트 기체·파일럿 목록의 작업본 연결이 다릅니다.');
  if(!record(value.robots)||!record(value.pilots)||value.robot_variants!=null&&!record(value.robot_variants))
    throw new Error('업데이트 기체·파일럿 목록 형식을 확인하세요.');
  const next=structuredClone(value);
  // Native IDs, names, handles and availability remain authoritative. Reuse
  // only already registered presentation for that exact stable source ID.
  for(const kind of ['robots','pilots','robot_variants']){
    for(const [id,row] of Object.entries(next[kind]??{})){
      const known=bundledCatalog[kind]?.[id]??bundledCatalog.robots?.[row.id];
      if(!known)continue;
      if(!row.image&&known.image){row.image=known.image;if(known.frame_size)row.frame_size=[...known.frame_size];}
      if((!row.series||row.series==='참전작 미분류')&&known.series)row.series=known.series;
    }
  }
  installedCatalog=next;
}
export function hasInstalledCatalog(w){
  const ref=w.installed_catalog,expected=installedCatalog.binding;
  return !!ref&&Object.keys(ref).length===2&&ref.schema===expected.schema&&ref.sha256===expected.sha256;
}
export function catalogEntry(w,id){
  return hasInstalledCatalog(w)?installedCatalog.robot_variants?.[id]??installedCatalog.robots[id]??installedCatalog.pilots[id]??null:null;
}
export function catalogIDs(w,key,{includeDisabled=false}={}){
  const source=w.catalog[key]??[];
  if(!hasInstalledCatalog(w))return source;
  const rows=key==='robot_id'?{...installedCatalog.robots,...installedCatalog.robot_variants}:installedCatalog.pilots;
  const replaced=key==='robot_id'?new Set(Object.values(installedCatalog.robot_variants??{}).map(r=>r.id)):new Set();
  return [...new Set([...source,...Object.keys(rows)])].filter(id=>source.includes(id)||!replaced.has(id)).filter(id=>includeDisabled||rows[id]?.selectable!==false||source.includes(id));
}
export const choiceIDs=(w,key)=>catalogIDs(w,key);
export const installedRobotImage=id=>installedCatalog.robot_variants?.[id]??installedCatalog.robots[id]??null;
export const unitRobotChoice=u=>u.robot_handle!=null?'robot-handle:'+u.robot_handle:u.robot_id;
export function applyRobotChoice(w,unit,choice){
  if(choice&&!choiceIDs(w,'robot_id').includes(choice))throw new Error('연결된 기체 목록에서 선택하세요.');
  const variant=hasInstalledCatalog(w)?installedCatalog.robot_variants?.[choice]:null;
  unit.robot_id=variant?variant.id:choice||null;
  if(variant)unit.robot_handle=variant.handle;else delete unit.robot_handle;
  return unit;
}

// Preset associations are positive evidence only. Absence never proves that
// an engine swap is forbidden; unverified IDs are simply not offered as new choices.
export function pilotChoiceRows(w,robotChoice,currentPilot=null){
  const robot=catalogEntry(w,robotChoice),allowed=new Set(choiceIDs(w,'pilot_id'));
  const owners=new Set((robot?.pilot_evidence??[]).filter(e=>e.kind==='MOD_DEFAULT_OWNER').map(e=>e.pilot_id));
  const locked=robot?.pilot_selection_policy==='MOD_DEFAULT_LOCKED'||['V','X','T','VXT','Y'].includes(robot?.source_tag)||owners.size>0;
  const work=robot?.series&&robot.series!=='참전작 미분류'?robot.series:null;
  const sameWork=!locked&&work?Object.entries(installedCatalog.pilots).filter(([,p])=>p.series===work).map(([id])=>id):[];
  const fallback=locked?(robot?.pilot_ids??[]).filter(id=>owners.has(id)):[...(robot?.pilot_ids??[]),...sameWork];
  const ids=[...new Set(robot?.eligible_pilot_ids??fallback)].filter(id=>id!=='pid_Invalid'&&allowed.has(id));
  if(currentPilot&&!ids.includes(currentPilot)&&(!locked||!owners.size&&!ids.length))ids.unshift(currentPilot);
  return ids.map(id=>{
    const pilot=catalogEntry(w,id),confirmed=(robot?.pilot_ids??[]).includes(id),raw=koreanMenuName({...pilot,id},pilot?.name);
    const name=raw==='???'||pilot?.name_status==='SOURCE_ANONYMOUS'?'정체불명 파일럿':raw&&!/^(pid_|rid_)/.test(raw)?raw.replace(/^\[(?:VXT|Y|V|X|T|30)\]\s*/i,''):'이름 미확인 파일럿';
    const tag=pilot?.source_tag??(/^\[(VXT|Y|V|X|T|30)\]/i.exec(raw??'')?.[1]??'확인중');
    const mod=confirmed&&(robot?.pilot_evidence??[]).some(p=>p.pilot_id===id&&p.kind==='MOD_DEFAULT_OWNER');
    const same=ids.includes(id)&&sameWork.includes(id)||robot?.eligible_pilot_ids?.includes(id);
    return {id,confirmed,status:confirmed?(mod?'MOD_DEFAULT_OWNER':'SOURCE_PRESET_PAIR'):same?'SAME_WORK':'CURRENT_UNVERIFIED',label:`[${tag}] ${confirmed?'[원본] ':''}${name} (${mod?'모드 기본편성 · 고정':confirmed?'원본 편성 확인':same?'같은 참전작':'현재 편성 · 탑승 관계 확인중'})`};
  });
}
export function pilotChoiceHint(w,robotChoice){
  const row=catalogEntry(w,robotChoice);
  if(row?.pilot_evidence?.some(p=>p.kind==='MOD_DEFAULT_OWNER')){
    const mismatch=row.pilot_evidence.some(p=>p.kind==='MOD_DEFAULT_OWNER'&&p.source_version_mismatch);
    const ready=Object.keys(row.mod_sortie_recipes??{}).length>0;
    return '모드 기체는 모더가 지정한 원본 파일럿으로 고정합니다. '+(mismatch?'현재 설치 자료를 대조했습니다. ':'')+(ready?'게임용 등록 구성 연결 · 실게임 확인 대기.':'이 조합의 게임용 등록 구성은 확인중입니다.');
  }
  return row?.pilot_ids?.length?'[원본]은 원래 탑승자입니다. 같은 참전작 안에서 파일럿을 선택할 수 있습니다.':'참전작이 확인된 파일럿만 선택할 수 있습니다. 기존 원본 편성은 보존합니다.';
}
