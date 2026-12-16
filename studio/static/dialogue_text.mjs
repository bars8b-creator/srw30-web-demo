// Working text keeps the source speech frame; UI edits only its body.
function speechFrame(text) {
  if(typeof text!=='string')return null;
  const match=text.match(/^([ \t]*)(「[^\r\n「」]{1,78}」|[^\r\n「」『』（）]{1,80}?)([ \t]*\r?\n[ \t]*)([「『（])([\s\S]*)([」』）])([ \t\r\n]*)$/u);
  if(!match||!match[2].trim()||{'「':'」','『':'』','（':'）'}[match[4]]!==match[6])return null;
  return {leading:match[1],speaker:match[2].trim(),speakerRaw:match[2],separator:match[3],open:match[4],body:match[5],close:match[6],trailing:match[7]};
}
function frameFor(row) {
  if(!row||row.source_pid==='pid_MUZIN')return null;
  if(row.origin==='source')return speechFrame(row.original_text);
  return row.speech_format==='automatic'?(speechFrame(row.draft_text)||speechFrame(row.applied_text)):null;
}
function serialize(frame,body,speaker) {
  return frame.leading+(speaker??frame.speakerRaw)+frame.separator+frame.open+body+frame.close+frame.trailing;
}
function defaultFrame(speaker) {
  return {leading:'',speakerRaw:speaker,separator:'\n',open:'「',close:'」',trailing:''};
}
function chorusBody(row,text) {
  const named=speechFrame(text);if(named)return named.body;
  const frame=frameFor(row)??defaultFrame('');
  return text.startsWith(frame.open)&&text.endsWith(frame.close)?text.slice(frame.open.length,-frame.close.length):text;
}
export function sourceSpeaker(row) {
  return row?.source_pid==='pid_MUZIN'?null:speechFrame(row?.original_text)?.speaker??null;
}
export function isSubtitle(row) {
  return row?.source_pid==='pid_MUZIN'||(row?.origin==='source'&&row.source_pid===null&&!row.character_id);
}
// Presentation only. Pass the stored row, not the temporary portrait binding.
// Never feed menu names (including variant labels) back into the speech frame.
export function previewSpeaker(row,{catalogName,manual=false,chorusNames=[],unlinked='화자 미확인'}={}) {
  if(!row||isSubtitle(row))return '';
  if(chorusNames.length>1)return chorusNames.join(' · ')+' (함께 말하기)';
  if(!manual&&row.origin==='source'){
    const alias=sourceSpeaker(row);
    if(alias&&!/\$|^(?:pid_|rid_)/u.test(alias))return alias;
  }
  return catalogName||unlinked;
}
export function editorDialogueSpeaker(row,catalogName) {
  const original=sourceSpeaker(row);
  if(row?.origin==='source'&&row.character_id==null)return original??catalogName??null;
  return catalogName??original;
}
export function dialogueBody(row,text=row?.draft_text??'') {
  if(row?.dialogue_mode==='chorus')return chorusBody(row,text);
  return frameFor(row)?speechFrame(text)?.body??text:text;
}
export function setDialogueBody(row,body,speaker) {
  if(row.dialogue_mode==='chorus'){
    const frame=frameFor(row)??defaultFrame('');row.draft_text=frame.open+body+frame.close;return;
  }
  const frame=frameFor(row)??(row.origin==='added'&&speaker?defaultFrame(speaker):null);
  row.draft_text=frame?serialize(frame,body,speaker):body;
  if(row.origin==='added'&&frame)row.speech_format='automatic';
}
// An inferred catalog display name must not silently replace a source speaker.
export function setEditorDialogueBody(row,body,speaker){
  setDialogueBody(row,body,row.origin==='added'||row.character_id?speaker:undefined);
}
export function setDialogueSpeaker(row,speaker) {
  if(row.dialogue_mode==='chorus')return;
  const draft=dialogueBody(row),applied=dialogueBody(row,row.applied_text??'');
  const frame=frameFor(row)??(row.origin==='added'&&speaker?defaultFrame(speaker):null);
  if(row.origin==='added'&&!speaker){row.draft_text=draft;row.applied_text=applied;delete row.speech_format;return;}
  if(!frame)return;
  row.draft_text=serialize(frame,draft,speaker);
  row.applied_text=serialize(frame,applied,speaker);
  if(row.origin==='added')row.speech_format='automatic';
}
export function setDialogueCastMode(row,chorus,speaker) {
  const draft=dialogueBody(row),applied=dialogueBody(row,row.applied_text??'');
  const frame=frameFor(row)??defaultFrame(speaker??'');
  if(chorus){
    row.dialogue_mode='chorus';row.draft_text=frame.open+draft+frame.close;row.applied_text=frame.open+applied+frame.close;
  }else{
    delete row.dialogue_mode;
    if(row.origin==='added'&&!speaker){row.draft_text=draft;row.applied_text=applied;delete row.speech_format;return;}
    const activeFrame=frameFor(row)??(row.origin==='added'&&speaker?defaultFrame(speaker):null);
    row.draft_text=activeFrame?serialize(activeFrame,draft,speaker):draft;
    row.applied_text=activeFrame?serialize(activeFrame,applied,speaker):applied;
    if(row.origin==='added'&&activeFrame)row.speech_format='automatic';
  }
}
