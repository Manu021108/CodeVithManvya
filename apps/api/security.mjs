import {randomBytes,createHash,scrypt,timingSafeEqual,createCipheriv,createDecipheriv} from 'node:crypto'
import {promisify} from 'node:util'
import {hash as encode,verify} from '@node-rs/argon2'
import {TOTP,Secret} from 'otpauth'
import qr from 'qrcode'
import nodemailer from 'nodemailer'
export const token=()=>randomBytes(32).toString('hex')
export const digest=x=>createHash('sha256').update(x).digest('hex')
export function requireThat(condition,message='Access denied'){
 if(!condition)throw new Error(message)
}
export function address(value){
 const email=typeof value==='string'?value.trim().toLowerCase():''
 requireThat(email.length<=180&&/^[a-z0-9._+%-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email),'Enter a valid email address')
 return email
}
const derive=promisify(scrypt)
const valid=p=>typeof p==='string'&&p.length>=12&&p.length<=256&&p.trim().length>0
const hashPassword=p=>encode(p,{algorithm:2,memoryCost:19456,timeCost:2,parallelism:1})
const env=process.env
const key=env.MFA_KEY?Buffer.from(env.MFA_KEY,'base64'):null
if(key?.length!==32&&key)throw Error('MFA_KEY must be 32 random bytes in Base64')
export const publicOrigin=env.APP_ORIGIN||''
if(publicOrigin){
 const url=new URL(publicOrigin)
 requireThat(url.origin===publicOrigin&&url.protocol==='https:','APP_ORIGIN requires a canonical HTTPS origin')
 requireThat(key&&env.FIREBASE_PROJECT_ID,'HTTPS requires MFA_KEY and Firebase identity')
}
const localMail=['127.0.0.1','localhost','::1'].includes(env.SMTP_HOST)&&!publicOrigin
const mailPort=Number(env.SMTP_PORT||465)
const transport=env.SMTP_HOST?nodemailer.createTransport({
 host:env.SMTP_HOST,port:mailPort,secure:mailPort===465,requireTLS:!localMail,ignoreTLS:localMail,
 auth:env.SMTP_USER?{user:env.SMTP_USER,pass:env.SMTP_PASS}:undefined,
 connectionTimeout:8000,greetingTimeout:8000,socketTimeout:12000,disableFileAccess:true,disableUrlAccess:true
}):null
export const emailEnabled=!!transport
export const mfaAvailable=!!key
export function notify(email,subject,text){
 if(!transport)return
 transport.sendMail({from:env.MAIL_FROM||'CodeVthManvya <security@localhost>',to:email,subject:'CodeVthManvya | '+subject,text}).catch(()=>console.error('Security email delivery failed. Check SMTP configuration.'))
}
function seal(secret,u){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv)
 cipher.setAAD(Buffer.from(String(u)))
 return Buffer.concat([iv,cipher.update(secret,'utf8'),cipher.final(),cipher.getAuthTag()]).toString('base64')
}
function totp(secret,u){
 requireThat(key,'MFA key unavailable')
 const data=Buffer.from(secret,'base64')
 const cipher=createDecipheriv('aes-256-gcm',key,data.subarray(0,12))
 cipher.setAAD(Buffer.from(String(u)))
 cipher.setAuthTag(data.subarray(-16))
 const decoded=Buffer.concat([cipher.update(data.subarray(12,-16)),cipher.final()]).toString()
 return new TOTP({secret:decoded,issuer:'CodeVthManvya'})
}
export const permissions={
 Owner:['members','admins','audit','author','publish','review','batch'],
 Administrator:['members','audit','author','publish','review'],
 Trainer:['author','publish','review'],Student:['attempt']
}
export function security({db,one,run,all}){
 let work=0
 function record(u,event,o=null){run('INSERT INTO security_events(u,event,o,stamp) VALUES(?,?,?,?)',u,event,o,Date.now())}
 function throttle(label,value,max,ms=600000){
  const now=Date.now()
  run('DELETE FROM throttles WHERE until_ms<=?',now)
  const row=one('INSERT INTO throttles VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=throttles.hits+1 RETURNING hits',digest(label+':'+value),now+ms)
  requireThat(row.hits<=max,'Too many attempts. Please try again later.')
  return row.hits
 }
 function sendProof(email,purpose){
  requireThat(transport,'Email delivery is not configured')
  const code=token(),now=Date.now()
  run('DELETE FROM proofs WHERE expiry<=?',now)
  run('INSERT INTO proofs VALUES(?,?,?,?)',digest(code),email,purpose,now+900000)
  const subject=purpose==='reset'?'Reset password':purpose==='restore'?'Cancel deletion':'Verify email'
  notify(email,subject,subject+'\n\nEnter this one-time code in the application within 15 minutes:\n'+code+'\n\nNever share this code. Ignore this message if you did not request it.')
 }
 function consume(email,purpose,code){
  requireThat(typeof code==='string'&&code.length===64&&one('SELECT 1 FROM proofs WHERE email=? AND purpose=? AND digest=? AND expiry>?',email,purpose,digest(code),Date.now()),'Invalid or expired email code')
  run('DELETE FROM proofs WHERE email=? AND purpose=?',email,purpose)
 }
 function factor(user,code){
  if(!user.mfa)return
  const bad='Enter a fresh authenticator code or an unused recovery code'
  requireThat(typeof code==='string',bad)
  if(/^[a-f0-9]{32}$/.test(code)){
   const used=db.prepare('DELETE FROM recovery WHERE u=? AND digest=?').run(user.id,digest(code))
   requireThat(used.changes===1,bad)
   record(user.id,'Recovery code used')
   return
  }
  const now=Date.now()
  const delta=/^\d{6}$/.test(code)?totp(user.mfa,user.id).validate({token:code,window:1,timestamp:now}):null
  const step=Math.floor(now/30000)+delta
  requireThat(delta!==null&&step>(user.last_step??-1),bad)
  run('UPDATE users SET last_step=? WHERE id=?',step,user.id)
 }
 async function prepare(action,b,ip,identity=null){
  if(identity){
   const user=one('SELECT * FROM users WHERE email=?',identity.email)
   const linked=one('SELECT u FROM federated WHERE provider=? AND subject=?',env.FIREBASE_PROJECT_ID,identity.uid)
   requireThat(!linked||linked.u===user?.id,'Sign-in identity changed')
   requireThat(linked||action==='firebase-login','Sign in before managing this account')
   if(!linked&&user){
    requireThat(!one('SELECT 1 FROM federated WHERE u=?',user.id),'Identity mismatch')
    requireThat(b.legacy,'Enter your original CodeVthManvya password to link this account.')
    const prior=await prepare('login',{email:identity.email,pass:b.legacy},ip)
    requireThat(prior.user.id===user.id)
   }
   if(action==='mfa-start'){
    requireThat(key&&user&&!user.mfa&&linked,'Authenticator setup unavailable')
    const secret=new Secret({size:20})
    const uri=new TOTP({issuer:'CodeVthManvya',label:identity.email,secret}).toString()
    return {identity,user,secret:secret.base32,image:await qr.toDataURL(uri,{width:220,margin:4})}
   }
   return {identity,user,linked}
  }
  if(!['register','login','password','reset','delete-account','mfa-start','mfa-disable','request-code','restore'].includes(action))return
  throttle('source',ip,120,60000)
  const email=address(b.email)
  const user=one('SELECT * FROM users WHERE email=?',email)
  if(action==='request-code'){
   requireThat(['verify','reset','restore'].includes(b.purpose))
   throttle('mail',email,5)
   if(b.purpose==='verify'||(user?.verified&&(!user.deleting||b.purpose==='restore')))sendProof(email,b.purpose)
   return {sent:true}
  }
  const hits=throttle('attempt',email,12)
  if(hits===6&&user){
   record(user.id,'Repeated authentication attempts')
   notify(email,'Security alert','Several authentication attempts were made. Review active sessions in Workspace.')
  }
  requireThat(work<6,'Please retry shortly')
  work++
  try{
   if(action==='register'||action==='reset'){
    requireThat(valid(b.pass),'Use a password of 12 to 256 characters')
    const encoded=await hashPassword(b.pass)
    if(action==='register')requireThat(!user,'Cannot create account. Try signing in or resetting your password.')
    return {user,email,encoded}
   }
   requireThat(typeof b.pass==='string'&&b.pass.length<=256,'Invalid credentials')
   requireThat(!user||!one('SELECT 1 FROM federated WHERE u=?',user.id),'Use Firebase sign-in')
   let ok=false,upgrade
   if(user?.pass?.startsWith('$argon2id$'))ok=await verify(user.pass,b.pass)
   else if(user?.pass?.includes(':')){
    const [salt,old]=user.pass.split(':')
    const derived=await derive(b.pass,salt,64)
    ok=old.length===128&&timingSafeEqual(derived,Buffer.from(old,'hex'))
    if(ok)upgrade=await hashPassword(b.pass)
   }else await hashPassword(b.pass)
   requireThat(ok,'Invalid credentials')
   if(action==='password'){
    requireThat(valid(b.next)&&b.next!==b.pass,'Choose a different password with 12 to 256 characters')
    return {user,encoded:await hashPassword(b.next)}
   }
   if(action==='mfa-start'){
    requireThat(key&&!user.mfa,'Authenticator setup unavailable')
    const secret=new Secret({size:20})
    const uri=new TOTP({issuer:'CodeVthManvya',label:email,secret}).toString()
    return {user,secret:secret.base32,image:await qr.toDataURL(uri,{width:220,margin:4})}
   }
   return {user,upgrade}
  }finally{work--}
 }
 function revoke(u){
  run('DELETE FROM sessions WHERE u=?',u)
  run('DELETE FROM enroll WHERE u=?',u)
  run('DELETE FROM proofs WHERE email=(SELECT email FROM users WHERE id=?)',u)
 }
 function authorize(action,b,auth,sid,session){
  const now=Date.now()
  if(auth.sent)return {sent:true}
  const {user,encoded,email}=auth
  if(action==='register')return null
  requireThat(user&&one('SELECT 1 FROM users WHERE id=? AND pass=? AND mfa IS NOT DISTINCT FROM ? AND deleting IS NOT DISTINCT FROM ?',user.id,user.pass,user.mfa,user.deleting),'Invalid or expired credentials')
  const current=one('SELECT * FROM users WHERE id=?',user.id)
  const u=user.id
  if(action==='restore'){
   requireThat(current.deleting>now)
   if(!auth.identity)consume(current.email,'restore',b.proof)
   factor(current,b.factor)
   run('UPDATE users SET deleting=NULL WHERE id=?',u)
   record(u,'Deletion cancelled')
   return {done:true}
  }
  requireThat(!current.deleting,'Account unavailable')
  if(action==='reset'){
   consume(email,'reset',b.proof)
   factor(current,b.factor)
   run('UPDATE users SET pass=?,verified=? WHERE id=?',encoded,now,u)
   revoke(u);record(u,'Password reset')
   return {done:true}
  }
  if(transport&&!current.verified){
   consume(current.email,'verify',b.proof)
   run('UPDATE users SET verified=? WHERE id=?',now,u)
  }
  factor(current,b.factor)
  if(action==='login'){
   if(auth.upgrade)run('UPDATE users SET pass=? WHERE id=?',auth.upgrade,u)
   const m=one('SELECT o FROM member WHERE u=? AND suspended=0 ORDER BY o LIMIT 1',u)
   requireThat(m,'Account access suspended')
   record(u,'Signed in',m.o)
   return session(u,m.o)
  }
  requireThat(one('SELECT 1 FROM sessions JOIN member USING(o,u) WHERE token=? AND u=? AND o=? AND expires>? AND seen>? AND suspended=0',sid,u,b.workspace,now,now-1800000))
  if(action==='mfa-start'){
   run('INSERT INTO enroll VALUES(?,?,?,?) ON CONFLICT(u) DO UPDATE SET session=excluded.session,secret=excluded.secret,expiry=excluded.expiry',u,sid,seal(auth.secret,u),now+600000)
   return {secret:auth.secret,image:auth.image}
  }
  if(action==='delete-account'){
   requireThat((transport||auth.identity)&&current.verified&&b.confirm==='DELETE','Verified email and DELETE confirmation required')
   requireThat(!one("SELECT 1 FROM member a JOIN member b ON a.o=b.o WHERE a.role='Owner' AND a.u=? AND b.u<>a.u",u),'Transfer shared workspaces before deleting your account')
   run('UPDATE users SET deleting=? WHERE id=?',now+7*86400000,u)
   run("DELETE FROM invites WHERE o IN (SELECT o FROM member WHERE u=? AND role='Owner')",u)
   revoke(u);record(u,'Deletion requested')
   return {done:true}
  }
  if(action==='password')run('UPDATE users SET pass=? WHERE id=?',encoded,u)
  else{
   requireThat(action==='mfa-disable'&&current.mfa)
   run('UPDATE users SET mfa=NULL,last_step=NULL WHERE id=?',u)
   run('DELETE FROM recovery WHERE u=?',u)
  }
  revoke(u);record(u,action==='password'?'Password changed':'Two-factor disabled')
  return session(u,b.workspace)
 }
 function activate(u,o,sid,b,session){
  const setup=one('SELECT * FROM enroll WHERE u=? AND session=? AND expiry>?',u,sid,Date.now())
  requireThat(setup,'Start setup again')
  factor({id:u,mfa:setup.secret},b.factor)
  run('UPDATE users SET mfa=? WHERE id=?',setup.secret,u)
  const codes=Array.from({length:8},()=>randomBytes(16).toString('hex'))
  for(const code of codes)run('INSERT INTO recovery VALUES(?,?)',u,digest(code))
  revoke(u);record(u,'Two-factor enabled',o)
  session(u,o)
  return {codes}
 }
 function purge(){
  const now=Date.now()
  db.exec('BEGIN IMMEDIATE')
  try{
   run('DELETE FROM enroll WHERE expiry<=?',now)
   run('DELETE FROM proofs WHERE expiry<=?',now)
   for(const {id,email} of all('SELECT id,email FROM users WHERE deleting<=? AND NOT EXISTS(SELECT 1 FROM federated WHERE u=users.id)',now)){
    revoke(id)
    for(const table of ['recovery','federated','practice','practice_submissions'])run('DELETE FROM '+table+' WHERE u=?',id)
    run('DELETE FROM invites WHERE recipient=?',email)
    run('UPDATE member SET suspended=1 WHERE u=?',id)
    run("UPDATE solutions SET source='' WHERE student=?",id)
    run('UPDATE users SET email=?,pass=?,mfa=NULL,verified=NULL,deleting=NULL WHERE id=?','removed-'+token()+'@invalid',token(),id)
    record(id,'Account anonymized')
   }
   db.exec('COMMIT')
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 return {prepare,authorize,activate,record,consume,factor,throttle,purge}
}
