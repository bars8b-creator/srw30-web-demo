// Read original command ranges; viewing a route never removes the other route.
const cache=new WeakMap();
export function protagonistRanges(demo){
  if(!demo?.raw_base64)return {ranges:[],error:false};
  const old=cache.get(demo);if(old?.raw===demo.raw_base64)return old.result;
  let result;
  try{
    const text=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(demo.raw_base64),c=>c.charCodeAt(0)));
    const ranges=[],stack=[];let i=0,error=false;
    while(i<text.length){
      const comment=text.startsWith('--',i),start=i+(comment?2:0);
      const long=/^\[(=*)\[/.exec(text.slice(start));
      if(long){const close=']'+long[1]+']',end=text.indexOf(close,start+long[0].length);if(end<0){error=true;break;}i=end+close.length;continue;}
      if(comment){const end=text.indexOf('\n',i);i=end<0?text.length:end+1;continue;}
      if(text[i]==='"'||text[i]==="'"){const quote=text[i++];while(i<text.length&&text[i]!==quote)i+=text[i]==='\\'?2:1;i++;continue;}
      const marker=/^\{\s*Cmd_BranchProtagonist_(Begin|End)\s*,\s*(\d+)\s*\}/.exec(text.slice(i));
      if(!marker&&/^\{\s*Cmd_BranchProtagonist_(Begin|End)\b/.test(text.slice(i))){error=true;break;}
      if(marker){
        const offset=Array.from(text.slice(0,i)).length,id=Number(marker[2]);
        if(marker[1]==='Begin')stack.push({start:offset,id});
        else{const begin=stack.pop();if(!begin||begin.id!==id){error=true;break;}ranges.push({...begin,end:offset});}
        i+=marker[0].length;continue;
      }
      i++;
    }
    result={ranges,error:error||stack.length>0};
  }catch{result={ranges:[],error:true};}
  cache.set(demo,{raw:demo.raw_base64,result});return result;
}
export function rowProtagonist(demo,segment,row){
  const {ranges,error}=protagonistRanges(demo);if(error)return 'unknown';
  let anchor=row.source_anchor;
  if(row.origin!=='source'){
    const before=segment.ordered_dialogues.slice(0,segment.ordered_dialogues.indexOf(row)).reverse().find(r=>r.origin==='source');
    anchor=before?.source_anchor;
  }
  if(!Number.isInteger(anchor))return row.origin==='source'?'unknown':'common';
  const inside=ranges.filter(r=>r.start<anchor&&anchor<r.end);
  if(!inside.length)return 'common';
  const ids=new Set(inside.map(r=>r.id));if(ids.size!==1)return 'unknown';
  return inside[0].id===0?'male':inside[0].id===1?'female':'unknown';
}
export function routeDialogues(demo,segment,view){
  return (segment?.ordered_dialogues??[]).filter(row=>!row.editor_deleted&&
    (view==='all'||!['male','female'].includes(rowProtagonist(demo,segment,row))||rowProtagonist(demo,segment,row)===view));
}
export function protagonistLabel(route){return {male:'男 엣지 전용',female:'女 아즈 전용',common:'공통',unknown:'분기 확인 필요'}[route];}
