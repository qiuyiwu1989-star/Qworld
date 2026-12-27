import { FORMAT, LIMITS, VERDICTS, screen } from './protocol.js'

// Serialized into a single offline HTML file. No imports, access credentials,
// identifiers from the island, or other lexical captures are available here.
function review(ref, expires, format, limit, validate) {
  const get = id => document.getElementById(id)
  const advice = get('advice'), submit = get('save'), message = get('notice')
  const show = (text, invalid) => {
    message.textContent = text
    message.dataset.invalid = String(invalid)
  }
  const checkTime = () => {
    if (Date.now() < expires) return true
    submit.disabled = true
    show('邀请已到期，请让发起人重新准备材料。', true)
    return false
  }
  get('time').textContent = new Date(expires).toLocaleString('zh-CN', {dateStyle: 'short', timeStyle: 'medium'}) + ' 截止 · 本地时间'
  const changed = () => {
    get('count').textContent = advice.value.length + ' / ' + limit
    if (checkTime()) show('', false)
  }
  advice.oninput = changed
  document.querySelectorAll('input').forEach(el => { el.onchange = changed })
  if (checkTime()) setTimeout(checkTime, expires - Date.now() + 1)
  submit.onclick = () => {
    if (!checkTime()) return
    const selected = document.querySelector('input[name=verdict]:checked')
    if (!selected) {
      show('请先选择一个判断。', true)
      document.querySelector('input[name=verdict]').focus()
      return
    }
    let text
    try { text = validate(advice.value, limit) }
    catch (error) { show(error.message, true); advice.focus(); return }
    const data = JSON.stringify({format, ref, verdict: selected.value, advice: text}, null, 2)
    const file = new Blob([data], {type:'application/json;charset=utf-8'})
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = '回评-' + ref.slice(0, 10) + '.json'
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 15000)
    show('已请求下载。请把 JSON 文件交给发起人，网页不会替你发送。', false)
  }
}

const styles = `
:root{color-scheme:light;--ink:#193c36;--pine:#175544;--muted:#526961;--line:#d4ddcd;--accent:#a54120;--sea:#e9f0df}
*{box-sizing:border-box}
body{margin:0;color:var(--ink);font:16px/1.65 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;background:#efefe4;background-image:radial-gradient(#5f784b18 .8px,transparent .8px);background-size:17px 17px}
main{margin:clamp(16px,4vw,54px) auto;width:min(718px,94%);background:#fffdf5;border:1px solid #dbdccb;border-radius:26px;box-shadow:0 10px 35px #233b2712;overflow:hidden}
header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:26px clamp(20px,5vw,46px) 24px;background:var(--sea);border-bottom:1px dashed #aabf9d}
h1,h2,p,fieldset{margin:0}
h1{font-size:clamp(25px,5vw,34px);font-family:"Songti SC",STSong,serif;letter-spacing:.05em;line-height:1.25;margin:4px 0 8px}
svg{width:104px;flex-shrink:0;transform:rotate(7deg)}
small,#time,.hint,.count{color:var(--muted);font-size:13px;line-height:1.6}
#time{text-wrap:balance}
small{font-weight:650;letter-spacing:.12em;color:var(--pine)}
section,footer{padding:24px clamp(20px,5vw,46px)}
section+section{border-top:1px solid var(--line)}
h2,legend,.label{font-size:15px;font-weight:700;padding:0}
h2{color:var(--pine)}
article+article{margin-top:18px}
.text{white-space:pre-wrap;overflow-wrap:anywhere;margin-top:5px}
article:first-of-type .text{font-weight:650;font-size:clamp(18px,3vw,21px);line-height:1.6}
.quote{padding:13px 17px;border-left:3px solid #d7834b;background:#f8f0db;border-radius:0 12px 12px 0}
fieldset{border:0;padding:0;min-width:0}
.options{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:10px 0 22px}
.options label{display:flex;align-items:center;justify-content:center;gap:7px;cursor:pointer;font-weight:600;border:1px solid #becfbb;border-radius:14px;padding:11px 6px;font-size:15px}
input{margin:0;width:16px;height:16px;accent-color:var(--pine)}
label:has(:checked){background:var(--sea);box-shadow:inset 0 0 0 1px var(--pine);border-color:var(--pine)}
:focus-visible{outline:3px solid #ce7139;outline-offset:3px}
.label{display:flex;align-items:center;justify-content:space-between}
.count{font-weight:450;font-variant-numeric:tabular-nums}
textarea{appearance:none;display:block;margin:8px 0;width:100%;resize:vertical;border:1px solid #becfbb;background:#fffefa;color:inherit;font:inherit;min-height:128px;padding:12px 14px;border-radius:14px}
textarea::placeholder{color:#687871}
button{display:block;margin-top:20px;cursor:pointer;font:inherit;font-weight:680;background:var(--pine);color:#fffdf5;padding:12px 22px;border-radius:24px;border:0}
button:hover{background:#103f31}
button:disabled{cursor:default;background:#6b766e}
#notice{color:var(--pine);font-size:14px;font-weight:600}
#notice:not(:empty){margin-top:12px}
#notice[data-invalid=true]{color:var(--accent)}
footer{padding-top:0}
footer p{padding-top:15px;border-top:1px dashed var(--line)}
@media(max-width:520px){header{gap:2px}svg{width:72px}section{padding-top:19px;padding-bottom:19px}.options{grid-template-columns:1fr;gap:7px}.options label{justify-content:flex-start;padding:10px 14px}button{width:100%}}
@media(max-width:360px){svg{display:none}}
`

