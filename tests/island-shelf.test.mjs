import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {createLibrary} from '../src/library/index.js'
import {lookupShelf} from '../src/island/shelf.js'

const book='课堂笔记'
const card=(id,kind,title,summary,extra={})=>({id,kind,title,summary,source:kind+'目录',
 url:'https://example.invalid/'+id,tags:[],...extra})
const ch=(id,n,title,text,volume=book)=>card(id,'书章',title,'仅为摘要，不是书中的原句。',{
 source:'《'+volume+'》 第'+n+'章',number:n,book:volume,text})
const lib=createLibrary([
 ch('one',1,'学习的起点','孩子愿意自己提问，主动设想新的可能。\n一段讲好奇心的材料。'),
 ch('two',2,'和孩子一起观察','好奇心始于观察。教师要多提问，鼓励孩子。'),
 ch('three',2,'人机协作笔记','同一个词在另一部书中也有使用。\n学生主动提问是一个观察点。','他山之石'),
 card('lecture','演讲','一场课','学生主动提问，从看见不同开始。'),
 card('slides','幻灯','活动图','人机协作需要分清职责。'),
 card('article','文章','创作札记','真实的人机协作摘要。'),
 card('duplicate','文章','创作札记','真实的人机协作摘要。'),
 card('second','文章','管理的重新定义','管理 Agent 需要有判断标准。'),
 card('irrelevant','文章','智能体经济','这里讲的是市场。'),
 card('tags','产品','小助手','只显示产品简介。',{tags:['好奇心','外星石头']})
])
const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
const ids=r=>r.sources.map(s=>s.id)
function run(library,message,options={}){
 const result=lookupShelf(library,{message,...options})
 assert.ok(['direct','related','none'].includes(result.mode))
 assert.equal(result.mode==='none',result.sources.length===0)
 assert.equal(new Set(ids(result)).size,result.sources.length)
 assert.equal(new Set(result.terms).size,result.terms.length)
 for(const s of result.sources){
  assert.ok(library.verify(s),'unverifiable citation')
  assert.ok(library.get(s.id)[s.field].includes(s.excerpt))
  assert.ok(s.excerpt.trim()&&s.excerpt.length<=156&&s.excerpt.isWellFormed())
  assert.ok(!Object.hasOwn(s,'text')&&!Object.hasOwn(s,'summary')&&!Object.hasOwn(s,'tags'))
  if(s.matched)assert.ok([s.title,s.excerpt].some(t=>norm(t).includes(norm(s.matched))))
 }
 for(const term of result.terms)assert.ok(result.sources.some(s=>[s.title,s.excerpt].some(t=>norm(t).includes(norm(term)))))
 return result
}

test('只有用户提出的主题可以召回，模型编造的题名、索引标签和既往记录不能补造命中',()=>{
 const previous=run(lib,'找好奇心的原文').sources
 for(const message of ['','  ','？？？','查月球奶酪研究所的开业情况','帮我查一个完全不存在的标题',
  '查《完全没有这本书》里关于好奇心的内容','帮我找关于 X 的文章','查外星石头','想找一本不存在的指南']){
  const r=run(lib,message,{query:'好奇心',previous})
  assert.equal(r.mode,'none',message)
  assert.deepEqual(r.terms,[])
 }
 const changed=run(lib,'换个话题，找人机协作的文章',{query:'好奇心',previous})
 assert.deepEqual(ids(changed),['article'])
 assert.deepEqual(changed.terms,['人机协作'])
 assert.equal(run(lib,'查好奇心',{limit:0}).mode,'none')
 assert.equal(run(lib,'查好奇心',{limit:1}).sources.length,1)
 assert.equal(run(createLibrary([]),'查好奇心').mode,'none')
})

test('明示书名、篇章、类型和排除是硬边界。索引摘要不得充作正文',()=>{
 assert.deepEqual(ids(run(lib,'翻翻《课堂笔记》第二章')),['two'])
 assert.deepEqual(ids(run(lib,'找《他山之石》第2章')),['three'])
 assert.equal(run(lib,'找《课堂笔记》第九章').mode,'none')
 assert.equal(run(lib,'找《课堂笔记》学生主动提问的课件').mode,'none')
 assert.deepEqual(ids(run(lib,'不要《课堂笔记》，找学生主动提问的原文')),['three'])
 assert.deepEqual(ids(run(lib,'找好奇心的原文，排除第二章')),['one'])
 assert.deepEqual(ids(run(lib,'找人机协作的课件')),['slides'])
 assert.deepEqual(ids(run(lib,'找《创作札记》')),['article'])
 assert.equal(run(lib,'找人机协作的文章原文').mode,'none')
 assert.equal(run(lib,'找与外星石头有关的产品').mode,'none')
 assert.equal(run(lib,'只看演讲，找好奇心的原文').mode,'none')
 assert.deepEqual(ids(run(lib,'查《课堂笔记》的好奇心，不要文章',{query:'智能体'})).sort(),['one','two'])
})

