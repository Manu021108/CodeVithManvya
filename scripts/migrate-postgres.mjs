import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {connect} from '../apps/api/postgres.mjs'
import {createHash} from 'node:crypto'
const source=process.argv[2]
if(!source)throw Error('Supply a version 8 SQLite path or --empty')
const embedded=source==='--embedded'
if(embedded&&(!process.argv[3]||!process.env.DATABASE_URL&&!process.env.PGLITE_DIR))throw Error('Specify an embedded source directory and a destination')
const from=embedded?await connect({PGLITE_DIR:process.argv[3]}):null
const sqlite=embedded||source==='--empty'?null:new DatabaseSync(source,{readOnly:true})
const pg=await connect()
const hash=row=>createHash('sha256').update(JSON.stringify(row)).digest('hex')
try{
 if(sqlite){
  sqlite.exec('BEGIN')
  if(sqlite.prepare('PRAGMA user_version').get().user_version!==8||
    sqlite.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||
    sqlite.prepare('PRAGMA foreign_key_check').get())throw Error('Source validation failed')
 }
 if(from&&(await from.query('SELECT version FROM schema_version')).rows[0]?.version!==8)throw Error('Expected embedded schema 8')
 await pg.query('BEGIN')
 if((await pg.query("SELECT 1 FROM information_schema.tables WHERE table_schema=current_schema() LIMIT 1")).rows.length)throw Error('Destination must be empty')
 const schema=readFileSync(new URL('../packages/database/postgres.sql',import.meta.url),'utf8')
 await pg.exec(schema)
 await pg.exec(readFileSync(new URL('../packages/database/practice-judge.sql',import.meta.url),'utf8'))
 const tables=[...schema.matchAll(/CREATE TABLE (\w+)\(/g)].map(m=>m[1]).filter(t=>t!=='schema_version')
 if(sqlite||from){
  const names=from?(await from.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name<>'schema_version'")).rows.map(r=>r.table_name):sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(r=>r.name)
  if(!names.includes('coding_windows'))tables.splice(tables.indexOf('coding_windows'),1)
  if(!names.includes('exam_settings'))tables.splice(tables.indexOf('exam_settings'),1)
  if(names.includes('practice_submissions'))tables.push('practice_submissions')
  if(names.sort().join()!==[...tables].sort().join())throw Error('Unexpected source tables')
  for(const table of tables){
   // Invalidate login and reset material at cutover.
   if(['sessions','proofs','enroll'].includes(table))continue
   const columns=from?(await from.query("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position",[table])).rows.map(r=>r.column_name):sqlite.prepare('PRAGMA table_info('+table+')').all().map(r=>r.name)
   if(columns.some(c=>!/^\w+$/.test(c)))throw Error('Unexpected column')
   const fields=columns.join(',')
   const expected=[]
   const rows=from?(await from.query('SELECT '+fields+' FROM '+table+(columns.includes('id')?' ORDER BY id':''))).rows:sqlite.prepare('SELECT '+fields+' FROM '+table+' ORDER BY rowid').iterate()
   for(const row of rows){
    const values=columns.map(c=>row[c])
    await pg.query('INSERT INTO '+table+'('+fields+') VALUES('+values.map((_,i)=>'$'+(i+1)).join(',')+')',values)
    expected.push(hash(values))
   }
   const actual=(await pg.query('SELECT '+fields+' FROM '+table)).rows.map(r=>hash(columns.map(c=>r[c])))
   if(actual.sort().join()!==expected.sort().join())throw Error('Mismatch in '+table)
   if(columns.includes('id'))await pg.query("SELECT setval(pg_get_serial_sequence('"+table+"','id'),COALESCE(MAX(id),0)+1,false) FROM "+table)
   console.log(table,actual.length,'verified')
  }
 }
 await pg.query('COMMIT')
 console.log('PostgreSQL schema 8 committed')
}catch(e){
 await pg.query('ROLLBACK').catch(()=>{})
 console.error('Migration failed',e.code||e.message)
 process.exitCode=1
}finally{sqlite?.close();await from?.close();await pg.close()}
