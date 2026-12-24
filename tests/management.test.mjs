import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'

test('verified platform access and isolated learning records',async t=>{
 for(const key of Object.keys(process.env))if(/^(FIREBASE|SMTP_|APP_ORIGIN|DATABASE_URL|PGLITE_DIR)/.test(key))delete process.env[key]
 const email='admin@test.local'
 Object.assign(process.env,{DB:':memory:',PORT:'0',PRACTICE_JUDGE:'off',PLATFORM_ADMIN_EMAIL:email})
 const dir=mkdtempSync(join(tmpdir(),'cv-admin-'))
 if(process.env.TEST_POSTGRES==='yes'){
  process.env.PGLITE_DIR=join(dir,'pg')
  execFileSync(process.execPath,['scripts/migrate-postgres.mjs','--empty'])
 }
 const {server,db}=await import('../apps/api/server.mjs')
 t.after(async()=>{await new Promise(resolve=>server.close(resolve));db.close();rmSync(dir,{recursive:true})})
 if(!server.listening)await once(server,'listening')
 const origin='http://127.0.0.1:'+server.address().port
 function client(){
  let cookie='',workspace
  return async(path,body={},status=200)=>{
   const r=await fetch(origin+'/'+path,{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({workspace,...body})})
   const row=await r.json()
   assert.equal(r.status,status,path+JSON.stringify(row))
   if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
   if(row.o)workspace=row.o
   return row
  }
 }
 const admin=client(),student=client(),pass='test-only-pass'
 await admin('register',{email,pass,kind:'Personal'})
 const personal=await admin('state')
 await admin('directory',{},400)
 db.prepare('UPDATE users SET verified=? WHERE email=?').run(Date.now(),email)
 assert.equal((await admin('state')).platform,true)
 await admin('provision',{kind:'Institute',org:'First'})
 const first=await admin('state')
 const {code}=await admin('invite',{role:'Student'})
 await student('register',{email:'student@test.local',pass,invite:code})
 await student('state')
 await student('directory',{},400)
 await student('manage',{id:first.o},400)
 await student('engagement',{},400)
 await admin('question',{title:'One?',choices:['1','2','3','4'],key:0})
 const q=(await admin('state')).questions[0].id
 await admin('publish',{title:'Quiz',minutes:5,ids:[q],passMark:110},400)
 await admin('publish',{title:'Quiz',minutes:5,ids:[q],passMark:60,sections:['Math'],shuffle:true})
 const id=(await student('state')).exams[0].id
 await student('monitor',{id},400)
 await student('admissions',{id,paused:true},400)
 await admin('admissions',{id,paused:true})
 await student('start',{id},400)
 await admin('admissions',{id,paused:false})
 const started=await student('start',{id})
 assert.equal(started.questions[0].section,'Math')
 assert.equal(started.questions[0].key,undefined)
 await admin('admissions',{id,paused:true})
 assert.deepEqual((await student('start',{id})).questions,started.questions)
 await student('save',{id,q,value:0})
 assert.equal((await admin('monitor',{id})).students[0].answered,1)
 await student('submit',{id})
 assert.equal((await admin('monitor',{id})).students[0].score,1)
 const [record]=await admin('engagement')
 assert.equal(record.average,100)
 assert.ok(record.last)
 await admin('provision',{kind:'Tutor',org:'Second'})
 await admin('state')
 await admin('monitor',{id},400)
 assert.deepEqual(await admin('engagement'),[])
 assert.equal((await admin('directory')).length,2)
 await admin('manage',{id:personal.o},400)
 await admin('manage',{id:first.o})
 assert.equal((await admin('state')).o,first.o)
 if(process.env.COLLEGE_JUDGE==='local'){
  const college=client(),trainer=client(),outsider=client()
  const invite=async (owner,role,account,name)=>{
   const {code}=await owner('invite',{role})
   await account('register',{email:name+'@test.local',pass,invite:code})
   await account('state')
  }
  await invite(admin,'Administrator',college,'principal')
  await invite(college,'Trainer',trainer,'faculty')
  await college('directory',{},400)
  await college('provision',{org:'Forbidden',kind:'Institute'},400)
  await admin('manage',{id:(await admin('directory')).find(x=>x.name==='Second').id})
  await admin('state')
  await invite(admin,'Student',outsider,'outsider')
  await admin('manage',{id:first.o})
  await admin('state')
  const source='print(int(input())*2)'
  const tests=[{input:'21',output:'42',sample:true},{input:'-312',output:'-624'}]
  const problem={language:'Python',title:'Double',prompt:'Double an integer',starter:'',tests}
  await trainer('challenge',{...problem,opens:Date.now()+3600000})
  await student('task',{id:(await trainer('state')).tasks[0].id},400)
  await trainer('challenge',problem)
  const taskId=(await trainer('state')).tasks[0].id
  assert.equal((await college('task',{id:taskId})).task.examples.length,2)
  assert.ok(!JSON.stringify(await student('task',{id:taskId})).includes('-312'))
  await outsider('task',{id:taskId},400)
  await outsider('trial',{id:taskId,mode:'samples',source},400)
  await student('trial',{mode:'verify',source,tests},400)
  const run=await student('trial',{id:taskId,mode:'samples',source})
  assert.equal(run.results.length,1)
  assert.equal(run.results[0].passed,true)
  await student('turnin',{id:taskId,revision:0,source:'print(42)'})
  let verdict
  for(let i=0;i<45;i++){
   await new Promise(resolve=>setTimeout(resolve,1000))
   verdict=(await student('task',{id:taskId})).verdict
   if(verdict?.state==='complete')break
  }
  assert.equal(verdict.passed,1)
  assert.equal(verdict.total,2)
  assert.equal((await admin('directory')).find(x=>x.id===first.o).submitted,1)
 }
 if(process.env.ADMIN_BROWSER){
  const {chromium}=createRequire(import.meta.url)(process.env.ADMIN_BROWSER)
  const browser=await chromium.launch({channel:'chrome'})
  try{
   const p=await browser.newPage()
   p.setDefaultTimeout(5000)
   p.on('pageerror',e=>console.error(e.message))
   await p.goto(origin)
   await p.click('#signin')
   await p.fill('[name=email]',email)
   await p.fill('[name=pass]',pass)
   await p.click('form .primary')
   await p.click('#addOrg')
   await p.fill('#provision [name=org]','Third')
   await p.click('#provision .primary')
   await p.waitForSelector('#code',{state:'attached'})
   await p.click('nav button:text-is("Platform")')
   await p.click('[data-page=Engagement][data-id="'+first.o+'"]')
   await p.waitForSelector('td:text-is("100%")')
   await p.click('nav button:text-is("Publish")')
   await p.fill('#builder [name=title]','Placement round')
   await p.fill('[name=section]','Reasoning')
   await p.fill('[name=passMark]','70')
   await p.check('.examBank input')
   await p.click('#preview')
   await p.waitForSelector('#paper h3:text-is("Reasoning")')
   await p.click('#builder [type=submit]')
   await p.waitForSelector('strong:text-is("Placement round")')
   await p.click('nav button:text-is("Publish")')
   await p.click('#watch')
   await p.waitForSelector('#roster td:text-is("Not started")')
   const s=await browser.newPage()
   s.setDefaultTimeout(5000)
   s.on('dialog',d=>d.accept())
   await s.goto(origin)
   await s.click('#signin')
   await s.fill('[name=email]','student@test.local')
   await s.fill('[name=pass]',pass)
   await s.click('form .primary')
   await s.click('button:text-is("Start")')
   await s.waitForSelector('#examMap span:text-is("Reasoning")')
   await s.check('input[type=radio][value="0"]')
   await s.waitForSelector('#saved:text-is("Saved")')
   await s.click('#submit')
   await s.waitForSelector('#csv')
   await p.click('#reloadExam')
   await p.waitForSelector('#roster td:has-text("Passed")')
   if(process.env.COLLEGE_JUDGE==='local'){
    const teacher=await browser.newPage()
    teacher.setDefaultTimeout(20000)
    await teacher.goto(origin)
    await teacher.click('#signin')
    await teacher.fill('[name=email]','faculty@test.local')
    await teacher.fill('[name=pass]',pass)
    await teacher.click('form .primary')
    await teacher.click('nav button:text-is("Coding")')
    await teacher.click('#newTask')
    await teacher.click('#sample')
    await teacher.waitForSelector('#cases fieldset:nth-child(3)')
    await teacher.click('#verifyProgram')
    await teacher.waitForSelector('#verification .caseResult:nth-child(3):has-text("Passed")',{timeout:60000})
    await teacher.click('.taskBuilder .primary')
    await teacher.waitForSelector('[data-task]')
    await s.click('nav button:text-is("Coding")')
    await s.locator('.row:has-text("Net change") [data-task]').click()
    assert.equal(await s.locator('article details').count(),1)
    await s.fill('textarea.editor','print(sum(map(int,input().split())))')
    await s.click('#sampleRun')
    await s.waitForSelector('#programResult:has-text("Passed")',{timeout:30000})
    await s.click('#turnin')
    await s.waitForSelector('#work [role=status]:has-text("Accepted")',{timeout:90000})
   }
   await s.click('nav button:text-is("Practice")')
   await s.fill('#find','Solo badges')
   await s.click('[data-slug]:has-text("Solo badges")')
   const editor=s.locator('textarea.editor')
   await s.selectOption('#language','Python')
   await editor.fill('for x in range(3):')
   await editor.press('Enter')
   await editor.pressSequentially('print(x)')
   const python='for x in range(3):\n    print(x)'
   assert.equal(await editor.inputValue(),python)
   await s.waitForSelector('.syntaxView .keyword:text-is("for")')
   assert.equal(await s.locator('.syntaxView pre').textContent(),python)
   const offset=await s.evaluate(()=>{
    const rect=q=>document.querySelector(q).getBoundingClientRect()
    return Math.abs(rect('.syntaxView pre').x-rect('textarea.editor').x)+Math.abs(rect('.syntaxView pre').y-rect('textarea.editor').y)
   })
   assert.ok(offset<1,'highlight layer offset '+offset)
   for(const lang of ['JavaScript','C','C++','Java']){
    await s.selectOption('#language',lang)
    await editor.fill('if (n > 3) return 0; // example')
    await s.waitForSelector('.syntaxView .keyword:text-is("return")')
    await s.waitForSelector('.syntaxView .comment')
   }
   await s.selectOption('#language','Python')
   assert.equal(await editor.inputValue(),python)
   await p.setViewportSize({width:390,height:844})
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }finally{await browser.close()}
 }
})
