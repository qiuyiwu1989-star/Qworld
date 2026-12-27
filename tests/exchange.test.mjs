import test from 'node:test'
import assert from 'node:assert/strict'
import {AUDIENCES, FORMAT, LIMITS, STORAGE_KEY, createDesk, readReply, screen} from '../src/exchange/protocol.js'
import {reviewPage} from '../src/exchange/page.js'

const draft = {
  audience:AUDIENCES[0], hours:1, question:'什么条件能够推翻结论？',
  excerpt:'两组使用了相同的例子。', expectation:'一个反例。'
}
const job = () => ({
  id:'island-private-job', status:'ready', created:123, updated:456,
  owner:'privateActor', team:['privateActor'], title:'只在岛上的题目', context:'敏感原稿',
  provider:'privateProvider', history:['hiddenRecord'], memoryIds:['hiddenMemory'],
  versions:[{n:1,output:'原稿里的具体细节',steps:[{actor:'privatePerson'}]}]
})
const reply = (ref, changes = {}) => ({
  format:FORMAT, ref, verdict:'unclear', advice:'目前无法判断，请补一组新例子。', ...changes
})
const file = (data, name = '回评.json') =>
  new File([typeof data === 'string' || data instanceof Uint8Array ? data : JSON.stringify(data)],name)

function setup() {
  const state = {job:job(), now:Date.UTC(2026, 0, 1), denied:false, full:false}
  const store = new Map()
  const storage = () => {
    if (state.denied) throw Error()
    return {
      getItem:key=>store.get(key) ?? null,
      setItem:(key,value)=>{if (state.full) throw Error(); store.set(key,value)},
      removeItem:key=>store.delete(key)
    }
  }
  const open = () => createDesk(()=>state.job, {storage, clock:()=>state.now})
  const desk = open()
  const issue = async (values=draft) => {
    const preview = await desk.prepare(values)
    await desk.issue(preview)
    return preview.packet.ref
  }
  const inspect = ref => desk.inspect(ref,file(reply(ref)))
  return {state,store,open,desk,issue,inspect}
}

test('预览仅包含指定的可见材料，记录不带草稿和原始任务',async()=>{
  const {state,store,desk} = setup()
  const before = structuredClone(state.job)
  const preview = await desk.prepare({...draft, ...state.job, hidden:'不公开的串'})
  assert.deepEqual(Object.keys(preview.packet).sort(),['excerpt','expectation','expires','question','ref'])
  assert.match(preview.packet.ref,/^[0-9a-f]{48}$/)
  assert.equal(preview.packet.expires,state.now + 3_600_000)
  assert.equal(store.size,0)
  assert.throws(()=>{preview.packet.question = '替换内容'},TypeError)
  const html = reviewPage({...preview.packet, id:state.job.id, unknown:'附带隐藏信息'})
  assert.ok(html.startsWith('<!doctype html>'))
  assert.ok(html.includes(draft.question) && html.includes(draft.excerpt) && html.includes(draft.expectation))
  assert.doesNotMatch(html,/只在岛上|敏感原稿|原稿里的|island-private|privateActor|privateProvider|hiddenRecord|hiddenMemory|privatePerson|附带隐藏信息|海鸥|不公开的串/)
  assert.doesNotMatch(html,/<(?:link|iframe|img|script[^>]+src)\b/i)
  assert.ok(!html.includes(preview.record.digest))
  await assert.rejects(desk.issue({...preview}),/重新预览/)
  await desk.issue(preview)
  await assert.rejects(desk.issue(preview),/重新预览/)
  assert.deepEqual([...store.keys()],[STORAGE_KEY])
  assert.doesNotMatch(store.get(STORAGE_KEY),/推翻结论|相同的例子|一个反例|私有|privateActor|privateProvider|原稿里的|hiddenRecord|hiddenMemory|privatePerson/)
  assert.deepEqual(state.job,before)
})

test('空白必填项、超范围期限、私有编号与超长内容拒绝生成，摘录可以为空',async()=>{
  const {desk,store,state} = setup()
  for (const invalid of [
    {question:''}, {expectation:' \n'}, {excerpt:'文'.repeat(1201)}, {hours:0}, {hours:73}, {hours:'1'},
    {audience:'某机构真实全称'}, {question:'privateActor'}, {excerpt:'HIDDENMEMORY'}, {expectation:'hiddenRecord'},
    {excerpt:'island-private-job'}, {question:'<script>alert(1)</script>'}
  ]) await assert.rejects(desk.prepare({...draft,...invalid}))
  assert.equal(store.size,0)
  const {packet} = await desk.prepare({...draft,excerpt:'',hours:72,question:' 甲 & 乙，x < 5？ '})
  assert.equal(packet.question,'甲 & 乙，x < 5？')
  const html = reviewPage(packet)
  assert.match(html,/甲 &amp; 乙，x &lt; 5？/)
  assert.doesNotMatch(html,/<h2>摘录/)
  assert.throws(()=>reviewPage({...packet,ref:'" onload="alert(1)'}))
  assert.throws(()=>reviewPage({...packet,question:'</script>'}))
  state.job.status = 'running'
  await assert.rejects(desk.prepare(draft),/等本稿/)
})

