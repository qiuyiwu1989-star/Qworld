import {createVoyage as sail} from './sailing.js'
import {frontier} from './frontier.js'
import {validIsland} from './frontier-land.js'

// Keep the displayed projection independent of an editable proposal. A caller
// may change the very same object in between two update calls.
function snapshot(island){
  if(!validIsland(island))return null
  const {id,seed,biome,plots,details}=island
  return {id,seed,biome,plots:plots.map(p=>({...p})),...(Array.isArray(details)?{details:[...details]}:{})}
}

// Owner entry only. The fixed-route visitor bundle imports sailing.js directly.
export function createVoyage(options){
  return sail(options,{frontier,snapshot})
}
