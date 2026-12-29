// Summaries are for the private hand-held journal only. Never send packets,
// excerpts, receipt text, fingerprints or user questions to a character.
export function roleEvidence(relay,id,now=Date.now()){
 const devices=relay.devices.filter(d=>d.role===id)
 const mine=new Map(devices.map(d=>[d.id,d]))
 const receipts=[]
 for(const t of relay.tickets){
  const d=mine.get(t.device)
  if(!d)continue
  receipts.push({ref:t.ref,kind:t.kind,label:d.label,revoked:!!d.revoked,state:t.state,
   created:t.created,at:t.receipts.at(-1)?.at||t.created,expires:t.expires})
 }
 receipts.sort((a,b)=>b.at-a.at)
 return {asOf:now,active:devices.filter(d=>!d.revoked).map(d=>d.label),
  retired:devices.filter(d=>d.revoked).length,count:receipts.length,receipts:receipts.slice(0,8)}
}
