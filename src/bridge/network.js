// Use the Mac's existing, enabled, loopback-only HTTPS proxy for CLI children.
// Never change OS settings. Never take a proxy address from the browser.
import {execFileSync} from 'node:child_process'
export function proxyFromSettings(text){
 const map=new Map()
 for(const match of text.matchAll(/^\s*(\w+)\s*:\s*(\S+)\s*$/gm))map.set(match[1],match[2])
 if(map.get('HTTPSEnable')!=='1'||map.get('ProxyAutoConfigEnable')==='1')return {}
 if(map.get('HTTPSUser')||map.get('HTTPSPassword')||map.get('HTTPSRequiresPassword')==='1')return {}
 const host=map.get('HTTPSProxy'),port=map.get('HTTPSPort')
 if(!['127.0.0.1','localhost','::1'].includes(host)||!/^\d{1,5}$/.test(port)||Number(port)<1||Number(port)>65535)return {}
 const exceptions=['127.0.0.1','localhost','::1']
 const list=text.match(/ExceptionsList\s*:\s*<array>\s*\{([^}]*)\}/)?.[1]||''
 for(const [,entry] of list.matchAll(/^\s*\d+\s*:\s*(\S+)\s*$/gm)){
  if(/^[\w.*/:-]+$/.test(entry))exceptions.push(entry.replace(/^\*\./,'.'))
 }
 const proxy='http://'+(host==='::1'?'[::1]':host)+':'+Number(port)
 return {HTTPS_PROXY:proxy,https_proxy:proxy,NO_PROXY:exceptions.join(','),no_proxy:exceptions.join(',')}
}
export function cliNetwork(){
 if(process.platform!=='darwin')return {}
 try{return proxyFromSettings(execFileSync('/usr/sbin/scutil',['--proxy'],{timeout:900,stdio:['ignore','pipe','ignore'],encoding:'utf8'}))}
 catch{return {}}
}
