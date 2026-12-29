// The model proposes appearance. Only explicit owner choices can change a
// shore/height, and old conversations without spatial context start on main.
import {regions,regionNames,regionOf,localSlots,slotFor} from '../../Qworld/regions.js'
import {stackable} from '../../Qworld/schema.js'

const areaWords=new RegExp(Object.values(regionNames).join('|'))
export const areaIn=text=>{
 const name=text.match(areaWords)?.[0]
 return name&&regions.find(r=>regionNames[r]===name)
}
export const areaOf=site=>site?.slot?regionOf(site.slot):site?.region||'main'
export const otherArea=s=>/(?:西岸|南岸|东岸|西湾|南湾|北湾|西区|北区|南区|东区|西海岸|南海岸|东海岸|北海岸)(?!码头)/.test(s)
export const areaHelp='这里有主岸、北岸和东湾。想建在哪一处？可以说“在北岸加一间书屋”。'
export const capacityHelp=(area,plots=[])=>{
 const alt=regions.find(r=>r!==area&&plots.filter(p=>regionOf(p.slot)===r).length<localSlots.length)
 const hint=alt?'也可以说“在'+regionNames[alt]+'加一间书屋”。':'可以先改建一处，或另造一座岛。'
 return regionNames[area]+'有左、中、右三个位置，这次放不下了。'+hint
}
export const centerFirst=area=>['center','left','right'].map(local=>slotFor(area,local))

const levelCount=/([零〇一两二三四五六七八九十百千万半单双多几\d]+(?:[.点]\d+)?)\s*(?:层(?:楼)?|楼(?!层|房|梯|顶))/g
const numbers={单:1,一:1,双:2,两:2,二:2,三:3}
const plus=/(?:增加|加盖|加建|加高|增高|增建|扩建|升高|叠加|多盖|多建|多加|再盖|再添|再建|再来|再高|高出|盖|建|添|加|增|升|叠|多)\s*$/
const minus=/(?:降低|减少|减去|减掉|减|降|少)\s*$/
const toLevel=/(?:到|为|至|成|回|改|提高|来个|做成|换作|变作)\s*$/
export const asksHeight=s=>/(?:加层|增层|楼层|加高|增高|层高|往上扩|再高些|高一点)/.test(s)
export const levelHelp='小屋、书屋、画室和咖啡馆可以是一层、二层或三层。其他建筑先保留原造型。'
export const hasLevel=s=>s.search(levelCount)>=0
export function heightSubject(s){
 const last=[...s.matchAll(levelCount)].at(-1)
 if(!last)return
 const subject=s.slice(0,last.index)
 if(plus.test(subject)||minus.test(subject)||toLevel.test(subject))return subject
}

// Parse once per named location. Reject long/ambiguous values instead of
// truncating them to the last digit or treating "四层" as a facade color.
export function heightOf(s,current){
 const matches=[...s.matchAll(levelCount)]
 if(!matches.length)return {}
 const m=matches.at(-1)
 const before=s.slice(0,m.index)
 if(matches.length>1&&!/(?:到|为|成|至|回)$/.test(before))return {issue:levelHelp}
 if(/[-－负第]$/.test(before)||/^(?:半|以上|以下)/.test(s.slice(m.index+m[0].length)))return {issue:levelHelp}
 const n=numbers[m[1]]||(/^[123]$/.test(m[1])?Number(m[1]):0)
 if(!n)return {issue:levelHelp}
 const levels=current&&minus.test(before)?current-n:current&&plus.test(before)?current+n:n
 if(levels<1||levels>3)return {issue:levelHelp}
 return {levels}
}
export function allowedHeight(kind,height){
 return height.issue||height.levels&&!stackable.includes(kind)&&levelHelp
}
export function setHeight(plot,n){
 if(n>1)plot.levels=n
 else delete plot.levels
}
