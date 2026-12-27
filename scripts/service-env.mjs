// The GUI launcher never forwards the shell's unrelated credentials or Node flags.
export function serviceEnv(parent=process.env){
 const {PATH,HOME,USER,TMPDIR}=parent
 const env={PATH,HOME,USER,LANG:'zh_CN.UTF-8',TMPDIR,TERM:'dumb'}
 for(const key of ['YIVERSE_LIBRARY_MCP_DISABLED','YIVERSE_VOICE_DISABLED','YIVERSE_QWEN_DISABLED']){
  if(parent[key]==='1')env[key]='1'
 }
 return env
}
