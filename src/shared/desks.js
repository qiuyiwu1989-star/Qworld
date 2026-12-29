import {regionOf,regionNames} from '../../Qworld/regions.js'
import {position} from './place-names.js'
import {bookable} from './continuity.js'

// A ribbon answers only "can I resume here?" No draft, question, project
// name or role data needs to enter terrain generation or visitor scenes.
export function markedVenues(s){
 const marked=new Set((s.continuity?.bookmarks||[]).map(b=>b.projectId))
 const links=(s.continuity?.links||[]).filter(l=>marked.has(l.projectId))
 return new Set(links.map(l=>l.venueId))
}

// The actual venue id follows a move. Never infer a link from a name or slot.
export function tables(s){
 const projects=new Map((s.projects||[]).map(p=>[p.id,p]))
 const links=new Map((s.continuity?.links||[]).map(l=>[l.venueId,projects.get(l.projectId)]))
 const all=[]
 for(const island of s.atlas?.islands||[])for(const venue of island.plots){
  if(!venue.venueId)continue
  const region=regionOf(venue.slot)
  all.push({islandId:island.id,venueId:venue.venueId,name:venue.name,region,host:venue.host,
   title:[island.name,position[venue.slot]||regionNames[region],venue.name].join(' · '),
   project:links.get(venue.venueId)||null})
 }
 return all
}
export function deskHint(s,project){
 if(project.status!=='open'||tables(s).some(t=>t.project?.id===project.id))return null
 const ids=new Set(project.tasks)
 const seen=new Set(),kinds=new Map()
 const names={research:'书屋',versions:'风车工坊',brief:'画室',check:'风车工坊',notes:'书屋',test:'天文台',round:'咖啡馆',write:'小屋'}
 for(const job of s.jobs){
  if(!ids.has(job.id)||seen.has(job.id)||job.status!=='accepted')continue
  const v=job.versions.at(-1)
  if(!bookable(job,v))continue
  seen.add(job.id)
  const type=names[job.skill]||'小屋'
  kinds.set(type,(kinds.get(type)||0)+1)
 }
 if(seen.size<2)return null
 const kind=[...kinds.entries()].sort((a,b)=>b[1]-a[1])[0][0]
 return {kind,total:seen.size,ids:[...seen],text:'在海边建一座小岛，中间有一间'+kind+'。'}
}
