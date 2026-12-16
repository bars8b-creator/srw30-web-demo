export async function prepareBackgroundUpload(file,readDimensions,confirmSize,isCurrent=()=>true) {
  if(file.size>10*1024*1024)throw new Error('10MB 이하로 선택하세요.');
  const {width,height}=await readDimensions(file);
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>16_000_000)
    throw new Error('PNG/JPEG, 1600만 픽셀 이하 이미지를 선택하세요.');
  const size_warning=width!==1920||height!==1080;
  if(!isCurrent())return {allowed:false,reason:'project_changed'};
  if(size_warning&&!await confirmSize({width,height}))return {allowed:false,reason:'cancelled'};
  if(!isCurrent())return {allowed:false,reason:'project_changed'};
  return {allowed:true,width,height,size_warning};
}

export function readImageDimensions(file) {
  return new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(file),image=new Image();
    image.onload=()=>{URL.revokeObjectURL(url);resolve({width:image.naturalWidth,height:image.naturalHeight});};
    image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('배경 이미지를 읽을 수 없습니다. PNG/JPEG 파일을 선택하세요.'));};
    image.src=url;
  });
}
