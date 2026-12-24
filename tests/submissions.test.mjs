import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {submissions,suite} from '../apps/execution-orchestrator/submissions.mjs'
import {catalog} from '../apps/api/catalog.mjs'
import {judgeClient} from '../apps/execution-orchestrator/adapter.mjs'

const solution={id:'closest-balance',language:'Python',source:'private solution'}
function setup(t){
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 db.exec('CREATE TABLE member(o INTEGER,u INTEGER,PRIMARY KEY(o,u)); INSERT INTO member VALUES(1,1),(1,2),(2,1);')
 db.exec(readFileSync('packages/database/practice-judge.sql','utf8'))
 const queue=submissions(db)
 const job=queue.submit(1,1,solution,'local')
 return {db,queue,job,latest:()=>queue.status(1,1,solution.id)}
}
test('all problems have deterministic hidden and maximum size cases',()=>{
 for(const problem of catalog){
  const cases=suite(problem)
  assert.equal(cases.length,11)
  assert.equal(cases.at(-1).input.split(' ').length,100000)
  assert.deepEqual(cases,suite(problem))
 }
})
test('private by user and workspace, single pending submission, no hidden output',async t=>{
 const {queue,job,latest,db}=setup(t)
 assert.equal(queue.status(2,1,solution.id),null)
 assert.equal(queue.status(1,2,solution.id),null)
 assert.throws(()=>queue.submit(1,1,solution,'local'),/pending/)
 assert.equal(await queue.next('remote',()=>{}),false)
 let n=0
 await queue.next('local',async()=>++n===4?'Wrong answer':'Accepted')
 assert.equal(latest().verdict,'Wrong answer')
 assert.equal(n,4)
 assert.equal(latest().ticket,job.ticket)
 for(const k of ['input','source','output','expected','stderr'])assert.ok(!(k in latest()))
 assert.equal(db.prepare('SELECT source FROM practice_submissions').get().source,'')
})
test('disconnected worker expires jobs and removes source',t=>{
 const {queue,db,latest}=setup(t)
 db.exec('UPDATE practice_submissions SET created=0')
 queue.expire()
 assert.equal(latest().verdict,'Judge unavailable')
 assert.equal(db.prepare('SELECT source FROM practice_submissions').get().source,'')
})
test('stale worker cannot overwrite reclaimed verdict',async t=>{
 const {db,queue,latest}=setup(t)
 await queue.next('local',async()=>{
  assert.equal(await queue.next('local',()=>{}),false)
  db.exec('UPDATE practice_submissions SET ready=0')
  await queue.next('local',async()=>'Accepted')
  return 'Wrong answer'
 })
 assert.equal(latest().verdict,'Accepted')
})
test('infrastructure failures stop after three attempts without a false grade',async t=>{
 const {db,queue,latest}=setup(t)
 for(let i=0;i<3;i++){
  db.exec('UPDATE practice_submissions SET ready=0')
  await queue.next('local',async()=>{throw Error('offline')})
 }
 assert.equal(latest().verdict,'Judge unavailable')
 assert.equal(await queue.next('local',()=>{}),false)
})
test('remote adapter separates verdicts and service failure',async()=>{
 let status
 const client=judgeClient({EXECUTION_APPROVED:'yes',JUDGE_URL:'https://judge.invalid',JUDGE_TOKEN:'fake',JUDGE_LANGUAGES:'{"Python":71}'},async(_,opts)=>({ok:true,json:async()=>opts.body?{token:'sample'}:{status_id:status}}))
 const run=()=>client('Python','program',{input:'1',output:'2'},true)
 for(const [id,verdict] of [[3,'Accepted'],[4,'Wrong answer'],[5,'Time limit exceeded'],[6,'Compilation error'],[11,'Runtime error']]){
  status=id
  assert.equal(await run(),verdict)
 }
 status=13
 await assert.rejects(run())
})
