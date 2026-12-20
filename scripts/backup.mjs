import {DatabaseSync,backup} from 'node:sqlite'
import {resolve} from 'node:path'
import {openSync,closeSync} from 'node:fs'
const [action,src,out]=process.argv.slice(2)
if(!['backup','restore'].includes(action)||!src||!out)throw Error('Usage: node scripts/backup.mjs backup|restore source.sqlite new.sqlite')
const input=new DatabaseSync(resolve(src),{readOnly:true})
function verify(db){
 if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||db.prepare('PRAGMA foreign_key_check').get())throw Error('Invalid database')
 db.prepare('SELECT 1 FROM member JOIN org ON member.o=org.id LIMIT 1').get()
}
verify(input)
closeSync(openSync(resolve(out),'wx',0o600))
await backup(input,resolve(out))
input.close()
const copy=new DatabaseSync(resolve(out))
if(action==='restore'){
 copy.exec('BEGIN;DELETE FROM sessions;DELETE FROM invites;')
 if(copy.prepare('PRAGMA user_version').get().user_version>=8)copy.exec('DELETE FROM proofs;DELETE FROM enroll;')
 copy.exec('COMMIT;')
}
verify(copy)
copy.close()
console.log(action,'verified')
