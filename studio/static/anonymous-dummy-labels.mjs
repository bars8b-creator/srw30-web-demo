// Editor-only display aliases from the audited original scenario comments.
const labels = new Map(Object.entries({
  "rid_2NZEON_NMS@17827608": "II 네오 지옹 (MS 없음)",
  "rid_ALFA_C@17844504": "신카리온 ALFA-X",
  "rid_BCRS_C@17826328": "배틀 크래셔",
  "rid_BCRT_C@17827096": "배틀 크래프트",
  "rid_BJET_C@17826072": "배틀 제트",
  "rid_BMRN_C@17826840": "배틀 마린",
  "rid_BTNK_C@17826584": "배틀 탱크",
  "rid_DANB_C@17839896": "단 오브 서즈데이 (도 형태)",
  "rid_DBOY_C@17830680": "드릴 보이",
  "rid_DEK_C@17829400": "데커드",
  "rid_DOUM_C@17832472": "도무",
  "rid_DPSN_C@17830424": "덤프슨",
  "rid_FGAO_C@17831704": "팬텀 가오",
  "rid_GARON_C@17835800": "갸레온",
  "rid_GCARB_C@17834264": "그리드맨 칼리버",
  "rid_GETR3_C@17829144": "겟타3",
  "rid_GIGR_C@17836056": "가이가",
  "rid_GLGL_C@17828120": "구루구루",
  "rid_GMAX_C@17830936": "건맥스",
  "rid_GSLJ_C@17835544": "가란셰르 Jr.",
  "rid_GTRDG_C@17837592": "겟타 드래곤",
  "rid_GTRIG_C@17837848": "겟타 라이거",
  "rid_GTRPSD_C@17838104": "겟타 포세이돈",
  "rid_GYGO_C@17831448": "가이고",
  "rid_ICNNSKR_C@17838872": "이치나나식 (양산)",
  "rid_INFINTYB_C@17839384": "INFINITY (블랭크)",
  "rid_JEST_C@17827864": "제스타",
  "rid_JGKDGS_C@17839128": "지옥대원수",
  "rid_JROD_C@17829656": "제이 로더",
  "rid_LHORS_C@17827352": "린 호스",
  "rid_LIGHT_BC@17841176": "광구 (검정)",
  "rid_LIGHT_GC@17841432": "광구 (초록)",
  "rid_LIGHT_WC@17840920": "광구 (흰색)",
  "rid_MAHO1_C@17831960": "마호로바 1식",
  "rid_MAHOZ_C@17832216": "마호로바 0식",
  "rid_MCRN_C@17829912": "맥크레인",
  "rid_NNSA_C@17834520": "나나시 A",
  "rid_ORKS_1Q@1301290776": "오르크슬라 (1Q)",
  "rid_ORKS_2Q@1301291032": "오르크슬라 (2Q)",
  "rid_ORKS_D1Q@1302332952": "오르크슬라 단 (1Q)",
  "rid_ORKS_I1Q@1303381016": "오르크슬라 인 (1Q)",
  "rid_PJOE_C@17830168": "파워 죠",
  "rid_PRVD_C@17832728": "프라바다",
  "rid_RCUN_C@17833240": "라쿤",
  "rid_RSIN_C@17832984": "라신",
  "rid_RTSP_C@17834008": "레비테이트 십",
  "rid_SG1_C@17838360": "진 겟타1",
  "rid_SHSP_C@17834776": "우주 수송함",
  "rid_SLBSP_0@1195376647": "실버 불릿 서프레서",
  "rid_SLVT_C@17833752": "질버티가",
  "rid_STACN_C@17828632": "스택 (머리 없음)",
  "rid_STAC_C@17828376": "스택",
  "rid_STRB_C@17833496": "스텔버",
  "rid_TSUSG_C@17840664": "생큐 바다 사이코호",
  "rid_CRPL_C@17835288": "클랩급",
  "rid_ELD4_C@17840152": "엘도라 IV",
  "rid_GLDA_C@17835032": "가루다급",
  "rid_GLDMG_C@17836568": "골디마그",
  "rid_HVPIRDER_C@17838616": "호버 파일더",
  "rid_JADER_C@17837080": "제이더",
  "rid_JARK_C@17837336": "제이 아크",
  "rid_LIGHT_PC@17841944": "광구 (보라)",
  "rid_LIGHT_RC@17841688": "광구 (빨강)",
  "rid_MIKE13C_C@17836824": "마이크 사운더스 13세 (코스모로보)",
  "rid_MMOTH_C@17831192": "매드 마더",
  "rid_STGO2_C@17836312": "스텔스 가오 II",
  "rid_ULAYETH_C@17839640": "합체마신 레이어스",
  "rid_VLKN_C@17840408": "볼케인",
  "rid_KKV2_DIN_C@17842200": "이름 미확정"
}));
export function anonymousDummyLabel(row,name){
 if(typeof row!=='object'||row===null||String(name??'').normalize('NFKC').trim()!=='???')return '';
 const choice=String(row.id??row.choice_id??'');
 const variant=choice.startsWith('robot-handle:');
 const handle=row.handle??row.robot_handle??(variant?choice.slice(13):null);
 const id=variant?row.robot_id:(row.robot_id??choice);
 if(handle==null||!id||(!variant&&choice!==id)||(variant&&choice.slice(13)!==String(handle)))return '';
 const label=labels.get(id+'@'+handle);
 return label?label+' (더미)':'';
}

export function hiddenAnonymousDummy(row){
 if(!row||String(row.name??'').normalize('NFKC').trim()!=='???')return false;
 const choice=String(row.id??row.choice_id??'');
 const isVariant=choice.startsWith('robot-handle:');
 const id=isVariant?row.robot_id:(row.robot_id??choice);
 const h=row.handle??row.robot_handle??(isVariant?choice.slice(13):null);
 return id==='rid_GETR1_C'&&String(h)==='17828888'&&(isVariant?choice==='robot-handle:17828888':choice===id);
}
