import {role} from '../shared/catalog.js'
import {mentions} from './tools.js'

// The island has a finite set of actions. A joint request can add a shelf
// lookup and a second speaker without giving the model an arbitrary tool.
const review=/(?:挑错|挑刺|挑毛病|找出?一?个?反例|质疑|复核|审[阅稿]|把关|漏洞|找.{0,5}问题)/
const writing=/(?:起草|写|拟(?:一|好|个|稿)|做[份一出个篇]|备课|设计[一个份]|准备[一份个]|出[一份个篇])/
const classroom=/课程|课堂|备课|授课|开场|教案|讲课|上课|学生|孩子|教学|演讲/
const sourcing=/翻.{0,3}书|书架|原文|出处|资料|查证|证据|书屋|查[一下找].{0,15}(?:课|材料|文章|书|书章)|讲过|写过/
export function jointWork(message){
 if(/不用.{0,7}(?:复核|检查|审稿|挑错|找反例)|先别|不必.{0,6}(?:审|写)|安排.*分工|谁.{1,20}谁/.test(message))return null
 const at=message.search(review)
 if(at<0||!writing.test(message.slice(0,at)))return null
 const before=message.slice(0,at)
 if(!/(?:再|然后|接着|最后|写完|还要|分别|同时|另[一请]|并[请让帮]|[，。；、,]).{0,24}$/i.test(before)&&mentions(message).length<2)return null
 if(/(?:我要|我在|我已经|我刚|刚才|之前|过去|已经)写[了过好完的]/.test(before)&&!/帮.*写|先.*写/.test(before))return null
 const subject=before.slice(0,Math.max(0,before.length-48))+before.slice(-48).replace(/(?:再|最后|然后|接着|接下来|[，,。；])?\s{0,3}(?:请|让|交给|找)?\s{0,3}(?:Kimi|另一位伙伴|做复核的|负责把关的)?\s{0,3}(?:来|帮我)?\s{0,3}$/i,'').trim()
 const lesson=classroom.test(subject)
 return {subject,kind:lesson?'备课':'写作',lookup:lesson||sourcing.test(subject)}
}
export function dualAssignment(message,workflow,people,target){
 let writer=people[0]||target||'claude',reader=people[1]||'kimi-code'
 if(workflow){
  const authors=people.filter(id=>id!=='fande'||!workflow.lookup||/范德.{0,10}(?:执笔|撰写|负责写|起草)/.test(message))
  const reviewer=authors.find(id=>new RegExp(role(id).name+'\\s*.{0,6}'+review.source,'i').test(message))
  reader=reviewer||authors[1]||'kimi-code'
  writer=authors.find(id=>id!==reader)||(target&&target!==reader&&target!=='fande'?target:'claude')
 }
 if(reader===writer)reader=writer==='kimi-code'?'claude':'kimi-code'
 return [writer,reader]
}

// Never turn generated personal testimony or figures into evidence. The
// conversational lane can ask once for an explicit hypothetical instead.
export function ungroundedAnecdote(text){
 return /(?:我(?:们)?(?:自己|曾经|之前|以前|个人|亲身|亲自|曾|实际|就|过去)*)(?:亲眼|亲耳)?(?:见过|见到过|接触过|碰到过|用过|采访过|遇到过|服务过|带过|经历过|调研过|参与过|做过一个|试过|观察到|实测过)/.test(text)||
 /(?:效率|收入|业绩|成本|结果|效果|产量|人数|速度|成功率|响应时间|时间).{0,12}(?:翻了?|提高|提升|增加|缩短|增长|减少|降低).{0,9}(?:倍|%|％|成)/.test(text)
}


export function unsupportedAction(text){
 return /(?:^|[\n。！？])(?:好[，的。 ]*)?(?:我(?:们)?|已经|现已|本岛)(?:已|已经|成功|刚刚|刚才|帮你|替你|为你|把|将|向|正式|在本机){1,5}[^。！？\n]{0,36}(?:发[给出送]|发布|上架|存入|记住了|删[除掉]|采纳|部署|转账|付款|安排好|建好|新建了|提交了)/.test(text)||
  /(?:已|已经|刚刚|现已|刚才)(?:经|经帮你|为你|替你|帮你|自动|成功|在本地|在本机){0,3}(?:(?:同步|更新)(?:了|至|到|日历|日程)|记入了|加入了?(?:日历|日程|待办|手帐)|发(?:送|出|给)|群发|帮你付|替你付|转账给|上传到|发布到|完成部署|添加到|建好[了项目]|通知(?:到|了)|发起了(?:转账|付款|会议)|安排好(?:会议|日程))/.test(text)
}
export function asksForBrief(message){
 const instruction=message.replace(/\s/g,'').split(/[，,。！？?!]/).filter(x=>x&&!/^(?:请|先)?(?:不用|不要|不需要|别|无需|不必).{0,6}(?:发|寄|发送|发布|外传)/.test(x)).join('')
 return /^(?:请|你|帮我|麻烦|给(?:同事|朋友|我|客户|他|她)?|替我|起草|草拟|写|拟|做|一?[个封段条份篇]|怎么写|同事|朋友|的|我){0,10}(?:邮件|文案|方案|通知|信|邀请函|文章|讲话稿)[呀啊吧呢吗]?$/.test(instruction)
}
