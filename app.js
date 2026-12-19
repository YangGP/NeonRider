'use strict'
const $=q=>document.querySelector(q)
const clock=m=>(m>Game.END?'次日 ':'')+String(Math.floor((m>Game.END?m%Game.END:m)/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
const weekday=s=>'周'+'一二三四五六日'[Game.weekday(s)]
const goalText='¥'+(Game.GOAL/10).toLocaleString('en-US')
const amount=n=>'¥'+(n/10).toFixed(1)
const offerTotal=o=>o.gross*o.units
const workLeft=s=>Math.max(0,Game.WORK_LIMIT-s.work)
function sprintState(s){
  if(!s.sprintReady)return '需常速骑完一段 ≥500 米'
  if(s.tired||s.stamina<=400)return '需解除疲倦且体力高于 40%'
  if(Game.weather(s)===1)return '等雨停后再冲刺'
  return '就绪 · 全速骑满一段 1 公里'
}
const distance=m=>m<1000?Math.round(m)+' 米':km(m)+' km'
const km=m=>(m/1000).toFixed(1)
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const dlg=$('#dialog')
const key='edge-rider.v'+Game.rules,previous=['edge-rider.v10','edge-rider.v9','edge-rider.v8','edge-rider.v7','edge-rider.v6','edge-rider.v5','edge-rider.v4','neon-rider.v3','neon-rider.v2']
let store,game,tab,selected,saving=true,toastTimer,audioCtx
let paused=false,elapsed=0,lastTick=performance.now(),switchedAt=-Infinity
const frozen=()=>paused||dlg.open||document.hidden||game.over||!!game.event
function load(){
  for(const k of [key,key+'.bak',...previous.flatMap(k=>[k,k+'.bak'])]){
    try{
      const data=JSON.parse(localStorage.getItem(k))
      if(!data)continue
      const old=previous.some(prefix=>k.startsWith(prefix))
      if(old&&data.version===2){
        data.version=3;data.legacy=data.actions;data.actions=[]
      }
      if(old&&data.version===3){
        data.version=4
        data.legacy={actions:data.actions,legacy:data.legacy}
        data.actions=[]
      }
      while(old&&Number.isInteger(data.version)&&data.version>=4&&data.version<Game.rules){
        data.version++
        data.legacy={actions:data.actions,legacy:data.legacy}
        data.actions=[]
      }
      if(data.version!==Game.rules){saving=false;break}
      const s=Game.replay(data.seed,data.actions,data.start,data.legacy)
      if(!Array.isArray(data.scores)||typeof data.name!=='string'||!Game.bikes[s.bike])continue
      delete data.prior
      delete data.proof
      store=data;game=s;paused=!!data.paused||!!s.job||!!s.active.length
      if(old)setTimeout(()=>toast('进度已接续 · 点击疲劳度查看骑手状态'),250)
      else if(k!==key)setTimeout(()=>toast('上次存档异常，已恢复备份'),250)
      break
    }catch{}
  }
  if(!store){
    let old
    try{old=JSON.parse(localStorage.getItem('neon-rider.v1'))}catch{}
    store={version:Game.rules,name:old?.name||'骑手 '+Math.floor(1000+Math.random()*9000),
      scores:Array.isArray(old?.scores)?old.scores:[],sound:old?.sound??true,speed:1}
    game=Game.newCareer()
  }
  selected=store.selected;tab=game.plan.length?'plan':'offers'
}
function save(){
  if(!saving)return
  Object.assign(store,{seed:game.seed,start:game.start,legacy:game.legacy,actions:game.actions,selected,paused})
  try{
    const old=localStorage.getItem(key),current=JSON.stringify(store)
    if(old&&old!==current){
      try{if(JSON.parse(old).version===Game.rules)localStorage.setItem(key+'.bak',old)}catch{}
    }
    localStorage.setItem(key,current)
  }catch{saving=false;toast('浏览器无法存档，刷新会丢失本局进度')}
}
function toast(msg){
  clearTimeout(toastTimer)
  $('#toast').textContent=msg;$('#toast').classList.add('show')
  toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3000)
}
function tone(type){
  if(!store.sound)return
  try{
    audioCtx??=new AudioContext()
    if(audioCtx.state==='suspended')audioCtx.resume()
    const seq=({tap:[620],cash:[659,830,987,1318],take:[494,740,988],warn:[392,294]})[type]||[550]
    seq.forEach((hz,i)=>{
      const osc=audioCtx.createOscillator(),amp=audioCtx.createGain(),t=audioCtx.currentTime+i*.085
      osc.type='triangle';osc.frequency.value=hz
      amp.gain.setValueAtTime(.088,t);amp.gain.exponentialRampToValueAtTime(.001,t+.16)
      osc.connect(amp);amp.connect(audioCtx.destination);osc.start(t);osc.stop(t+.18)
    })
  }catch{}
}
load()
document.querySelectorAll('[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon))
const map=makeMap($('#map'),data=>{
  if(data.station!=null){showStations(+data.station);return}
  if(data.offer){selectOrder(+data.offer);return}
  if(tab==='plan'){
    if(+data.stop)move(+data.stop,game.job?1:0)
    else stopInfo(0)
  }else if(selected)orderInfo()
})
function btn(act,text,cls='outline',attrs=''){
  return '<button class="'+cls+'" data-action="'+act+'" '+attrs+'>'+text+'</button>'
}
function stopTag(pick,relay){
  if(pick&&relay)return '<i class="kind relay">接</i>'
  return '<i class="kind '+(pick?'':'to')+'">'+(pick?'取':'送')+'</i>'}
function primary(act,title,glyph='bolt',disabled=false){
  return btn(act,icon(glyph,23)+title+icon('fast',20),'primary',disabled?'disabled':'')
}
function orderCard(o){
  const v=Game.preview(game,o),active=o.id===selected
  const zone=Game.bands[Game.band(v.meters)].name
  const tagClass=o.tag.startsWith('周末')?'special':/急/.test(o.tag)?'rush':o.units>1?'hot':o.kind==='商超'?'wet':''
  const lifetime=o.expires-game.time
  const life='<span class="life '+(lifetime<=3?'urgent':'')+'" title="预计可抢时间">可抢 '+lifetime+' 分</span>'
  const tag=o.units>1?o.kind+'×'+o.units:o.tag==='近单'?o.kind:o.tag
  const top='<span class="orderTop"><b class="price"><small>原价</small><i>¥</i>'+(offerTotal(o)/10).toFixed(1)+'</b><span class="tag '+tagClass+'">'+tag+'</span>'+life+'<span class="deadline '+(v.late||o.deadline-game.time<10?'red':'')+'">'+icon('clock',15)+clock(o.deadline)+' 前送达</span></span>'
  const places=v.legs.map(l=>'<span class="stop">'+stopTag(l.pick)+'<strong>'+l.place.name+'</strong><small>'+(l.pick?'<span class="zone z'+Game.band(v.meters)+'">'+zone+'</span>':'')+distance(l.distance)+'</small></span>').join('')
  return btn('select',top+places+(active?'<i class="corner">'+icon('tick',15)+'</i>':''),'order'+(active?' selected':''),'data-id="'+o.id+'" aria-pressed="'+active+'" title="'+(active?'查看订单详情':'预览路线')+'"')
}
function planCard(l,i){
  const n=game.plan.length
  const arr=dir=>{
    const j=i+dir,p=game.plan.slice()
    p.splice(j,0,...p.splice(i,1))
    const can=j>=0&&j<n&&Game.valid(p,game.active)&&(!game.job||i>0&&j>0)
    return btn('move',icon(dir<0?'up':'down',19),'sort','aria-label="'+(dir<0?'上移':'下移')+'第'+(i+1)+'站" data-from="'+i+'" data-to="'+j+'" '+(can?'':'disabled'))
  }
  const t=!i&&game.job?taskName()+' · '+game.job.left+' 分钟':l.station?'换电 '+l.place.minutes+' 分钟':l.pick?(l.order.relay?'事故接力 · 现场交接':l.wait?'预计等餐 '+l.wait+' 分钟':clock(l.order.ready)+' 出餐'):clock(l.order.deadline)+' 前送达'
  const label=l.station?
    '<span class="stop"><i class="kind swap">换</i><strong>'+l.place.name+'</strong></span><small>−'+amount(l.place.cost)+' · '+t+'</small><small class="swapText">'+(l.push?'推车 ':'')+distance(l.distance)+'　'+clock(l.at)+' 满电</small>':
    '<span class="stop">'+stopTag(l.pick,l.order.relay)+'<strong>'+l.place.name+'</strong></span><small>#'+String(l.id).padStart(2,'0')+' · '+amount(l.order.pay*l.order.units)+'　'+t+'</small><small class="'+(l.blocked||l.diff>0?'red':'cyan')+'">'+distance(l.distance)+'　'+(l.blocked?'电量不足 · ': '预计 ')+clock(l.at)+(l.pick?(l.order.relay?' 交接':' 取餐'):' 送达')+'</small>'
  return '<div class="planCard '+(l.order?.relay?'relayCard ':'')+(!i?'next':'')+'"><b>'+(i+1)+'</b>'+btn('stop',label,'stopBtn','data-id="'+i+'"')+'<div>'+arr(-1)+arr(1)+'</div></div>'
}
function taskName(){
  if(game.job?.phase==='delay')return '事故处理中'
  if(game.job?.push)return '推车前往换电站'
  if(game.job?.phase==='pickup'&&game.job.left>1)return '等餐歇脚'
  return {swap:'换电中',travel:'骑行中',pickup:'取餐中',deliver:'交付中'}[game.job?.phase]
}
function motion(){
  const job=game.job
  return job?.phase==='travel'?1-(job.left-elapsed/1000)/job.total:0
}
function patch(el,html){
  if(el._html!==html){el.innerHTML=html;el._html=html}
}
function setItems(rows){
  const el=$('#items')
  // Keep tap targets and list scroll stable between clock updates.
  if(el.dataset.tab!==tab){el.replaceChildren();el.dataset.tab=tab;el.scrollTop=0}
  rows.forEach(([key,html],i)=>{
    const prev=el.children[i]
    if(prev?.dataset.row===key&&prev._html===html)return
    const tpl=document.createElement('template')
    tpl.innerHTML=html
    const item=tpl.content.firstElementChild
    if(prev?.dataset.row===key&&item.tagName===prev.tagName){
      if(prev.className!==item.className)prev.className=item.className
      if(item.hasAttribute('aria-pressed'))prev.setAttribute('aria-pressed',item.getAttribute('aria-pressed'))
      if(item.title)prev.title=item.title
      if(item.classList.contains('order')){
        prev.replaceChildren(...item.childNodes)
      }else if(item.classList.contains('planCard')){
        prev.querySelector('.stopBtn').innerHTML=item.querySelector('.stopBtn').innerHTML
        prev.querySelectorAll('.sort').forEach((b,j)=>b.disabled=item.querySelectorAll('.sort')[j].disabled)
      }else prev.innerHTML=item.innerHTML
      prev._html=html
    }else{
      item._html=html;item.dataset.row=key
      if(prev)prev.replaceWith(item)
      else el.append(item)
    }
  })
  while(el.childElementCount>rows.length)el.lastElementChild.remove()
}
const percent=v=>Math.ceil(v/10)
function meters(s,view){
  const projected=view.legs.length>0
  const gauge=(label,glyph,now,after,extra,level)=>{
    const value=now==null?'人力':now+'%'+(projected&&after!==now?' → '+after+'%':'')
    return icon(glyph,19)+'<span><span class="gaugeLabel">'+label+'<b>'+value+'</b></span>'+
      '<span class="gaugeBar"><i style="width:'+Math.min(100,Math.max(0,level))+'%"></i></span></span>'+
      '<small>'+extra+'</small>'
  }
  const e=$('#energy'),p=$('#power')
  e.classList.toggle('low',s.stamina<=400)
  p.classList.toggle('low',!!s.bike&&(view.blocked||Game.pct(s)<=20))
  e.title='当前体力 → 本段计划结束时的预估体力。点按休息。'
  p.title=s.bike?'剩余约 '+km(s.power)+' km · 点击选择换电站':'单车不耗电 · 查看换电站'
  patch(e,gauge('体力','heart',percent(s.stamina),projected?percent(view.stamina):0,
    s.stamina<=150?'力竭':s.stamina<=400?'疲劳':'休息',percent(s.stamina)))
  patch(p,gauge('电量','battery',Game.pct(s),Game.pct(s,view.power),
    !s.bike?'换电站':view.blocked?'需换电':'换电',Game.pct(s)||0))
}
function projectedStats(v){
  return row('预计剩余体力',percent(v.stamina)+'%')+(game.bike?row('预计剩余电量',v.blocked?'续航不足，请先换电':Game.pct(game,v.power)+'%'):'')
}
function earnings(o,accepted=true){
  const label=o.units>1?' × '+o.units+' 份':''
  const meta=Game.kinds[o.kind]
  const type=o.relay?'事故接力 · 不可撤回':meta?.special?'周末限定 · '+o.kind:meta?.weight?'商超重货 · 负重 ×'+meta.weight:meta?.fast?o.kind+'急送 · 时限较紧':o.kind
  const split=accepted?row('平台服务费','−'+amount(o.commission)+label)+row('骑手分成',amount(o.pay*o.units))+
    (o.sprint?row('准时好评 · 冲刺奖','+'+amount(Game.SPRINT)):'')+
    (o.combo?row('准时好评 · 顺路奖','+'+amount(Game.COMBO)):''):''
  return row('订单类型',type)+row('发布时段',Game.period(game,o.posted).name+' · '+clock(o.posted))+row('配送费原价',amount(o.gross)+label)+split+
    (o.units>1?'<p>同店同楼 '+o.units+' 份，一次取送。每份独立计费，增加 '+(o.units-1)+' 分钟交付时间。</p>':'')
}
function showTime(){
  $('#time').textContent=clock(game.time)
  $('#date').textContent='第 '+game.day+' 天 · '+weekday(game)
  $('#date').classList.toggle('yellow',Game.weekend(game))
  const pause=$('#pause')
  pause.title=paused?'继续计时':'暂停规划'
  pause.setAttribute('aria-label',pause.title)
  pause.classList.toggle('resume',paused)
  patch(pause,icon(paused?'play':'pause')+'<span>'+(paused?'继续':'暂停')+'</span>')
  const s=$('#status')
  const info=game.job?taskName()+' · 还需 '+game.job.left+' 分钟':''
  const lost=game.lastTaken
  const lostPrice=lost?.gross!=null?'原价 '+amount(offerTotal(lost))+' 的':''
  s.classList.toggle('frozen',paused)
  s.textContent=!game.job&&!Game.canDepart(game)?'电量不足 · 请安排换电':paused?'已暂停 · 可接单和排路线':info||(lost&&game.time-lost.at<=1?'骑手 '+lost.rider+' 抢走了'+lostPrice+'订单':'')
}
function shiftHUD(s){
  const p=Game.period(s),fresh=Game.energized(s),count=Game.streak(s)
  const title=p.name
  const tip=s.tired?'疲倦':fresh?(count===3?'充沛 · 3/4':'精力充沛'):count?'连单 '+count+'/4':'状态正常'
  const fatigue=Game.fatigueLevel(s)
  const boost=$('#boost'),state=$('#condition')
  boost.setAttribute('aria-pressed',String(s.boost))
  const sprint=sprintState(s)
  boost.title=(s.job?'下一段起':'')+'骑速 +'+Game.boostPercent(s)+'% · 体耗 +25% · 耗电 +20% · 冲刺奖'+sprint
  boost.setAttribute('aria-label','切换全速，冲刺奖'+sprint)
  boost.classList.toggle('charged',Game.canSprint(s))
  $('#period').classList.toggle('weekend',Game.weekend(s))
  const remaining=workLeft(s)
  $('#period').title='今日剩余工时 '+remaining+' 分钟 · 查看全天行情'
  $('#period').setAttribute('aria-label',$('#period').title)
  state.classList.toggle('tired',s.tired||fatigue>=75)
  state.classList.toggle('fresh',fresh&&!s.tired&&fatigue<75)
  state.setAttribute('aria-label','疲劳度 '+fatigue+'%，'+tip+'，查看骑手状态')
  patch($('#period'),(Game.weekend(s)?'<b>周末</b>':icon('clock',15))+'<strong>'+title+'</strong><span>'+(remaining>60?'×'+(p.rate/100).toFixed(2):remaining?'余'+remaining+'分':'停派')+'</span>')
  patch(state,'<strong>疲劳度 '+fatigue+'%</strong>'+(tip==='状态正常'?'':'<span>'+tip+'</span>'))
  patch(boost,icon('fast',17)+'<strong>'+(s.boost?'全速中':'全速')+'</strong>')
}
function render(center=false,redraw=true){
  if(applyTheme(game.time))redraw=true
  shiftHUD(game)
  const s=game
  const rank=Game.rank(s.income)
  const title=Game.ranks[s.champion?4:rank][1]
  $('#rank').textContent=title
  patch($('#identity'),esc(store.name)+icon('edit',13))
  const progress=Math.min(100,s.income/Game.GOAL*100)
  patch($('#level'),'<div class="track"><i style="width:'+progress+'%"></i></div>月收入 <b>'+amount(s.income)+'</b> / '+Game.GOAL/10)
  patch($('#garage'),icon('rider',22)+'<span>车库</span><b>'+Game.speed(s)+' km/h</b>'+icon('chevron',13))
  $('#garage').title=Game.bikes[s.bike].name+' · 钱包 '+amount(s.wallet)
  showTime()
  $('#cash').textContent='¥'+(s.cash/10).toFixed(2)
  $('#count').textContent=s.history.length
  $('#rating').textContent=Game.rating(s)
  patch($('#sound'),icon(store.sound?'sound':'mute'))
  $('#sound').title=store.sound?'关闭音效':'开启音效'
  const w=Game.weather(s)
  patch($('#weather'),icon(['cloud','rain','moon'][w])+['多云 26°C','阵雨 23°C','晴夜 20°C'][w])
  const hall=tab==='offers'
  $('#offers').classList.toggle('active',hall)
  $('#plan').classList.toggle('active',!hall)
  $('#offers b').textContent=s.offers.length
  $('#plan b').textContent=Game.units(s.active)
  const o=s.offers.find(a=>a.id===selected)||s.offers[0]
  selected=o?.id
  const view=hall?(o?Game.preview(s,o):{legs:[]}):Game.evaluate(s)
  meters(s,view)
  const tools=btn('speed','<strong>'+store.speed+'×</strong><small>时间</small>','square','title="切换时间流速"')+
    btn('rest',icon('cup',18)+'休息','square','title="休息或提前收工"')
  let commands
  if(hall){
    const rows=s.offers.map(o=>['order'+o.id,orderCard(o)])
    if(Game.offDuty(s))rows.push(['offDuty','<div class="empty">今日工时已满，明天恢复派单。'+(s.plan.length?'请完成剩余站点。':'')+'</div>'])
    else if(!rows.length)rows.push(['empty','<div class="empty">'+icon('radio',36)+'等待新订单'+(s.next<Game.END?' · 约 '+(s.next-s.time)+' 分钟':' · 即将收工')+'</div>'])
    setItems(rows)
    commands=Game.offDuty(s)?(s.plan.length?primary('plan','查看路线','route'):primary('tomorrow','休息到明天','cup')):
      primary('take',o?'立即接单':'等待派单','bolt',!o)
  }else if(!s.plan.length){
    setItems([['empty','<div class="empty">'+icon('bag',40)+'目前没有配送任务'+btn('offers','去接单大厅 '+icon('arrow',17))+'</div>']])
    commands=primary('offers','查看订单')
  }else{
    const rows=[['title','<div class="planTitle"><b>取送顺序 · '+s.plan.length+' 站</b>'+btn('optimize',icon('route',17)+'智能排序','opt','title="按预计时长和迟到时间排序"')+'</div>']]
    view.legs.forEach((l,i)=>rows.push([l.id+'-'+l.pick+'-'+i,planCard(l,i)]))
    setItems(rows)
    commands=s.job?(paused?primary('pause','继续配送','play'):primary('auto',s.auto?'下站停靠':'连续配送',s.auto?'flag':'rider')):
      !Game.canDepart(s)?primary('stations','先去换电','bolt'):primary('ride',s.plan[0].station?'前往换电':'开始配送','rider')
  }
  patch($('#commands'),tools+commands)
  const overdue=view.late>0||s.time+view.time>Game.END
  patch($('#summary'),view.legs.length?
    '<div class="routeTitle">'+icon('route',22)+(view.blocked?'续航不足':hall?'路线预览':'配送路线')+'</div><div class="values"><div><small>总里程</small><span><b>'+(view.meters<1000?view.meters:km(view.meters))+'</b><i>'+(view.meters<1000?'米':'km')+'</i></span></div><div><small>'+(overdue?'预计超时':'预计耗时')+'</small><span><b class="'+(overdue?'red':'')+'">'+view.time+'</b><i>分钟</i></span></div></div>'+btn('mode',icon('switch',16)+(s.mode==='fast'?'时间优先':'距离优先'),'','title="切换最快或最短路线"'):
    '<div>'+icon('pin')+' 等待接单</div>')
  if(redraw)map.update({minute:s.time,pos:s.pos,electric:!!s.bike,tab,view,rain:w===1,offers:hall?s.offers.filter(a=>a!==o):[],motion:Game.movingPath(s),progress:motion},center)
  map.pause(frozen())
}
function selectOrder(id){
  if(id===selected&&tab==='offers')return orderInfo()
  if(!game.offers.some(o=>o.id===id))return
  selected=id;tab='offers';render(true)
  $('#items .selected')?.scrollIntoView({block:'nearest'})
}
function act(type,a,b){
  const weather=Game.weather(game),h=game.history.length,n=game.plan.length,champ=game.champion
  const oldFatigue=Game.fatigue(game.stamina),swaps=game.swaps.length,wasTired=game.tired,wasFresh=Game.energized(game)
  const job=game.job,oldTime=game.time,seq=game.seq,missed=game.missed
  if(!Game.act(game,type,a,b))return false
  const tick=type==='tick'
  if(game.event?.type==='relay'){tab='plan';clearTimeout(toastTimer);$('#toast').classList.remove('show')}
  const expired=tick&&selected&&!game.offers.some(o=>o.id===selected)
  if(expired)switchedAt=performance.now()
  if(type==='station'){tab='plan';toast(Game.stations[a].name+' 已排入路线 · 到站换电后扣费')}
  if(type==='removeStation')toast('已从计划中移除换电站')
  if(type==='release')toast('已撤回未取餐订单')
  if(type==='take'){
    tab='plan';tone('take')
    if(!wasTired&&game.tired)toast('连续接单进入疲倦 · 疲劳度 '+Game.fatigueLevel(game)+'%')
    else if(!game.history.length&&game.active.length===1)toast('首单已接 · 跑起来吧，单王！')
    else toast('已接单 · 可继续拼单或开始配送')
  }
  if(type==='boost')toast((game.job?'下一段起 · ':'')+(game.boost?'全速 +'+Game.boostPercent(game)+'% · '+(game.bike?'斯安威斯坦启动，红灯还在倒数。':'斯安威斯坦启动，靠两条腿供电。'):'已恢复常速骑行'))
  if(type==='ride'){paused=false;tab='plan';elapsed=0;lastTick=performance.now()}
  if(type==='rest')toast('休息 '+(game.time-oldTime)+' 分钟 · 体力 '+percent(game.stamina)+'% · '+Game.stateName(game))
  if(type==='optimize')toast('已按耗时和预计迟到时间调整取送顺序')
  if(type==='mode')toast((game.job?'下段起':'')+(game.mode==='short'?'距离优先 · 尽量少走路程':'时间优先 · 考虑拥堵和红灯'))
  if(type==='auto')toast(game.auto?'将按计划连续配送':'完成当前站点后停靠')
  if(type==='buy')toast('已换乘'+Game.bikes[game.bike].name+' · '+Game.speed(game)+' km/h')
  if(tick&&game.history.length>h){
    const batch=game.history.slice(h),v=batch[0]
    const sum=k=>batch.reduce((n,r)=>n+r[k],0)
    tone(v.bad?'warn':'cash')
    const bonus=(sum('sprintBonus')?' · 冲刺 +'+amount(sum('sprintBonus')):'')+(sum('comboBonus')?' · 顺路 +'+amount(sum('comboBonus')):'')
    toast('送达 '+batch.length+' 份 · 实收 '+amount(sum('net'))+(bonus||' · 平台扣 '+amount(sum('commission')))+
      (sum('tip')?' · 打赏 '+amount(sum('tip')):'')+(v.late?' · 超时扣 '+amount(sum('fine')):'')+(v.bad?' · 差评扣 '+amount(sum('penalty')):''))
    if(!game.plan.length)tab='offers'
  }else if(tick&&game.swaps.length>swaps){
    tone('take');toast('已换满电 · 支付 '+amount(game.swaps.at(-1).cost))
    if(!game.plan.length)tab='offers'
  }else if(tick&&oldFatigue>Game.fatigue(game.stamina)){
    toast('体力下降 · 下段速度 '+Game.speed(game)+' km/h · 疲劳度 '+Game.fatigueLevel(game)+'%')
  }else if(tick&&game.plan.length<n) {
    tone('take');toast('取餐完成 · '+(game.job?'已出发前往下一站':'已停靠'))
  }else if(weather!==Game.weather(game)&&(weather===1||Game.weather(game)===1))toast(Game.weather(game)===1?'阵雨来袭 · 新单有补贴，骑行更费力':'雨停了 · 路面恢复正常')
  else if(tick&&Game.period(game).at===game.time)toast(Game.period(game).name+'开单 · '+Game.period(game).note)
  if(tick&&job&&!game.over&&!game.job&&!game.event&&!Game.canDepart(game)){
    paused=true;tab='plan'
    tone('warn');toast('已暂停 · 余电到不了下一站，请安排换电')
  }
  if(tick&&job&&workLeft(game)===30)toast('今日还可接单 30 分钟 · 只计实际工时')
  if(tick&&job&&game.work===Game.WORK_LIMIT)toast('今日工时已满，已接订单可继续送达')
  if(!champ&&game.champion)toast('月收入达到 '+goalText+' · 传奇单王！')
  if(game.over){if(game.fatal)tone('warn');record()}
  const changed=job!==game.job||expired||n!==game.plan.length||!!game.event
  const roadChange=wasFresh!==Game.energized(game)||oldFatigue!==Game.fatigue(game.stamina)||game.time%15===0||weather!==Game.weather(game)
  render(!tick||changed,!tick||changed||roadChange||tab==='offers'&&(game.seq!==seq||game.missed!==missed))
  save()
  if(type==='take'||type==='ride'||type==='station'||game.event?.type==='relay'||n>game.plan.length)$('#items').scrollTop=0
  if(game.over)result()
  else if(game.event)incident()
  return true
}
function move(from,to){
  if(!act('move',from,to))toast(game.job?'当前站已锁定，后续订单须先取后送':'请先取餐，再送往顾客处')
}
function togglePause(force){
  paused=force??!paused;lastTick=performance.now()
  render();save()
}
function frame(now){
  const dt=Math.max(0,now-lastTick);lastTick=now
  if(!frozen()){
    elapsed+=Math.min(2000,dt)*store.speed
    while(elapsed>=1000&&!frozen()){
      elapsed-=1000
      act('tick',1)
    }
    if(frozen())elapsed=0
  }
  requestAnimationFrame(frame)
}
function modal(title,html,locked=false){
  map.pause(true)
  dlg.innerHTML='<div class="modalTop"><h2>'+title+'</h2>'+(locked?'':btn('close',icon('close'),'x','aria-label="关闭"'))+'</div>'+html
  dlg.dataset.locked=locked?'yes':'no'
  if(!dlg.open)dlg.showModal()
  dlg.scrollTop=0
}
function closeModal(){dlg.close();lastTick=performance.now();map.pause(frozen())}
dlg.addEventListener('cancel',e=>{e.preventDefault();if(dlg.dataset.locked!=='yes')dismiss()})
function row(left,right){return '<div class="row"><span>'+left+'</span><b>'+right+'</b></div>'}
function radioLine(who,line){
  return '<div class="radioLine"><b>'+icon('radio',16)+esc(who)+'</b>'+esc(line)+'</div>'
}
function orderInfo(){
  const o=game.offers.find(a=>a.id===selected),v=Game.preview(game,o)
  const [a,b]=v.legs
  modal('订单详情 · 原价 '+amount(offerTotal(o)),'<div class="offerDetails">'+
    radioLine('顾客备注',RiderRadio.note(game,o))+earnings(o,false)+row('取送合计',Game.bands[Game.band(v.meters)].name+' · '+distance(v.meters))+projectedStats(v)+row('取餐',a.place.name)+row('预计被抢',clock(o.expires))+row('预计出餐',clock(o.ready))+row('送达',b.place.name)+row('交付方式',Game.types[b.place.type])+row('预计送达 / 要求送达',clock(b.at)+' / '+clock(o.deadline))+row('预计等餐 / 拥堵延误',a.wait+' 分钟 / '+v.delay+' 分钟')+'<p>单独配送本单的预估耗时，未计入突发事件和已接订单。'+(game.active.length?'接单后可调整取送顺序。':'')+'</p></div>'+primary('take','立即接单'))
}
function stopInfo(i){
  const l=Game.evaluate(game).legs[i]
  if(l.station)return showStations(l.idx)
  const release=!l.order.relay&&!l.order.picked&&(!game.job||game.plan[0].id!==l.id)
    ?btn('releasePrompt','撤回这单','outline wide','data-id="'+l.id+'"'):''
  modal('第 '+(i+1)+' 站 · '+(l.pick?(l.order.relay?'接力交接':'取餐'):'送达'),row('地点',l.place.name)+earnings(l.order)+projectedStats(l)+row('本段路程',distance(l.distance))+(l.order.relay?'':row('本段骑行 / 冲刺门槛',distance(l.path.meters-l.path.walk)+' / 1 公里'))+row('路上耗时',l.travel+' 分钟')+row('其中步行路段',l.path.walk+' 米')+row('其中拥堵延误',l.path.traffic+' 分钟')+(l.pick?(l.order.relay?row('交接骑手',String(l.order.relay.rider)):row('预计等餐',l.wait+' 分钟')):row('交付方式',Game.types[l.place.type]))+row('本单最晚送达',clock(l.order.deadline))+(game.job&&i===0?btn('close','当前站点配送中','outline wide'):i?btn('first','设为下一站','outline wide','data-id="'+i+'"'):l.blocked?primary('stations','先去换电'):primary('ride',l.pick?(l.order.relay?'前往交接':'出发取餐'):'出发送达','rider'))+release)
}
function incident(){
  const {type,wait,canLeave}=game.event
  if(type==='relay'){
    tone('warn')
    const o=game.active.find(a=>a.id===game.event.id)
    const [first,last]=Game.evaluate(game).legs.filter(l=>l.id===o.id)
    const note=first.blocked||last.blocked?'当前电量不足。':''
    modal('事故接力','<div class="relayBrief"><b>平台强制转派</b><strong>骑手 '+o.relay.rider+' · '+o.relay.reason+'</strong>'+
      '<span>餐品已备好，请到现场接手。</span></div>'+radioLine('骑手 '+o.relay.rider,RiderRadio.line('relay',game,game.relays-1))+
      row('交接点',first.place.name)+row('送往',last.place.name)+
      row('取送合计 / 骑手分成',distance(first.distance+last.distance)+' / '+amount(o.pay))+
      row('预计送达 / 时限',clock(last.at)+' / '+clock(o.deadline))+
      '<p>'+note+(game.job?'当前站继续配送，接力已排在本站之后。':'接力单已加入路线。')+'接力单不能撤回，原订单时限不变。</p>'+
      btn('choose','调整取送顺序','outline wide','data-id="0"')+
      btn('choose',game.job?'本站后优先接力':'立即优先接力','primary','data-id="1" '+(first.blocked?'disabled':'')),true)
    return
  }
  if(type==='accident'){
    tone('warn')
    const issue=Game.accidents[game.event.kind||'scrape']
    const next=game.plan[0]
    const order=game.active.find(o=>o.id===next.id)
    const at=next.station?Game.stations[next.idx]:next.pick?Game.pickup(order):Game.homes[order.home]
    const deadline=game.active.length?Math.min(...game.active.map(o=>o.deadline)):null
    modal(issue.title,'<p>'+issue.note+'损失 '+issue.loss+' 点体力。处理期间配送时限继续计算。</p>'+ 
      row('当前站点',at.name)+(deadline==null?'':row('最早送达时限',clock(deadline)+' · '+(deadline>=game.time?'剩余 '+(deadline-game.time)+' 分钟':'已超时')))+
      row('当前时间 / 剩余体力',clock(game.time)+' / '+percent(game.stamina)+'%')+
      row('钱包余额',amount(game.wallet))+
      btn('choose','<strong>自行处理</strong><small>'+issue.slow+' 分钟 · 免费</small>','choice','data-id="0"')+
      btn('choose','<strong>呼叫快速援助</strong><small>'+issue.quick+' 分钟 · '+amount(issue.cost)+(game.wallet<issue.cost?' · 先记账':'')+'</small>','choice','data-id="1"'),true)
    return
  }
  const o=game.active.find(a=>a.id===game.plan[0].id)
  const {period,title,desc,one,dt,two,fast,baseReviewRate,dialogue}=RiderRadio.incident(game,o)
  const extra=type==='wait'?0:o.units-1
  const choice=(id,label,sub)=>btn('choose','<strong>'+label+'</strong><small>'+sub+'</small>','choice','data-id="'+id+'"')
  const tooLate=minutes=>game.time+minutes+extra-o.deadline>=6
  const review=type==='wait'?'':tooLate(fast)?'超时必差评':'理论差评率 '+baseReviewRate+'%'
  const alt=type==='wait'?(canLeave?choice(1,two,'稍后回来取单'):''):choice(1,two,'+'+(fast+extra)+' 分钟 · '+review)
  const gain=wait?percent(Game.waitRest(game.stamina,wait))-percent(game.stamina):0
  const benefit=gain?' · 体力 +'+gain+'%':' · 含取件时间'
  const voice=type==='wait'?'商家':'骑手群'
  modal(title,'<p>'+desc+'</p>'+radioLine(voice,dialogue)+row('当前时间',clock(game.time)+' · '+period)+row('要求送达',clock(o.deadline))+choice(0,one,'+'+(wait?wait+1:dt+extra)+' 分钟'+(wait?benefit:tooLate(dt)?' · 超时必差评':' · 稳妥交付'))+alt,true)
}
