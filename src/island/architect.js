import {landscape,buildings,hues,position,purpose,ornaments} from '../shared/place-names.js'
import {roster} from '../runtime/roster.js'
const hosts=Object.fromEntries(roster.map(r=>[r.id,r.name]))
const group=map=>Object.values(map).map(k=>JSON.stringify(k)).join(' | ')
const fields={scene:landscape,place:position,shape:buildings,shade:hues,use:purpose,host:hosts}
const legend=map=>Object.values(map).join('、')
const rules=Object.entries(fields).map(([key,map])=>key+' ::= '+group(map)).join('\n')
const line=plot=>[position[plot.slot],buildings[plot.kind],plot.name,hues[plot.color],purpose[plot.action],hosts[plot.host]].join('|')
export const describe=island=>[island.name+'|'+landscape[island.biome],...island.plots.map(line)].join('\n')
const format=[
 '第一行 岛名|风景。之后每处一行 位置|建筑|招牌|颜色|用途|接待人，用竖线分隔。',
 '风景有'+legend(landscape)+'。位置有'+legend(position)+'，不能重复。建筑有'+legend(buildings)+'。颜色有'+legend(hues)+'。',
 '用途有'+legend(purpose)+'。读书会用开圆桌，查书用找资料。接待人有范德查书、Claude设计、Kimi复核、iMac技术、M5交接、小邱记忆。',
 '尊重原话的名字，未指定时取简短独特的中文名。岛名和建筑招牌要不同，勿照抄示例。',
 '例子 造一座雪岛，左边有绿屋顶画室，能开会的咖啡馆在中间\n白桦岛|雪地\n左边|画室|白桦画室|薄荷绿|看成果|Claude\n中间|咖啡馆|篝火咖啡|蜂蜜黄|开圆桌|小邱'
].join('\n')

// The model has no commands. It proposes a small, typed sketch. A separate
// pass reconciles the owner's literal constraints with the proposed design.
export function sketchRequest({message,base,mode='new',slot='',count,decorate=false}){
 const row='place "|" shape "|" title "|" shade "|" use "|" host'
 const extra=decorate?' "|" detail':''
 const grammar='root ::= title "|" scene'+extra+' ('+JSON.stringify('\n')+' venue)'+(Number.isInteger(count)?'{'+count+'}':'{1,2}')+
  '\nvenue ::= '+row+'\ntitle ::= [一-鿿a-zA-Z0-9]{2,10}\n'+rules+(decorate?'\ndetail ::= '+group(ornaments):'')
 const instruction=mode==='new'?'为新岛提案。指定的建筑每种一处，没指定建筑时，按照用途设计一到两处场所。':
  mode==='add'?'保留这个岛的岛名和风景。只输出新加的建筑，已有的不要再输出。':
  '改动指定部分，保留其余。'+(slot?'只输出正在修改的这一处，原来的位置是'+position[slot]+'。':'')
 const prompt=[format,base&&'目前的布局\n'+describe(base),instruction,decorate&&'这次第一行采用 岛名|风景|点缀。点缀只选一种，选项是'+legend(ornaments)+'。','岛主的要求\n'+message,'设计草图'].filter(Boolean).join('\n\n')
 return {prompt,options:{grammar,system:'你是懿世界的微缩岛屿设计师。把岛主的生活愿望化为简洁可用的岛屿草图。只输出指定格式的文字，不执行任何操作。',temp:.22,max:260}}
}
const decode=(map,value)=>Object.keys(map).find(k=>map[k]===value)
export function parseSketch(text){
 const [head,...rows]=text.split('\n')
 const [name,scene,detail,...extra]=head.split('|')
 const biome=decode(landscape,scene)
 const good=v=>typeof v==='string'&&/^[一-鿿a-zA-Z0-9]{2,10}$/u.test(v)
 const ornament=decode(ornaments,detail)
 if(!good(name)||!biome||detail!==undefined&&!ornament||extra.length||rows.length>3)return null
 const plots=[]
 for(const row of rows){
  const [where,kind,name,color,action,host,...other]=row.split('|')
  const p={slot:decode(position,where),kind:decode(buildings,kind),name,color:decode(hues,color),action:decode(purpose,action),host:decode(hosts,host)}
  if(!good(name)||Object.values(p).some(x=>!x)||other.length)return null
  plots.push(p)
 }
 return {name,biome,plots,...(ornament?{ornament}:{})}
}
