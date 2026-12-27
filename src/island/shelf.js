// Only the caller's public, in-memory library is searched. The model's query
// can break a tie for terms the person actually used, never supply a new topic.
const plain=s=>typeof s==='string'?s.normalize('NFKC').toLowerCase():''
const key=s=>plain(s).replace(/[^\p{L}\p{N}]/gu,'')
const words=new Intl.Segmenter('zh-CN',{granularity:'word'})
const cache=new WeakMap()
const empty=hint=>({sources:[],terms:[],mode:'none',...(hint?{hint}:{})})
const maxExcerpt=156
const matchAny=(s,list)=>list.find(t=>s.includes(t))
const includes=(s,t)=>t.length>1&&s.includes(t)

function catalogue(lib){
 if(cache.has(lib))return cache.get(lib)
 const docs=[],books=new Set()
 for(const card of lib.items){
  const item=lib.get(card.id)
  if(!item)continue
  const lines=[]
  for(const field of ['text','summary'])
   if(typeof item[field]==='string')for(const raw of item[field].split('\n')){
    const k=key(raw)
    if(k)lines.push({raw,k,field})
   }
  const book=key(item.book)
  if(book)books.add(book)
  docs.push({item,lines,book,title:key(item.title)})
 }
 const index={docs,books}
 cache.set(lib,index)
 return index
}

