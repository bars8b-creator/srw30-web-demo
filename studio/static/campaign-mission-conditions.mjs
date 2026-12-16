import {luaFlagChange,luaFlagRestore,validateLuaFlags,luaFlagsMarkup} from './campaign-lua-flags.mjs';
import {factorPriorityChange,validateFactorPriority,factorPriorityMarkup} from './campaign-factor-priority.mjs';
import {factorMode,factorConditionChange,factorToggle,factorTimer,factorClosure,luaToggle,validateFactorEvents,validateLuaEvents,factorEventsMarkup,luaEventsMarkup} from './campaign-progression-events.mjs';
import {emptyFlagEffects,flagEffectTarget,flagEffectAdd,flagEffectAddedChange,flagEffectRemoveAdded,validateFlagEffects,normalizeFlagEffects,flagEffectsMarkup,newProgressionEvent,progressionEventChange,progressionEventAddFlag,progressionEventFlagChange,progressionEventRemoveFlag,progressionEventRemove,validateProgressionEvents,normalizeProgressionEvents,progressionEventsMarkup} from './campaign-event-authoring.mjs';
import {criteriaOperation,criteriaMarkup,validateCriteria,filterTargets,targetOptions} from './campaign-criteria.mjs';
import {targetPickerSearch,targetPickerMore,attachTargetImageFallback} from './criteria-target-picker.mjs';
import {nativeOperandChange,validateNativeDrafts,nativeOperandMarkup} from './campaign-native-condition-edits.mjs';
import {nativeLogicChange,validateNativeLogic,nativeLogicMarkup} from './campaign-native-logic.mjs';
import {conditionSectionsMarkup,missionRuleRows,rulePhases,openingPathsMarkup} from './campaign-progression-contract.mjs';
import {emptyLifecycle,lifecycleConditionChange,lifecycleTimerChange,validateLifecycle,lifecycleConditionMarkup,lifecycleTimerMarkup} from './campaign-lifecycle-edits.mjs';

