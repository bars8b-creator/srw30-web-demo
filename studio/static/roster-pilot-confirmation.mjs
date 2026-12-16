import {mountDialogWindows} from './dialog-windows.mjs';
export function openPilotExclusionConfirmation({document:doc,names,isCurrent,onConfirm,onCancel}){
 const dialog=doc.createElement('dialog');dialog.className='roster-exclusion-confirmation';dialog.setAttribute('aria-label','전용 주 파일럿 제외 효력 확인');dialog.dataset.windowMinWidth='340';dialog.dataset.windowMinHeight='260';
 dialog.innerHTML='<h2>전용 주 파일럿 제외 효력 확인</h2><div class="roster-exclusion-content"><p data-confirm-names></p><p>기존 수동 제외 기록은 보존합니다. 이번에 추가하는 전용기가 남아 있는 동안만 해당 파일럿의 제외 효력을 풀까요?</p><p data-confirm-error role="alert"></p></div><footer><button type="button" data-exclusion-cancel autofocus>취소</button><button type="button" data-exclusion-accept>확인 후 기체 추가</button></footer>';
 dialog.querySelector('[data-confirm-names]').textContent=names.join(', ');doc.body.append(dialog);mountDialogWindows(doc);let alive=true;
 function finish(accept){if(!alive)return;alive=false;dialog.close();dialog.remove();(accept?onConfirm:onCancel)();}
 dialog.querySelector('[data-exclusion-cancel]').onclick=()=>finish(false);
 dialog.querySelector('[data-exclusion-accept]').onclick=()=>{if(!isCurrent()){dialog.querySelector('[data-confirm-error]').textContent='편집 문서나 선택 내용이 바뀌었습니다. 취소한 뒤 다시 추가하세요.';return;}finish(true);};
 dialog.addEventListener('cancel',event=>{event.preventDefault();finish(false)});dialog.addEventListener('close',()=>finish(false));dialog.showModal();
 return {dispose(){finish(false)}};
}
