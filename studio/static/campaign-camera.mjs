// View preferences are separate from campaign content and chart drafts.
export function readableCamera(width,height,anchor={x:140,y:160},bounds=null){
  const scale=bounds?Math.min(1,Math.max(0.65,(height-72)/Math.max(1,bounds.bottom-bounds.top))):1;
  const w=Math.max(320,width)/scale,h=Math.max(180,height)/scale;
  const center=bounds?(bounds.top+bounds.bottom)/2:anchor.y;
  return {x:anchor.x-140,y:center-h/2,w,h};
}
export function restoreCamera(value,width,height){
  if(!value||value.schema!==1||![value.x,value.y,value.w,value.h,value.viewportWidth].every(Number.isFinite)||value.w<=0||value.h<=0||value.viewportWidth<=0)return null;
  const scale=value.viewportWidth/value.w;
  if(scale<0.001||scale>10||Math.abs(value.x)>1e7||Math.abs(value.y)>1e7)return null;
  const w=Math.max(1,width)/scale,h=w*Math.max(1,height)/Math.max(1,width);
  return {x:value.x+value.w/2-w/2,y:value.y+value.h/2-h/2,w,h};
}
export function cameraPreference(camera,viewportWidth){return {schema:1,...camera,viewportWidth};}