test('敏感内容与隐藏字符在两端使用同一套检查，普通中文和英文建议可用',()=>{
  for (const bad of [
    '邮箱 mail@company.cn', 'ｍａｉｌ＠ｃｏｍｐａｎｙ．ｃｎ', '138-0013-8000', '＋８６ １３８ ００１３ ８０００',
    '联系人：老师', '客户名为未知', '身份证号 123', '保密资料', 'https://internal.invalid', 'javascript:alert(1)',
    'file:///home/test', '/Users/example/file.txt', 'C:\\Users\\test.txt', 'API_KEY = something',
    'Bearer FAKE_SECRET', '密 钥', 'sk-test-fake-example', 'Token: fake', '<img src=x>', '\u202e假装倒序',
    '零宽\u200b空格', '伪造\u0000边界', '\ud800'
  ]) assert.throws(()=>screen(bad, LIMITS.advice), Error, bad)
  assert.equal(screen('第一行\r\n第二行 ',100),'第一行\n第二行')
  assert.equal(screen('This response needs another counterexample before I can make a judgment.',200).startsWith('This'),true)
})

test('输入只接受约定格式与字段，拒收署名、越权、嵌套、重复键、畸形字节和超限文件',async()=>{
  const ref = 'a'.repeat(48)
  const baseline = reply(ref)
  const raw = JSON.stringify(baseline)
  for (const bad of [
    {...baseline,author:'署名'}, {...baseline,action:'accept'}, {...baseline,digest:'other'}, {...baseline,job:'x'},
    {...baseline,format:'unknown'}, {...baseline,ref:'b'.repeat(48)}, {...baseline,verdict:'accepted'},
    {...baseline,verdict:'__proto__'}, {...baseline,verdict:'constructor'}, {...baseline,advice:{}},
    {...baseline,advice:' '}, {...baseline,advice:'a@company.com'}, {...baseline,advice:'甲'.repeat(1001)},
    {...baseline,advice:'<b>伪造签名</b>'}, {...baseline,advice:'\u2066内嵌方向符'},
    [],null,baseline.advice,'{','',new Uint8Array([0xff,0x00]),raw.replace('{','{"__proto__":{},'),
    raw.replace('{','{"ref":"different",'),raw.replace('{','{"\\u0072ef":"different",')
  ]) await assert.rejects(readReply(file(bad),ref))
  await assert.rejects(readReply(file(baseline,'评审.json.html'), ref),/JSON/)
  let opened = false
  await assert.rejects(readReply({name:'太大.json',size:8193,arrayBuffer(){opened=true}},ref),/8 KiB/)
  assert.equal(opened,false)
  const text = reply(ref,{advice:'原话 "甲:乙" 需要补充上下文。\n请再举一个例子。'})
  assert.deepEqual(await readReply(file(JSON.stringify(text,null,2)),ref),text)
})

test('编号与原任务及原浏览器绑定，跨任务、跨实例、删除与清除后均拒绝',async()=>{
  const {state,store,desk,issue,inspect} = setup()
  const a = await issue()
  const b = await issue({...draft,audience:AUDIENCES.at(-1)})
  assert.notEqual(a,b)
  await assert.rejects(desk.inspect(b,file(reply(a))),/编号/)
  await assert.rejects(setup().inspect(a),/找不到/)
  state.job.id = 'another-job'
  assert.deepEqual(await desk.list(),[])
  await assert.rejects(inspect(a),/找不到/)
  await assert.rejects(desk.remove(a,'delete'),/找不到/)
  state.job.id = job().id
  const candidate = await inspect(a)
  await desk.remove(a,'delete')
  await assert.rejects(desk.keep(candidate),/找不到/)
  assert.deepEqual((await desk.list()).map(r=>r.ref),[b])
  store.clear()
  await assert.rejects(inspect(b),/找不到/)
})

