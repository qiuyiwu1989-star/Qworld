import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { FORMAT, STORAGE_KEY } from '../src/exchange/protocol.js'

const browserPath = process.env.CHROMIUM_PATH || chromium.executablePath()
const root = fileURLToPath(new URL('../', import.meta.url))
const preview = process.env.EXCHANGE_PREVIEW
const job = {
  id:'private_job_1234', title:'未公开任务甲', owner:'privateActor', team:['privateActor'], provider:'privateModel',
  history:['privateHistory'], memoryIds:['privateMemory'], context:'仅本机正文', status:'ready', updated:100,
  versions:[{n:1, output:'原始私有文稿', steps:[{actor:'privateAuthor'}]}]
}
const advice = '第一段缺少对照，请补充一个孩子照读例句的反例。'
const button = (page, name) => page.getByRole('button', {name, exact:true})
const heading = async (page, text) => page.getByRole('heading',{name:text, exact:true}).waitFor()
const screenshot = async (page, name) => {
  if (preview) await page.screenshot({path:join(preview, name + '.png'), fullPage:true})
}
async function save(page, trigger, folder) {
  const [download] = await Promise.all([page.waitForEvent('download'), trigger()])
  const filename = download.suggestedFilename()
  const path = join(folder, filename)
  await download.saveAs(path)
  return {path, filename, content: await readFile(path, 'utf8')}
}

