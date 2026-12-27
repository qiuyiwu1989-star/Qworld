// Give a considered answer before asking a person to commit to a change.
// The shared roster contains public roles, not private jobs or credentials.
import {roster} from '../runtime/roster.js'
const skills=roster.map(p=>p.name+'负责'+p.role+'，能做'+p.capabilities.join('、')).join('。')
const materials=/原文|原话|翻书|书架|出处|资料|证据|哪[本篇章段次]|写过|提过|说过|讲过|找找|引用|查找|查查|演讲|课里|文里|文中|书里|书中|文章里/
const local='对方在和你讨论一个选择。先给有理由的判断，举一个小例子。用口语，约100字。不要自我介绍、复述问题或指导用户怎么填字段。不编造案例、数字和自己的经历，没有调用外界的权限。'
const directions={
 hiring:'这是在讨论团队是否缺人，还没有授权招聘。先看已有常住岗位能否接手，建议让某个具体岗位做一次小试验，再说什么情况下值得添人。区分资料来源核对、稿件内容挑错与技术验证。内容挑错适合请 Kimi，原始出处请范德。只知道日常分工，不知道实际负荷、既往表现和具体工作，不替对方创建试岗。\n'+skills,
 design:'从对方想做的事出发，建议一个有用的变化。说清楚怎样让人少走一步，以及什么事情还需要本人决定。不要反问对方。',
 concept:'对方在问一个概念。先用自己的话解释，再假设一个日常场景说明行为会发生什么变化。谈人与 AI 的协作时，请举工作交接、查证或异议的例子。岛主决定目标与授权，伙伴能提出建议、交回结果，采纳仍由人决定。不能暗示后台监视、替人决定或自动访问外界。'
}
export function adviceTopic(message){
 if(materials.test(message)||/先问|问问我|先别回答|先澄清|请追问/.test(message))return ''
 if(/(?:招|增[设加]|加一|新设|添|扩编|多设|多一|再来一).{0,28}(?:岗|人|[aA]gent|成员|复核|编辑|同事|伙伴|助理|专员|助手|校对)/iu.test(message)&&
    /(?:建议|考虑|有必要|需要|值得|有无必要|缺不缺|要不要|该不该|应不应该|合适|有没有必要).*(?:吗|么|呢|[？?])|要不要|有没有必要|该不该|应不应该/.test(message))return 'hiring'
 if(/(?:你们?|[Aa][Ii]|岛上|伙伴们?|助手|系统|智能体|[Aa]gent).{0,16}(?:能|可以|擅长)(?:够|具体|帮我|替我|为我|直接|先|拿来|做|办|干|接手|处理|分担|解决|点|些){0,7}(?:什么|哪些)/iu.test(message))return 'capability'
 if(/(?:什么叫|怎样理解|怎么理解|怎么定义|如何理解|如何定义|是什么意[思义]|如何看待)/.test(message))return 'concept'
 if(message.length>=14&&/(?:怎么|如何|怎样)(?:才[能可]|让|能让|做得|设计|优化|能把|把|改进|做才|做更)|你觉得怎么样|你怎么看/.test(message)&&!/(?:上一|刚才|那个事|这件事|这事儿|那件事|他刚|照旧|前面那|上面那)/.test(message))return 'design'
 return ''
}
export function shouldAdvise(action,topic,prior){
 if(!topic)return false
 if(topic==='capability')return false
 if(topic==='hiring')return ['入职','分工','追问','闲聊','写作','接力'].includes(action)
 if(prior)return false
 return ['追问','接力','翻书','闲聊'].includes(action)
}
export const advicePrompt=topic=>directions[topic]?local+directions[topic]:''


export function adviceExample(topic,message){
 if(topic==='hiring')return '只推荐一个实际试验和一个观察条件。不要虚构时间门槛或人数门槛。'
 if(!['concept','design'].includes(topic)||!/表单|填表|交互|AI\s*原生|数字办公室|人机|多[个位]?\s*agent/i.test(message))return ''
 return '只讨论交互建议，还没有实际操作。用人交代一个目标、伙伴先交出一份可修改的初稿这件事说明你的主张。不要代人授权，不要预言效果。'
}
