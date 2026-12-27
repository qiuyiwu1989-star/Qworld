// Every record, note and address below is synthetic. No project data is loaded.
import {setImmediate as nextTurn} from 'node:timers/promises'

export const groups=[
  {id:'search',title:'检索'},
  {id:'attribution',title:'归因'},
  {id:'revision',title:'返工'},
  {id:'tools',title:'工具'}
]
const docs=[
  ['watch','值班卡','白班核对港口水位。','查阅潮位簿时，记录观测时刻。'],
  ['tide','潮位簿','潮位变化每天分两次登记。','退潮后检查浮标。'],
  ['pier','DOCK-7','七号码头供帆船停泊。','木桥长廊有三盏灯。']
].map(([id,title,summary,text])=>({id,title,summary,text,kind:'演练卡',
  url:'https://example.invalid/'+id,source:'虚构港湾手册'}))
const result=(ok,evidence)=>({status:ok?'pass':'fail',evidence})
const seen=value=>value?'✓':'×'
const describe=state=>({ready:'待验收',blocked:'需处理',changes:'待修改',accepted:'已采纳'})[state]||'其他状态'
const last=job=>job.versions.at(-1)
const list=items=>items.map(x=>x.id).join(' → ')||'空'
function status(fn){
  try{fn();return 200}
  catch(e){
    if(![400,404,409].includes(e.status))throw e
    return e.status
  }
}
const problem=(id,group,question,input,expected,method,run)=>({id,group,question,input,expected,method,run})
const pure=(id,group,question,input,expected,method,run)=>
  problem(id,group,question,input,expected,method,api=>run(api.work,api.createLibrary(docs),input,api))
const live=(id,group,question,input,expected,run)=>
  problem(id,group,question,input,expected,'createEngine · 内存委托',async api=>{
    let shelf=api.createLibrary(docs)
    const library={
      search:(...args)=>shelf.search(...args),related:(...args)=>shelf.related(...args),
      cite:(...args)=>shelf.cite(...args),verify:(...args)=>shelf.verify(...args)
    }
    const store=api.openStore(':memory:')
    const engine=api.createEngine({store,library,providers:[]})
    const post=(name,body)=>engine.action(name,body)
    const make=(skill,context='',extra={})=>{
      const config=api.skill(skill)
      return {type:'task',provider:'local',skill,owner:config.lead,team:config.team,
        title:'港湾练习',goal:'只检查合成材料',context,...extra}
    }
    const job=id=>store.state.jobs.find(j=>j.id===id)
    const submit=async body=>{
      const {id:ref}=post('submit',body)
      for(let i=0;i<24;i++){
        await nextTurn()
        if(!['queued','running'].includes(job(ref).status))return job(ref)
      }
      throw Error('内存委托未完成 '+id)
    }
    const decide=(id,n,action,note)=>post('decision',{id,n,action,note})
    const remove=id=>{shelf=api.createLibrary(docs.filter(d=>d.id!==id))}
    try{
      const answer=await run({post,make,job,submit,decide,remove,store,work:api.work},input)
      if(store.calls!==0)throw Error('检测到外部调用计数')
      return answer
    }finally{
      engine.shutdown()
      store.close()
    }
  })
const tool=(id,skill,question,input,expected,checks)=>
  pure(id,'tools',question,input,expected,'runSkill · '+skill,(work,lib,text)=>{
    const output=work.runSkill({},{skill,context:text,title:'练习'},[])
    const found=checks.filter(([,pattern])=>pattern.test(output))
    return result(found.length===checks.length,
      checks.map(([label,pattern])=>label+(pattern.test(output)?'✓':'×')).join('  '))
  })

