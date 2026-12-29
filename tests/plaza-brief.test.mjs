import test from 'node:test'
import assert from 'node:assert/strict'
import {parsePlazaBrief} from '../src/shared/plaza-brief.js'
import {taskPrompt} from '../src/runtime/work.js'
import {roster} from '../src/shared/catalog.js'

const fande=roster.find(p=>p.id==='fande')
const guest={id:'guest-in-class',name:'阿榆',role:'课堂观察',status:'active',goal:'记录孩子提出的问题'}
const team=[fande,guest]
const brief=text=>parsePlazaBrief(text,team)
const s={jobs:[],guests:[guest]}
test('同一句口信先说共同材料，再按在场名字分工。主责顺序、执行者与姓名互不替代',()=>{
 const text='备一节自然课。两张照片里有同一块石头，请阿榆列一条观察标准，再请范德写一句开场白，不提前说答案。'
 const memo=brief(text)
 assert.equal(memo.shared,'备一节自然课。两张照片里有同一块石头')
 assert.equal(memo.title,'备一节自然课')
 assert.equal(memo.goal,'@范德：写一句开场白，不提前说答案。\n@阿榆：列一条观察标准')
 const job={type:'task',title:memo.title,context:memo.shared,team:team.map(p=>p.id),owner:'fande',goal:memo.goal,history:[],provider:'qwen'}
 const replies=job.team.map(actor=>taskPrompt(s,job,actor,[],[]))
 for(const r of replies)assert.ok(r.includes(memo.shared))
 assert.ok(replies[0].includes('开场白')&&!replies[0].includes('观察标准'))
 assert.ok(replies[1].includes('观察标准')&&!replies[1].includes('开场白'))
 assert.deepEqual(team.map(p=>p.name),['范德','阿榆'])
})
test('只处理已选伙伴，不能借口信添加成员、隐式漏派、覆盖同名或截断要求',()=>{
 for(const [text,why] of [
  ['','先说说'],['@新伙伴：直接发布','在场'],['范德写一篇文章','阿榆'],['范德写一句，再请范德写一段。','合在一起'],
  ['@范德：\n@阿榆：写一句','范德'],['“范德写一句，阿榆列一条。','引号'],['试'.repeat(721),'720']
 ])assert.throws(()=>brief(text),new RegExp(why))
 assert.throws(()=>parsePlazaBrief('提个建议',[{name:'M5'},{name:'Ｍ５'}]),/变化/)
})
test('引号中的名字与普通陈述保留在原材料，单人也能当面交代',()=>{
 const quote='请检查原句“开课了，范德写一页，阿榆做记录。”有没有歧义？'
 const input=brief(quote)
 assert.equal(input.shared,quote)
 assert.ok(input.tasks.every(p=>!p.work))
 const solo=parsePlazaBrief('阿榆写下三个可观察的动作。',[guest])
 assert.equal(solo.shared,'')
 assert.equal(solo.goal,'写下三个可观察的动作。')
 assert.equal(parsePlazaBrief('大家认为可行吗？',[guest]).shared,'大家认为可行吗？')
})
test('点名按钮、分行、英文大小写和较长同前缀姓名都指向正确的人',()=>{
 const a={id:'a',name:'Jo'},b={id:'b',name:'Jo Lin'}
 assert.equal(parsePlazaBrief('@jo lin: 复核用词\n＠Jo：检查结构',[a,b]).goal,'@Jo：检查结构\n@Jo Lin：复核用词')
 const data=brief('一起拟题。\n@阿榆：核对范围\n@范德：起草题目')
 assert.equal(data.goal,'@范德：起草题目\n@阿榆：核对范围')
})
test('个人分工里的多行引语不会变成另一人的公共材料',()=>{
 const input=brief('范德改写“前文\n只给这一岗的后文”。阿榆写一个题目。')
 const job={type:'task',title:input.title,context:input.shared,team:team.map(p=>p.id),owner:'fande',goal:input.goal,history:[],provider:'qwen'}
 assert.equal(input.goal.split('\n').length,2)
 assert.ok(!input.shared)
 assert.match(taskPrompt(s,job,fande.id,[],[]),/只给这一岗/)
 assert.doesNotMatch(taskPrompt(s,job,guest.id,[],[]),/只给这一岗/)
})
test('语音漏断句也按可见次序分开，不把同音字猜成收件人',()=>{
 const a=brief('备一节自然课请第一位写一句开场白，再请第二位列一条观察标准。')
 assert.equal(a.shared,'备一节自然课')
 assert.equal(a.goal,'@范德：写一句开场白\n@阿榆：列一条观察标准。')
 assert.equal(brief('请第2位列例子然后请第1位写开场。').goal,'@范德：写开场。\n@阿榆：列例子')
 assert.throws(()=>brief('请第一位写一句，第三位提问。'),/只有2位/)
 assert.throws(()=>brief('背一节自然课请范得写依据开场白，再请阿鱼列一条观察标准。'),/没对上/)
 assert.throws(()=>brief('请范德写开场白，阿鱼列观察标准。'),/还没说到阿榆/)
 const line='检查“听到「请第一位写开场白」，请第二位列一条观察标准”这句话。'
 assert.equal(brief(line).shared,line)
 assert.equal(brief('第一位同学回答过问题吗？').shared,'第一位同学回答过问题吗？')
})
test('逐个点名后追加实际听写控件写入的换行，取消或漏写时不会合并进下一人',()=>{
 const a=brief('@范德：\n写一句开场白。\n@阿榆：\n列一条课堂观察标准。')
 assert.equal(a.goal,'@范德：写一句开场白。\n@阿榆：列一条课堂观察标准。')
 assert.throws(()=>brief('@范德：\n@阿榆：\n列一条课堂观察标准。'),/还没说清/)
})
