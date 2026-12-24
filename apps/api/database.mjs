import {Worker,MessageChannel,receiveMessageOnPort} from 'node:worker_threads'
import {DatabaseSync} from 'node:sqlite'

// Keep each synchronous business transaction on one dedicated PostgreSQL connection.
export function openDatabase(){
 if(!process.env.DATABASE_URL&&!process.env.PGLITE_DIR)return new DatabaseSync(process.env.DB||'local.sqlite')
 const {port1,port2}=new MessageChannel()
 const signal=new Int32Array(new SharedArrayBuffer(4))
 const worker=new Worker(new URL('./pg-thread.mjs',import.meta.url),{execArgv:[],workerData:{port:port2,signal},transferList:[port2]})
 worker.unref()
 let failed=false
 function request(msg){
  if(failed)throw Object.assign(Error("Database disconnected"),{code:"DB_ERROR"})
  Atomics.store(signal,0,0)
  port1.postMessage(msg)
  if(Atomics.wait(signal,0,0,30000)==='timed-out'){
   failed=true
   worker.terminate()
   throw Object.assign(Error('Database timeout'),{code:'DB_TIMEOUT'})
  }
  const result=receiveMessageOnPort(port1).message
  if(result.error)throw Object.assign(Error('Database operation failed'),{code:result.error})
  return result
 }
 function prepare(query){
  let index=0
  let sql=query.replace(/\?/g,()=>'$'+(++index))
   .replace('PRAGMA user_version','SELECT version AS user_version FROM schema_version')
   .replaceAll('json_array_length(ids)','json_array_length(ids::json)')
   .replaceAll('SELECT value FROM json_each(audience)','SELECT value::bigint FROM json_array_elements_text(audience::json)')
  if(/^INSERT INTO (org|users|questions|exams|challenges)\(/.test(sql))sql+=' RETURNING id'
  const queryDB=args=>request({sql,args})
  return {
   all:(...a)=>queryDB(a).rows,
   get:(...a)=>queryDB(a).rows[0],
   run:(...a)=>{const r=queryDB(a);return {changes:r.changes,lastInsertRowid:r.rows[0]?.id}}
  }
 }
 return {prepare,postgres:true,isTransaction:false,
  exec(sql){
   if(sql==='BEGIN IMMEDIATE'){
    request({sql:'BEGIN'})
    this.isTransaction=true
    if(process.env.DATABASE_URL)request({sql:'SELECT pg_advisory_xact_lock(317008)'})
   }else{
    request({sql})
    if(['ROLLBACK','COMMIT'].includes(sql))this.isTransaction=false
   }
  },
  close(){request({close:true});port1.close()}
 }
}
