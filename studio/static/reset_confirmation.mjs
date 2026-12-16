// The confirmation gate owns no reset logic; the existing recovery request does.
export function createResetConfirmation({dialog,cancel,confirm,request,fallbackFocus}){
  let pending=null;
  return function confirmReset(){
    if(pending)return pending;
    const previous=dialog.ownerDocument.activeElement;
    pending=(async()=>{
      const accepted=await new Promise((resolve,reject)=>{
        let explicit=false;
        const cleanup=()=>{
          confirm.removeEventListener('click',accept);
          cancel.removeEventListener('click',dismiss);
          dialog.removeEventListener('close',finish);
        };
        const finish=()=>{cleanup();resolve(explicit);};
        const accept=()=>{if(!dialog.open||explicit)return;explicit=true;confirm.disabled=true;dialog.close();};
        const dismiss=()=>dialog.close();
        confirm.addEventListener('click',accept);
        cancel.addEventListener('click',dismiss);
        dialog.addEventListener('close',finish,{once:true});
        dialog.returnValue='';confirm.disabled=false;
        try{dialog.showModal();cancel.focus();}
        catch(error){cleanup();reject(error);}
      });
      if(accepted)await request();
    })().finally(()=>{
      pending=null;
      const target=previous?.isConnected&&!previous.disabled?previous:fallbackFocus;
      target?.focus();
    });
    return pending;
  };
}
