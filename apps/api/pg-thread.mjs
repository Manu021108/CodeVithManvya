import {workerData} from 'node:worker_threads'
import {connect} from './postgres.mjs'
const {port,signal}=workerData
let db
port.on('message',async msg=>{
 try{
  db??=await connect()
  if(msg.close){await db.close();port.postMessage({});port.close()}
  else{
   const result=await db.query(msg.sql,msg.args)
   port.postMessage({rows:result.rows,changes:result.rowCount??result.affectedRows})
  }
 }catch(e){
  if(e.code!=='EADDRINUSE'||!process.env.PGLITE_DIR||process.env.DATABASE_URL)console.error('PostgreSQL operation failed',e.code||'connection error',msg.sql?.slice(0,45))
  port.postMessage({error:e.code||'DB_ERROR'})
 }finally{
  Atomics.store(signal,0,1)
  Atomics.notify(signal,0)
 }
})
