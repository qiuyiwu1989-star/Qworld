import {readFileSync,realpathSync,mkdirSync,writeFileSync,renameSync,rmSync} from 'node:fs'
import {dirname,resolve,sep} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {compileLibrary} from './build.mjs'
import {defaultLinks,workIndex} from './links.mjs'
import {checkedAt,selections} from './links-reviewed.mjs'
import {expect,origin,localCatalogue,productPreview,slideText,talkSection} from './links-source.mjs'

const defaultSite = fileURLToPath(new URL('../../../qiuyiwu.com/',import.meta.url))
const day=/^\d{4}-\d\d-\d\d$/
const key=s=>s.normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,'').toLowerCase()
const notesById={
  'talk-zhepai-15':['本机与线上实录有版本差异。本段文字在两版中均可找到。'],
  'talk-design-future':['页首标到 2024 年 11 月。具体日期来自演讲目录和文章发布字段。'],
  'slide-atom-0007':['与 atom-0479 主题相近，内容不同。本页侧重人才定义。'],
  'slide-atom-0479':['与 atom-0007 主题相近，内容不同。本页另谈人才差距。'],
  'slide-atom-0733':['数据出自幻灯的转述，未另行核对报告。'],
  'slide-atom-0777':['本页含提示词，只摘录其中的分析问题。']
}
export function publicSources(site=defaultSite) {
  const root=realpathSync(site)
  const read=relative=>{
    const path=resolve(root,relative)
    expect(path.startsWith(root+sep) && path===realpathSync(path),'公开源路径')
    return readFileSync(path,'utf8')
  }
  const rows=(file,field)=>JSON.parse(read(file))[field]
  const byId=new Map()
  function add(id,item) {
    expect(!byId.has(id),id)
    byId.set(id,item)
  }
  for (const t of rows('data/talks-index.json','talks')) add('talk-'+t.slug,t)
  for (const s of rows('slides-html/manifest.json','slides')) add('slide-'+s.atom_id,s)
  localCatalogue(read('products.html'))
  for (const p of rows('data/public/products.json','items')) if (p.status==='live') add('product-'+p.id,p)
  return {
    byId,
    html(path) {
      expect(/^\/(?:speakings\/[a-z0-9-]+\/|slides-html\/atom-\d+\.html)$/.test(path),'登记的实录或幻灯')
      return read(path.slice(1)+(path.endsWith('/')?'index.html':''))
    }
  }
}
function materialize(entry,sources) {
  const {id,path,start,length}=entry
  const original=sources.byId.get(id)
  expect(original,id)
  const [page,anchor]=path.split('#')
  let pageTitle,catalogTitle,preview,previewLabel,date,dateLabel
  const notes=[...(notesById[id]||[])]
  if (id.startsWith('talk-')) {
    const t=original
    expect(t.url===page && day.test(t.date) && t.h1 && t.title,id)
    pageTitle=t.h1
    catalogTitle=t.title
    date=t.date
    dateLabel=id==='talk-design-future'?'实录发布字段':'实录标注日期'
    previewLabel='实录原文摘录'
    const section=talkSection(sources.html(page),page,pageTitle,date,anchor)
    preview=section.slice(start,start+length)
    if (key(pageTitle)!==key(catalogTitle) && key(pageTitle+(t.sub||''))!==key(catalogTitle))
      notes.push('演讲目录另题为《'+catalogTitle+'》。')
  } else if (id.startsWith('slide-')) {
    const s=original
    expect(s.file===path && day.test(s.remade_at) && s.title && s.atom_id,id)
    pageTitle=catalogTitle=s.title
    date=s.remade_at
    dateLabel='HTML 重制日期'
    previewLabel='幻灯文字摘录 · '+s.atom_id
    const body=slideText(sources.html(page),page,pageTitle,s.atom_id)
    preview=body.slice(start,start+length)
  } else {
    const p=original
    expect(id==='product-'+p.id && /^\/products\/[a-z0-9-]+\.html$/.test(path) && p.status==='live',id)
    pageTitle=catalogTitle=p.name
    date=''
    dateLabel='上线日期未标明'
    previewLabel='产品档案摘录'
    preview=productPreview(p)
    notes.push('只核对了本站档案，未访问外部产品服务。')
  }
  expect(preview && preview.length<=480 && (!length || (length===preview.length && !preview.includes('\n'))),id)
  const visible=[pageTitle,catalogTitle,preview,...notes].join('\n')
  expect(visible.isWellFormed() && !/https?:\/\/|\/(?:Users|private|home)\/|[<>]|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b1[3-9]\d{9}\b|(?:api[_-]?key|token|password|secret)\s*[:=]/i.test(visible),id)
  return {id,pageTitle,catalogTitle,preview,previewLabel,date,dateLabel,detailUrl:origin+path,verified:true,checkedAt,notes}
}
export function compileWorkLinks(site=defaultSite,cards=compileLibrary(site)) {
  const sources=publicSources(site)
  const selected=cards.filter(r=>['演讲','幻灯','产品'].includes(r.kind))
  const reviewed=new Set(selections.map(s=>s.id))
  expect(reviewed.size===selections.length && selected.length===reviewed.size && sources.byId.size===reviewed.size,'逐份核对清单')
  const index={version:1,checkedAt,works:selections.map(entry=>materialize(entry,sources))}
  const resolveWork=workIndex(index)
  for (const card of selected) expect(reviewed.delete(card.id) && resolveWork(card),card.id)
  return index
}
export function buildWorkLinks(site=defaultSite,output=fileURLToPath(defaultLinks)) {
  const file=resolve(output)
  expect(file!==fileURLToPath(new URL('../../local/library.json',import.meta.url)),'请使用单独的预览索引文件')
  const index=compileWorkLinks(site)
  mkdirSync(dirname(file),{recursive:true,mode:0o700})
  const temp=file+'.'+process.pid+'.tmp'
  writeFileSync(temp,JSON.stringify(index)+'\n',{flag:'wx',mode:0o600})
  try { renameSync(temp,file) } finally { rmSync(temp,{force:true}) }
  return {checkedAt,works:index.works.length,file}
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url)
  console.log(JSON.stringify(buildWorkLinks(process.argv[2],process.argv[3]),null,2))
