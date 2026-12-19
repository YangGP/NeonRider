// No runtime dependencies. Only explicitly listed game assets are public.
const http = require('node:http')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const zlib = require('node:zlib')
const crypto = require('node:crypto')
require('./assets/city.js')
require('./routing.js')
require('./legacy.js')
require('./night.js')
require('./day.js')
require('./game.js')
const engines=[null,null,LegacyShift,NightShift,DayShift,DispatchV5,DispatchV6,DispatchV7,DispatchV8,Game]

const publicFiles = new Set([
  'index.html','style.css','interface.css','app.js','banter.js','controls.js','legacy.js','night.js','day.js','game.js','routing.js','map.js','icons.js',
  'assets/city.js','assets/rider.png','assets/bold.woff2','assets/number.woff2','assets/Noto-LICENSE.txt','assets/Saira-LICENSE.txt'
])
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain'}
const fileCache = new Map()
const local = ip => /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)
function createServer(dir=path.join(__dirname,'data')){
  const file=path.join(dir,'scores.json')
  let scores=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):[]
  // A private checkpoint avoids replaying a whole career on every submission.
  // The browser cannot choose its own bank balance or grant itself a vehicle.
  function checkpoint(start){
    const secret=path.join(dir,'checkpoint.key')
    if(!fs.existsSync(secret)){
      fs.mkdirSync(dir,{recursive:true})
      fs.writeFileSync(secret,crypto.randomBytes(32),{flag:'wx'})
    }
    return crypto.createHmac('sha256',fs.readFileSync(secret)).update(JSON.stringify(start)).digest('hex')
  }
  const publicScores=()=>scores.map(({key,...row})=>row)
  const recent=new Map()
  return http.createServer(async (req,res)=>{
    function send(status,data,headers={}){
      res.writeHead(status,{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers})
      res.end(data)
    }
    const json=obj=>send(200,JSON.stringify(obj),{'Content-Type':'application/json; charset=utf-8'})
    if(!local(req.socket.remoteAddress))return send(403)
    const name=req.url.split('?')[0].slice(1)||'index.html'
    if(req.method==='GET'&&publicFiles.has(name)){
      const type=types[path.extname(name)],compressed=type.startsWith('text')&&req.headers['accept-encoding']?.includes('gzip')
      const key=name+(compressed?'.gz':'')
      const source=path.join(__dirname,name),mtime=fs.statSync(source).mtimeMs
      if(fileCache.get(key)?.mtime!==mtime){
        const data=fs.readFileSync(source)
        fileCache.set(key,{mtime,body:compressed?zlib.gzipSync(data):data})
      }
      return send(200,fileCache.get(key).body,{'Content-Type':type+(type.startsWith('text')?'; charset=utf-8':''),'Vary':'Accept-Encoding',...(compressed?{'Content-Encoding':'gzip'}:{})})
    }
    if(name!=='api/scores')return send(404)
    if(req.method==='GET')return json(publicScores())
    if(req.method!=='POST'||req.headers['content-type']!=='application/json')return send(400)
    if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)return send(403)
    const ip=req.socket.remoteAddress
    if(Date.now()-(recent.get(ip)||0)<150)return send(429)
    recent.set(ip,Date.now())
    let s,player,start,terminal=false
    const pending=[]
    try{
      const chunks=[]
      let length=0
      for await(const chunk of req){
        if((length+=chunk.length)>2097152)return send(413)
        chunks.push(chunk)
      }
      const {name,days,proof,version}=JSON.parse(Buffer.concat(chunks).toString())
      if(typeof name!=='string'||!name.trim()||name.length>12||!Array.isArray(days)||!days.length||days.length>62)return send(400)
      player=name.trim()
      if(proof){
        if(!proof.start||checkpoint(proof.start)!==proof.signature)return send(400)
        start=proof.start
      }
      for(const day of days){
        const {seed,actions,legacy}=day
        const rules=day.version??version??2
        if(terminal||!Number.isInteger(rules)||!engines[rules]||rules<4&&start?.stamina!=null||rules<start?.rules)return send(400)
        const old=rules===2||rules===3&&!!(legacy&&!actions.length)
        if(old&&start?.power!=null)return send(400)
        const engine=old?LegacyShift:engines[rules]
        s=engine.replay(seed,old?legacy||actions:actions,start,legacy)
        if(!s.over)return send(400)
        const key=crypto.createHash('sha256').update(JSON.stringify(old?[s.start,s.seed,s.actions]:rules===3?[s.start,s.seed,s.actions,s.legacy]:[rules,s.start,s.seed,s.actions,s.legacy])).digest('hex')
        if(s.history.length&&!scores.some(r=>r.key===key)){
          pending.push({key,terminal:!!s.fatal,rules:old?2:legacy?rules-1:rules,name:player,seed:s.seed,cash:s.cash,count:s.history.length,rating:Game.rating(s),
            month:s.month,day:s.day,income:s.income})
        }
        terminal=!!s.fatal
        start=terminal?null:engine.following(s)
      }
    }catch{return send(400)}
    try{
      const proof=terminal?null:{start,signature:checkpoint(start)}
      if(pending.length){
        const next=[...scores,...pending].sort((a,b)=>b.cash-a.cash||b.rating-a.rating||b.count-a.count).slice(0,100)
        fs.writeFileSync(file+'.tmp',JSON.stringify(next))
        fs.renameSync(file+'.tmp',file)
        scores=next
      }
      json({proof})
    }catch{send(500)}
  })
}
if(require.main===module){
  const port=Number(process.env.PORT||4173)
  const lan=process.argv.includes('--lan')
  const hosts=['127.0.0.1']
  if(lan)for(const a of Object.values(os.networkInterfaces()).flat()){
    if(!a.internal&&a.family==='IPv4'&&local(a.address))hosts.push(a.address)
  }
  const server=createServer()
  // The same score table serves local and private-LAN requests.
  server.listen(port,lan?'0.0.0.0':'127.0.0.1',()=>{
    console.log('边缘骑者 · EDGE RIDER  /  Ctrl+C to stop')
    for(const addr of hosts)console.log('http://'+addr+':'+port+'/')
  })
}
module.exports={createServer}
