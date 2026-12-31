import test from 'node:test'
import assert from 'node:assert/strict'
import {roster} from '../src/shared/catalog.js'
import {activityIndex,activitySummary,isWorkJob,islandQuestion} from '../src/shared/presence.js'
import {savedPages} from '../src/shared/saved-pages.js'

test('找回原稿只搜项目、当时稿名、经手人和当前场所，重名不擅自选择',()=>{
 const projects=['a','b'].map(id=>({id,name:'看潮水',status:id==='a'?'open':'archived',tasks:[id]}))
 const s={projects,guests:[],jobs:projects.map(({id})=>({id,type:'task',team:['fande','hermes'],versions:[
  {n:1,status:'changes',brief:{title:'海边课堂'},output:'原稿私文',steps:[{actor:'fande',tool:'本机千问',output:'答复'}]},
  {n:2,status:'ready',brief:{title:'新名字'},steps:[]}]})),
  continuity:{bookmarks:projects.map(({id},i)=>({jobId:id,projectId:id,n:1,updated:i,question:'私人疑问'})),
   links:[{venueId:'v',projectId:'a'}]},
  atlas:{islands:[{id:'isle',name:'拾光岛',plots:[{name:'潮汐书屋',slot:'center',venueId:'v'}]}]}}
 const ask=text=>islandQuestion(text,activityIndex(s))
 for(const phrase of ['找回潮汐书屋那一稿','接着看范德那份稿子','打开看潮水的书签','继续写海边课堂那一稿']){
  const q=ask(phrase)
  assert.equal(q.kind,'saved')
  const result=savedPages(s,q.term)
  assert.deepEqual(result.rows.map(r=>r.id),phrase.includes('潮汐书屋')?['a']:['b','a'])
  assert.ok(result.rows.every(r=>r.n===1))
  assert.doesNotMatch(JSON.stringify(result),/私人疑问|原稿私文|答复/)
 }
 for(const term of ['私人疑问','原稿私文','新名字','小邱'])assert.equal(savedPages(s,term).rows.length,0)
 for(const phrase of ['继续','继续写一份稿子','继续写这一稿','请范德写一稿','把这一稿发给他们'])assert.equal(ask(phrase),null)
 s.continuity.links=[]
 assert.equal(savedPages(s,'潮汐书屋').rows.length,0)
 s.continuity.bookmarks=[]
 assert.equal(savedPages(s,'范德').rows.length,0)
})

const crew=['fande','claude','hermes']
const job=(id,status,change={})=>({id,title:'工作'+id,owner:'fande',team:crew,provider:'qwen',updated:1,type:'task',status,
 versions:[{n:1,actor:'claude',steps:[{actor:'fande',tool:'本机千问',at:1,output:'不公开的研究内容'}]}],...change})
const sample=()=>({guests:[{id:'u1',name:'阿榆',role:'校对',status:'active'},{id:'u2',name:'阿舟',role:'技术',status:'trial'},{id:'u3',name:'阿林',role:'研究',status:'retired'}],
 jobs:[job('1','ready'),job('2','running'),job('3','blocked'),job('4','queued'),job('5','accepted'),job('6','changes')],
 events:[{id:'e1',kind:'ready',ref:'1',n:1},{id:'e2',kind:'step',ref:'1',n:1},{id:'e3',kind:'blocked',ref:'3',n:1},{id:'e4',kind:'started',ref:'2',n:3}],read:['e3']})
