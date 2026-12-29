// Offline WebGL regression. No server, storage, models, jobs or personal data.
// BROWSER=webkit or chromium. QWORLD_PREVIEW=1 keeps disposable scene images.
import {strict as assert} from 'node:assert'
import {build} from 'esbuild'
import {chromium,webkit} from 'playwright-core'
import {fileURLToPath} from 'node:url'
import {mkdtemp,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {kinds,stackable} from '../Qworld/schema.js'
import {slots,regions,projectRegion} from '../Qworld/regions.js'

const root=fileURLToPath(new URL('../',import.meta.url))
const engine=process.env.BROWSER==='webkit'?webkit:chromium
const source=`
import {WebGLRenderer,Vector3} from 'three'
import {createVoyage} from './src/voyage/voyage.js'
import {welcomeHosts} from './src/world/harbour-hosts.js'
import {survey} from './Qworld/terrain.js'

const canvas=document.querySelector('canvas')
const renderer=new WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true})
let scene,camera,time=0,hit
const world=createVoyage({canvas,renderer:{render(s,c){scene=s;camera=c;renderer.render(s,c)}},onAction:id=>hit=id})
canvas.addEventListener('pointerup',e=>{
  hit=null
  world.pick(e.clientX,e.clientY)
})
const memory=()=>({...renderer.info.memory,programs:renderer.info.programs.length})
function point(x,y,z){
  const p=new Vector3(x,y,z).project(camera)
  return {x:(1+p.x)*innerWidth/2,y:(1-p.y)*innerHeight/2}
}
function draw(island){
  const ok=scene?world.update({island}):world.enter('frontier',{island,welcomeHosts,preview:true})
  if(!ok)throw Error('无法载入样本')
  renderer.setSize(innerWidth,innerHeight,false)
  world.resize()
  world.tick(time+=.125,.125)
  const layout=survey(island).layout
  const hosts=scene.children.filter(m=>m.userData.host).map(o=>({
    id:o.userData.action,person:o.userData.host,...point(o.position.x,o.position.y+.84,o.position.z)
  }))
  const houses=layout.map(p=>({id:p.id,...point(p.x,.61,p.z)}))
  const geometry=Object.fromEntries(layout.map(l=>[l.id,[]]))
  const built=[]
  scene.traverse(m=>{
    if(m.userData.venueId)built.push(m.userData.venueId)
    const a=m.userData.action
    if(m.isMesh&&geometry[a])geometry[a].push(m.geometry.uuid)
  })
  for(const ids of Object.values(geometry))ids.sort()
  return {scene:scene.uuid,coast:scene.getObjectByName('环岛浅滩').geometry.uuid,
    pins:world.spots(),hosts,houses,built:built.sort(),geometry,memory:memory(),
    triangles:renderer.info.render.triangles,calls:renderer.info.render.calls}
}
window.test={draw,hit(){const a=hit;hit=null;return a},leave(){
  world.leave()
  if(world.spots().length||world.pick(30,30))throw Error('离岸后仍能点到旧场所')
  scene=null
  return memory()
},finish(){world.dispose();renderer.dispose()}}
`
const js=(await build({stdin:{contents:source,resolveDir:root},bundle:true,write:false,minify:true})).outputFiles[0].text
const browser=await engine.launch(engine===webkit?{}:{
  executablePath:process.env.CHROMIUM_PATH||undefined,
  args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']
})
const names=['木棉小屋','潮声书屋','海螺小馆','橘子画室','风车工坊','新月灯塔','四季花园','小剧场','云海天文台']
const colors=['coral','blue','honey','mint','rose','coral','honey','mint','violet']
const sample={id:'isolated',seed:4317,biome:'blossom',details:['flowers','lights','bunting','fireflies'],
  plots:slots.map((slot,i)=>({slot,name:names[i],kind:kinds[i],host:['fande','claude','kimi-code'][i%3],
    color:colors[i],action:'meet',venueId:'private-test-'+i,...(stackable.includes(kinds[i])?{levels:3}:{})}))}
try{
  const page=await browser.newPage({viewport:{width:1180,height:740},hasTouch:true,deviceScaleFactor:1})
  await page.context().setOffline(true)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,175))})
  await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}canvas{display:block;touch-action:none}</style><canvas></canvas>')
  await page.addScriptTag({content:js})
  let out
  if(process.env.QWORLD_PREVIEW==='1'){
    await mkdir(join(root,'local'),{recursive:true})
    out=await mkdtemp(join(root,'local','qworld-'+engine.name()+'-'))
    console.log(out)
  }
  const capture=name=>out?page.screenshot({path:join(out,name+'.png')}):undefined
  const draw=data=>page.evaluate(island=>window.test.draw(island),data)
  async function tap(p){
    const {width,height}=page.viewportSize()
    assert.ok(p.x>=0&&p.x<width&&p.y>=0&&p.y<height,p.id+' 越出镜头')
    if(width<=640)await page.touchscreen.tap(p.x,p.y)
    else await page.mouse.click(p.x,p.y)
    assert.equal(await page.evaluate(()=>window.test.hit()),p.id)
  }
  let released
  const counts=new Map()
  for(const [i,[width,height]] of [[1180,740],[320,568],[568,320]].entries()){
    await page.setViewportSize({width,height})
    for(const region of regions){
      const here=projectRegion(sample,region)
      const active=await draw(here)
      assert.deepEqual(active.built,here.plots.map(p=>p.venueId).sort())
      assert.deepEqual(active.pins.map(p=>p.title),here.plots.map(p=>p.name))
      assert.equal(active.hosts.length,3)
      assert.ok(active.calls>0&&active.triangles>100)
      if(!i)counts.set(region,active.memory)
      else assert.deepEqual(active.memory,counts.get(region),region+' 的资源数量发生漂移')
      for(const p of [...active.pins,...active.houses,...active.hosts])await tap(p)
      await capture(region+'-'+width)
      if(region!=='main')continue
      const library=here.plots[1]
      const extra=structuredClone(here)
      extra.plots[1].name='新招牌'
      extra.plots[1].action='library'
      const title=await draw(extra)
      assert.equal(title.pins[1].title,'新招牌')
      assert.deepEqual(title.geometry,active.geometry)
      assert.deepEqual(title.memory,active.memory)
      await tap(title.pins[1])
      extra.plots[1].host='hermes'
      const swap=await draw(extra)
      assert.deepEqual(swap.geometry,active.geometry)
      assert.deepEqual(swap.memory,active.memory)
      assert.ok(!swap.hosts.some(h=>h.person===library.host))
      const greeter=swap.hosts.find(h=>h.id==='host:center')
      assert.equal(greeter.person,'hermes')
      await tap(greeter)
      extra.plots[1].venueId='private-test-replacement'
      const rebuilt=await draw(extra)
      assert.ok(rebuilt.built.includes(extra.plots[1].venueId))
      assert.ok(!rebuilt.built.includes(library.venueId))
      assert.notDeepEqual(rebuilt.geometry['plot:center'],swap.geometry['plot:center'])
      for(const k of ['plot:left','plot:right'])assert.deepEqual(rebuilt.geometry[k],swap.geometry[k])
      assert.deepEqual(rebuilt.memory,active.memory)
      await tap(rebuilt.houses[1])
      for(const levels of [1,2,3]){
        if(levels===1)delete library.levels
        else library.levels=levels
        const taller=await draw(here)
        assert.equal(taller.scene,active.scene)
        assert.equal(taller.coast,active.coast)
        assert.deepEqual(taller.geometry['plot:left'],active.geometry['plot:left'])
        assert.deepEqual(taller.geometry['plot:right'],active.geometry['plot:right'])
        assert.notDeepEqual(taller.geometry['plot:center'],active.geometry['plot:center'])
        assert.deepEqual(taller.memory,active.memory)
        if(levels<3)assert.ok(taller.pins[1].y>active.pins[1].y)
        else assert.equal(taller.pins[1].y,active.pins[1].y)
        await tap(taller.houses[1])
        if(!i)await capture('library-'+levels)
      }
    }
    const done=await page.evaluate(()=>window.test.leave())
    if(!released)released=done
    else assert.deepEqual(done,released)
    assert.ok(done.geometries<=3&&done.textures<=2,JSON.stringify(done))
  }
  await page.evaluate(()=>window.test.finish())
  assert.deepEqual(errors,[])
  console.log('Qworld',engine.name(),'满载三区，桌面、窄屏与横屏，实物、接待人、楼层及资源复验通过',
    JSON.stringify({active:Object.fromEntries(counts),released}))
}finally{await browser.close()}
