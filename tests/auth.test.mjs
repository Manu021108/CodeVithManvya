import {test} from 'node:test'
import assert from 'node:assert/strict'
import {SMTPServer} from 'smtp-server'
import {TOTP} from 'otpauth'
import {randomBytes,scryptSync} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
const pass='only-for-this-test'
const env={...process.env,MFA_KEY:randomBytes(32).toString('base64')}
for(const name of Object.keys(env))if(/^(SMTP|FIREBASE|APP_ORIGIN|GOOGLE_APPLICATION|NODE_ENV)/.test(name))delete env[name]
async function setup(t,port,smtp=false,platform=''){
 const base='http://127.0.0.1:'+port
 const messages=[]
 const settings={...env,PORT:port,PLATFORM_ADMIN_EMAIL:platform}
 if(smtp){
  const mail=new SMTPServer({disabledCommands:['AUTH','STARTTLS'],authOptional:true,logger:false,onData(stream,session,cb){
   let data=''
   stream.on('data',b=>data+=b)
   stream.on('end',()=>{messages.push({email:session.envelope.rcptTo[0].address,data});cb()})
  }})
  await new Promise(resolve=>mail.listen(0,'127.0.0.1',resolve))
  Object.assign(settings,{SMTP_HOST:'127.0.0.1',SMTP_PORT:mail.server.address().port,MAIL_FROM:'auth@local.test'})
  t.after(()=>mail.close())
 }
 const dir=mkdtempSync(join(tmpdir(),'cv-auth-'))
 settings.DB=join(dir,'auth.sqlite')
 const db=new DatabaseSync(settings.DB)
 for(let i=1;i<=7;i++)db.exec(readFileSync('packages/database/00'+i+'.sql','utf8'))
 const salt=randomBytes(32).toString('hex')
 db.prepare('INSERT INTO users VALUES(1,?,?)').run('legacy@example.test',salt+':'+scryptSync(pass,salt,64).toString('hex'))
 db.exec("INSERT INTO org(id,name) VALUES(1,'Existing');INSERT INTO member(o,u,role) VALUES(1,1,'Owner')")
 const child=spawn(process.execPath,['apps/api/server.mjs'],{env:settings})
 child.stderr.pipe(process.stderr)
 t.after(async()=>{db.close();if(child.exitCode===null){child.kill();await once(child,'exit')}rmSync(dir,{recursive:true})})
 await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Startup failed')})])
 function client(email){
  let cookie='',workspace
  const post=async(path,extra={},status=200,origin=base)=>{
   const r=await fetch(base+'/'+path,{method:'POST',headers:{origin,cookie,'Content-Type':'application/json'},body:JSON.stringify({email,pass,workspace,...extra})})
   const result=await r.json()
   assert.equal(r.status,status,path+' '+(result.error||''))
   const session=r.headers.get('set-cookie')
   if(session){
    assert.match(session,/HttpOnly; SameSite=Strict/)
    cookie=session.split(';')[0]
   }
   if(result.o)workspace=result.o
   return result
  }
  post.cookie=()=>cookie
  post.proof=async purpose=>{
   const pos=messages.length
   await post('request-code',{purpose})
   for(let n=0;n<80;n++){
    const code=messages.slice(pos).find(m=>m.email===email&&m.data.includes('one-time code'))?.data.match(/[a-f0-9]{64}/)?.[0]
    if(code)return code
    await delay(50)
   }
   throw Error('No SMTP code received')
  }
  return post
 }
 return {client,db,base}
}
test('password upgrade, MFA, replay, revocation and idle expiry',async t=>{
 const {client,db,base}=await setup(t,3281)
 const a=client('legacy@example.test'),other=client('legacy@example.test')
 await a('login');await a('state')
 assert.match(db.prepare('SELECT pass FROM users').get().pass,/^\$argon2id\$/)
 await other('login')
 const start=await a('mfa-start')
 assert.ok(start.image.startsWith('data:image/png'))
 assert.notEqual(db.prepare('SELECT secret FROM enroll').get().secret,start.secret)
 const factor=new TOTP({secret:start.secret}).generate()
 const old=a.cookie()
 const {codes}=await a('mfa-confirm',{factor})
 assert.equal(codes.length,8)
 assert.notEqual(a.cookie(),old)
 await other('state',{},401)
 await other('login',{},400)
 await other('login',{factor},400)
 await other('login',{factor:codes[0]})
 await other('login',{factor:codes[0]},400)
 await a('logout')
 await other('state',{},401)
 await a('login',{factor:codes[1]})
 await a('state',{},400,'https://unrelated.invalid')
 await a('mfa-disable',{factor:codes[2]})
 assert.equal((await a('state')).hasMfa,0)
 db.exec('UPDATE sessions SET seen=1')
 await a('state',{},401)
 const conf=await (await fetch(base+'/auth-config')).json()
 assert.ok(!JSON.stringify(conf).includes(env.MFA_KEY))
})
test('SMTP ownership, invitation binding, single-use recovery, account deletion',async t=>{
 const {client,db}=await setup(t,3282,true)
 const a=client('alice@example.test'),b=client('bob@example.test')
 const register={kind:'Institute',org:'Alpha'}
 await a('register',register,400)
 const proof=await a.proof('verify')
 await b('register',{...register,proof},400)
 await a('register',{...register,proof})
 assert.ok((await a('state')).verified)
 const {code}=await a('invite',{role:'Student',recipient:'bob@example.test'})
 const stranger=client('charlie@example.test')
 await stranger('register',{invite:code,proof:await stranger.proof('verify')},400)
 await b('register',{invite:code,proof:await b.proof('verify')})
 assert.equal((await b('state')).role,'Student')
 const next='new-auth-test-1234',reset=await b.proof('reset')
 await b('reset',{proof:reset,pass:next})
 await b('state',{},401)
 await b('reset',{proof:reset,pass:next},400)
 await b('login',{},400)
 await b('login',{pass:next});await b('state')
 await b('delete-account',{pass:next,confirm:'DELETE'})
 await b('state',{},401)
 await b('login',{pass:next},400)
 await b('restore',{pass:next,proof:await b.proof('restore')})
 await b('login',{pass:next})
 assert.equal(db.prepare('SELECT count(*) n FROM proofs WHERE email=?').get('bob@example.test').n,0)
})
test('workspace administrator boundaries, batch isolation and role escalation',async t=>{
 const {client}=await setup(t,3283)
 const owner=client('legacy@example.test'),admin=client('admin@example.test')
 await owner('login');const me=await owner('state')
 const {code}=await owner('invite',{role:'Administrator'})
 await admin('register',{invite:code,role:'Owner'})
 const user=await admin('state')
 assert.equal(user.role,'Administrator')
 await admin('invite',{role:'Administrator'},400)
 await admin('access',{user:me.u,suspended:true},400)
 await admin('batch',{name:'No'},400)
 await admin('transfer',{user:user.u},400)
 await admin('invite',{role:'Trainer'})
 await owner('batch',{name:'Second'})
 const batch=await owner('state')
 await owner('question',{title:'Batch question',choices:['a','b','c','d'],key:0})
 await admin('switch',{id:batch.o},400)
 await admin('audit',{workspace:batch.o},400)
 await admin('publish',{ids:[1],minutes:5,title:'Wrong batch'},400)
 assert.equal((await admin('state')).questions.length,0)
 await owner('switch',{id:me.o});await owner('state')
 await owner('transfer',{user:user.u})
 await admin('state',{},401)
 assert.equal((await owner('state')).role,'Administrator')
})
test('authentication throttles and suspicious activity history',async t=>{
 const {client}=await setup(t,3284)
 const a=client('legacy@example.test')
 await a('login');await a('state')
 for(let i=0;i<11;i++)await a('login',{pass:'invalid password'},400)
 await a('login',{},429)
 assert.ok((await a('security-events')).some(x=>x.event.includes('Repeated')))
})
test('managed colleges require an invitation and delegate student enrollment',async t=>{
 const {client}=await setup(t,3286,true,'owner@example.test')
 const owner=client('owner@example.test'),principal=client('college@example.test'),student=client('learner@example.test')
 await owner('register',{kind:'Personal',proof:await owner.proof('verify')})
 await owner('state')
 const invite=await owner('provision',{kind:'Institute',org:'North College',recipient:'college@example.test'})
 const workspace=(await owner('state')).o
 const proof=await principal.proof('verify')
 await principal('register',{kind:'Institute',org:'Self service',proof},400)
 await principal('register',{invite:invite.code,proof})
 assert.equal((await principal('state')).role,'Administrator')
 await principal('directory',{},400)
 await principal('invite',{role:'Administrator',recipient:'other@example.test'},400)
 const codes=await principal('invite-students',{emails:['learner@example.test','LEARNER@example.test','college@example.test']})
 assert.equal(codes.length,2)
 assert.ok(codes[1].existing)
 await student('register',{invite:codes[0].code,proof:await student.proof('verify')})
 assert.equal((await student('state')).o,workspace)
 await student('invite-students',{emails:['other@example.test']},400)
 assert.equal((await owner('directory')).find(x=>x.id===workspace).students,1)
})
