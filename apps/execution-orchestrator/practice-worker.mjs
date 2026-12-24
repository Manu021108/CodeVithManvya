import {openDatabase} from '../api/database.mjs'
import {judgeClient} from './adapter.mjs'
import {submissions,languages} from './submissions.mjs'
import {setTimeout as wait} from 'node:timers/promises'
if(process.env.PRACTICE_JUDGE!=='remote'||!process.env.DATABASE_URL)throw Error('Remote practice grading requires PRACTICE_JUDGE=remote and DATABASE_URL')
const judge=judgeClient(process.env)
const ids=JSON.parse(process.env.JUDGE_LANGUAGES)
if(languages.some(name=>!Number.isInteger(ids[name])||ids[name]<1))throw Error('Configure every practice language')
const db=openDatabase()
const queue=submissions(db)
let stop=false
for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>{stop=true})
try{
 while(!stop)if(!await queue.next('remote',judge))await wait(1500)
}finally{db.close()}
