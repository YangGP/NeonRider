// All versions share the same road network. Replay old journals using their
// original rolls so even a mid-delivery save keeps its exact arrival outcome.
function createDispatch(rules,previous){
  const {near,route}=Roads
  const shops=[
    ['霓虹拉面 · 汉口路店',1900,980],['沪上咖啡 · 南京西路店',50,900],['老弄堂生煎 · 淮海店',1400,3340],
    ['夜猫烧肉 · 外滩店',3550,210],['鲜果计划 · 大世界店',1950,2470],['巷口馄饨 · 福州路店',3020,1030],
    ['云吞研究所 · 新天地店',1160,4010],['绿洲轻食 · 来福士店',1350,1510],['黑胶咖啡 · 人民路店',3280,2200],
    ['江南小厨 · 豫园店',3840,2980],['星火烤串 · 威海路店',-610,2430],['阿婆饭团 · 九江路店',1070,840],
    ['像素汉堡 · 上海广场店',1670,3000],['七号茶档 · 北京东路店',2030,40],['蓝调披萨 · 金陵东路店',2760,2040],
    ['安和药房 · 南京西路店',50,900],['夜间药房 · 河南中路店',2330,820],
    ['四季鲜市 · 南昌路店',1000,3480],['城市超市 · 浙江路店',1730,1440],
    ['速印社 · 福州路店',2700,1200],['印务中心 · 广东路店',3090,1660],
    ['南风花铺 · 新天地店',1190,3850],['云朵蛋糕 · 西藏路店',1580,2290],
    ['小巷早餐 · 金陵路店',2290,2070],['早安食堂 · 丽园路店',1630,4340],
    ['半糖茶铺 · 九江路店',2030,790],
    ['阿明粥铺 · 武胜路店',626,2678],['江宁食集 · 武定路店',-3470,1020],
    ['常德里食堂 · 静安寺店',-3430,3220],['南街面馆 · 徐家汇路店',720,6180],
    ['金桂小厨 · 陆家浜路店',2920,6150],['老街小馆 · 天目东路店',1300,-2370],
    ['北岸食堂 · 乍浦路店',3740,-2400],['江畔点心 · 复兴东路店',5310,4430],
    ['小城饭店 · 中华路店',5310,3220],['巷南小馆 · 陕西南路店',-2300,4500],
    ['南门便利 · 老西门店',2800,3880],['河滨食集 · 南苏州路店',2600,-420],
    ['长宁药铺 · 常德路店',-3010,2850],['转角印务 · 江宁路店',-3240,1480],
    ['桥北生鲜 · 天目东路店',1160,-2030],['月光茶室 · 陆家浜路店',2690,6450],
    ['滨江花房 · 中华路店',5080,3420],['晨光蛋糕 · 江宁路店',-3260,1260]
  ].map(([name,x,y])=>({name,node:near(x,y)}))
  const homes=[
    ['外滩金融中心',3990,1490,'office'],['虹光里 3 号楼',2890,720,'guard'],['豫园华庭 8 栋',3300,3070,'guard'],
    ['新天地广场',960,3610,'office'],['和平饭店东门',3690,90,'gate'],['上海书城',2290,1240,'gate'],
    ['福州路 318 弄',2760,1140,'stairs'],['大世界公寓 2 栋',2100,2860,'guard'],['人民广场地铁站 9 口',800,1100,'gate'],
    ['南京西路 602 弄',-1040,1730,'stairs'],['静安国际大厦',-1090,2830,'office'],['南苏州路 189 弄',2710,-420,'stairs'],
    ['上海大剧院西门',330,2090,'gate'],['老西门花苑 6 栋',2650,3820,'guard'],['思南里 7 号',30,4010,'stairs'],
    ['金陵大厦 B 座',3010,2060,'office'],['人民公园北门',486,1030,'gate'],['豫园商城',4100,2490,'gate'],
    ['武胜里西门',1036,2716,'gate'],['康定新村 5 号',-3370,1690,'stairs'],
    ['常德公馆',-3150,3520,'guard'],['思南南里',490,5810,'gate'],
    ['大林路 2 号院',3340,5990,'guard'],['天目商务楼',880,-2060,'office'],
    ['北岸里 6 弄',3350,-2200,'stairs'],['乔家里东门',5060,4740,'gate'],
    ['复兴公馆',5030,3690,'guard'],['襄阳里 3 栋',-1950,4350,'stairs'],
    ['江宁中心',-3690,800,'office'],['静安西街写字楼',-3620,2830,'office'],
    ['重庆南路创意园',1050,6450,'office'],['陆家浜广场',2470,6320,'office'],
    ['四川北路商务楼',3120,-2540,'office'],['南外滩办公楼',5590,3960,'office'],
    ['东余杭小区',3990,-2150,'guard'],['武定花园',-2920,1050,'gate'],
    ['南市里 12 弄',3270,6700,'stairs'],['滨江宿舍',5650,2860,'gate'],
    ['西藏中路商厦',1500,1500,'office'],['淮海里北门',1670,3250,'gate'],
    ['黄河路小区',-160,1150,'guard'],['金陵家园',2660,2370,'gate'],
    ['人民广场公寓',670,1950,'stairs'],['南苏州创业园',3050,-570,'office'],
    ['外滩里 12 栋',3750,540,'guard'],['丽园公寓',1640,4630,'guard']
  ].map(([name,x,y,type])=>({name,node:near(x,y),type}))
  const types={office:'写字楼',guard:'小区门禁',stairs:'老式楼梯房',gate:'门口交付'}
  const END=1440, DAYS=30, GOAL=rules>=10?105000:100000 // money is held in tenths of a yuan
  // V7 counts minutes in a job, not time spent browsing or resting. Rewards are in tenths.
  const WORK_LIMIT=360,SPRINT=80,COMBO=70
  const offDuty=s=>rules>=7&&s.work>=WORK_LIMIT
  const canSprint=s=>s.sprintReady&&!s.tired&&s.stamina>400&&weather(s)!==1
  const bikes=[
    {name:'街巷单车',speed:16,range:0,price:0},
    {name:'台铃 · 城配版',speed:22,range:18000,price:2800},
    {name:'雅迪 · 长续航版',speed:28,range:25000,price:9800},
    {name:'九号 · 旗舰版',speed:36,range:32000,price:22000}
  ]
  const ranks=[[0,'无名众包'],[500,'街区快手'],[2000,'夜行先锋'],[5000,'霓虹王牌'],[GOAL/10,'传奇单王']]
  const rank=money=>ranks.reduce((r,[v],i)=>money>=v*10?i:r,0)
  // Rates and effort multipliers are percentages. Dispatch times are local game minutes.
  const periods=[
    {at:0,name:'深夜',rate:135,effort:140,gap:10,kinds:['夜宵','药品','商超'],note:'夜单稀少，药品时限短，夜骑体耗大'},
    {at:360,name:'早餐',rate:95,effort:90,gap:4,kinds:['早餐','早餐','茶饮','文件'],note:'早餐密集，多留意同楼联单'},
    {at:600,name:'午市',rate:115,effort:115,gap:3,kinds:['正餐','正餐','茶饮','文件'],note:'写字楼团餐多，午高峰容易堵车'},
    {at:840,name:'下午茶',rate:100,effort:85,gap:6,kinds:['茶饮','商超','文件','药品'],note:'饮品与跑腿为主，适合补给'},
    {at:1020,name:'晚高峰',rate:120,effort:120,gap:3,kinds:['正餐','商超','正餐','茶饮'],note:'正餐和重货集中，注意续航'},
    {at:1260,name:'夜宵',rate:125,effort:125,gap:6,kinds:['夜宵','茶饮','药品','夜宵'],note:'夜宵有溢价，注意午夜时限'}
  ]
  const kinds={
    '正餐':{shops:[0,2,4,5,7,9,12,14],group:true},
    '早餐':{shops:[11,23,24],group:true,prep:3},
    '茶饮':{shops:[1,6,8,13,25],group:true,prep:5},
    '夜宵':{shops:[0,2,3,5,10,14],group:true},
    '药品':{shops:[15,16],fast:true,rate:126,prep:2},
    '文件':{shops:[19,20],fast:true,rate:118,prep:1},
    '商超':{shops:[17,18],weight:3,rate:138,prep:7},
    '鲜花':{shops:[21],special:true,rate:190,prep:6},
    '蛋糕':{shops:[22],special:true,weight:2,rate:205,prep:8}
  }
  // Neighbourhood kitchens provide meals throughout the day.
  const kitchens=[26,27,28,29,30,31,32,33,34,35,36,37]
  for(const name of ['正餐','早餐','夜宵'])kinds[name].shops.push(...kitchens)
  kinds.茶饮.shops.push(27,30,32,34,37,41)
  kinds.药品.shops.push(38)
  kinds.文件.shops.push(39)
  kinds.商超.shops.push(36,40)
  kinds.鲜花.shops.push(42)
  kinds.蛋糕.shops.push(43)
  const weekday=s=>((s.month-1)*DAYS+s.day-1)%7
  const weekend=s=>weekday(s)>=5
  const period=(s,m=s.time)=>periods.findLast(p=>p.at<=m)
  const weather=(s,m=s.time)=>(m>=s.rain&&m<s.rain+50)||(m>=s.rain+540&&m<s.rain+590)?1:m>=360&&m<1080?0:2
  const energized=(s,m=s.time)=>m<s.freshUntil
  const streak=s=>s.tired||s.time-s.lastAccept<30?s.streak:0
  const stateName=s=>s.tired?'疲倦':energized(s)?'精力充沛':'状态正常'
  // Visible fatigue depends only on the rider, never on the route or speed.
  function fatigueLevel(s){
    const strain=s.tired?15:energized(s)?-10:0
    return Math.max(0,Math.min(100,100-Math.ceil(s.stamina/10)+strain))
  }
  function restBenefits(s,minutes){
    const n=s.restRun+minutes
    return {clear:n>=15,fresh:n>=30,minutes:weekend(s)?240:120}
  }
  function restMinute(s){
    s.stamina=recover(s,1)
    const bonus=restBenefits(s,1)
    s.restRun++
    if(bonus.clear){s.streak=0;s.tired=false}
    if(bonus.fresh)s.freshUntil=Math.max(s.freshUntil,s.time+bonus.minutes)
  }
  function accepted(s){
    s.streak=streak(s)+1
    s.lastAccept=s.time
    if(s.streak>=4){s.tired=true;s.freshUntil=0}
  }
  // Stamina is in tenths of a point. Battery is in equivalent dry-road metres.
  const stations=[
    ['人民广场站',760,1260,60,2],['外滩站',3550,650,80,2],
    ['新天地站',970,3760,45,5],['老西门站',2710,3500,50,3],
    ['威海路站',-660,2340,40,6],['静安寺站',-3220,3080,55,3],
    ['天目路站',1950,-1910,45,4],['陆家浜站',2780,5810,55,3]
  ].map(([name,x,y,cost,minutes],index)=>({name,node:near(x,y),cost,minutes,index}))
  const capacity=s=>bikes[s.bike].range
  const pct=(s,power=s.power)=>s.bike?Math.ceil(power*100/capacity(s)):null
  const fatigue=stamina=>stamina<=150?.55:stamina<=400?.8:1
  const boostPercent=s=>rules>=7&&s.bike?50:30
  const speed=(s,stamina=s.stamina)=>Math.round(bikes[s.bike].speed*fatigue(stamina)*(s.boost?1+boostPercent(s)/100:1))
  function sync(s,m=s.time,kmh=speed(s)){Roads.configure(m,weather(s,m),kmh,(m>=420&&m<540)||(m>=660&&m<810)||(m>=1020&&m<1200))}
  const units=orders=>orders.reduce((n,o)=>n+o.units,0)
  const weight=o=>o.units*(kinds[o.kind]?.weight||1)
  const load=s=>s.active.reduce((n,o)=>n+(o.picked?weight(o):0),0)
  const recover=(s,minutes)=>Math.min(1000,s.stamina+minutes*30)
  const waitRest=(stamina,minutes)=>Math.min(1000,stamina+minutes*10)
  const fee=gross=>gross-Math.round(gross*.4)
  const swapStop=i=>({station:true,idx:i,id:-1-i,node:stations[i].node})
  const stationIn=s=>s.plan.find(p=>p.station)
  const work=(o,pick)=>pick?6:homes[o.home].type==='stairs'?36:homes[o.home].type==='guard'?20:12
  const effort=(o,pick)=>work(o,pick)+2*(weight(o)-1)
  function trip(s,from,to,stamina,power,cargo,mode,station,m=s.time){
    const kmh=speed(s,stamina)
    sync(s,m,kmh)
    let path=route(from,to,mode)
    const loadFactor=1+Math.min(10,Math.max(0,cargo-1))*.08
    const wet=weather(s,m)===1
    const demand=s.bike?Math.ceil((path.meters-path.walk)*loadFactor*(wet?1.18:1)*(s.boost?(rules>=7?1.2:1.3):1)):0
    const short=demand>power
    const push=short&&station
    if(push){
      // Insufficient power never teleports the rider or strands them. Walking
      // the bike takes the shortest surface route and consumes no battery.
      sync(s,m,4)
      const foot=route(from,to,'short')
      path={...foot,walk:foot.meters,traffic:0,minutes:Math.ceil(foot.meters/4000*60)}
    }
    const intensity=period(s,m).effort/100*(s.tired?1.2:energized(s,m)?.75:1)*(s.boost&&!push?(rules>=7?1.25:1.35):1)
    const exertion=Math.round((path.meters*(s.bike?16:32)+path.walk*31)*intensity*loadFactor*(wet?1.12:1)/1000)
    return {path,kmh:push?4:kmh,push,blocked:short&&!station,drain:push?0:demand,exertion}
  }
  function stationsByTime(s){
    const list=stations.map(st=>{
      const plan=s.plan.filter(p=>!p.station)
      plan.splice(s.job?1:0,0,swapStop(st.index))
      const view=evaluate(s,plan)
      const l=view.legs[s.job?1:0]
      return {...st,distance:l.distance,arrive:l.at,push:l.push,time:view.time,late:view.late,blocked:view.blocked}
    })
    sync(s)
    return list.sort((a,b)=>Number(a.blocked)-Number(b.blocked)||a.late-b.late||a.time-b.time||a.cost-b.cost)
  }
  function random(s,max){
    s.rng=(Math.imul(1664525,s.rng)+1013904223)>>>0
    return Math.floor(s.rng/4294967296*max)
  }
  // Store the opening minute in start so older midnight replays keep their timing.
  function newCareer(seed){
    return create(seed,{month:1,day:1,time:480,income:0,wallet:0,bike:0,champion:false})
  }
  function create(seed=Date.now()>>>0,start={month:1,day:1,income:0,wallet:0,bike:0,champion:false}){
    const s={seed,rng:seed,time:0,pos:near(420,2700),seq:0,offers:[],active:[],plan:[],mode:'fast',
      cash:0,history:[],meters:0,event:null,over:false,actions:[],job:null,auto:false,
      start:{...start},...start,next:4,missed:0,lastTaken:null}
    s.stamina=start.stamina??1000;s.power=start.power??capacity(s);s.swaps=[]
    s.relays=0;s.lastRelay=-120;s.fatal=null
    s.work=0;s.sprintReady=true;s.boost=false;s.accidents=[];s.restRun=0;s.freshUntil=start.freshUntil??0
    s.lastAccept=start.lastAccept??-30;s.tired=start.tired??false;s.streak=start.streak??0
    s.rain=420+random(s,270)
    sync(s)
    if(s.day===1&&s.month===1){
      const meal=s.time===480?'早餐':'夜宵'
      add(s,0,0,158,35,6,meal,22+random(s,8),1,meal)
      add(s,15,1,175,28,7,'药品',15+random(s,8),1,'药品')
      add(s,26,18,93,16,2,'近单',14+random(s,6),1,meal)
      s.offers.unshift(s.offers.pop())
    }else for(let i=0;i<3;i++)spawn(s)
    s.next=s.time+period(s).gap
    return s
  }
  function following(s){
    if(!s.over||s.fatal)throw Error('No following shift')
    const newMonth=s.day===DAYS
    return {rules,month:s.month+(newMonth?1:0),day:newMonth?1:s.day+1,income:newMonth?0:s.income,
      wallet:s.wallet,power:s.power,bike:s.bike,champion:s.champion,stamina:s.stamina,
      freshUntil:Math.max(0,s.freshUntil-END),lastAccept:Math.max(-30,s.lastAccept-END),
      streak:streak(s),tired:s.tired}
  }
  function add(s,shop,home,gross,limit,prep,tag,lifetime,units=1,kind='正餐'){
    const id=++s.seq,commission=fee(gross)
    s.offers.push({shop,home,kind,gross,commission,pay:gross-commission,units,tag,id,posted:s.time,ready:s.time+prep,
      deadline:Math.min(END,s.time+limit),expires:Math.min(END,s.time+lifetime),picked:false})
  }
  function air(i,j){
    const a=Roads.nodes[i],b=Roads.nodes[j]
    return Math.hypot(a.x-b.x,a.y-b.y)*.5107
  }
  const bands=[
    {name:'超近',limit:800},{name:'短途',limit:1600},{name:'中程',limit:2800},
    {name:'长途',limit:4200},{name:'跨区',limit:Infinity}
  ]
  const band=meters=>bands.findIndex(b=>meters<=b.limit)
  // Keep mixed distances in the rotation. Both legs use shortest rideable
  // street distances, including the trip from the rider to the pickup.
  function dispatch(s,origin,pool,target,relay=false){
    const choices=[]
    for(const kind of new Set(pool)){
      const meta=kinds[kind]
      for(const i of meta.shops){
        if(!relay&&s.offers.some(o=>o.shop===i))continue
        const nick=shops[i].node
        const d=Roads.distance(nick,origin)
        if(target===0&&d>1000)continue
        for(let j=0;j<homes.length;j++){
          const h=homes[j]
          if(kind==='文件'&&h.type!=='office')continue
          const dist=Roads.distance(nick,h.node)
          if(dist<90||d+dist>6400)continue
          if(target===0&&d+dist>1250)continue
          const tier=band(d+dist)
          const maxPickup=target===0?350:target===1?650:target===2?1100:1550
          const penalty=Math.abs(tier-target)*5000+Math.max(0,d-maxPickup)*3+Math.max(0,d-dist)*.6
          choices.push({i,j,kind,d,dist,penalty})
        }
      }
    }
    if(!choices.length)return target===0?dispatch(s,origin,pool,1,relay):null
    // Pick a category before a route so that a cuisine with many branches
    // does not crowd pharmacies and document couriers out of the market.
    const best=Math.min(...choices.map(v=>v.penalty))
    const group=choices.filter(v=>v.penalty<=best+110)
    const kindsHere=pool.filter(k=>group.some(v=>v.kind===k))
    const k=kindsHere[random(s,kindsHere.length)]
    const routes=group.filter(v=>v.kind===k)
    return routes[random(s,routes.length)]
  }
  function spawn(s){
    const p=period(s)
    const special=weekend(s)&&s.seq%4===0
    const origin=s.job?.node??s.pos
    const roll=random(s,100)
    const tier=special?1+random(s,3):s.seq%5===0?0:roll<14?0:roll<41?1:roll<73?2:roll<91?3:4
    const pool=special?['鲜花','蛋糕']:p.kinds
    const order=dispatch(s,origin,pool,tier)||dispatch(s,origin,p.kinds,2)
    if(!order)return
    const {kind,i,j,d,dist}=order,meta=kinds[kind]
    const prep=meta.prep||2+random(s,8),rush=meta.fast||(!meta.special&&random(s,6)===0),wet=weather(s)===1
    const base=(rules>=7?52:70)+Math.round((d*.6+dist)*.036)+random(s,16)+(rush?24:0)+(wet?20:0)
    const gross=Math.round(base*p.rate*(meta.rate||100)/10000)
    const limit=Math.max(prep,Math.ceil(d/160))+Math.ceil(dist/165)+(rush?7:12+random(s,6))
    const group=meta.group&&random(s,100)<26?2+random(s,2):1
    // The distance is travelled only once. Split the bundle price evenly.
    const price=rules>=7&&group>1?Math.round(gross*(1+.28*(group-1))/group):gross
    const tag=meta.special?'周末'+kind:rush?'急送'+kind:kind
    add(s,i,j,price,limit+group-1,prep,tag,10+random(s,11),group,kind)
  }
  function market(s){
    // Close dispatch only. Existing stops can still be completed at the agreed price.
    if(offDuty(s)){s.offers.length=0;return}
    const lost=s.offers.filter(o=>o.expires<=s.time)
    if(lost.length){
      s.offers=s.offers.filter(o=>o.expires>s.time)
      s.missed+=lost.length
      s.lastTaken={...lost.at(-1),at:s.time,rider:1000+random(s,9000)}
    }
    if(s.time>=s.next||period(s).at===s.time){
      spawn(s)
      s.next=s.time+period(s).gap+random(s,3)
    }
  }
  const stop=(o,pick)=>({id:o.id,pick,node:(pick?shops[o.shop]:homes[o.home]).node})
  function movingPath(s){
    const job=s.job
    if(job?.phase!=='travel')return null
    if(job.oldFrom!=null)return DayShift.movingPath({...s,pos:job.oldFrom,job:{...job,node:job.oldTo}})
    if(job.classic)Roads.configure(job.depart-1080,weather(s,job.depart)===1?1:0,job.kmh)
    else sync(s,job.depart,job.kmh)
    const path=route(s.pos,job.node,job.push?'short':job.mode)
    sync(s)
    return job.push?{...path,minutes:job.total,walk:path.meters,traffic:0}:path
  }
  function pickup(o){
    const shop=shops[o.shop]
    return o.relay?{name:shop.name.split(' · ')[1]+'门口 · 骑手交接',node:shop.node}:shop
  }
  function preview(s,o){return evaluate(s,[stop(o,true),stop(o,false)],[o])}
  function evaluate(s,plan=s.plan,orders=s.active,mode=s.mode){
    const job=s.job,inPlan=orders===s.active
    let at=s.time,prev=s.pos,meters=0,delay=0,late=0
    let stamina=s.stamina,power=s.power,cargo=load(s),blocked=false,cost=0
    if(job&&!inPlan){
      prev=job.node;at+=job.left
      stamina=job.afterStamina;power=job.afterPower
      const first=s.plan[0],o=s.active.find(v=>v.id===first.id)
      if(job.phase==='travel'||job.phase==='delay'){
        if(first.station){at+=stations[first.idx].minutes;power=capacity(s)}
        else{
          const wait=first.pick?Math.max(0,o.ready-at):0
          stamina=waitRest(stamina,wait)
          at+=first.pick?wait+1:(homes[o.home].type==='gate'?1:3)+o.units-1
          stamina=Math.max(0,stamina-effort(o,first.pick))
        }
      }
      if(o)cargo+=first.pick?weight(o):-weight(o)
    }
    const lookup=new Map(orders.map(o=>[o.id,o]))
    const legs=plan.map((st,i)=>{
      const order=lookup.get(st.id)
      const place=st.station?stations[st.idx]:st.pick?pickup(order):homes[order.home]
      const locked=i===0&&job&&inPlan
      const riding=locked&&job.phase==='travel'
      const t=riding?{path:movingPath(s),kmh:job.kmh,push:job.push,drain:power-job.afterPower,
        exertion:stamina-job.afterStamina}:trip(s,prev,st.node,stamina,power,cargo,mode,st.station,at)
      const {path}=t
      const distance=riding?Math.round(path.meters*job.left/job.total):path.meters
      meters+=distance
      const travel=riding||locked&&job.phase==='delay'?job.left:path.minutes
      at+=travel
      if(t.blocked)blocked=true
      power=Math.max(0,power-t.drain)
      stamina=Math.max(0,stamina-t.exertion)
      const wait=st.pick?Math.max(0,order.ready-at):0
      const service=locked&&!riding&&job.phase!=='delay'?job.left-wait:st.station?place.minutes:st.pick?1:(place.type==='gate'?1:3)+order.units-1
      at+=wait+service
      const diff=st.station?0:at-order.deadline
      delay+=path.traffic
      if(st.station){
        power=capacity(s);cost+=place.cost
      }else{
        stamina=Math.max(0,waitRest(stamina,wait)-effort(order,st.pick))
        cargo+=st.pick?weight(order):-weight(order)
        if(!st.pick)late+=Math.max(0,diff)+Math.max(0,at-END)*2
      }
      prev=st.node
      return {...st,order,place,...t,distance,travel,wait,service,at,diff,power,stamina}
    })
    sync(s)
    return {legs,time:at-s.time,meters,delay,late,stamina,power,cost,blocked}
  }
  function canDepart(s){
    const p=s.plan[0]
    if(!s.bike||!p||p.station||s.job)return true
    return !trip(s,s.pos,p.node,s.stamina,s.power,load(s),s.mode,false).blocked
  }
  function valid(plan,orders){
    const taken=new Set(orders.filter(o=>o.picked).map(o=>o.id))
    for(const st of plan){
      if(st.station)continue
      if(st.pick)taken.add(st.id)
      else if(!taken.has(st.id))return false
    }
    return true
  }
  function optimize(s){
    const locked=s.job?1:0
    function score(plan){
      const e=evaluate(s,plan)
      return (e.blocked?100000:0)+e.time+e.late*6+e.meters/100000
    }
    let order=s.plan,best=score(order)
    function consider(plan){
      const v=score(plan)
      if(v<best){best=v;order=plan}
    }
    function visit(done,left){
      if(!left.length)return consider(done)
      left.forEach((p,i)=>{
        if(!p.station&&!p.pick&&left.some(q=>q.pick&&q.id===p.id))return
        visit([...done,p],left.filter((_,j)=>j!==i))
      })
    }
    // Exact for small stacks. Larger queues use deadline-aware nearest
    // neighbours and bounded local moves, avoiding factorial work.
    if(order.length-locked<=6)visit(order.slice(0,locked),order.slice(locked))
    else{
      const done=order.slice(0,locked),left=order.slice(locked)
      const byId=new Map(s.active.map(o=>[o.id,o]))
      const pending=new Set(left.filter(p=>p.pick).map(p=>p.id))
      let from=done[0]?.node??s.pos
      while(left.length){
        let idx=-1,min=Infinity
        left.forEach((p,i)=>{
          if(!p.station&&!p.pick&&pending.has(p.id))return
          const o=byId.get(p.id)
          const cost=air(from,p.node)/155+(o?o.deadline-s.time:0)*.21+(p.pick?1.8:0)
          if(cost<min){min=cost;idx=i}
        })
        const [p]=left.splice(idx,1)
        done.push(p);pending.delete(p.id);from=p.node
      }
      consider(done)
      for(let i=locked;i<Math.min(28,order.length);i++){
        for(let j=i+1;j<Math.min(order.length,i+6);j++){
          const next=order.slice()
          next.splice(i,0,...next.splice(j,1))
          if(valid(next,s.active))consider(next)
        }
      }
    }
    s.plan=order
  }
  const issues={
    guard:['保安拦车','小区不让骑车进，顾客备注要送到家门口。','登记后步行送达',5,'联系顾客到门口取',2,30],
    office:['写字楼等电梯','客梯还没到，顾客希望送到工位。','等电梯送到工位',4,'交给前台并留言',1,25],
    stairs:['老楼没有电梯','顾客住六楼，备注写着「麻烦送上楼」。','爬楼送到家门口',4,'电话协商放楼下',1,40],
    gate:['顾客不在门口','电话暂时没人接，附近有一个自提架。','等顾客回来',3,'放上自提架并拍照',1,15],
    wait:['商家还没出餐','后厨还在准备这份餐。','等餐并取餐',0,'先跑下一站',0,0]
  }
  function service(s,left,bad=false){
    const st=s.plan[0],o=s.active.find(a=>a.id===st.id)
    const phase=st.station?'swap':st.pick?'pickup':'deliver'
    if(phase==='deliver')left+=o.units-1
    s.job={phase,left,total:left,node:s.pos,bad,
      afterPower:st.station?capacity(s):s.power,
      afterStamina:st.station?s.stamina:Math.max(0,waitRest(s.stamina,st.pick?left-1:0)-effort(o,st.pick))}
  }
  const accidents={
    scrape:{title:'途中剐蹭',note:'停车检查车况和货箱。',loss:8,slow:rules>=7?7:12,quick:4,cost:80},
    tire:{title:'轮胎破损',note:'车胎被碎玻璃扎破，需要补胎。',loss:5,slow:rules>=7?9:19,quick:6,cost:120},
    box:{title:'货箱松脱',note:'颠簸震松了绑带，必须固定货箱。',loss:4,slow:rules>=7?6:9,quick:3,cost:45},
    skid:{title:'雨中侧滑',note:'积水路段打滑，车轮和刹车需要检修。',loss:14,slow:rules>=7?11:24,quick:8,cost:150},
    lapse:{title:'疲劳撞上护栏',note:'注意力涣散，车把受损。处理后自动退出全速。',loss:18,slow:rules>=7?15:30,quick:12,cost:180}
  }
  // Paid help still saves a deadline, but does not buy a second shift.
  if(rules>=7)for(const event of Object.values(accidents))event.quick=event.slow-2
  const fatalTitle='夜之城没有活着的传奇'
  // Use only the conditions captured at departure. Neither the forecast nor
  // the live job stores odds. One roll covers all outcomes, including a fatal one.
  function arrivalOdds(job){
    // Journeys already in progress when migrating from V4 carried a fixed value.
    if(job.ridden==null)return {danger:job.danger||0,lethal:0}
    const {ridden,depart,wet,boost,tired,fresh,cargo,traffic,initialStamina:stamina}=job
    if(ridden<=0)return {danger:0,lethal:0}
    const night=depart<360||depart>=1260
    const critical=night&&boost&&tired&&stamina<=150
    if(job.rules===5){
      const danger=(night?2:0)+(wet?2:0)+(stamina<=150?12:stamina<=400?5:0)
        +(boost?6:0)+(tired?5:0)-(fresh?3:0)
      return {danger:Math.max(0,danger),lethal:critical?2:0}
    }
    const fatigue=15*(job.initialFatigue/100)**2
    const conditions=(night?1.5:0)+(wet?2.5:0)+Math.min(4,traffic*.7)
    const handling=(boost?(job.rules>=7&&!wet&&!tired&&stamina>400&&!night?1:5):0)+Math.min(5,Math.max(0,cargo-1)*.8)
    const exposure=Math.min(1.7,.18+ridden/1800)
    const base=.4+fatigue+conditions+handling
    const danger=Math.min(45,Math.round(base*exposure*(fresh?.6:1)*100)/100)
    return {danger,lethal:critical?Math.round(danger*7)/100:0}
  }
  function crashType(s,job){
    const n=random(s,100)
    if(job.wet&&n<55)return 'skid'
    if((job.tired||job.initialStamina<=400)&&n<48)return 'lapse'
    return n<52?'scrape':n<80?'tire':'box'
  }
  // Independent roll per delivery minute. Checking for a relay must not
  // advance the market or accident RNG. Older journals rolled on delivery.
  function relayDue(s){
    if(rules<9)return random(s,100)<(rules===8?3:7)
    let n=s.seed^Math.imul(s.time,0x6d2b79f5)
    n=Math.imul(n^(n>>>16),0x85ebca6b)
    n=Math.imul(n^(n>>>13),0xc2b2ae35)
    return ((n^(n>>>16))>>>0)%10000<25
  }
  function assignRelay(s){
    if(offDuty(s)||s.time>END-36||s.relays>=3||s.time-s.lastRelay<120||s.active.some(o=>o.relay)||!relayDue(s))return
    const route=dispatch(s,s.job?.node??s.pos,['正餐'],random(s,2)+1,true)
    if(!route)return
    const {i,j,d,dist}=route
    const gross=175+Math.round((d+dist)*.035)
    const due=Math.ceil((d+dist)/155)+10
    add(s,i,j,gross,due,0,'事故接力',1,1,'正餐')
    const o=s.offers.pop()
    o.relay={rider:1000+random(s,9000),reason:['车辆故障','意外摔倒','路口剐蹭'][random(s,3)]}
    const eta=s.time+preview(s,o).time
    if(eta+3>END)return
    o.deadline=Math.min(END,Math.max(o.deadline,eta+6))
    s.active.push(o)
    // Keep the current stop, remaining time and power consumption intact.
    s.plan.splice(s.job?1:0,0,stop(o,true),stop(o,false))
    s.relays++;s.lastRelay=s.time
    if(!s.job)s.auto=false
    s.event={type:'relay',id:o.id}
  }
  function begin(s){
    if(!s.plan.length){s.auto=false;return}
    const {node,station}=s.plan[0]
    const cargo=load(s)
    const t=trip(s,s.pos,node,s.stamina,s.power,cargo,s.mode,station)
    if(t.blocked){s.auto=false;return}
    const {path,kmh,push}=t
    s.job={phase:'travel',node,mode:s.mode,depart:s.time,total:path.minutes,left:path.minutes,meters:path.meters,
      kmh,push:!!push,rules,ridden:path.meters-path.walk,traffic:path.traffic,cargo,wet:weather(s)===1,
      boost:s.boost,tired:s.tired,fresh:energized(s),initialFatigue:fatigueLevel(s),
      initialStamina:s.stamina,initialPower:s.power,
      afterStamina:Math.max(0,s.stamina-t.exertion),afterPower:s.power-t.drain}
    if(!path.minutes)arrive(s)
  }
  function alternative(s){
    return s.plan.findIndex((p,i)=>i&&(p.station||p.pick||s.active.find(o=>o.id===p.id).picked))
  }
  function arrive(s){
    const job=s.job
    s.pos=job.node;s.meters+=job.meters;s.job=null
    const {danger,lethal}=arrivalOdds(job)
    if(danger){
      const roll=random(s,10000)/100
      if(roll<lethal){
        s.fatal={at:s.time,day:s.day,month:s.month,meters:s.meters}
        s.accidents.push({kind:'fatal',at:s.time,cost:0,minutes:0})
        s.stamina=0
        end(s)
        return
      }
      if(s.time<END&&roll<danger){
        const kind=crashType(s,job)
        s.event={type:'accident',kind}
        s.stamina=Math.max(0,s.stamina-accidents[kind].loss*10)
        if(kind==='lapse')s.boost=false
        return
      }
    }
    if(job.rules>=7){
      const order=s.active.find(o=>o.id===s.plan[0].id)
      if(!job.boost&&job.ridden>=500)s.sprintReady=true
      if(order&&!order.relay&&!order.sprint&&s.sprintReady&&job.boost&&job.ridden>=1000&&
          !job.wet&&!job.tired&&job.initialStamina>400){
        order.sprint=true
        s.sprintReady=false
      }
    }
    onsite(s)
  }
  function onsite(s){
    const first=s.plan[0],o=s.active.find(o=>o.id===first.id)
    if(first.station)return service(s,stations[first.idx].minutes)
    if(first.pick){
      const wait=o.ready-s.time
      if(wait>0)s.event={type:'wait',wait,canLeave:alternative(s)>0}
      else service(s,1)
    }else{
      const type=homes[o.home].type
      if(type!=='gate'||random(s,3)===0)s.event={type}
      else service(s,1)
    }
  }
  function deliver(s,o,bad){
    const late=Math.max(0,s.time-o.deadline)
    if(late>=6)bad=true
    const fine=Math.min(Math.round(o.pay*(rules>=7 ? .5 : .6)),late*10)
    const penalty=bad?Math.min(o.pay-fine,rules>=7?30:40):0
    const qualifies=rules>=7&&!late&&!bad&&!o.relay
    if(qualifies){
      for(const other of s.active)if(other!==o&&other.picked&&!other.relay)other.combo=true
    }
    for(let unit=1;unit<=o.units;unit++){
      const tip=(!late&&!bad&&random(s,4)===0)?20:0
      const sprintBonus=qualifies&&unit===1&&o.sprint?SPRINT:0
      const comboBonus=qualifies&&unit===1&&o.combo?COMBO:0
      const net=o.pay+tip+sprintBonus+comboBonus-fine-penalty
      s.cash+=net;s.wallet+=net;s.income+=net
      s.history.push({...o,unit,at:s.time,late,bad,tip,sprintBonus,comboBonus,fine,penalty,net})
    }
    if(s.income>=GOAL)s.champion=true
    s.active=s.active.filter(a=>a!==o)
    if(rules<9&&!o.relay)assignRelay(s)
  }
  function badReviewChance(s,type){
    const base=issues[type][6]
    if(rules<10)return base
    // Match the one-decimal rating shown to the player. Cap the low-rating penalty.
    const stars=Number(rating(s))
    if(rules===10)return Math.round(base*Math.min(1.5,5.5-stars))
    // Each 0.1 star away from 4.5 changes the base chance by 4%, up to 20%.
    const factor=1+(4.5-Math.max(4,stars))*0.4
    return Math.round(base*factor)
  }
  function choose(s,quick){
    const {type,wait,canLeave}=s.event,info=issues[type]
    if(type==='relay'){
      s.event=null
      if(quick){
        s.auto=true
        if(!s.job)begin(s)
      }
      return true
    }
    if(type==='accident'){
      const kind=s.event.kind||'scrape',info=accidents[kind]
      const minutes=quick?info.quick:info.slow,cost=quick?info.cost:0
      s.accidents.push({kind,at:s.time,cost,minutes})
      s.wallet-=cost
      s.event=null
      s.job={phase:'delay',node:s.pos,total:minutes,left:minutes,afterPower:s.power,afterStamina:s.stamina}
      return true
    }
    if(type==='wait'&&quick&&!canLeave)return false
    s.event=null
    if(type==='wait'){
      if(quick){
        s.plan.unshift(...s.plan.splice(alternative(s),1))
        begin(s)
      }else service(s,wait+1)
    }else service(s,quick?info[5]:info[3],quick&&random(s,100)<badReviewChance(s,type))
    return true
  }
  function end(s){
    if(s.job?.phase==='travel')s.meters+=Math.round(s.job.meters*(1-s.job.left/s.job.total))
    s.over=true;s.job=null;s.auto=false;s.event=null;s.offers=[]
  }
  function minute(s,resting){
    s.time++
    if(s.job&&!resting)s.work++
    if(s.time<END)market(s)
    if(resting)restMinute(s)
    else s.restRun=0
    const job=s.job
    if(job&&!resting){
      const delivering=rules>=9&&!s.plan[0].station&&job.phase!=='delay'
      job.left--
      if(job.phase==='pickup'&&job.left>0)s.stamina=waitRest(s.stamina,1)
      if(job.phase==='travel'){
        const r=job.left/job.total
        s.power=job.afterPower+Math.round((job.initialPower-job.afterPower)*r)
        s.stamina=job.afterStamina+Math.round((job.initialStamina-job.afterStamina)*r)
      }
      if(!job.left){
        s.power=job.afterPower;s.stamina=job.afterStamina
        if(job.phase==='travel')arrive(s)
        else if(job.phase==='delay'){s.job=null;onsite(s)}
        else{
          const st=s.plan.shift(),o=s.active.find(a=>a.id===st.id)
          s.job=null
          if(st.station){
            const station=stations[st.idx]
            s.wallet-=station.cost
            s.swaps.push({idx:st.idx,at:s.time,cost:station.cost})
          }else if(st.pick)o.picked=true
          else deliver(s,o,job.bad)
        }
      }
      // Finish this minute first. Existing prompts take precedence, and a
      // completed drop-off never triggers a new handoff.
      if(delivering&&!s.over&&!s.event&&(job.phase!=='deliver'||job.left>0))assignRelay(s)
      if(!s.job&&s.auto&&!s.event&&s.time<END)begin(s)
    }
    if(s.time>=END)end(s)
  }
  function rating(s){
    const stars=s.history.reduce((sum,h)=>sum+(h.bad?1:h.late?3:5),0)
    return ((stars+5)/(s.history.length+1)).toFixed(1)
  }
  // The clock, rest and purchases are deterministic inputs to score replay.
  function act(s,type,a,b){
    if(s.over||(s.event&&type!=='choose'))return false
    switch(type){
      case 'tick':
      case 'rest':{
        if(!Number.isInteger(a)||a<1||a>END||type==='rest'&&s.job)return false
        let n=0
        while(n<a&&!s.event&&!s.over){minute(s,type==='rest');n++}
        a=n
        break
      }
      case 'take':{
        if(offDuty(s))return false
        const o=s.offers.find(o=>o.id===a)
        if(!o||o.expires<=s.time)return false
        s.offers=s.offers.filter(u=>u!==o)
        s.restRun=0;accepted(s)
        s.active.push(o);s.plan.push(stop(o,true),stop(o,false))
        break
      }
      case 'release':{
        const o=s.active.find(o=>o.id===a)
        if(!o||o.relay||o.picked||(s.job&&s.plan[0].id===a))return false
        s.active=s.active.filter(u=>u!==o)
        s.plan=s.plan.filter(st=>st.id!==a)
        break
      }
      case 'move':{
        if(!Number.isInteger(a)||!Number.isInteger(b)||!s.plan[a]||!s.plan[b]||(s.job&&(!a||!b)))return false
        const copy=s.plan.slice()
        copy.splice(b,0,...copy.splice(a,1))
        if(!valid(copy,s.active))return false
        s.plan=copy
        break
      }
      case 'optimize':if(!s.plan.length)return false;optimize(s);break
      case 'boost':s.boost=!s.boost;break
      case 'mode':s.mode=s.mode==='fast'?'short':'fast';break
      case 'ride':
        if(!s.plan.length||s.job||!canDepart(s))return false
        s.restRun=0;s.auto=true;begin(s);break
      case 'auto':if(!s.job)return false;s.auto=!s.auto;break
      case 'station':{
        if(!s.bike||!Number.isInteger(a)||!stations[a]||(s.job&&s.plan[0].station))return false
        s.plan=s.plan.filter(p=>!p.station)
        s.plan.splice(s.job?1:0,0,swapStop(a))
        break
      }
      case 'removeStation':{
        if(!stationIn(s)||(s.job&&s.plan[0].station))return false
        s.plan=s.plan.filter(p=>!p.station)
        break
      }
      case 'buy':{
        if(s.job||!Number.isInteger(a)||!bikes[a]||a<=s.bike||bikes[a].price>s.wallet)return false
        s.wallet-=bikes[a].price;s.bike=a;s.power=capacity(s);s.plan=s.plan.filter(p=>!p.station);break
      }
      case 'choose':if(!s.event||![0,1].includes(a)||!choose(s,a))return false;break
      case 'finish':end(s);break
      default:return false
    }
    sync(s)
    const prev=s.actions.at(-1)
    if(type==='tick'&&prev?.[0]==='tick')prev[1]+=a
    else s.actions.push([type,a??null,b??null])
    return true
  }
  // Reconstruct the existing journal with its historical rules and node IDs.
  // A leg already under way keeps its original path and arrival time.
  function migrate(seed,old,start){
    if(start?.rules>=rules)throw Error('Cannot downgrade an active career')
    if(rules>=6){
      const s=previous.replay(seed,old.actions,start,old.legacy)
      if(offDuty(s))s.offers.length=0
      s.legacy=old;s.actions=[]
      return s
    }
    const s=DayShift.replay(seed,old.actions,start,old.legacy)
    s.legacy=old;s.actions=[];s.work=0;s.sprintReady=true;s.relays=0;s.lastRelay=-120;s.fatal=null
    const oldPos=ClassicRoads.nodes[s.pos]
    s.pos=near(oldPos.x,oldPos.y)
    for(const st of s.plan){
      const o=s.active.find(v=>v.id===st.id)
      st.node=st.station?stations[st.idx].node:stop(o,st.pick).node
    }
    if(s.job){
      if(s.job.phase==='travel'){
        s.job.oldFrom=oldPos.id;s.job.oldTo=s.job.node
        s.job.node=s.plan[0].node
      }else s.job.node=s.pos
    }
    sync(s)
    return s
  }
  function replay(seed,actions,start,legacy){
    if(!Number.isInteger(seed)||seed<0||seed>4294967295||!Array.isArray(actions)||actions.length>16384)throw Error('Invalid replay')
    const s=legacy?migrate(seed,legacy,start):create(seed,start)
    for(const event of actions){
      if(!Array.isArray(event)||event.length>3||!act(s,...event))throw Error('Invalid action')
    }
    return s
  }
  return {rules,newCareer,create,act,preview,evaluate,shops,homes,issues,weather,rank,rating,badReviewChance,ranks,types,replay,valid,sync,
    accidents,fatalTitle,fatigueLevel,pickup,band,bands,period,periods,weekday,weekend,kinds,weight,streak,energized,stateName,restBenefits,
    following,speed,bikes,movingPath,END,DAYS,GOAL,WORK_LIMIT,offDuty,canSprint,boostPercent,SPRINT,COMBO,capacity,pct,fatigue,units,load,recover,waitRest,stations,stationsByTime,stationIn,canDepart}
}

globalThis.DispatchV5=createDispatch(5)
globalThis.DispatchV6=createDispatch(6,DispatchV5)
globalThis.DispatchV7=createDispatch(7,DispatchV6)
globalThis.DispatchV8=createDispatch(8,DispatchV7)
globalThis.DispatchV9=createDispatch(9,DispatchV8)
globalThis.DispatchV10=createDispatch(10,DispatchV9)
globalThis.Game=createDispatch(11,DispatchV10)
