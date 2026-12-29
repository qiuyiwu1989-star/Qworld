// Asking for status, launching the app or finding another installation can
// never stop it. Only a deliberate switch may go through the local stop gate.
import {setTimeout as delay} from 'node:timers/promises'
const safe=/^\d+\.\d+\.\d+$/
export async function resolveBuild({mode,release,ping,api,wait=delay}){
 if(!await ping())return 'boot'
 const current=(await api('revision')).release
 if(current===release)return 'current'
 if(current!==undefined){
  if(typeof current!=='string'||!safe.test(current)||!safe.test(release)||current.localeCompare(release,'en',{numeric:true})>0)
   throw Error('本机服务版本不同，已保留原来的会话。请在相应版本中打开。')
 }
 if(mode!=='--switch')return 'legacy'
 await api('stop',{})
 for(let i=0;i<30;i++){
  await wait(125)
  if(!await ping())return 'boot'
 }
 throw Error('原服务还未退出，请稍后再打开。')
}
