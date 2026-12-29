// Public display vocabulary. Only these actions can be attached to an island.
import {slots,localSlot,regionOf,regionNames} from '../../Qworld/regions.js'
export const landscape={coast:'海岸',forest:'松林',blossom:'樱花',autumn:'枫林',snow:'雪地',night:'星夜'}
export const ornaments={flowers:'野花',fireflies:'萤火虫',lights:'串灯',bunting:'三角彩旗'}
export const buildings={cottage:'小屋',library:'书屋',cafe:'咖啡馆',studio:'画室',workshop:'风车工坊',lighthouse:'灯塔',garden:'花园',stage:'舞台',observatory:'天文台'}
export const hues={blue:'海蓝',mint:'薄荷绿',coral:'珊瑚红',honey:'蜂蜜黄',violet:'紫罗兰',rose:'玫瑰粉'}
export const lotName={left:'左边',center:'中间',right:'右边'}
export const position=Object.fromEntries(slots.map(s=>[s,(regionOf(s)==='main'?'':regionNames[regionOf(s)])+lotName[localSlot(s)]]))
export const floorName=n=>['','一层','二层','三层'][n]
export const purpose={meet:'开圆桌',library:'找资料',diary:'写日记',exhibits:'看成果',progress:'看里程碑',skills:'用工具',compose:'开委托',memory:'看记忆',timeline:'翻相册',talk:'聊一聊'}
export const preset={
 cottage:['diary','hermes'],library:['library','fande'],cafe:['meet','claude'],studio:['exhibits','claude'],
 workshop:['skills','codex-iMacm5'],lighthouse:['timeline','codex-m5'],garden:['memory','hermes'],
 stage:['meet','claude'],observatory:['progress','kimi-code']
}
export const coastlines=['风铃岛','问津岛','工匠岛','拾光岛']
export const buildExample='在海边建一间蓝屋顶的书屋，叫潮声书屋，可以和范德开读书会。'
