import {applyUnitDetails} from './unit_details.mjs';
import {withGroupCondition} from './group_conditions.mjs';

export const stageUnitDetails=applyUnitDetails;
export function stageNativeRule(document,slot,setting,siblings=[]){
  const next=structuredClone(document);
  next.battle_workspace.battle.native_rules??={};
  for(const id of siblings)if(id!==slot&&next.battle_workspace.battle.native_rules[id])next.battle_workspace.battle.native_rules[id]={type:'source'};
  next.battle_workspace.battle.native_rules[slot]=structuredClone(setting);
  return next;
}
export function stageGroupCondition(document,id,settings){
  const next=structuredClone(document);
  next.battle_workspace=withGroupCondition(document.battle_workspace,id,settings);
  return next;
}
export function createSettingsSession({getDocument}){
  let applied=null,applying=false;
  return {
    get pending(){return JSON.stringify(getDocument())!==applied;},
    get applying(){return applying;},
    accept(document){applied=JSON.stringify(document);},
    async apply(save){
      if(applying)throw new Error('설정 적용 중입니다. 잠시 기다려주세요.');
      if(!getDocument())throw new Error('전투 작업본을 먼저 연결하세요.');
      const document=structuredClone(getDocument()),snapshot=JSON.stringify(document);
      applying=true;
      try{const result=await save(document);applied=snapshot;return result;}
      finally{applying=false;}
    }
  };
}
