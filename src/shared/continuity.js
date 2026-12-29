// Pure lookups for the owner's journal. Never put a project or a question in
// the island blueprint, the building agent's prompt or the visitor projection.
export const questionLimit=400

export function venueAt(state,venueId){
 if(typeof venueId!=='string'||!venueId)return null
 for(const island of state.atlas?.islands||[]){
  const place=island.plots.find(p=>p.venueId===venueId)
  if(place)return place
 }
 return null
}

const projectBy=(state,id)=>state.projects?.find(p=>p.id===id)||null
export function projectAt(state,venueId){
 if(!venueAt(state,venueId))return null
 const link=state.continuity?.links.find(l=>l.venueId===venueId)
 return link?projectBy(state,link.projectId):null
}

// Return false for chat, practice, incomplete drafts, unresolved flags and
// uncredited work. A returned draft stays readable after rework/cancellation.
export function bookable(job,version){
 if(!job||!['task','round'].includes(job.type)||job.demo||job.trial||job.pair||job.test||job.simulated)return false
 return !!(version&&job.versions?.includes(version)&&Number.isSafeInteger(version.n)&&version.n>0&&
  ['ready','accepted','changes','rejected','cancelled'].includes(version.status)&&
  version.output?.trim()&&!version.flags?.length&&version.steps?.some(step=>
   job.team.includes(step.actor)&&step.output?.trim()&&!step.tool.startsWith('本机书架 ·')))
}

export function resumeProject(state,projectId){
 const project=projectBy(state,projectId)
 const blank={project,bookmark:null,job:null,version:null,latest:null}
 const bookmark=state.continuity?.bookmarks.find(b=>b.projectId===projectId)
 if(!bookmark||!project?.tasks.includes(bookmark.jobId))return blank
 const job=state.jobs.find(j=>j.id===bookmark.jobId)
 const version=job?.versions.find(v=>v.n===bookmark.n)
 if(!bookable(job,version))return blank
 return {project,bookmark,job,version,latest:job.versions.at(-1)}
}

export const bookmarkFor=(state,projectId)=>resumeProject(state,projectId).bookmark

// Build once from the state displayed for review. The server compares the
// stamps at commit, including writes that remove and later recreate a link.
export function continuityRequest(state,action,{venueId,projectId,jobId,n,question='',attach=false}={}){
 const request={action,projectId,projectUpdated:projectBy(state,projectId)?.updated,
  version:state.continuity?.version??0,atlasVersion:state.atlas?.version??0}
 if(venueId!==undefined)request.venueId=venueId
 if(action==='bookmark'){
  const job=state.jobs.find(j=>j.id===jobId)
  Object.assign(request,{jobId,n,jobN:job?.versions.at(-1)?.n,jobStatus:job?.status,attach})
 }
 if(action==='bookmark'||action==='keep')request.question=question
 return request
}
