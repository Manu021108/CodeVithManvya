import {randomUUID} from 'node:crypto'
import {catalog} from '../api/catalog.mjs'
import {runPractice} from './practice.mjs'

export const version='practice-1'
export const languages=['C','C++','Java','Python','JavaScript']
const lease=210000
const verdicts=['Accepted','Wrong answer','Time limit exceeded','Output limit exceeded','Runtime error','Compilation error','Memory limit exceeded']

export function suite(problem){
 let seed=173
 for(const c of problem.id)seed=(seed*31+c.charCodeAt(0))%2147483647
 const vector=n=>Array.from({length:n},()=>((seed=seed*16807%2147483647)%201)-100)
 const inputs=[[0],[100,-100],[7,7,7,7],[-100,-50,-2,-1],[-5,0,5,0,-5],vector(17),vector(33),vector(100000)]
 return [...problem.samples,...inputs.map(values=>{
  const result=problem.solve([...values])
  if(!Number.isSafeInteger(result)||(values.length<100&&problem.oracle([...values])!==result))throw Error('Reference mismatch')
  return {input:values.join(' '),output:String(result)}
 })]
}

export async function localCase(language,source,example){
 const result=await runPractice({language,source,mode:'hidden'},example.input)
 if(result.compileError)return 'Compilation error'
 const item=result.cases[0]
 if(item.error)return ['Time limit exceeded','Output limit exceeded'].includes(item.error)?item.error:'Runtime error'
 if(typeof item.output!=='string')throw Error('Missing output')
 return item.output.trim()===example.output?'Accepted':'Wrong answer'
}

const fields='ticket,slug,language,backend,suite,state,verdict,created,finished'
export function submissions(db){
 const get=(sql,...args)=>db.prepare(sql).get(...args)
 const update=(sql,...args)=>db.prepare(sql).run(...args).changes
 function expire(){
  const now=Date.now()
  update("UPDATE practice_submissions SET state='finished',verdict='Judge unavailable',source='',finished=? WHERE state IN ('queued','running') AND created<?",now,now-1800000)
 }
 function status(o,u,id){
  return get('SELECT '+fields+' FROM practice_submissions WHERE o=? AND u=? AND slug=? ORDER BY created DESC LIMIT 1',o,u,id)??null
 }
 function submit(o,u,{id,language,source},backend){
  if(!catalog.some(p=>p.id===id)||!languages.includes(language)||typeof source!=='string'||!source.trim()||source.length>24000||source.includes('\0'))throw Error('Choose a valid problem, language and solution.')
  expire()
  if(get("SELECT 1 FROM practice_submissions WHERE u=? AND state IN ('queued','running')",u))throw Error('A submission is already pending. Wait for it to finish.')
  if(Number(get("SELECT COUNT(*) AS n FROM practice_submissions WHERE state IN ('queued','running')").n)>=50)throw Error('Judge queue full. Try later.')
  const now=Date.now()
  update("INSERT INTO practice_submissions(ticket,o,u,slug,language,source,backend,suite,state,created,ready,tries) VALUES(?,?,?,?,?,?,?,?,'queued',?,?,0)",randomUUID(),o,u,id,language,source,backend,version,now,now)
  return status(o,u,id)
 }
 async function next(backend,judge){
  const now=Date.now()
  if(!get("SELECT 1 FROM practice_submissions WHERE backend=? AND state IN ('queued','running') AND ready<=? LIMIT 1",backend,now))return false
  update("UPDATE practice_submissions SET state='finished',verdict='Judge unavailable',source='',finished=? WHERE backend=? AND ready<=? AND state IN ('queued','running') AND (tries>=3 OR created<? OR suite<>?)",now,backend,now,now-1800000,version)
  const lock=db.postgres?' FOR UPDATE SKIP LOCKED':''
  const job=get(`UPDATE practice_submissions SET state='running',tries=tries+1,ready=?
   WHERE ticket=(SELECT ticket FROM practice_submissions WHERE backend=? AND state IN ('queued','running') AND ready<=? AND tries<3 AND suite=? ORDER BY created LIMIT 1${lock}) RETURNING *`,now+lease,backend,now,version)
  if(!job)return false
  const match=" WHERE ticket=? AND tries=? AND state='running'"
  const finish=verdict=>update("UPDATE practice_submissions SET verdict=?,finished=?,state='finished',source=''"+match,verdict,Date.now(),job.ticket,job.tries)
  try{
   const cases=suite(catalog.find(p=>p.id===job.slug))
   for(const example of cases){
    if(!update('UPDATE practice_submissions SET ready=?'+match,Date.now()+lease,job.ticket,job.tries))return true
    const verdict=await judge(job.language,job.source,example,true)
    if(!verdicts.includes(verdict))throw Error('Invalid result')
    if(verdict!=='Accepted'){finish(verdict);return true}
   }
   finish('Accepted')
  }catch{
   console.warn('Practice judge unavailable',job.ticket,'attempt',job.tries)
   if(job.tries>=3)finish('Judge unavailable')
   else update("UPDATE practice_submissions SET state='queued',ready=?"+match,Date.now()+5000*job.tries,job.ticket,job.tries)
  }
  return true
 }
 return {status,submit,next,expire}
}

export function startJudge(db,backend,judge){
 const queue=submissions(db)
 let stopped=false,timer
 async function tick(){
  let busy=false
  try{busy=await queue.next(backend,judge)}
  catch{console.error('Practice queue unavailable')}
  if(!stopped)timer=setTimeout(tick,busy?50:2000).unref()
 }
 timer=setTimeout(tick,1000).unref()
 return ()=>{stopped=true;clearTimeout(timer)}
}