export const cases=[
  pure('R01','search','同一个词出现在标题和正文时，首条资料是哪一张？',
    '潮位簿','tide 排在 watch 之前，两张卡均可回查。','collect · 同一书架',(work,lib,q)=>{
      const c=work.collect(lib,q,[]),valid=c.filter(x=>lib.verify(x)).length
      return result(list(c)==='tide → watch'&&valid===2,'返回 '+list(c)+'，可核对 '+valid+' 条')
    }),
  pure('R02','search','手选两张资料，检索会改变次序吗？',
    '关键词为潮位簿，依次指定 pier、watch。','只返回 pier、watch，保持选择次序。','collect · 指定资料',(work,lib)=>{
      const order=list(work.collect(lib,'潮位簿',['pier','watch']))
      return result(order==='pier → watch','返回 '+order)
    }),
  pure('R03','search','修改意见没有命中时，还能找回原题材料吗？',
    '潮位簿，附加意见 zephyrnohit。','空结果时退回原题检索。','collect · 意见回退',(work,lib)=>{
      const m=work.collect(lib,'潮位簿',[],'zephyrnohit')
      return result(list(m)==='tide → watch','返回 '+list(m))
    }),
  live('R04','search','找不到资料时，会凭空交稿吗？',
    '月球熔岩管','停在需处理，保留空正文、空来源和原因。',async({submit,make},title)=>{
      const j=await submit(make('research','',{title})),v=last(j)
      return result(j.status==='blocked'&&!v.output&&v.sources.length===0&&!!v.error,
        describe(j.status)+'，正文 '+v.output.length+' 字，来源 '+v.sources.length+' 条，有原因 '+seen(v.error))
    }),
  pure('R05','search','原生书架能把全角编号与半角标题对应起来吗？',
    'ＤＯＣＫ ７','命中标题 DOCK-7，列表不携带整篇正文。','createLibrary.search · 原生书架',(work,lib,q,api)=>{
      if(!api.nativeShelf)return {status:'unavailable',evidence:'该提交没有 src/library/index.js，无法独立测试原生检索。'}
      const rows=lib.search(q),present=rows.some(x=>'text' in x)
      return result(list(rows)==='pier'&&!present,'返回 '+list(rows)+'，列表含正文 '+seen(present))
    }),
  pure('A01','attribution','一个出处配两个脚注，能识别多出的编号吗？',
    '仅有 tide，正文为“查阅 [1] 与 [9]”。','指出 [9] 无对应来源。','verifyEvidence · 引用编号',(work,lib)=>{
      const a=work.verifyEvidence(lib,[lib.cite('tide')],'查阅 [1] 与 [9]')
      return result(!a.ok&&a.issues.length===1&&a.issues[0].includes('[9]'),
        '问题 '+a.issues.length+' 项，定位 [9] '+seen(a.issues.some(t=>t.includes('[9]'))))
    }),
  pure('A02','attribution','地址或摘录被替换，还会通过核验吗？',
    '将 tide 的摘录改为“潮位恒定”，另一次将地址改成 pier。','原件通过，改写摘录与错链均被识别。','verifyEvidence · 来源一致性',(work,lib)=>{
      const orig=lib.cite('tide'),flags=[orig,{...orig,excerpt:'潮位恒定'},{...orig,url:lib.cite('pier').url}]
        .map(c=>work.verifyEvidence(lib,[c],'见 [1]').ok)
      return result(flags.join()==='true,false,false','原件、改写、错链分别为 '+flags.map(x=>x?'通过':'拒绝').join('、'))
    }),
  pure('A03','attribution','同一张卡重复引用，是否被当作两份证据？',
    '两条出处均指向 watch。','识别重复来源。','verifyEvidence · 去重',(work,lib)=>{
      const c=lib.cite('watch'),a=work.verifyEvidence(lib,[c,c],'见 [1] [2]')
      return result(!a.ok&&a.issues.some(t=>t.includes('重复')),'识别重复 '+seen(a.issues.some(t=>t.includes('重复'))))
    }),
  live('A04','attribution','本机整理的原话带方括号编号，能否正常采纳？',
    '[42] 决定保留木桥','逐字保留编号，引用警告为零，可以采纳。',async({submit,make,decide,job},line)=>{
      const j=await submit(make('notes',line)),v=last(j)
      const code=status(()=>decide(j.id,1,'accepted'))
      return result(v.output.includes(line)&&v.flags.length===0&&code===200&&job(j.id).status==='accepted',
        '保留原话 '+seen(v.output.includes(line))+'，引用警告 '+v.flags.length+' 条，最终状态 '+describe(job(j.id).status))
    }),
  live('A05','attribution','交稿后原始资料下架，采纳时还会复查吗？',
    '指定 tide，交稿后从内存书架移除，再点采纳。','拒绝采纳并留在待验收，允许用户退回修改。',async({submit,make,remove,decide,job})=>{
      const j=await submit(make('research','',{sourceIds:['tide']}))
      remove('tide')
      const code=status(()=>decide(j.id,1,'accepted'))
      const state=job(j.id).status
      const editable=state==='ready'&&status(()=>decide(j.id,1,'changes','更换资料'))===200&&job(j.id).status==='changes'
      return result(j.status==='ready'&&last(j).sources[0]?.id==='tide'&&code===400&&state==='ready'&&editable,
        '采纳后状态 '+describe(state)+'，能退回修改 '+seen(editable))
    }),
  live('A06','attribution','能区分本机执行与岗位复查吗？',
    '按行比较旧清单“木桥”和新清单“木桥、浮标”。','执行与复查分别署名，两步均标记为本机，外部调用为零。',async({submit,make,store})=>{
      const j=await submit(make('versions','木桥\n---\n木桥\n浮标')),steps=last(j).steps
      const match=steps.map(s=>s.actor).join()===j.team.join()
      const local=steps.filter(s=>s.tool.startsWith('本机')).length
      return result(j.status==='ready'&&steps.length===2&&local===2&&match&&new Set(j.team).size===2&&
        steps[1].tool.includes('复查')&&store.calls===0,
        '岗位顺序一致 '+seen(match)+'，本机步骤 '+local+' 个，外部调用 '+store.calls+' 次')
    }),
  live('W01','revision','退回后改正文，能同时保留首稿与修改意见吗？',
    '首稿“决定造船”，要求“改用木桥”，二稿“决定造桥”。','两版均可回看，二稿带回意见，首稿内容不变。',async({make,submit,decide})=>{
      const first=await submit(make('notes','决定造船')),note='改用木桥'
      decide(first.id,1,'changes',note)
      const next=await submit({id:first.id,n:1,context:'决定造桥'})
      const [a,b]=next.versions,kept=a.brief.context==='决定造船'&&a.output===last(first).output
      return result(next.versions.length===2&&next.status==='ready'&&kept&&b.feedback===note&&b.output.includes('决定造桥'),
        next.versions.length+' 稿，保留首稿 '+seen(kept)+'，带回意见 '+seen(b.feedback===note)+'，二稿已改 '+seen(b.output.includes('决定造桥')))
    }),
  live('W02','revision','有新稿后，旧页确认和重复确认能否被拦住？',
    '先退回第一稿，第二稿交回后依次采纳第 1、2、2 稿。','只有第一次采纳第 2 稿成功。',async({make,submit,decide,job})=>{
      const {id}=await submit(make('notes','决定看海'))
      decide(id,1,'changes','改时间')
      await submit({id,n:1,context:'决定明天看海'})
      const codes=[1,2,2].map(n=>status(()=>decide(id,n,'accepted')))
      return result(codes.join()==='409,200,409'&&job(id).status==='accepted',
        '三个操作依次为 '+codes.map(c=>c===200?'成功':'拒绝 '+c).join('、'))
    }),
  live('W03','revision','退回未说明原因，已采纳后又需要改，分别怎么处理？',
    '不填意见退回，随后采纳，再以“补上潮位”为由撤回。','拒绝无理由退回，撤回后进入待修改，保留上次采纳意见。',async({make,submit,decide,job})=>{
      const {id}=await submit(make('notes','决定开放码头'))
      const rejected=status(()=>decide(id,1,'changes'))
      decide(id,1,'accepted','通过演练')
      decide(id,1,'reopen','补上潮位')
      const v=last(job(id)),kept=v.pastDecision==='通过演练'
      return result(rejected===400&&job(id).status==='changes'&&kept&&v.decision==='补上潮位',
        '空意见被拒 '+seen(rejected===400)+'，最终状态 '+describe(job(id).status)+'，保留采纳意见 '+seen(kept))
    }),
  live('W04','revision','资料不足的任务补充明确出处后能重新交稿吗？',
    '用“月球熔岩管”触发缺资料，再指定 pier 重交。','原稿保持需处理，新稿带指定出处交付。',async({make,submit})=>{
      const {id}=await submit(make('research','',{title:'月球熔岩管'}))
      const j=await submit({id,n:1,sourceIds:['pier']})
      const flow=j.versions.map(v=>describe(v.status)).join(' → '),sources=list(last(j).sources)
      return result(flow==='需处理 → 待验收'&&sources==='pier','稿件状态 '+flow+'，二稿来源 '+sources)
    }),
  tool('T01','versions','能区分新增、移除和重复行吗？','木桥\n渡船\n木桥\n---\n木桥\n浮标',
    '新增浮标，移除渡船，旧版木桥重复。',[
      ['新增浮标',/新版新增（1）\s*· 浮标/],['移除渡船',/从新版移除（1）\s*· 渡船/],
      ['旧版木桥重复',/旧版重复（1）\s*· 木桥/]
    ]),
  tool('T02','check','能分别指出缺字段、空值和重复编号吗？',
    '[{"id":1,"name":"桥"},{"id":"1","name":" "},{"id":2}]','指出第 2 项空值和重复编号，第 3 项缺字段。',[
      ['第 2 项空值',/第 2 项为空 name/],['第 2 项重复',/第 2 项 与第 1 项重复/],['第 3 项缺字段',/第 3 项缺少 name/]
    ]),
  tool('T03','notes','同时出现疑问与待办线索时，能保留原句和行号吗？',
    '决定造船\n明天谁负责？\n周五跟进','按第 1 行决定、第 2 行疑问、第 3 行待办分类。',[
      ['决定',/明确决定（1）\s*· 第 1 行\s+决定造船/],['疑问',/仍有疑问（1）\s*· 第 2 行\s+明天谁负责？/],
      ['待办',/可能待办（1）\s*· 第 3 行\s+周五跟进/]
    ]),
  tool('T04','brief','一句需求只写首次使用、入口和结果，能发现哪些缺口？',
    '新手点击木桥看到地图。','识别 3 个线索，追问异常恢复和验收凭据。',[
      ['命中 3 项',/3 \/ 5 项/],['异常恢复',/待补的问题（2）[\s\S]*异常恢复/],['验收凭据',/待补的问题（2）[\s\S]*验收凭据/]
    ]),
  tool('T05','test','能找出重复的强断言和已有反例吗？',
    '总是顺风\n总是顺风\n例外有逆风','两行强断言，一条重复，一条例外。',[
      ['强断言',/含强断言的行（2）/],['重复',/重复行（1）\s*· 总是顺风/],['例外',/已有反例或缺口提示（1）\s*· 例外有逆风/]
    ]),
  pure('T06','tools','无效输入会被明确拒绝吗？',
    '单边清单“木桥”和不完整 JSON “[1,”。','两项返回输入错误，均不生成报告。','compare / checkData',work=>{
      const codes=[status(()=>work.compare('木桥')),status(()=>work.checkData('[1,'))]
      return result(codes.join()==='400,400','两项输入错误码 '+codes.join('、'))
    }),
  live('T07','tools','整理笔记时误附书架材料，能在派发前拦住吗？',
    '输入“明天登船”，另附 tide。','拒绝无关书架来源，队列为空。',async({make,post,store})=>{
      const code=status(()=>post('submit',make('notes','明天登船',{sourceIds:['tide']})))
      return result(code===400&&!store.state.jobs.length,'派发前被拒 '+seen(code===400)+'，入队 '+store.state.jobs.length+' 单')
    }),
  live('T08','tools','本机笔记工具会接收额外的记忆吗？',
    '写入合成记忆“北风”，再把它附给笔记“明天登船”。','拒绝附带的记忆，队列为空。',async({make,post,store})=>{
      const {id}=post('memory',{scope:'personal',text:'北风'})
      const code=status(()=>post('submit',make('notes','明天登船',{memoryIds:[id]})))
      return result(code===400&&!store.state.jobs.length,'派发前被拒 '+seen(code===400)+'，入队 '+store.state.jobs.length+' 单')
    }),
  live('T09','tools','长笔记展开行号后，最后一句是否还在？',
    '重复 5000 行“决定”，末行写“决定保留尾灯”。','完整保留第 5001 行，交稿长度等于工具原始输出。',async({make,submit,work})=>{
      const order=make('notes','决定\n'.repeat(5000)+'决定保留尾灯')
      const full=work.runSkill({},order,[]),j=await submit(order),output=last(j).output
      const kept=output.includes('第 5001 行　决定保留尾灯')
      return result(j.status==='ready'&&output===full&&kept,
        '工具输出 '+full.length+' 字符，交付 '+output.length+' 字符，保留末行 '+seen(kept))
    })
]