test('按证据区分讲课、书章和学生活动。教师发问不能证明学生自主提问',()=>{
 const r=run(lib,'从我的课里找让学生主动提问的依据')
 assert.equal(r.mode,'direct')
 assert.deepEqual(ids(r),['lecture'])
 assert.equal(r.sources[0].field,'summary')
 const rr=run(lib,'《课堂笔记》里有哪些孩子自主提问的例子')
 assert.equal(rr.mode,'related')
 assert.deepEqual(ids(rr),['one'])
 assert.ok(rr.terms.includes('提问'))
 const restricted=run(lib,'从我的演讲里找好奇心的依据')
 assert.deepEqual(ids(restricted),[])
})

test('并列主题各有来源，别名必须与限定词共现；同文去重，实测 verify 拒绝时跳过',()=>{
 const r=run(lib,'我写过哪些关于人机协作和智能体管理的文章')
 assert.equal(r.mode,'related')
 assert.deepEqual(ids(r),['article','second'])
 assert.ok(r.sources.every(s=>s.kind==='文章'&&s.field==='summary'))
 assert.ok(r.terms.some(t=>norm(t)==='agent')&&r.terms.includes('管理'))
 const checked=[]
 const guarded={...lib,verify(c){checked.push(c.id);return c.id!=='article'&&lib.verify(c)}}
 const filtered=run(guarded,'查人机协作的文章')
 assert.deepEqual(ids(filtered),['duplicate'])
 assert.ok(checked.includes('article')&&checked.includes('duplicate'))
})

test('换一篇仅排除已验证的上轮条目。点名同一资料时才沿用来源',()=>{
 const previous=run(lib,'找好奇心的原文',{limit:1}).sources
 const rest=run(lib,'换一篇讲好奇心的原文',{previous})
 assert.equal(rest.sources.length,1)
 assert.notEqual(rest.sources[0].id,previous[0].id)
 assert.deepEqual(ids(run(lib,'换一篇',{previous})),ids(rest))
 assert.deepEqual(ids(run(lib,'上一条的原文',{previous})),[previous[0].id])
 const fake=[{...previous[0],excerpt:'编造的好奇心'}]
 assert.equal(run(lib,'换一篇',{previous:fake,query:'好奇心'}).mode,'none')
 assert.equal(run(lib,'换一篇讲好奇心的原文',{previous:fake}).sources.length,2)
 assert.equal(run(lib,'换一篇讲好奇心的原文',{previous:[...previous,...rest.sources]}).mode,'none')
})

test('长问题末尾的请求仍可定位。只给能核对的连续子串，保留标点与完整字符',()=>{
 const text='🍃 '.repeat(105)+'人 机，协 作'+'😀'.repeat(150)
 const shelf=createLibrary([ch('long',5,'一段文字',text)])
 const message='我会再想想。'.repeat(185)+'请帮我查人机协作的原文'
 assert.ok(message.length>1000&&message.length<=1200)
 const r=run(shelf,message,{query:'一本无关的书'})
 assert.deepEqual(ids(r),['long'])
 assert.ok(r.sources[0].excerpt.includes('人 机，协 作'))
 const split=createLibrary([ch('apart',1,'两个主题','前面谈智能体。'+'无'.repeat(180)+'最后讲管理。')])
 assert.equal(run(split,'智能体管理').mode,'none')
})

