import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
 const page=await browser.newPage()
 page.on('pageerror',e=>console.log('ERROR',e.message,e.stack))
 page.on('console',m=>{if(m.type()==='error')console.log(m.text())})
 await page.goto(pathToFileURL(resolve('index.html')).href)
 await page.evaluate(()=>document.fonts.ready)
 for(const size of process.argv.slice(2)){
   const [width,height]=size.split('x').map(Number)
   await page.setViewportSize({width,height})
   await page.waitForTimeout(500)
   console.log(size,await page.evaluate(()=>['#items','body','#map'].map(s=>{const n=document.querySelector(s);return [n.scrollWidth-n.clientWidth,n.scrollHeight-n.clientHeight]})))
   await page.screenshot({path:'tests/'+size+'.png'})
 }
}finally{await browser.close()}