const kinds=[
 ['书章',/书章|章节|书中|书里|本书|(?:这|那|一|哪|某)一?章/],
 ['演讲',/演讲(?:实录|稿)?|讲座|演说|报告实录/],
 ['文章',/文章|长文|博文|随笔/],
 ['幻灯',/幻灯(?:片)?|课件|ppt/],
 ['方法论',/方法论|方法卡/],
 ['知识体系',/知识体系|专著/],
 ['产品',/产品(?:目录|卡片)?/]
]
const chapter=/第([零〇一二两三四五六七八九十\d]+)[讲章]/g
function number(s){
 if(/^\d+$/.test(s))return Number(s)
 const digit=x=>'零一二三四五六七八九'.indexOf(x.replace('两','二').replace('〇','零'))
 const [a,b]=s.split('十')
 return b===undefined?digit(a):(a?digit(a):1)*10+(b?digit(b):0)
}
function verifiedPrevious(lib,previous){
 if(!Array.isArray(previous))return []
 return previous.slice(0,lib.items.length).filter(x=>{
  if(typeof x?.excerpt!=='string'||x.excerpt.length>maxExcerpt||typeof x.id!=='string')return false
  try{return !!lib.get(x.id)&&lib.verify(x)}catch{return false}
 })
}
const start=/^(?:优先|仅限|只要|只看|只找|只查|只用|只搜|仅看|主题是|主题为|关键词是|换个话题|换个主题|现在想|你能|读读|打开|看看|我写的|我讲的|上一个|上一条|上一段|上一篇|上一章|上面|刚才那篇|红枫书屋|书架|书屋|找其他|其他|请你|麻烦你|帮我|给我|我想|我要|我的|再来|另找|再找|换个|换一|另一个|找个|找找|找出(?!处)|翻翻|翻出|查查|查看|查找|查询|搜索|检索|推荐|给出|提供|具体|提到|讲过|谈到|写过|讲的|讲讲|说说|讲|谈|有关|关于|还有|有没有|哪些|哪个|多少|什么|怎么|如何|能让|可以|能够|让|能|想|要|查|找|从|跟|在|里|中|看|翻|我|的|有|请|再|给|个|用|下周|今天|明天|刚才|之前|上次|上轮|这一|那一|这|那|另|篇|章|条|本|段|份|一)+/
const end=/(?:原文|原句|原话|正文|原始材料|材料|资料|文字|内容|证据|依据|例子|案例|出处|来源|方法|开场白|开场|摘录|段落|标题|题目|链接|情况|建议|说法|怎么说|怎么讲|在哪|是什么|什么意思|有没有|一下|相关|有关|这一|那一|篇|段|里|中|的|吧|吗|呢|呀)+$/
const noise=/^(?:一个|一些|相关|写过|帮忙|问题|书架|书屋|讲过|完全|内容|这个|那个|事情|信息|分享|东西|上一|同主题|同样|同一|不同|别的|其他|另外|类似|刚才|喜欢|修改|重复|继续|标题|课里|上面|这本书|更多|上一轮|话题|主题|要求|必须|的书|方法|书名|等等|上述)$/
const learners=['孩子','学生','小朋友','儿童','同学','小孩','学员']
const agency=['自主','主动','独立','自己','自发','愿意','开始']
const variants={__proto__:null,
 智能体:['智能体','agent'],agent:['agent','智能体'],agents:['agents','智能体'],
 提问:['提问','发问','提出问题'],发问:['发问','提问','提出问题'],
 人机协作:['人机协作','人机协同'],人机协同:['人机协同','人机协作'],
 协同:['协同','协作'],协作:['协作','协同']
}
function concepts(v){
 // Keep meaningful compounds together. Unfamiliar words are mandatory too.
 const chunks=v.split(/(智能体|agents?|人机协作|人机协同|好奇心|提问|发问)/).filter(Boolean)
 const tokens=[]
 for(const chunk of chunks){
  if(variants[chunk]||chunk==='好奇心'){tokens.push(chunk);continue}
  for(const {segment} of words.segment(chunk)){
   if(!/^(?:和|的|在|是|与|怎么|如何|可以|还|能|让|了|对|影响|里|只剩|只剩下|只有)$/.test(segment))tokens.push(segment)
  }
 }
 return tokens
}
function topic(raw){
 const full=key(raw).replace(start,'').replace(end,'')
 if(!full||noise.test(full))return
 if(full.length<2||full.length>maxExcerpt)return {full,unsupported:true}
 const subject=learners.find(t=>full.includes(t)&&full.length>t.length)
 let body=subject?full.replace(subject,'').replace(/^们?的?(?:如何|怎么|能够|可以|才能|才会|能)?/,''):full
 const own=body.match(/^(?:自主|主动|独立|自己|自发)(?=.{2})/)?.[0]
 if(own)body=body.slice(own.length).replace(/^(?:开口|开始|尝试)(?=发问|提问|提出)/,'')
 if(subject&&/^提出(?:自己的|一个|一个自己的)?问题$/.test(body))body='提问'
 const tokens=concepts(body.replace(/(公司|企业|组织|团队)(?:里|中)?(?:只剩下|只剩|只有|仅剩)/,'$1'))
 const parts=tokens.map(t=>variants[t]||[t])
 const expandable=parts.length>0&&parts.length<=6&&tokens.every(t=>t.length>=2)&&
   (subject||own||parts.length>1||parts[0].length>1)
 return {full,subject,own,parts,expandable}
}
// Assignments say both where to look and what to make next. Keep retrieval
// constraints, but do not turn a requested talk or handout into a source type.
const role='(?:范德|claude|kimi|小邱|imac|m5|资料员|研究员|编辑|写手|撰稿人|校对员|审稿人|(?:资料|研究|写作|审稿|复核|校对)岗)'
const nextStep=new RegExp('(?=(?:然后|接着|随后|最后|再)(?:请|让|由)?'+role+')','g')
const assigned=new RegExp('^(?:我想|我要|能否|能不能)?(?:第一步|第二步|第三步|首先|然后|接着|随后|最后|先|再)?(?:我想|麻烦|安排)?(?:再|只)?(?:请|让|由|交给)?'+role+
 '(?:先|再|最后|来|去|负责|帮忙|接着|接手|接力|:)*(?=从|在|只|按|以|我的|书|文章|演讲|查|找|帮|给|拿|翻|写|想|改|出|挑|审|做|设计|准备|整理|把|核|检|看|提|选|用|搜|拟|起草|围绕|针对|为|撰|讲|收集|$)')