const publicIndex=new URL('../local/library.json',import.meta.url)
test('本机公开书架实测七道问题。未连接数据库、模型或外部服务',{skip:!existsSync(publicIndex)},()=>{
 const shelf=createLibrary(JSON.parse(readFileSync(publicIndex,'utf8')))
 const find=(message,options)=>run(shelf,message,{query:'完全另一个捏造的标题',...options})
 const opening=find('下周要讲 AI 教育，帮我找个能让学生主动提问的开场')
 assert.equal(opening.mode,'related')
 assert.equal(opening.sources[0].id,'chapter-education-08')
 assert.match(opening.sources[0].excerpt,/我没想法.*开始提问/)
 const classwork=find('从我的课里找让孩子自主提问的依据')
 assert.equal(classwork.mode,'related')
 assert.match(classwork.hint,/书章.*课堂/)
 assert.ok(classwork.sources.every(s=>s.kind==='书章'&&s.field==='text'))
 assert.equal(find('从我的演讲里找让孩子自主提问的依据').mode,'none')
 const articles=find('我写过哪些关于人机协作和智能体管理的文章')
 assert.equal(articles.mode,'related')
 assert.deepEqual(ids(articles),['article-kids-use-ai-best','article-no-management-only-scheduling'])
 assert.ok(articles.sources.every(s=>s.kind==='文章'&&s.field==='summary'))
 const chapter=find('翻翻《AI 认知革命》里让 AI 做 AI 的事这一章')
 assert.deepEqual(ids(chapter),['chapter-revolution-08'])
 assert.equal(chapter.mode,'direct')
 assert.equal(chapter.sources[0].field,'text')
 const alternate=find('换一篇讲好奇心的原文',{previous:chapter.sources,query:'让 AI 做 AI 的事'})
 assert.ok(alternate.sources.length>0)
 assert.ok(alternate.sources.every(s=>s.field==='text'&&s.excerpt.includes('好奇心')))
 assert.equal(find('查月球奶酪研究所的开业情况',{previous:opening.sources,query:'提问'}).mode,'none')
 assert.equal(find('帮我查一个完全不存在的标题',{previous:alternate.sources,query:'好奇心'}).mode,'none')
})

test('限制条件和上文冲突时宁可空白，未知词不会退化成浏览全类别',()=>{
 const previous=run(lib,'查《创作札记》').sources
 for(const message of ['查课堂笔记里智能体管理','查《课堂笔记》第一章的文章','查constructor管理',
  '关于 x 的文章','换一篇讲好奇心的文章','找人机协作的文章，不要书章和文章']){
  assert.equal(run(lib,message,{previous,query:'人机协作'}).mode,'none',message)
 }
 assert.match(run(lib,'《创作札记》的原文').hint,/摘要/)
 const turn=run(lib,'换个话题，找学生主动提问的原文',{previous,query:'人机协作'})
 assert.deepEqual(ids(turn),['three'])
 assert.ok(!turn.terms.includes('人机协作'))
})

test('长段落优先停在完整句末，题名和原始文本不被改写',()=>{
 const raw='好奇心是观察的开端。进入下一轮学习前，我会再问一次。'+'文本'.repeat(130)
 const shelf=createLibrary([ch('whole',6,'读到哪里',raw)])
 const result=run(shelf,'好奇心的原文')
 assert.equal(result.sources[0].excerpt,'好奇心是观察的开端。进入下一轮学习前，我会再问一次。')
})

test('多人先后接手时，资料来源和成稿类型分开。找书后写演讲稿不能改查演讲',()=>{
 const cases=[
  ['先请范德从我的书里找依据，Claude 写一个让学生主动提问的开场，再让 Kimi 挑错。','three'],
  ['从《课堂笔记》找能直接引用的原文，然后请编辑写一篇让孩子自己提问的文章，最后请审稿人把关。','one'],
  ['先让范德从演讲实录里找一条证据，接着 Claude 写个学生主动提问的开场白，Kimi 最后检查。','lecture'],
  ['资料员从文章里查人机协作的出处，写作岗起草一篇演讲稿，最后由校对员来复核。','article'],
  ['先从课件里查人机协作，再请撰稿人写成一篇文章，审稿岗把关。','slides'],
  ['先让范德从我写过的文章里看看有没有讲智能体管理的，Claude 再写人机协作的开场白，Kimi 挑错。','second']
 ]
 for(const [message,id] of cases)assert.deepEqual(ids(run(lib,message,{query:'与需求无关的推荐'})),[id],message)
})

test('岗位名、接手动作、后续草稿话题或模型建议不能替代缺失的原始证据',()=>{
 const previous=run(lib,'人机协作的文章').sources
 for(const message of [
  '范德负责找依据，Claude 负责写作，Kimi 负责挑错。',
  '先让范德从我的书里找依据，Claude写个关于月球奶酪研究所的开场，Kimi把关。',
  '先让范德找外星石头的依据，再让 Claude 写一个关于人机协作的开头，最后 Kimi 挑毛病。',
  '范德查《没有收录的书》的学生主动提问原话，Claude 写提纲。',
  '范德从文章里找人机协作的原文，写手再写一份课件。',
  '请资料员从《课堂笔记》第九章找好奇心的原文，编辑写个开场。',
  '范德只查《他山之石》里讲好奇心的原文，Claude写个学生主动提问的开场，Kimi挑错。',
  '请范德从演讲实录里找证据，Claude 写一个好奇心的开头，Kimi挑错。',
  '先从书里找依据，Claude 写个让学生主动提问的开头。不要《他山之石》。排除《课堂笔记》。'
 ])assert.equal(run(lib,message,{previous,query:'人机协作'}).mode,'none',message)
})

