export async function storyFilePayload(file) {
  if(!/\.srw30story$/i.test(file?.name??''))throw new Error('.srw30story 편집 파일을 선택하세요.');
  if(!file.size)throw new Error('빈 편집 파일은 불러올 수 없습니다.');
  if(file.size>96*1024*1024)throw new Error('편집 파일은 최대 96 MB까지 불러올 수 있습니다.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  let binary='';
  for(let offset=0;offset<bytes.length;offset+=8192)binary+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
  return {filename:file.name,data:btoa(binary)};
}

export function createWriteGate(onBusy=()=>{}) {
  let busy=false;
  return {
    get busy(){return busy;},
    async run(operation){
      if(busy)throw new Error('프로젝트 저장 작업이 진행 중입니다. 완료 후 다시 시도하세요.');
      busy=true;onBusy(true);
      try{return await operation();}finally{busy=false;onBusy(false);}
    },
  };
}
