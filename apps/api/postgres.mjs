import {createServer} from 'node:net'
import {createHash} from 'node:crypto'
import {realpathSync,mkdirSync} from 'node:fs'
import {Client,types} from 'pg'
export async function connect(env=process.env){
 if(env.DATABASE_URL){
  types.setTypeParser(20,Number)
  types.setTypeParser(1700,Number)
  const client=new Client({connectionString:env.DATABASE_URL,connectionTimeoutMillis:7000,statement_timeout:15000})
  await client.connect()
  return {query:(q,a)=>client.query(q,a),exec:q=>client.query(q),close:()=>client.end()}
 }
 if(!env.PGLITE_DIR)throw Error('Set DATABASE_URL or PGLITE_DIR')
 const {PGlite}=await import('@electric-sql/pglite')
 const dir=env.PGLITE_DIR
 mkdirSync(dir,{recursive:true})
 const name=createHash('sha256').update(realpathSync(dir).toLowerCase()).digest('hex').slice(0,24)
 const lock=createServer(socket=>socket.destroy())
 await new Promise((resolve,reject)=>{
  lock.once('error',reject)
  lock.listen(process.platform==='win32'?String.raw`\\.\pipe\cv-`+name:'/tmp/cv-'+name+'.sock',resolve)
 })
 lock.unref()
 const db=new PGlite(dir)
 await db.waitReady
 return {query:(q,a)=>db.query(q,a),exec:q=>db.exec(q),close:async()=>{await db.close();lock.close()}}
}