test('讲课回忆需要能核对的题名或摘要。标签或跨段拼接缺少同一处证据',()=>{
 const shelf=createLibrary([
  card('tag','演讲','课程实录','这场课讲的是投资。',{tags:['智能体协同']}),
  card('split','演讲','角色轮换','先介绍智能体。\n下半场谈教学协同。'),
  card('title','文章','当公司只剩一个人','调度工作的时间表。'),
  card('real','演讲','重新看团队','这场课介绍了智能体怎样在同一个环境里协作。')
 ])
 const r=run(shelf,'以前上台分享的时候，我讲过智能体怎么协同吗？翻翻演讲实录，给我一个能回去核对的出处。')
 assert.deepEqual(ids(r),['real'])
 assert.equal(r.mode,'related')
 assert.equal(r.sources[0].field,'summary')
 assert.deepEqual(r.terms,['智能体','协作'])
 const missing=run(shelf,'我记得自己写过一篇说公司里只剩调度了。能帮我把那篇文章找出来，看看当时是怎么说的？')
 assert.equal(missing.mode,'none')
})

test('公开书架的多人备课请求、不同标点和岗位排序都可回到同一段孩子开始提问的原文',{skip:!existsSync(publicIndex)},()=>{
 const shelf=createLibrary(JSON.parse(readFileSync(publicIndex,'utf8')))
 const simple=run(shelf,'下周要讲 AI 教育，帮我找个能让学生主动提问的开场')
 assert.deepEqual(ids(simple),['chapter-education-08'])
 for(const message of [
  '下周要讲 AI 教育，先请范德从我的书里找依据，Claude 写一个让学生主动提问的开场，再让 Kimi 挑错。',
  '范德从我的书里找依据再让Claude写一个让学生主动提问的开场最后请Kimi挑错。',
  '资料员先从《AI 教育》里找一条依据，写作岗负责写一个让学生主动提问的课堂开场，审稿人来把关。',
  '范德，帮我从《AI 教育》里找几条材料。Claude，写一个能让孩子主动提问的开场。Kimi，最后把关。',
  '下周给老师们讲 AI 教育，范德先翻书找依据，Claude 再写一段学生自己提出问题的开头，Kimi 最后挑错。',
  'Claude 写一个让学生主动提问的开场，Kimi 审稿，先请范德从我的书里找一段能回去核对的原文。',
  '准备给老师们讲一堂课，先让范德翻书找案例，Claude 把孩子怎么自己提问写成一个开场，Kimi 最后检查。',
  'Claude 给老师们设计一个能让学生主动提问的开场，范德负责从书里找真实依据，Kimi挑错。',
  '先让范德从我的书里找依据，Claude 写一个给老师的开场，目的是让学生主动提问，再让 Kimi 挑错。',
  '先让范德帮我找一段课堂开场用的例子，要让学生主动提问，再交给Claude写五分钟讲稿。',
  '请范德先翻书找真实案例。Claude 来设计一个让学生主动提问的开场，Kimi 检查。',
  '我想给老师做个五分钟的小分享，先让范德查书找依据，Claude想一个让学生自己提出问题的开头，Kimi检查有没有漏洞。'
 ]){
  const r=run(shelf,message,{query:'提问'})
  assert.deepEqual(ids(r),ids(simple),message)
  assert.equal(r.mode,'related')
  assert.equal(r.sources[0].excerpt,simple.sources[0].excerpt)
  assert.ok(r.terms.includes('提问'))
 }
 for(const tail of ['不要《AI 教育》的内容。','排除第八章。','排除第八章的内容。','只看《AI 转型》。']){
  const message='先让范德从我的书里找依据，Claude写个让学生主动提问的开场，Kimi挑错。'+tail
  assert.equal(run(shelf,message,{query:'提问'}).mode,'none',message)
 }
})

