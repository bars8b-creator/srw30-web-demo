// Display names for existing mission codes. No game enum is inferred from a title.
const labels=Object.freeze({
 key:'KEY 시나리오',side:'SIDE 시나리오',ship:'함내 미션',frontline:'전선 미션',
 relic:'유산 미션',dlc:'DLC',combat:'일회성 전투',unknown:'유형 확인 필요'
});
const aliases=Object.freeze({
 'KEY':'key','KEY 시나리오':'key','SIDE':'side','SIDE 시나리오':'side',
 '함내':'ship','함내 (전투)':'ship','함내 미션':'ship','전선':'frontline','전선 미션':'frontline',
 '유산':'relic','유산 미션':'relic','DLC':'dlc','일회성 전투':'combat'
});
const legacy=Object.freeze({ship:'함내 전투 함내 대화',frontline:'전선',relic:'유산',combat:'신규 전투'});
export const missionTypeCode=value=>Object.hasOwn(labels,value??'')?value:Object.hasOwn(aliases,value??'')?aliases[value]:'unknown';
export const missionTypeLabel=value=>labels[missionTypeCode(value)];
export function missionTypeSearch(value){
 const code=missionTypeCode(value);
 return [value,code,labels[code],legacy[code]??''].filter(Boolean).join(' ');
}
export function showMissionOptionLabels(select){
 for(const option of select?.options??[]){
  const code=missionTypeCode(option.value);
  if(code!=='unknown')option.textContent=labels[code];
 }
}
