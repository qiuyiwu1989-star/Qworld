import {roster,latest,active} from '../shared/catalog.js'
export function localHour(prefs,date=new Date()){
 return prefs.time==='night'?21:prefs.time==='day'?10:date.getHours()
}
// Pure atmosphere. This file never enqueues work, sends a message or edits a record.
export function routine(i,t,hour,weather,motion=true){
 const late=hour>=20||hour<6
 const wet=weather==='rain'||weather==='snow'
 const cycle=late?85:55
 const phase=(t+i*cycle/6+hour*3)%cycle
 if(!motion||t<11||phase>=(late?9:18))return {name:'在屋前',toward:0,side:0}
 const morning=hour<11
 const step=late||wet?.69:morning?1.35:1.77
 return {name:late?'窗前看灯':wet?'檐下散步':morning?'晨间散步':'到广场走走',toward:step,side:(i%2?-1:1)*(late||wet?.26:.53)}
}
export function responsibility(s,id){
 const running=s.jobs.find(j=>j.status==='running'&&j.team.includes(id))
 const queued=s.jobs.find(j=>j.status==='queued'&&j.team.includes(id))
 const waiting=s.jobs.find(j=>j.status==='blocked'?(latest(j).actor||j.owner)===id:j.type!=='chat'&&j.status==='ready'&&j.owner===id)
 const job=running||queued||waiting
 if(!job)return {badge:'',priority:false,busy:false}
 let badge={queued:'排队',blocked:'需处理',ready:'交付'}[job.status]
 const v=latest(job)
 if(running)badge=(v.actor||job.owner)===id?'忙碌':v.steps.some(step=>step.actor===id)?'已交接':'候场'
 return {job,badge,busy:badge==='忙碌',priority:!!running}
}
export function agendaOf(s,id){
 if(id)return s.jobs.find(j=>j.type==='round'&&j.id===id)
 const meetings=s.jobs.filter(j=>j.type==='round'&&!j.trial)
 return meetings.find(j=>active(j.status))||meetings.find(j=>j.status==='ready')||meetings[0]
}
export function seatsFor(s,id){
 const j=agendaOf(s,id)
 const activity=!j?'idle':active(j.status)?'working':j.status==='ready'?'waiting':j.status==='accepted'?'accepted':'idle'
 const participants=[],guests=[]
 for(const key of new Set(j?.team||s.settings.team)){
  const index=roster.findIndex(r=>r.id===key)
  if(index>=0){participants.push(index);continue}
  const guest=s.guests?.find(g=>g.id===key)
  // A historical seat remains attributable after retirement. Only current
  // roles may be invited to a new meeting. Keep private briefings out of 3D.
  if(!guest||guest.status!=='active'&&!(j&&guest.status==='retired'))continue
  guests.push({id:guest.id,name:guest.name,order:participants.length+guests.length,retired:guest.status==='retired'})
 }
 return guests.length?{participants,guests,activity}:{participants,activity}
}
