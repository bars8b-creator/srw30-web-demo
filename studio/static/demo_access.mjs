export function splitDemoLocked(document,demo){
 return document?.editor_state?.mission_variant_kind==='CONTINUATION_PARTS'&&!!demo&&
  (demo.role_binding==='NO_DIRECT_DEMO'||!(demo.tables?.length||demo.table));
}
