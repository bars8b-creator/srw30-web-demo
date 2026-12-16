function numericCode(code,resources){
  const resource=resources.find(r=>r.code_raw===code);
  if(Number.isSafeInteger(resource?.source_definition?.value)&&resource.source_definition.value>=0)return resource.source_definition.value;
  const value=resource?.source_definition?.raw??code;
  return /^(?:\d+|0x[\da-f]+)$/i.test(String(value??'').trim())&&Number.isSafeInteger(Number(value))?Number(value):null;
}
function nativeAssets(catalog,hash){return (catalog?.assets??[]).filter(a=>a.kind==='background'&&a.source_kind==='native_bgdata'&&!!hash&&a.source_archive_sha256===hash);}
function uniqueMember(assets,id){const rows=assets.filter(a=>a.member_id===id);return rows.length===1?rows[0]:null;}
export function backgroundItems(doc,catalog,resources=[],hash){
  const assets=nativeAssets(catalog,hash),used=new Set();
  const codes=resources.map(r=>{const asset=uniqueMember(assets,numericCode(r.code_raw,resources));if(asset)used.add(asset.asset_id);
    return {id:r.code_raw,name:asset?`${asset.name} · ${r.code_raw}`:r.code_raw,resource:r,asset,description:asset?'원본 이미지 · 코드 연결 후보':'원본 코드 · 이미지 미연결'};});
  return [...codes,...assets.filter(a=>!used.has(a.asset_id)).map(a=>({id:String(a.member_id),name:a.name,asset:a,description:'원본 이미지 · 코드 연결 후보'})),
    ...(doc?.imported_assets??[]).filter(a=>a.kind==='background').map(a=>({id:a.asset_id,name:a.name,asset:a,description:'업로드 배경'}))];
}
export function selectBackground(segment,item){
  const native=item.asset?.source_kind==='native_bgdata';
  segment.background_asset_id=item.asset?.asset_id??null;
  segment.background_selection=native||!item.asset?
    {mode:'source_code',code_raw:item.id,asset_id:item.asset?.asset_id??null,binding_status:native?'ID_MATCH_ONLY_CANDIDATE':'UNLINKED'}:
    {mode:'asset',asset_id:item.asset.asset_id};
}
export function bindBackgroundReplacement(upload,native){
  if(upload?.kind!=='background'||!upload.asset_id?.startsWith('background.user.')||upload.width!==1920||upload.height!==1080)throw new Error('게임 출력은 1920×1080 업로드 배경을 선택하세요.');
  if(native?.source_kind!=='native_bgdata'||native.kind!=='background'||native.texture_index!==0||!Number.isInteger(native.member_id)||native.member_id<0||native.member_id>=175||!native.source_archive_sha256||native.binding_status==='NOT_IN_CURRENT_INSTALL')throw new Error('현재 설치된 배경 슬롯을 선택하세요.');
  upload.game_binding={mode:'replace_background_slot',asset_id:native.asset_id,member_id:native.member_id,source_archive_sha256:native.source_archive_sha256};
}
export function backgroundPreview(segment,doc,catalog,resources=[],hash,sourceCode=segment?.source_background_code){
  if(!segment)return null;
  const id=segment.preview_background_asset_id??segment.background_asset_id;
  if(id){
    const uploaded=(doc?.imported_assets??[]).find(a=>a.kind==='background'&&a.asset_id===id);
    if(uploaded)return uploaded;
    return nativeAssets(catalog,hash).find(a=>a.asset_id===id)??null;
  }
  const code=segment.background_selection?.code_raw??sourceCode;
  return uniqueMember(nativeAssets(catalog,hash),numericCode(code,resources));
}
export function backgroundMember(segment,doc,resources=[],sourceCode=segment?.source_background_code){
  if(!segment)return null;
  const id=segment.preview_background_asset_id??segment.background_asset_id;
  if(id){
    if((doc?.imported_assets??[]).some(a=>a.asset_id===id))return null;
    const native=/^background\.srw30\.bgdata\.m(\d{5})\.t00(?:\.h[0-9a-f]{16})?$/.exec(id);
    return native?Number(native[1]):null;
  }
  return numericCode(segment.background_selection?.code_raw??sourceCode,resources);
}

export function firstOpeningBackground(source,hero){
  const calls=source?.source_backgrounds?.opening?.[hero==='female'?1:0]??[];
  for(const call of calls){
    const first=Object.values(call.rows??{})[0];
    if(first!==undefined)return Number.isInteger(first)?first:null;
  }
  return null;
}

export function showBackgroundImage(image,url,alt,onState){
  if(image.getAttribute('src')===url){
    if(url===null)image.hidden=true;
    image.alt=alt;
    return image;
  }
  // A new source gets a new element. A pending image request on a reused
  // element can continue painting the last decoded frame.
  const next=image.ownerDocument.createElement('img');
  next.id=image.id;
  next.hidden=true;
  next.alt=alt;
  image.replaceWith(next);
  if(url!==null){
    next.onload=()=>{if(next.isConnected){next.hidden=false;onState('ready');}};
    next.onerror=()=>{if(next.isConnected)onState('error');};
    next.src=url;
  }
  return next;
}
