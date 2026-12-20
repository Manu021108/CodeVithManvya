import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const child=spawn(process.execPath,['apps/api/server.mjs'],{env:{...process.env,PORT:'3195',DB:':memory:'}})
child.stderr.pipe(process.stderr)
try{
 await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Startup failed')})])
 const origin='http://127.0.0.1:3195',headers={'content-type':'application/json',origin}
 async function post(name,params={}){
  const r=await fetch(origin+'/'+name,{method:'POST',headers,body:JSON.stringify(params)})
  assert.equal(r.status,200)
  if(r.headers.has('set-cookie'))headers.cookie=r.headers.get('set-cookie').split(';')[0]
  return r.json()
 }
 await post('register',{email:'benchmark@example.test',pass:'testing-only-123',org:'Synthetic'})
 for(let i=0;i<20;i++){
  await post('question',{workspace:1,title:'Question '+i,choices:['a','b','c','d'],key:0})
  await post('publish',{workspace:1,title:'Assessment '+i,minutes:20,ids:[i+1]})
 }
 const times=[],start=performance.now()
 await Promise.all(Array.from({length:10},async()=>{
  for(let i=0;i<50;i++){
   const before=performance.now()
   const state=await post('state')
   assert.equal(state.exams.length,20)
   times.push(performance.now()-before)
  }
 }))
 const seconds=(performance.now()-start)/1000
 times.sort((a,b)=>a-b)
 console.log({requests:times.length,concurrency:10,p95ms:times[474].toFixed(1),rps:Math.round(500/seconds)})
}finally{child.kill()}
