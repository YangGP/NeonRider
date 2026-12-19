// No runtime dependencies. Only explicitly listed game assets are public.
const http = require('node:http')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const zlib = require('node:zlib')
const publicFiles = new Set([
  'index.html','style.css','interface.css','app.js','banter.js','controls.js','legacy.js','night.js','day.js','game.js','routing.js','map.js','icons.js',
  'assets/city.js','assets/rider.png','assets/bold.woff2','assets/number.woff2','assets/Noto-LICENSE.txt','assets/Saira-LICENSE.txt'
])
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain'}
const fileCache = new Map()
const local = ip => /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)
function createServer(){
  return http.createServer((req,res)=>{
    function send(status,data,headers={}){
      res.writeHead(status,{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers})
      res.end(data)
    }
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
    return send(404)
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
  server.listen(port,lan?'0.0.0.0':'127.0.0.1',()=>{
    console.log('边缘骑者 · EDGE RIDER  /  Ctrl+C to stop')
    for(const addr of hosts)console.log('http://'+addr+':'+port+'/')
  })
}
module.exports={createServer}
