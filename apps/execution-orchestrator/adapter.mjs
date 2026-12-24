import {setTimeout as wait} from 'node:timers/promises'
const encode=s=>Buffer.from(s,'utf8').toString('base64')
export function judgeClient(config,transport=fetch){
 const endpoint=new URL(config.JUDGE_URL)
 if(config.EXECUTION_APPROVED!=='yes'||endpoint.protocol!=='https:'||endpoint.username||endpoint.password||!config.JUDGE_TOKEN)throw Error('Reviewed HTTPS judge required')
 const languages=JSON.parse(config.JUDGE_LANGUAGES)
 async function call(path,body){
  const response=await transport(endpoint.origin+path,{
   method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(8000),
   headers:{'Content-Type':'application/json','X-Auth-Token':config.JUDGE_TOKEN},
   body:body?JSON.stringify(body):undefined
  })
  if(!response.ok)throw Error('Judge request failed')
  return response.json()
 }
 return async(language,source,example,detailed=false)=>{
  const language_id=languages[language]
  if(!Number.isInteger(language_id)||language_id<1)throw Error('Language not configured')
  const {token}=await call('/submissions?base64_encoded=true&wait=false',{
   source_code:encode(source),language_id,stdin:encode(example.input),expected_output:encode(example.output),
   enable_network:false,cpu_time_limit:2,wall_time_limit:5,memory_limit:131072,max_file_size:256,max_processes_and_or_threads:32
  })
  if(!/^[a-zA-Z0-9-]{1,100}$/.test(token||''))throw Error('Invalid receipt')
  for(let i=0;i<18;i++){
   const result=await call('/submissions/'+token+'?fields=status_id')
   if(result.status_id===3)return detailed?'Accepted':true
   if(detailed){
    if(result.status_id===4)return 'Wrong answer'
    if(result.status_id===5)return 'Time limit exceeded'
    if(result.status_id===6)return 'Compilation error'
    if([7,8,9,10,11,12].includes(result.status_id))return 'Runtime error'
    if(result.status_id===14)throw Error('Judge rejected program')
   }
   if([4,5,6,7,8,9,10,11,12,14].includes(result.status_id))return false
   if(![1,2].includes(result.status_id))throw Error('Judge unavailable')
   await wait(800)
  }
  throw Error('Judge timeout')
 }
}
export async function processNext(db,judge,reference=false){
 const table=reference?'reference_programs':'jobs'
 const sources=reference?'reference_programs':'solutions'
 const filter=reference?'task=?':'task=? AND student=?'
 const now=Date.now()
 db.prepare(`UPDATE ${table} SET state='failed' WHERE state='running' AND updated<? AND tries>=3`).run(now-180000)
 const job=db.prepare(`UPDATE ${table} SET state='running',tries=tries+1,updated=?
 WHERE ${db.postgres?"ctid":"rowid"}=(SELECT ${db.postgres?"ctid":"rowid"} FROM ${table} WHERE (state='queued' AND updated<=?) OR (state='running' AND updated<? AND tries<3)
 ORDER BY updated LIMIT 1 ${db.postgres?"FOR UPDATE SKIP LOCKED":""}) RETURNING *`).get(now,now,now-180000)
 if(!job)return false
 const keys=reference?[job.task]:[job.task,job.student]
 const match=[...keys,job.tries]
 try{
  const row=db.prepare(`SELECT source,language,cases FROM ${sources} JOIN challenges ON id=task JOIN checks USING(task) WHERE ${filter}`).get(...keys)
  const cases=JSON.parse(row.cases)
  let passed=0
  for(const example of cases){
   if(!db.prepare(`UPDATE ${table} SET updated=? WHERE ${filter} AND tries=? AND state='running'`).run(Date.now(),...match).changes)return true
   if(await judge(row.language,row.source,example))passed++
  }
  db.prepare(`UPDATE ${table} SET state='complete',passed=?,total=?,updated=? WHERE ${filter} AND tries=? AND state='running'`).run(passed,cases.length,Date.now(),...match)
 }catch{
  db.prepare(`UPDATE ${table} SET state=?,updated=? WHERE ${filter} AND tries=? AND state='running'`).run(job.tries<3?'queued':'failed',Date.now()+30000,...match)
 }
 return true
}

