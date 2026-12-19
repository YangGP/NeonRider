'use strict'
const online=['http:','https:'].includes(location.protocol)&&!location.hostname.endsWith('.github.io')
function record(){
  const score={rules:game.legacy?Game.rules-1:Game.rules,terminal:!!game.fatal,seed:game.seed,name:store.name,cash:game.cash,count:game.history.length,rating:Game.rating(game),
    date:Date.now(),month:game.month,day:game.day,income:game.income}
  if(store.scores.some(s=>s.seed===score.seed))return
  store.scores.unshift(score)
  store.scores.length=Math.min(200,store.scores.length)
  if(!online)return
  // Offline days remain in the journal until a verified checkpoint comes back.
  store.prior.push({version:Game.rules,seed:game.seed,actions:game.actions,legacy:game.legacy})
  const days=store.prior.slice()
  fetch('/api/scores',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({version:Game.rules,name:score.name,proof:store.proof,days})})
    .then(r=>{if(!r.ok)throw Error('Offline');return r.json()})
    .then(({proof})=>{
      if(proof&&store.prior[0]===days[0]){
        store.proof=proof;store.prior.splice(0,days.length);save()
      }
    })
    .catch(()=>{const el=$('#saveNotice');if(el)el.textContent='共享榜暂不可用，成绩已保留在本机'})
}
function total(key){return game.history.reduce((n,o)=>n+(o[key]??0),0)}
function expenses(){return game.swaps.reduce((n,v)=>n+v.cost,0)}
const debit=n=>(n?'−':'')+amount(n)
function rescueCost(){return game.accidents.reduce((n,v)=>n+v.cost,0)}
function bonusRows(sprint,combo){
  return (sprint?row('冲刺奖','+'+amount(sprint)):'')+(combo?row('顺路奖','+'+amount(combo)):'')
}
function workRow(){
  return row('今日工时 · 已用 / 剩余',game.work+' / '+workLeft(game)+' 分钟')
}
function rewardGuide(){
  return '<h3>冲刺奖　+'+amount(Game.SPRINT)+'</h3><p>全速键的绿灯亮起时，选一段骑行里程至少 1 公里的取送路线，全速无事故跑完。出发时须无雨、未疲倦，体力高于 40%。冲刺达标后，常速无事故骑完一段至少 500 米的路即可重新蓄力。</p>'+
    '<h3>顺路奖　+'+amount(Game.COMBO)+'</h3><p>先取两张不同订单，再依次送达。两单都准时且无差评，后送的一单得奖。同一张多份联单只算一单。</p>'+
    '<p>两奖可叠加，每单各限一次。超时或差评不发奖，事故接力单不参与。点今日收入可查明细。</p>'
}
function statement(compact=false){
  const details=row('配送费原价',amount(total('gross')))+
    row('骑手分成 / 打赏',amount(total('pay'))+' / '+amount(total('tip')))+
    bonusRows(total('sprintBonus'),total('comboBonus'))+
    row('超时扣款 / 差评扣款',debit(total('fine'))+' / '+debit(total('penalty')))
  const commission=debit(total('commission'))
  const breakdown=compact?'<details class="receipt"><summary>平台服务费与分账<b>'+commission+'</b></summary>'+details+'</details>':
    row('平台服务费',commission)+details+row('今日收入',amount(game.cash))
  return breakdown+row('换电 '+game.swaps.length+' 次',debit(expenses()))+
    (game.accidents.length?row('事故 '+game.accidents.length+' 次 · 援助费',debit(rescueCost())):'')+
    row('扣除运营支出后',amount(game.cash-expenses()-rescueCost()))
}
function ledger(){
  const events=[...game.history,...game.swaps,...game.accidents].sort((a,b)=>b.at-a.at)
  const details=events.map(r=>r.kind==='fatal'?row(clock(r.at)+' 生涯终结','†'):
    r.minutes?row(clock(r.at)+' '+(Game.accidents[r.kind]?.title||'剐蹭')+' · '+r.minutes+' 分钟',debit(r.cost)):r.cost?
    row(clock(r.at)+' '+Game.stations[r.idx].name,'−'+amount(r.cost)):
    '<details class="receipt"><summary>'+clock(r.at)+'　'+(r.relay?'接力 · ':'')+Game.shops[r.shop].name.split(' · ')[0]+
      (r.units>1?' '+r.unit+'/'+r.units:'')+'<b>+'+amount(r.net)+'</b></summary>'+
      row('原价 / 平台服务费',amount(r.gross)+' / '+debit(r.commission))+
      row('超时扣款 / 差评扣款',debit(r.fine)+' / '+debit(r.penalty))+
      row('骑手分成 / 打赏',amount(r.pay)+' / '+amount(r.tip))+bonusRows(r.sprintBonus,r.comboBonus)+'</details>').join('')
  modal('今日账单',statement()+row('钱包余额',amount(game.wallet))+
    '<p>每份配送费约 40% 归骑手，60% 归平台。打赏和奖励全归骑手。月收入按配送实收累计，换电、援助和购车从钱包支付。</p>'+
    (details?'<h3>收支明细</h3>'+details:'')+btn('close','返回地图','outline wide'))
}
function showStations(index){
  if(!game.bike){
    const info=Game.stations.map(st=>row(st.name,amount(st.cost)+' · '+st.minutes+' 分钟')).join('')
    modal('换电站',row('当前车辆','街巷单车 · 人力')+'<p>单车不需要换电。升级电动车后，点地图上的绿色闪电，就能把换电站排进路线。</p>'+info+btn('garage','查看车库','outline wide'))
    return
  }
  const scheduled=Game.stationIn(game),locked=game.job&&game.plan[0].station
  if(locked){
    modal('换电行程中',row('目的地',Game.stations[scheduled.idx].name)+row('状态',taskName())+
      row('费用',amount(Game.stations[scheduled.idx].cost))+'<p>到站并完成换电后扣费，未完成时不会扣款。</p>'+btn('close','返回','outline wide'))
    return
  }
  const options=Game.stationsByTime(game)
  const st=options.find(v=>v.index===index)
  const remove=scheduled?btn('removeStation','移除已排换电站','outline wide'):''
  const head=row('电量 / 标准续航',Game.pct(game)+'% · '+km(game.power)+' km')+row('钱包余额',amount(game.wallet))
  if(st){
    const missed=st.arrive>Game.END
    const note=st.push?'无法骑到此站，需全程推车前往。':''
    const debt=game.wallet<st.cost?'余额不足，换电费先记账，由后续收入抵扣。':''
    const extra=st.blocked?'余下行程较长，途中仍需换电。':st.late?'预计有订单会超时。':''
    modal(st.name,head+row(st.push?'推车前往':'骑行前往',km(st.distance)+' km')+
      row('站内耗时',st.minutes+' 分钟')+row('预计满电',clock(st.arrive))+row('换电费',amount(st.cost))+
      '<p>'+note+debt+extra+(missed?'午夜前无法换完。':game.job?'安排在当前站后。':'安排为第一站，确认后可调整顺序。')+'</p>'+
      primary('station',scheduled?'更新换电计划':'加入路线','bolt',missed).replace('data-action="station"','data-action="station" data-id="'+st.index+'"')+
      btn('stations','对比其他站点','outline wide')+remove)
    return
  }
  const cards=options.map(st=>btn('stationInfo',
    '<span><strong>'+st.name+'</strong><small>'+(st.push?'推车 ':'骑行 ')+km(st.distance)+' km · 换电 '+st.minutes+' 分</small></span>'+
    '<span><strong>'+amount(st.cost)+'</strong><small>'+clock(st.arrive)+' 满电</small></span>',
    'stationChoice','data-id="'+st.index+'"')).join('')
  modal('安排换电',radioLine('换电站',RiderRadio.line('swap',game,game.swaps.length))+head+'<p>按预计迟到时间和总耗时排序。到站换满后扣费。雨天和多单负重会减少实际续航。</p>'+cards+remove)
}
function result(){
  const h=game.history
  if(game.fatal){
    modal('生涯终结','<div class="lastRide"><small>最后一程　/　'+clock(game.fatal.at)+'</small><strong>'+Game.fatalTitle+'</strong></div>'+
      '<p>'+esc(store.name)+' 在这场事故中身亡。最后一趟配送中断，已经送达的订单计入成绩。</p>'+
      row('最后上线','第 '+game.month+' 月 · 第 '+game.day+' 天')+
      row('今日里程 / 送达',km(game.meters)+' km / '+h.length+' 份')+
      row('今日实收',amount(game.cash))+row('本月实收',amount(game.income))+
      '<p id="saveNotice">'+(saving?'成绩已留在本机。':'本机存档不可用。')+'</p>'+
      '<div class="pair">'+btn('board','排行榜')+primary('restart','开启新生涯','restart')+'</div>',true)
    return
  }
  const end=game.day===Game.DAYS
  const goal=game.income>=Game.GOAL
  const topic=goal?'champion':h.length?'close':'idle'
  const label=goal?'传奇单王 · 本月达标':'距万元还差 '+amount(Game.GOAL-game.income)
  modal(end?'月末结算':'第 '+game.day+' 天 · 收工结算','<div class="result"><small>'+clock(game.time)+' 下线 · 今日收入</small><strong>'+amount(game.cash)+'</strong></div>'+
    radioLine('骑手群',RiderRadio.line(topic,game))+
    row('完成 / 准时',h.length+' 单 / '+h.filter(x=>!x.late).length+' 单')+row('配送里程',km(game.meters)+' km')+
    (game.relays?row('接力完成',h.filter(o=>o.relay).length+' / '+game.relays+' 单'):'')+statement(true)+
    row('本月收入',amount(game.income))+row('钱包余额',amount(game.wallet))+
    '<p class="yellow">'+label+(end?'。下月保留钱包、车辆和已解锁的传奇称号。':'')+'</p>'+
    '<p id="saveNotice">'+(game.active.length?Game.units(game.active)+' 份未完成，未计收入。':'')+(saving?'已保存本机成绩。':'本机存档不可用。')+'</p>'+
    '<div class="pair">'+btn('board',icon('trophy')+'排行榜')+primary('again',end?'进入下月':'次日开工')+'</div>'+btn('menu','游戏菜单','outline wide'),true)
}
function showProfile(){
  const list=store.scores
  const days=Game.DAYS-game.day+1
  modal('骑手档案','<label>骑手昵称<input id="nickname" maxlength="12" autocomplete="off" value="'+esc(store.name)+'"></label>'+
    row('当前进度','第 '+game.month+' 月 · 第 '+game.day+' / 30 天')+
    row('本月实收',amount(game.income)+' / ¥10,000')+workRow()+row('钱包余额',amount(game.wallet))+
    row('剩余日均目标',amount(Math.max(0,Math.ceil((Game.GOAL-game.income)/days))))+
    row('累计送达',list.reduce((n,r)=>n+r.count,0)+' 单')+row('单日最高',amount(Math.max(0,...list.map(r=>r.cash))))+
    '<p>每月 30 天，收入满 ¥10,000 永久解锁传奇单王。买车只花钱包余额。送达和最高收入统计最近 200 个已结算班次，含旧版成绩。</p>'+
    (online?'<p>本站榜会展示有送达记录的班次和骑手昵称。</p>':'')+btn('rename','保存昵称','outline wide'))
}
function garage(){
  const cards=Game.bikes.map((v,i)=>{
    const now=i===game.bike,old=i<game.bike
    const disabled=old||now||v.price>game.wallet||game.job
    const text=now?'使用中':old?'已升级':amount(v.price)
    return '<div class="vehicle '+(now?'owned':'')+'"><span>'+icon('rider',26)+'<strong>'+v.name+'</strong><small>'+v.speed+' km/h'+(v.range?' · '+v.range/1000+' km':'')+'</small></span>'+
      btn('buy',text,'outline','data-id="'+i+'" '+(disabled?'disabled':''))+'</div>'
  }).join('')
  modal('车库',radioLine('修车师傅',RiderRadio.line(game.bike?'motor':'garage',game,game.swaps.length))+row('钱包余额',amount(game.wallet))+row('本月收入',amount(game.income)+' / ¥10,000')+
    '<div class="fleet">'+cards+'</div><p>购车附满电。电量跨日保留，可在地图上的绿色闪电站换电。步行和红灯不受车辆升级影响。</p>'+
    (game.job?'<p class="yellow">完成当前站点并停靠后可以换车。</p>':'')+btn('close','返回地图','outline wide'))
}
function buyPrompt(id){
  const v=Game.bikes[id]
  modal('确认升级',row('交通工具',v.name)+row('骑行速度',Game.bikes[game.bike].speed+' → '+v.speed+' km/h')+
    row('价格',amount(v.price))+row('购车后余额',amount(game.wallet-v.price))+
    '<div class="pair purchase">'+btn('garage','返回车库')+btn('purchase','确认购买','outline yellow','data-id="'+id+'"')+'</div>')
}
function table(list){
  if(!list.length)return '<div class="empty">'+icon('trophy',37)+'暂无成绩，收工后即可上榜</div>'
  return '<div class="table"><div><small>排名</small><small>骑手</small><small>送达</small><small>评分</small><small>收入</small></div>'+
    list.slice().sort((a,b)=>b.cash-a.cash||b.rating-a.rating||b.count-a.count).slice(0,30).map((s,i)=>'<div class="'+(s.seed===game.seed?'own':'')+'"><b>'+String(i+1).padStart(2,'0')+'</b><span>'+esc(s.name)+(s.terminal?' †':'')+(s.rules===Game.rules?'':' · 旧')+'</span><span>'+Number(s.count)+'</span><span>'+Number(s.rating).toFixed(1)+'</span><b>'+amount(s.cash)+'</b></div>').join('')+'</div>'
}
async function leaderboard(shared=false){
  modal('单王排行榜','<div class="pair">'+btn('local','本机榜','outline '+(!shared?'cyan':''))+(online?btn('shared','本站榜','outline '+(shared?'cyan':'')):'')+'</div><div id="scores">'+(shared?'<p>读取成绩中…</p>':table(store.scores))+'</div><p>按每天实收排名，同收入优先比较顾客评分。旧版班次保留并标注。</p>')
  if(shared){
    const el=$('#scores')
    try{
      const r=await fetch('/api/scores',{cache:'no-store'})
      if(!r.ok)throw Error()
      el.innerHTML=table(await r.json())
    }catch{el.innerHTML='<p>本站排行榜暂不可用，仍可查看本机成绩。</p>'}
  }
}
function help(){
  modal('骑手手册','<h3>01　30 天冲刺万元</h3><p>每天 00:00 至 24:00 自选时段。出发到本站处理完毕计入工时，等单和休息不计。累计 '+Game.WORK_LIMIT+' 分钟后平台停止派新单，已接单可继续送。周一开局，周末有高价限定单。点击时段查看行情。配送实收计入钱包和月收入。月入 ¥10,000 解锁传奇单王。月底仅重置月收入，车辆和余额保留。</p>'+
    '<h3>02　控制时间</h3><p>现实 1 秒走游戏 1 分钟。点击下方倍速切换 1×、2×、4×、8×。随时点右上角暂停或按空格，停表后可以接单和排路线。开弹窗也会停表。停靠时点休息可以跳过时间，已接单的时限不会顺延。</p>'+
    '<h3>03　抢单与拼单</h3><p>大厅按时间派单，倒计时归零就会被其他骑手接走。点订单预览，再点查看详情。接单和配送不限数量，注意超时。在站点详情里可撤回尚未取餐且未前往取餐的订单。地图上的黄线去取餐，青线去送餐，红色路段拥堵。</p>'+
    '<h3>04　连续配送</h3><p>用箭头、地图站点或智能排序安排行程。出发后自动跑下一站。当前站锁定，后续可重排。点「下站停靠」可在处理完本站后停下。车库里能花钱升级。路况、雨天和步行街都会改变实际耗时。</p>'+
    '<h3>05　口碑与收入</h3><p>每迟到 1 分钟扣 ¥1，最高扣骑手分成的 50%。迟到 6 分钟必得差评，差评另扣 ¥3，单笔实收最低为零。准时好评有机会拿到打赏。24:00 前未完成的订单不计收入。</p>'+
    '<h3>06　体力与续航</h3><p>骑行、步行和交付消耗体力。体力不高于 40% 时，下一段速度降为八成。不高于 15% 时降至 55%。休息每分钟恢复 3 点，到店等餐每分钟恢复 1 点。体力和余电跨日保留。骑电动车也要休息。电量不足时点电量条选择换电站。离站太远就要推车，余额不足可先记账。</p>'+
    '<h3>07　分账和联单</h3><p>大厅和地图显示配送费原价，联单显示合计。接单后可在站点详情查看分账。平台收取约 60%，骑手拿 40%。同店同楼联单每多一份，总原价约增加 28%，一起取送、逐份结算。每多一份多花 1 分钟交付。负重和下雨会加剧体力与电量消耗。点击今日收入查看账单。</p>'+
    '<h3>08　疲劳度与全速</h3><p>体力消耗会累积疲劳度，连续接 4 单进入疲倦。休息 15 分钟解除，休息 30 分钟获得精力充沛。点地图上的疲劳度查看状态。全速让单车提速 30%，电动车提速 50%，体耗增加 25%，耗电增加 20%。</p>'+rewardGuide()+
    '<h3>09　订单类型</h3><p>药品、文件时限紧，商超重货消耗更多。周末鲜花和蛋糕费用高。点菜单可以重开，已结算的历史成绩会保留。</p>'+
    '<h3>10　街区和接力</h3><p>按取送总里程分为超近、短途、中程、长途和跨区。点地图展开按钮可以查看大图。取餐路上、等餐或送餐途中都可能收到事故接力单。当前站照常完成，后续路线可重排。接力单不可撤回，原订单时限不变。</p>'+
    '<h3>11　事故等级</h3><p>货箱松脱、剐蹭、破胎、侧滑和疲劳撞车的损失不同。处理事故时，订单仍在计时。特别严重的事故会结束本次生涯，保留成绩。</p>'+
    '<p>上海中心城区简化路网。商家、天气和交通均为模拟。数据来自 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap 贡献者（ODbL）</a>，由 OpenFreeMap / OpenMapTiles 提供。</p>'+btn('close','了解了','outline wide'))
}
function menu(){
  const caption=game.over?'返回结算':paused?'回到规划':'继续游戏'
  modal('游戏菜单','<div class="menuCover"><small>EDGE RIDER</small><strong>边缘<em>骑者</em></strong>'+
    '<span>第 '+game.month+' 月 · '+game.day+' 日　'+weekday(game)+' '+clock(game.time)+'</span></div>'+
    row('本月实收',amount(game.income)+' / ¥10,000')+workRow()+
    radioLine('骑手群',RiderRadio.line('menu',game,game.history.length))+
    primary('close',caption,'play')+
    '<div class="menuGrid">'+btn('schedule',icon('clock',17)+'时段行情')+btn('condition',icon('heart',17)+'骑手状态')+
    btn('help',icon('help',17)+'玩法说明')+btn('board',icon('trophy',17)+'排行榜')+'</div>'+
    btn('restartPrompt',icon('restart',17)+'重新开始游戏','outline wide restart'))
}
function restartPrompt(){
  modal('重新开始游戏？','<p>从第 1 月第 1 天 00:00 重新出发。当前订单、钱包、车辆、称号和本月进度会重置。昵称、设置和已结算的排行榜成绩会保留。</p>'+
    '<div class="pair">'+btn('menu','返回菜单')+btn('restart','确认重开','outline yellow')+'</div>')
}
function launch(start){
  closeModal()
  if($('main').classList.contains('expanded'))expandMap()
  game=Game.create(Date.now()>>>0,start)
  elapsed=0;paused=false;tab='offers';selected=game.offers[0]?.id;lastTick=performance.now();switchedAt=-Infinity
  save();render(true);$('#items').scrollTop=0
}
function welcome(){
  const resume=game.day!==1||game.month!==1||game.time>0||game.actions.length>0
  modal('<span>EDGE RIDER　/　上海</span>边缘骑者',
    '<section class="welcome"><label>欢迎，<input id="riderName" aria-label="骑手昵称" maxlength="12" autocomplete="off" value="'+esc(store.name)+'"></label>'+
    '<p>你会是无名众包，<br>还是<b>传奇单王</b>？</p><span>每月挑战 ¥10,000 · 每天可安排 '+Game.WORK_LIMIT/60+' 小时配送</span>'+
    btn('begin',(resume?'继续挑战':'开始挑战')+icon('chevron',22),'primary','autofocus')+'</section>',true)
}
function restart(){
  // Isolate the new career from the old signed checkpoint. Preserve local records.
  store={version:Game.rules,name:store.name,scores:store.scores,sound:store.sound,speed:store.speed,prior:[]}
  launch()
  welcome()
}
function schedule(){
  const p=Game.period(game)
  const days=Game.weekend(game)?'今天是周末，留意高价鲜花和蛋糕单。':'周六和周日会刷新高价鲜花和蛋糕单。'
  const rows=Game.periods.map((v,i)=>'<section class="slot '+(p===v?'now':'')+'"><div><b>'+v.name+'</b><small>'+
    clock(v.at)+'–'+clock(Game.periods[i+1]?.at??Game.END)+'</small></div><div><strong>费用 ×'+(v.rate/100).toFixed(2)+
    '</strong><span>体耗 ×'+(v.effort/100).toFixed(2)+'</span></div><small>'+v.note+'</small></section>').join('')
  modal('全天行情',workRow()+'<p>第 '+game.day+' 天 · '+weekday(game)+'　'+days+'<br>按发布时段定价，按出发时段计算体耗。配送满 '+Game.WORK_LIMIT+' 分钟后停止派单，等单和休息不占工时。</p>'+rows+
    (!game.job&&!game.over?btn('rest','安排休息','outline wide'):'')+btn('close','返回','outline wide'))
}
function condition(){
  const s=game,p=Game.period(s),count=Game.streak(s)
  const status=s.tired?'疲倦 · 再休息 '+Math.max(0,15-s.restRun)+' 分钟解除':Game.energized(s)?'精力充沛 · 剩 '+(s.freshUntil-s.time)+' 分钟':'状态正常'
  modal('骑手状态',workRow()+row('疲劳度',Game.fatigueLevel(s)+'%')+row('当前状态',status)+row('连续接单',count+' 单')+
    row('当前骑行设置',(s.boost?'全速':'常速')+' · '+Game.speed(s)+' km/h')+
    row('冲刺奖',sprintState(s))+
    '<p>体力每下降 1 点，疲劳度上升 1 点。疲倦时另加 15 点，精力充沛时减 10 点。疲劳度最低为 0，最高为 100。</p>'+
    row(p.name+'基础体耗','×'+(p.effort/100).toFixed(2))+
    '<p>途中切换全速从下段生效。全速提升 '+Game.boostPercent(s)+'% 骑速，体耗增加 25%，耗电增加 20%。接单间隔少于 30 分钟，连续接 4 单会疲倦，体耗增加 20%。</p>'+
    '<p>休息 15 分钟解除疲倦。休息 30 分钟获得精力充沛，体耗减少 25%，持续 2 小时，周末持续 4 小时。疲倦会提前结束增益。</p>'+rewardGuide()+
    (s.over?'':btn('rest','安排休息','outline wide'))+btn('close','返回','outline wide'))
}
function restMenu(){
  const left=Game.END-game.time
  const options=[5,15,30,60].filter(n=>n<left).map(n=>btn('skip',n+' 分钟 <small>'+clock(game.time+n)+' · 体力 '+percent(Game.recover(game,n))+'%</small>','outline','data-id="'+n+'"')).join('')
  const next=Game.periods.find(v=>v.at>game.time)
  const sub=game.job?'<p>当前站点正在处理。下站停靠后可以休息。</p>'+btn('stopNext',game.auto?'下站停靠':'已安排下站停靠','outline wide'):
    '<p>休息 15 分钟解除疲倦，30 分钟获得 '+(Game.weekend(game)?4:2)+' 小时精力充沛。休息期间订单仍在计时。</p>'+
    '<div class="breaks">'+options+'</div>'+
    '<div class="restInputs"><label>休息分钟<input type="number" inputmode="numeric" id="minutes" min="1" max="'+left+'" value="'+Math.min(30,left)+'"></label>'+
    '<label>醒来时间<input type="time" id="wake"></label></div>'+
    '<small id="restPreview" aria-live="polite"></small>'+primary('customRest','按设定休息','cup')+
    (next?btn('skip','休息至'+next.name+' · '+clock(next.at),'outline wide','data-id="'+(next.at-game.time)+'"'):'')+
    btn('tomorrow','休息到下一天 · 00:00','outline wide')
  modal('休息与收工',workRow()+row(weekday(game)+' '+clock(game.time),'体力 '+percent(game.stamina)+'% · '+Game.stateName(game))+sub+
    btn('confirm','提前收工','outline wide'))
  if(!game.job)restPreview()
}
function restPreview(fromClock=false){
  const left=Game.END-game.time,mins=$('#minutes'),wake=$('#wake')
  if(fromClock){
    const [h,m]=wake.value.split(':').map(Number)
    const at=h*60+m
    mins.value=at>game.time?at-game.time:at===0?left:''
  }
  const n=mins.valueAsNumber,valid=Number.isInteger(n)&&n>=1&&n<=left
  if(!fromClock)wake.value=valid?clock((game.time+n)%Game.END):''
  $('#dialog [data-action="customRest"]').disabled=!valid
  const b=Game.restBenefits(game,n)
  $('#restPreview').textContent=valid?'醒来体力 '+percent(Game.recover(game,n))+'%'+
    (b.fresh?' · 精力充沛 '+b.minutes/60+' 小时':b.clear?' · 清除连单疲倦':''):'可休息 1 至 '+left+' 分钟，最晚到次日 00:00'
}
function takeBreak(minutes){
  if(!Number.isInteger(minutes)||minutes<=0||game.time+minutes>Game.END)return
  closeModal();elapsed=0
  const tomorrow=game.time+minutes===Game.END
  if(!act('rest',minutes)||!tomorrow)return
  const earned=game.cash,day=game.day
  launch(Game.following(game))
  toast('第 '+day+' 天实收 '+amount(earned)+' · '+weekday(game)+'开工'+(Game.weekend(game)?' · 周末高价单上线':''))
}
function restPrompt(minutes){
  const end=game.time+minutes
  const count=Game.units(game.active.filter(o=>o.deadline<=end))
  if(!Number.isInteger(minutes)||minutes<=0||end>Game.END)return
  if(!count&&end<Game.END)return takeBreak(minutes)
  modal(end===Game.END?'休息到下一天？':'休息至 '+clock(end)+'？','<p>'+(end===Game.END?
    '将结算今日收入 '+amount(game.cash)+'，直接进入次日。'+(count?count+' 份未完成，不计收入。':'')+(game.day===Game.DAYS?'下个月的月收入会归零。':''):
    count+' 份订单将在休息期间到达配送时限，可能扣款。')+'</p>'+
    '<div class="pair">'+btn('rest','返回')+btn('restYes','确认休息','outline yellow','data-id="'+minutes+'"')+'</div>')
}
function endPrompt(){
  modal('确认收工？','<p>现在收工将记录本班收入。还有 '+Game.units(game.active)+' 份未完成，未送达的订单不会计入收入。</p><div class="pair">'+btn('close','再跑一会')+btn('finish','确认收工','outline yellow')+'</div>')
}
function dismiss(){
  if(game.over)result()
  else closeModal()
}
function expandMap(){
  const open=$('main').classList.toggle('expanded')
  const b=$('#expand')
  b.title=open?'收起地图':'展开地图'
  b.setAttribute('aria-pressed',String(open));b.setAttribute('aria-label',b.title)
  patch(b,icon(open?'collapse':'expand',18))
}
const commands={
  begin(){
    const name=$('#riderName').value.trim()
    if(!name){$('#riderName').focus();return}
    store.name=name;store.introduced=true
    if(!game.time&&!game.actions.length)paused=false
    save();closeModal();render()
    $('#offers').focus()
  },
  expand:expandMap,
  menu,restartPrompt,restart,schedule,condition,boost:()=>act('boost'),
  ledger,stations:()=>showStations(),stationInfo:b=>showStations(+b.dataset.id),
  station(b){closeModal();act('station',+b.dataset.id)},
  removeStation(){closeModal();act('removeStation')},
  board:()=>leaderboard(),shared:()=>leaderboard(true),local:()=>leaderboard(),
  pause:()=>togglePause(),help,profile:showProfile,confirm:endPrompt,
  garage,buy:b=>buyPrompt(+b.dataset.id),
  purchase(b){closeModal();act('buy',+b.dataset.id)},
  releasePrompt(b){
    const id=+b.dataset.id,o=game.active.find(x=>x.id===id)
    if(!o)return
    modal('撤回未取餐订单？','<p>'+Game.shops[o.shop].name+' → '+Game.homes[o.home].name+'。撤回后移除两个站点，不再获得这单的配送费。</p><div class="pair">'+btn('close','保留订单')+btn('release','确认撤回','outline yellow','data-id="'+id+'"')+'</div>')
  },
  release(b){closeModal();act('release',+b.dataset.id)},
  rest:restMenu,skip:b=>restPrompt(+b.dataset.id),
  customRest:()=>restPrompt($('#minutes').valueAsNumber),tomorrow:()=>restPrompt(Game.END-game.time),
  restYes:b=>takeBreak(+b.dataset.id),
  stopNext(){closeModal();if(game.auto)act('auto')},
  auto:()=>act('auto'),
  rename(){
    const name=$('#nickname').value.trim()
    if(!name){$('#nickname').focus();return}
    store.name=name;save();closeModal();render()
  },
  sound(){store.sound=!store.sound;save();render()},
  close:dismiss,
  finish(){closeModal();act('finish')},
  again:()=>launch(Game.following(game)),
  plus:()=>map.zoom(1.25),minus:()=>map.zoom(.8),focus:()=>map.reset(),
  traffic:b=>b.setAttribute('aria-pressed',String(map.layer())),
  select:b=>selectOrder(+b.dataset.id),
  offers(){tab='offers';render(true);$('#items').scrollTop=0},
  plan(){tab='plan';render(true);$('#items').scrollTop=0},
  take(){
    if(!dlg.open&&performance.now()-switchedAt<450){toast('上一单已被抢走，请确认新订单');return}
    if(dlg.open)closeModal()
    act('take',selected)
  },
  move:b=>move(+b.dataset.from,+b.dataset.to),
  first(b){closeModal();move(+b.dataset.id,game.job?1:0)},
  stop:b=>stopInfo(+b.dataset.id),
  choose(b){
    const relay=game.event.type==='relay',quick=+b.dataset.id
    closeModal();elapsed=0
    if(relay){
      paused=!quick;tab='plan'
      if($('main').classList.contains('expanded'))expandMap()
    }
    act('choose',quick)
  },
  ride(){if(dlg.open)closeModal();act('ride')},
  speed(){store.speed=store.speed===8?1:store.speed*2;save();render();toast('现实 1 秒 = 游戏 '+store.speed+' 分钟')},
  mode:()=>act('mode'),optimize:()=>act('optimize')
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]')
  if(!b||b.disabled)return
  const a=b.dataset.action
  if(a!=='take')tone('tap')
  commands[a]?.(b)
})
dlg.addEventListener('input',e=>{
  if(e.target.id==='minutes'||e.target.id==='wake')restPreview(e.target.id==='wake')
})
document.addEventListener('keydown',e=>{
  if(!dlg.open&&e.key==='Escape'&&$('main').classList.contains('expanded')){e.preventDefault();expandMap();return}
  if(!dlg.open&&!e.repeat&&(e.key==='Escape'||e.code==='Space')){e.preventDefault();if(e.key==='Escape')menu();else togglePause()}
  if(e.key==='Enter'&&e.target.id==='nickname')commands.rename()
  if(e.key==='Enter'&&!e.isComposing&&e.target.id==='riderName')commands.begin()
  if(e.key==='Enter'&&e.target.id==='minutes'&&e.target.checkValidity()&&e.target.value)commands.customRest()
})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&!game.over){paused=true;save()}
  lastTick=performance.now();render()
})
window.addEventListener('pagehide',save)
save()
render(true)
if(!saving)toast('本机存档暂不可用，本局进度无法保存')
if(game.over)result()
else if(game.event)incident()
else if(!store.introduced)welcome()
requestAnimationFrame(frame)
