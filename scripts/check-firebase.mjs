import {readFileSync} from 'node:fs'
import {applicationDefault,initializeApp} from 'firebase-admin/app'
import {getAuth} from 'firebase-admin/auth'
const e=process.env
try {
  const key=JSON.parse(readFileSync(e.GOOGLE_APPLICATION_CREDENTIALS,'utf8'))
  if(!e.FIREBASE_PROJECT_ID || key.project_id!==e.FIREBASE_PROJECT_ID || e.FIREBASE_AUTH_EMULATOR_HOST) throw Error()
  const app=initializeApp({credential:applicationDefault(),projectId:key.project_id})
  const response=await fetch('https://identitytoolkit.googleapis.com/v1/projects?key='+encodeURIComponent(e.FIREBASE_API_KEY),{signal:AbortSignal.timeout(10000)})
  if(!response.ok) throw Object.assign(Error(),{code:'Web configuration HTTP '+response.status})
  const config=await response.json()
  if(!config.authorizedDomains?.includes('127.0.0.1') || !config.authorizedDomains.includes(e.FIREBASE_AUTH_DOMAIN)) throw Object.assign(Error(),{code:'Check authorized domains'})
  console.log('Web configuration and local domain OK')
  await getAuth(app).listUsers(1)
  console.log('Firebase Admin read access OK')
} catch(error) {
  console.error('Firebase verification failed:',error.cause?.code || error.code || 'Check project and credential settings')
  process.exitCode=1
}
