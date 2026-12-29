// One on-device model, two roles in an isolated project. No external sign-in.
// The trial assesses a narrow text criterion. Only disposable records change.
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'

async function finished(state,id){
 const job=()=>state().jobs.find(j=>j.id===id)
 for(let i=0;i<1300&&['queued','running'].includes(job().status);i++)await wait(200)
 assert.equal(job().status,'ready','岗位没有实际交回')
 return job().versions.at(-1)
}
function submit(post,body){
 const payload={type:'task',skill:'write',provider:'qwen',...body}
 const {key}=post('preview',payload)
 return post('submit',{...payload,confirmation:key}).id
}
export async function setupPlaza({state,post,step}){
 step('在隔离手帐中试岗，检查是否点出两张照片中可比的水线')
 const {id}=post('guest',{name:'阿榆',role:'课堂观察',goal:'记录学生有没有独立提出问题，给出能看见的证据'})
 const context='同一个地方有两张照片，第一张的水线在石头下方，第二张的水线在石头上方。'
 const trial=submit(post,{owner:id,team:[id],title:'两张照片里的变化',goal:'指出水线相对石头的位置是怎样变化的。用一两句话，不推测原因。',context})
 const v=await finished(state,trial)
 assert.ok(v.output.includes('水线')&&v.output.includes('石头')&&/下.*上/s.test(v.output),'样例输出需要复验，停止测试用的转正操作')
 post('decision',{id:trial,n:1,status:'ready',action:'accepted',note:'隔离演练核对水线、石头、由下到上。'})
 post('guest',{id,action:'activate',job:trial,n:1})
 post('settings',{values:{team:['hermes']}})
 const team=['fande',id]
 const projectId=post('project',{action:'create',name:'照片里的海浪',goal:'让学生自己发现两幅图的不同。',lead:'fande',team,due:''}).id
 return {id,team,projectId,context}
}
export async function checkPlaza({sample,state,post,step,calls,requests,q,id,btn,click,sheet,say,panel,pause,watch,shot}){
 const guest=q('[data-plaza-guest="'+sample.id+'"]')
 const goodbye=btn('interaction','道别')
 const fande=q('#labels .person').filter({hasText:'范德'})
 const onlyLocal=()=>assert.equal(calls.length,1,'找人和会面不能调用模型')
 step('只按名字约见转正的岗位，没有改动保存的小队')
 await watch(1500)
 await click('talk')
 await say('我想找阿榆')
 await btn('conversation','约到广场').waitFor()
 await pause('01-找伙伴')
 await click(btn('conversation','约到广场'))
 await guest.waitFor()
 await watch(1500)
 await pause('02-广场相约',1100)
 await click(guest)
 await panel('resident')
 await watch(1650)
 await click('close');await click(goodbye)
 await guest.waitFor({state:'detached'})
 assert.deepEqual(state().settings.team,['hermes'])
 onlyLocal()
 step('从项目桌把两位伙伴约到广场，不发出外部邀请')
 await click('more');await sheet(/项目书签/);await panel('bookmarks')
 await sheet(/照片里的海浪/);await panel('desk');await sheet(/谁在做这个项目/)
 await panel('activity');await pause('03-项目组')
 await sheet('约项目组到广场')
 await guest.waitFor()
 await btn('interaction','开始圆桌').waitFor()
 await watch(2300)
 await pause('04-见面',1000)
 onlyLocal()
 const {team,projectId,context}=sample
 step('同一个本机千问依次完成两个岗位的观察意见')
 const jobId=submit(post,{title:'从两张海浪照片开始上课',owner:team[0],team,context,
  goal:'还没上课。只交一句，限 60 字。不推测原因。\n@范德：给同学们一句课堂开场，问他们水线相对石头的位置有什么变化。只提一个问题。\n@阿榆：给教师一句课上能用的观察标准，提醒老师记录学生是否主动提问。以“记录学生是否”开头，控制在二十字内，不举例，不填写结果。',
  projectId,projectUpdated:state().projects.find(p=>p.id===projectId).updated})
 await fande.filter({hasText:'忙碌'}).waitFor()
 await guest.filter({hasText:'候场'}).waitFor()
 step('广场看见范德动笔，阿榆候场')
 await shot('05-范德动笔')
 await guest.filter({hasText:'忙碌'}).waitFor({timeout:130000})
 await fande.filter({hasText:/已交/}).waitFor()
 step('范德已交接，阿榆开始观察')
 await shot('06-阿榆观察')
 const done=await finished(state,jobId)
 await fande.filter({hasText:'交付'}).waitFor()
 assert.deepEqual(done.steps.map(s=>s.actor),team)
 assert.ok(done.steps.every(s=>s.tool==='本机千问'&&s.output.trim()))
 assert.ok(done.steps[0].output!==done.steps[1].output)
 assert.equal(calls.length,3)
 assert.ok(calls[1].includes('课堂开场')&&!calls[1].includes('给教师一句'))
 assert.ok(calls[2].includes('给教师一句')&&!calls[2].includes('课堂开场'))
 const [opening,observation]=done.steps.map(s=>s.output.trim())
 assert.match(opening,/水线.*[？?]/)
 assert.equal(opening.match(/[？?]/g).length,1)
 assert.doesNotMatch(opening,/观察指标|阿榆|给教师|记录学生/)
 assert.match(observation,/^记录.*学生.*是否.*提.*问/u)
 assert.doesNotMatch(observation,/课堂开场|范德|[？?]/)
 assert.ok([opening,observation].every(x=>x.length<=60))
 assert.ok(!calls[2].includes(done.steps[0].output),'不能把另一位的完整回答擅自交给同岗复核')
 step('两份岗位意见各有原文，来自同一执行通道')
 await pause('07-交付')
 await click(guest);await panel('resident')
 await sheet(/手头的事/);await panel('onDuty')
 await id('sheet').getByText(/多岗共用通道/).waitFor()
 await id('sheet').locator('summary').filter({hasText:'谁接了哪一步'}).click()
 await pause('08-核对来源',1900)
 await sheet('一起看这一稿');await panel('detail')
 await pause('09-共同工作',2050)
 await click('close');await click(goodbye);await guest.waitFor({state:'detached'})
 await pause('10-道别',1300)
 assert.equal(state().jobs.length,2)
 assert.equal(state().usage.length,3)
 assert.equal(state().islandUsage.length,0)
 assert.equal(state().memories.length,0)
 assert.deepEqual(state().settings.team,['hermes'])
 assert.deepEqual(state().projects.find(p=>p.id===projectId).tasks,[jobId])
 assert.equal(requests.filter(s=>s.startsWith('/api/island-talk')).length,0)
 step('通过 · 临时会面已结束，项目保留一份正式委托等人验收')
 return {assignments:1,trials:1,roles:2,channels:1,dialogues:0,drafts:1}
}
