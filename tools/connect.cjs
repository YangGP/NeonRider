// Show a QR code for a private LAN link. Uses the QR encoder bundled with npm.
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const qrDir = path.join(path.dirname(process.execPath),'node_modules/npm/node_modules/qrcode-terminal')
const hosts=Object.values(os.networkInterfaces()).flat().filter(x=>!x.internal&&x.family==='IPv4'&&/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address))
for(const host of hosts){
  const url='http://'+host.address+':'+(process.env.PORT||4173)+'/'
  console.log(url)
  if(!fs.existsSync(qrDir))continue
  if(!process.argv.includes('--png')){
    require(qrDir).generate(url,{small:true})
    continue
  }
  const QR=require(path.join(qrDir,'vendor/QRCode'))
  const qr=new QR(-1,0)
  qr.addData(url);qr.make()
  const n=(qr.modules.length+8)*6
  const {chromium}=require('playwright-core')
  ;(async()=>{
    const browser=await chromium.launch({channel:'msedge',headless:true})
    try{
      const page=await browser.newPage({viewport:{width:n,height:n}})
      await page.setContent('<style>body{margin:0}</style><canvas width="'+n+'" height="'+n+'"></canvas>')
      await page.evaluate(matrix=>{
        const g=document.querySelector('canvas').getContext('2d')
        matrix.forEach((row,i)=>row.forEach((bit,j)=>{if(bit)g.fillRect((j+4)*6,(i+4)*6,6,6)}))
      },qr.modules)
      await page.screenshot({path:'tests/phone.png'})
    }finally{await browser.close()}
  })()
  break
}