// The selected logical mission owns its own unsaved inputs. No game writes occur here.
export function mountMissionConditions({root,getState,loadCriteria,edit}){
  attachTargetImageFallback(root);
  let owner=null,token=null,catalog=null,serial=0,loading=false,working=false,extra=null,native=[],logic=[],baseExtra=null,baseNative=[],baseLogic=[],focused=[],life=emptyLifecycle(),baseLife=emptyLifecycle(),factors=[],luas=[],baseFactors=[],baseLuas=[],dismissEventError=false;const drafts=new Map(),expanded=new Map(),invalidOperands=new Set();
  let author={flags:emptyFlagEffects(),events:[],setters:[],priority:[]},baseAuthor={flags:emptyFlagEffects(),events:[],setters:[],priority:[]};
  const stateToken=s=>JSON.stringify([s.boot.project.project_id,s.boot.project.revision,
    s.criteriaGeneration??[s.boot.chart_draft?.id??null,s.boot.chart_draft?.revision??0]]);
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),clone=x=>structuredClone(x);
  const originalDirty=()=>!same(native,baseNative)||!same(logic,baseLogic);
  const originalSaveDisabled=()=>loading||working||!catalog||invalidOperands.size>0||!originalDirty();
  const lifeInputs=value=>({omit_conditions:value.omit_conditions,timer:value.timer});
  const withLifePolicy=(draft,incoming)=>{const result=clone(draft);if(incoming.preserve_conditions===true)result.preserve_conditions=true;else delete result.preserve_conditions;return result};
  const find=id=>root.querySelector('#'+id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const canDisconnect=(source,target)=>{const cap=catalog?.original_connections?.[owner];return target===owner&&!catalog?.progression_contract?.missions?.[owner]?.requests?.length&&(cap?.disconnectable_ids??cap?.mission_ids)?.includes(source)&&(catalog?.native?.rows??[]).some(r=>r.record_id===owner&&r.array_index===0&&r.opcode===2&&r.target_fields?.[0]===source)};
  const openingPresentation=()=>{const replaced=Boolean(catalog?.progression_contract?.missions?.[owner]?.requests?.length);
    const rows=(catalog?.native?.rows??[]).filter(r=>r.record_id===owner&&!(replaced&&r.array_index===0&&r.opcode===2)&&!life.omit_conditions.some(p=>p.id===r.id&&p.raw_sha256===r.raw_sha256));
    const protectedMission=Object.values(catalog?.original_logic??{}).some(cap=>cap.record_id===owner&&cap.protected_mission===true);
    return openingPathsMarkup(rows,{native,logic,targets:catalog?.original_target_labels,capabilities:catalog?.original_edits,invalid:invalidOperands,protectedMission,additional:Boolean(extra),replaced});
  };
  function render(){
    if(!owner){root.hidden=true;root.innerHTML='';return}
    root.hidden=false;
    for(const e of root.querySelectorAll?.('[data-rule-collapse]')??[])if(e.dataset.ruleCollapse)expanded.set(e.dataset.ruleCollapse,e.open);
    const openGroups=new Set([...(root.querySelectorAll?.('[data-event-group]')??[])].filter(e=>e.open).map(e=>e.dataset.eventGroup));
    const sourceRows=(catalog?.native?.rows??[]).filter(r=>r.record_id===owner);
    const replaced=Boolean(catalog?.progression_contract?.missions?.[owner]?.requests?.length);
    const superseded=sourceRows.filter(r=>replaced&&r.array_index===0&&r.opcode===2);
    const rows=sourceRows.filter(r=>!superseded.includes(r));
    const protectedMission=Object.values(catalog?.original_logic??{}).some(cap=>cap.record_id===owner&&cap.protected_mission===true);
    const missionIds=(catalog?.targets?.missions??[]).filter(r=>r.id!==owner).map(r=>r.id);
    const markup=criteriaMarkup(extra,catalog??{types:[],targets:{}},{missionIds,collapsible:true,expanded}).replace('추가 분기 조건 · 게임 반영 지원은 적용 전에 검사합니다.','추가 미션 조건');
    const renderNative=r=>{const omitted=life.omit_conditions.some(p=>p.id===r.id&&p.raw_sha256===r.raw_sha256),group=omitted?'':nativeLogicMarkup(r,catalog?.original_logic?.[r.id],logic);let operand=nativeOperandMarkup(r,catalog?.original_edits?.[r.id],native,catalog?.original_target_labels?.[r.id]);if(!catalog?.original_edits?.[r.id]){if(group)operand=operand.replace(/ · 읽기 전용(?=<\/p>$)/,' · 기준값 유지');else if(protectedMission)operand=operand.replace(/ · 읽기 전용(?=<\/p>$)/,' · 보호 조건 유지')}const source=r.target_fields?.[0];const disconnect=r.array_index===0&&r.opcode===2&&canDisconnect(source,owner)?`<button type="button" data-native-disconnect-source="${esc(source)}" data-native-disconnect-target="${esc(owner)}" ${loading||working?'disabled':''}>선행 연결 해제</button>`:'';if(omitted)operand=operand.replace(' · 읽기 전용',' · 조건 해제');return operand+group+disconnect+lifecycleConditionMarkup(r,catalog?.original_lifecycle?.conditions?.[r.id],life)};
    const nativeFor=phase=>missionRuleRows(rows,renderNative,{native,logic,focused,expanded,phase});
    const supersededMarkup=(superseded.length?`<details class="superseded-conditions"><summary>대체된 원본 선행 · ${superseded.length}개</summary>${conditionSectionsMarkup(superseded,r=>nativeOperandMarkup(r,null,[],catalog?.original_target_labels?.[r.id]).replace(' · 읽기 전용',' · 대체됨'))}</details>`:'');
    const groupNote=protectedMission?'보호 조건을 유지하며 공개 조건을 편집합니다.':'단독 허용 중 하나 또는 (필수 모두 AND 선택 중 하나); 선택 조건이 없으면 필수 조건만';
    const phaseBox=(key,title,content)=>'<details class="mission-rule-phase" data-rule-collapse="'+key+'"'+(expanded.get(key)===false?'':' open')+'><summary>'+title+'</summary>'+content+'</details>';
    const empty='<p>표시할 원본 조건이 없습니다.</p>';
    const opening=(loading?'<p>조건 목록을 불러오는 중…</p>':(nativeFor(0)||empty))+supersededMarkup+`${rows.some(r=>catalog?.original_logic?.[r.id]?.record_id===owner)?`<details class="editor-prose-help" data-rule-collapse="rule-help"${expanded.get('rule-help')?' open':''}><summary>AND/OR 안내 보기</summary><p id="mission-condition-group-note">${groupNote}</p></details>`:''}<div class="mission-condition-actions"><button type="button" id="mission-original-save" ${originalSaveDisabled()?'disabled':''}>변경 사항 저장</button></div><details class="mission-rule-extra" data-rule-collapse="additional"${expanded.get('additional')?' open':''}><summary>추가 조건</summary>${markup}<button id="mission-extra-save" ${loading||working||!catalog?'disabled':''}>추가 조건 반영</button></details>`;
    const closing=(nativeFor(1)||empty)+`${lifecycleTimerMarkup(catalog?.original_lifecycle?.timers?.[owner],life)}<button id="mission-lifecycle-save" ${loading||working||!catalog||!sourceRows.some(r=>catalog.original_lifecycle?.conditions?.[r.id])&&!catalog.original_lifecycle?.timers?.[owner]?'disabled':''}>진행 설정 반영</button>`;
    const effects=`${factorEventsMarkup(catalog?.factor_events??[],factors,loading||working,catalog?.targets?.missions??[])}${luaEventsMarkup(catalog?.lua_events??[],luas,loading||working,catalog?.lua_event_flag_labels??{})}<!--mission-effect-authoring-->`;
    root.innerHTML=(loading||!catalog?'':'<section id="mission-opening-summary" aria-label="해금 경로 요약">'+openingPresentation()+'</section>')+phaseBox('opening',rulePhases[0],opening)+phaseBox('closing',rulePhases[1],closing)+phaseBox('effects',rulePhases[2],effects)+`${catalog?.event_error&&!dismissEventError?`<p role="alert">${esc(catalog.event_error)} <button type="button" id="mission-event-error-dismiss" aria-label="안내 닫기">×</button></p>`:''}<p id="mission-condition-error" role="status"></p>`;
    const authoredMarkup=factorPriorityMarkup(catalog?.factor_priority??[],author.priority,loading||working||!catalog)+luaFlagsMarkup(catalog?.lua_flag_commands??[],author.setters,loading||working||!catalog,catalog?.lua_flag_targets??[])+(catalog?.effect_authoring_available===true||author.flags.changes.length||author.flags.added.length?flagEffectsMarkup(catalog?.flag_effects??[],author.flags,loading||working||catalog?.effect_authoring_available!==true,catalog?.flag_targets??[]):'')+(catalog?.event_authoring_available===true||author.events.length?progressionEventsMarkup(author.events,loading||working||catalog?.event_authoring_available!==true,catalog?.flag_targets??[],catalog):'');
    root.innerHTML=root.innerHTML.replace('<!--mission-effect-authoring-->',authoredMarkup||(!effects.replace('<!--mission-effect-authoring-->','')?'<p>표시할 결과나 이벤트가 없습니다.</p>':''));
    for(const e of root.querySelectorAll?.('[data-event-group]')??[])if(openGroups.has(e.dataset.eventGroup))e.open=true;
  }
  function sync(){
    const s=getState(),id=s.selected,nextToken=stateToken(s);
    if(owner&&owner!==id)drafts.set(owner,{extra:clone(extra),native:clone(native),logic:clone(logic),baseExtra:clone(baseExtra),baseNative:clone(baseNative),baseLogic:clone(baseLogic),life:clone(life),baseLife:clone(baseLife),factors:clone(factors),luas:clone(luas),baseFactors:clone(baseFactors),baseLuas:clone(baseLuas),author:clone(author),baseAuthor:clone(baseAuthor)});
    if(!id){owner=null;token=null;catalog=null;serial++;render();return}
    if(owner===id&&token===nextToken)return;
    const changedOwner=owner!==id,row=s.boot.project.state.missions?.[id]??{};
    if(changedOwner){focused=[];dismissEventError=false;expanded.clear();invalidOperands.clear();root.innerHTML='';}
    if(changedOwner){baseExtra=clone(row.additional_conditions??null);baseNative=clone(row.native_conditions??[]);baseLogic=clone(row.native_logic??[]);baseLife=clone(row.native_lifecycle??emptyLifecycle());baseFactors=clone(row.factor_events??[]);baseLuas=clone(row.lua_events??[]);const draft=drafts.get(id);
      extra=clone(draft&&same(draft.baseExtra,baseExtra)?draft.extra:baseExtra);native=clone(draft&&same(draft.baseNative,baseNative)?draft.native:baseNative);logic=clone(draft&&same(draft.baseLogic,baseLogic)?draft.logic:baseLogic);life=draft&&same(lifeInputs(draft.baseLife),lifeInputs(baseLife))?withLifePolicy(draft.life,baseLife):clone(baseLife);factors=clone(draft&&same(draft.baseFactors,baseFactors)?draft.factors:baseFactors);luas=clone(draft&&same(draft.baseLuas,baseLuas)?draft.luas:baseLuas)}
    else if(!working){if(same(factors,baseFactors))factors=clone(row.factor_events??[]);if(same(luas,baseLuas))luas=clone(row.lua_events??[]);baseFactors=clone(row.factor_events??[]);baseLuas=clone(row.lua_events??[]);const incomingLife=clone(row.native_lifecycle??emptyLifecycle());if(same(life,baseLife))life=clone(incomingLife);else life=withLifePolicy(life,incomingLife);baseLife=incomingLife;if(same(extra,baseExtra))extra=clone(row.additional_conditions??null);if(same(native,baseNative))native=clone(row.native_conditions??[]);if(same(logic,baseLogic))logic=clone(row.native_logic??[]);baseExtra=clone(row.additional_conditions??null);baseNative=clone(row.native_conditions??[]);baseLogic=clone(row.native_logic??[])}
    const incomingAuthor={flags:clone(row.flag_effects??emptyFlagEffects()),events:clone(row.progression_events??[]),setters:clone(row.lua_flag_edits??[]),priority:clone(row.factor_priority??[])};
    if(changedOwner){const d=drafts.get(id);author={flags:clone(d?.author&&same(d.baseAuthor.flags,incomingAuthor.flags)?d.author.flags:incomingAuthor.flags),events:clone(d?.author&&same(d.baseAuthor.events,incomingAuthor.events)?d.author.events:incomingAuthor.events),setters:clone(d?.author&&same(d.baseAuthor.setters??[],incomingAuthor.setters)?d.author.setters??[]:incomingAuthor.setters),priority:clone(d?.author&&same(d.baseAuthor.priority??[],incomingAuthor.priority)?d.author.priority??[]:incomingAuthor.priority)};baseAuthor=incomingAuthor}
    else if(!working){if(same(author.flags,baseAuthor.flags))author.flags=clone(incomingAuthor.flags);if(same(author.events,baseAuthor.events))author.events=clone(incomingAuthor.events);if(same(author.setters,baseAuthor.setters))author.setters=clone(incomingAuthor.setters);if(same(author.priority,baseAuthor.priority))author.priority=clone(incomingAuthor.priority);baseAuthor=incomingAuthor}
    owner=id;token=nextToken;catalog=null;loading=true;const request=++serial;render();
    Promise.resolve().then(()=>loadCriteria(id)).then(data=>{
      const now=getState();if(request!==serial||now.selected!==id||stateToken(now)!==nextToken)return;
      catalog=data;logic=logic.filter(p=>!replacedClear(p.id));loading=false;render();revealFocused();
    }).catch(error=>{const now=getState();if(request!==serial||now.selected!==id||stateToken(now)!==nextToken)return;loading=false;render();find('mission-condition-error').textContent=error.message});
  }
  function changeCriterion(e,redraw){
    if(working||loading||!catalog?.types?.length)return;
    const path=e.dataset.criteriaNode?e.dataset.criteriaNode.split('.').map(Number):[];
    let value=e.dataset.criteriaValue??e.value;
    if(e.dataset.criteriaBoolean)value=value==='true';
    else if(['set_value','set_range','set_flag'].includes(e.dataset.criteriaAction))value=String(value).trim()===''?'':Number(value);
    const eventId=e.closest?.('[data-auto-event]')?.dataset.autoEvent,event=author.events.find(v=>v.id===eventId);
    try{const changed=criteriaOperation(event?event.condition:extra,{kind:e.dataset.criteriaAction,path,value,type:'pilot_kills',mode:'all',index:e.dataset.criteriaIndex===undefined?undefined:Number(e.dataset.criteriaIndex)},catalog);if(event)author.events=progressionEventChange(author.events,eventId,'condition',changed);else extra=changed;find('mission-condition-error').textContent='';if(redraw)render()}
    catch(error){find('mission-condition-error').textContent=error.message}
  }
  root.addEventListener('input',event=>{
    const e=event.target;if(!catalog||loading||working)return;
    if(authorInput(e))return;
    if(e.dataset.factorCondition!==undefined&&e.dataset.factorField==='operand'){changeFactorCondition(e,false);return}
    if(e.dataset.factorTimer!==undefined){const cap=(catalog.factor_events??[]).find(x=>x.record_id===e.dataset.factorTimer);if(cap&&cap.timer_editable!==false)factors=factorTimer(factors,cap,String(e.value).trim()===''?'':Number(e.value));return}
    if(e.dataset.lifecycleTimer===owner){const cap=catalog.original_lifecycle?.timers?.[owner];if(cap)life=lifecycleTimerChange(life,cap,String(e.value).trim()===''?'':Number(e.value));return}
    if(e.dataset.nativeCondition!==undefined){const cap=catalog.original_edits?.[e.dataset.nativeCondition];if(cap?.record_id===owner){
      try{const value=String(e.value).trim()===''?NaN:Number(e.value);if(!Number.isInteger(value)||value<cap.minimum||value>cap.maximum)throw Error('격추 조건의 기준값을 허용 범위 안의 정수로 입력하세요.');native=nativeOperandChange(native,cap,value);invalidOperands.delete(cap.id);find('mission-condition-error').textContent='';const badge=e.closest?.('.native-edit-pair')?.querySelector('[data-native-change-badge]');if(badge)badge.hidden=!native.some(row=>row.id===cap.id);}
      catch(error){invalidOperands.add(cap.id);find('mission-condition-error').textContent=error.message;}
      const button=find('mission-original-save');if(button)button.disabled=originalSaveDisabled();
      const brief=find('mission-opening-summary');if(brief)brief.innerHTML=openingPresentation();
    }}
    if(e.dataset.criteriaSearch!==undefined){if(targetPickerSearch(e,catalog.targets??{}))return;const host=e.closest('[data-criteria-path]'),select=host?.querySelector(`[data-criteria-target="${e.dataset.criteriaSearch}"]`);if(select){let rows=catalog.targets?.[select.dataset.criteriaPool]??[];if(select.dataset.criteriaPool==='missions'&&!e.closest?.('[data-auto-event]'))rows=rows.filter(r=>r.id!==owner);select.innerHTML=targetOptions(filterTargets(rows,e.value),select.value)}}
    else if(['set_value','set_range','set_flag'].includes(e.dataset.criteriaAction)&&!e.dataset.criteriaBoolean)changeCriterion(e,false);
  });
  function changeFactorCondition(e,redraw){
    const cap=(catalog?.factor_events??[]).find(c=>c.editable_conditions?.some(r=>r.id===e.dataset.factorCondition));
    if(!cap)return;
    try{factors=factorConditionChange(factors,cap,e.dataset.factorCondition,e.dataset.factorField,String(e.value).trim()===''?'':Number(e.value));find('mission-condition-error').textContent='';if(redraw)render()}
    catch(error){find('mission-condition-error').textContent=error.message}
  }
  const replacedClear=id=>life.omit_conditions.some(p=>p.id===id)||Boolean(catalog?.progression_contract?.missions?.[owner]?.requests?.length)&&(catalog?.native?.rows??[]).some(r=>r.id===id&&r.record_id===owner&&r.array_index===0&&r.opcode===2);
  root.addEventListener('change',event=>{const e=event.target;if(authorChange(e))return;if(!working&&!loading&&e.dataset.factorMode!==undefined){const cap=(catalog?.factor_events??[]).find(c=>c.record_id===e.dataset.factorMode);if(cap){try{factors=factorMode(factors,cap,e.value);render()}catch(error){find('mission-condition-error').textContent=error.message}}return}if(!working&&!loading&&e.dataset.factorCondition!==undefined){changeFactorCondition(e,true);return}if(!working&&!loading&&e.dataset.factorClosure!==undefined){const cap=(catalog?.factor_events??[]).find(x=>x.record_id===e.dataset.factorClosure);if(cap?.requires_explicit_replacement){factors=factorClosure(factors,cap,Boolean(e.checked));render()}return}if(!working&&!loading&&e.dataset.factorEvent!==undefined){const cap=(catalog?.factor_events??[]).find(x=>x.record_id===e.dataset.factorEvent);if(cap){factors=factorToggle(factors,cap,Boolean(e.checked));render()}return}if(!working&&!loading&&e.dataset.luaEvent!==undefined){const cap=(catalog?.lua_events??[]).find(x=>x.id===e.dataset.luaEvent);if(cap){luas=luaToggle(luas,cap,Boolean(e.checked));render()}return}if(e.dataset.lifecycleCondition!==undefined&&!working&&!loading){const cap=catalog?.original_lifecycle?.conditions?.[e.dataset.lifecycleCondition];if(cap?.record_id===owner&&e.dataset.lifecycleTarget===owner){life=lifecycleConditionChange(life,cap,Boolean(e.checked));if(!e.checked)logic=logic.filter(p=>p.id!==cap.id);render()}return}if(e.dataset.nativeLogic!==undefined&&!working&&!loading){const cap=catalog?.original_logic?.[e.dataset.nativeLogic];if(cap?.record_id===owner&&cap.record_id===e.dataset.nativeTarget&&!replacedClear(cap.id)){try{logic=nativeLogicChange(logic,cap,Number(e.value));render()}catch(error){find('mission-condition-error').textContent=error.message}}}else if(e.dataset.criteriaAction)changeCriterion(e,true)});
  root.addEventListener('click',event=>{
    const button=event.target.closest?.('button[data-criteria-action]');const e=button?.dataset?.criteriaAction?button:event.target;if(working||loading)return;
    if(targetPickerMore(event,catalog.targets??{}))return;
    if(authorClick(e))return;
    if(e.id==='mission-event-error-dismiss'){dismissEventError=true;render();return}
    if(e.id==='mission-lua-clear'){luas=[];submit('lua');return}
    if(e.dataset.lifecycleTimerReset===owner){const cap=catalog?.original_lifecycle?.timers?.[owner];if(cap){life=lifecycleTimerChange(life,cap,cap.value);render()}return}
    if(e.dataset.nativeDisconnectSource!==undefined){disconnect(e.dataset.nativeDisconnectSource,e.dataset.nativeDisconnectTarget);return}
    if(e.dataset.nativeReset!==undefined){const cap=catalog?.original_edits?.[e.dataset.nativeReset];if(cap?.record_id===owner){native=nativeOperandChange(native,cap,cap.operand);invalidOperands.delete(cap.id);render()}return}
    if(e.dataset.nativeLogicReset!==undefined){const cap=catalog?.original_logic?.[e.dataset.nativeLogicReset];if(cap?.record_id===owner&&cap.record_id===e.dataset.nativeTarget&&!replacedClear(cap.id)){logic=nativeLogicChange(logic,cap,cap.selector);render()}return}
    if(['add','add_group','remove','remove_target','set_target'].includes(e.dataset.criteriaAction)){changeCriterion(e,true);return}
    if(e.id==='mission-original-save')void submitOriginal();else if(e.id==='mission-factor-save')submit('factor');else if(e.id==='mission-lua-save')submit('lua');else if(e.id==='mission-lifecycle-save')submit('lifecycle');else if(e.id==='mission-native-save')submit('native');else if(e.id==='mission-logic-save')submit('logic');else if(e.id==='mission-extra-save')submit('extra');
  });
  const numberValue=e=>String(e.value).trim()===''?null:Number(e.value);
  function authorInput(e){
    if((e.dataset.autoTimer!==undefined||e.dataset.autoPriority!==undefined)&&catalog.event_authoring_available){author.events=progressionEventChange(author.events,e.dataset.autoTimer??e.dataset.autoPriority,e.dataset.autoTimer!==undefined?'timer':'priority',numberValue(e));return true}
    if(e.dataset.factorPriority!==undefined){const cap=(catalog.factor_priority??[]).find(c=>c.record_id===e.dataset.factorPriority);if(cap)author.priority=factorPriorityChange(author.priority,cap,String(e.value).trim()===''?'':Number(e.value));return true}
    if(e.dataset.flagEffect!==undefined&&catalog.effect_authoring_available){const cap=(catalog.flag_effects??[]).find(c=>c.id===e.dataset.flagEffect);if(cap)author.flags=flagEffectTarget(author.flags,cap,numberValue(e));return true}
    if(e.dataset.addedFlagEffect!==undefined&&catalog.effect_authoring_available){author.flags=flagEffectAddedChange(author.flags,e.dataset.addedFlagEffect,'flag_id',numberValue(e));return true}
    if(e.dataset.eventTitle!==undefined&&catalog.event_authoring_available){author.events=progressionEventChange(author.events,e.dataset.eventTitle,'title',e.value);return true}
    if(e.dataset.eventFlag!==undefined&&catalog.event_authoring_available){author.events=progressionEventFlagChange(author.events,e.dataset.eventFlag,Number(e.dataset.flagIndex),numberValue(e));return true}
    return false;
  }
  function authorChange(e){
    if(working||loading||!catalog)return false;
    if(e.dataset.luaFlagTarget!==undefined||e.dataset.luaFlagValue!==undefined||e.dataset.luaFlagEnabled!==undefined){const cap=(catalog.lua_flag_commands??[]).find(c=>c.id===(e.dataset.luaFlagTarget??e.dataset.luaFlagValue??e.dataset.luaFlagEnabled));if(cap){const field=e.dataset.luaFlagTarget!==undefined?'target':e.dataset.luaFlagValue!==undefined?'value':'enabled';author.setters=luaFlagChange(author.setters,cap,field,field==='target'?e.value:field==='value'?e.value==='true':e.checked);render()}return true}
    if(e.dataset.addedFlagPhase!==undefined&&catalog.effect_authoring_available){author.flags=flagEffectAddedChange(author.flags,e.dataset.addedFlagPhase,'phase',e.value);render();return true}
    if(e.dataset.eventTrigger!==undefined&&catalog.event_authoring_available){author.events=progressionEventChange(author.events,e.dataset.eventTrigger,'trigger',e.value);render();return true}
    if(e.dataset.eventEnable!==undefined&&catalog.event_authoring_available){author.events=progressionEventChange(author.events,e.dataset.eventEnable,'enabled',Boolean(e.checked));render();return true}
    if(e.dataset.flagEffect!==undefined||e.dataset.addedFlagEffect!==undefined||e.dataset.eventFlag!==undefined){if(authorInput(e)){render();return true}}
    return false;
  }
  function authorClick(e){
    if(!catalog)return false;
    if(e.id==='mission-factor-priority-save'){submit('priority');return true}
    if(e.id==='mission-factor-priority-clear'){author.priority=[];submit('priority');return true}
    if(e.dataset.factorPriorityReset!==undefined){const cap=(catalog.factor_priority??[]).find(c=>c.record_id===e.dataset.factorPriorityReset);if(cap){author.priority=factorPriorityChange(author.priority,cap,cap.priority);render()}return true}
    if(e.id==='mission-lua-flags-save'){submit('setters');return true}
    if(e.id==='mission-lua-flags-clear'){author.setters=[];submit('setters');return true}
    if(e.dataset.luaFlagRestore!==undefined){author.setters=luaFlagRestore(author.setters,e.dataset.luaFlagRestore);render();return true}
    if(catalog.effect_authoring_available){
      if(e.id==='mission-flags-save'){submit('flags');return true}
      if(e.id==='mission-flag-add'){author.flags=flagEffectAdd(author.flags);render();return true}
      const id=e.dataset.flagEffectRemove??e.dataset.flagEffectRestore;
      if(id!==undefined){const cap=(catalog.flag_effects??[]).find(c=>c.id===id);if(cap){author.flags=flagEffectTarget(author.flags,cap,e.dataset.flagEffectRemove!==undefined?null:cap.flag_id);render()}return true}
      if(e.dataset.addedFlagRemove!==undefined){author.flags=flagEffectRemoveAdded(author.flags,e.dataset.addedFlagRemove);render();return true}
    }
    if(catalog.event_authoring_available){
      if(e.id==='mission-events-save'){submit('events');return true}
      if(e.id==='mission-event-create'){if(author.events.length<32)author.events=newProgressionEvent(author.events);render();return true}
      if(e.dataset.eventFlagAdd!==undefined){if((author.events.find(x=>x.id===e.dataset.eventFlagAdd)?.flag_ids.length??32)<32)author.events=progressionEventAddFlag(author.events,e.dataset.eventFlagAdd);render();return true}
      if(e.dataset.eventFlagRemove!==undefined){author.events=progressionEventRemoveFlag(author.events,e.dataset.eventFlagRemove,Number(e.dataset.flagIndex));render();return true}
      if(e.dataset.eventRemove!==undefined){author.events=progressionEventRemove(author.events,e.dataset.eventRemove);render();return true}
    }
    return false;
  }
  async function disconnect(source,target){
    if(working||loading||!catalog||!owner||!canDisconnect(source,target))return;
    const s=getState(),id=owner,expected=token;if(s.selected!==id||stateToken(s)!==expected){sync();return}
    working=true;render();
    try{const result=await edit({kind:'disconnect_original',source,target:id});if(!result.ok)throw Error(result.error??'선행 연결을 해제하지 못했습니다.')}
    catch(error){if(owner===id&&find('mission-condition-error'))find('mission-condition-error').textContent=error.message}
    finally{working=false;if(owner){const message=owner===id?find('mission-condition-error')?.textContent:'';render();if(message)find('mission-condition-error').textContent=message}}
  }

  async function submitOriginal(){
    if(!owner||originalSaveDisabled())return;
    const s=getState(),id=owner,expected=token;
    if(s.selected!==id||stateToken(s)!==expected){sync();return}
    const edits=[];
    if(!same(native,baseNative))edits.push(['기준값','set_native_conditions',clone(native),validateNativeDrafts({[id]:native},catalog.original_edits)]);
    if(!same(logic,baseLogic))edits.push(['조건 묶음','set_native_logic',clone(logic),validateNativeLogic(logic,catalog.original_logic,id)]);
    const errors=edits.flatMap(row=>row[3]);if(errors.length){find('mission-condition-error').textContent=errors.join(' ');return}
    let message='',done=[];working=true;render();
    try{
      for(const [label,kind,values] of edits){
        if(owner!==id||getState().selected!==id){if(!done.length)return;throw Error('미션이 바뀌어 남은 변경 사항 저장을 멈췄습니다.');}
        const reply=await edit({kind,mission_id:id,values});
        if(!reply.ok)throw Error(reply.error??(label+'을 저장하지 못했습니다.'));
        if(owner===id){if(kind==='set_native_conditions')baseNative=clone(values);else baseLogic=clone(values);}
        done.push(label);
      }
      message='변경 사항을 편집본에 저장했습니다.';
    }catch(error){message=(done.length?done.join('·')+' 저장 완료. 남은 변경 사항은 저장되지 않았습니다. ':'')+error.message;}
    finally{working=false;if(owner){render();if(owner===id&&message)find('mission-condition-error').textContent=message;}}
  }
  async function submit(which){
    if(working||loading||!catalog||!owner)return;
    const s=getState(),id=owner,expected=token;if(s.selected!==id||stateToken(s)!==expected){sync();return}
    const errors=which==='priority'?validateFactorPriority(author.priority,catalog.factor_priority??[]):which==='setters'?validateLuaFlags(author.setters,catalog.lua_flag_commands??[],catalog.lua_flag_targets??[]):which==='flags'?validateFlagEffects(author.flags,catalog.flag_effects??[]):which==='events'?validateProgressionEvents(author.events,catalog):which==='factor'?validateFactorEvents(factors,catalog.factor_events??[]):which==='lua'?validateLuaEvents(luas,catalog.lua_events??[]):which==='lifecycle'?validateLifecycle(life,catalog.original_lifecycle,id):which==='native'?validateNativeDrafts({[id]:native},catalog.original_edits):which==='logic'?validateNativeLogic(logic,catalog.original_logic,id):validateCriteria(extra,catalog);
    if(errors.length){find('mission-condition-error').textContent=errors.join(' ');return}
    const values=clone(which==='priority'?author.priority:which==='setters'?author.setters:which==='flags'?normalizeFlagEffects(author.flags,catalog.flag_effects??[]):which==='events'?normalizeProgressionEvents(author.events):which==='factor'?factors:which==='lua'?luas:which==='lifecycle'?life:which==='native'?native:which==='logic'?logic:extra);working=true;render();
    try{const result=await edit({kind:which==='priority'?'set_factor_priority':which==='setters'?'set_lua_flag_edits':which==='flags'?'set_flag_effects':which==='events'?'set_progression_events':which==='factor'?'set_factor_events':which==='lua'?'set_lua_events':which==='lifecycle'?'set_native_lifecycle':which==='native'?'set_native_conditions':which==='logic'?'set_native_logic':'set_additional_conditions',mission_id:id,values});
      if(!result.ok)throw Error(result.error??'조건을 반영하지 못했습니다.');
      if(owner===id){if(which==='priority'){author.priority=clone(values);baseAuthor.priority=clone(values)}else if(which==='setters'){author.setters=clone(values);baseAuthor.setters=clone(values)}else if(which==='flags'){author.flags=clone(values);baseAuthor.flags=clone(values)}else if(which==='events'){author.events=clone(values);baseAuthor.events=clone(values)}else if(which==='factor')baseFactors=values;else if(which==='lua')baseLuas=values;else if(which==='lifecycle')baseLife=values;else if(which==='native')baseNative=values;else if(which==='logic')baseLogic=values;else baseExtra=values}
    }catch(error){if(owner===id&&find('mission-condition-error'))find('mission-condition-error').textContent=error.message}
    finally{working=false;if(owner){const message=owner===id?find('mission-condition-error')?.textContent:'';render();if(message)find('mission-condition-error').textContent=message}}
  }
  function revealFocused(){const row=[...(root.querySelectorAll?.('[data-condition-row]')??[])].find(e=>focused.includes(e.dataset.conditionRow));if(row){const phase=row.closest?.('.mission-rule-phase');if(phase)phase.open=true;row.scrollIntoView({block:'nearest'});row.focus({preventScroll:true})}}
  return {sync,focusConditions(ids){focused=[...ids];render();revealFocused()},clear(){drafts.clear();focused=[];owner=null;token=null;catalog=null;serial++;render()},forget(id){drafts.delete(id);if(owner===id){focused=[];owner=null;token=null;catalog=null;serial++;render()}}};
}

