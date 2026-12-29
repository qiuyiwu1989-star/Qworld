const $=s=>document.querySelector(s),el=(tag,t)=>{const n=document.createElement(tag);n.textContent=t;return n}
const [phase,state,priority,area]=document.querySelectorAll('select'),search=$('input')
const tracks=[data,data.qworld],links=[...document.querySelectorAll('#tracks a')]
const tasks=new Map(tracks.flatMap(track=>track.items.map(item=>[item.id,{item,track}])))
let current
function options(sel,all,names){
 sel.replaceChildren(new Option(all,''))
 for(const name of names)sel.add(new Option(name,name))
 sel.onchange=paint
}
for(const [id,name,tryIt,rule] of data.fieldwork){
 const wrap=el('article','')
 wrap.append(el('h3',id+'　'+name),el('p',tryIt),el('aside',rule))
 $('#fieldwork').append(wrap)
}
for(const [day,date,name,action,goal] of data.weekly){
 const wrap=el('article','')
 wrap.append(el('h3',day+'　'+date+'　'+name),el('p',action),el('aside',goal))
 $('#week').append(wrap)
}
for(const [i,track] of tracks.entries()){
 const done=track.items.filter(t=>t.state==='已验证').length
 links[i].querySelector('span').textContent=track.items.length+' 项 · 已验证 '+done+' 项'
}
const clean=()=>{phase.value=state.value=priority.value=area.value=search.value=''}
search.oninput=paint
$('#clear').onclick=()=>{clean();paint()}
function filter(picker,key){
 clean();picker.value=key;paint()
 $('#found').scrollIntoView({block:'start'})
}
function choose(track){
 current=track
 const engine=track===data.qworld
 for(const [i,a] of links.entries()){
  if(track===tracks[i])a.setAttribute('aria-current','true')
  else a.removeAttribute('aria-current')
 }
 $('#stamp').textContent='懿世界 Qworld　/　'+(engine?'造岛':'协作')+'　　'+track.time+' · 北京时间'
 $('#intro').textContent=engine?track.overview:'从风铃岛和三座邻岛出发。先和一位伙伴做成一件事，再让整个小队学会接力。'
 $('.start').href=engine?'#task-Q01':'#task-06'
 $('.start').textContent=engine?'看看怎样扩建　↗':'从第一份委托开始　↗'
 $('.summary b').textContent=track.items.length+(engine?' 项引擎任务':' 项建设任务')
 $('.summary a').href=engine?'#qworld-next':'#next'
 $('nav a').href=engine?'#qworld-metrics':'#metrics'
 $('#week').hidden=engine
 $('#rules span').textContent=track.gates
 $('#next').open=false
 options(phase,'全部阶段',track.phases.map(a=>a[0]))
 options(state,'全部进度',track.counts.map(a=>a[0]))
 options(priority,'优先级',['P0','P1','P2'])
 options(area,'全部方向',[...new Set(track.items.map(x=>x.area))])
 const counts=$('#counts'),phases=$('#route'),needs=$('#needs'),metrics=$('#metrics')
 counts.replaceChildren();phases.replaceChildren();needs.replaceChildren()
 phases.classList.toggle('qworld',engine)
 for(const [k,n] of track.counts){
  const b=el('button',k+'　'+n)
  if(!n)b.className='absent'
  b.dataset.state=k
  b.onclick=()=>filter(state,k)
  counts.append(b)
 }
 for(const [i,[name,date,goal]] of track.phases.entries()){
  const items=track.items.filter(t=>t.phase===i)
  const done=items.filter(t=>t.state==='已验证').length
  const node=el('button','')
  node.title=goal
  node.setAttribute('aria-label',name+'　'+date+' 已验证 '+done+' / '+items.length)
  const bars=el('div','')
  for(const item of items){
   const dot=el('i','');dot.dataset.state=item.state;bars.append(dot)
  }
  node.append(el('small',date),el('strong',name.split(' · ').at(1)),bars,el('span',done+' / '+items.length+' 已验证'))
  node.dataset.phase=name
  node.onclick=()=>filter(phase,name)
  phases.append(node)
 }
 for(const task of track.items.filter(t=>t.state!=='已验证')){
  const node=el('div',''),ref=el('a',task.id+'　'+task.name+'　↗')
  ref.href='#task-'+task.id
  node.append(ref,el('small',task.state),el('p',task.entry))
  needs.append(node)
 }
 if(!needs.childElementCount)needs.append(el('p','这条路线的开发验收已完成。'))
 metrics.replaceChildren(el('h2',engine?'世界生成引擎验收口径':'怎么衡量成长'))
 for(const [a,b,c] of track.metrics){const p=el('p',b+'。'+c);p.prepend(el('b',a+'　'));metrics.append(p)}
 clean();paint()
}
function paint(){
 const query=search.value.trim().toLowerCase()
 const q=current===data.qworld&&['qworld','世界生成引擎'].includes(query)?'':query
 const rows=current.items.filter(a=>(!q||Object.values(a).join(' ').toLowerCase().includes(q))&&
  (!phase.value||phase.value===current.phases[a.phase][0])&&(!state.value||state.value===a.state)&&
  (!area.value||area.value===a.area)&&(!priority.value||priority.value===a.priority))
 $('#found').textContent='当前显示 '+rows.length+' / '+current.items.length+' 项'
 for(const b of document.querySelectorAll('#counts button'))b.setAttribute('aria-pressed',b.dataset.state===state.value)
 for(const b of document.querySelectorAll('#route button'))b.setAttribute('aria-pressed',b.dataset.phase===phase.value)
 const wrap=$('#tasks');wrap.replaceChildren()
 if(!rows.length){
  const retry=el('button','清除筛选')
  retry.onclick=()=>{clean();paint()}
  wrap.append(el('p','没有符合当前条件的任务。'),retry)
  const other=tasks.get(q.toUpperCase())
  if(other&&other.track!==current){
   const ref=el('a',other.item.id+' · '+other.item.name+'　↗')
   ref.href='#task-'+other.item.id
   wrap.append(ref)
  }else if(current===data&&['qworld','世界生成引擎'].includes(q)){
   const ref=el('a','查看造岛计划　↗')
   ref.href='#qworld';wrap.append(ref)
  }
 }
 current.phases.forEach(([name,date,goal],i)=>{
  const items=rows.filter(x=>x.phase===i)
  if(!items.length)return
  wrap.append(el('h2',name+'　'+date),el('p',goal))
  for(const a of items){
   const line=el('article',''),status=el('em',a.state)
   if(a.state==='已验证')status.className='done'
   const meta=el('small',[a.area,a.priority,a.owner+'负责'].join('　/　'))
   if(a.requires!=='—'){
    meta.append('　/　前置 ')
    for(const id of a.requires.split('、')){
     const ref=el('a',id)
     ref.href='#task-'+id;ref.title=tasks.get(id).item.name
     meta.append(ref,' ')
    }
   }
   line.append(status,el('h3',a.id+'　'+a.name),meta)
   for(const [k,v] of [['做法',a.action],['验收',a.goal]]){const p=el('p',v);p.prepend(el('b',k));line.append(p)}
   const path=el('p',a.entry);path.prepend(el('b','试用'))
   const proof=el('aside',a.proof);proof.prepend(el('strong','进展　'))
   line.id='task-'+a.id;line.append(path,proof);wrap.append(line)
  }
 })
}
// A shared link must reopen the right track even from a filtered view. Only
// navigate to known IDs, never interpret an arbitrary URL as a CSS selector.
function target(hash){
 const task=hash.startsWith('#task-')&&tasks.get(hash.slice(6))
 const engine=['#qworld','#qworld-next','#qworld-metrics'].includes(hash)
 const track=task?task.track:engine?data.qworld:data
 if(current!==track)choose(track)
 if(task){
  if(!document.getElementById('task-'+task.item.id)){clean();paint()}
  const item=document.getElementById('task-'+task.item.id)
  item.tabIndex=-1;item.focus({preventScroll:true});item.scrollIntoView({block:'start'})
 }else if(hash==='#original'||hash==='#qworld'){
  links[Number(engine)].focus({preventScroll:true})
  $('#tracks').scrollIntoView({block:'start'})
 }else if(hash==='#next'||hash==='#qworld-next'){
  $('#next').open=true
  $('#next').scrollIntoView({block:'start'})
 }else if(hash==='#metrics'||hash==='#qworld-metrics')$('#metrics').scrollIntoView({block:'start'})
}
document.addEventListener('click',e=>{
 const link=e.target.closest('a[href^="#"]')
 if(link&&link.hash===location.hash){e.preventDefault();target(link.hash)}
})
addEventListener('hashchange',()=>target(location.hash))
target(location.hash)
