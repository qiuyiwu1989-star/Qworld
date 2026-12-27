const $=s=>document.querySelector(s),el=(tag,t)=>{const n=document.createElement(tag);n.textContent=t;return n}
const [phase,state,priority,area]=document.querySelectorAll('select'),search=$('input')
function options(sel,all,names){sel.add(new Option(all,''));names.forEach(n=>sel.add(new Option(n,n)));sel.onchange=paint}
options(phase,'全部阶段',data.phases.map(a=>a[0]));options(state,'全部进度',data.counts.map(a=>a[0]));options(priority,'优先级',['P0','P1','P2'])
options(area,'全部方向',[...new Set(data.items.map(x=>x.area))])
for(let [day,date,name,action,goal] of data.weekly){
 const wrap=el('article','')
 wrap.append(el('h3',day+'　'+date+'　'+name),el('p',action),el('aside',goal))
 $('#week').append(wrap)
}
search.oninput=paint
$('#clear').onclick=()=>{phase.value=state.value=priority.value=area.value=search.value='';paint()}
const clean=()=>{phase.value=state.value=priority.value=area.value=search.value=''}
function filter(picker,key){
 clean();picker.value=key;paint()
 $('#found').scrollIntoView({block:'start'})
}
for(let [k,n] of data.counts){
 const b=el('button',k+'　'+n)
 if(!n)b.className='absent'
 b.dataset.state=k
 b.onclick=()=>filter(state,k)
 $('#counts').append(b)
}
const phases=$('#route')
for(const [i,[name,date,goal]] of data.phases.entries()){
 const tasks=data.items.filter(t=>t.phase===i)
 const done=tasks.filter(t=>t.state==='已验证').length
 const node=el('button','')
 node.title=goal
 node.setAttribute('aria-label',name+'　'+date+' 已验证 '+done+' / '+tasks.length)
 const bars=el('div','')
 for(const item of tasks){
  const dot=el('i','');dot.dataset.state=item.state;bars.append(dot)
 }
 node.append(el('small',date),el('strong',name.split(' · ').at(1)),bars,el('span',done+' / '+tasks.length+' 已验证'))
 node.dataset.phase=name
 node.onclick=()=>filter(phase,name)
 phases.append(node)
}
const pending=data.items.filter(t=>t.state!=='已验证')
for(const task of pending){
 const node=el('div',''),ref=el('a',task.id+'　'+task.name+'　↗')
 ref.href='#task-'+task.id
 node.append(ref,el('small',task.state),el('p',task.entry))
 $('#needs').append(node)
}
const target=hash=>{
 if(!/^#task-\d\d$/.test(hash))return
 if(!$(hash)){clean();paint()}
 const task=$(hash)
 if(task){task.tabIndex=-1;task.focus({preventScroll:true});task.scrollIntoView({block:'start'})}
}
document.addEventListener('click',e=>{
 const link=e.target.closest('a[href^="#task-"]')
 if(link)target(link.hash)
 if(e.target.closest('a[href="#next"]'))$('#next').open=true
})
addEventListener('hashchange',()=>target(location.hash))
for(let [a,b,c] of data.metrics){let p=el('p',b+'。'+c);p.prepend(el('b',a+'　'));$('#metrics').append(p)}
function paint(){
 const q=search.value.trim().toLowerCase(),rows=data.items.filter(a=>(!q||Object.values(a).join(' ').toLowerCase().includes(q))&&(!phase.value||phase.value===data.phases[a.phase][0])&&(!state.value||state.value===a.state)&&(!area.value||area.value===a.area)&&(!priority.value||priority.value===a.priority))
 $('#found').textContent='当前显示 '+rows.length+' / '+data.items.length+' 项'
 for(const b of document.querySelectorAll('#counts button'))b.setAttribute('aria-pressed',b.dataset.state===state.value)
 for(const b of document.querySelectorAll('#route button'))b.setAttribute('aria-pressed',b.dataset.phase===phase.value)
 const wrap=$('#tasks');wrap.replaceChildren()
 if(!rows.length){
  const retry=el('button','清除筛选')
  retry.onclick=()=>{clean();paint()}
  wrap.append(el('p','没有符合当前条件的任务。'),retry)
 }
 data.phases.forEach(([name,date,goal],i)=>{
  const items=rows.filter(x=>x.phase===i)
  if(!items.length)return
  wrap.append(el('h2',name+'　'+date),el('p',goal))
  for(let a of items){
   let line=el('article',''),status=el('em',a.state)
   if(a.state==='已验证')status.className='done'
   const meta=el('small',[a.area,a.priority,a.owner+'负责'].join('　/　'))
   if(a.requires!=='—'){
    meta.append('　/　前置 ')
    for(const id of a.requires.split('、')){
     const ref=el('a',id)
     ref.href='#task-'+id;ref.title=data.items[Number(id)-1].name
     meta.append(ref,' ')
    }
   }
   line.append(status,el('h3',a.id+'　'+a.name),meta)
   for(let [k,v] of [['做法',a.action],['验收',a.goal]]){let p=el('p',v);p.prepend(el('b',k));line.append(p)}
   const path=el('p',a.entry);path.prepend(el('b','试用'))
   const proof=el('aside',a.proof);proof.prepend(el('strong','进展　'))
   line.id='task-'+a.id;line.append(path,proof);wrap.append(line)
  }
 })
}
paint()
if(location.hash==='#next')$('#next').open=true
requestAnimationFrame(()=>target(location.hash))
