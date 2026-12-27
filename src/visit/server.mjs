// One temporary, loopback-only demonstration window. This listener never receives a
// copy of the owner's state, library, app credentials or request handlers.
import http from 'node:http'
import {randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {must,member} from '../runtime/store.js'

const paths=new Map([['/',['visit.html','text/html; charset=utf-8']],['/visit.js',['visit.js','text/javascript; charset=utf-8']],['/visit.css',['visit.css','text/css; charset=utf-8']],['/favicon.svg',['favicon.svg','image/svg+xml']]])
const token=()=>randomBytes(24).toString('hex')
export function createVisits(dir,clock=Date.now){
 let current=null,pending=false,disposed=false
 function end(){
  if(!current)return
  const old=current
  current=null
  clearTimeout(old.timeout)
  old.server.close()
  old.server.closeIdleConnections()
 }
 function info(){
  if(current&&clock()>=current.expires)end()
  if(!current)return {open:false}
  const {id,place,expires,session}=current
  return {id,place,expires,entered:!!session,open:true}
 }
 async function begin(place){
  member(place,['reading','makers','memories'])
  must(!pending&&!disposed&&!info().open,'请先结束当前参观',409)
  const entries=new Map([...paths].map(([path,[file,type]])=>[path,[readFileSync(join(dir,file)),type]]))
  const session={id:token(),once:token(),place}
  const server=http.createServer({headersTimeout:4500,requestTimeout:15000},(req,res)=>{
   res.setHeader('Cache-Control','no-store')
   res.setHeader('Referrer-Policy','no-referrer')
   res.setHeader('X-Content-Type-Options','nosniff')
   res.setHeader('X-Frame-Options','DENY')
   res.setHeader('Cross-Origin-Opener-Policy','same-origin')
   res.setHeader('Cross-Origin-Resource-Policy','same-origin')
   res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()')
   res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'")
   const out=(status,body)=>{res.writeHead(status,{'Content-type':'application/json; charset=utf-8'});res.end(JSON.stringify(body))}
   if(current!==session||clock()>=session.expires)return out(410,{ended:true})
   if('http://'+req.headers.host!==session.origin||req.headers.origin&&req.headers.origin!==session.origin)return out(403,{})
   if(req.method==='GET'&&entries.has(req.url)){
    const [body,type]=entries.get(req.url)
    res.writeHead(200,{'Content-Type':type});res.end(body);return
   }
   if(req.method!=='POST'||req.headers.origin!==session.origin)return out(404,{})
   const key=req.headers['x-visit']
   if(req.url==='/enter'&&session.once&&key===session.once){
    session.once=null
    session.session=token()
    return out(200,{place:session.place,token:session.session,expires:session.expires})
   }
   if(!session.session||key!==session.session)return out(403,{})
   if(req.url==='/active')return out(200,{active:true})
   if(req.url==='/leave'){out(200,{ended:true});end();return}
   out(404,{})
  })
  pending=true
  try{
   await new Promise((ok,bad)=>{server.once('error',bad);server.listen(0,'127.0.0.1',ok)})
   if(disposed){server.close();throw Error('展示已关闭')}
   const origin='http://127.0.0.1:'+server.address().port
   const span=15*60*1000
   Object.assign(session,{server,origin,expires:clock()+span,timeout:setTimeout(()=>{if(current===session)end()},span).unref()})
   current=session
   return {...info(),url:origin+'/#'+session.once}
  }finally{pending=false}
 }
 function revoke(id){
  must(info().open&&current.id===id,'这次参观已结束或更换',409)
  end()
  return info()
 }
 return {begin,info,revoke,close(){disposed=true;end()}}
}
