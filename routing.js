// Projected coordinates are shared with the offline canvas. Roads are simplified
// as bidirectional links for the delivery simulation, not real-world navigation.
function buildRoads(extended){
  const bounds=extended?[-3900,5900,-2750,6850]:[-2700,5230,-1850,5710]
  const nodes = [], byPoint = new Map(), segments = []
  function vertex(x,y) {
    const key=x*40000+y
    if(!byPoint.has(key)){
      byPoint.set(key,nodes.length)
      nodes.push({x,y,id:nodes.length,edges:[]})
    }
    return nodes[byPoint.get(key)]
  }
  const speed=[4,11,17,19,21,20]
  for(const [index,line] of CITY.roads.entries()){
    const [kind,ride,...a]=extended&&CITY.outer[index]||line
    if(!ride) continue
    let prev=null
    for(let i=0;i<a.length;i+=2){
      const x=a[i],y=a[i+1]
      if(x<bounds[0] || x>bounds[1] || y<bounds[2] || y>bounds[3]){prev=null;continue}
      const n=vertex(x,y)
      if(prev && prev!==n && !prev.edges.some(e=>e.a===n||e.b===n)){
        const meters=Math.hypot(prev.x-x,prev.y-y)*.5107
        const e={a:prev,b:n,kind,meters,time:meters*3.6/speed[kind],jam:false}
        prev.edges.push(e)
        n.edges.push(e)
        segments.push(e)
      }
      prev=n
    }
  }
  const connected=new Set([nodes.reduce((a,b)=>Math.hypot(a.x,a.y)<Math.hypot(b.x,b.y)?a:b)])
  for(const v of connected) for(const e of v.edges){connected.add(e.a);connected.add(e.b)}
  function near(x,y){
    let d=Infinity,id
    for(const v of connected){
      const dist=(v.x-x)**2+(v.y-y)**2+(v.edges.length===1?6400:0)
      if(dist<d){id=v.id;d=dist}
    }
    return id
  }
  // Each congestion report covers a continuous section of the road graph.
  const reports=[
    [2597,2795,2608,3524],[2904,-705,3132,-19],[-610,1270,-439,1975],
    [2780,1590,3600,1240],[117,3770,890,3430],[1410,2220,2060,1890],
    [2670,246,3000,946],[3330,2370,3650,3150],[-960,2750,-215,2510],
    [1790,980,2520,640],[3800,20,3940,800],[1490,3090,2360,2700]
  ]
  let vehicle=18, weather=0, phase=-1, busy=[], cache=new Map()
  // A binary heap keeps shortest path searches fast enough for multi-stop planning.
  function search(from,to,mode){
    const heap=[], costs=new Float64Array(nodes.length).fill(Infinity)
    const back=[]
    function push(v,score){
      const entry={v,score}
      let i=heap.length
      while(i && score<heap[(i-1)>>1].score){heap[i]=heap[(i-1)>>1];i=(i-1)>>1}
      heap[i]=entry
    }
    function pop(){
      const top=heap[0],last=heap.pop()
      if(heap.length){
        let i=0,j=1
        while(j<heap.length){
          if(j+1<heap.length&&heap[j+1].score<heap[j].score)j++
          if(heap[j].score>=last.score)break
          heap[i]=heap[j];i=j;j=i*2+1
        }
        heap[i]=last
      }
      return top
    }
    costs[from]=0;push(nodes[from],0)
    while(heap.length){
      const {v,score}=pop()
      if(v.id===to)break
      if(score>costs[v.id])continue
      for(const e of v.edges){
        const n=e.a===v?e.b:e.a
        const c=score+(mode==='short'?e.meters:seconds(e,v))
        if(c<costs[n.id]){
          costs[n.id]=c;back[n.id]=[v,e];push(n,c)
        }
      }
    }
    if(to===-1)return costs
    let distance=0, time=0, traffic=0, walk=0
    const points=[nodes[to]], edges=[]
    for(let i=to;i!==from;){
      if(!back[i])throw Error('Disconnected delivery point '+from+' → '+to)
      const [v,e]=back[i]
      distance+=e.meters
      time+=seconds(e,v)
      if(e.jam)traffic+=roadTime(e)*2.45
      if(!e.kind)walk+=e.meters
      points.push(v);edges.push(e);i=v.id
    }
    return {points:points.reverse(),edges:edges.reverse(),meters:Math.round(distance),minutes:Math.ceil(time/60),traffic:Math.round(traffic/60),walk:Math.round(walk)}
  }
  // Walking segments and waits at lights do not benefit from a faster bike.
  const roadTime=e=>e.kind?e.time*18/vehicle:e.time
  function seconds(edge,v){
    const light=v.edges.length>2 && v.edges.some(e=>e.kind>=4)?13:0
    return roadTime(edge)*(1+(weather===1?.26:0)+(edge.jam?2.45:0))+light
  }
  const jams=reports.map(([x,y,x2,y2])=>search(near(x,y),near(x2,y2),'short'))
  let peak=false
  function configure(minutes,climate,kmh=18,rush=minutes>=30&&minutes<90){
    const p=Math.floor(minutes/15)
    weather=climate;vehicle=kmh
    if(p===phase&&peak===rush)return
    phase=p;peak=rush
    for(const j of busy)for(const e of j.edges)e.jam=false
    busy=[0,1,2,3,...(peak?[4,5]:[])].map(i=>jams[(i+p*3)%jams.length])
    for(const j of busy) for(const e of j.edges)e.jam=true
  }
  function route(from,to,mode='fast'){
    const key=[phase%4,peak,weather===1,vehicle,from,to,mode].join(':')
    if(cache.size>5000)cache.clear()
    if(!cache.has(key))cache.set(key,search(from,to,mode))
    return cache.get(key)
  }
  // Shortest street lengths do not depend on traffic, weather or speed.
  const distanceRows=new Map()
  function distance(from,to){
    if(!distanceRows.has(from)){
      if(distanceRows.size>=168)distanceRows.delete(distanceRows.keys().next().value)
      distanceRows.set(from,search(from,-1,'short'))
    }
    return Math.round(distanceRows.get(from)[to])
  }
  return {nodes,near,route,configure,distance,bounds,get traffic(){return busy},size:connected.size}
}
// V2–V4 seed replays depend on the original vertex numbering.
globalThis.ClassicRoads=buildRoads(false)
globalThis.Roads=buildRoads(true)
