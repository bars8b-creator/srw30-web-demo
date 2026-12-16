export async function requestDesktopClose({busy,allow,freeze,onError=()=>{}}){
  if(busy())return false;
  try{
    if(!await allow()||busy())return false;
    freeze();return true;
  }catch(error){onError(error);return false;}
}
