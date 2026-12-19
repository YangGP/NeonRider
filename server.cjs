// No runtime dependencies. Only explicitly listed game assets are public.
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const publicFiles = new Set([
  'index.html','style.css','interface.css','light.css','app.js','banter.js','controls.js','legacy.js','night.js','day.js','game.js','routing.js','map.js','icons.js',
  'assets/city.js','assets/rider.png','assets/bold.woff2','assets/number.woff2','assets/Noto-LICENSE.txt','assets/Saira-LICENSE.txt'
])
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain'}
const fileCache = new Map()
function createServer(){
  return http.createServer((req,res)=>{
    function send(status,data,headers={}){
      res.writeHead(status,{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers})
      res.end(data)
    }
    if(req.socket.remoteAddress!=='127.0.0.1')return send(403)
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
  const server=createServer()
  server.listen(port,'127.0.0.1',()=>{
    console.log('边缘骑者 · EDGE RIDER  /  Ctrl+C to stop')
    console.log('http://127.0.0.1:'+server.address().port+'/')
  })
}
module.exports={createServer}