const asking=/找|(?<!检|复|审)查|翻|检索|搜|出处|依据|原文|原句|原话|证据|摘录|资料|参考|书里|书中|演讲实录/
const kindOnly=s=>kinds.some(([,re])=>re.test(s))&&/^(?:从|看|在|只|我的|我写过|我讲过|我要|仅限|就用|以前的)|有没有|哪一?篇/.test(s)
const separators=new RegExp('、(?='+role+')','g')
const draft=/^(?:帮我|给我|请你|请|来)?(?:先|再)?(?:写出|写成|写|撰写|设计|起草|改成|整理成|拟|策划|想(?=个|一)|做)(?!过|的)/
const artifact=/(?:的)?(?:课堂|课程|演讲|分享|活动)?(?:开场白|开场|开头|小练习|练习|讲稿|演讲稿|提纲|大纲|短文|文章|分享稿|发言稿|备课稿|文案|草稿|初稿|稿子|脚本|教案|课件|幻灯片|方案|标题|总结)$/
const lectureScope=/(?:从)?我(?:的|上过的|讲过的)?课(?:上|里|中|(?=$|,))|课堂(?:里|上|中)|我的课程|授课/g
const audience=/^(?:给|为|面向)(?:中小学|小学|中学|初中|高中|大学|一线|一群|几位)?(?:老师|教师|家长|创业者)(?:们)?(?=设计|写|做|想|准备|$)/
const quantities=/^(?:(?:[一二两三四五六七八九十几\d]+)?(?:篇|份|条|段|个|句|页|套|场|分钟|秒)的?)+/
function hasSubject(s,books){
 let part=s.replace(lectureScope,'')
 for(const name of books)part=part.replace(name,'')
 for(const [,re] of kinds)part=part.replace(new RegExp(re.source,'g'),'')
 return !!topic(part)
}
function workflow(text,books){
 const sources=[],tasks=[],context=[],rest=[]
 let multi=false
 for(const phrase of text.replace(nextStep,',').replace(separators,',').split(/[,。;!?！？]+/)){
  if(!phrase)continue
  let s=phrase.replace(assigned,'')
  const delegated=s!==phrase
  if(delegated)multi=true
  s=s.replace(/^(?:然后|最后|接着|随后|再|先)(?:请|让|由)?(?=从|翻|查|给|写|找|审|挑|改|设计|把|做|帮|看)/,'')
  if(/^(?:帮我|给我)?(?:挑错|挑挑?毛病|找找?(?:哪里有|有没有)?漏洞|找问题|把关|审稿?|复核|核对|核稿|校对|检查|看一眼|过一遍|提意见|找反例|修改|润色)(?:一下|一遍|就好|吧)?$/.test(s)||
     /^(?:看看|查查|核对一下)(?:当时|我当时|原来|以前)(?:是)?怎么(?:写|讲|说)的$/.test(s)||
     /^(?:给我|附上|注明|记得给我)(?:一个|个|条|能|回去|核对|可|查证|的|真实|可靠|能对得上)*(?:出处|来源|链接)$/.test(s)||
     /^(?:以前|之前|我以前)?(?:上台|做)?(?:分享|讲课|演讲)的时候$/.test(s)){
   multi=true
   continue
  }
  const recall=s.match(/^(?:我)?(?:记得|印象里|好像|好像记得)(?:我|自己|之前|以前|曾经|好像)*(?:写过|讲过|提过|说过)(?:一篇|一段|一场|一次)?(?:说的是|说|关于|讲的是|讲)?(.+)$/)
  if(recall){multi=true;rest.push(recall[1].replace(/了$/,''));continue}
  const intro=s.match(/^(?=下周|明[天早晚]|周|下午|上午|今天|这周|今晚|我|准备|打算|要|想|计划|给|向)(?:下周|明[天早晚]|周[一二三四五六日末]|下午|上午|今天|这周|今晚|我|准备|打算|要|想|计划)*(?:[给向].{1,18}?)?(?:讲一堂课|讲一节课|讲课|讲讲|讲|分享|聊聊)(.*)$/)
  if(intro&&!asking.test(s)&&!/^(?:我)?(?:以前|上次|之前|讲过)/.test(s)){
   multi=true
   if(intro[1])context.push(intro[1])
   continue
  }
  s=s.replace(audience,'').replace(/^(?:目的是|目标是|要求是|我希望|希望|重点是)(?=让|能让|学生|孩子)/,'')
  const convert=s.match(/^(?:把|将)(.+?)(?:写成|改成|整理成|做成|用作)(.+)$/)
  if(convert||draft.test(s)&&(!asking.test(s)||artifact.test(s))){
   multi=true
   const topicText=convert?convert[1]:s.replace(draft,'').replace(quantities,'').replace(artifact,'').replace(audience,'')
   if(topicText&&!/^(?:上面|它|这些|这段|这部分|根据材料|根据上面|据此|一版|一段|个|一个|就行)$/.test(topicText))tasks.push(topicText)
   continue
  }
  if(asking.test(s)||kindOnly(s)){
   s=s.replace(/^(?:能|可以|请)?(?:帮我|给我)?把(?:那|这)(?:一)?(?:篇|个|场|份)(文章|演讲|课件|幻灯片|材料)(?:给我)?(?:翻|找|查)(?:出来|一下)$/,'$1')
    .replace(/翻一翻/g,'翻翻').replace(/(?:翻|查)书(?!里|中|章|名|架|屋)/g,'从书里找').replace(/查一下|找一下|查一查/g,'找')
    .replace(/(?:真实的?|具体的|合适的|课堂开场用的|上课用的)(?=例子|案例|出处|资料|依据|原文|材料|证据)/g,'')
    .replace(/(?:能|可|能够|可以)(?:直接|回去)?(?:查证|核对|引用|佐证)的(?=原文|依据|出处|材料|证据)/g,'')
    .replace(/(?:查|找|给)(?:几|两|三|一)(?:句|个|条|段|份)(?=原文|依据|出处|资料|证据|材料)/g,'找')
   sources.push(s)
  }else if(!delegated&&s)rest.push(s)
 }
 if(!multi)return {text}
 const located=sources.some(s=>hasSubject(s,books))
 const writing=tasks.some(s=>hasSubject(s,books))
 const contextBook=context.map(key).find(s=>books.has(s))
 const scope=rest.filter(s=>!hasSubject(s,books))
 const extra=located?scope:writing?[...scope,...tasks]:[...context,...rest]
 return {text:[...sources,...extra].join(','),multi:true,contextBook,
  lacksTopic:!located&&!writing&&!extra.some(s=>hasSubject(s,books))}
}

