import {test} from 'node:test'
import assert from 'node:assert/strict'
import {catalog} from '../apps/api/catalog.mjs'
let seed=711
const next=()=>seed=(seed*16807)%2147483647
const cases=[[0],[-100],[100],[0,0,0],[-3,-4,-1],[1,2,3,4],[5,5,5,5],[1,2,2,1],[100,-100,99,-99]]
for(let i=0;i<200;i++)cases.push(Array.from({length:1+next()%10},()=>next()%13-6))
test('no repeated IDs, statements or matching result vectors',()=>{
 for(const f of [x=>x.id,x=>x.prompt,x=>cases.map(a=>x.solve(a)).join(',')])assert.equal(new Set(catalog.map(f)).size,catalog.length)
})
for(const p of catalog)test(p.title,()=>{
 for(const a of cases)assert.equal(p.solve(a)+0,p.oracle(a)+0,a.join(' '))
 for(const s of p.samples)assert.equal(String(p.solve(s.input.split(' ').map(Number))),s.output)
 assert.ok(Number.isSafeInteger(p.solve(Array(100000).fill(100))))
})
