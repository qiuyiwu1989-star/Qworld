// The original six seat numbers remain reserved for their owners whenever
// present. A visitor borrows only a free position; its action always carries
// the visitor's own stable role ID, even when all six positions are borrowed.
const slots=[0,1,2,3,4,5]
const inks=[0x9863c4,0x24969d,0xc84c83,0x587b3c,0x7851a1,0x935735]

export function seatPlan(participants,guests){
  const selected=Array.isArray(participants)?[...new Set(participants)].filter(i=>slots.includes(i)):[]
  const free=slots.filter(i=>!selected.includes(i))
  const plan=selected.map(index=>({index,id:'seat-'+index}))
  const used=new Set(),available=inks.slice()
  for(const guest of Array.isArray(guests)?guests:[]){
    if(free.length===0)break
    const {id,name,order,retired}=guest||{}
    if(typeof id!=='string'||!id.startsWith('guest-')||id.length<7||used.has(id))continue
    if(typeof name!=='string'||!name.trim())continue
    used.add(id)
    let shade=0
    for(const c of id)shade=(shade*31+c.codePointAt(0))%inks.length
    while(!available.includes(inks[shade]))shade=(shade+1)%inks.length
    const coat=inks[shade]
    available.splice(available.indexOf(coat),1)
    const at=Number.isInteger(order)&&order>=0?order:plan.length
    plan.splice(at,0,{index:free.shift(),id:'guest-seat-'+id,guestId:id,name:name.trim(),retired:retired===true,coat})
  }
  if(plan.length||Array.isArray(guests)&&guests.length)return plan
  return slots.map(index=>({index,id:'seat-'+index}))
}
