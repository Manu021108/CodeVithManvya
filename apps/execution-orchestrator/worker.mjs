import {openDatabase} from '../api/database.mjs'
import {setTimeout as wait} from 'node:timers/promises'
import {judgeClient,processNext} from './adapter.mjs'
const judge=judgeClient(process.env)
if(process.env.PGLITE_DIR&&!process.env.DATABASE_URL)throw Error('A separate worker requires a PostgreSQL server')
const db=openDatabase()
if(!db.postgres)db.exec('PRAGMA busy_timeout=5000')
if(db.prepare('PRAGMA user_version').get().user_version!==8)throw Error('Start API and migrate first')
while(true){
 const submission=await processNext(db,judge)
 const reference=await processNext(db,judge,true)
 if(!submission&&!reference)await wait(1500)
}