// A request may end in “给我找原文”. That specifies the evidence format;
// it must never replace the subject that appeared earlier in the question.
const sourceWords=/原文|原句|原话|原段|正文|逐字|原始段落|原始表述/
const sourceKinds=/哪(?:一|几)?(?:本书|篇文章|个章节|章|讲|份课件|场演讲)/g
function evidencePart(s){
 const cleaned=s
  .replace(/书架[上里中]|书屋[里中]/g,'书架')
  .replace(/(?:这|那)(?:一)?(?:句|段)(?:话|表述)的?(?=原话|原文|原句|$)/g,'')
  .replace(/(?:翻|找|查)(?:一下|一找|一查)(?:是)?/g,'找')
  .replace(/(?:出自|来自|是在哪|在哪|在哪儿|在哪一|在什么地方)(?:里|中)?(?:提到|写的|讲的|说的|写过|讲过|提过)?[的呢吗]?$|(?:那|这)一?段$/,'')
  .replace(/^(?:我|的|书架|书屋|之前|以前|曾经|在|里|中|请|帮我|查找|找找|哪个|哪儿|写到|谈到|提到|说过|写过|讲过|讲到|提过|讨论过|为什么|为何|关于|有没有|能否|可否|原文|原话|原句|正文|分别|各找|各自)+/,'')
 return topic(cleaned)
}
function grouped(focus,{evidence,literal,parallel}){
 const split=evidence&&!parallel?/[，,。；;！？!?：:]+/:/[，,。；;、！？!?：:]+|以及|还有|和|与|或者|或/
 const groups=[]
 let unsupported=false
 for(const part of focus.split(split)){
  const g=evidence?evidencePart(part):topic(part)
  if(g?.unsupported)unsupported=true
  else if(g&&!groups.some(x=>x.full===g.full))groups.push(g)
 }
 // Clauses of one statement must be visible together, never cobbled together
 // from unrelated hits. A request for a verbatim quote cannot use word aliases.
 if(evidence&&!parallel&&groups.length>1){
  const full=groups.map(x=>x.full).join('')
  if(full.length>maxExcerpt)return {groups:[],unsupported:true}
  return {groups:[{full,clauses:groups,literal}],unsupported}
 }
 if(literal)for(const g of groups)g.literal=true
 return {groups,unsupported}
}
function interpret(index,message,prior){
 const raw=plain(message).replace(/\s+/g,'')
 const banned={ids:new Set(),kind:new Set(),book:new Set(),number:new Set(),chapters:new Set(),terms:[]}
 const book=new Set(),numbers=new Set(),ids=new Set(),want=new Set()
 let missing=false
 const changed=/换个(?:话题|主题)|换题|另一个(?:话题|主题)/.test(raw)
 const another=!changed&&/(?:换(?:一|个|篇|章|段|条|别的|其他)|另找|再来|再找|再给|另外|另一|别的|其他|同主题|类似|不要重复|不重复|除了刚才)/.test(raw)
 if(another)for(const p of prior)banned.ids.add(p.id)
 let text=raw.replace(/“[^”]+”|「[^」]+」|"[^"]+"|(?:排除|跳过|去掉|除了?|不(?:用|看|要|含|包括|引用|选)|(?<!分)别再?(?:给|选|用|找))(?:再|给我|找|看|用|选|引用|来自|这本)*(《[^》]+》|第[零〇一二两三四五六七八九十\d]+[讲章]|[^，,。；;、！？!?]{1,60}?)(?=[，,。；;、！？!?]|以外|之外|只看|只要|而是|换成|$)/g,(span,s)=>{
  if(s===undefined)return span
  const k=key(s)
  const skip=key(s.match(/^《([^》]+)》/)?.[1]||s.replace(/(?:这本|那本|一书|这本书|那本书)$/,''))
  const excluded=[...s.matchAll(chapter)]
  if(excluded.length){
   const volume=[...index.books].find(name=>k.includes(name))
   for(const [,n] of excluded){
    if(volume)banned.chapters.add(volume+':'+number(n))
    else banned.number.add(number(n))
   }
  }
  else if(index.books.has(skip))banned.book.add(skip)
  else if(/刚才|上轮|之前|上次|上一|重复|这篇/.test(s))for(const x of prior)banned.ids.add(x.id)
  else{
   const blocked=kinds.filter(([,re])=>re.test(s))
   if(blocked.length&&!s.startsWith('《'))for(const [kind] of blocked)banned.kind.add(kind)
   else if(k.length>=2)banned.terms.push(k)
  }
  return ''
 })
 const sameBook=/同一本|这本书|那本书|同书/.test(text)
 const sameItem=/(?:刚才|前面|上次|上面|上一|这|那)(?:说的|的|一)?(?:篇|条|章|段|个出处)/.test(text)
 text=text.replace(/《([^》]{1,200})》/g,(_,name)=>{
  const k=key(name)
  if(index.books.has(k))book.add(k)
  else {
   const named=index.docs.filter(d=>d.title===k)
   if(!named.length)missing=true
   for(const d of named)ids.add(d.item.id)
  }
  return ''
 }).replace(chapter,(_,marker)=>{numbers.add(number(marker));return ''})
 if(missing||/[《》]/.test(text))return null
 const plan=workflow(text,index.books)
 text=plan.text
 const original=sourceWords.test(text)
 const evidence=original||/出处|依据|来源|引文|证据|哪(?:一|几)?(?:本书|篇文章|个章节|章|讲)/.test(text)
 const verbatim=original&&/原句|原话|逐字|一字不差|[“「"].+[”」"]/.test(text)
 const parallel=/分别|各找|各一|各给|分开找/.test(text)||(!original&&/[、和与]|以及|或者/.test(text))
 const quotes=verbatim?[...text.matchAll(/“([^”]+)”|「([^」]+)」|"([^"]+)"/g)].map(m=>key(m[1]||m[2]||m[3])):[]
 const lecture=text.replace(lectureScope,'')!==text
 const normalized=key(text)
 const preferred=[...index.books].find(name=>normalized.includes(name))||plan.contextBook
 if(plan.contextBook&&!book.size&&/书里|书中|章节/.test(text))book.add(plan.contextBook)
 for(const name of index.books){
  if(!normalized.includes(name))continue
  if(/书里|书中|这本|一书|章节|哪一章/.test(text)||numbers.size||['里','中','一书'].some(t=>text.includes(name+t)))book.add(name)
 }
 if(!changed&&sameBook&&!book.size&&prior.length){
  const last=key(index.docs.find(d=>d.item.id===prior[0].id)?.item.book)
  if(last)book.add(last)
 }
 // Identify a literal work name before interpreting category words embedded
 // in it, e.g. the word 产品 in the name of a method.
 const literal=normalized.replace(preferred||'','')
 const named=index.docs.filter(d=>d.title.length>=4&&literal.includes(d.title)&&
   (!book.size||book.has(d.book)))
 if(named.length){
  const longest=Math.max(...named.map(d=>d.title.length))
  const name=named.find(d=>d.title.length===longest).title
  const rest=literal.replace(name,'')
  const byTitle=/这一章|这章|那一章|这一篇|这篇|这本|标题|题为|题目/.test(text)
  if((byTitle&&!verbatim)||(!evidence&&(!topic(rest)||/翻翻|打开/.test(text)))){
   for(const d of named)if(d.title===name)ids.add(d.item.id)
   text=text.includes(name)?text.replace(name,''):rest
  }
 }
 const kindMatches=kinds.filter(([,re])=>re.test(text))
 const explicit=kindMatches.filter(([,re])=>new RegExp('(?:只看|只要|仅限|从|的|一篇|一份|一场|我的)(?:'+re.source+')').test(text))
 for(const [k] of explicit.length?explicit:kindMatches)want.add(k)
 if(numbers.size){
  if(want.size&&!want.has('书章'))return undefined
  want.add('书章')
 }
 if(preferred&&(!want.size||want.has('书章')))text=text.replace(preferred,'')
 let focus=text.replace(lectureScope,'').replace(sourceKinds,'')
 for(const [,re] of kinds)focus=focus.replace(new RegExp(re.source,'g'),'')
 const asks=focus.split(/帮我|给我|请你|请查|请找|我要找|我想找/)
 const rules={evidence,literal:verbatim,parallel}
 if(!plan.multi&&asks.length>1&&key(asks.at(-1)).length>=2){
  const tail=asks.at(-1)
  if(!evidence||grouped(tail,rules).groups.length)focus=tail
 }
 const {groups,unsupported}=grouped(focus,rules)
 if(unsupported&&(!groups.length||evidence&&!parallel))return undefined
 if(!groups.length&&!ids.size){
  if(preferred&&!want.size)book.add(preferred)
  if(!changed&&!another&&!numbers.size&&!book.size&&sameItem&&prior.length)ids.add(prior[0].id)
 }
 if(!groups.length&&!ids.size&&another&&prior.length){
  const p=prior[0],match=key(p.matched)
  if(match&&[p.excerpt,p.title].some(s=>key(s).includes(match))){
   const g=topic(match)
   if(g&&!g.unsupported)groups.push(g)
  }
 }
 if(!groups.length&&(another||plan.lacksTopic)&&!ids.size&&!book.size&&!numbers.size)return undefined
 const titleOnly=/标题|题名|题为|名叫|书名/.test(text)
 return {groups:groups.slice(-10),want,book,preferred,numbers,ids,banned,original,evidence,quotes,
  lecture:lecture&&!want.size&&!book.size&&!ids.size,titleOnly,opening:/开场|引子|开头/.test(raw)}
}

