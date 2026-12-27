import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {roster} from '../src/shared/catalog.js'
import {plazaParty,plazaPositions,meetingSpot} from '../src/world/plaza.js'
import {seatPlan} from '../src/council/seats.js'
import {seatsFor} from '../src/world/routines.js'

const resident=roster.map(r=>r.id)
const guests=Array.from({length:8},(_,i)=>({
  id:'guest-sample-'+i,name:'测试岗位 '+i,status:i===6?'trial':i===7?'retired':'active',goal:'不显示在广场'
}))
const ids=guests.map(g=>g.id)
const synthetic=team=>({jobs:[],guests,settings:{team}})

test('the original six residents still gather by index, even without a guest roster',()=>{
  const s={jobs:[],settings:{team:[]}}
  assert.deepEqual(plazaParty([...resident,resident[1]],s),[0,1,2,3,4,5])
  assert.deepEqual(plazaParty([resident[5],resident[3],resident[5]],s),[5,3])
  assert.deepEqual(plazaPositions([1,5],s),[])
  assert.deepEqual(plazaParty([],s),[])
})

test('only active invited guests enter; mixed parties preserve order, deduplicate and cap at six',()=>{
  const team=[ids[7],ids[6],'guest-unknown',ids[0],resident[1],ids[0],ids[1],resident[3],ids[2],ids[3],ids[4]]
  const s=synthetic(team)
  const got=plazaParty(team,s)
  assert.deepEqual(got,[ids[0],1,ids[1],3,ids[2],ids[3]])
  assert.deepEqual(plazaPositions(got,s).map(g=>g.order),[0,2,4,5])
  assert.equal(JSON.stringify(plazaPositions(got,s)).includes('不显示在广场'),false)
})

test('all 64 role combinations use the same identity and journal colors on the plaza and in council',()=>{
  for(let n=0;n<64;n++){
    const team=resident.map((id,i)=>n&(1<<i)?id:ids[i]).reverse()
    const s=synthetic(team),before=structuredClone(s)
    const party=plazaParty(team,s),seats=plazaPositions(party,s)
    const options=seatsFor(s),hall=seatPlan(options.participants,options.guests)
    assert.deepEqual(party.map(k=>Number.isInteger(k)?resident[k]:k),team)
    assert.deepEqual(seats.map(({order,...rest})=>rest),hall.filter(item=>item.guestId))
    for(const seat of seats)assert.equal(party[seat.order],seat.guestId)
    assert.deepEqual(s,before)
  }
})

test('config removes saved-team departures and paused guests without adding uninvited people',()=>{
  const initial=[resident[1],ids[0],ids[1],ids[2]],s=structuredClone(synthetic(initial))
  const party=plazaParty(initial,s)
  s.guests[1].status='retired';s.settings.team=[ids[1],ids[2],ids[4],resident[1]]
  const retained=plazaParty(party,s,true)
  assert.deepEqual(retained,[1,ids[2]])
  assert.deepEqual(plazaPositions(retained,s).map(s=>s.guestId),[ids[2]])
  s.guests=[]
  assert.deepEqual(plazaParty(retained,s,true),[1])
})

test('one through six participants stand in distinct positions on the existing plaza ring',()=>{
  const center=new Vector3(0,0,1.2)
  for(let count=1;count<=6;count++){
    const targets=Array.from({length:count},(_,i)=>meetingSpot(center,i,count))
    for(const [i,t] of targets.entries()){
      assert(Math.abs(Math.hypot(t.x,t.z-1.2)-2.56)<1e-8)
      for(const q of targets.slice(i+1))assert(t.distanceTo(q)>2.55)
    }
  }
  assert.deepEqual(center.toArray(),[0,0,1.2])
})
