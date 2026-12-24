import {startCollegeJudge,trial,validateTests} from '../execution-orchestrator/college.mjs'
import {rules,paper,roster} from './exams.mjs'
import {directory,engagement,isPlatformAdmin} from './management.mjs'
import {createServer} from 'node:http'
import {submissions,startJudge,localCase} from '../execution-orchestrator/submissions.mjs'
import {runPractice} from '../execution-orchestrator/practice.mjs'
import {catalog} from './catalog.mjs'
import {openDatabase} from '../api/database.mjs'
import {randomBytes} from 'node:crypto'
import {address,token as random,digest as hash,security,publicOrigin,notify,permissions,emailEnabled,mfaAvailable} from './security.mjs'
import {firebase,checkIdentity,validSession,removeIdentity,revokeIdentity} from './firebase.mjs'
import {readFileSync} from 'node:fs'
const db=openDatabase()
const one=(q,...a)=>db.prepare(q).get(...a), all=(q,...a)=>db.prepare(q).all(...a)
const run=(q,...a)=>db.prepare(q).run(...a).lastInsertRowid
const file=p=>readFileSync(new URL(p,import.meta.url))
if(process.env.NODE_ENV==='production')throw Error('Local evaluation only')
if(!db.postgres){
db.exec('PRAGMA foreign_keys=ON;PRAGMA busy_timeout=5000')
if(!one('PRAGMA user_version').user_version)db.exec('BEGIN;'+file('../../packages/database/001.sql')+'COMMIT;')
if(one('PRAGMA user_version').user_version===1)db.exec('BEGIN;'+file('../../packages/database/002.sql')+'COMMIT;')
if(one('PRAGMA user_version').user_version===2)db.exec('BEGIN;'+file('../../packages/database/003.sql')+'COMMIT;')
if(one('PRAGMA user_version').user_version===3)db.exec('BEGIN;'+file('../../packages/database/004.sql')+'COMMIT;')
if(one('PRAGMA user_version').user_version===4)db.exec('BEGIN;'+file('../../packages/database/005.sql')+'COMMIT;')
if(one('PRAGMA user_version').user_version===5)db.exec('BEGIN;'+file('../../packages/database/006.sql')+'COMMIT;')
if(one('PRAGMA user_version').user_version===6)db.exec('BEGIN;'+file('../../packages/database/007.sql')+'COMMIT;')
if(one('PRAGMA user_version').user_version===7)db.exec('BEGIN;'+file('../../packages/database/008.sql')+'COMMIT;')
}
try{
 if(one('PRAGMA user_version').user_version!==8)throw Error('Unsupported schema')
}catch(err){
 if(err.code!=='EADDRINUSE'||!process.env.PGLITE_DIR||process.env.DATABASE_URL)throw err
 // The embedded database permits a single owner. Never retry with a different data directory.
 const first=Number(process.env.PORT||3170)
 const count=process.env.PORT||process.env.CONTAINER_MODE==='1'?1:10
 const matches=await Promise.all(Array.from({length:count},async (_,i)=>{
  const url='http://127.0.0.1:'+(first+i)
  const opts={signal:AbortSignal.timeout(2000),redirect:'error'}
  try{
   const health=await fetch(url+'/healthz',opts)
   if(!health.ok||(await health.json()).status!=='ok')return
   const home=await fetch(url,opts)
   if(home.ok&&(await home.text()).includes('<title>CodeVthManvya</title>'))return url
  }catch{/* No healthy application on this port. */}
 }))
 const urls=matches.filter(Boolean)
 if(urls.length)console.log('Local database already in use. CodeVthManvya is running at '+urls.join(', '))
 else console.error('Another process has the local database open. Wait for startup or maintenance to finish, then try again.')
 process.exit(urls.length?0:1)
}
const backend=process.env.PRACTICE_JUDGE||'local'
if(!['local','remote','off'].includes(backend))throw Error('Unknown practice judge')
for(const sql of file('../../packages/database/practice-judge.sql').toString().split(';'))if(sql.trim())db.exec(sql)
db.exec('CREATE TABLE IF NOT EXISTS exam_settings(e BIGINT PRIMARY KEY REFERENCES exams(id) ON DELETE CASCADE, config TEXT NOT NULL)')
const queue=submissions(db)
const localCollege=process.env.COLLEGE_JUDGE==='local'&&process.env.CONTAINER_MODE!=='1'
const managed=!!process.env.PLATFORM_ADMIN_EMAIL&&!!(firebase||emailEnabled)
const judging=localCollege||process.env.ENABLE_JUDGING==='yes'
db.exec('CREATE TABLE IF NOT EXISTS coding_windows(task BIGINT PRIMARY KEY REFERENCES challenges(id) ON DELETE CASCADE, opens BIGINT, closes BIGINT)')
const sec=security({db,one,run,all})
const issuer=firebase?.projectId||'local'
const config=one('SELECT * FROM identity_config WHERE singleton=1')
if(config?.project&&config.project!==firebase?.projectId)throw Error('Restore the configured Firebase project. Refusing an identity downgrade.')
if(config?.mail_required&&!emailEnabled&&!firebase)throw Error('Restore SMTP before continuing.')
if(!mfaAvailable&&one('SELECT 1 FROM users WHERE mfa IS NOT NULL'))throw Error('Restore MFA_KEY before starting.')
if(!config||firebase||emailEnabled)run('INSERT INTO identity_config VALUES(1,?,?) ON CONFLICT(singleton) DO UPDATE SET project=excluded.project,mail_required=excluded.mail_required',firebase?.projectId??null,+emailEnabled)
const cookieName=publicOrigin?'__Host-cv':'cv'
function cookie(t,seconds){
 return cookieName+'='+t+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+seconds+(publicOrigin?'; Secure':'')
}
async function cleanup(){
 if(firebase){
  for(const row of all("SELECT subject FROM federated JOIN users ON id=u WHERE deleting<=? AND provider=?",Date.now(),issuer)){
   await removeIdentity(row.subject)
   run('DELETE FROM federated WHERE subject=? AND provider=?',row.subject,issuer)
  }
 }
 sec.purge()
}
const clean=()=>cleanup().catch(()=>console.error('Account cleanup needs attention'))
clean();setInterval(clean,3600000).unref()
function check(ok,msg='Access denied'){if(!ok)throw new Error(msg)}
function str(x,n=160){check(typeof x==='string'&&x.trim()&&x.length<=n,'Check required fields and length');return x.trim()}
const container=process.env.CONTAINER_MODE==='1'
const preferred=Number(process.env.PORT||3170)
const lastPort=container||process.env.PORT?preferred:preferred+9
let port=preferred,host
function api(action,b,token,res,auth,agent=''){
 const now=Date.now(), sid=hash(token)
 const priorSession=one('SELECT u,auth_time,expires FROM sessions WHERE token=?',sid)
 function session(u,o){
  const t=random(),old=priorSession?.u===u&&!['register','login','firebase-login','password'].includes(action)?priorSession:null
  const expires=old?.expires??now+28800000
  run('DELETE FROM sessions WHERE expires<=? OR seen<=? OR token=?',now,now-1800000,sid)
  const browser=['Edg','Firefox','Chrome','Safari'].find(name=>agent.includes(name+'/'))||'Unknown browser'
  run('INSERT INTO sessions(token,u,o,expires,ref,browser,seen,issuer,auth_time) VALUES(?,?,?,?,?,?,?,?,?)',hash(t),u,o,expires,randomBytes(16).toString('hex'),browser==='Edg'?'Edge':browser,now,issuer,auth?.identity?.time??old?.auth_time??Math.floor(now/1000))
  res.setHeader('Set-Cookie',cookie(t,Math.ceil((expires-now)/1000)))
  return {}
 }
 function join(u){
  if(b.invite){
   const i=one('SELECT * FROM invites WHERE token=? AND expires>?',hash(str(b.invite)),now)
   const recipient=one('SELECT email,verified FROM users WHERE id=?',u)
   check(i&&['Student','Trainer','Administrator'].includes(i.role)&&(!i.recipient||i.recipient===recipient.email&&recipient.verified)&&(!(emailEnabled||firebase)||i.recipient),'Invalid, expired or mismatched invitation')
   sec.record(u,'Accepted '+i.role+' invitation',i.o)
   check(!one('SELECT 1 FROM member WHERE o=? AND u=?',i.o,u),'Already a member')
   run('INSERT INTO member(o,u,role) VALUES(?,?,?)',i.o,u,i.role)
   run('DELETE FROM invites WHERE token=?',i.token)
   return i.o
  }
  const kind=b.kind??(managed?'Personal':'Institute')
  check(!managed||kind==='Personal'||action==='provision','Ask your platform administrator for an institution invitation.')
  check(['Personal','Tutor','Institute'].includes(kind))
  const o=run('INSERT INTO org(name,kind) VALUES(?,?)',kind==='Personal'?'My practice':str(b.org,60),kind)
  run('INSERT INTO member(o,u,role) VALUES(?,?,?)',o,u,kind==='Personal'?'Student':'Owner')
  return o
 }
 if(auth){
  if(action==='firebase-login'){
   const {user,identity,linked}=auth
   const {email,uid}=identity
   let u=user?.id,o
   if(!user){
    check(!one('SELECT 1 FROM users WHERE email=?',email))
    u=run('INSERT INTO users(email,pass,verified) VALUES(?,?,?)',email,random(),now)
    o=join(u)
   }else{
    const current=one('SELECT * FROM users WHERE id=? AND pass=? AND deleting IS NULL',u,user.pass)
    check(current)
    sec.factor(current,b.factor)
    o=b.invite?join(u):one("SELECT o FROM member JOIN org ON id=o WHERE u=? AND suspended=0 ORDER BY CASE WHEN kind='Personal' THEN 1 ELSE 0 END,o LIMIT 1",u)?.o
    if(isPlatformAdmin(current)&&!b.invite)o=one("SELECT o FROM member JOIN org ON id=o WHERE u=? AND suspended=0 AND kind='Personal' LIMIT 1",u)?.o||o
    check(o,'Account access suspended')
   }
   if(!linked){
    run('INSERT INTO federated VALUES(?,?,?)',issuer,uid,u)
    run('UPDATE users SET pass=?,verified=? WHERE id=?',random(),now,u)
    run('DELETE FROM sessions WHERE u=?',u)
    run('DELETE FROM proofs WHERE email=?',email)
   }
   sec.record(u,'Firebase sign-in',o)
   return session(u,o)
  }
  if(action==='register'){
   const {email,encoded}=auth
   if(emailEnabled)sec.consume(email,'verify',b.proof)
   const u=run('INSERT INTO users(email,pass,verified) VALUES(?,?,?)',email,encoded,emailEnabled?now:null)
   const o=join(u)
   sec.record(u,'Registered',o)
   return session(u,o)
  }
  return sec.authorize(action,b,auth,sid,session)
 }
 const me=one('SELECT u,o,role,email,verified,CAST(mfa IS NOT NULL AS INTEGER) AS "hasMfa" FROM sessions JOIN member USING(u,o) JOIN users ON users.id=u WHERE token=? AND issuer=? AND expires>? AND seen>? AND suspended=0 AND deleting IS NULL AND (?=1 OR verified IS NOT NULL)',sid,issuer,now,now-1800000,+(!emailEnabled&&!firebase))
 if(!me){res.statusCode=401;return {error:'Please sign in'}}
 me.platform=isPlatformAdmin(me)
 if(me.role==='Platform')check(me.platform)
 if(me.platform&&me.role!=='Owner'&&one("SELECT 1 FROM org WHERE id=? AND kind IN ('Institute','Tutor','Batch')",me.o)){
  me.role='Administrator'
 }
 const {o,u,role}=me
 check(Object.hasOwn(permissions,role))
 const can=p=>permissions[role].includes(p)||(me.platform&&role==='Administrator'&&['admins','batch'].includes(p)),staff=can('author')
 run('UPDATE sessions SET seen=? WHERE token=?',now,sid)
 const log=event=>run('INSERT INTO audit VALUES(?,?,?,?)',o,u,event,now)
 if(action==='logout'||action==='signout'){
  if(action==='logout')run('DELETE FROM sessions WHERE u=?',u)
  else run('DELETE FROM sessions WHERE token=?',sid)
  res.setHeader('Set-Cookie',cookie('',0))
  sec.record(u,action==='logout'?'Signed out all devices':'Signed out',o)
  return {}
 }
 if(action==='join'){check(b.workspace===o&&b.invite);return session(u,join(u))}
 if(action==='switch'){
  check(b.workspace===o&&one('SELECT 1 FROM member WHERE u=? AND o=? AND suspended=0',u,b.id))
  return session(u,b.id)
 }
 check(b.workspace===o||action==='state','Workspace changed. Reload.')
 if(action==='directory'){
  check(me.platform)
  return directory(all)
 }
 if(action==='provision'){
  check(!b.invite&&me.platform&&['Institute','Tutor'].includes(b.kind))
  const name=str(b.org,60)
  check(!one('SELECT id FROM org WHERE lower(name)=lower(?) AND kind=?',name,b.kind),'This workspace name is already in use')
  const id=join(u)
  run('INSERT INTO audit VALUES(?,?,?,?)',id,u,'Created workspace',now)
  const result=session(u,id)
  if(b.recipient){
   check(firebase||emailEnabled,'Verified email is required for administrator invitations')
   const recipient=address(b.recipient)
   check(recipient!==me.email,'Use the college administrator email')
   const code=random(),ref=randomBytes(16).toString('hex')
   run('INSERT INTO invites(token,o,role,expires,ref,recipient) VALUES(?,?,?,?,?,?)',hash(code),id,'Administrator',now+86400000,ref,recipient)
   run('INSERT INTO audit VALUES(?,?,?,?)',id,u,'Invited college administrator',now)
   return {code,recipient,ref}
  }
  return result
 }
 if(action==='manage'){
  check(me.platform&&Number.isInteger(b.id)&&one("SELECT id FROM org WHERE id=? AND kind IN ('Institute','Tutor','Batch')",b.id))
  run("INSERT INTO member(o,u,role) VALUES(?,?,'Platform') ON CONFLICT(o,u) DO NOTHING",b.id,u)
  check(one('SELECT 1 FROM member WHERE o=? AND u=? AND suspended=0',b.id,u))
  run('INSERT INTO audit VALUES(?,?,?,?)',b.id,u,'Opened platform console',now)
  return session(u,b.id)
 }
 if(action==='engagement'){
  check(staff)
  return engagement(all,o)
 }
 if(action==='mfa-confirm')return sec.activate(u,o,sid,b,session)
 if(action==='transfer'){
  check(role==='Owner')
  check(can('admins')&&Number.isInteger(b.user)&&b.user!==u)
  check(one("SELECT 1 FROM member WHERE o=? AND u=? AND role='Administrator' AND suspended=0",o,b.user),'Select an active administrator')
  check(one('SELECT 1 FROM sessions WHERE token=? AND auth_time>?',sid,Math.floor(now/1000)-300),'Sign in again before transferring ownership')
  run("UPDATE member SET role='Owner' WHERE o=? AND u=?",o,b.user)
  run("UPDATE member SET role='Administrator' WHERE o=? AND u=?",o,u)
  run('DELETE FROM sessions WHERE o=? AND u=?',o,b.user)
  run("DELETE FROM invites WHERE o=? AND role='Administrator'",o)
  log('Transferred ownership to member #'+b.user)
  return session(u,o)
 }
 if(action==='security-events')return all('SELECT event,stamp FROM security_events WHERE u=? ORDER BY id DESC LIMIT 30',u)
 if(action==='batch'){
  check(can('batch')&&one("SELECT 1 FROM org WHERE id=? AND kind IN ('Tutor','Institute')",o))
  const child=run("INSERT INTO org(name,kind,parent) VALUES(?,'Batch',?)",str(b.name,60),o)
  run("INSERT INTO member(o,u,role) VALUES(?,?,'Owner')",child,u)
  log('Created batch #'+child)
  return session(u,child)
 }
 if(action==='library'){
  return {items:catalog.map(({solve,oracle,...item})=>item),history:all('SELECT slug,star,stage,updated FROM practice WHERE o=? AND u=?',o,u)}
 }
 if(action==='practice-submit'){
  check(backend==='remote'?!!process.env.DATABASE_URL:backend==='local'&&!container,'Practice judge unavailable. Check the configured backend.')
  sec.throttle('practice-submit',String(u),6,60000)
  return queue.submit(o,u,b,backend)
 }
 if(action==='practice-status'){
  check(typeof b.id==='string'&&b.id.length<=100)
  return {latest:queue.status(o,u,b.id)}
 }
 if(action==='practice-run'){
  check(!container,'Run the app with npm start and Docker Desktop for practice compilation.')
  sec.throttle('practice-run',String(u),20,60000)
  return {run:true}
 }
 if(action==='exercise'||action==='study'){
  check(catalog.some(x=>x.id===b.id))
  const previous=one('SELECT * FROM practice WHERE o=? AND u=? AND slug=?',o,u,b.id)
  if(action==='exercise')return {...(previous||{source:'',notes:'',star:0,stage:'New',revision:0}),latest:queue.status(o,u,b.id),judge:container&&backend==='local'?'off':backend}
  check((previous?.revision??0)===b.revision,'Newer draft exists. Copy your edits before reopening.')
  check(typeof b.source==='string'&&b.source.length<=24000&&typeof b.notes==='string'&&b.notes.length<=3000)
  check(['Studying','Review','Practised'].includes(b.stage)&&typeof b.star==='boolean')
  run(`INSERT INTO practice VALUES(?,?,?,?,?,?,?,?,?)
   ON CONFLICT(o,u,slug) DO UPDATE SET source=excluded.source,notes=excluded.notes,star=excluded.star,stage=excluded.stage,revision=excluded.revision,updated=excluded.updated`,
   o,u,b.id,b.source,b.notes,+b.star,b.stage,b.revision+1,now)
  return {revision:b.revision+1}
 }
 if(action==='sessions'){
  return all('SELECT ref,browser,name,expires,CAST(token=? AS INTEGER) AS current FROM sessions JOIN org ON org.id=o WHERE u=? AND expires>? AND seen>? AND issuer=? ORDER BY current DESC,expires DESC',sid,u,now,now-1800000,issuer)
 }
 if(action==='revoke-session'){
  const result=db.prepare('DELETE FROM sessions WHERE u=? AND ref=? AND token<>? AND expires>?').run(u,str(b.ref,32),sid,now)
  check(result.changes===1,'Session unavailable. Refresh the list.')
  return {}
 }
 if(action==='invitations'){
  check(can('members'))
  return all('SELECT ref,role,expires'+(managed?',recipient':'')+' FROM invites WHERE o=? AND expires>? AND (?=1 OR role<>?) ORDER BY expires DESC',o,now,+can('admins'),'Administrator')
 }
 if(action==='revoke-invite'){
  check(can('members'))
  const result=db.prepare('DELETE FROM invites WHERE o=? AND ref=? AND expires>? AND (?=1 OR role<>?)').run(o,str(b.ref,32),now,+can('admins'),'Administrator')
  check(result.changes===1,'Invitation unavailable. Refresh the list.')
  log('Revoked invitation '+b.ref.slice(0,8))
  return {}
 }
 if(action==='access'){
  check(can('members')&&(can('admins')||one("SELECT 1 FROM member WHERE u=? AND o=? AND role IN ('Trainer','Student')",b.user,o))&&Number.isInteger(b.user)&&typeof b.suspended==='boolean')
  const changed=db.prepare("UPDATE member SET suspended=? WHERE u=? AND o=? AND role NOT IN ('Owner','Platform') AND suspended!=?").run(+b.suspended,b.user,o,+b.suspended)
  check(changed.changes)
  run('DELETE FROM sessions WHERE o=? AND u=?',o,b.user)
  log((b.suspended?'Suspended':'Restored')+' member #'+b.user)
  return {}
 }
 if(action==='audit'){
  check(can('audit'))
  return all('SELECT email,event,stamp FROM audit JOIN users ON users.id=u WHERE o=? ORDER BY stamp DESC LIMIT 100',o)
 }
 if(action==='invite-students'){
  check(can('members')&&(firebase||emailEnabled))
  check(Array.isArray(b.emails)&&b.emails.length&&b.emails.length<=100,'Enter 1 to 100 student emails.')
  const recipients=new Set(b.emails.map(value=>address(value)))
  const roster=new Set(all('SELECT email FROM member JOIN users ON users.id=member.u WHERE member.o=?',o).map(row=>row.email))
  const invitations=[]
  for(const recipient of recipients){
   if(roster.has(recipient)){invitations.push({recipient,existing:true});continue}
   const code=random(),ref=randomBytes(16).toString('hex')
   run('INSERT INTO invites(token,o,role,expires,ref,recipient) VALUES(?,?,?,?,?,?)',hash(code),o,'Student',now+86400000,ref,recipient)
   invitations.push({recipient,code,ref})
  }
  log('Created '+invitations.filter(x=>x.code).length+' student invitations')
  return invitations
 }
 if(action==='invite'){
  check(can('members')&&(['Trainer','Student'].includes(b.role)||can('admins')&&b.role==='Administrator'))
  const recipient=(emailEnabled||firebase)?address(b.recipient):null
  const code=random()
  const ref=randomBytes(16).toString('hex')
  run('INSERT INTO invites(token,o,role,expires,ref,recipient) VALUES(?,?,?,?,?,?)',hash(code),o,b.role,now+86400000,ref,recipient)
  log('Invited '+b.role)
  return {code,ref}
 }
 if(action==='question'){
  check(staff&&Array.isArray(b.choices)&&b.choices.length===4&&[0,1,2,3].includes(b.key))
  const choices=b.choices.map(x=>str(x))
  check(new Set(choices).size===4,'Enter four different options')
  const previous=b.previous??null
  if(previous!==null)check(Number.isInteger(previous)&&one('SELECT id FROM questions WHERE id=? AND o=? AND NOT EXISTS(SELECT 1 FROM questions WHERE previous=?)',previous,o,previous),'Refresh to edit the latest version')
  run('INSERT INTO questions(o,title,choices,key,previous) VALUES(?,?,?,?,?)',o,str(b.title,600),JSON.stringify(choices),b.key,previous)
  log('Created question');return {}
 }
 const question=id=>one('SELECT * FROM questions WHERE o=? AND id=?',o,id)
 if(action==='publish'){
  check(can('publish')&&Number.isInteger(b.minutes)&&b.minutes>=1&&b.minutes<=180)
  check(Array.isArray(b.ids)&&b.ids.length>0&&b.ids.length<=100&&new Set(b.ids).size===b.ids.length&&b.ids.every(id=>Number.isInteger(id)&&question(id)),'Select 1–100 questions')
  const opens=b.opens??null, closes=b.closes??null
  for(const date of [opens,closes])check(date===null||(Number.isSafeInteger(date)&&date>0&&date<8640000000000000),'Invalid date')
  check(closes===null||closes>Math.max(now,opens??0),'Closing time must be in the future and after opening')
  if(b.students!==undefined){
   check(Array.isArray(b.students)&&b.students.length&&b.students.length<=500,'Choose 1 to 500 students')
   for(const student of b.students)check(Number.isInteger(student)&&one("SELECT 1 FROM member WHERE o=? AND u=? AND role='Student' AND suspended=0",o,student),'Select active students in this workspace')
  }
  const settings=rules(b,check)
  const examId=run('INSERT INTO exams(o,title,minutes,ids,opens,closes,audience) VALUES(?,?,?,?,?,?,?)',o,str(b.title),b.minutes,JSON.stringify(b.ids),opens,closes,b.students?JSON.stringify(b.students):null)
  run('INSERT INTO exam_settings(e,config) VALUES(?,?)',examId,JSON.stringify(settings))
  log('Published assessment');return {}
 }
 function finish(a,ids){
  const answers=JSON.parse(a.answers)
  const score=ids.filter(id=>question(id).key===answers[id]).length
  run('UPDATE attempts SET score=? WHERE e=? AND u=? AND score IS NULL',score,a.e,a.u)
  return score
 }
 if(action==='challenge-example'){
  check(staff)
  return {
   reference:'changes = map(int, input().split())\nprint(sum(changes))',
   tests:judging?[{input:'8 -3 2',output:'7'},{input:'-5 5',output:'0'},{input:'-9 -2',output:'-11'}]:undefined
  }
 }
 if(action==='trial'){
  check(localCollege,'Local compiler unavailable')
  sec.throttle('college-run',String(u),15,60000)
  check(typeof b.source==='string'&&b.source.trim()&&b.source.length<=24000,'Enter up to 24,000 characters of code.')
  if(b.mode==='verify'){
   check(staff)
   return {language:b.language,source:b.source,tests:validateTests(b.tests,check)}
  }
  const task=one('SELECT language,opens,closes,cases FROM challenges LEFT JOIN coding_windows w ON w.task=id LEFT JOIN checks c ON c.task=id WHERE id=? AND o=?',b.id,o)
  check(task&&(staff||(!task.opens||now>=task.opens)&&(!task.closes||now<task.closes)))
  check(b.mode==='samples'||b.mode==='custom'&&typeof b.input==='string'&&b.input.length<=4000)
  const tests=b.mode==='custom'?[{input:b.input}]:JSON.parse(task.cases||'[]').filter(t=>t.sample)
  check(tests.length,'No public cases. Use custom input.')
  return {language:task.language,source:b.source,tests}
 }
 if(action==='challenge'){
  check(staff&&['Python','JavaScript','Java','C','C++'].includes(b.language))
  check(typeof b.starter==='string'&&b.starter.length<=5000)
  const taskId=run('INSERT INTO challenges(o,title,prompt,starter,language,created) VALUES(?,?,?,?,?,?)',o,str(b.title),str(b.prompt,5000),b.starter,b.language,now)
  const opens=b.opens??null,closes=b.closes??null
  for(const v of [opens,closes])check(v===null||Number.isSafeInteger(v)&&v>0&&v<=8640000000000000,'Invalid test time')
  check(!closes||closes>Math.max(now,opens||0),'Close after the start time and current time.')
  run('INSERT INTO coding_windows VALUES(?,?,?)',taskId,opens,closes)
  if(b.tests){
   check(judging)
   const cases=validateTests(b.tests,check)
   check(!localCollege||!b.reference||b.reference.length<=24000,'Reference code exceeds 24,000 characters.')
   run('INSERT INTO checks VALUES(?,?)',taskId,JSON.stringify(cases))
  }
  if(b.reference!==undefined&&b.reference!==''){
   str(b.reference,30000)
   run('INSERT INTO reference_programs(task,source,state,updated) VALUES(?,?,?,?)',taskId,b.reference,b.tests?'queued':'manual',now)
  }
  log('Published coding challenge')
  return {}
 }
 if(['draft','turnin','review','task'].includes(action)){
  const task=one('SELECT challenges.*,opens,closes FROM challenges LEFT JOIN coding_windows ON task=id WHERE o=? AND id=?',o,b.id)
  check(task)
  const cases=JSON.parse(one('SELECT cases FROM checks WHERE task=?',task.id)?.cases||'[]')
  task.examples=staff?cases:cases.filter(t=>t.sample)
  task.testCount=cases.length
  if(!staff){
   check(!task.opens||now>=task.opens,'This coding test has not opened.')
   if(action!=='task')check(!task.closes||now<task.closes,'This coding test is closed.')
   if(localCollege&&cases.length&&action!=='task')check(b.source?.length<=24000,'Code exceeds 24,000 characters.')
  }
  if(action==='task'){
   if(staff)return {
    task,
    reference:one('SELECT source,state,passed,total FROM reference_programs WHERE task=?',task.id),
    submissions:all('SELECT student,email,source,submitted,grade,feedback,state,passed,total FROM solutions JOIN users ON student=users.id LEFT JOIN jobs USING(task,student) WHERE task=? AND submitted IS NOT NULL ORDER BY submitted DESC',task.id)
   }
   return {task,verdict:localCollege?one('SELECT state,passed,total FROM jobs WHERE task=? AND student=?',task.id,u):undefined,solution:one('SELECT * FROM solutions WHERE task=? AND student=?',task.id,u)}
  }
  if(action==='review'){
   check(can('review')&&Number.isInteger(b.grade)&&b.grade>=0&&b.grade<=100)
   const update=db.prepare('UPDATE solutions SET grade=?,feedback=?,reviewer=? WHERE task=? AND student=? AND submitted IS NOT NULL AND grade IS NULL')
   check(update.run(b.grade,str(b.feedback,2000),u,task.id,b.student).changes,'Submission unavailable or already graded')
   log('Reviewed task '+task.id+' for student '+b.student)
   return {}
  }
  check(!staff&&typeof b.source==='string'&&b.source.length<=30000,'Source must be at most 30,000 characters')
  const prior=one('SELECT revision,submitted FROM solutions WHERE task=? AND student=?',task.id,u)
  check(!prior?.submitted&&b.revision===(prior?.revision??0),'A newer copy exists. Copy your changes before reopening this challenge.')
  const submit=action==='turnin'
  if(submit)check(b.source.trim(),'Enter a solution before submitting')
  run(`INSERT INTO solutions(task,student,source,revision,saved,submitted) VALUES(?,?,?,?,?,?)
       ON CONFLICT(task,student) DO UPDATE SET source=excluded.source,revision=excluded.revision,saved=excluded.saved,submitted=excluded.submitted`,
       task.id,u,b.source,b.revision+1,now,submit?now:null)
  if(submit){
   if(judging&&one('SELECT 1 FROM checks WHERE task=?',task.id)){
    check(one("SELECT count(*) n FROM jobs WHERE state IN ('queued','running')").n<500,'Queue full. Save your draft and try again later.')
    run('INSERT INTO jobs(task,student,updated) VALUES(?,?,?)',task.id,u,now)
   }
   log('Submitted task '+task.id)
  }
  return {revision:b.revision+1}
 }
 const configFor=id=>JSON.parse(one('SELECT config FROM exam_settings WHERE e=?',id)?.config||'{}')
 if(action==='monitor'||action==='admissions'){
  check(can('publish')&&Number.isInteger(b.id))
  const target=one('SELECT * FROM exams WHERE o=? AND id=?',o,b.id)
  check(target)
  const settings=configFor(target.id)
  if(action==='admissions'){
   check(typeof b.paused==='boolean')
   settings.paused=b.paused
   run('INSERT INTO exam_settings(e,config) VALUES(?,?) ON CONFLICT(e) DO UPDATE SET config=excluded.config',target.id,JSON.stringify(settings))
   log((b.paused?'Paused':'Resumed')+' admissions for exam #'+target.id)
  }
  for(const a of all('SELECT * FROM attempts WHERE e=? AND deadline<=? AND score IS NULL',target.id,now))finish(a,JSON.parse(target.ids))
  return roster(target,settings,all,now)
 }
 if(action==='state'){
  for(const a of all('SELECT attempts.*,ids FROM attempts JOIN exams ON e=id WHERE o=? AND deadline<=? AND score IS NULL',o,now))finish(a,JSON.parse(a.ids))
  return {...me,orgs:all('SELECT id,name,kind FROM org JOIN member ON id=o WHERE u=? AND suspended=0',u),
   members:staff?all('SELECT u,email,role,suspended FROM member JOIN users ON id=u WHERE o=?',o):[],
   now,judging,localCollege,managed,
   breakdown:all(`SELECT exams.id,title,count(score) AS completed,
    CAST(round(avg(100.0*score/json_array_length(ids)),1) AS DOUBLE PRECISION) AS average,
    count(attempts.e)-count(score) AS active
    FROM exams LEFT JOIN attempts ON attempts.e=exams.id AND (?=1 OR attempts.u=?)
    WHERE exams.o=? AND (?=1 OR audience IS NULL OR ? IN (SELECT value FROM json_each(audience))) GROUP BY exams.id ORDER BY exams.id DESC`,+staff,u,o,+staff,u),
   tasks:staff?all('SELECT id,title,language,(SELECT opens FROM coding_windows WHERE task=id) AS opens,(SELECT closes FROM coding_windows WHERE task=id) AS closes,count(submitted) AS total,count(grade) AS reviewed FROM challenges LEFT JOIN solutions ON task=id WHERE o=? GROUP BY id ORDER BY id DESC',o):
    all('SELECT id,title,language,(SELECT opens FROM coding_windows WHERE task=id) AS opens,(SELECT closes FROM coding_windows WHERE task=id) AS closes,saved,submitted,grade FROM challenges LEFT JOIN solutions ON task=id AND student=? WHERE o=? ORDER BY id DESC',u,o),
   questions:staff?all('SELECT id,title,choices,key,previous FROM questions q WHERE o=? AND NOT EXISTS(SELECT 1 FROM questions WHERE previous=q.id) ORDER BY id DESC',o):[],
   exams:all('SELECT id,title,minutes,opens,closes,json_array_length(ids) AS total,deadline,score,(SELECT config FROM exam_settings WHERE e=exams.id) AS settings FROM exams LEFT JOIN attempts ON e=id AND u=? WHERE o=? AND (?=1 OR audience IS NULL OR ? IN (SELECT value FROM json_each(audience))) ORDER BY id DESC',u,o,+staff,u).map(({settings,...x})=>({...x,...JSON.parse(settings||'{}')})),
   results:all('SELECT email,title,score,json_array_length(ids) AS total FROM attempts JOIN exams ON exams.id=e JOIN users ON users.id=u WHERE o=? AND score IS NOT NULL AND (?=1 OR u=?) ORDER BY deadline DESC',o,+staff,u)}
 }
 check(can('attempt')&&['start','save','submit'].includes(action))
 const exam=one('SELECT * FROM exams WHERE id=? AND o=?',b.id,o)
 check(exam&&(!exam.audience||JSON.parse(exam.audience).includes(u)))
 const ids=JSON.parse(exam.ids)
 const settings=action==='start'?configFor(exam.id):{}
 if(action==='start'){
  check(!settings.paused||one('SELECT 1 FROM attempts WHERE e=? AND u=?',exam.id,u),'New attempts are paused')
  check((!exam.opens||now>=exam.opens)&&(!exam.closes||now<exam.closes),'Outside the assessment window')
  if(!one('SELECT 1 FROM attempts WHERE e=? AND u=?',exam.id,u))log('Started assessment')
  run('INSERT INTO attempts(e,u,deadline) VALUES(?,?,?) ON CONFLICT(e,u) DO NOTHING',exam.id,u,Math.min(now+exam.minutes*60000,exam.closes??Infinity))
 }
 const a=one('SELECT * FROM attempts WHERE e=? AND u=?',exam.id,u)
 check(a)
 if(a.score!==null)return {score:a.score}
 if(action==='submit'&&now<a.deadline)log('Submitted assessment')
 if(now>=a.deadline||action==='submit')return {score:finish(a,ids)}
 const answers=JSON.parse(a.answers)
 if(action==='save'){
  check(ids.includes(b.q)&&[0,1,2,3].includes(b.value))
  answers[b.q]=b.value
  run('UPDATE attempts SET answers=? WHERE e=? AND u=?',JSON.stringify(answers),exam.id,u)
  return {}
 }
 return {answers,left:a.deadline-now,questions:paper(exam.id,ids,settings,u).map(({id,section})=>{const q=question(id);return {id,section,title:q.title,choices:JSON.parse(q.choices)}})}
}
const server=createServer({requestTimeout:30000,headersTimeout:10000},async(req,res)=>{
 let auditUser=null
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com; frame-src https://*.firebaseapp.com; script-src 'self' https://apis.google.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()')
 try{
  check(req.headers.host===(publicOrigin?new URL(publicOrigin).host:host)||req.url==='/healthz'&&req.headers.host===host)
  if(req.method==='GET'&&req.url==='/healthz'){
   check(one('PRAGMA user_version').user_version===8)
   res.setHeader('Content-Type','application/json')
   return res.end('{"status":"ok"}')
  }
  if(req.method==='GET'&&req.url==='/auth-config'){
   res.setHeader('Content-Type','application/json')
   return res.end(JSON.stringify({firebase,emailEnabled,mfaAvailable,managed}))
  }
  if(req.method==='GET'&&req.url==='/syntax.js'){
   res.setHeader('Content-Type','text/javascript; charset=utf-8')
   const parts=['core','clike','python','c','cpp','java','javascript']
   return res.end(['/*'+file('../../node_modules/prismjs/LICENSE')+'*/','window.Prism={manual:true}',
    ...parts.map(name=>file('../../node_modules/prismjs/components/prism-'+name+'.min.js')),
    file('../web/highlight.js')].join('\n;\n'))
  }
  const mime={'/exams.js':'text/javascript','/exams.css':'text/css','/admin.js':'text/javascript','/admin.css':'text/css','/runner.js':'text/javascript','/account.js':'text/javascript','/account.css':'text/css','/firebase-client.js':'text/javascript','/identity/social.svg':'image/svg+xml','/experience.js':'text/javascript','/studio.css':'text/css','/':'text/html','/app.js':'text/javascript','/coding.js':'text/javascript','/practice.js':'text/javascript','/brand.svg':'image/svg+xml','/style.css':'text/css','/design.css':'text/css'}
  if(Object.hasOwn(mime,req.url)){
   res.setHeader('Content-Type',mime[req.url]+'; charset=utf-8')
   return res.end(file('../web'+(req.url==='/'?'/index.html':req.url)))
  }
  check(req.method==='POST'&&req.headers.origin===(publicOrigin||'http://'+host)&&req.headers['content-type']==='application/json')
  let raw=''
  req.setEncoding('utf8')
  for await(const part of req){raw+=part;check(raw.length<200000)}
  res.setHeader('Content-Type','application/json')
  const action=req.url.slice(1),body=JSON.parse(raw)
  check(body&&typeof body==='object'&&!Array.isArray(body))
  const t=req.headers.cookie?.split('; ').find(x=>x.startsWith(cookieName+'='))?.split('=')[1]||''
  const ip=req.socket.remoteAddress
  if(['login','password','reset','restore','delete-account','mfa-start','mfa-disable'].includes(action)&&typeof body.email==='string'){
   auditUser=one('SELECT id FROM users WHERE email=?',body.email.trim().toLowerCase())?.id
  }
  const identity=await checkIdentity(action,body,sec,ip)
  if(identity)auditUser=one('SELECT id FROM users WHERE email=?',identity.email)?.id
  const auth=await sec.prepare(action,body,ip,identity)
  if(action==='mfa-confirm'&&one('SELECT 1 FROM sessions WHERE token=?',hash(t)))sec.throttle('totp',hash(t),10)
  let revokeUid
  if(firebase&&!auth){
   const row=one('SELECT sessions.*,email,subject FROM sessions JOIN users ON users.id=u LEFT JOIN federated ON federated.u=users.id WHERE token=? AND expires>? AND seen>?',hash(t),Date.now(),Date.now()-1800000)
   if(row&&!await validSession(row))run('DELETE FROM sessions WHERE token=?',hash(t))
   else if(row&&action==='logout')revokeUid=row.subject
  }
  db.exec('BEGIN IMMEDIATE')
  if(identity){
   const key=hash('id-token:'+body.idToken)
   check(!one('SELECT 1 FROM throttles WHERE bucket=?',key),'Sign in again')
   run('INSERT INTO throttles VALUES(?,1,?)',key,Date.now()+300000)
  }
  const before=one('SELECT u,o FROM sessions WHERE token=?',hash(t))
  const data=api(action,body,t,res,auth,req.headers['user-agent'])
  if(action==='delete-account'){
   res.setHeader('Set-Cookie',cookie('',0))
   revokeUid=identity?.uid
  }
  if(before&&['access','invite','revoke-invite','revoke-session','switch','join','transfer','batch'].includes(action))sec.record(before.u,action,before.o)
  db.exec('COMMIT')
  if(revokeUid&&res.statusCode===200){
   try{await revokeIdentity(revokeUid)}
   catch{
    sec.record(before.u,'Provider revocation failed',before.o)
    data.warning='Local sessions ended. Provider revocation could not be confirmed.'
   }
  }
  const event={login:'New sign-in','firebase-login':'New sign-in',password:'Password changed',reset:'Password reset','delete-account':'Deletion scheduled. You have seven days to cancel.','mfa-confirm':'Two-factor enabled','mfa-disable':'Two-factor disabled',restore:'Deletion cancelled'}[action]
  if(event&&emailEnabled){
   const email=identity?.email||auth?.user?.email||one('SELECT email FROM users WHERE id=?',before?.u??null)?.email
   if(email)notify(email,event,event+'. If this was unexpected, review your account security immediately.')
  }
  res.end(JSON.stringify(action==='trial'&&data.tests?await trial(data):action==='practice-run'&&data.run?await runPractice(body):data))
 }catch(e){
  if(db.isTransaction)db.exec('ROLLBACK')
  res.removeHeader('Set-Cookie')
  if(auditUser&&!e.message?.startsWith('Too many'))sec.record(auditUser,'Authentication declined')
  if(req.method==='POST'&&req.url?.length<60){
   const actor=one('SELECT u,o FROM sessions WHERE token=?',hash(req.headers.cookie?.split('; ').find(x=>x.startsWith(cookieName+'='))?.split('=')[1]||''))
   if(actor)sec.record(actor.u,'Denied '+req.url.replace(/[^a-z/-]/g,''),actor.o)
  }
  res.statusCode=e.message?.startsWith('Too many')?429:400
  res.end(JSON.stringify({error:e.code||e.constructor!==Error?'Invalid request':e.message}))
 }
})
function listen(){
 server.listen(port,container?'0.0.0.0':'127.0.0.1')
}
server.on('error',error=>{
 if(error.code==='EADDRINUSE'&&!server.listening){
  if(port<lastPort){
   console.warn('Port '+port+' is busy. Trying '+(port+1)+'...')
   port++
   return listen()
  }
  console.error('No available port in '+preferred+'–'+lastPort+'. Set PORT to a free port and restart.')
 }else console.error('Server error:',error.message)
 process.exitCode=1
 if(!server.listening)db.close()
})
server.once('listening',()=>{
 const expiry=setInterval(()=>{try{queue.expire()}catch{console.error('Practice queue expiry failed')}},60000).unref()
 server.once('close',()=>clearInterval(expiry))
 if(localCollege)server.once('close',startCollegeJudge(db))
 if(backend==='local'&&!container)server.once('close',startJudge(db,'local',localCase))
 host='127.0.0.1:'+server.address().port
 console.log('http://'+host)
})
listen()
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(()=>db.close()))

export {server,db}
