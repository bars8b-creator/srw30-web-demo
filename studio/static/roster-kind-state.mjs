// UI state only. Robot and pilot payload contracts remain with their services.
export function createRosterKindState(documentKey){
 if(typeof documentKey!=='string'||!documentKey)throw Error('편집 문서를 확인하세요.');
 let kind='robots',entries={robots:null,pilots:null};
 const check=value=>{if(value!=='robots'&&value!=='pilots')throw Error('명단 종류를 확인하세요.');return value;};
 return {
  get kind(){return kind},
  select(value){kind=check(value);return entries[kind]},
  current(){return entries[kind]},
  get(value){return entries[check(value)]},
  set(value,state){entries[check(value)]=state;return state},
  snapshot(){return structuredClone({documentKey,kind,entries})},
  restore(snapshot){
   if(snapshot?.documentKey!==documentKey)throw Error('다른 문서의 명단 이력을 복원할 수 없습니다.');
   check(snapshot.kind);
   if(!snapshot.entries||!Object.hasOwn(snapshot.entries,'robots')||!Object.hasOwn(snapshot.entries,'pilots'))throw Error('명단 상태를 확인하세요.');
   const copy=structuredClone(snapshot);kind=copy.kind;entries=copy.entries;
  }
 };
}
