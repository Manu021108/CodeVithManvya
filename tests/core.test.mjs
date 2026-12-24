import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {readFileSync} from 'node:fs'
import {judgeClient,processNext} from '../apps/execution-orchestrator/adapter.mjs'
test('upgrade preserves existing questions and attempts',()=>{
 const db=new DatabaseSync(':memory:')
 db.exec(readFileSync('packages/database/001.sql','utf8'))
 db.exec(`INSERT INTO users VALUES(1,'old@test.local','unused');
 INSERT INTO org VALUES(1,'Example');
 INSERT INTO questions VALUES(1,1,'Original','["A","B","C","D"]',1);
 INSERT INTO exams VALUES(1,1,'Original test',30,'[1]');
 INSERT INTO attempts VALUES(1,1,1,'{"1":1}',1);`)
 db.exec(readFileSync('packages/database/002.sql','utf8'))
 assert.equal(db.prepare('SELECT score FROM attempts').get().score,1)
 assert.equal(db.prepare('SELECT title FROM questions').get().title,'Original')
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
 db.close()
})
test('upgrade preserves legacy sessions and invitations with separate references',()=>{
 const db=new DatabaseSync(':memory:')
 for(const n of [1,2,3,4])db.exec(readFileSync('packages/database/00'+n+'.sql','utf8'))
 db.exec(`INSERT INTO users VALUES(1,'legacy@test.local','unused');
 INSERT INTO org VALUES(1,'Legacy');
 INSERT INTO member(o,u,role) VALUES(1,1,'Owner');
 INSERT INTO sessions VALUES('session',1,1,123);
 INSERT INTO invites VALUES('invite',1,'Student',123);`)
 db.exec(readFileSync('packages/database/005.sql','utf8'))
 for(const [table,token] of [['sessions','session'],['invites','invite']]){
  const row=db.prepare('SELECT * FROM '+table).get()
  assert.equal(row.token,token)
  assert.match(row.ref,/^[a-f0-9]{32}$/)
 }
 db.close()
})
test('organization, permissions, assessment and recovery',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'cv-')),DB=join(dir,'test.sqlite')
 let shared
 if(process.env.TEST_POSTGRES==='yes'){
  delete process.env.DATABASE_URL
  Object.assign(process.env,{PRACTICE_JUDGE:'local',PGLITE_DIR:join(dir,'pg'),PORT:'3189',ENABLE_JUDGING:'yes'})
  execFileSync(process.execPath,['scripts/migrate-postgres.mjs','--empty'])
  const app=await import('../apps/api/server.mjs')
  shared=app.db
  t.after(async()=>{await new Promise(resolve=>app.server.close(resolve));shared.close();rmSync(dir,{recursive:true})})
  if(!app.server.listening)await once(app.server,'listening')
 }else{
 const child=spawn(process.execPath,['apps/api/server.mjs'],{env:{...process.env,PORT:'3189',DB,ENABLE_JUDGING:'yes'}})
 child.stderr.pipe(process.stderr)
 t.after(async()=>{if(child.exitCode===null){child.kill();await once(child,'exit')}rmSync(dir,{recursive:true})})
 await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Server startup failed')})])
 }
 const origin='http://127.0.0.1:3189'
 for(const asset of ['/','/style.css','/app.js','/coding.js']){
  const r=await fetch(origin+asset)
  assert.equal(r.status,200)
  assert.ok((await r.text()).length>100)
 }
 function client(email){
  let cookie='',workspace
  return async(path,body={},status=200)=>{
   const r=await fetch(origin+'/'+path,{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({workspace,email:email+'@test.local',pass:'test-only-pass',...body})})
   const data=await r.json()
   assert.equal(r.status,status,path+JSON.stringify(data))
   if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
   if(data.o)workspace=data.o
   return data
  }
 }
 const a=client('owner'),b=client('other'),s=client('student'),f=client('trainer')
 for(const c of [a,b]){await c('register',{org:'Test'});await c('state')}
 if(shared){
  const {submissions}=await import('../apps/execution-orchestrator/submissions.mjs')
  const id='closest-balance'
  const job=await a('practice-submit',{id,language:'Python',source:'print(1)'})
  assert.equal(job.state,'queued')
  assert.equal((await b('practice-status',{id})).latest,null)
  await submissions(shared).next('local',async()=>'Wrong answer')
  assert.equal((await a('practice-status',{id})).latest.verdict,'Wrong answer')
 }
 const invite=async role=>(await a('invite',{role})).code
 const code=await invite('Student')
 await s('register',{invite:code});await s('state')
 await t.test('private practice, workspace kinds and stale edits',async()=>{
  const solo=client('solo'),tutor=client('tutor')
  await solo('register',{kind:'Personal'})
  const identity=await solo('state')
  assert.equal(identity.role,'Student')
  assert.equal(identity.orgs[0].kind,'Personal')
  await solo('invite',{role:'Trainer'},400)
  await tutor('register',{kind:'Tutor',org:'Private tutor'})
  assert.equal((await tutor('state')).orgs[0].kind,'Tutor')
  const {items}=await solo('library')
  assert.equal(items.length,25)
  const id=items[0].id
  const edit={id,revision:0,source:'private source',notes:'private notes',star:true,stage:'Review'}
  await solo('study',edit)
  await solo('study',edit,400)
  assert.equal((await solo('exercise',{id})).notes,edit.notes)
  assert.equal((await tutor('exercise',{id})).source,'')
  await solo('join',{invite:await invite('Student')})
  await solo('state')
  assert.equal((await solo('library')).history.length,0)
  await solo('switch',{id:identity.o});await solo('state')
  assert.equal((await solo('library')).history[0].stage,'Review')
 })
 await b('join',{invite:code},400)
 await f('register',{invite:await invite('Trainer')});await f('state')
 await f('invite',{role:'Trainer'},400)
 await t.test('only the issuing organization owner can revoke pending invites',async()=>{
  const issued=await a('invite',{role:'Trainer'})
  const list=await a('invitations')
  assert.deepEqual(Object.keys(list[0]).sort(),['expires','ref','role'])
  assert.equal(list[0].ref,issued.ref)
  assert.deepEqual(await b('invitations'),[])
  await f('invitations',{},400)
  for(const c of [b,f,s])await c('revoke-invite',{ref:issued.ref},400)
  await a('revoke-invite',{ref:issued.ref})
  await a('revoke-invite',{ref:issued.ref},400)
  await b('join',{invite:issued.code},400)
  assert.deepEqual(await a('invitations'),[])
 })
 await t.test('session revocation is account scoped and preserves the caller',async()=>{
  const second=client('student')
  await second('login');await second('state')
  const [current,other]=await s('sessions')
  assert.equal(current.current,1)
  assert.equal(other.current,0)
  assert.equal(other.token,undefined)
  await a('revoke-session',{ref:other.ref},400)
  await s('revoke-session',{ref:current.ref},400)
  await s('revoke-session',{ref:other.ref})
  await second('state',{},401)
  assert.equal((await s('sessions')).length,1)
 })
 const q={title:'Index of the first array element in JS?',choices:['0','1','2','3'],key:0}
 await f('question',q);await s('question',q,400)
 const exam={title:'Arrays',minutes:1,ids:[1]}
 await b('publish',exam,400);await a('publish',exam)
 assert.equal((await b('state')).exams.length,0)
 await b('switch',{id:1},400)
 await b('join',{invite:await invite('Student')});await b('state')
 await b('publish',exam,400)
 await b('switch',{id:2});await b('state')
 await b('start',{id:1},400)
 await b('switch',{id:1});await b('state')
 await b('start',{id:1})
 const db=shared??new DatabaseSync(DB)
 db.exec('UPDATE attempts SET deadline=1');if(!shared)db.close()
 assert.equal((await b('save',{id:1,q:1,value:0})).score,0)
 assert.equal((await s('state')).questions.length,0)
 const x=await s('start',{id:1})
 assert.equal(x.questions[0].key,undefined)
 await s('save',{id:1,q:1,value:0})
 await s('logout');await s('state',{},401);await s('login');await s('state')
 assert.equal((await s('start',{id:1})).answers[1],0)
 assert.equal((await s('submit',{id:1})).score,1)
 assert.equal((await s('save',{id:1,q:1,value:3})).score,1)
 assert.equal((await s('state')).results.length,1)
 assert.equal((await a('state')).results.length,2)
 assert.equal((await a('state')).breakdown[0].average,50)
 assert.equal((await s('state')).breakdown[0].average,100)
 await t.test('scheduled exams and pinned revisions',async()=>{
  await f('question',{...q,previous:1,key:2})
  await f('question',{...q,previous:1},400)
  assert.deepEqual((await f('state')).questions.map(q=>q.id),[2])
  await f('publish',{...exam,opens:Date.now()+90000,closes:Date.now()+10000},400)
  await f('publish',{...exam,opens:Date.now()+90000})
  await s('start',{id:2},400)
  await f('publish',{...exam,closes:Date.now()+25000})
  const started=await s('start',{id:3})
  assert.ok(started.left>0&&started.left<=25000)
  await s('save',{id:3,q:1,value:0})
  assert.equal((await s('submit',{id:3})).score,1)
 })
 await t.test('private drafts, conflicts, submission and manual grading',async()=>{
  const task={title:'Count',language:'Python',starter:'',prompt:'Count items',tests:[{input:'private-123',output:'3'}]}
  await s('challenge',task,400)
  await s('challenge-example',{},400)
  assert.equal((await f('challenge-example')).tests.length,3)
  task.reference='print(len(input().split("-")[-1]))'
  await f('challenge',{...task,reference:'x'.repeat(30001)},400)
  await f('challenge',task)
  const id=(await f('state')).tasks[0].id
  assert.equal((await f('task',{id})).reference.source,task.reference)
  assert.equal((await s('task',{id})).reference,undefined)
  assert.ok(!JSON.stringify(await s('state')).includes('reference'))
  const draft={id,source:'print(3)',revision:0}
  await s('draft',draft)
  await s('draft',draft,400)
  assert.equal((await s('task',{id})).solution.source,draft.source)
  assert.equal((await f('task',{id})).submissions.length,0)
  assert.equal((await b('task',{id})).solution,undefined)
  await b('switch',{id:2});await b('state')
  await b('task',{id},400)
  assert.equal((await b('state')).tasks.length,0)
  await s('turnin',{...draft,revision:1})
  assert.ok(!JSON.stringify(await s('task',{id})).includes('private-123'))
  const queue=shared??new DatabaseSync(DB)
  try{
   assert.throws(()=>judgeClient({JUDGE_URL:'https://judge.invalid'}))
   const requests=[]
   const judge=judgeClient({JUDGE_URL:'https://judge.invalid',EXECUTION_APPROVED:'yes',JUDGE_TOKEN:'test',JUDGE_LANGUAGES:'{"Python":71}'},async(url,opts)=>{
    requests.push({url,opts})
    return Response.json(opts.body?{token:'test-id'}:{status_id:3})
   })
   await processNext(queue,async()=>{throw Error('simulated outage')})
   assert.equal(queue.prepare('SELECT state FROM jobs').get().state,'queued')
   queue.exec('UPDATE jobs SET updated=0')
   assert.equal(await processNext(queue,judge),true)
   assert.equal(await processNext(queue,judge),false)
   assert.equal(requests.length,2)
   assert.equal(await processNext(queue,judge,true),true)
   assert.equal(Buffer.from(JSON.parse(requests[2].opts.body).source_code,'base64').toString(),task.reference)
   assert.equal((await a('task',{id})).reference.passed,1)
   assert.equal((await s('task',{id})).reference,undefined)
   const body=JSON.parse(requests[0].opts.body)
   assert.equal(body.enable_network,false)
   assert.equal(Buffer.from(body.stdin,'base64').toString(),'private-123')
   assert.equal((await f('task',{id})).submissions[0].passed,1)
   assert.ok(!JSON.stringify(await s('task',{id})).includes('passed'))
  }finally{if(!shared)queue.close()}
  await s('draft',{...draft,revision:2},400)
  const [sub]=(await f('task',{id})).submissions
  assert.equal(sub.source,draft.source)
  const grade={id,student:sub.student,grade:85,feedback:'Add input handling'}
  await s('review',grade,400)
  await b('review',grade,400)
  await f('review',{...grade,grade:101},400)
  await f('review',grade)
  await a('review',grade,400)
  assert.equal((await s('task',{id})).solution.feedback,grade.feedback)
  assert.equal((await s('state')).tasks[0].grade,85)
 })
 await t.test('audience restriction covers listings, reports and direct attempts',async()=>{
  await b('switch',{id:1});await b('state')
  await f('publish',{...exam,students:[]},400)
  await f('publish',{...exam,students:[(await f('state')).u]},400)
  await f('publish',{...exam,students:[(await s('state')).u]})
  const restricted=(await f('state')).exams[0].id
  const denied=await b('state')
  assert.ok(!denied.exams.some(x=>x.id===restricted))
  assert.ok(!denied.breakdown.some(x=>x.id===restricted))
  await b('start',{id:restricted},400)
  assert.ok((await s('start',{id:restricted})).questions.length)
 })
 await t.test('owner suspension revokes sessions and is auditable',async()=>{
  const user=(await a('state')).members.find(x=>x.role==='Trainer').u
  await f('access',{user,suspended:true},400)
  await a('access',{user:(await a('state')).u,suspended:true},400)
  await a('access',{user,suspended:true})
  await f('state',{},401)
  await f('login',{},400)
  await a('access',{user,suspended:false})
  await f('state',{},401)
  await f('login');await f('state')
  await f('audit',{},400)
  assert.ok((await a('audit')).some(x=>x.event==='Suspended member #'+user))
 })
 await t.test('health, CSP, origin checks and invalid bodies',async()=>{
  const response=await fetch(origin+'/healthz')
  assert.equal((await response.json()).status,'ok')
  assert.match(response.headers.get('content-security-policy'),/frame-ancestors 'none'/)
  for(const [site,body] of [['https://other.invalid','{}'],[origin,'{'],[origin,'a'.repeat(200001)]]){
   const r=await fetch(origin+'/state',{method:'POST',headers:{origin:site,'content-type':'application/json'},body})
   assert.equal(r.status,400)
  }
 })
 await t.test('password rotation invalidates old password and other sessions',async()=>{
  const other=client('owner'),next='test-new-password!'
  await other('login')
  await a('password',{next,pass:'wrong-password'},400)
  await a('password',{next})
  await other('state',{},401)
  await other('login',{},400)
  await other('login',{pass:next})
  assert.equal((await a('state')).role,'Owner')
 })
 if(!shared)await t.test('online snapshot restores submissions without restoring credentials for sessions',()=>{
  const out=join(dir,'snapshot.sqlite'),restored=join(dir,'recovered.sqlite')
  const copy=(...args)=>execFileSync(process.execPath,['scripts/backup.mjs',...args],{stdio:'pipe'})
  copy('backup',DB,out)
  assert.throws(()=>copy('backup',DB,out))
  copy('restore',out,restored)
  const restoredDB=new DatabaseSync(restored,{readOnly:true})
  try{
   assert.equal(restoredDB.prepare('SELECT grade FROM solutions').get().grade,85)
   assert.equal(restoredDB.prepare('SELECT COUNT(*) AS n FROM sessions').get().n,0)
   assert.equal(restoredDB.prepare('SELECT COUNT(*) AS n FROM invites').get().n,0)
  }finally{restoredDB.close()}
 })
})
