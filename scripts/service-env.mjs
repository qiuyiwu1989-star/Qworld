// The GUI launcher never forwards the shell's unrelated credentials or Node flags.
export function serviceEnv(parent=process.env){
 const {PATH,HOME,USER,TMPDIR}=parent
 const env={PATH,HOME,USER,LANG:'zh_CN.UTF-8',TMPDIR,TERM:'dumb'}
 if(parent.YIVERSE_LIBRARY_MCP_DISABLED==='1')env.YIVERSE_LIBRARY_MCP_DISABLED='1'
 return env
}