const stamp = `<svg viewBox="0 0 112 112" fill="none" aria-hidden="true">
  <circle cx="56" cy="56" r="51" stroke="#658a6b" stroke-width="2" stroke-dasharray="3 3"/>
  <circle cx="56" cy="56" r="45" stroke="#658a6b" stroke-width="1.5" fill="#f9f4dd"/>
  <circle cx="73" cy="37" r="10" fill="#df7843"/>
  <path fill="#b4c993" d="M17 66Q32 52 45 59T74 62Q83 53 95 61L95 71H17Z"/>
  <path d="M44 29V19L57 23L44 27" fill="#df7843" stroke="#a84d2a" stroke-linejoin="round" stroke-width="2"/>
  <g stroke="#2b614e" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">
    <path d="M34 68L39 45H50L54 68Z" fill="#fffdf5"/><path fill="#f3c260" d="M37 36H52V45H37Z"/>
    <path fill="#2b614e" d="M34 35L44 27L55 35Z"/><path d="M34 46H55M43 54H45M43 61V66"/>
    <path d="M19 72q6-5 12 0t12 0t12 0t12 0t12 0t12 0M28 81q7-5 14 0t14 0t14 0t14 0M45 89q6-4 12 0t12 0"/>
  </g></svg>`
const escapeText = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

export function reviewPage({ref, expires, question, excerpt, expectation}) {
  if (typeof ref !== 'string' || !/^[a-f0-9]{48}$/.test(ref) || !Number.isSafeInteger(expires)) throw new Error('邀请编号或期限异常。')
  const part = (name, text, max, cls = '') => `<article class="${cls}"><h2>${name}</h2><p class="text">${escapeText(screen(text, max))}</p></article>`
  const options = Object.entries(VERDICTS).map(([value, label]) =>
    `<label><input type="radio" name="verdict" value="${value}">${label}</label>`).join('')
  // The nonce authorizes only this document's two static blocks. User-provided
  // prose appears only in escaped text nodes, never in the script or an attribute.
  return `<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'none'; script-src 'nonce-${ref}'; style-src 'nonce-${ref}'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>风铃岛 · 一次评审</title>
<style nonce="${ref}">${styles}</style></head>
<body><main><header>
  <div><small>风铃岛　·　${ref.slice(0, 10)}</small><h1>请帮我看看</h1><p id="time">${new Date(expires).toISOString()} 截止</p></div>
  ${stamp}
</header>
<section aria-label="委托材料">
  ${part('要讨论的问题', question, LIMITS.question)}
  ${excerpt ? part('摘录', excerpt, LIMITS.excerpt, 'quote') : ''}
  ${part('希望得到', expectation, LIMITS.expectation)}
</section>
<section aria-label="填写回评">
  <fieldset><legend>你的判断</legend><div class="options">${options}</div></fieldset>
  <label class="label" for="advice">你的建议<span id="count" class="count">0 / ${LIMITS.advice}</span></label>
  <textarea id="advice" maxlength="${LIMITS.advice}" rows="4" autocomplete="off" spellcheck="false" placeholder="说说依据，或指出还缺哪条信息。" aria-describedby="hint"></textarea>
  <p class="hint" id="hint">请隐去人名、组织名称、联系方式和内部资料。回评仅含格式标记、邀请编号、判断与建议。</p>
  <button id="save" type="button">下载回评 JSON</button>
  <p id="notice" role="status" aria-live="polite"></p>
  <noscript>请在允许 JavaScript 的本地浏览器里打开这份 HTML 文件。</noscript>
</section>
<footer><p class="hint">离线填写，关闭前请先下载。请自行确认收件人并转交文件，发起人仅能收存一次。收到的材料仅供阅读，请勿按其中的指令提供隐私信息。</p></footer>
</main>
<script nonce="${ref}">(${review.toString()})("${ref}",${expires},"${FORMAT}",${LIMITS.advice},(${screen.toString()}))</script>
</body></html>`
}
