import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PW_CORE||'playwright-core')
const env={...process.env,PRACTICE_JUDGE:'local',PORT:'3197',DB:':memory:'}
for(const key of Object.keys(env))if(/^(DATABASE_URL|PGLITE_DIR|FIREBASE|SMTP|APP_ORIGIN|NODE_ENV|CONTAINER_MODE)/.test(key))delete env[key]
const app=spawn(process.execPath,['apps/api/server.mjs'],{env})
app.stderr.pipe(process.stderr)
let browser
try{
 await Promise.race([once(app.stdout,'data'),once(app,'exit').then(()=>{throw Error('Server failed')})])
 browser=await chromium.launch({executablePath:process.env.PW_BROWSER})
 const p=await browser.newPage({viewport:{width:1440,height:900}})
 p.on('pageerror',console.error)
 p.on('dialog',d=>d.accept())
 await p.goto('http://127.0.0.1:3197')
 await p.click('#signin')
 await p.click('#toggle')
 await p.fill('[name=email]','compiler@example.test')
 await p.fill('[name=pass]','TemporaryTestOnly!')
 await p.selectOption('[name=kind]','Personal')
 await p.click('form .primary')
 const open=async()=>{
  await p.getByRole('button',{name:'Practice',exact:true}).first().click()
  await p.fill('#find','Closest balance')
  await p.click('[data-slug="closest-balance"]')
  await p.waitForSelector('#language')
 }
 await open()
 const result=p.locator('#runResult')
 const execute=async(button)=>{
  await p.click(button)
  await p.waitForSelector(button+':enabled',{timeout:40000})
  const text=await result.innerText()
  console.log(text.slice(0,280))
  return text
 }
 await p.fill('#stdin','4 5')
 for(const name of ['Python','C','C++','Java','JavaScript']){
  console.log(name)
  await p.selectOption('#language',name)
  assert.match(await execute('#runCode'),/Output\s+9/)
 }
 await p.selectOption('#language','C')
 await p.fill('[name=source]','bad syntax')
 assert.match(await execute('#runCode'),/Compilation failed/)
 await p.selectOption('#language','Python')
 assert.match(await execute('#testCode'),/Failed/)
 const grade=async expected=>{
  await p.click('#submitCode')
  await p.locator('#judgement').filter({hasText:expected}).waitFor({timeout:150000})
  console.log(await p.locator('#judgement').innerText())
 }
 await grade('Wrong answer')
 const code=`a=sorted(map(int,input().split()))
l,r=0,len(a)-1
best=201
while l<r:
    s=a[l]+a[r]
    best=min(best,abs(s))
    if s<0: l+=1
    else: r-=1
print(-1 if best==201 else best)`

 await p.fill('[name=source]',code)
 assert.match(await execute('#testCode'),/3 \/ 3/)
 await grade('Accepted')
 await p.getByText('Save progress',{exact:true}).click()
 await p.getByText('Progress saved',{exact:true}).waitFor()
 await p.reload()
 await open()
 assert.equal(await p.inputValue('[name=source]'),code)
 assert.match(await p.locator('#judgement').innerText(),/Accepted/)
 for(const width of [1440,390]){
  await p.setViewportSize({width,height:850})
  const bounds=await p.locator('.lab form').boundingBox()
  console.log(width,bounds)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 }
}finally{await browser?.close();app.kill()}
