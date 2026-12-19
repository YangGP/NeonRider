// Frozen v2 rules for existing shift journals only. Do not use for new games.
globalThis.LegacyShift = (() => {
  const Roads=ClassicRoads
  const {near,route}=Roads
  const shops=[
    ['霓虹拉面 · 汉口路店',1900,980],['沪上咖啡 · 南京西路店',50,900],['老弄堂生煎 · 淮海店',1400,3340],
    ['夜猫烧肉 · 外滩店',3550,210],['鲜果计划 · 大世界店',1950,2470],['巷口馄饨 · 福州路店',3020,1030],
    ['云吞研究所 · 新天地店',1160,4010],['绿洲轻食 · 来福士店',1350,1510],['黑胶咖啡 · 人民路店',3280,2200],
    ['江南小厨 · 豫园店',3840,2980],['星火烤串 · 威海路店',-610,2430],['阿婆饭团 · 九江路店',1070,840],
    ['像素汉堡 · 上海广场店',1670,3000],['七号茶档 · 北京东路店',2030,40],['蓝调披萨 · 金陵东路店',2760,2040]
  ].map(([name,x,y])=>({name,node:near(x,y)}))
  const homes=[
    ['外滩金融中心',3990,1490,'office'],['虹光里 3 号楼',2890,720,'guard'],['豫园华庭 8 栋',3300,3070,'guard'],
    ['新天地广场',960,3610,'office'],['和平饭店东门',3690,90,'gate'],['上海书城',2290,1240,'gate'],
    ['福州路 318 弄',2760,1140,'stairs'],['大世界公寓 2 栋',2100,2860,'guard'],['人民广场地铁站 9 口',800,1100,'gate'],
    ['南京西路 602 弄',-1040,1730,'stairs'],['静安国际大厦',-1090,2830,'office'],['南苏州路 189 弄',2710,-420,'stairs'],
    ['上海大剧院西门',330,2090,'gate'],['老西门花苑 6 栋',2650,3820,'guard'],['思南里 7 号',30,4010,'stairs'],
    ['金陵大厦 B 座',3010,2060,'office'],['人民公园北门',486,1030,'gate'],['豫园商城',4100,2490,'gate']
  ].map(([name,x,y,type])=>({name,node:near(x,y),type}))
  const types={office:'写字楼',guard:'小区门禁',stairs:'老式楼梯房',gate:'门口交付'}
  const END=360, DAYS=30, GOAL=100000 // money is held in tenths of a yuan
  const bikes=[
    {name:'街巷单车',speed:16,price:0},
    {name:'流光电驴',speed:22,price:2800},
    {name:'疾风轻骑',speed:28,price:9800},
    {name:'雷霆机车',speed:36,price:22000}
  ]
  const ranks=[[0,'无名众包'],[500,'街区快手'],[2000,'夜行先锋'],[5000,'霓虹王牌'],[10000,'传奇单王']]
  const rank=money=>ranks.reduce((r,[v],i)=>money>=v*10?i:r,0)
  const weather=(s,m=s.time)=>m<s.rain?0:m<s.rain+50?1:2
  const speed=s=>bikes[s.bike].speed
  function sync(s,m=s.time){Roads.configure(m,weather(s,m),speed(s))}
  function random(s,max){
    s.rng=(Math.imul(1664525,s.rng)+1013904223)>>>0
    return Math.floor(s.rng/4294967296*max)
  }
  function create(seed=Date.now()>>>0,start={month:1,day:1,income:0,wallet:0,bike:0,champion:false}){
    const s={seed,rng:seed,time:0,pos:near(420,2700),seq:0,offers:[],active:[],plan:[],mode:'fast',
      cash:0,history:[],meters:0,event:null,over:false,actions:[],job:null,auto:false,
      start:{...start},...start,next:4,missed:0,lastTaken:null}
    s.rain=40+random(s,136)
    sync(s)
    if(s.day===1&&s.month===1){
      add(s,0,0,158,35,6,'热单',22+random(s,8))
      add(s,1,1,125,28,7,'普通单',15+random(s,8))
      add(s,2,2,186,23,4,'加急',10+random(s,6))
    }else for(let i=0;i<3;i++)spawn(s)
    return s
  }
  function following(s){
    if(!s.over)throw Error('Shift still active')
    const newMonth=s.day===DAYS
    return {month:s.month+(newMonth?1:0),day:newMonth?1:s.day+1,income:newMonth?0:s.income,
      wallet:s.wallet,bike:s.bike,champion:s.champion}
  }
  function add(s,shop,home,pay,limit,prep,tag,lifetime){
    const id=++s.seq
    s.offers.push({shop,home,pay,tag,id,posted:s.time,ready:s.time+prep,
      deadline:Math.min(END,s.time+limit),expires:Math.min(END,s.time+lifetime),picked:false})
  }
  function air(i,j){
    const a=Roads.nodes[i],b=Roads.nodes[j]
    return Math.hypot(a.x-b.x,a.y-b.y)*.5107
  }
  function spawn(s){
    // Only avoid duplicated restaurants in the live feed. A rider can carry
    // any number of different orders, including return visits to the same shop.
    const origin=s.job?.node??s.pos
    const nearby=shops.map((sh,i)=>({i,d:air(origin,sh.node)}))
      .filter(({i})=>!s.offers.some(o=>o.shop===i)).sort((a,b)=>a.d-b.d)
    if(!nearby.length)return
    const {i,d}=nearby[random(s,Math.min(6,nearby.length))]
    const targets=homes.map((h,j)=>({j,dist:air(shops[i].node,h.node)}))
      .filter(v=>v.dist>340&&v.dist<2200)
    const {j,dist}=targets[random(s,targets.length)]
    const prep=2+random(s,9),rush=random(s,4)===0,wet=weather(s)===1
    const pay=98+Math.round((d*.5+dist)*.046)+random(s,18)+(rush?33:0)+(wet?25:0)+(s.time>=240?18:0)
    const limit=Math.max(prep,Math.ceil(d/155))+Math.ceil(dist/160)+(rush?7:14+random(s,6))
    add(s,i,j,pay,limit,prep,rush?'加急':wet?'雨天补贴':s.time>=240?'夜宵单':pay>=175?'热单':'普通单',9+random(s,12))
  }
  function market(s){
    const lost=s.offers.filter(o=>o.expires<=s.time)
    if(lost.length){
      s.offers=s.offers.filter(o=>o.expires>s.time)
      s.missed+=lost.length
      s.lastTaken={...lost.at(-1),at:s.time,rider:1000+random(s,9000)}
    }
    if(s.time>=s.next){
      spawn(s)
      s.next=s.time+3+random(s,s.time>=240?5:4)
    }
  }
  const stop=(o,pick)=>({id:o.id,pick,node:(pick?shops[o.shop]:homes[o.home]).node})
  function preview(s,o){return evaluate(s,[stop(o,true),stop(o,false)],[o])}
  function movingPath(s){
    const job=s.job
    if(job?.phase!=='travel')return null
    sync(s,job.depart)
    const path=route(s.pos,job.node,job.mode)
    sync(s)
    return path
  }
  function evaluate(s,plan=s.plan,orders=s.active,mode=s.mode){
    sync(s)
    const job=s.job,inPlan=orders===s.active
    let at=s.time,prev=s.pos,meters=0,delay=0,late=0
    if(job&&!inPlan){prev=job.node;at+=job.left}
    const lookup=new Map(orders.map(o=>[o.id,o]))
    const legs=plan.map((st,i)=>{
      const order=lookup.get(st.id)
      const place=st.pick?shops[order.shop]:homes[order.home]
      const locked=i===0&&job&&inPlan
      const riding=locked&&job.phase==='travel'
      const path=riding?movingPath(s):route(prev,st.node,mode)
      const distance=riding?Math.round(path.meters*job.left/job.total):path.meters
      meters+=distance
      at+=riding?job.left:path.minutes
      const wait=st.pick?Math.max(0,order.ready-at):0
      const service=locked&&!riding?job.left-wait:st.pick?1:place.type==='gate'?1:3
      at+=wait+service
      const diff=at-order.deadline
      delay+=path.traffic
      if(!st.pick)late+=Math.max(0,diff)+Math.max(0,at-END)*2
      prev=st.node
      return {...st,order,place,path,distance,wait,service,at,diff}
    })
    return {legs,time:at-s.time,meters,delay,late}
  }
  function valid(plan,orders){
    const taken=new Set(orders.filter(o=>o.picked).map(o=>o.id))
    for(const st of plan){
      if(st.pick)taken.add(st.id)
      else if(!taken.has(st.id))return false
    }
    return true
  }
  function optimize(s){
    const locked=s.job?1:0
    function score(plan){
      const e=evaluate(s,plan)
      return e.time+e.late*6+e.meters/100000
    }
    let order=s.plan,best=score(order)
    function consider(plan){
      const v=score(plan)
      if(v<best){best=v;order=plan}
    }
    function visit(done,left){
      if(!left.length)return consider(done)
      left.forEach((p,i)=>{
        if(!p.pick&&left.some(q=>q.pick&&q.id===p.id))return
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
          if(!p.pick&&pending.has(p.id))return
          const o=byId.get(p.id)
          const cost=air(from,p.node)/155+(o.deadline-s.time)*.21+(p.pick?1.8:0)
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
    office:['电梯排长队','下班高峰，客梯口排满了人。顾客还在开会。','排队送到工位',4,'交给前台并留言',1,25],
    stairs:['老楼没有电梯','顾客住六楼，备注写着「麻烦送上楼」。','爬楼送到家门口',4,'电话协商放楼下',1,40],
    gate:['顾客不在门口','电话暂时没人接，附近有一个自提架。','等顾客回来',3,'放上自提架并拍照',1,15],
    wait:['商家还没出餐','后厨爆单，餐还在做。可以等餐，也可以先跑其他站点。','等餐并取餐',0,'先跑下一站',0,0]
  }
  function service(s,left,bad=false){
    s.job={phase:s.plan[0].pick?'pickup':'deliver',left,total:left,node:s.pos,bad}
  }
  function begin(s){
    if(!s.plan.length){s.auto=false;return}
    const node=s.plan[0].node
    sync(s)
    const path=route(s.pos,node,s.mode)
    s.job={phase:'travel',node,mode:s.mode,depart:s.time,total:path.minutes,left:path.minutes,meters:path.meters}
    if(!path.minutes)arrive(s)
  }
  function alternative(s){
    return s.plan.findIndex((p,i)=>i&&(p.pick||s.active.find(o=>o.id===p.id).picked))
  }
  function arrive(s){
    s.pos=s.job.node;s.meters+=s.job.meters;s.job=null
    const first=s.plan[0],o=s.active.find(o=>o.id===first.id)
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
    const fine=Math.min(Math.round(o.pay*.6),late*10)
    const penalty=bad?Math.min(o.pay-fine,40):0
    const tip=(!late&&!bad&&random(s,4)===0)?20:0
    const net=o.pay+tip-fine-penalty
    s.cash+=net;s.wallet+=net;s.income+=net
    if(s.income>=GOAL)s.champion=true
    s.history.push({...o,at:s.time,late,bad,tip,fine,penalty,net})
    s.active=s.active.filter(a=>a!==o)
  }
  function choose(s,quick){
    const {type,wait,canLeave}=s.event,info=issues[type]
    if(type==='wait'&&quick&&!canLeave)return false
    s.event=null
    if(type==='wait'){
      if(quick){
        s.plan.unshift(...s.plan.splice(alternative(s),1))
        begin(s)
      }else service(s,wait+1)
    }else service(s,quick?info[5]:info[3],quick&&random(s,100)<info[6])
    return true
  }
  function end(s){
    if(s.job?.phase==='travel')s.meters+=Math.round(s.job.meters*(1-s.job.left/s.job.total))
    s.over=true;s.job=null;s.auto=false;s.event=null;s.offers=[]
  }
  function minute(s,resting){
    s.time++
    if(s.time<END)market(s)
    const job=s.job
    if(job&&!resting&&--job.left===0){
      if(job.phase==='travel')arrive(s)
      else{
        const st=s.plan.shift(),o=s.active.find(a=>a.id===st.id)
        if(st.pick)o.picked=true
        else deliver(s,o,job.bad)
        s.job=null
        if(s.auto&&s.time<END)begin(s)
      }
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
        const o=s.offers.find(o=>o.id===a)
        if(!o||o.expires<=s.time)return false
        s.offers=s.offers.filter(u=>u!==o)
        s.active.push(o);s.plan.push(stop(o,true),stop(o,false))
        break
      }
      case 'release':{
        const o=s.active.find(o=>o.id===a)
        if(!o||o.picked||(s.job&&s.plan[0].id===a))return false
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
      case 'mode':s.mode=s.mode==='fast'?'short':'fast';break
      case 'ride':
        if(!s.plan.length||s.job)return false
        s.auto=true;begin(s);break
      case 'auto':if(!s.job)return false;s.auto=!s.auto;break
      case 'buy':{
        if(s.job||!Number.isInteger(a)||!bikes[a]||a<=s.bike||bikes[a].price>s.wallet)return false
        s.wallet-=bikes[a].price;s.bike=a;break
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
  function replay(seed,actions,start){
    if(!Number.isInteger(seed)||seed<0||seed>4294967295||!Array.isArray(actions)||actions.length>4096)throw Error('Invalid replay')
    const s=create(seed,start)
    for(const event of actions){
      if(!Array.isArray(event)||event.length>3||!act(s,...event))throw Error('Invalid action')
    }
    return s
  }
  return {create,act,preview,evaluate,shops,homes,issues,weather,rank,rating,ranks,types,replay,valid,sync,
    following,speed,bikes,movingPath,END,DAYS,GOAL}
})()
