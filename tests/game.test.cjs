const test=require('node:test')
const assert=require('node:assert/strict')
require('../assets/city.js')
require('../routing.js')
require('../legacy.js')
require('../night.js')
require('../day.js')
require('../game.js')
const {createServer}=require('../server.cjs')
require('../banter.js')
function action(s,...a){assert.ok(Game.act(s,...a),a.join(' '))}
// Wrap a prior day's journal once for each intervening rules version.
function legacyFrom(version,actions){
  let journal=version===2?actions:{actions}
  for(let v=version+1;v<Game.rules;v++)journal={actions:[],legacy:journal}
  return journal
}
function step(s){
  if(s.event)action(s,'choose',0)
  else if(s.job)action(s,'tick',s.job.left)
  else if(s.plan.length&&!Game.canDepart(s))action(s,'station',Game.stationsByTime(s)[0].index)
  else if(s.plan.length)action(s,'ride')
  else if(s.time>=1200)action(s,'rest',Game.END-s.time)
  else if(s.time>=810&&s.time<1020)action(s,'rest',1020-s.time)
  else if(s.stamina<380||s.tired)action(s,'rest',s.stamina<280?30:15)
  else if(s.bike&&s.power<3300&&s.time<1180)action(s,'station',Game.stationsByTime(s)[0].index)
  else{
    const best=s.offers.map(o=>[o,Game.preview(s,o)])
      .filter(([,p])=>s.time+p.time<=1200&&!p.blocked)
      .sort(([a,p],[b,q])=>b.pay*b.units/(q.time+2*q.late)-a.pay*a.units/(p.time+2*p.late))[0]
    if(best)action(s,'take',best[0].id)
    else action(s,'tick',1)
  }
}
test('graph: every merchant and recipient reachable, route choices matter',()=>{
  const s=Game.create(41)
  let different=0
  for(const a of Game.shops)for(const b of Game.homes){
    const short=Roads.route(a.node,b.node,'short'),fast=Roads.route(a.node,b.node,'fast')
    assert.equal(fast.points.at(-1).id,b.node)
    assert.ok(short.meters<=fast.meters+1)
    assert.ok(short.minutes>=fast.minutes)
    if(short.minutes>fast.minutes)different++
  }
  assert.ok(different>0)
  assert.ok(Roads.traffic.length>=3)
  assert.ok(Game.preview(s,s.offers.find(o=>o.id===1)).time<24)
})
test('live market, competition, rest, expiration and closing',()=>{
  const s=Game.create(12),a=s.offers[0],b=s.offers[2]
  action(s,'take',a.id)
  action(s,'tick',10)
  assert.ok(s.offers.some(o=>o.id>3))
  action(s,'rest',Math.max(1,b.expires-s.time))
  assert.equal(Game.act(s,'take',b.id),false)
  assert.ok(s.missed>=1&&s.lastTaken.rider)
  assert.equal(s.active.length,1)
  assert.equal(s.active[0].deadline,a.deadline)
  action(s,'rest',Game.END)
  assert.equal(s.time,Game.END);assert.ok(s.over)
  assert.equal(s.offers.length,0)
  assert.equal(s.cash,0)
  assert.equal(Game.act(s,'take',1),false)
  assert.equal(Game.act(s,'rest',1),false)
  assert.deepEqual(s,Game.replay(s.seed,s.actions))
})
test('unlimited stack, scalable optimizer and delivery precedence',()=>{
  const s=Game.create(99)
  for(let i=0;i<28;i++){
    for(const o of s.offers)action(s,'take',o.id)
    action(s,'tick',6)
  }
  assert.ok(s.active.length>=14)
  assert.equal(Game.act(s,'move',1,0),false)
  action(s,'optimize')
  assert.ok(Game.valid(s.plan,s.active))
  assert.equal(s.plan.length,2*s.active.length)
  action(s,'ride')
  const st=s.plan[0]
  assert.equal(Game.act(s,'move',0,1),false)
  action(s,'optimize')
  assert.equal(s.plan[0],st)
  while(!s.over&&s.plan.length)step(s)
  assert.ok(s.history.length>3)
  assert.ok(s.history.some(o=>o.late&&o.fine&&o.bad&&o.penalty))
  assert.deepEqual(Game.replay(s.seed,s.actions),s)
})
test('opening combo, continuous ride, pause at next stop, replay mid-ride and at events',()=>{
  const s=Game.create(3)
  action(s,'take',1);action(s,'take',2);action(s,'optimize')
  assert.deepEqual(s.plan.map(p=>p.pick),[true,true,false,false])
  action(s,'ride');action(s,'tick',2)
  assert.equal(Game.act(s,'rest',10),false)
  assert.deepEqual(Game.replay(s.seed,s.actions),s)
  action(s,'auto')
  step(s)
  assert.equal(s.event.type,'wait')
  assert.ok(s.event.canLeave)
  const alt=Game.replay(s.seed,s.actions)
  action(alt,'choose',1)
  assert.equal(alt.plan[0].id,1)
  const before=s.stamina,expected=Game.evaluate(s).legs[0].stamina
  step(s)
  action(s,'tick',1)
  assert.equal(s.stamina,before+10)
  assert.equal(Game.evaluate(s).legs[0].stamina,expected)
  step(s)
  assert.equal(s.stamina,expected)
  assert.equal(s.job,null)
  const events=[]
  while(s.plan.length&&!s.over){
    if(s.event)events.push(s.event.type)
    step(s)
  }
  assert.deepEqual(events,['guard','office'])
  assert.equal(s.history.length,2)
  assert.ok(s.history.every(o=>!o.late))
  assert.deepEqual(Game.replay(s.seed,s.actions),s)
})
test('upgrade debit, daily reset and rollover for a solo rider without boost',()=>{
  let start,month=0,paid=0,champ=0,power=0,swaps=0
  for(let i=1;i<=30;i++){
    const s=Game.create(42+i,start)
    assert.equal(s.time,0);assert.equal(s.day,i);assert.equal(s.cash,0)
    assert.equal(s.stamina,1000)
    assert.equal(s.power,power)
    assert.equal(s.income,month)
    if(i===1)assert.equal(Game.act(s,'buy',1),false)
    for(let id=Game.bikes.length-1;id>s.bike;id--){
      const cost=Game.bikes[id].price
      if(cost>s.wallet)continue
      const kph=Game.speed(s)
      action(s,'buy',id)
      paid+=cost
      assert.ok(Game.speed(s)>kph)
      assert.equal(s.wallet,month-paid)
      assert.equal(s.income,month)
      assert.equal(Game.act(s,'buy',id),false)
    }
    action(s,'rest',360)
    while(!s.over)step(s)
    month+=s.cash
    power=s.power
    swaps+=s.swaps.length
    paid+=s.swaps.reduce((a,c)=>a+c.cost,0)
    assert.equal(s.wallet,month-paid)
    assert.ok(s.history.every(o=>o.gross===o.pay+o.commission&&o.commission>o.pay&&o.net>=0&&o.net===o.pay+o.tip+o.sprintBonus+o.comboBonus-o.fine-o.penalty))
    if(s.champion&&!champ)champ=i
    assert.equal(s.champion,month>=Game.GOAL)
    assert.equal(s.time,Game.END)
    assert.equal(s.cash,s.history.reduce((sum,o)=>sum+o.net,0))
    assert.ok(s.history.every(o=>o.at<=Game.END))
    assert.deepEqual(Game.replay(s.seed,s.actions,start),s)
    start=Game.following(s)
  }
  assert.equal(Game.rank(Game.GOAL-1),3)
  assert.equal(Game.rank(Game.GOAL),4)
  assert.equal(champ,0)
  assert.ok(swaps>0)
  assert.deepEqual(start,{rules:Game.rules,stamina:1000,streak:0,lastAccept:-30,tired:false,freshUntil:120,power,month:2,day:1,income:0,wallet:month-paid,bike:3,champion:false})
})
test('vehicle changes routing and time, not just the map animation',()=>{
  const s=Game.create(42)
  const original=Game.preview(s,s.offers.find(o=>o.id===1))
  s.wallet=25000
  action(s,'buy',3)
  const fast=Game.preview(s,s.offers.find(o=>o.id===1))
  assert.ok(fast.time<original.time)
  assert.equal(s.wallet,3000)
})
test('static server does not expose or accept scores',async t=>{
  const server=createServer()
  t.after(()=>server.close())
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  const url='http://127.0.0.1:'+server.address().port
  assert.equal((await fetch(url+'/')).status,200)
  for(const method of ['GET','POST'])assert.equal((await fetch(url+'/api/scores',{method})).status,404)
  assert.equal((await fetch(url+'/data/scores.json')).status,404)
  assert.equal((await fetch(url+'/data/checkpoint.key')).status,404)
})
test('rider earns the smaller share on each receipt in a bundle',()=>{
  const s=Game.create(12)
  assert.deepEqual(s.offers.map(o=>[o.gross,o.commission,o.pay]),[[93,56,37],[158,95,63],[175,105,70]])
  while(!s.over&&!s.offers.some(o=>o.units>1))action(s,'tick',1)
  const o=s.offers.find(o=>o.units>1)
  action(s,'take',o.id)
  while(s.plan.length&&!s.over)step(s)
  assert.equal(s.history.length,o.units)
  assert.ok(s.history.every((r,i)=>r.unit===i+1&&r.id===o.id&&r.gross-r.commission===r.pay))
  assert.equal(s.cash,s.history.reduce((n,r)=>n+r.gross-r.commission+r.tip+r.sprintBonus+r.comboBonus-r.fine-r.penalty,0))
  assert.deepEqual(s,Game.replay(s.seed,s.actions))
})
const electric=power=>({month:1,day:1,income:0,wallet:0,bike:1,power,champion:false})
test('exhaustion reduces speed and rest restores only stamina',()=>{
  const s=Game.create(1,electric(16000))
  const v=Game.preview(s,s.offers.find(o=>o.id===1)),fast=Game.speed(s)
  assert.equal(Game.fatigue(400),.8)
  assert.equal(Game.fatigue(150),.55)
  s.stamina=140
  assert.ok(Game.speed(s)<fast&&Game.preview(s,s.offers.find(o=>o.id===1)).time>v.time)
  action(s,'rest',10)
  assert.equal(s.stamina,440)
  assert.equal(Game.speed(s),fast)
  assert.equal(s.power,16000)
  action(s,'rest',25)
  assert.equal(s.stamina,1000)
  action(s,'take',s.offers[0].id)
  const dry=Game.evaluate(s)
  s.rain=s.time
  const wet=Game.evaluate(s)
  assert.ok(wet.power<dry.power&&wet.stamina<dry.stamina)
})
test('empty battery: push to a station, pay after service, continue the route, replay',()=>{
  const start=electric(0),s=Game.create(12,start)
  assert.equal(Game.act(Game.create(1),'station',1),false)
  action(s,'take',1)
  assert.ok(Game.evaluate(s).blocked)
  assert.equal(Game.act(s,'ride'),false)
  const list=Game.stationsByTime(s)
  assert.equal(list.length,8)
  assert.ok(list.every(v=>v.distance>0&&v.push))
  const st=list[0]
  action(s,'station',st.index)
  assert.equal(Game.evaluate(s).blocked,false)
  action(s,'move',0,1)
  assert.equal(Game.canDepart(s),false)
  action(s,'optimize')
  assert.equal(s.plan[0].idx,st.index)
  action(s,'removeStation')
  action(s,'station',st.index)
  action(s,'ride')
  assert.ok(s.job.push)
  assert.equal(s.job.ridden,0)
  assert.equal(s.job.kmh,4)
  assert.equal(Game.act(s,'removeStation'),false)
  action(s,'tick',s.job.left)
  assert.equal(s.job.phase,'swap')
  action(s,'tick',st.minutes-1)
  assert.equal(s.wallet,0)
  assert.equal(s.power,0)
  assert.deepEqual(Game.replay(s.seed,s.actions,start),s)
  action(s,'tick',1)
  assert.equal(s.time,st.arrive)
  assert.equal(s.power,Game.capacity(s))
  assert.equal(s.wallet,-st.cost)
  assert.deepEqual(s.swaps,[{at:s.time,idx:st.index,cost:st.cost}])
  assert.equal(s.job.phase,'travel')
  while(s.plan.length&&!s.over)step(s)
  assert.equal(s.history.length,1)
  assert.equal(s.wallet,s.income-st.cost)
  assert.ok(s.power<Game.capacity(s)&&s.stamina<1000)
  assert.deepEqual(s,Game.replay(s.seed,s.actions,start))
})
test('midnight never charges for an unfinished swap',()=>{
  const s=Game.create(7,electric(0))
  const st=Game.stationsByTime(s)[0]
  action(s,'rest',Game.END-st.arrive+1)
  action(s,'station',st.index)
  action(s,'ride')
  action(s,'tick',360)
  assert.ok(s.over)
  assert.deepEqual([s.power,s.wallet,s.swaps.length],[0,0,0])
  assert.equal(Game.following(s).power,0)
})
test('v2 migration honours booked prices and upgrades an in-flight save',()=>{
  const legacy=legacyFrom(2,[['take',1],['ride'],['tick',4]])
  const s=Game.replay(1,[],undefined,legacy)
  assert.equal(s.time,1084)
  assert.equal(s.active[0].pay,158)
  assert.equal(s.offers[0].pay,50)
  assert.equal(s.stamina,1000)
  assert.ok(s.job)
  while(s.plan.length&&!s.over)step(s)
  assert.equal(s.history[0].commission,0)
  assert.deepEqual(s,Game.replay(1,s.actions,undefined,s.legacy))
  assert.throws(()=>Game.replay(1,[],electric(500),legacy))
})
test('electric bike stops after pickup when it cannot finish the next leg',()=>{
  const start=electric(18000)
  const preview=Game.create(1,start)
  const p=Game.preview(preview,preview.offers.find(o=>o.id===1))
  start.power=p.legs[0].drain
  const s=Game.create(1,start)
  action(s,'take',1)
  assert.ok(Game.evaluate(s).blocked&&Game.canDepart(s))
  action(s,'ride')
  while(s.job||s.event)step(s)
  assert.ok(s.active[0].picked)
  assert.equal(s.power,0)
  assert.ok(!s.auto&&!s.job&&!Game.canDepart(s))
  action(s,'station',Game.stationsByTime(s)[0].index)
  assert.ok(Game.canDepart(s))
  assert.deepEqual(s,Game.replay(1,s.actions,start))
})
test('all six periods dispatch, morning and night have different effort and types',()=>{
  const s=Game.create(45),names=new Set(),kinds=new Set()
  const stamina=Game.preview(s,s.offers.find(o=>o.id===1)).stamina
  const morning=Game.create(45);morning.time=360
  assert.ok(Game.preview(morning,morning.offers.find(o=>o.id===1)).stamina>stamina)
  while(!s.over){
    for(const o of s.offers)if(o.posted===s.time){
      names.add(Game.period(s).name);kinds.add(o.kind)
      assert.ok(o.pay<o.commission&&o.deadline<=1440)
      assert.equal(!!Game.kinds[o.kind].special,false)
      if(o.kind==='商超')assert.equal(Game.weight(o),3)
      if(o.kind==='文件')assert.equal(Game.homes[o.home].type,'office')
    }
    action(s,'tick',1)
  }
  assert.equal(names.size,6)
  assert.equal(kinds.size,7)
  assert.equal(s.time,1440)
  assert.deepEqual(Game.replay(s.seed,s.actions),s)
})
test('weekend premiums, rest bonus and the rolling weekday survive midnight',()=>{
  const s=Game.create(12,{...Game.create(1).start,day:6})
  assert.equal(Game.weekday(s),5)
  assert.ok(Game.weekend(s))
  assert.ok(s.offers.some(o=>Game.kinds[o.kind].special&&o.pay>80))
  action(s,'rest',29);assert.ok(!Game.energized(s))
  action(s,'rest',1)
  assert.equal(s.freshUntil-s.time,240)
  action(s,'tick',240);assert.ok(!Game.energized(s))
  action(s,'rest',1440)
  const next=Game.create(14,Game.following(s))
  assert.equal(Game.weekday(next),6)
  assert.equal(next.freshUntil,240)
  assert.equal(Game.weekday({month:2,day:1}),2)
  const monday=Game.create(5)
  action(monday,'rest',30)
  assert.equal(monday.freshUntil,150)
  assert.equal(Game.fatigueLevel({...monday,stamina:600}),30)
})
test('four adjacent accepts cause fatigue, 15 minutes of actual rest clears it',()=>{
  const s=Game.create(41)
  for(const o of s.offers)action(s,'take',o.id)
  assert.ok(!s.tired)
  action(s,'tick',10)
  action(s,'take',s.offers[0].id)
  assert.ok(s.tired&&Game.streak(s)===4)
  assert.equal(Game.fatigueLevel(s),15)
  action(s,'rest',14);assert.ok(s.tired)
  action(s,'rest',1);assert.ok(!s.tired&&Game.streak(s)===0)
  assert.equal(Game.fatigueLevel(s),0)
  action(s,'rest',15)
  assert.ok(Game.energized(s))
  assert.deepEqual(Game.replay(s.seed,s.actions),s)
})
test('full speed changes routing, increases risk and consumes extra energy',()=>{
  const s=Game.create(22,electric(18000))
  const normal=Game.preview(s,s.offers.find(o=>o.id===1))
  const fatigue=Game.fatigueLevel(s)
  assert.ok(normal.legs.every(l=>!('danger' in l||'lethal' in l)))
  action(s,'boost')
  const fast=Game.preview(s,s.offers.find(o=>o.id===1))
  assert.ok(fast.time<normal.time&&fast.power<normal.power&&fast.stamina<normal.stamina)
  assert.equal(Game.fatigueLevel(s),fatigue)
  action(s,'take',1);action(s,'ride')
  const job={...s.job}
  action(s,'boost')
  assert.deepEqual(s.job,job)
  assert.ok(Game.evaluate(s).legs.every(l=>!('danger' in l||'lethal' in l)))
})
test('accident choice locks the job, costs time or money, and replays faithfully',()=>{
  const s=Game.create(1)
  action(s,'boost');action(s,'take',1);action(s,'ride')
  action(s,'tick',s.job.left)
  assert.equal(s.event.type,'accident')
  assert.equal(Game.act(s,'rest',15),false)
  const free=Game.replay(s.seed,s.actions)
  action(s,'choose',1);action(free,'choose',0)
  assert.equal(free.job.left,7)
  assert.equal(s.job.left,5)
  assert.equal(free.wallet,0)
  assert.equal(s.wallet,-80)
  assert.deepEqual(Game.replay(s.seed,s.actions),s)
  while(s.plan.length&&!s.over)step(s)
  assert.equal(s.history.length,1)
  assert.equal(s.wallet,s.cash-80)
  assert.deepEqual(Game.replay(s.seed,s.actions),s)
})
test('v3 night migration translates deadlines but preserves route, speed and wallet',()=>{
  const start=electric(16000)
  const old=NightShift.create(9,start)
  for(const a of [['take',1],['ride'],['tick',2]])assert.ok(NightShift.act(old,...a))
  const s=Game.replay(9,[],start,legacyFrom(3,old.actions))
  assert.equal(s.time,1082)
  assert.equal(s.active[0].deadline,old.active[0].deadline+1080)
  assert.equal(s.job.left,old.job.left)
  assert.equal(s.stamina,old.stamina)
  assert.equal(s.power,old.power)
  assert.equal(Game.movingPath(s).meters,NightShift.movingPath(old).meters)
  while(s.plan.length&&!s.over)step(s)
  assert.deepEqual(Game.replay(9,s.actions,start,s.legacy),s)
})
test('extended streets and five distance bands include genuine door-to-door short trips',()=>{
  const s=Game.create(301),v=Game.preview(s,s.offers[0])
  assert.deepEqual(v.legs.map(l=>l.distance),[102,287])
  assert.equal(v.meters,389)
  assert.ok(Roads.size>ClassicRoads.size)
  const hits=[0,0,0,0,0]
  let outer=0
  const [x0,x1,y0,y1]=ClassicRoads.bounds
  while(!s.over){
    for(const o of s.offers.filter(v=>v.posted===s.time)){
      const view=Game.preview(s,o)
      hits[Game.band(view.meters)]++
      for(const {node} of view.legs){
        const {x,y}=Roads.nodes[node]
        if(x<x0||x>x1||y<y0||y>y1)outer++
      }
    }
    action(s,'tick',1)
  }
  assert.ok(hits.every(n=>n>=5)&&hits[0]>=20&&outer>=15)
})
test('V8 reduces new relays while keeping assigned V7 orders and their receipts',()=>{
  const actions=[['take',1],['ride'],['tick',16],['choose',0],['tick',4]]
  const previous=DispatchV7.replay(47,actions)
  const fresh=DispatchV8.replay(47,actions)
  assert.equal(previous.event.type,'relay')
  assert.equal(fresh.relays,0)
  assert.deepEqual(fresh.history,previous.history)
  const resumed=Game.replay(47,[],undefined,legacyFrom(7,actions))
  assert.deepEqual(resumed.event,previous.event)
  assert.deepEqual(resumed.active,previous.active)
  while(resumed.plan.length&&!resumed.over)step(resumed)
  assert.equal(resumed.history.filter(o=>o.relay).length,1)
  assert.deepEqual(Game.replay(47,resumed.actions,undefined,resumed.legacy),resumed)
})
test('mid-ride relay preserves the current stop, progress and deadlines',()=>{
  const s=Game.create(20)
  action(s,'take',1);action(s,'take',2);action(s,'ride')
  const deadlines=s.active.map(o=>o.deadline),first=s.plan[0],job=s.job
  action(s,'tick',job.left)
  assert.equal(s.event.type,'relay')
  assert.equal(s.time,2)
  assert.equal(s.history.length,0)
  assert.equal(s.job,job)
  assert.equal(job.left,job.total-2)
  assert.equal(s.plan[0],first)
  assert.deepEqual(Game.replay(s.seed,s.actions),s)
  const id=s.event.id
  assert.deepEqual(s.plan.slice(1,3).map(p=>[p.id,p.pick]),[[id,true],[id,false]])
  const view=Game.evaluate(s)
  assert.ok(view.legs[1].place.name.includes('交接'))
  assert.ok(view.legs[2].diff<0)
  assert.equal(Game.act(s,'finish'),false)
  const reorder=Game.replay(s.seed,s.actions)
  action(reorder,'choose',0)
  assert.deepEqual(reorder.job,job)
  assert.equal(Game.act(reorder,'release',id),false)
  assert.equal(Game.act(reorder,'move',1,0),false)
  action(reorder,'move',3,1)
  assert.ok(Game.valid(reorder.plan,reorder.active))
  assert.deepEqual(reorder.active.slice(0,2).map(o=>o.deadline),deadlines)
  const progress=structuredClone(job)
  action(s,'choose',1)
  assert.ok(s.auto)
  assert.deepEqual(s.job,progress)
  for(const run of [s,reorder]){
    while(!run.over&&run.plan.length)step(run)
    assert.equal(run.relays,1)
    assert.equal(run.history.filter(o=>o.relay).length,1)
    assert.equal(run.history.length,3)
    assert.equal(run.cash,run.history.reduce((n,r)=>n+r.net,0))
    assert.deepEqual(Game.replay(run.seed,run.actions),run)
  }
})
test('relays can arrive while waiting, picking up, riding to a customer or delivering',()=>{
  for(const [seed,id,phase,at] of [[89,2,'pickup',6],[87,1,'pickup',8],[1,1,'travel',12],[26,1,'deliver',18]]){
    const s=Game.create(seed)
    action(s,'take',id);action(s,'ride')
    while(!s.relays&&s.plan.length&&!s.over)step(s)
    assert.equal(s.event?.type,'relay')
    assert.equal(s.job.phase,phase)
    assert.equal(s.time,at)
    assert.equal(s.history.length,0)
    if(seed===89)assert.ok(s.active[0].ready>s.time)
    if(phase==='travel')assert.ok(s.active[0].picked)
    const job=structuredClone(s.job)
    action(s,'choose',1)
    assert.deepEqual(s.job,job)
    while(s.plan.length&&!s.over)step(s)
    assert.equal(s.history.length,2)
    assert.deepEqual(Game.replay(s.seed,s.actions),s)
  }
})
test('no relay during rest, idle, cooldown, after the cap or at a completed drop-off',()=>{
  for(const type of ['rest','tick']){
    const s=Game.create(20)
    action(s,'take',1);action(s,type,20)
    assert.equal(s.relays,0)
  }
  for(const state of [{lastRelay:0,relays:1},{relays:3},{work:Game.WORK_LIMIT-2}]){
    const s=Game.create(20)
    action(s,'take',1);action(s,'ride')
    Object.assign(s,state)
    action(s,'tick',2)
    assert.equal(s.event,null)
    assert.equal(s.relays,state.relays||0)
  }
  const actions=[['take',3],['ride'],['tick',1],['choose',0],['tick',5]]
  const old=DispatchV8.replay(1,actions)
  const fresh=Game.replay(1,actions)
  assert.equal(fresh.relays,0)
  assert.equal(fresh.history.length,1)
  assert.equal(old.event.type,'relay')
  const restored=Game.replay(1,[],undefined,legacyFrom(8,actions))
  assert.deepEqual(restored.event,old.event)
  action(restored,'choose',1)
  assert.ok(restored.job&&restored.auto)
  while(restored.plan.length)step(restored)
  assert.deepEqual(Game.replay(1,restored.actions,undefined,restored.legacy),restored)
})
test('five nonfatal accident types apply distinct losses, recovery times and fees',()=>{
  const start={...Game.create(1).start,tired:true,streak:4,stamina:120}
  for(const [seed,kind,wet] of [[1,'box'],[16,'tire'],[163,'scrape'],[5,'lapse'],[5,'skid',true]]){
    for(const quick of [0,1]){
      const s=Game.create(seed,start)
      if(wet)s.rain=0
      action(s,'take',1);action(s,'boost');action(s,'ride')
      const {left,afterStamina}=s.job
      action(s,'tick',left)
      assert.equal(s.event.kind,kind)
      const meta=Game.accidents[kind]
      assert.equal(s.stamina,Math.max(0,afterStamina-meta.loss*10))
      action(s,'choose',quick)
      assert.equal(s.job.left,quick?meta.quick:meta.slow)
      assert.equal(s.wallet,quick?-meta.cost:0)
      assert.equal(s.accidents[0].kind,kind)
      if(!wet)assert.deepEqual(Game.replay(seed,s.actions,start),s)
    }
  }
})
test('maximum risk rolls without extra prompts, ends the career, and cannot advance',()=>{
  const start={...Game.create(1).start,tired:true,streak:4,stamina:120}
  const s=Game.create(82,start)
  action(s,'boost');action(s,'take',1)
  action(s,'ride')
  assert.equal(s.event,null)
  assert.ok(!('lethal' in s.job||'danger' in s.job))
  action(s,'boost')
  assert.ok(!s.boost&&s.job.boost)
  action(s,'tick',s.job.left)
  assert.ok(s.fatal&&s.over)
  assert.equal(s.accidents.at(-1).kind,'fatal')
  assert.equal(Game.act(s,'rest',1),false)
  assert.throws(()=>Game.following(s))
  assert.deepEqual(Game.replay(82,s.actions,start),s)
})
test('V4 relay-free delivery in progress retains the original street geometry and fares',()=>{
  const old=DayShift.create(777)
  for(const a of [['take',1],['ride'],['tick',3]])DayShift.act(old,...a)
  const s=Game.replay(old.seed,[],old.start,legacyFrom(4,old.actions))
  assert.equal(s.time,old.time)
  assert.equal(s.active[0].pay,old.active[0].pay)
  assert.equal(Game.movingPath(s).meters,DayShift.movingPath(old).meters)
  assert.equal(s.job.left,old.job.left)
  while(!s.over&&s.plan.length)step(s)
  assert.ok(s.history.length)
  assert.deepEqual(Game.replay(s.seed,s.actions,s.start,s.legacy),s)
})
test('fatigue is independent of the route, weather, load and speed but incidents are not',()=>{
  function depart(changes={},id=1,heavy=false){
    const s=Game.create(2)
    action(s,'take',id)
    if(heavy){
      action(s,'take',2)
      const o=s.active.find(o=>o.id===2)
      o.picked=true;o.kind='商超';o.units=2
      s.plan=s.plan.filter(st=>st.id!==2||!st.pick)
    }
    Object.assign(s,changes)
    action(s,'ride')
    return s
  }
  // Sweep the same random inputs through the last minute of each trip.
  // Keep the market quiet so an unrelated order does not consume the roll.
  function sample(s,patch={}){
    let crashes=0,deaths=0
    const job={...s.job,...patch,left:1}
    for(let i=0;i<1000;i++){
      const trip={...s,offers:[],next:Game.END,job:{...job},rng:Math.imul(i,2654435761)>>>0,
        actions:[],accidents:[],time:job.depart+job.total-1}
      action(trip,'tick',1)
      if(trip.event?.type==='accident'||trip.fatal)crashes++
      if(trip.fatal)deaths++
    }
    return {crashes,deaths}
  }
  const plain=depart(),base=sample(plain).crashes
  for(const other of [depart({boost:true}),depart({rain:0}),depart({},1,true)]){
    assert.equal(Game.fatigueLevel(other),Game.fatigueLevel(plain))
    assert.ok(sample(other).crashes>base)
  }
  assert.ok(sample(plain,{traffic:5}).crashes>base)
  assert.equal(sample(plain,{ridden:0}).crashes,0)
  assert.ok(sample(depart({time:360})).crashes<base)
  assert.ok(sample(depart({freshUntil:50})).crashes<base)
  assert.ok(sample(depart({},3)).crashes<base)
  assert.ok(sample(depart({stamina:150})).crashes>sample(depart({stamina:400})).crashes)
  const critical={stamina:120,tired:true,boost:true}
  assert.ok(sample(depart(critical)).deaths>0)
  for(const change of [{time:660},{stamina:151},{boost:false},{tired:false}]){
    assert.equal(sample(depart({...critical,...change})).deaths,0)
  }
  assert.equal(Game.fatigueLevel(depart(critical)),100)
})
test('V5 migration keeps locked legs and replays new legs under current rules',()=>{
  const prev=DispatchV5.create(1)
  for(const a of [['take',1],['boost'],['ride'],['tick',2]])assert.ok(DispatchV5.act(prev,...a))
  const legacy=legacyFrom(5,prev.actions)
  const now=Game.replay(prev.seed,[],prev.start,legacy)
  assert.deepEqual(now.job,prev.job)
  assert.equal(now.job.rules,5)
  assert.ok(!('danger' in now.job||'lethal' in now.job))
  action(now,'tick',now.job.left)
  assert.equal(now.event.kind,'scrape')
  assert.ok(!('danger' in now.event))
  action(now,'choose',0)
  while(now.plan.length&&!now.over)step(now)
  assert.deepEqual(now,Game.replay(now.seed,now.actions,now.start,now.legacy))
  assert.throws(()=>Game.replay(12,[],{...prev.start,rules:Game.rules},legacy))
})
test('V7 rewards apply once per distinct order, require on-time service and survive replay',()=>{
  function double(seed,start){
    const s=Game.create(seed,start)
    for(const a of [['boost'],['take',1],['take',2],['optimize'],['ride']])action(s,...a)
    while(s.plan.length)step(s)
    assert.deepEqual(Game.replay(seed,s.actions,start),s)
    return s
  }
  const s=double(3)
  assert.deepEqual(s.history.map(h=>[h.sprintBonus,h.comboBonus]),[[Game.SPRINT,0],[0,Game.COMBO]])
  assert.equal(s.cash,s.history.reduce((n,h)=>n+h.pay+h.tip,0)+Game.SPRINT+Game.COMBO)
  assert.equal(s.sprintReady,false)
  const late=double(2).history.at(-1)
  assert.ok(late.combo&&late.late>0)
  assert.equal(late.comboBonus,0)
  const both=double(7).history.at(-1)
  assert.equal(both.sprintBonus+both.comboBonus,Game.SPRINT+Game.COMBO)
  const promoted=double(3,{...s.start,day:1,income:Game.GOAL-s.cash})
  assert.equal(promoted.income,Game.GOAL)
  assert.ok(promoted.champion)
  action(promoted,'finish')
  assert.ok(Game.following(promoted).champion)
})
test('V7 sprint depends on departure, eligible distance and an actual recovery leg',()=>{
  function ride(id,boost,conditions={}){
    const s=Game.create(3)
    Object.assign(s,conditions)
    if(boost)action(s,'boost')
    action(s,'take',id);action(s,'ride')
    action(s,'boost') // the current leg must not change
    action(s,'tick',s.job.left)
    return s
  }
  const fast=ride(1,true)
  assert.ok(fast.active[0].sprint&&!fast.sprintReady)
  assert.ok(!ride(3,true).active[0].sprint)
  for(const conditions of [{rain:0},{tired:true},{stamina:400},{sprintReady:false}]){
    assert.ok(!ride(1,true,conditions).active[0].sprint)
  }
  assert.ok(ride(1,false,{sprintReady:false}).sprintReady)
  assert.ok(!ride(3,false,{sprintReady:false}).sprintReady)
})
test('V7 counts only active duty, closes dispatch and keeps in-flight stops',()=>{
  const s=Game.create(1)
  action(s,'rest',60);action(s,'tick',10)
  assert.equal(s.work,0)
  const o=s.offers[0]
  action(s,'take',o.id)
  s.work=Game.WORK_LIMIT-1
  action(s,'ride');action(s,'tick',1)
  assert.ok(Game.offDuty(s))
  assert.deepEqual(s.offers,[])
  assert.equal(s.active.length,1)
  while(s.plan.length)step(s)
  assert.equal(s.history.length,o.units)
  action(s,'rest',90)
  assert.ok(!s.offers.length&&Game.offDuty(s))
  action(s,'finish')
  const next=Game.create(2,Game.following(s))
  assert.ok(!Game.offDuty(next)&&next.work===0&&next.offers.length)
})
test('V6 keeps legacy pricing, V7 uses one distance charge for a bundle',()=>{
  const old=DispatchV6.create(1)
  DispatchV6.act(old,'tick',21)
  const upgraded=Game.replay(1,[],undefined,legacyFrom(6,old.actions))
  const fresh=Game.create(1)
  action(fresh,'tick',21)
  assert.deepEqual(upgraded.offers,old.offers)
  const group=s=>s.offers.find(o=>o.units===2)
  assert.equal(group(old).gross,149)
  assert.equal(group(fresh).gross,79)
  action(fresh,'take',group(fresh).id)
  while(fresh.plan.length)step(fresh)
  assert.ok(fresh.history.every(h=>!h.comboBonus&&!h.sprintBonus))
})
test('radio dialogue is stable per order and does not change dispatch or scoring',()=>{
  const s=Game.create(34),copy=structuredClone(s)
  for(const kind of Object.keys(Game.kinds)){
    const lines=[1,2,3].map(id=>RiderRadio.note(s,{id,kind}))
    assert.equal(new Set(lines).size,3)
    assert.equal(RiderRadio.note(s,{id:1,kind}),lines[0])
  }
  for(const topic of [...Object.keys(Game.issues),'relay','garage','motor','swap','menu','idle','close','champion']){
    assert.ok(RiderRadio.line(topic,s).length>0)
    assert.notEqual(RiderRadio.line(topic,s),RiderRadio.line(topic,s,1))
  }
  assert.deepEqual(s,copy)
})
test('office encounters use arrival time, including the first midnight delivery and save replay',()=>{
  const s=Game.create(1)
  action(s,'take',1);action(s,'ride')
  while(s.job)step(s)
  assert.equal(s.event.type,'office')
  const original=structuredClone(s)
  const office=state=>RiderRadio.incident(state,state.active[0])
  assert.match(office(s).title,/夜间客梯/)
  assert.deepEqual(office(Game.replay(s.seed,s.actions)),office(s))
  const titles=[/夜间客梯/,/早班/,/午市/,/检修/,/下班高峰/,/访客登记/]
  for(const [i,p] of Game.periods.entries()){
    for(const time of [p.at,(Game.periods[i+1]?.at??Game.END)-1]){
      const event=office({...s,time})
      assert.equal(event.period,p.name)
      assert.match(event.title,titles[i])
      assert.equal(event.two.includes('值班室'),i===0||i===5)
      assert.deepEqual([event.dt,event.fast],[4,1])
    }
  }
  assert.deepEqual(s,original)
})
test('shift chatter follows the clock and weather, notes stay fixed at posting time',()=>{
  const s=Game.create(1)
  const lines=topic=>Array.from({length:10},(_,n)=>RiderRadio.line(topic,s,n)).join('')
  const notes=(kind,posted)=>Array.from({length:10},(_,id)=>RiderRadio.note(s,{id,kind,posted})).join('')
  for(const {at,name} of Game.periods){
    s.time=at
    const night=name==='深夜'||name==='夜宵'
    assert.equal(lines('menu').includes('早上好'),name==='早餐')
    assert.equal(lines('swap').includes('夜班'),night)
    assert.equal(lines('guard').includes('手电'),night)
    assert.equal(notes('药品',at).includes('这么晚'),night)
    assert.equal(notes('商超',at).includes('夜班'),night)
  }
  s.time=s.rain
  assert.match(lines('guard'),/雨衣/)
  s.time+=50
  assert.doesNotMatch(lines('guard'),/雨衣/)
  s.time=809
  const lunch=notes('正餐',s.time)
  assert.match(lunch,/午休/)
  s.time=810
  assert.equal(notes('正餐',809),lunch)
  assert.doesNotMatch(notes('正餐',s.time),/午休/)
  assert.doesNotMatch(notes('正餐',1060),/午休/)
  assert.doesNotMatch(notes('茶饮',1270),/开会/)
})
test('pickup delays describe the actual order instead of always mentioning a kitchen',()=>{
  const s=Game.create(1)
  s.event={type:'wait',wait:1,canLeave:false}
  for(const kind of Object.keys(Game.kinds)){
    const {title,desc,one,dialogue}=RiderRadio.incident(s,{kind})
    if(['正餐','早餐','夜宵'].includes(kind))assert.match(title,/出餐/)
    else assert.doesNotMatch([title,desc,one,dialogue].join(''),/餐|后厨/)
  }
})

