// Offline comparison against an explicitly provided public HTML snapshot.
// No HTTP client, browser, environment credentials or automatic refresh.
import {readFileSync,realpathSync} from 'node:fs'
import {resolve,sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {compileWorkLinks,publicSources} from './build-links.mjs'
import {selections} from './links-reviewed.mjs'
import {expect,productCard,productDetail,slideText,talkSection} from './links-source.mjs'

export function verifyPublicPages(readPage,site) {
  const index=compileWorkLinks(site)
  const sources=publicSources(site)
  const directory=readPage('/products.html')
  const checks=[]
  for (const [i,entry] of selections.entries()) {
    const {id}=entry
    const work=index.works[i]
    const item=sources.byId.get(id)
    const [path,anchor]=entry.path.split('#')
    if (id.startsWith('talk-')) {
      const section=talkSection(readPage(path),path,item.h1,item.date,anchor)
      expect(section.split('\n').some(p=>p.includes(work.preview)),id)
    } else if (id.startsWith('slide-')) {
      const text=html=>slideText(html,path,item.title,item.atom_id)
      const slide=text(readPage(path))
      expect(slide.includes(work.preview) && slide===text(sources.html(path)),id)
    } else {
      // Only accept a detail page already linked by the matching catalogue card.
      productCard(directory,path,item)
      productDetail(readPage(path),path,item)
    }
    checks.push(id)
  }
  return {checked:checks.length,pages:checks.length+1,ids:checks}
}

export function compareSnapshot(snapshot,site) {
  expect(snapshot,'请给出只读公开页面快照目录')
  const root=realpathSync(snapshot)
  return verifyPublicPages(path=>{
    const file=resolve(root,path.slice(1)+(path.endsWith('/')?'index.html':''))
    expect(file.startsWith(root+sep) && realpathSync(file)===file,path)
    return readFileSync(file,'utf8')
  },site)
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url)
  console.log(JSON.stringify(compareSnapshot(process.argv[2],process.argv[3]),null,2))
