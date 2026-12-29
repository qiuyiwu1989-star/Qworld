import {draftIsland,formatVersion,openWorld,slots,stream,kinds,stackable,biomes,colors,details,regions} from '../index.js'

// A fictional island for experiments. The three names here are identifiers
// in a paper plan, with no authority, service or associated account.
const hosts=['reader','maker','keeper']
const templates={
  cottage:['松果小屋','honey','keeper','diary'],library:['潮声书屋','blue','reader','library'],
  cafe:['落日咖啡馆','coral','reader','meet'],studio:['听风画室','rose','maker','exhibits'],
  workshop:['风车工坊','mint','maker','skills'],lighthouse:['白帆灯塔','coral','keeper','timeline'],
  garden:['小满花园','rose','keeper','memory'],stage:['月牙舞台','violet','maker','meet'],
  observatory:['晚星天文台','violet','reader','progress']
}
export function venue(kind,plots=[]){
  const [label,color,host,action]=templates[kind]
  let name=label,n=2
  while(plots.some(p=>p.name===name))name=label+n++
  return {name,color,kind,host,action}
}
export function example(){
  let id=0
  return draftIsland({
    name:'晴屿',biome:'blossom',seed:229,details:['flowers','lights','bunting'],
    venues:[
      {...venue('library'),levels:2},{...venue('cafe')},venue('lighthouse'),
      {...venue('studio'),region:'north'},{...venue('garden'),region:'north'},
      {...venue('workshop'),region:'east',local:'left'},{...venue('observatory'),region:'east',local:'right'}
    ]
  },hosts,()=> 'e89172e4-9955-4c83-ab95-'+String(++id).padStart(12,'0'))
}
// Pick an original combination rather than saving or fetching a scene.
// Geography, floor counts and placements can be replayed with the same seed.
export function generateIsland(seed,idFactory){
  const random=stream(seed),pick=options=>options[Math.floor(random()*options.length)]
  const biome=pick(biomes)
  const names={coast:'潮汐 白帆 青屿 海盐',forest:'松间 森语 鹿鸣 叶舟',blossom:'春信 花时 晚樱 浅桃',
    autumn:'拾叶 丹枫 金穗 秋声',snow:'雪团 霜花 银松 轻雪',night:'星尘 月光 夜航 星河'}
  const name=pick(names[biome].split(' '))+pick(['岛','湾','洲','小筑'])
  const main=pick(stackable)
  const deck=kinds.filter(k=>k!==main)
  const size=5+Math.floor(random()*4)
  const venues=Array.from({length:size},(_,i)=>{
    const kind=i?deck.splice(Math.floor(random()*deck.length),1)[0]:main
    const levels=stackable.includes(kind)?pick([1,2,3]):1
    return {...venue(kind),color:pick(colors),...(levels>1?{levels}:{}),
      ...(i<3?{region:regions[i],local:'center'}:{})}
  })
  return draftIsland({name,seed,biome,details:details.filter(()=>random()>.43),venues},hosts,idFactory)
}

export function unpack(data){
  const world=openWorld(data,hosts)
  if(world.list().length!==1)throw Error('一次只打开一座样岛')
  const [island]=world.snapshot().islands
  if(island.plots.some(p=>!p.venueId))throw Error('请使用带有场所编号的样岛')
  island.plots.sort((a,b)=>slots.indexOf(a.slot)-slots.indexOf(b.slot))
  return island
}
export const pack=island=>({format:formatVersion,islands:[island]})
