// Cartography and game overlays share one projection. A cached canvas keeps
// the city still while the traffic and courier are animated independently.
function makeMap(root,onPin){
  const light=()=>document.documentElement.dataset.theme==='light'
  const canvas=root.querySelector('#city'),fx=root.querySelector('#fx')
  const markers=root.querySelector('#markers')
  let w,h,z=1,cx=2190,cy=1680,scale,ratio,model,detail=true,drag=null,journey=null
  let motes=[],paths=[],last=0,paused=false
  const ctx=canvas.getContext('2d'),g=fx.getContext('2d')
  const screen=(x,y)=>[(x-cx)*scale+w/2,(y-cy)*scale+h/2]
  const xy=n=>screen(n.x,n.y)
  const visible=([x,y],margin=20)=>x>-margin&&y>-margin&&x<w+margin&&y<h+margin
  const inside=(a,start=0)=>{
    for(let i=start;i<a.length;i+=2)if(visible(screen(a[i],a[i+1]),60))return true
    return false
  }
  function line(p,a,start=0){
    p.moveTo(a[start],a[start+1])
    for(let i=start+2;i<a.length;i+=2)p.lineTo(a[i],a[i+1])
  }
  const roads=Array.from({length:8},()=>new Path2D()),water=new Path2D(),parks=new Path2D()
  CITY.roads.forEach(a=>line(roads[a[0]],a,2))
  const bank=new Path2D()
  const boundary=v=>Math.abs(v)%4096===64||Math.abs(v)%4096===4032
  CITY.water.forEach(a=>{
    line(water,a)
    bank.moveTo(a[0],a[1])
    for(let i=2;i<a.length;i+=2){
      const x=a[i],y=a[i+1]
      if((x===a[i-2]&&boundary(x))||(y===a[i-1]&&boundary(y)))bank.moveTo(x,y)
      else bank.lineTo(x,y)
    }
  })
  CITY.park.forEach(a=>line(parks,a))
  function drawCity(){
    const c=ctx
    const k=Math.pow(scale/.146,.63)
    const time=model?.minute??0
    const daylight=time>=360&&time<1080
    const sky=model?.rain?'#8caae9':time<510?'#ffb267':time<990?'#46d6ff':'#ff844a'
    c.setTransform(ratio,0,0,ratio,0,0)
    c.fillStyle=daylight?'#132237':'#0b1223';c.fillRect(0,0,w,h)
    c.save()
    c.translate(w/2,h/2);c.scale(scale,scale);c.translate(-cx,-cy)
    c.lineJoin='round';c.lineCap='round'
    const stroke=(path,col,width)=>{c.strokeStyle=col;c.lineWidth=width*k/scale;c.stroke(path)}
    const fill=(path,col)=>{c.fillStyle=col;c.fill(path)}
    fill(parks,'#0a302f');stroke(parks,'#155051',.65)
    const roofs=Array.from({length:6},()=>new Path2D())
    const lights=[new Path2D(),new Path2D(),new Path2D()]
    for(const a of CITY.buildings){
      if(!inside(a,1))continue
      const n=Math.abs(a[1]*773+a[2]*47)
      const tint=(n%5)
      const top=roofs[a[0]>80?5:tint]
      line(top,a,1)
      if(n%8===0){
        const p=lights[n%3]
        p.moveTo(a[1],a[2]);p.lineTo(a[3],a[4])
      }
    }
    c.save();c.translate(5,9)
    roofs.forEach(p=>fill(p,'#070d1a'));c.restore()
    roofs.forEach((path,i)=>{
      fill(path,['#152238','#132136','#192440','#102337','#182c42','#1e304e'][i])
      stroke(path,i===5?'#31506b':'#23344d',.6)
    })
    lights.forEach((p,i)=>stroke(p,['#28536f','#494365','#176070'][i],1))
    // Dark river with a submerged grid and luminous embankments.
    fill(water,daylight?'#0c2947':'#061327')
    c.save();c.clip(water)
    for(const [width,color] of [[37,'#09203a'],[18,'#0a2942'],[7,'#0d3750'],[2.4,'#196682']])stroke(bank,color,width)
    const grid=new Path2D()
    for(let i=-6000;i<10200;i+=140){
      grid.moveTo(i,-6000);grid.lineTo(i,9500);grid.moveTo(-6000,i);grid.lineTo(9800,i)
    }
    stroke(grid,'#13375488',.6)
    c.restore()
    const widths=[.8,1.2,2.15,3.1,4,4.8,4.5,5]
    for(let i=2;i<8;i++)stroke(roads[i],'#090f20',widths[i]+2.9)
    for(let i=0;i<8;i++){
      const p=roads[i],wd=widths[i]
      stroke(p,['#1d3146','#21394d','#2a495e','#32607a','#3b748e','#397d99','#465674','#465674'][i],wd)
      if(i>1)stroke(p,['','','#1e394f','#24455e','#24506a','#204964','#233651','#233651'][i],wd-.95)
    }
    // Tiny highlights along street edges and traffic particles.
    motes=[]
    const glints=[new Path2D(),new Path2D(),new Path2D(),new Path2D()]
    for(const [kind,,...a] of CITY.roads){
      if(kind<2||!inside(a))continue
      for(let i=2;i<a.length;i+=2){
        const x=a[i-2],y=a[i-1],dx=a[i]-x,dy=a[i+1]-y
        const n=Math.abs(x*937+y*53),len=Math.hypot(dx,dy)
        if(len<28)continue
        if(n%(scale<.06?16:4)===1&&len>76)motes.push({x,y,dx,dy,n})
        if(n%2)continue
        const side=(n%3?1:-1)*widths[kind]*.5*k/(scale*len)
        const start=(n%7)/10
        const px=x+start*dx+dy*side,py=y+start*dy-dx*side
        const path=glints[n%10===2?2:n%14===0?3:n%4?0:1]
        path.moveTo(px,py);path.lineTo(px+dx*.17,py+dy*.17)
      }
    }
    glints.forEach((p,i)=>stroke(p,['#4eb7d2','#27819e','#ce528b','#cc795c'][i],.95))
    c.restore()
    c.save()
    // Keep the overlays crisp by lighting the base cartography only.
    if(time>=330&&time<1260){
      const strength=daylight?.22:.13
      const x=w*(time-330)/930
      const light=c.createRadialGradient(x,0,0,x,0,Math.max(w,h))
      light.addColorStop(0,sky);light.addColorStop(.56,sky+'55');light.addColorStop(1,sky+'00')
      c.globalCompositeOperation='screen'
      c.globalAlpha=strength;c.fillStyle=light;c.fillRect(0,0,w,h)
      c.globalAlpha=1;c.globalCompositeOperation='source-over'
    }
    const shade=c.createRadialGradient(w*.51,h*.46,0,w*.51,h*.46,Math.max(w,h)*.72)
    shade.addColorStop(.34,'#04091600');shade.addColorStop(1,'#020611a6')
    c.fillStyle=shade;c.fillRect(0,0,w,h)
    c.restore()
    labels(c)
  }
  const landmarks=[
    ['人民广场',852,1820],['外 滩',4000,384],['豫 园',4230,2720],['陆家嘴',6070,590],['新天地',980,4180],
    ['老西门',2890,4296],['南京路步行街',1620,415],['静安寺',-4340,3510],
    ['复兴公园',-100,4780],['上海老街',4620,3280],['四川北路',2660,-2230],['田子坊',-125,6650],
    ['静安雕塑公园',-1340,850],['上海博物馆',1150,2370],['大世界',1800,2510],['城隍庙',4090,2960]
  ]
  function labels(c){
    const used=[],names=new Set()
    c.textAlign='center';c.textBaseline='middle'
    function label(s,x,y,size,col,angle=0,pad=0,weight=500){
      const [a,b]=screen(x,y)
      if(!visible([a,b],12)||names.has(s))return
      const m=size*s.length*.5+pad,dx=Math.abs(Math.cos(angle))*m+6,dy=Math.abs(Math.sin(angle))*m+size*.6+pad*.4
      if(used.some(([u,v,r,t])=>Math.abs(a-u)<dx+r&&Math.abs(b-v)<dy+t))return
      used.push([a,b,dx,dy]);names.add(s)
      c.save();c.translate(a,b);c.rotate(angle)
      c.font=weight+' '+size+'px "Microsoft YaHei",sans-serif'
      c.fillStyle=col;c.strokeStyle='#081325ef';c.lineWidth=3;c.lineJoin='round'
      c.strokeText(s,0,0);c.fillText(s,0,0);c.restore()
    }
    label('黄  浦  江',5010,1490,Math.min(18,14*z),'#4284a0',.96,8,600)
    label('苏 州 河',710,-365,12,'#42708d',-.25)
    landmarks.forEach(([s,x,y],i)=>{
      if((i>12||i===6)&&z<1.22)return
      label(s,x,y,Math.min(19,(i<7?15:12)*Math.sqrt(z)),i<7?'#92afc6':'#6994a5',0,7,700)
    })
    if(w>590&&h>440){
      const k=Math.min(1.32,Math.sqrt(scale/.145))
      for(const [idx,color,shape] of [
        [0,'#62d4df','M-29 -6L0 0 29 -6V-11L0 -6 -29 -11Z M-25 -11V-25L-4 -32 25 -25V-11L0 -6Z M-25 -25L0 -19 25 -25M0 -19V-6 M-20 -23V-12 M-15 -22V-11 M-10 -21V-10 M-5 -20V-9 M5 -20V-9 M10 -21V-10 M15 -22V-11 M20 -23V-12 M-17 -27Q-21 -42 0 -41Q21 -42 17 -27Q0 -20 -17 -27Z M-17 -35Q0 -28 17 -35 M-9 -38V-44H9V-38L0 -36Z'],
        [2,'#db81da','M-28 -5L0 0 28 -5 0 -10Z M-18 -6V-19H18V-6L0 -3Z M0 -3V-19 M-11 -6V-15 M11 -6V-15 M-27 -20Q-14 -18 0 -29Q14 -18 27 -20L18 -15 0 -12 -18 -15Z M-15 -24V-35H15V-24L0 -20Z M-7 -23V-30 M7 -23V-30 M0 -22V-29 M-22 -36Q-8 -34 0 -46Q8 -34 22 -36L12 -31 0 -29 -12 -31Z M0 -46V-51 M-27 -23V-20 M27 -23V-20'],
        [1,'#94baff','M-17 -3L-16 -26 -9 -30H8L16 -26V-3L0 0Z M-10 -5V-22 M-5 -4V-21 M0 -4V-20 M5 -4V-21 M10 -5V-22 M-16 -26L0 -23 16 -26 M-9 -30V-47L0 -52 9 -47V-30L0 -28Z M-9 -47L0 -44 9 -47 M-6 -49L0 -60 6 -49 M0 -60V-65 M-4 -37A4 4 0 1 1 4 -37A4 4 0 1 1 -4 -37 M0 -40V-37L2 -36'],
        [3,'#ef74bc','M-24 -4L0 0 24 -4 0 -9Z M-15 -4L-4 -29H4L15 -4 10 -4 0 -21 -10 -4Z M-4 -3V-63H4V-3 M0 -60V-94 M-1 -79H1V-62H-1Z M-2 -76A2 2 0 1 1 2 -76A2 2 0 1 1 -2 -76 M-7 -58A7 7 0 1 1 7 -58A7 7 0 1 1 -7 -58 M-7 -58Q0 -55 7 -58 M-11 -27A11 11 0 1 1 11 -27A11 11 0 1 1 -11 -27 M-11 -27Q0 -21 11 -27 M-10 -30Q0 -25 10 -30']
      ]){
        const [,x,y]=landmarks[idx], [a,b]=screen(x,y)
        if(!visible([a,b],90))continue
        c.save();c.translate(a,b-14)
        c.scale(k,k);c.lineJoin='round';c.lineCap='round'
        c.shadowColor=color;c.shadowBlur=9*ratio
        const form=new Path2D(shape)
        c.fillStyle='#0c1933';c.strokeStyle=color;c.lineWidth=1.4
        c.fill(form);c.stroke(form);c.restore()
        used.push([a,b-33,29*k,33*k])
      }
    }
    for(let [s,x,y,deg,len,kind] of CITY.names){
      if(len*scale<84||s.length>7||s.includes('隧道')||kind>=6)continue
      if(deg>90)deg-=180
      if(deg< -90)deg+=180
      label(s,x,y,Math.max(10,Math.min(13,10.8*Math.sqrt(z))),kind>=4?'#7c9ab2':'#637e96',deg*Math.PI/180,16)
    }
  }
  function geometry(path){
    const coords=path.points.map(xy),p=new Path2D()
    let len=0
    const dist=coords.map(([x,y],i)=>{
      if(!i){p.moveTo(x,y);return 0}
      p.lineTo(x,y);len+=Math.hypot(x-coords[i-1][0],y-coords[i-1][1]);return len
    })
    function at(t){
      const d=len*Math.max(0,Math.min(1,t))
      const j=dist.findIndex(v=>v>=d)
      if(j<1)return coords[0]
      const f=(d-dist[j-1])/(dist[j]-dist[j-1])
      return coords[j-1].map((v,i)=>v+(coords[j][i]-v)*f)
    }
    return {p,len,at}
  }
  function over(){
    if(!model)return
    const c=ctx, {view,offers,tab,pos}=model
    c.save();c.lineJoin='round';c.lineCap='round'
    let html=''
    function mark(x,y,cls,inner,attrs=''){
      if(cls!=='me'&&(x<0||x>w||y<0||y>h))return
      html+='<div class="marker '+cls+'" style="left:'+x+'px;top:'+y+'px" '+attrs+'>'+inner+'</div>'
    }
    function ink(p,col,width,glow=0){
      c.strokeStyle=col;c.lineWidth=width;c.shadowBlur=glow*ratio;c.shadowColor=col;c.stroke(p);c.shadowBlur=0
    }
    const blocks=[]
    if(detail)for(const jam of Roads.traffic){
      const {p,at}=geometry(jam)
      if(light())ink(p,'#bd6570',3)
      else{ink(p,'#cc2349',5.5,9);ink(p,'#ff5368',2.8)}
      const [x,y]=at(.5)
      blocks.push([x,y])
    }
    paths=view.legs.map(l=>({...geometry(l.path),pick:l.pick,station:l.station,relay:l.order?.relay}))
    for(let i=paths.length-1;i>=0;i--){
      const {p,pick,station,relay}=paths[i],col=relay?'#ff965e':station?'#6aff9a':pick?'#ffeb24':'#16f6ea'
      c.globalAlpha=i>=2?.67:1
      if(light()){
        ink(p,'#fff',8)
        ink(p,relay?'#a45223':station?'#387552':pick?'#365e91':'#087773',5)
      }else{
        ink(p,'#08101f',9)
        ink(p,col,4.8,13)
        ink(p,relay?'#ffd7b4':station?'#baffd1':pick?'#fffb7b':'#78fff1',2)
      }
      c.globalAlpha=1
    }
    c.restore()
    const locations=[],small=h<450||w<540
    const [rx,ry]=xy(Roads.nodes[pos])
    const pins=view.legs.map(l=>xy(Roads.nodes[l.node]))
    for(let i=view.legs.length-1;i>=0;i--){
      const leg=view.legs[i],pick=leg.pick, [x,y]=pins[i]
      const idx=tab==='plan'?'<b>'+(i+1)+'</b>':''
      const crowded=small&&Math.abs(x-rx)<72&&ry>y-96&&ry<y-16
      const label=!crowded&&(!small||y>138)&&(tab!=='plan'||pins.length<=2||!i)?'<span class="pin-name">'+leg.place.name.split(' · ')[0]+'</span>':''
      const overlap=Math.hypot(rx-x,ry-y)<(small?32:49)
      const stacked=!overlap&&Math.hypot(rx-x,ry-y+(small?25:31))<(small?45:55)
      const offset=stacked?(x>rx?1:-1)*(small?38:52):overlap?26:0
      mark(x+offset,y-(overlap?24:0),'point '+(leg.order?.relay?'relayPin':leg.station?'swap':pick?'pick':'give'),
        '<button data-stop="'+i+'" aria-label="'+(leg.station?'换电 ':pick?(leg.order?.relay?'交接 ':'取餐 '):'送达 ')+leg.place.name+'">'+label+'<span class="drop">'+icon(leg.station?'bolt':pick?(leg.order?.relay?'rider':'shop'):'home',25)+idx+'</span></button>')
      locations.push([x,y])
    }
    locations.push([rx,ry])
    for(const o of offers){
      const [x,y]=xy(Roads.nodes[Game.shops[o.shop].node])
      if(locations.some(([a,b])=>Math.hypot(a-x,b-y)<(small?42:67)))continue
      if(x<250&&y>h-63||y<(small?95:142)||x>w-58||x<36)continue
      const price=amount(offerTotal(o))
      mark(x,y,'offer','<button data-offer="'+o.id+'" aria-label="查看'+Game.shops[o.shop].name+'，原价'+price+'">'+icon('shop',19)+'<b>'+price+'</b></button>')
      locations.push([x,y])
    }
    for(const st of Game.stations){
      const [x,y]=xy(Roads.nodes[st.node])
      if(x<20||y<15||x>w-20||y>h-15||(small&&!model.electric)||locations.some(([a,b])=>Math.hypot(x-a,y-b)<(small?38:56)))continue
      if(x<300&&y>h-70)continue
      mark(x,y,'station','<button data-station="'+st.index+'" title="'+st.name+' · 换电 ¥'+st.cost/10+'" aria-label="换电站 '+st.name+'">'+icon('bolt',16)+'</button>')
      locations.push([x,y])
    }
    for(const [x,y] of blocks){
      if(x>17&&x<w-17&&y>17&&y<h-17&&!locations.some(([a,b])=>Math.hypot(a-x,b-y)<63))mark(x,y,'jam',icon('car',16),'title="拥堵路段 · 通行变慢"')
    }
    mark(rx,ry,'me','<div class="pulse"></div><div class="mybike">'+icon('rider',31)+'</div>')
    markers.innerHTML=html
    journey=model.motion?{...geometry(model.motion),el:markers.querySelector('.me')}:null
    riderPosition()
  }
  function riderPosition(){
    if(!journey)return
    const [x,y]=journey.at(model.progress())
    journey.el.style.left=x+'px';journey.el.style.top=y+'px'
  }
  function paint(){
    drawCity()
    if(light()){
      // Recolour only the basemap. Routes and pins keep their semantic colours.
      ctx.save()
      ctx.globalCompositeOperation='difference'
      ctx.fillStyle='#fff'
      ctx.fillRect(0,0,w,h)
      ctx.globalCompositeOperation='color'
      ctx.fillStyle='#e2e9ef'
      ctx.fillRect(0,0,w,h)
      ctx.restore()
    }
    over()
  }
  function resize(){
    w=root.clientWidth;h=root.clientHeight
    ratio=Math.min(devicePixelRatio||1,2)
    for(const el of [canvas,fx]){el.width=w*ratio;el.height=h*ratio}
    g.setTransform(ratio,0,0,ratio,0,0)
    if(model)reset()
    else{scale=base()*z;paint()}
  }
  function base(){return Math.min(Math.max(w/7000,h/6900),h/4650,w/5500)}
  function zoom(mult,x=w/2,y=h/2){
    const old=scale
    z=Math.min(3.5,Math.max(Math.min(z,.70),z*mult));scale=base()*z
    cx+=(x-w/2)*(1/old-1/scale);cy+=(y-h/2)*(1/old-1/scale)
    clamp();paint()
  }
  function clamp(){cx=Math.max(-4400,Math.min(6600,cx));cy=Math.max(-3400,Math.min(7070,cy))}
  function reset(){
    z=1;cx=2190;cy=1680;scale=base()
    if(model){
      const nodes=[Roads.nodes[model.pos],...model.view.legs.flatMap(l=>l.path.points),...model.motion?.points||[]]
      const xs=nodes.map(n=>n.x),ys=nodes.map(n=>n.y)
      const lo=Math.min(...xs),hi=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys)
      const small=h<450||w<540
      const marginX=small?55:86,head=small?(h<247?128:Math.min(h*.51,145)):160,foot=small?Math.min(h*.26,73):120
      const cap=model.view.legs.length?Math.min(3.5,Math.max(1,2100/Math.max(hi-lo,bottom-top,1))):1
      z=Math.max(.065,Math.min(cap,(w-marginX*2)/(hi-lo||1)/scale,Math.max(35,h-head-foot)/(bottom-top||1)/scale))
      scale=base()*z
      cx=(lo+hi)/2;cy=(top+bottom)/2-(head-foot)/(2*scale)
    }
    paint()
  }
  function update(next,center=false){
    model=next
    if(center)reset()
    else paint()
  }
  root.addEventListener('wheel',e=>{
    e.preventDefault()
    const r=root.getBoundingClientRect()
    zoom(e.deltaY>0?.85:1.18,e.clientX-r.left,e.clientY-r.top)
  },{passive:false})
  const touches=new Map()
  function startGesture(){
    const [a,b]=Array.from(touches.values())
    if(!a){drag=null;return}
    const x=b?(a.x+b.x)/2:a.x,y=b?(a.y+b.y)/2:a.y
    drag={x,y,cx,cy,z,scale,len:b?Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)):0}
  }
  root.addEventListener('pointerdown',e=>{
    if(e.target.closest('button,a,.hud'))return
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
    root.setPointerCapture(e.pointerId);startGesture()
  })
  let redraw=0
  root.addEventListener('pointermove',e=>{
    if(!drag||!touches.has(e.pointerId))return
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
    const [a,b]=Array.from(touches.values())
    if(b){
      const bounds=root.getBoundingClientRect()
      const x=bounds.left+w/2,y=bounds.top+h/2
      z=Math.min(3.5,Math.max(Math.min(drag.z,.7),drag.z*Math.hypot(a.x-b.x,a.y-b.y)/drag.len))
      scale=base()*z
      cx=drag.cx+(drag.x-x)/drag.scale-((a.x+b.x)/2-x)/scale
      cy=drag.cy+(drag.y-y)/drag.scale-((a.y+b.y)/2-y)/scale
    }else{
      cx=drag.cx-(e.clientX-drag.x)/scale;cy=drag.cy-(e.clientY-drag.y)/scale
    }
    clamp()
    if(!redraw)redraw=requestAnimationFrame(()=>{paint();redraw=0})
  })
  root.addEventListener('lostpointercapture',e=>{touches.delete(e.pointerId);startGesture()})
  markers.addEventListener('click',e=>{
    const b=e.target.closest('button')
    if(b)onPin(b.dataset)
  })
  function animate(now){
    requestAnimationFrame(animate)
    if(paused||!model||now-last<30)return
    last=now
    g.clearRect(0,0,w,h)
    if(!light()&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      for(const a of motes){
        let f=((now*.00016+a.n*.13)%1)
        if(a.n%3)f=1-f
        const [x,y]=screen(a.x+a.dx*f,a.y+a.dy*f)
        g.fillStyle=a.n%3?'#9eeaffb0':'#fc888cba'
        g.fillRect(x,y,1.9,1.6)
      }
      if(model.rain){
        g.strokeStyle='#86bfff44';g.beginPath()
        for(let i=0;i<125;i++){
          const x=(i*503+now*.22)%(w+12),y=(i*1307+now*.72)%(h+26)
          g.moveTo(x,y);g.lineTo(x-5,y-17)
        }
        g.stroke()
      }
    }
    for(const {len,at} of paths){
      for(let d=15+(now*.016)%66;d<len-10;d+=66){
        const [x,y]=at(d/len),[a,b]=at((d+3)/len)
        g.save();g.translate(x,y);g.rotate(Math.atan2(b-y,a-x))
        g.beginPath();g.moveTo(-3,-4);g.lineTo(2,0);g.lineTo(-3,4)
        g.lineJoin='round';g.lineWidth=2.2;g.strokeStyle=light()?'#fff':'#092638';g.stroke();g.restore()
      }
    }
    riderPosition()
  }
  new ResizeObserver(resize).observe(root)
  resize();requestAnimationFrame(animate)
  return {paint,update,zoom,reset,pause:v=>{paused=v;riderPosition()},layer:()=>{detail=!detail;paint();return detail}}
}
