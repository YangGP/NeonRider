// Run e.g. node tools/balance.cjs 10 8 first price plan boost
// Seed pairs share their daily starting RNG, not the outcomes after diverging actions.
for(const file of ['assets/city','routing','legacy','night','day','game'])require('../'+file+'.js')
const {Game}=globalThis
const [count='10',hours='8',...strategies]=process.argv.slice(2)
const offset=Number(process.env.BALANCE_OFFSET||0)
if(!Number.isSafeInteger(+count)||+count<1||!Number.isInteger(+hours)||+hours<5||+hours>18)
  throw Error('Expected a positive month count and 5–18 whole hours per day')
const shifts=[[14*60-(Number(hours)-4)*60,14*60],[17*60,21*60]]
const gross=o=>o.gross*o.units

function select(s,strategy,end){
  let best
  const combine=['pair','expert','rated','rescue'].includes(strategy)
  const sprint=['boost','expert','rated','rescue'].includes(strategy)
  for(const o of s.offers){
    let v=Game.preview({...s,boost:false},o),boost=false
    if(sprint&&!s.tired&&Game.streak(s)<3&&s.stamina>500&&Game.weather(s)!==1){
      const fast=Game.preview({...s,boost:true},o)
      if(!fast.blocked&&(fast.time+2<=v.time||fast.late<v.late)){
        v=fast;boost=true
      }
    }
    if(strategy==='always'){
      boost=true
      v=Game.preview({...s,boost},o)
    }
    if(v.blocked||s.time+v.time>end||strategy==='normal'&&v.late>0)continue
    const score=strategy==='first'||strategy==='normal'?1:strategy==='price'?gross(o):gross(o)/(v.time+2*v.late)
    if(!best||score>best.score)best={id:o.id,score,boost}
  }
  if(!best||!combine)return best
  // Consider one extra offer and compare all four pickup-before-drop routes.
  const first=s.offers.find(o=>o.id===best.id)
  const view={...s,boost:best.boost}
  const [a,b]=Game.preview(view,first).legs
  for(const o of s.offers){
    if(o===first)continue
    const [c,d]=Game.preview(view,o).legs
    for(const route of [[a,c,b,d],[a,c,d,b],[c,a,b,d],[c,a,d,b]]){
      const v=Game.evaluate(view,route,[first,o])
      if(v.blocked||v.late||s.time+v.time>end)continue
      // Discount the potential combo payout: real stops and incidents can add time.
      const score=(gross(first)+gross(o)+Game.COMBO)/(v.time+2)
      if(score>best.score)best={...best,score,extra:o.id,route}
    }
  }
  return best
}
function month(run,strategy){
  let start,income=0,reached=0,orders=0,units=0,late=0,boosted=0,accidents=0,minutes=0,work=0,sprint=0,combo=0,relays=0
  for(let day=1;day<=Game.DAYS;day++){
    const seed=Math.imul(run*Game.DAYS+day,0x9e3779b1)>>>0
    const s=start?Game.create(seed,start):Game.newCareer(seed)
    function act(type,arg){
      if(!Game.act(s,type,arg))throw Error([seed,s.time,type,arg].join(' '))
    }
    for(const [begin,end] of shifts){
      if(s.time<begin)act('rest',begin-s.time)
      const at=s.time
      while(!s.over){
        if(s.event){
          const type=s.event.type
          const quick=strategy==='rated'&&['guard','office','gate','stairs'].includes(type)&&Game.badReviewChance(s,type)<=30
          act('choose',quick||strategy==='rescue'&&type==='accident'?1:0)
          continue
        }
        if(s.job){act('tick',s.job.left);continue}
        if(s.plan.length){
          if(!Game.canDepart(s))act('station',Game.stationsByTime(s)[0].index)
          act('ride');continue
        }
        if(s.time>=end-3||Game.offDuty(s))break
        for(let i=Game.bikes.length-1;i>s.bike;i--){
          if(s.wallet>=Game.bikes[i].price){act('buy',i);break}
        }
        if(s.tired||s.stamina<380){act('rest',Math.min(15,end-s.time));continue}
        if(s.bike&&s.power<3300){
          if(s.boost)act('boost')
          act('station',Game.stationsByTime(s)[0].index);continue
        }
        // Allow two game minutes to look at offers before each route.
        act('tick',2)
        const choice=select(s,strategy,end)
        if(!choice)continue
        if(s.boost!==choice.boost)act('boost')
        act('take',choice.id)
        if(choice.extra){
          act('take',choice.extra)
          for(const [i,st] of choice.route.entries()){
            const j=s.plan.findIndex(p=>p.id===st.id&&p.pick===st.pick)
            if(i!==j&&!Game.act(s,'move',j,i))throw Error('Invalid route')
          }
        }
        orders++;boosted+=Number(choice.boost)
      }
      minutes+=s.time-at
    }
    if(!s.over)act('rest',Game.END-s.time)
    income=s.income/10
    if(s.champion&&!reached)reached=day
    units+=s.history.length
    late+=s.history.filter(o=>o.late).length
    for(const o of s.history){sprint+=o.sprintBonus;combo+=o.comboBonus}
    work+=s.work
    relays+=s.relays
    accidents+=s.accidents.length
    if(s.fatal)break
    start=Game.following(s)
  }
  return {income,reached,orders,units,late,boosted,accidents,minutes,work,sprint,combo,relays}
}
for(const strategy of strategies.length?strategies:['first','normal','price','plan','boost','pair','expert']){
  if(!['first','normal','price','plan','boost','pair','expert','rated','always','rescue'].includes(strategy))throw Error(strategy)
  const runs=Array.from({length:Number(count)},(_,i)=>month(i+offset,strategy))
  const mean=k=>runs.reduce((sum,r)=>sum+r[k],0)/runs.length
  const wins=runs.filter(r=>r.reached)
  console.log(JSON.stringify({strategy,hours,months:runs.length,mean:Math.round(mean('income')),
    wins:wins.length,avgWinDay:wins.length?+(wins.reduce((a,r)=>a+r.reached,0)/wins.length).toFixed(1):null,
    sprint:Math.round(mean('sprint')/10),combo:Math.round(mean('combo')/10),work:Math.round(mean('work')/Game.DAYS),dailyMinutes:Math.round(mean('minutes')/Game.DAYS),dailyUnits:+(mean('units')/Game.DAYS).toFixed(1),
    latePct:Math.round(100*mean('late')/mean('units')),boostPct:Math.round(100*mean('boosted')/mean('orders')),
    accidents:Math.round(mean('accidents')),dailyRelays:+(mean('relays')/Game.DAYS).toFixed(2),income:runs.map(r=>r.income)}))
}