// Select only contiguous substrings. Search in normalized text, then map the
// chosen match back into the original UTF-16 string before cutting a window.
function snippet(line,term){
 const {raw,k}=line
 if(raw.length<=maxExcerpt)return raw
 const pos=term?k.indexOf(term):-1
 let left=0,offset=0
 if(pos>=0){
  let chars=0
  for(const ch of raw){
   chars+=key(ch).length
   if(chars>pos)break
   offset+=ch.length
  }
  left=Math.max(0,Math.min(raw.length-maxExcerpt,offset-Math.min(40,maxExcerpt-term.length)))
 }
 if(left&&/[\uDC00-\uDFFF]/.test(raw[left]))left--
 let end=left+maxExcerpt
 if(/[\uD800-\uDBFF]/.test(raw[end-1]))end--
 // Prefer complete sentences near the hit. Never add ellipses to quoted text.
 if(left>0&&offset>left){
  const before=raw.slice(left,offset)
  const last=Array.from(before.matchAll(/[。！？][”」]?/g)).at(-1)
  if(last)left+=last.index+last[0].length
 }
 if(end<raw.length){
  const after=raw.slice(offset,end)
  const last=Array.from(after.matchAll(/[。！？][”」]?/g)).at(-1)
  const stop=last&&offset+last.index+last[0].length
  if(stop&&stop-left>=24&&(!term||key(raw.slice(left,stop)).includes(term)))end=stop
 }
 return raw.slice(left,end)
}
function match(k,g){
 if(k.includes(g.full))return {direct:true,terms:[g.full]}
 if(g.literal)return
 if(g.clauses){
  let cursor=0
  for(const c of g.clauses){
   const at=k.indexOf(c.full,cursor)
   if(at<0)return
   cursor=at+c.full.length
  }
  return {direct:false,terms:g.clauses.map(c=>c.full)}
 }
 if(!g.expandable)return
 const terms=g.parts.map(options=>matchAny(k,options))
 if(terms.some(t=>!t))return
 if(g.subject){
  if(g.own&&g.parts.length===1){
   // A parent or teacher asking questions nearby does not establish that
   // a child initiated one. Require agency and the learner near the action.
   const action=terms[0]
   let supported=false
   for(let n=k.indexOf(action);n!==-1;n=k.indexOf(action,n+1)){
    const before=k.slice(Math.max(0,n-50),n)
    const actor=Math.max(...learners.map(t=>before.lastIndexOf(t)))
    if(actor>=0&&matchAny(before.slice(actor),agency)){supported=true;break}
   }
   if(!supported)return
  }
  const learner=matchAny(k,learners)
  if(!learner)return
  terms.push(learner)
 }
 return {direct:false,terms}
}
function fits(d,p){
 const {item,book,title}=d,{banned:b}=p
 return (!p.ids.size||p.ids.has(item.id))&&(!p.want.size||p.want.has(item.kind))&&
  (!p.book.size||p.book.has(book))&&(!p.numbers.size||p.numbers.has(item.number))&&
  !b.ids.has(item.id)&&!b.kind.has(item.kind)&&!b.book.has(book)&&!b.number.has(item.number)&&
  !b.chapters.has(book+':'+item.number)&&!b.terms.some(s=>title.includes(s)||book===s)
}
function assess(d,g,p,boost,bodyOnly){
 const {item,title,book}=d
 // An exact locator is enough for browsing. A topical request must still match.
 const titleHit=g&&!p.original&&match(title,g)
 const named=titleHit?.direct
 const mentions=p.ids.has(item.id)?[...new Set([
  ...[...words.segment(title)].map(x=>x.segment).filter(t=>t.length>1),
  ...(item.tags||[]).map(key).filter(t=>t.length>1&&t!==book)
 ])]:[]
 if(p.titleOnly&&g&&!named)return
 let best
 for(const line of d.lines){
  if((p.original||bodyOnly)&&line.field!=='text')continue
  const preliminary=g&&match(line.k,g)
  if(g&&!preliminary&&!titleHit)continue
  const excerpt=snippet(line,preliminary?.terms[0]),visible=key(excerpt)
  if(!visible||p.banned.terms.some(t=>visible.includes(t))||p.quotes.some(t=>!visible.includes(t)))continue
  const hit=g&&match(visible,g)
  if(g&&!hit&&!titleHit)continue
  const direct=!g||!!named||!!hit?.direct
  const terms=direct&&g?[g.full]:hit?.terms||titleHit?.terms||[]
  if(!terms.length&&(p.ids.has(item.id)||p.numbers.size||p.book.size))terms.push(item.title)
  const main=terms.find(t=>visible.includes(key(t)))||terms[0]
  let score=direct?120:40
  if(named)score+=title===g.full?115:42
  else if(titleHit)score+=24
  if(hit)score+=25+Math.max(0,18-Math.floor(visible.indexOf(hit.terms[0])/2))
  if(line.field==='text')score+=12
  if(book&&book===p.preferred)score+=18
  if(boost&&visible.includes(boost))score+=4
  if(g?.subject&&visible.includes(g.subject))score+=6
  if(g?.own){
   if(visible.includes(g.own))score+=10
   if(matchAny(visible,agency))score+=12
   if(/(?:孩子|学生|小朋友|同学|儿童).{0,35}(?:自己|主动|自主|愿意|开始).{0,20}(?:发问|提问|提出问题)/.test(visible))score+=28
  }
  if(p.opening&&/[“「？?]/.test(excerpt))score+=8
  if(excerpt.length>=22)score+=4
  if(excerpt.length<9)score-=18
  if(mentions.length){
   score+=mentions.filter(t=>visible.includes(t)).length*6
   if(excerpt.length===line.raw.length&&excerpt.length>=20)score+=3
  }
  if(best&&score<=best.score)continue
  const {id,kind,source,url}=item
  const ref={id,kind,source,url,title:item.title,field:line.field,excerpt}
  if(main)ref.matched=main
  best={score,ref,direct,terms}
 }
 return best
}
function find(lib,docs,p,boost,limit,fallback=false){
 const groups=p.groups.length?p.groups:[null]
 const lists=groups.map(g=>{
  const candidates=[]
  for(const d of docs){
   if(!fits(d,p))continue
   if(p.lecture&&(fallback?d.item.kind!=='书章':!['演讲','幻灯'].includes(d.item.kind)))continue
   const hit=assess(d,g,p,boost,fallback)
   if(hit)candidates.push(hit)
  }
  return {hits:candidates.sort((a,b)=>Number(b.direct)-Number(a.direct)||b.score-a.score),hasDirect:false}
 })
 const selected=[],ids=new Set(),seen=new Set()
 // Round-robin across explicitly requested topics before taking a second hit.
 for(let turn=0;turn<limit;turn++){
  let more=false
  for(const list of lists){
   while(list.hits.length){
    const hit=list.hits.shift(),x=hit.ref
    if(!hit.direct&&list.hasDirect){list.hits.length=0;break}
    const signature=key(x.title)+'\n'+key(x.excerpt)
    if(ids.has(x.id)||seen.has(signature)||!lib.verify(x))continue
    list.hasDirect=hit.direct
    ids.add(x.id);seen.add(signature);selected.push(hit);more=true
    break
   }
   if(selected.length>=limit)return selected
  }
  if(!more)break
 }
 return selected
}

