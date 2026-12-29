import {group,kit} from '../rooms/kit.js'
import {paint, footing} from './venue-kit.js'
import {cottage, library, cafe, studio} from './venue-town.js'
import {workshop, lighthouse, observatory} from './venue-towers.js'
import {garden, stage} from './venue-commons.js'
import {venueSpec} from '../../Qworld/terrain.js'

const venues={cottage,library,cafe,studio,workshop,lighthouse,garden,stage,observatory}

// Build before k.bake(): one pick target per plot, including its moving parts.
export function buildVenues(k,layout,obstacles){
  for(const {plot,id,x,z,yaw,spec=venueSpec(plot.kind,plot.levels)} of layout){
    const build=venues[plot.kind]
    const g=group(k.scene,x,0,z,yaw)
    g.name=plot.name
    g.userData.levels=spec.levels
    if(plot.venueId)g.userData.venueId=plot.venueId
    const palette=paint(k,plot)
    footing(k,g,palette,spec.footing)
    build(k,g,palette,spec)
    k.mark(g,id,plot.name,0,spec.anchor,0)
    obstacles?.push([x,z,spec.radius])
  }
}

function sameDecor(a=[],b=[]){
  return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>b[i]===v)
}

// Called after the terrain has been baked. Each building owns its geometry,
// anchor and moving parts. Keep the other buildings and shore alive through
// renames, changes to the programme, host swaps, a new roof or extra floors.
export function mountVenues(k,layout,places){
  function create(lot){
    const part=kit({night:k.night},{part:true})
    part.island={seed:k.island.seed,biome:k.island.biome}
    buildVenues(part,[lot])
    part.bake()
    k.scene.add(part.scene)
    return part
  }
  const parts=layout.map(create)
  k.anchors.push(...parts.map(p=>p.anchors[0]))
  k.animate(null,(t,dt)=>{
    for(const part of parts)for(const frame of part.frames)frame(t,dt)
  })
  function remove(part){
    part.scene.removeFromParent()
    part.dispose()
  }
  function patch(island){
    const {plots}=island
    // A different kind or occupied slot changes clearings and collision
    // radii. In that case let the navigation layer resurvey the whole shore.
    if(k.island.biome!==island.biome||!sameDecor(k.island.details,island.details)||
      plots.length!==layout.length||layout.some(({plot:p},i)=>p.slot!==plots[i].slot||p.kind!==plots[i].kind))return null
    let hosts=false,replaced=false
    for(const [i,lot] of layout.entries()){
      const before=lot.plot,plot=plots[i]
      hosts||=before.host!==plot.host
      lot.plot={...plot}
      if(plot.venueId!==before.venueId||plot.levels!==before.levels||plot.color!==before.color){
        lot.spec=venueSpec(plot.kind,plot.levels)
        const part=create(lot)
        remove(parts[i])
        parts[i]=part
        k.anchors[i]=part.anchors[0]
        replaced=true
      }
      const anchor=k.anchors[i]
      anchor.group.name=anchor.title=places[i].title=plot.name
      if(plot.venueId)anchor.group.userData.venueId=plot.venueId
      else delete anchor.group.userData.venueId
    }
    k.island=island
    return {hosts,replaced}
  }
  return {patch,dispose(){for(const part of parts)remove(part);parts.length=0}}
}
