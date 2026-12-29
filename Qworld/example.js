// Portable data only. No files, engine sockets or live account needed.
import {draftIsland,openWorld,formatVersion,regionNames,survey} from './index.js'
const hosts=['reader','maker','keeper']
const island=draftIsland({
  name:'晴屿',seed:126,biome:'blossom',details:['flowers','lights'],
  venues:[
    {name:'潮声书屋',kind:'library',color:'blue',host:'reader',action:'library',levels:2},
    {name:'听风画室',kind:'studio',region:'north',color:'coral',host:'maker',action:'exhibits'},
    {name:'晚潮灯塔',kind:'lighthouse',region:'east',color:'mint',host:'keeper',action:'timeline'}
  ]
},hosts)
const world=openWorld({format:formatVersion,islands:[island]},hosts)
for(const region of world.list()[0].regions){
  const plan=survey(world.load(island.id,region))
  for(const {x,z,spec,plot} of plan.layout)
    console.log(regionNames[region],plot.name,spec.levels+' 层',x.toFixed(2),z.toFixed(2))
}
