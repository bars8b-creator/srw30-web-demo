// Display-only location selection for creation of a copy; default copies the source location.
export function mountCopyPoints({region,point,note,api,context}){
  let generation=0,copy=false,owner='',points=[],editing=false;
  const key=()=>JSON.stringify(context());
  function options(node,first,rows){
    node.replaceChildren(...[["",first],...rows].map(([value,text])=>{
      const option=node.ownerDocument.createElement('option');option.value=value;option.textContent=text;return option;
    }));node.value='';
  }
  function pointOptions(){
    options(point,editing?'저장된 지점 유지':'바탕 미션 위치 유지',points.filter(p=>p.region_id===region.value).map(p=>[p.id,p.name]));
    point.disabled=!region.value||region.value==='@source';
  }
  region.onchange=pointOptions;
  return {
    async reset(enabled,{edit=false,savedPoint=null}={}){
      const request=++generation;copy=enabled;owner=key();points=[];editing=edit;
      const initial=edit?'저장된 지점 유지':'바탕 미션 지역·위치 유지';
      const restore=edit?[['@source','바탕 미션 위치로 복귀']]:[];
      options(region,initial,restore);pointOptions();region.disabled=!edit;
      note.textContent=enabled?(edit?'지점 목록을 읽는 중입니다. 저장된 지점을 그대로 저장할 수 있습니다.':'지점 목록을 읽는 중입니다. 기본 위치로 바로 복사할 수 있습니다.') :'';
      if(!enabled)return;
      const current=()=>request===generation&&copy&&owner===key();
      try{
        const result=await api('/api/campaign/copy-points',{});
        if(!current())return;
        const seen=new Set();
        points=(Array.isArray(result.points)?result.points:[]).filter(p=>{
          if(!p||!['id','region_id','name','region_name'].every(k=>typeof p[k]==='string'&&p[k].trim())||seen.has(p.id))return false;
          seen.add(p.id);return true;
        });
        const counts=new Map(),label=p=>JSON.stringify([p.region_id,p.name]);
        for(const p of points)counts.set(label(p),(counts.get(label(p))??0)+1);
        points=points.map(p=>p.name===p.id?{...p,name:'지점명 미확인 · '+p.id}:
          counts.get(label(p))>1?{...p,name:p.name+' · '+p.id.slice(-2)}:p);
        const regions=new Map(points.map(p=>[p.region_id,p.region_name]));
        const chosen=region.value;
        options(region,initial,[...restore,...regions]);region.disabled=!edit&&!points.length;
        if(edit&&chosen==='@source')region.value=chosen;
        pointOptions();
        const saved=points.find(p=>p.id===savedPoint);
        const currentPoint=edit?(savedPoint?(saved?'현재 지정 지점: '+saved.region_name+' → '+saved.name:'저장된 지점의 목록 연결을 확인하지 못했습니다. 기존 선택은 유지합니다.'):'현재 위치: 바탕 미션 위치')+'\n':'';
        note.textContent=currentPoint+(result.message||'기본값은 기존 위치 유지입니다. 다른 지점을 고른 경우에만 변경합니다.');
      }catch{
        if(current())note.textContent=edit?'지점 목록을 읽지 못했습니다. 저장된 지점을 유지하거나 바탕 미션 위치로 복귀할 수 있습니다.':'지점 목록을 읽지 못했습니다. 바탕 미션 위치로 복사할 수 있습니다.';
      }
    },
    fields(){
      if(copy&&editing&&owner===key()&&region.value==='@source')return {copy_point_id:null};
      return copy&&owner===key()&&points.some(p=>p.id===point.value&&p.region_id===region.value)?
        {copy_point_id:point.value}:{};
    }
  };
}
