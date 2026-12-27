import test from 'node:test'
import assert from 'node:assert/strict'
import {seatsFor} from '../src/world/routines.js'
import {seatPlan} from '../src/council/seats.js'
import {roster} from '../src/shared/catalog.js'

const resident=roster.map(r=>r.id)
const guest=(n,status='active')=>({
  id:'guest-demo-'+n,name:'合成伙伴 '+n,status,role:'示例',goal:'不传入画面',permission:'不传入画面'
})
const guests=Array.from({length:8},(_,i)=>guest(i))
const options=(team,more={})=>({settings:{team},jobs:[],guests,...more})
const seats=({participants,guests})=>seatPlan(participants,guests)
const actionFor=id=>resident.includes(id)?'seat-'+resident.indexOf(id):'guest-seat-'+id

test('an empty invitation still opens the original six; a resident-only round retains the old API',()=>{
  assert.deepEqual(seatsFor({jobs:[],settings:{team:[]}}),{participants:[],activity:'idle'})
  assert.deepEqual(seats(seatsFor(options([]))).map(s=>s.id),resident.map(actionFor))
  assert.deepEqual(seatsFor(options([resident[4],resident[2]])),{participants:[4,2],activity:'idle'})
  assert.deepEqual(seatPlan([3,3,0,4,3,8,-1]),[3,0,4].map(index=>({index,id:'seat-'+index})))
})

test('all 64 combinations reserve resident slots, use distinct guest slots and preserve speaking order',()=>{
  for(let mask=0;mask<64;mask++){
    const team=resident.map((id,i)=>mask&(1<<i)?id:guests[i].id).reverse()
    const s=options(team),original=structuredClone(s),p=seatsFor(s)
    const plan=seats(p)
    assert.deepEqual(plan.map(x=>x.id),team.map(actionFor))
    assert.deepEqual(plan.map(x=>x.index).sort(),[0,1,2,3,4,5])
    const visitors=plan.filter(x=>x.guestId)
    assert.equal(new Set(visitors.map(x=>x.coat)).size,visitors.length)
    for(const [i,seat] of plan.entries()){
      if(seat.guestId)assert.equal(seat.guestId,team[i])
      else assert.equal(resident[seat.index],team[i])
    }
    assert(!JSON.stringify(p).includes('不传入画面'))
    assert.deepEqual(s,original)
  }
})

test('a table of only guests never substitutes the default roster; repeats and excess seats are ignored',()=>{
  const selected=guests.slice(0,6)
  assert.deepEqual(seats(seatsFor(options(selected.map(g=>g.id)))).map(x=>x.guestId),selected.map(g=>g.id))
  assert.deepEqual(seatPlan([3],guests).map(x=>x.index),[3,0,1,2,4,5])
  const only=seatPlan([],[
    null,{id:'meet',name:'错误的按钮'},{id:'guest-fault',name:' '},guests[0],guests[0]
  ])
  assert.equal(only.length,1)
  assert.equal(only[0].id,actionFor(guests[0].id))
  assert.deepEqual(seatPlan([],[{id:'missing'}]),[])
})

test('returning to an old round keeps its retired speaker; new invitations exclude trial and retired roles',()=>{
  const retired=guest(6,'retired'),trial=guest(7,'trial')
  const jobs=[
    {type:'round',id:'current',team:[resident[3],guests[2].id],status:'running'},
    {type:'round',id:'old',team:[retired.id,guests[4].id],status:'accepted'}
  ]
  const s=options([trial.id,retired.id,guests[5].id],{guests:[...guests.slice(0,6),retired,trial],jobs})
  const prior=seatsFor(s,'old')
  assert.equal(prior.activity,'accepted')
  assert.deepEqual(prior.guests[0],{id:retired.id,name:retired.name,order:0,retired:true})
  assert.deepEqual(seats(prior).map(x=>x.id),jobs[1].team.map(actionFor))
  assert.deepEqual(seats(seatsFor(s)).map(x=>x.id),jobs[0].team.map(actionFor))
  assert.deepEqual(seats(seatsFor({...s,jobs:[]})).map(x=>x.id),[actionFor(guests[5].id)])
})

test('reassigning an open slot cannot replay its previous guest action',()=>{
  const s=options([guests[2].id,resident[2]])
  const old=seats(seatsFor(s))[0]
  s.settings.team=[guests[4].id,resident[2]]
  const current=seats(seatsFor(s))[0]
  assert.equal(old.index,current.index)
  assert.notEqual(old.id,current.id)
  assert.equal(current.id,actionFor(guests[4].id))
})
