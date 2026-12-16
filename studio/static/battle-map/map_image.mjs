export function createMapImageCache({load,release,limit=4}){
  const entries=new Map();
  return {
    get(source){
      const previous=entries.get(source);
      if(previous){
        entries.delete(source);
        entries.set(source,previous);
        return previous;
      }
      const entry={url:null,pending:null};
      entries.set(source,entry);
      entry.pending=(async()=>load(source))().then(url=>{
        entry.url=url;
        // While requests are pending they can still be shared. Evict only decoded entries.
        for(const [key,other] of entries){
          if(entries.size<=limit)break;
          if(other===entry||other.url===null)continue;
          release(other.url);
          entries.delete(key);
        }
        return url;
      },error=>{
        entries.delete(source);
        throw error;
      });
      return entry;
    },
  };
}

const mapImages=createMapImageCache({
  async load(source){
    const response=await fetch(source);
    if(!response.ok||!response.headers.get('Content-Type')?.startsWith('image/png')){
      throw new Error('원본 맵 그림을 불러오지 못했습니다. 전투 맵을 다시 여세요.');
    }
    return URL.createObjectURL(await response.blob());
  },
  release:url=>URL.revokeObjectURL(url),
});

export function prepareMapImage(map){
  if(!map?.png||!map.image_key)return null;
  const source=map.png+'?source='+encodeURIComponent(map.image_key);
  return mapImages.get(source);
}

export function applyMapImage(container,entry){
  if(!entry||entry.url!==null)return;
  const layers=[...container.querySelectorAll('[data-map-layer]')];
  const status=container.querySelector('[data-map-image-status]');
  entry.pending.then(url=>{
    for(const layer of layers)if(layer.isConnected)layer.setAttribute('href',url);
  },error=>{
    if(status?.isConnected)status.textContent=error.message;
  });
}
