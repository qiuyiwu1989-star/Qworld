import {details} from '../shared/atlas.js'

const things={
 flowers:/野花|小花(?!园|圃|亭)|鲜花|花草|花丛|雏菊|花朵|花带|花海|多.{0,4}(?:种|些|点)花(?!园|圃)|种(?:满|点|些|上|几朵)?花(?!园|圃)/,
 fireflies:/萤火虫|萤光|流萤|萤火/,
 lights:/灯串|串灯|一串.{0,3}灯|挂灯|小灯(?!塔)|彩灯|暖灯|灯带|暖光灯|灯泡|点亮.{0,4}灯/,
 bunting:/彩旗|小旗|旗帜|三角旗|一串.{0,3}旗/
}
const absent=/别(?:再)?挂|不要|不用|不想要|不需要|取消|移除|去掉|关掉|收起|撤下|撤掉|拿掉|摘掉|取下|拿走|别放|别加/
const allowed=/来|摆|放|加|挂|多|种|栽|添|布置|装饰|点亮|安上|装上|养|增|开满|开遍|想看|想要|有点|有些|出现|长满|希望有|希望能有|点缀|能看见/
export const decorate=s=>/帮.{0,3}布置|点缀一下|打扮|装饰一下|添点气氛|热闹点|给.{0,7}惊喜/.test(s)

export function ornamentWishes(s){
 const changed=new Map()
 let canAct=false,removesOnly=true
 for(const clause of s.split(/[，。；,;\n]/)){
  const set=details.filter(k=>things[k].test(clause))
  if(absent.test(clause)&&!set.length)removesOnly=false
  if(!set.length)continue
  const off=absent.test(clause)
  if(off||allowed.test(clause))canAct=true
  for(const key of set)changed.set(key,!off)
 }
 return {changed,canAct,removesOnly:removesOnly&&[...changed.values()].includes(false)}
}

export function placeOrnaments(island,wish,suggested,useSuggestion){
 const old=new Set(island.details||[])
 if(useSuggestion&&suggested&&!wish.changed.has(suggested))old.add(suggested)
 for(const [key,on] of wish.changed)if(on)old.add(key);else old.delete(key)
 const next=details.filter(k=>old.has(k))
 if(next.length)island.details=next
 else delete island.details
}
