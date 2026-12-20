import {DatabaseSync} from 'node:sqlite'
import {setTimeout as wait} from 'node:timers/promises'
import {judgeClient,processNext} from './adapter.mjs'
const judge=judgeClient(process.env)
const db=new DatabaseSync(process.env.DB||'local.sqlite')
db.exec('PRAGMA busy_timeout=5000')
if(db.prepare('PRAGMA user_version').get().user_version!==8)throw Error('Start API and migrate first')
while(true){
 const submission=await processNext(db,judge)
 const reference=await processNext(db,judge,true)
 if(!submission&&!reference)await wait(1500)
}