test('公开书架区分公司调度的文章题名、组织协同的书章、真实演讲摘要与未收录的演讲内容',{skip:!existsSync(publicIndex)},()=>{
 const shelf=createLibrary(JSON.parse(readFileSync(publicIndex,'utf8')))
 const find=message=>run(shelf,message,{query:'孤立的模型建议'})
 const article=find('我记得自己写过一篇说公司里只剩调度了。能帮我把那篇文章找出来，看看当时是怎么说的？')
 assert.deepEqual(ids(article),['article-no-management-only-scheduling'])
 assert.equal(article.mode,'related')
 assert.deepEqual(article.terms,['公司','调度'])
 assert.equal(article.sources[0].field,'summary')
 assert.equal(article.sources[0].matched,'调度')
 assert.match(article.hint,/摘要/)
 const speech=find('以前上台分享的时候，我讲过智能体怎么协同吗？翻翻演讲实录，给我一个能回去核对的出处。')
 assert.equal(speech.mode,'none');assert.match(speech.hint,/演讲.*摘要.*无法确认/)
 const organization=find('我想讲 AI 原生组织，请范德先去我的演讲里找出处，然后由 Claude 整理成一篇分享稿，Kimi 挑错。')
 assert.deepEqual(ids(organization),['talk-maker-mindset'])
 assert.equal(organization.sources[0].field,'summary')
 const team=find('下周我要讲组织协同，先从我的书里翻个例子，接着让 Claude 设计一个课堂开头，最后让 Kimi 挑错。')
 assert.deepEqual(ids(team).sort(),['chapter-transformation-09','chapter-transformation-10'])
 const ai=find('范德先从书里帮我找一段关于智能体如何协同的依据，再让 Claude 起草演讲稿，最后由 Kimi 检查。')
 assert.equal(ai.mode,'related')
 assert.ok(ai.sources.length>0&&ai.sources.every(s=>s.field==='text'&&s.excerpt.includes('智能体')&&s.excerpt.includes('协作')))
 const warmup=find('明早给创业者讲人机共生，帮我设计个五分钟的小练习，让他们亲自体验谁出主意、谁拍板。')
 assert.ok(warmup.sources.length>0&&warmup.sources.every(s=>s.excerpt.includes('人机共生')||s.title.includes('人机共生')))
})

test('排除某书中的指定章时，其他章和另一本书的同号章仍可查。明确的查证范围优先于演讲背景',()=>{
 const shelf=createLibrary([
  ch('a1',1,'开头','一段好奇心的原文。','甲册'),
  ch('a2',2,'尾声','这里也有好奇心的叙述。','甲册'),
  ch('b1',1,'旁证','另一个关于好奇心的例子。','乙册')
 ])
 const result=run(shelf,'请范德在书里找好奇心的原文，排除《甲册》第一章的内容，Claude写一篇讲稿，Kimi挑错。')
 assert.deepEqual(ids(result).sort(),['a2','b1'])
 const chosen=run(shelf,'下周要讲甲册，只让范德从《乙册》的书里找好奇心的原文，再让Claude写一个开场。')
 assert.deepEqual(ids(chosen),['b1'])
})

test('要求原文时保留前面的主题，不能把类别里的头几篇当作出处',()=>{
 const shelf=createLibrary([
  ch('first',1,'开篇','这段只谈纸面练习。'),
  ch('title',2,'协作时机','正文从头到尾只说天气。'),
  {...ch('summary',3,'日常练习','这段只谈架构。'),summary:'协作时机写在摘要中。'},
  ch('actual',4,'交接','判断工作交接的时机，先确认各方责任。')
 ])
 for(const message of [
  '我书架上哪本书讲过各方责任？帮我找找原文。',
  '哪本书里提到各方责任？给我一段原文。',
  '哪一本书写过各方责任？请查一下原文。'
 ]){
  const r=run(shelf,message,{query:'纸面练习'})
  assert.equal(r.mode,'direct')
  assert.deepEqual(ids(r),['actual'])
  assert.deepEqual(r.terms,['各方责任'])
  assert.ok(r.sources[0].excerpt.includes('各方责任'))
 }
 for(const message of [
  '我书架上哪本书写过协作时机？帮我找找原文。',
  '请帮我找协作时机的原文。','我书里哪章提过看不见的海岸？帮我找原文。',
  '从我的书里找原文','哪本书有原话？','只查书章，帮我找出处。'
 ]){
  const r=run(shelf,message,{query:'天气'})
  assert.equal(r.mode,'none',message)
  assert.deepEqual(r.terms,[])
 }
 assert.deepEqual(ids(run(shelf,'翻翻《课堂笔记》第二章，给我原文。')),['title'])
})

