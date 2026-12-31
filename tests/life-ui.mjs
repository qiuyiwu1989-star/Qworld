// BROWSER=webkit node tests/life-ui.mjs. A single assignment, two islands and a fresh return.
// All names and results are synthetic. Both providers are gated in this test.
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {registerHooks} from 'node:module'
import {existsSync,globSync} from 'node:fs'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createLibrary} from '../src/library/index.js'
import {continuityRequest} from '../src/shared/continuity.js'

process.umask(0o077)
process.env.YIVERSE_QWEN_DISABLED='1'
process.env.YIVERSE_VOICE_DISABLED='1'
const root=fileURLToPath(new URL('../',import.meta.url))
const client=process.env.BROWSER||'webkit'
assert.ok(['webkit','chromium'].includes(client))
if(!process.env.PLAYWRIGHT_BROWSERS_PATH&&existsSync(join(root,'local/webkit')))
 process.env.PLAYWRIGHT_BROWSERS_PATH=join(root,'local/webkit')
const {webkit,chromium}=await import('playwright-core')
const bin=process.env.PLAYWRIGHT_BROWSERS_PATH
const shell=bin&&bin!=='0'&&globSync('chromium_headless_shell-*/**/chrome-headless-shell',{cwd:bin}).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))[0]
const chrome=process.env.CHROMIUM_PATH||(shell?resolve(bin,shell):undefined)
const links=new URL('../src/library/links.mjs',import.meta.url).href
const hook=registerHooks({load(url,context,next){
 if(url===links)return {format:'module',shortCircuit:true,source:'export const readWorkLinks=()=>()=>null'}
 return next(url,context)
}})
const {serve}=await import('../server.mjs').finally(()=>hook.deregister())
const browser=await (client==='webkit'?webkit.launch({executablePath:process.env.WEBKIT_PATH}):
 chromium.launch({executablePath:chrome,args:['--disable-background-networking','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']}))
const failures=[]

const preview=process.env.QWORLD_LIFE_PREVIEW?await mkdtemp(join(tmpdir(),'yi-life-scenes-')):null
if(preview)console.log('临时验收图',preview)
const course='一节关于潮汐的课'
const task='潮水退去以后，沙滩上留下了什么？'
const secret='只留下给自己的问题，周三再想想'
const first='请你沿着湿沙走十步，观察水线的变化。用手边的树枝，在沙上标出上一道浪的位置。'
const revision='拍下岸边同一块石头，十分钟后再拍一张。'
const paid='请猜猜看，海水每次都能碰到岸边的同一颗小石子吗？'
const response=text=>({text,usage:{input:30,output:20,usd:0}})
const place=(name,venue,kind='library')=>({id:randomUUID(),name,seed:473,biome:'coast',plots:[
 {venueId:randomUUID(),slot:'center',kind,name:venue,color:'mint',host:'fande',action:'library'}]})
