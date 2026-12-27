// A newly hired role receives a real handoff and joins a 3D meeting in a disposable instance.
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import {setTimeout as delay} from 'node:timers/promises'
import {webkit,chromium} from 'playwright-core'
import {serve} from '../server.mjs'
import {createLibrary} from '../src/library/index.js'
import {validate} from '../src/runtime/store.js'
const useWebkit=process.env.BROWSER==='webkit'
const browser=await(useWebkit?webkit:chromium).launch(useWebkit?{}:{executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']})
const folder=mkdtempSync(join(tmpdir(),'island-team-')),issues=[]
let app,p
try{
 let count=0
 app=await serve({folder,port:0,library:createLibrary([]),history:{at:'',items:[]},
  providers:[{name:'codex',ready:true}],model:async()=>({text:'合成发言第 '+(++count)+' 次'})})
 const act=(kind,body)=>app.engine.action(kind,body)
 const state=()=>app.engine.getState()
 const order=async (title,owner,options={})=>{
  const payload={type:'task',skill:'write',team:[owner],owner,title,goal:'给出一条课堂观察',provider:'codex',...options}
  const {key}=act('preview',payload)
  const {id}=act('submit',{...payload,confirmation:key})
  for(let i=0;i<200;i++){
   const job=state().jobs.find(j=>j.id===id)
   if(job.status==='ready'){
    act('decision',{id,n:1,action:'accepted',note:'合成数据测试'})
    return id
   }
   await delay(10)
  }
  throw Error('模拟岗位没有交回')
 }
 const {id}=act('guest',{name:'阿榆',role:'课堂观察',goal:'记录一次独立提问'})
 const trial=await order('助教试题',id)
 act('guest',{id,action:'activate',job:trial,n:1})
 const source=await order('课程题目初稿','claude')
 await order('观察清单第二步',id,{parent:{id:source,n:1,actors:['claude']},context:'只选读第一份交付'})
 act('settings',{values:{team:['claude',id],time:'day',weather:'clear',season:'spring'}})
 p=await browser.newPage({viewport:{width:1360,height:864}})
 p.setDefaultTimeout(useWebkit?24000:60000)
 p.on('request',r=>{if(!r.url().startsWith(app.origin+'/')&&!/^(data|blob):/.test(r.url()))issues.push('出现外部请求')})
 p.on('pageerror',e=>issues.push(e.message))
 await p.goto(app.origin+'/#'+app.key)
 const panel=p.locator('#sheet'),tap=t=>panel.getByText(t,{exact:true}).first().click()
 const press=id=>p.locator('#'+id).click()
 const visible=t=>panel.getByText(t,{exact:true}).first().waitFor()
 const shot=async name=>{if(process.env.CREW_PREVIEW==='1')await p.screenshot({path:'local/crew-'+name+'.png'})}
 await p.locator('#labels .person').first().waitFor()
 await press('more');await tap('我的组织网络')
 await visible('Claude → 阿榆 · 1 单')
 assert.equal(await panel.getByText('跨单交接',{exact:true}).getAttribute('aria-pressed'),'true')
 const arrow=p.getByRole('button',{name:'查看 Claude 交给 阿榆 的 1 单'})
 await arrow.waitFor()
 await shot('direction')
 await arrow.press('Enter')
 await tap('原稿 · 第 1 稿')
 await visible('课程题目初稿')
 await press('back')
 await tap('接续单 · 第 1 稿')
 await visible('观察清单第二步')
 await press('back')
 await p.setViewportSize({width:375,height:812})
 await tap('仅看列表')
 await panel.locator('select').selectOption(id)
 await visible('Claude → 阿榆 · 1 单')
 assert.ok(await panel.evaluate(b=>b.scrollWidth<=b.clientWidth+1))
 await press('close')
 await p.setViewportSize({width:1360,height:864})
 await press('people');await tap('组建小队')
 await tap('带一个问题上圆桌')
 await panel.locator('textarea').first().fill('哪一个课堂现象需要重新观察？')
 await tap('预览发送文字')
 await tap('确认发送 2 次')
 await visible('由你验收')
 assert.equal(count,5)
 assert.deepEqual(state().jobs[0].team,['claude',id])
 const meeting=state().jobs[0]
 await tap('去议事厅看发言')
 const place=p.locator('button[data-guest-seat="'+id+'"]')
 await place.waitFor()
 await delay(450)
 await shot('table')
 await place.click()
 await visible('本席发言')
 assert.match(await p.locator('#title').innerText(),/阿榆/)
 await visible('合成发言第 5 次')
 await press('close')
 await p.setViewportSize({width:375,height:812})
 await place.waitFor()
 await delay(550)
 await shot('mobile')
 await place.click()
 await visible('合成发言第 5 次')
 await press('close')
 act('guest',{id,action:'retire'})
 await p.locator('button[data-guest-seat][aria-label*="历史客席"]').waitFor()
 await place.focus();await place.press('Enter')
 await visible('合成发言第 5 次')
 assert.equal(await panel.getByText('和 阿榆 聊聊',{exact:true}).count(),0)
 assert.equal(state().jobs[0].id,meeting.id)
 assert.deepEqual(state().settings.team,['claude'])
 assert.equal(state().usage.length,5)
 validate(state())
 assert.deepEqual(issues,[])
 console.log('通过 · 在岗文字成员跨单交接与双向跳转、手机列表、圆桌客席、停用后历史发言')
}catch(e){
 console.log('测试停在',await p?.locator('#panel').getAttribute('data-page').catch(()=>''),await p?.locator('#title').textContent().catch(()=>''))
 throw e
}finally{await browser.close();app?.close();rmSync(folder,{recursive:true,force:true})}
