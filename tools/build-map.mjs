// OpenFreeMap / OpenMapTiles / OpenStreetMap contributors, ODbL 1.0.
// One integer unit = 1/4096 of a z14 tile, about 0.511 m in central Shanghai.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {VectorTile} from '@mapbox/vector-tile'
import {PbfReader} from 'pbf'

const city={water:[],park:[],buildings:[],roads:[],names:[]}
const classes=['path','service','minor','tertiary','secondary','primary','trunk','motorway']
const seen=new Set()
const near=(x,y)=>x>-5100 && x<9300 && y>-4600 && y<7900
for(const file of readdirSync('tools/tiles').filter(f=>f.endsWith('.pbf')).sort()){
  const [x,y]=file.split('.')[0].split('-').map(Number)
  const layers=new VectorTile(new PbfReader(readFileSync('tools/tiles/'+file))).layers
  for(const k of ['water','landcover','building','transportation','transportation_name']){
    const layer=layers[k]
    for(let i=0;i<(layer?.length??0);i++){
      const f=layer.feature(i), p=f.properties
      const c=classes.indexOf(p.class)
      if (k.startsWith('transport') && (c===-1||f.type!==2||p.brunnel==='tunnel')) continue
      if(k==='building'&&p.render_min_height>0) continue
      for(const points of f.loadGeometry()){
        let a=points.map(v=>[v.x+(x-13720)*4096,v.y+(y-6694)*4096])
        if(!a.some(v=>near(...v)))continue
        const key=k+':'+a.flat().join(',')
        if(seen.has(key))continue
        seen.add(key)
        const flat=a.flat()
        if(k==='building'){
          const m=a.reduce((s,v,j)=>j?s+a[j-1][0]*v[1]-a[j-1][1]*v[0]:0,0)
          if(m>200)city.buildings.push([p.render_height||5,...flat])
        } else if(k==='water'||k==='landcover'){
          city[k==='water'?'water':'park'].push(flat)
        } else if(k==='transportation'){
          let ride=c<6 && p.bicycle!=='no' && p.access!=='no' && (c!==0||['pedestrian','cycleway','living_street'].includes(p.subclass))
          city.roads.push([c,Number(ride),...flat])
        } else if(p.name && c>=2 && /[\u4e00-\u9fff]/.test(p.name)){
          let len=0
          const ds=a.map(([x,y],j)=>j?(len+=Math.hypot(a[j-1][0]-x,a[j-1][1]-y)):0)
          if(len<390)continue
          const b=ds.findIndex(l=>l>=len*.5), u=a[b-1],v=a[b]
          const t=(len*.5-ds[b-1])/(ds[b]-ds[b-1])
          city.names.push([p.name,Math.round(u[0]+t*(v[0]-u[0])),Math.round(u[1]+t*(v[1]-u[1])),Math.round(Math.atan2(v[1]-u[1],v[0]-u[0])*180/Math.PI),Math.round(len),c])
        }
      }
    }
  }
}
// Vector tiles merge ways, dropping some intersections. Split crossing
// surface streets before creating the graph. Elevated roads are display-only.
function splitRoads(roads,west,east,north,south){
  const cells=new Map(), splits=new Map()
  for(const a of roads){
    if(!a[1])continue
    const cut=new Map()
    splits.set(a,cut)
    for(let i=2;i<a.length-2;i+=2){
      const x=a[i],y=a[i+1],u=a[i+2]-x,v=a[i+3]-y
      if(Math.min(x,x+u)>east||Math.max(x,x+u)<west||Math.min(y,y+v)>south||Math.max(y,y+v)<north)continue
      const marks=[]
      cut.set(i,marks)
      const visited=new Set()
      for(let cx=Math.min(x,x+u)>>8;cx<=Math.max(x,x+u)>>8;cx++)
        for(let cy=Math.min(y,y+v)>>8;cy<=Math.max(y,y+v)>>8;cy++){
          const key=cx+cy*1000
          if(!cells.has(key))cells.set(key,[])
          for(const b of cells.get(key)){
            if(visited.has(b.marks))continue
            visited.add(b.marks)
            const det=u*b.v-v*b.u
            if(!det)continue
            const m=b.x-x,n=b.y-y
            const t=(m*b.v-n*b.u)/det,s=(m*v-n*u)/det
            if(t<0||s<0||t>1||s>1)continue
            const px=Math.round(x+t*u),py=Math.round(y+t*v)
            if(t>0&&t<1)marks.push([t,px,py])
            if(s>0&&s<1)b.marks.push([s,px,py])
          }
          cells.get(key).push({x,y,u,v,marks})
        }
    }
  }
  for(const [a,cut] of splits){
    for(const [i,marks] of [...cut].reverse())if(marks.length)
      a.splice(i+2,0,...marks.sort((a,b)=>a[0]-b[0]).flatMap(p=>p.slice(1)))
  }
}
// Keep the exact original intersections for replaying older saves. Only
// store additional geometry for roads changed by the larger delivery area.
const extended=city.roads.map(a=>a.slice())
splitRoads(city.roads,-2900,5400,-2000,5900)
splitRoads(extended,-4200,6200,-3000,7150)
city.outer={}
extended.forEach((road,i)=>{
  if(road.length!==city.roads[i].length)city.outer[i]=road
})
city.names.sort((a,b)=>b[4]-a[4])
console.log(Object.entries(city).map(([k,v])=>[k,v.length??Object.keys(v).length]))
writeFileSync('assets/city.js','// Shanghai • © OpenStreetMap contributors • ODbL 1.0 • OpenFreeMap / OpenMapTiles\nglobalThis.CITY='+JSON.stringify(city)+';\n')
