import {requireThat,address,publicOrigin} from './security.mjs'
const e=process.env
const projectId=e.FIREBASE_PROJECT_ID
export const firebase=projectId?{projectId,apiKey:e.FIREBASE_API_KEY,authDomain:e.FIREBASE_AUTH_DOMAIN,appId:e.FIREBASE_APP_ID}:null
let admin
if(e.FIREBASE_AUTH_EMULATOR_HOST)throw Error('No emulated identity providers allowed')
if(firebase){
 requireThat(/^[a-z][a-z0-9-]{4,29}$/.test(projectId)&&firebase.apiKey&&firebase.appId&&firebase.authDomain===projectId+'.firebaseapp.com','Incomplete Firebase configuration')
 const {initializeApp,applicationDefault}=await import('firebase-admin/app')
 const {getAuth}=await import('firebase-admin/auth')
 admin=getAuth(initializeApp({projectId,credential:applicationDefault()}))
}
export async function revokeIdentity(uid){
 requireThat(admin&&uid)
 await admin.revokeRefreshTokens(uid)
}
export async function checkIdentity(action,body,sec,ip){
 if(!firebase)return null
 requireThat(!['register','login','password','reset','request-code'].includes(action),'Use Firebase sign-in')
 if(!['firebase-login','mfa-start','mfa-disable','delete-account','restore'].includes(action))return null
 sec.throttle('federated',ip,90,60000)
 requireThat(typeof body.idToken==='string'&&body.idToken.length<12000)
 const claims=await admin.verifyIdToken(body.idToken,true).catch(()=>null)
 requireThat(claims?.email_verified===true&&['google.com','github.com','password'].includes(claims.firebase?.sign_in_provider),'Verified sign-in required')
 requireThat(!claims.firebase.tenant&&claims.auth_time*1000>Date.now()-300000,'Sign in again')
 sec.throttle('identity',claims.uid,12)
 return {uid:claims.uid,email:address(claims.email),time:claims.auth_time}
}
export async function validSession(row){
 if(!firebase)return row.issuer==='local'
 if(!row.subject||row.issuer!==firebase.projectId)return false
 const user=await admin.getUser(row.subject)
 return !user.disabled&&user.emailVerified&&address(user.email)===row.email&&Date.parse(user.tokensValidAfterTime)<=row.auth_time*1000
}
export async function removeIdentity(uid){
 requireThat(admin)
 try{await admin.deleteUser(uid)}catch(err){if(err.code!=='auth/user-not-found')throw err}
}