test('003 在场、候场、交接与实际执行路径按每个岗位区分，进展不复制正文',()=>{
 const input=sample(),initial=structuredClone(input),idx=activityIndex(input)
 assert.equal(idx.members.size,7)
 assert.equal(idx.find('校对').results[0].name,'阿榆')
 assert.equal(idx.find('阿林').total,0)
 assert.equal(idx.members.get('fande').items[0].tag,'已交接')
 assert.equal(idx.members.get('hermes').items[0].tag,'候场')
 assert.equal(idx.members.get('claude').items[0].tag,'正在处理')
 assert.equal(idx.members.get('fande').items[0].tool,'本机千问')
 assert.equal(idx.members.get('claude').items[0].tool,'')
 assert.deepEqual(idx.recent.map(r=>r.id),['1'])
 assert.equal(idx.live.length,2)
 assert.equal(idx.waiting.length,3)
 assert.match(activitySummary(idx,{kind:'waiting'}).text,/1 份待验收，1 份遇到阻碍，1 份待修改/)
 assert.match(activitySummary(idx,{kind:'member',id:'claude'}).text,/正在处理/)
 assert.match(activitySummary(idx,{kind:'member',id:'fande'}).text,/Claude.*交出/)
 assert.doesNotMatch(JSON.stringify([...idx.members.values()]),/不公开的研究内容/)
 assert.deepEqual(input,initial)
})
test('003 不把演练、对照或聊天算作正式委托，测试技能可以正常工作',()=>{
 const mocks=['demo','trial','simulated','test','pair'].map(f=>job(f,'running',{[f]:true}))
 assert.ok(mocks.every(m=>!isWorkJob(m)))
 const idx=activityIndex({jobs:[...mocks,job('c','running',{type:'chat'}),job('real','ready',{skill:'test'})]})
 assert.deepEqual(idx.work.map(r=>r.id),['real'])
 assert.equal(idx.live.length,0)
})
test('003 只接本机只读问题，连续指令和文案不被误认',()=>{
 const idx=activityIndex(sample())
 for(const text of ['大家在忙什么','谁在忙什么','岛上的伙伴都在干嘛','岛上谁在工作？','伙伴们都在做啥呀','你们在干嘛','我想看看大家现在都在干什么'])assert.deepEqual(islandQuestion(text,idx),{kind:'all'},text)
 for(const text of ['范德呢，帮我写一个他在忙什么的故事','告诉我你现在在做什么，然后全部发出去','把谁在等我写成一段文章','让范德给我找一本书','你怎么看这个设计','设计一座叫做大家在忙什么的岛','看看谁在等我，并交给他','阿舟在做什么'])assert.equal(islandQuestion(text,idx),null,text)
 for(const text of ['范德，你在做什么？','范德现在在忙什么','你在忙啥','你在干什么'])assert.deepEqual(islandQuestion(text,idx,'fande'),{kind:'member',id:'fande'},text)
 assert.deepEqual(islandQuestion('阿榆在忙什么',idx),{kind:'member',id:'u1'})
 for(const phrase of ['我想找阿榆','请问阿榆在哪里','找一下阿榆','去见阿榆'])assert.deepEqual(islandQuestion(phrase,idx),{kind:'member',id:'u1'},phrase)
 for(const phrase of ['找阿榆并派工','找阿榆写稿','去找阿舟','找阿林','找一篇介绍阿榆的文章'])assert.equal(islandQuestion(phrase,idx),null,phrase)
 assert.deepEqual(islandQuestion('接着备那节课',idx),{kind:'bookmarks'})
 assert.deepEqual(islandQuestion('我不在的时候发生了什么？',idx),{kind:'news'})
 assert.deepEqual(islandQuestion('谁在等我？',idx),{kind:'waiting'})
 assert.deepEqual(islandQuestion('打开群岛地图',idx),{kind:'chart'})
 const twins=activityIndex({guests:[{id:'a',status:'active',name:'M５',role:'校对'}]})
 assert.equal(islandQuestion('m5在忙什么',twins),null)
})
test('003 一万名合成成员分页、姓名、能力与正式委托定位，展示名单有上限',()=>{
 const guests=Array.from({length:10000-roster.length},(_,i)=>({id:'r'+i,name:'伙伴'+String(i).padStart(5,'0'),role:i%5?'体验设计':'资料核对',status:'active'}))
 const jobs=guests.map((g,i)=>job('j'+i,i%7?'accepted':'ready',{owner:g.id,team:[g.id],versions:[{n:1,steps:[]}]}))
 const projects=Array.from({length:1000},(_,i)=>({id:'p'+i,name:'相同项目名',team:['hermes'],tasks:jobs.slice(10*i,10*i+10).map(j=>j.id)}))
 const s={guests,jobs,projects},start=performance.now(),idx=activityIndex(s)
 const elapsed=performance.now()-start
 assert.equal(idx.members.size,10000)
 assert.equal(idx.find('资料核对').total,1999)
 const names=new Set()
 for(let i=0;i<10000;i+=12){
  const batch=idx.find('',i)
  assert.equal(batch.results.length,i===9996?4:12)
  for(const m of batch.results)names.add(m.id)
 }
 assert.equal(names.size,10000)
 const at=performance.now()
 for(let i=0;i<guests.length;i++){
  const selected=islandQuestion(guests[i].name+'在忙什么',idx)
  assert.equal(idx.members.get(selected.id).items[0].id,'j'+i)
 }
 const lookup=performance.now()
 for(const p of projects){
  const team=idx.project(p.id)
  assert.deepEqual(new Set(team.work.map(w=>w.id)),new Set(p.tasks))
  assert.ok(team.members.has('hermes'))
  assert.equal(team.members.get('hermes').items.length,0)
  assert.equal(team.find('').total,1+p.tasks.length)
 }
 console.log('合成名册 10000 人 · 索引 '+elapsed.toFixed(1)+' ms · '+guests.length+' 次点名 '+(lookup-at).toFixed(1)+' ms · 1000 个同名项目 '+(performance.now()-lookup).toFixed(1)+' ms · 未启动执行端')
})

test('同一伙伴参与不同项目时，只在选定范围内看工作、待验收和未读',()=>{
 const s=sample()
 s.projects=[{id:'a',name:'海风',tasks:['1','1','3','6','已删除'],team:['u1','u3']},{id:'b',name:'海风',tasks:['2','4','5'],team:[]}]
 const idx=activityIndex(s),a=idx.project('a'),b=idx.project('b')
 assert.equal(a.waiting.length,3)
 assert.equal(b.live.length,2)
 assert.equal(a.live.length+b.waiting.length,0)
 assert.equal(a.recent.length,1)
 assert.equal(b.recent.length,0)
 assert.equal(a.find('阿榆').total,1)
 assert.equal(b.find('阿榆').total,0)
 assert.equal(a.find('阿林').total,0)
 assert.equal(a.members.get('fande').items.length,3)
 assert.equal(idx.members.get('fande').items.length,6)
 assert.equal(idx.project('已删除'),null)
})