export function lookupShelf(library,{message,query='',previous=[],limit=3}={}){
 if(typeof message!=='string'||!Number.isSafeInteger(limit)||limit<1)return empty()
 const line=message.slice(0,1200)
 if(!key(line))return empty()
 const index=catalogue(library)
 const p=interpret(index,line,verifiedPrevious(library,previous))
 if(!p)return empty(p===null?'没有找到这个书名或题名。':'')
 if(!p.groups.length&&!p.ids.size&&!p.numbers.size&&p.evidence)
  return empty('还没有能定位这段话的主题或具体篇章。')
 if(!p.groups.length&&!p.ids.size&&(p.titleOnly||!p.book.size&&!p.want.size&&!p.numbers.size))return empty()
 const hintTerm=typeof query==='string'?key(query.slice(0,120)):''
 const boost=includes(key(line),hintTerm)?hintTerm:''
 const count=Math.min(index.docs.length,limit)
 let hits=find(library,index.docs,p,boost,count)
 const fallback=!hits.length&&p.lecture&&p.groups.length>0
 if(fallback)hits=find(library,index.docs,p,boost,count,true)
 if(!hits.length){
  if(p.lecture)return empty('已收录的演讲和课件中没有找到可核对的材料。')
  if(p.original){
   const allowed=index.docs.filter(d=>fits(d,p))
   if(allowed.length&&allowed.every(d=>!d.item.text))return empty('对应资料只收录了摘要，无法提供正文原话。')
   return empty('在本机收录的正文中，没有找到能直接核对这段描述的原文。')
  }
  if(p.want.size===1&&p.want.has('演讲'))return empty('收录的演讲题名和摘要中没有找到依据，无法确认现场是否讲过。')
  return empty()
 }
 const related=fallback||hits.some(h=>!h.direct)
 const sources=hits.map(h=>h.ref)
 const terms=[...new Set(hits.flatMap(h=>h.terms).map(t=>t==='agent'?'Agent':t))]
 const hint=fallback?'收录的演讲和课件中未找到这处表述。以下是相关书章，不能当作课堂原话。':
  related&&sources.every(s=>s.field==='summary')?'按题名或摘要里的相关词定位，未核对正文原话。':
  related?'部分结果按相关词定位，请对照题名和摘录，不宜当作整句原话。':
  sources.every(s=>s.field==='summary')?'这些摘录来自条目摘要。':
  p.ids.size&&sources.some(s=>!key(s.excerpt).includes(key(s.title)))?'按题名定位，摘录取自对应条目，片段中不一定包含完整题名。':''
 return {sources,terms,mode:related?'related':'direct',...(hint?{hint}:{})}
}