test('预览后换稿、同稿内容变化、接收后状态改变，均阻止旧邀请继续使用',async()=>{
  const {state,desk,issue,inspect} = setup()
  const preview = await desk.prepare(draft)
  state.job.versions.push({n:2,output:'下一稿'})
  await assert.rejects(desk.issue(preview),/版本已变/)
  const ref = await issue()
  const candidate = await inspect(ref)
  state.job.versions.at(-1).output = '同编号但内容不同'
  await assert.rejects(inspect(ref),/版本已变/)
  await assert.rejects(desk.keep(candidate),/版本已变/)
  assert.equal((await desk.list())[0].changed,true)
  state.job.versions.at(-1).output = '下一稿'
  state.job.status = 'changes'
  await assert.rejects(inspect(ref),/版本已变/)
  state.job = null
  await assert.rejects(inspect(ref),/不存在/)
})

test('从预览起算，过期边界与本机时钟倒退都拒绝，预览回评期间过期也拒收',async()=>{
  const {state,desk,issue,inspect} = setup()
  const preview = await desk.prepare(draft)
  const ref = await issue()
  --state.now
  await assert.rejects(inspect(ref),/时钟异常/)
  state.now = preview.packet.expires - 1
  const candidate = await inspect(ref)
  ++state.now
  await assert.rejects(desk.issue(preview),/已过期/)
  await assert.rejects(inspect(ref),/已过期/)
  await assert.rejects(desk.keep(candidate),/已过期/)
  assert.equal((await desk.list())[0].state,'已过期')
})

test('撤回后拒收旧回评，跨标签页已打开的核对和删除操作也失效',async()=>{
  const {desk,issue,inspect,open} = setup()
  const ref = await issue()
  const candidate = await inspect(ref)
  const stale = (await desk.list())[0]
  const otherTab = open()
  await otherTab.remove(ref,'revoke')
  assert.equal((await desk.list())[0].state,'已撤回')
  await assert.rejects(inspect(ref),/已撤回/)
  await assert.rejects(desk.keep(candidate),/已撤回/)
  await assert.rejects(desk.remove(ref,'delete',stale),/状态已改变/)
  await desk.remove(ref,'delete')
  assert.deepEqual(await desk.list(),[])
})

test('两处并发收存只允许一次，旧页不能撤回或误删已收存回评，任务完全不变',async()=>{
  const {state,desk,issue,inspect,open,store} = setup()
  const ref = await issue()
  const otherTab = open()
  const stale = (await desk.list())[0]
  const before = JSON.stringify(state.job)
  const a = await inspect(ref)
  const b = await otherTab.inspect(ref,file(reply(ref,{verdict:'revise'})))
  const snapshot = store.get(STORAGE_KEY)
  await assert.rejects(desk.keep({...a}),/重新核对/)
  assert.equal(store.get(STORAGE_KEY),snapshot)
  const results = await Promise.allSettled([desk.keep(a),otherTab.keep(b)])
  assert.equal(results.filter(r=>r.status === 'fulfilled').length,1)
  const accepted = (await open().list())[0]
  assert.equal(accepted.state,'已收存')
  assert.equal(accepted.reply.advice,a.reply.advice)
  await assert.rejects(inspect(ref),/已收存/)
  await assert.rejects(desk.remove(ref,'revoke'),/状态已改变/)
  await assert.rejects(desk.remove(ref,'delete',stale),/状态已改变/)
  assert.equal(JSON.stringify(state.job),before)
  await desk.remove(ref,'delete',accepted)
  assert.equal(store.size,0)
})

test('存储禁用、配额不足或记录损坏均中止，不产生未绑定下载或静默覆盖',async()=>{
  const {desk,state,store,inspect} = setup()
  const preview = await desk.prepare(draft)
  state.denied = true
  await assert.rejects(desk.list(),/本机存储/)
  await assert.rejects(desk.issue(preview),/本机存储/)
  state.denied = false
  state.full = true
  await assert.rejects(desk.issue(preview),/无法保存/)
  assert.equal(store.size,0)
  state.full = false
  await desk.issue(preview)
  const candidate = await inspect(preview.packet.ref)
  const stored = store.get(STORAGE_KEY)
  state.full = true
  await assert.rejects(desk.keep(candidate),/无法保存/)
  assert.equal(store.get(STORAGE_KEY),stored)
  state.full = false
  const [r] = JSON.parse(stored)
  for (const corrupted of ['{','{}', JSON.stringify([r,r]), JSON.stringify([{...r,revoked:false}]),
    JSON.stringify([{...r,received:r.created,reply:reply(r.ref,{author:'冒名'})}])]) {
    store.set(STORAGE_KEY,corrupted)
    await assert.rejects(desk.list(),/损坏/)
    await assert.rejects(desk.keep(candidate),/损坏/)
    assert.equal(store.get(STORAGE_KEY),corrupted)
  }
})
