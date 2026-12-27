const $=s=>document.querySelector(s),el=(tag,t)=>{const n=document.createElement(tag);n.textContent=t;return n}
const [phase,state,priority]=document.querySelectorAll('select'),search=$('input')
function options(sel,all,names){sel.add(new Option(all,''));names.forEach(n=>sel.add(new Option(n,n)));sel.onchange=paint}
options(phase,'全部阶段',data.phases.map(a=>a[0]));options(state,'全部进度',data.counts.map(a=>a[0]));options(priority,'优先级',['P0','P1','P2'])
search.oninput=paint
$('#clear').onclick=()=>{phase.value=state.value=priority.value=search.value='';paint()}
for(let [k,n] of data.counts){let b=el('button',k+'　'+n);b.onclick=()=>{state.value=k;paint()};$('#counts').append(b)}
for(let [a,b,c] of data.metrics){let p=el('p',b+'。'+c);p.prepend(el('b',a+'　'));$('#metrics').append(p)}
function paint(){
 const q=search.value.trim().toLowerCase(),rows=data.items.filter(a=>(!q||Object.values(a).join(' ').toLowerCase().includes(q))&&(!phase.value||phase.value===data.phases[a.phase][0])&&(!state.value||state.value===a.state)&&(!priority.value||priority.value===a.priority))
 $('#found').textContent='当前显示 '+rows.length+' / '+data.items.length+' 项'
 const wrap=$('#tasks');wrap.replaceChildren()
 data.phases.forEach(([name,date,goal],i)=>{
  const items=rows.filter(x=>x.phase===i)
  if(!items.length)return
  wrap.append(el('h2',name+'　'+date),el('p',goal))
  for(let a of items){
   let line=el('article',''),status=el('em',a.state)
   if(a.state==='已验证')status.className='done'
   line.append(status,el('h3',a.id+'　'+a.name),el('small',[a.area,a.priority,a.owner+'负责','前置 '+a.requires].join('　/　')))
   for(let [k,v] of [['做法',a.action],['验收',a.goal]]){let p=el('p',v);p.prepend(el('b',k));line.append(p)}
   if(a.proof)line.append(el('aside',a.proof));wrap.append(line)
  }
 })
}
paint()
