import {group} from '../rooms/kit.js'
import {paint, footing} from './venue-kit.js'
import {cottage, library, cafe, studio} from './venue-town.js'
import {workshop, lighthouse, observatory} from './venue-towers.js'
import {garden, stage} from './venue-commons.js'

const venues={cottage,library,cafe,studio,workshop,lighthouse,garden,stage,observatory}

// Build before k.bake(): one pick target per plot, including its moving parts.
export function buildVenues(k,layout,obstacles){
  for(const {plot,id,x,z,yaw} of layout){
    const build=venues[plot.kind]
    const g=group(k.scene,x,0,z,yaw)
    g.name=plot.name
    const palette=paint(k,plot)
    footing(k,g,palette,plot.kind==='garden'?1.527:1.475)
    const [height,radius]=build(k,g,palette)
    k.mark(g,id,plot.name,0,height,0)
    obstacles.push([x,z,radius])
  }
}