test('一个情境及其结果需要在同一段内按序出现，单独命中一半、跨段或倒序都不算',()=>{
 const message='我书架上哪本书讲过为什么团队交接凭证，最后核对签名？帮我找找原文。'
 const partial=[
  ch('before',1,'活动','团队交接凭证，准备出发。'),
  ch('after',2,'总结','收好文件，最后核对签名。'),
  ch('split',3,'流程','团队交接凭证。\n最后核对签名。'),
  ch('reverse',4,'方向','最后核对签名。团队交接凭证。'),
  ch('long',5,'案例','团队交接凭证。'+'闲话'.repeat(100)+'最后核对签名。')
 ]
 const none=run(createLibrary(partial),message,{query:'团队交接凭证'})
 assert.equal(none.mode,'none')
 const literal=run(createLibrary([...partial,ch('full',6,'交接工作','团队交接凭证，最后核对签名。')]),message)
 assert.deepEqual(ids(literal),['full'])
 assert.equal(literal.mode,'direct')
 const related=run(createLibrary([...partial,ch('near',7,'两步','团队交接凭证，先查日期，最后核对签名。')]),message)
 assert.deepEqual(ids(related),['near'])
 assert.equal(related.mode,'related')
})

test('明确要求原话或带引号的引文时，近义词不能充当原句，保留被引文字中的否定',()=>{
 const shelf=createLibrary([
  ch('loose',1,'随想','孩子愿意自己提问。'),
  ch('literal',2,'等一等','不要马上给孩子答案。先听他说完。'),
  ch('different',3,'谈话','马上给孩子答案。')
 ])
 assert.equal(run(shelf,'我书架上哪本书讲过孩子主动提问？帮我找找原话。').mode,'none')
 assert.equal(run(shelf,'找“孩子主动提问”的原文。').mode,'none')
 assert.equal(run(shelf,'孩子主动提问的原文').mode,'related')
 const exact=run(shelf,'哪本书写过“不要马上给孩子答案”？帮我查原句。')
 assert.deepEqual(ids(exact),['literal'])
 assert.equal(exact.mode,'direct')
 assert.match(exact.sources[0].excerpt,/不要马上给孩子答案/)
})

test('真实公开正文中没有该会议场景的直接依据，仍能定位另一个有明确文字的段落',{skip:!existsSync(publicIndex)},()=>{
 const shelf=createLibrary(JSON.parse(readFileSync(publicIndex,'utf8')))
 const earlier=run(shelf,'权责不清的原文')
 const question='我书架上哪本书讲过为什么大家开了一天会，最后却没人拍板？帮我找找原文。'
 for(const query of ['','会议','决策瘫痪','权责不清','拍板','无效循环']){
  const r=run(shelf,question,{query,previous:earlier.sources})
  assert.equal(r.mode,'none')
  assert.deepEqual(r.sources,[])
  assert.deepEqual(r.terms,[])
  assert.match(r.hint,/没有找到.*原文/)
 }
 const precise=run(shelf,'我之前在哪本书里提到“权责不清的状态，会导致决策瘫痪或者责任推诿”？帮我查原话。')
 assert.deepEqual(ids(precise),['chapter-revolution-09'])
 assert.equal(precise.mode,'direct')
 assert.equal(precise.sources[0].field,'text')
 assert.ok(precise.sources[0].excerpt.includes('权责不清的状态，会导致决策瘫痪或者责任推诿'))
 const contextual=run(shelf,'我书架上哪本书讲过学生主动提问？帮我找找原文。')
 assert.deepEqual(ids(contextual),['chapter-education-08'])
 assert.equal(contextual.mode,'related')
})

test('询问一处出处时，只有前半句成立不能支持完整说法。明确分开查的两个主题仍可各自定位',()=>{
 const shelf=createLibrary([
  ch('seed',1,'收集种子','采集时需要观察果实。'),
  ch('return',2,'记录季节','后来写下发现。')
 ])
 for(const message of [
  '我书架上哪本书讲过观察果实，后来写下发现？帮我找个出处。',
  '哪本书讲过观察果实，后来写下发现？给我查查来源。',
  '从书里找观察果实，后来写下发现的依据。'
 ])assert.equal(run(shelf,message).mode,'none',message)
 const independently=run(shelf,'请分别找观察果实和写下发现的原文。')
 assert.deepEqual(ids(independently).sort(),['return','seed'])
})
