import {roster} from '../shared/catalog.js'

// A parent is fixed when a new task is submitted. Later revisions and repeated
// events on either side do not create another transfer. The original actors are
// the people the user picked, who need not include the upstream lead.
export function handoffs(s){
 const people=new Set([...roster,...(s.guests||[]).filter(g=>g.status!=='trial')].map(x=>x.id))
 const jobs=new Map()
 for(const job of s.jobs){
  if(job.type==='chat'||job.trial||job.demo||job.test||job.simulated||jobs.has(job.id))continue
  jobs.set(job.id,job)
 }
 const dirs=new Map()
 for(const job of jobs.values()){
  const ref=job.parent
  if(!ref||job.type!=='task'||ref.id===job.id||!people.has(job.owner))continue
  const source=jobs.get(ref.id),version=source?.versions.find(v=>v.n===ref.n)
  if(!version?.output?.trim()||!Array.isArray(ref.actors))continue
  const supplied=new Set(version.steps.filter(step=>step.output?.trim()).map(step=>step.actor))
  for(const from of new Set(ref.actors)){
   if(from===job.owner||!people.has(from)||!supplied.has(from))continue
   const key=from+'/'+job.owner
   if(!dirs.has(key))dirs.set(key,{from,to:job.owner,records:[]})
   dirs.get(key).records.push({job,source,version,at:job.created})
  }
 }
 const pairs=[...dirs.values()]
 for(const pair of pairs)pair.records.sort((a,b)=>b.at-a.at)
 return pairs.sort((a,b)=>b.records[0].at-a.records[0].at)
}

// Multiple people can supply one task. Count tasks once, even after filtering.
export function transferTotals(pairs){
 const jobs=new Map()
 for(const pair of pairs)for(const {job} of pair.records)jobs.set(job.id,job)
 return {total:jobs.size,accepted:[...jobs.values()].filter(j=>j.status==='accepted').length}
}