test('new careers open at breakfast and replay without shifting midnight saves',()=>{
  const s=Game.newCareer(3)
  assert.equal(s.time,480)
  assert.equal(s.work,0)
  assert.equal(s.next,484)
  assert.ok(s.offers.every(o=>o.posted===480&&o.expires>480&&o.kind!=='夜宵'))
  action(s,'take',1)
  action(s,'tick',2)
  assert.deepEqual(Game.replay(s.seed,s.actions,s.start),s)
  assert.equal(Game.replay(3,[],{month:1,day:1,income:0,wallet:0,bike:0,champion:false}).time,0)
  const day=Game.newCareer(1)
  action(day,'finish')
  assert.equal(Game.create(2,Game.following(day)).time,0)
})

test('quick handoffs use the displayed rating, bounded at both ends',()=>{
  const s=Game.newCareer(3)
  assert.equal(Game.badReviewChance(s,'stairs'),32)
  assert.equal(DispatchV10.badReviewChance(s,'stairs'),20)
  assert.equal(DispatchV9.badReviewChance(s,'stairs'),40)
  s.history=[{late:1},...Array(8).fill({})]
  assert.equal(Game.rating(s),'4.8')
  assert.equal(Game.badReviewChance(s,'stairs'),35)
  s.history=[{late:1},{},{}]
  assert.equal(Game.rating(s),'4.5')
  assert.equal(Game.badReviewChance(s,'stairs'),40)
  s.history=[{bad:true},{},{},{}]
  assert.equal(Game.rating(s),'4.2')
  assert.equal(Game.badReviewChance(s,'stairs'),45)
  s.history=[{bad:true}]
  assert.equal(Game.badReviewChance(s,'stairs'),48)
  assert.equal(DispatchV10.badReviewChance(s,'stairs'),60)
  assert.equal(Game.badReviewChance(s,'wait'),0)
  // Identical random roll and delivery choice, different reputation.
  for(const low of [false,true]){
    const state=Game.newCareer(3)
    action(state,'take',1)
    state.plan.shift()
    state.event={type:'stairs'}
    state.rng=400 // first roll is 39
    if(low)state.history=[{bad:true}]
    action(state,'choose',1)
    assert.equal(state.job.bad,low)
  }
})
test('V10 completed quick choices replay under old rules, pending choices use new odds',()=>{
  const start=DispatchV10.newCareer(3).start
  const arrival=[['take',1],['ride'],['tick',18]]
  const done=[...arrival,['choose',1],['tick',1]]
  const old=DispatchV10.replay(3,done,start)
  assert.equal(old.history[0].bad,false)
  const migrated=Game.replay(3,[],start,legacyFrom(10,done))
  assert.deepEqual(migrated.history,old.history)
  const pending=Game.replay(3,[],start,legacyFrom(10,arrival))
  assert.equal(pending.event.type,'office')
  action(pending,'choose',1)
  action(pending,'tick',1)
  assert.equal(pending.history[0].bad,true)
  assert.deepEqual(Game.replay(3,pending.actions,start,pending.legacy),pending)
})
test('V9 keeps earned titles and completed delivery decisions during migration',()=>{
  const start={...DispatchV9.newCareer(3).start,income:99999}
  const s=DispatchV9.create(3,start)
  actionForOld('take',1)
  function actionForOld(...args){assert.ok(DispatchV9.act(s,...args))}
  while(s.plan.length){
    if(s.event)actionForOld('choose',s.event.type==='office'?1:0)
    else if(s.job)actionForOld('tick',s.job.left)
    else actionForOld('ride')
  }
  assert.ok(s.champion)
  const restored=Game.replay(3,[],start,legacyFrom(9,s.actions))
  assert.deepEqual(restored.history,s.history)
  assert.ok(restored.champion)
  assert.equal(Game.rank(100000),3)
})
