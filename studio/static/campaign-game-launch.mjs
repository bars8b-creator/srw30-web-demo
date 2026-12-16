export function gameLaunchView(native,status,busy,pending,revision){
  return {hidden:!native||!status,disabled:busy||pending||!status?.can_launch||status.project_revision!==revision,notice:status?.requires_editor_launch?'이 차트는 에디터에서 게임 실행':''};
}
export function gameLaunchMessage(result){
  const connection=result?.game_connection;
  if(connection?.status==='CONNECTED')return '게임에 연결했습니다.';
  if(connection?.status==='STARTED')return '게임을 실행했습니다.';
  if(connection?.restart_required)return '게임을 다시 실행해야 연결할 수 있습니다.';
  if(connection?.status==='PENDING')return '게임 연결 상태를 확인하고 있습니다.';
  return '게임에 연결하지 못했습니다.';
}
export function chartApplyMessage(result){
  return result.game_launch_required?'적용했습니다. 게임 실행으로 연결하세요.':result.game_output==='APPLIED'?'차트와 게임 파일을 적용했습니다. 게임을 다시 실행해 확인하세요.':'차트를 저장했습니다. 게임 파일의 추가 변경은 없습니다.';
}