const islands=[place('拾光岛','潮汐书屋'),place('南风岛','海风画室','studio')]
async function until(check,why){
 for(let i=0;i<300;i++){if(check())return;await wait(28)}
 throw Error(why)
}
async function visit(flat,offline=false){
 const folder=await mkdtemp(join(tmpdir(),'yi-life-'))
 let page,app,context,stage='启动',released=false,sketch=false
 const title=offline?'无模型':flat?'手机平面':'桌面3D'
 const gate=Promise.withResolvers()
 const begin=()=>{if(!released){released=true;gate.resolve()}}
 const release=async()=>{begin();await until(()=>current().status==='ready','没有交回稿件 '+current()?.status)}
 const errors=[],prompts=[],turns=[],writes=[]
 const size=flat?{width:320,height:568}:{width:1280,height:800}
 const shot=async key=>{
  if(preview&&page&&!page.isClosed())await page.screenshot({path:join(preview,title+'-'+key+'.png'),timeout:5000})
 }
 const state=()=>app.engine.getState()
 const current=()=>state().jobs.find(j=>j.title===task)
 const post=(action,data)=>app.engine.action(action,data)
 const q=s=>page.locator(s)
 const press=target=>flat?target.tap():target.click()
 const click=id=>press(q('#'+id))
 const btn=name=>q('#sheet').getByRole('button',{name,exact:typeof name==='string'})
 const tap=name=>press(btn(name))
 const panel=async key=>{
  await q('#panel[data-page="'+key+'"]').waitFor()
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('#sheet,#panel,.deskEntry,.savedPage,.crewResults,.pageMark,.isleReport,.talk-work')].filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.id||n.className)),[],key+' 发生溢出')
 }
 const text=()=>q('#sheet').innerText()
 const talk=async message=>{
  await q('#talkInput').fill(message)
  await click('sendTalk')
 }
 async function arrive(){
  page=await context.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror',e=>errors.push(e.message.slice(0,150)))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)})
  page.on('dialog',async d=>{errors.push('意外确认 '+d.message());await d.dismiss()})
  if(flat)await page.addInitScript(()=>{
   const get=HTMLCanvasElement.prototype.getContext
   HTMLCanvasElement.prototype.getContext=function(t,...args){return /webgl/i.test(t)?null:get.call(this,t,...args)}
  })
  const r=await fetch(app.origin+'/api/launch',{method:'POST',redirect:'error',headers:{origin:app.origin,'content-type':'application/json','x-isle-key':app.key},body:'{}'})
  assert.equal(r.status,200)
  await page.goto(app.origin+'/#join='+(await r.json()).ticket)
  await q('#start').waitFor({state:'hidden',timeout:30000})
  assert.equal(await q('#flat').isVisible(),flat)
  assert.equal(page.url(),app.origin+'/')
  assert.match(await page.title(),/Qworld/)
 }
 try{
  app=await serve({port:0,folder,dir:join(root,'dist'),history:{at:'',items:[]},library:createLibrary([]),
   providers:offline?[]:[{name:'qwen',ready:true,maxChars:4800}],
   async model(provider,prompt){
    if(offline)throw Error('未接入通道')
    prompts.push(prompt)
    await gate.promise
    return response(prompts.length===1?first:revision)
   },
   async islandModel(prompt,signal,opts){
    turns.push(prompt)
    if(offline)throw Error('未接入通道')
    if(sketch)return response(opts?.grammar?.includes('venue ::=')?'青岚岛|海岸\n中间|书屋|潮声书屋|海蓝|开圆桌|范德':'C|Claude|设计')
    return response(opts?.grammar?.startsWith('root ::= action')?'C|Claude|文案':paid)
   }})
  post('settings',{values:{time:'day',motion:false}})
  context=await browser.newContext({viewport:size,isMobile:flat,hasTouch:flat,reducedMotion:'reduce',permissions:[],serviceWorkers:'block'})
  await context.route('**/*',r=>{
   const request=r.request(),u=new URL(request.url()),path=u.pathname
   if(u.origin!==app.origin){errors.push('未经允许的外部请求');return r.abort()}
   if(request.method()!=='GET'){
    writes.push(path)
    if(!/^\/api\/(?:pair|island-(?:talk|keep|bring|forget)|continuity|settings)$/.test(path)&&
       !(stage==='广场口信预览'&&path==='/api/preview')){errors.push(path);return r.abort()}
   }
   return r.continue()
  })
  if(!offline){
   for(const [i,island] of islands.entries())app.engine.applyBuild({island,version:i,remove:false})
   const projectId=post('project',{action:'create',name:course,goal:'学生自己找到一个问题',lead:'fande',team:['fande'],due:''}).id
   const data={type:'task',skill:'write',provider:'qwen',title:task,goal:'给出一分钟的海滩观察开场',context:'海边的自然课',
    team:['fande'],owner:'fande',projectId,projectUpdated:state().projects[0].updated}
   post('submit',{...data,confirmation:post('preview',data).key})
   await until(()=>prompts.length===1,'未能开始任务 '+current()?.status)
  }
  await arrive()
  stage='从居民找到工作与回执'
  if(!flat){
   const fande=q('#labels .person').filter({hasText:'范德'})
   await fande.filter({hasText:'忙碌'}).waitFor()
   await shot('工作中')
  }
  await click('people');await tap(/大家在忙什么/);await panel('activity')
  await tap('找伙伴')
  await q('.crewSearch input').fill('范德')
  assert.equal(await q('.crewResults button').count(),1)
  await tap(/范德 ·/);await panel('onDuty')
  if(!offline)assert.match(await text(),/正在处理/)
  await tap(/核对设备签收/);await panel('evidence')
  await q('#sheet').getByText(/还没有已登记的独立设备/).waitFor()
  await shot('签收')
  await click('close')
  if(offline){
   assert.equal(prompts.length+turns.length+state().jobs.length,0);assert.deepEqual(errors,[])
   return
  }
  stage='在岗提问，离开页面后交稿'
  await click('talk');await talk('范德现在在忙什么？')
  await q('.talk-work').waitFor()
  assert.match(await q('.talk-reply').innerText(),/正在处理/)
  assert.match(await q('.talk-reply').innerText(),/^我正在处理/)
  assert.equal(turns.length,0)
  await shot('当面问')
  if(flat){
   await q('.talk-work').focus()
   await release()
   await q('.talk-work').filter({hasText:'待你验收'}).waitFor()
   assert.match(await q('.talk-reply').innerText(),/交回来了/)
   assert.ok(await q('.talk-work').evaluate(n=>document.activeElement===n))
   await page.close()
  }else{
   await page.close()
   assert.equal(current().status,'running')
   await release()
  }
  assert.equal(prompts.length,1)
  assert.equal(state().jobs.length,1)
  const read=structuredClone(state().read)
  await arrive()
  stage='回岛查看进展'
  await click('talk');await talk('我不在的时候发生了什么？')
  await q('.talk-work').waitFor()
  assert.match(await q('.talk-reply').innerText(),/1 份/)
  assert.deepEqual(state().read,read)
  assert.equal(turns.length,0)
  await shot('回岛')
  await press(q('.talk-work'));await panel('detail')
  assert.ok((await text()).includes(first))
  await tap(/留在桌上/);await panel('deskPick');await tap(/一节关于潮汐/);await panel('deskSave')
  await q('#sheet textarea').fill(secret)
  assert.ok(!state().continuity?.bookmarks.length)
  await tap('确认留书签');await panel('desk')
  assert.equal(state().continuity.bookmarks[0].question,secret)
  assert.equal(state().continuity.links.length,0)
  await tap(/谁在做这个项目/);await panel('activity')
  assert.equal(await q('.crewResults button').count(),1)
  await tap(/范德 ·/);await panel('onDuty')
  assert.ok((await text()).includes(task))
  await click('back');await panel('activity')
  await tap('等我决定')
  assert.match(await text(),/1 份待验收/)
  await click('back');await panel('desk')
  for(const [i,island] of islands.entries()){
   stage='关联'+island.name
   await tap('关联岛上的场所');await panel('deskPlaces')
   await tap(new RegExp(island.name));await panel('deskChange')
   assert.equal(state().continuity.links.length,i)
   await tap('确认关联');await panel('desk')
   assert.equal(state().continuity.links.length,i+1)
  }
  await shot('两个地方')
  await page.close()
  stage='后来又有一稿'
  const id=current().id
  post('decision',{id,n:1,status:'ready',action:'changes',note:'改个角度'})
  const data={id,n:1,status:'changes',feedback:'请从石头说起'}
  post('submit',{...data,confirmation:post('preview',data).key})
  await until(()=>current().versions.at(-1).status==='ready','没有收到第二稿')
  assert.equal(prompts.length,2)
  await arrive()
  stage='按地点找回指定版本，不调用模型'
  const beforeLookup=writes.length
  await click('talk');await talk('找回松林画室那一稿')
  await q('.talk-reply').filter({hasText:'没找到对应的项目书签'}).waitFor()
  assert.equal(await q('.talk-work').count(),0)
  await click('resumeTalk');await talk('找回潮汐书屋那一稿')
  await q('.talk-work').waitFor()
  assert.match(await q('.talk-work').innerText(),/第 1 稿/)
  assert.match(await q('.talk-work').innerText(),/另有第 2 稿/)
  assert.ok(!(await q('#conversation').innerText()).includes(secret))
  await press(q('.talk-work'));await panel('desk')
  assert.ok((await text()).includes(first)&&!(await text()).includes(revision))
  assert.equal(turns.length,0)
  assert.equal(writes.length,beforeLookup)
  await click('close')
  stage='从另一座岛的场所进来'
  await click('seaMap');await panel('seaChart')
  assert.equal(await q('.seaSaved').count(),2)
  assert.ok(!(await text()).includes(secret))
  await shot('海图书签')
  await tap('去自建岛「拾光岛」')
  if(flat){
   await panel('chartPage');assert.match(await text(),/留有项目书签/);await tap(/潮汐书屋/)
  }else{
   await q('#view[data-coast=live]').waitFor()
   const venue=q('#labels').getByRole('button',{name:/潮汐书屋/})
   await venue.waitFor()
   assert.equal(await venue.getAttribute('aria-description'),'留有项目书签')
   await shot('到书屋')
   await press(venue)
  }
  await panel('seaside')
  await press(q('.deskEntry'));await panel('desk')
  assert.ok((await text()).includes(secret))
  assert.ok((await text()).includes(first))
  assert.match(await text(),/另有第 2 稿/)
  assert.ok(!(await text()).includes(revision))
  assert.equal(state().continuity.bookmarks[0].n,1)
  await shot('原稿')
  stage='带着原稿继续聊'
  assert.equal(turns.length,0)
  await tap('一起聊这一稿');await q('#talkInput').waitFor()
  await talk('沿用这份原稿写一句可以直接念的开场白')
  const save=q('#conversation').getByRole('button',{name:'留在项目里'})
  await save.waitFor()
  assert.ok(turns.some(prompt=>prompt.includes(first)))
  assert.ok(!turns.concat(prompts).some(prompt=>prompt.includes(secret)||prompt.includes(revision)))
  assert.equal(state().jobs.length,1)
  await shot('接着聊')
  await press(save);await panel('deskPick');await tap(/一节关于潮汐/);await panel('deskSave')
  await tap('确认收稿并留书签');await panel('desk')
  assert.equal(state().jobs.length,2)
  assert.equal(state().projects[0].tasks.length,2)
  assert.equal(current().versions.length,2)
  assert.notEqual(state().continuity.bookmarks[0].jobId,id)
  assert.ok((await text()).includes(paid))
  assert.equal(writes.filter(p=>p==='/api/island-keep').length,1)
  assert.equal(writes.filter(p=>p==='/api/continuity').length,3)
  assert.equal(writes.filter(p=>p==='/api/island-talk').length,1)
  assert.equal(state().memories.length,0)
  stage='同一稿放在四处，按项目名选回原件'
  await page.close()
  for(const seq of [1,2,3,4]){
   const projectId=post('project',{action:'create',name:'观海小组'+seq,goal:'观察自然',lead:'fande',team:['fande'],due:''}).id
   post('continuity',continuityRequest(state(),'bookmark',{projectId,jobId:id,n:1,question:secret,attach:true}))
  }
  await arrive()
  const count=turns.length
  await click('talk');await talk('找回观海小组那一稿')
  await q('.talk-reply').filter({hasText:'4 份书签'}).waitFor()
  assert.equal(await q('.talk-work').count(),3)
  await press(q('#conversation').getByRole('button',{name:'看全部匹配'}))
  await panel('bookmarks')
  assert.equal(await btn(/观海小组/).count(),4)
  assert.ok(!(await text()).includes(secret))
  await tap(/观海小组1/);await panel('desk')
  assert.ok((await text()).includes(first))
  assert.equal(turns.length,count)
  stage='建议只试建，不带走私有内容'
  await page.close()
  const team=['hermes','fande'],name='只有我看得到的备课笔记'
  const p=post('project',{action:'create',name,goal:'备课资料',lead:'hermes',team,due:''}).id
  for(const i of [1,2]){
   const next={type:'task',provider:'local',skill:'notes',owner:'hermes',team,projectId:p,
    projectUpdated:state().projects.find(t=>t.id===p).updated,title:'非公开笔记'+i,goal:'梳理待办',
    context:'决定把乐园观察记录留在桌上。\n待办 整理第'+i+'节课。'}
   const id=post('submit',next).id
   await until(()=>state().jobs.find(j=>j.id===id)?.status==='ready','本机工具没交稿')
   post('decision',{id,n:1,action:'accepted',note:'核对过记录'})
  }
  const coast=structuredClone(state().atlas)
  const initial=turns.length,marker=structuredClone(state().continuity)
  await arrive()
  await click('more');await tap(/项目书签/);await panel('bookmarks')
  await tap(/只有我看得到/);await panel('desk')
  assert.match(await text(),/已采纳 2 份委托/)
  await tap(/试画一间书屋/)
  await q('#talkInput').waitFor()
  assert.equal(await q('#talkInput').inputValue(),'在海边建一座小岛，中间有一间书屋。')
  assert.equal(turns.length,initial)
  assert.deepEqual(state().atlas,coast)
  sketch=true
  await click('sendTalk')
  if(flat)await panel('chartPage')
  else await q('#view[data-coast=try]').waitFor()
  assert.equal(turns.length,initial+2)
  for(const prompt of turns.slice(initial)){
   for(const word of [name,'非公开笔记','乐园观察记录',secret,first,paid,course])assert.ok(!prompt.includes(word),word+' 进入造岛请求')
  }
  assert.deepEqual(state().atlas,coast)
  assert.deepEqual(state().continuity,marker)
  assert.equal(writes.filter(p=>p==='/api/island-approve').length,0)
  await shot('试画')
  stage='临时见面，保留小队'
  await page.close()
  sketch=false
  const guest=post('guest',{name:'阿榆',role:'课堂观察',goal:'记录一次独立提问'}).id
  const assignment=async title=>{
   const data={type:'task',skill:'write',owner:guest,team:[guest],title,goal:'写一条可以看到的观察',provider:'qwen'}
   const id=post('submit',{...data,confirmation:post('preview',data).key}).id
   await until(()=>state().jobs.find(j=>j.id===id)?.status==='ready','未交回岗位任务')
   return id
  }
  const trial=await assignment('一条试岗观察')
  post('decision',{id:trial,n:1,action:'accepted',note:'合成测试已核对'})
  post('guest',{id:guest,action:'activate',job:trial,n:1})
  await assignment('孩子们自己提出的问题')
  post('project',{action:'create',name:'海边观察组',goal:'学会提出自己的问题',lead:'fande',team:['fande',guest],due:''})
  post('settings',{values:{team:['claude']}})
  const before=structuredClone(state().jobs),nCalls=turns.length+prompts.length
  await arrive()
  await click('talk');await talk('我想找阿榆')
  await q('.talk-work').waitFor()
  assert.ok((await q('.talk-work').innerText()).includes('孩子们自己提出的问题'))
  const invite=q('#conversation').getByRole('button',{name:'约到广场'})
  if(flat){
   assert.equal(await invite.count(),0)
   await press(q('#conversation').getByRole('button',{name:'工作与签收'}));await panel('onDuty')
   assert.ok((await text()).includes('课堂观察'))
   await tap('认识这个岗位');await panel('resident')
   assert.match(await text(),/文字岗位 · 已转正/)
  }else{
   await press(invite)
   const sign=q('[data-plaza-guest="'+guest+'"]')
   const goodbye=q('#interaction').getByRole('button',{name:'道别'})
   await sign.waitFor()
   assert.match(await sign.getAttribute('aria-label'),/阿榆.*交付/)
   assert.ok(await sign.locator('bdi').evaluate(el=>el.scrollWidth<=el.clientWidth),'伙伴名字被状态挤掉')
   assert.equal(await sign.locator('span').innerText(),'交付')
   const fresh=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/state')
   post('settings',{values:{time:'night'}})
   await fresh
   await wait(460)
   assert.ok(await sign.isVisible(),'刷新时临时来客消失')
   await shot('广场来客')
   await press(sign);await panel('resident')
   await tap(/手头的事/);await panel('onDuty')
   assert.match(await text(),/孩子们自己提出的问题/)
   await click('close');await press(goodbye);await sign.waitFor({state:'detached'})
   await click('more');await tap(/项目书签/);await panel('bookmarks')
   await tap(/海边观察组/);await panel('desk')
   await tap(/谁在做这个项目/);await panel('activity')
   await tap('约项目组到广场')
   await sign.waitFor()
   const meet=q('#interaction').getByRole('button',{name:'开始圆桌'})
   await meet.waitFor();await wait(640)
   await shot('临时项目组')
   await press(meet);await panel('meet')
   assert.match(await text(),/阿榆/)
   await click('close')
   stage='广场口信预览'
   // A width/height assignment clears the WebGL buffer. It may not end
   // that callback without a draw, even at the reduced-motion frame rate.
   await page.evaluate(()=>{
    const canvas=document.getElementById('scene'),gl=canvas.getContext('webgl2')
    const report=window.resizeReport={resizes:0,blank:0}
    let cleared=false
    for(const name of ['width','height']){
     const descriptor=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,name)
     Object.defineProperty(canvas,name,{...descriptor,set(x){
      descriptor.set.call(canvas,x)
      if(cleared)return
      cleared=true;report.resizes++
      queueMicrotask(()=>{if(cleared)report.blank++;cleared=false})
     }})
    }
    for(const method of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
     const draw=gl[method].bind(gl)
     gl[method]=(...args)=>{cleared=false;return draw(...args)}
    }
   })
   const tell=q('#interaction').getByRole('button',{name:'当面交代'})
   const greeting='给孩子们上自然课。请范德写一句开场白，再请阿榆列一条观察标准。'
   for(const [width,height] of [[320,568],[568,320],[1280,800]]){
    await page.setViewportSize({width,height})
    await tell.waitFor();await wait(220)
    const visible=await tell.evaluate(el=>{
     const rect=el.getBoundingClientRect()
     return rect.left>=0&&rect.top>=0&&rect.right<=innerWidth&&rect.bottom<=innerHeight
    })
    assert.ok(visible,'广场入口超出屏幕')
    await press(tell);await panel('plazaBrief')
    const field=q('#sheet textarea').first()
    if(width===320){
     assert.deepEqual(await q('.plazaName small').allTextContents(),['1','2'])
     await tap('点名阿榆')
     assert.equal(await field.inputValue(),'@阿榆：')
     await field.fill('背一节自然课请范得写依据开场白，再请阿鱼列一条观察标准。')
     await tap('看分工');await q('.plazaIssue').filter({hasText:'没对上在场的名字'}).waitFor()
     await field.fill('范德写一句开场白')
     await tap('看分工');await q('.plazaIssue').filter({hasText:'还没说到阿榆'}).waitFor()
     assert.equal(writes.filter(p=>p==='/api/preview').length,0)
     await field.fill(greeting)
    }
    assert.equal(await field.inputValue(),greeting)
    await shot('当面交代'+width)
    await tap('看分工');await panel('preview')
    await shot('分工'+width)
    for(const detail of await q('#sheet .plazaPart summary').all())await press(detail)
    const parts=await q('#sheet .plazaPart .copy').allInnerTexts()
    assert.equal(parts.length,2)
    assert.ok(parts[0].includes('开场白')&&!parts[0].includes('观察标准'))
    assert.ok(parts[1].includes('观察标准')&&!parts[1].includes('开场白'))
    assert.ok(parts.every(x=>x.includes('给孩子们上自然课')&&!x.includes('海边观察组')&&!x.includes(secret)))
    await tap('返回修改');await panel('plazaBrief')
    assert.equal(await field.inputValue(),greeting)
    await click('close')
   }
   await press(tell);await panel('plazaBrief')
   await q('.plazaLetter textarea').fill('请第一位写好开场白，再请第二位列出观察标准。')
   await tap('看分工');await panel('preview')
   assert.deepEqual(await q('.plazaPart .plazaText').allTextContents(),['写好开场白','列出观察标准。'])
   await click('close')
   assert.equal(writes.filter(p=>p==='/api/preview').length,4)
   const report=await page.evaluate(()=>window.resizeReport)
   console.log('画布尺寸变化和未重画次数',report)
   assert.ok(report.resizes>=2)
   assert.equal(report.blank,0,'不得先清空画布，留到下一帧再画')
   await press(goodbye);await sign.waitFor({state:'detached'})
  }
  assert.deepEqual(state().settings.team,['claude'])
  assert.deepEqual(state().jobs,before)
  assert.equal(turns.length+prompts.length,nCalls)
  assert.deepEqual(errors,[])
 }catch(e){
  await shot('出错').catch(()=>{})
  const visible=page&&!page.isClosed()?await page.locator('body').innerText({timeout:800}).catch(()=>''):''
  console.error(title,stage,errors,visible.slice(-420),e.message.slice(0,580))
  failures.push(title+' '+stage+' '+e.stack.split('\n').find(x=>x.includes('life-ui.mjs')))
 }finally{
  begin()
  await context?.close()
  await app?.close()
  await rm(folder,{recursive:true,force:true})
 }
 console.log(client,title,stage)
}
try{
 await visit(false)
 await visit(true)
 await visit(true,true)
 assert.deepEqual(failures,[])
 console.log('通过 · 工作与签收、离开后交付、原稿随行、收稿一次、无模型查询和不泄露内容的试建建议')
}finally{await browser.close()}
