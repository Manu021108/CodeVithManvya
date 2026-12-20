import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const mode=process.env.VISUAL
const dir='evidence/'+mode
if(mode)mkdirSync(dir,{recursive:true})
const widths=[320,375,390,768,1024,1280,1440,1920]
const report=[]
export async function capture(p,name){
 if(!mode)return
 const size=p.viewportSize()
 await p.mouse.move(0,0)
 await p.emulateMedia({reducedMotion:'reduce'})
 if(name==='members'){
  await p.waitForSelector('#access button')
  const original=await p.locator('#code').innerText()
  await p.locator('#code').evaluate(el=>{
   el.previousElementSibling.textContent=el.previousElementSibling.textContent.replace(/#[0-9a-f]{8}/i,'#TESTREF1')
   el.textContent='0'.repeat(el.textContent.length)
  })
  p.restoreCode=()=>p.locator('#code').evaluate((el,value)=>el.textContent=value,original)
 }
 const light=await p.evaluate(()=>document.body.classList.contains('light'))
 await p.evaluate(()=>scrollTo(0,0))
 for(const width of widths){
  await p.setViewportSize({width,height:840})
  const metrics=await p.evaluate(()=>({overflow:document.documentElement.scrollWidth-innerWidth,unlabelled:[...document.querySelectorAll('input,textarea,select')].filter(x=>!x.labels?.length&&!x.ariaLabel&&!x.hidden).length}))
  report.push({name,width,...metrics})
  if(![390,768,1440].includes(width))continue
  for(const theme of ['dark','light']){
   await p.evaluate(t=>document.body.classList.toggle('light',t==='light'),theme)
   const file=name+'-'+width+'-'+theme+'.png'
   await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
   const image=await p.screenshot({path:dir+'/'+file,animations:'disabled',caret:'hide',maskColor:'#8196ad',mask:[p.locator('#time,#code,#access,#saved')]})
   if(mode==='compare'){
    const baseline=readFileSync('evidence/after/'+file)
    if(!image.equals(baseline)){
     const pixels=await p.evaluate(async data=>{
      const frames=await Promise.all(data.map(async raw=>{
       const bmp=await createImageBitmap(new Blob([Uint8Array.from(atob(raw),v=>v.charCodeAt(0))],{type:'image/png'}))
       const canvas=new OffscreenCanvas(bmp.width,bmp.height)
       const ctx=canvas.getContext('2d')
       ctx.drawImage(bmp,0,0)
       return new Uint32Array(ctx.getImageData(0,0,bmp.width,bmp.height).data.buffer)
      }))
      if(frames[0].length!==frames[1].length)return Infinity
      let count=0
      for(let i=0;i<frames[0].length;i++)if(frames[0][i]!==frames[1][i])count++
      return count
     },[baseline,image].map(buf=>buf.toString('base64')))
     report.push({file,pixels,changed:pixels>width*840*0.00005})
    }
   }
  }
 }
 await p.setViewportSize(size)
 if(name==='members')await p.restoreCode()
 await p.evaluate(l=>document.body.classList.toggle('light',l),light)
 writeFileSync(dir+'/checks.json',JSON.stringify(report,null,2))
 if(name==='landing')writeFileSync(dir+'/timing.json',JSON.stringify(await p.evaluate(()=>({navigation:performance.getEntriesByType('navigation')[0].duration,paint:performance.getEntriesByType('paint').map(x=>[x.name,x.startTime]),bytes:performance.getEntriesByType('resource').reduce((s,x)=>s+x.transferSize,0)}))))
}
export function verify(){
 if(mode&&mode!=='before')assert.deepEqual(report.filter(x=>x.changed||x.overflow>0),[])
}