async function ownerShell(folder) {
  const script = `
    import { exchange } from './src/exchange/view.js'
    const job = ${JSON.stringify(job)}
    const original = JSON.stringify(job)
    const sheet = document.querySelector('#sheet')
    const app = {
      state:()=>({jobs:[job]}),
      pop:()=>{window.popped=true},
      render:(title,...nodes)=>{
        document.getElementById('title').textContent=title
        sheet.replaceChildren(...nodes)
        sheet.scrollTop=0
      }
    }
    window.jobUnchanged=()=>JSON.stringify(job)===original
    window.bump=()=>job.versions.push({n:2,output:'另一稿'})
    window.restore=()=>job.versions.pop()
    window.refresh=()=>exchange(app,{id:job.id})
    window.refresh()
  `
  const built = await build({
    stdin:{contents:script, resolveDir:root}, bundle:true, write:false, target:'es2022', minify:true, platform:'browser', format:'esm'
  })
  const css = await readFile(join(root,'src/interface/app.css'),'utf8')
  const path = join(folder,'owner.html')
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
   <meta name="viewport" content="width=device-width,initial-scale=1">
   <style>${css}</style></head>
   <body><div id="main"><div id="view"></div><aside id="panel"><div id="panelHeader"><h1 id="title"></h1></div>
   <div id="sheet"></div></aside></div><div id="toast" hidden></div>
   <script>${built.outputFiles[0].text.replaceAll('</script>', '<\\/script>')}</script></body></html>`
  await writeFile(path,html)
  return pathToFileURL(path).href
}

test('离线双端演练 · 本机预览、独立 HTML、JSON 回传、复核与收存', {
  skip: !process.env.CHROMIUM_PATH && !existsSync(browserPath) && '设置 CHROMIUM_PATH 以运行浏览器演练',
  timeout: 40_000
}, async t => {
  const folder = await mkdtemp(join(tmpdir(),'island-review-'))
  t.after(async () => rm(folder,{recursive:true,force:true}))
  const browser = await chromium.launch({executablePath:browserPath, headless:true})
  t.after(() => browser.close())
  const failures = [], requests = []
  async function isolated(width, height) {
    const context = await browser.newContext({offline:true, acceptDownloads:true, viewport:{width,height}})
    context.on('request',request => {
      if (!/^(?:file|blob):/.test(request.url())) requests.push(request.url())
    })
    const page = await context.newPage()
    page.on('pageerror',error => failures.push(error.message))
    page.on('console',msg => {if (msg.type() === 'error') failures.push(msg.text())})
    page.setDefaultTimeout(4000)
    return page
  }
  const owner = await isolated(1200,1024)
  const reviewer = await isolated(900,980)
  const input = owner.locator('input[type=file]')
  await owner.goto(await ownerShell(folder))
  await heading(owner,'外部评审')
  assert.deepEqual(await owner.locator('textarea').evaluateAll(els => els.map(e => e.value)),['','',''])
  await owner.locator('select').first().selectOption('团队 · 青松')
  await owner.getByLabel('请对方判断什么').fill('如何分辨复述 & 自主提问？')
  await owner.getByLabel('脱敏摘录 · 选填').fill('请发给 user@example.com')
  await owner.getByLabel('希望得到什么').fill('请给一个可操作的反例。')
  await button(owner,'预览可见内容').click()
  await owner.getByRole('alert').filter({hasText:'脱敏'}).waitFor()
  await owner.getByLabel('脱敏摘录 · 选填').fill('观察两轮课堂问答。\n提示次数 < 3。')
  await button(owner,'预览可见内容').click()
  await heading(owner,'下载前核对')
  await screenshot(owner,'owner')
  assert.equal(await owner.evaluate(key => localStorage.getItem(key), STORAGE_KEY),null)
  const html = await save(owner, () => button(owner,'已核对，下载 HTML').click(),folder)
  assert.match(html.filename,/^评审-[a-f0-9]{10}\.html$/)
  assert.match(html.content,/Content-Security-Policy/)
  assert.match(html.content,/复述 &amp; 自主提问/)
  assert.doesNotMatch(html.content,/privateActor|private_job_|privateModel|privateAuthor|privateHistory|privateMemory|青松|未公开任务甲|仅本机正文|原始私有文稿|localStorage|user@example\.com/)
  await input.waitFor()
  const stored = await owner.evaluate(key => localStorage.getItem(key), STORAGE_KEY)
  assert.doesNotMatch(stored,/复述|课堂问答|可操作的反例|仅本机正文|privateMemory|privateModel/)
  await reviewer.goto(pathToFileURL(html.path).href)
  await heading(reviewer,'请帮我看看')
  assert.deepEqual(failures,[])
  assert.equal(await reviewer.locator('input:checked').count(),0)
  assert.equal(await reviewer.evaluate(()=>localStorage.length),0)
  await screenshot(reviewer,'review')
  await button(reviewer,'下载回评 JSON').click()
  await reviewer.locator('#notice').filter({hasText:'选择一个判断'}).waitFor()
  await reviewer.getByLabel('建议修改').check()
  await reviewer.locator('#advice').fill('用微信号联系')
  await button(reviewer,'下载回评 JSON').click()
  await reviewer.locator('#notice').filter({hasText:'脱敏'}).waitFor()
  await reviewer.setViewportSize({width:375,height:780})
  await reviewer.locator('#advice').fill(advice)
  assert.equal(await reviewer.evaluate(()=>document.documentElement.scrollWidth),375)
  await screenshot(reviewer,'mobile')
  const json = await save(reviewer,()=>button(reviewer,'下载回评 JSON').click(),folder)
  const ref = JSON.parse(stored)[0].ref
  assert.deepEqual(JSON.parse(json.content), {format:FORMAT, ref, verdict:'revise', advice})
  assert.equal(json.filename,'回评-' + ref.slice(0,10) + '.json')
  assert.equal(await reviewer.evaluate(()=>localStorage.length),0)
  await reviewer.evaluate(() => {Date.now = () => 8_630_000_000_000_000})
  await button(reviewer,'下载回评 JSON').click()
  await reviewer.locator('#notice').filter({hasText:'到期'}).waitFor()
  assert.equal(await button(reviewer,'下载回评 JSON').isDisabled(),true)

  const injected = JSON.stringify({...JSON.parse(json.content), author:'冒名填写人'})
  await input.setInputFiles({name:'extra.json', mimeType:'application/json',buffer:Buffer.from(injected)})
  await owner.getByRole('alert').filter({hasText:'署名'}).waitFor()
  await input.setInputFiles(json.path)
  await heading(owner,'核对回评')
  assert.equal(await owner.evaluate(key=>localStorage.getItem(key),STORAGE_KEY),stored)
  await button(owner,'取消').click()
  await input.setInputFiles(json.path)
  await heading(owner,'核对回评')
  await owner.evaluate(()=>window.bump())
  await button(owner,'仅收存这份建议').click()
  await owner.getByRole('alert').filter({hasText:'版本已变'}).waitFor()
  assert.equal(await owner.evaluate(key=>localStorage.getItem(key),STORAGE_KEY),stored)
  await owner.evaluate(()=>{window.restore();return window.refresh()})
  await input.setInputFiles(json.path)
  await heading(owner,'核对回评')
  await button(owner,'仅收存这份建议').click()
  await owner.getByText('已收存',{exact:true}).waitFor()
  assert.equal(await owner.evaluate(()=>window.jobUnchanged()),true)
  await owner.reload()
  await owner.getByText('已收存',{exact:true}).waitFor()
  assert.equal(await input.count(),0)
  await owner.locator('summary').click()
  await owner.getByText(advice,{exact:true}).waitFor()
  await screenshot(owner,'received')
  await button(owner,'删除记录').click()
  await button(owner,'确认删除').click()
  await owner.getByText(/已删除这份本机记录/).waitFor()
  assert.equal(await owner.evaluate(key=>localStorage.getItem(key),STORAGE_KEY),null)
  // A second tab can withdraw an invitation that has already reached the review step.
  await button(owner,'新建评审').click()
  await owner.locator('select').first().selectOption('个人 · 白鹭')
  await owner.getByLabel('请对方判断什么').fill('这项判据够明确吗？')
  await owner.getByLabel('希望得到什么').fill('提供一个反例。')
  await button(owner,'预览可见内容').click()
  const replacement = await save(owner,()=>button(owner,'已核对，下载 HTML').click(),folder)
  assert.notEqual(replacement.filename, html.filename)
  await input.setInputFiles(json.path)
  await owner.getByRole('alert').filter({hasText:'编号与这份邀请不符'}).waitFor()
  await reviewer.goto(pathToFileURL(replacement.path).href)
  assert.equal(await reviewer.getByRole('heading',{name:'摘录'}).count(),0)
  await reviewer.getByLabel('资料不足').check()
  await reviewer.locator('#advice').fill('请先提供实际例句。')
  const pending = await save(reviewer,()=>button(reviewer,'下载回评 JSON').click(),folder)
  await input.setInputFiles(pending.path)
  await heading(owner,'核对回评')
  const other = await owner.context().newPage()
  other.setDefaultTimeout(4000)
  await other.goto(owner.url())
  await button(other,'撤回邀请').click()
  await button(other,'确认撤回').click()
  await other.getByText('已撤回',{exact:true}).waitFor()
  await button(owner,'仅收存这份建议').click()
  await owner.getByRole('alert').filter({hasText:'已撤回'}).waitFor()
  await button(owner,'取消').click()
  await owner.getByText('已撤回',{exact:true}).waitFor()
  assert.equal(await input.count(),0)
  assert.equal(await owner.evaluate(()=>window.jobUnchanged()),true)
  assert.deepEqual(failures,[])
  assert.deepEqual(requests,[])
})
