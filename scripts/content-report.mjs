import {catalog} from '../apps/api/catalog.mjs'
import {writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
execFileSync(process.execPath,['--test','tests/catalog.test.mjs'],{stdio:'inherit'})
const targets={"Arrays":100,"Strings":90,"Searching and Sorting":70,"Hashing":50,"Two Pointers":45,"Sliding Window":45,"Linked Lists":60,"Stacks and Queues":65,"Recursion and Backtracking":70,"Trees and Binary Search Trees":100,"Graphs":100,"Dynamic Programming":140,"Greedy Algorithms":60,"Heaps and Priority Queues":45,"Tries":25,"Bit Manipulation":40,"Mathematics and Number Theory":45,"Disjoint Set Union":25,"Segment Trees and Fenwick Trees":35,"Advanced and Mixed Patterns":40}
const report={target:1250,published:0,preview:catalog.length,remainingForAcceptance:1250,
 provenance:'Original CodeVthManvya exercises, batch 01',review:'Pending independent editorial review',
 checks:'JS differential tests on 209 inputs, 3 examples and one 100000-element integer-output smoke check per exercise. Results compared across exercises for identical vectors.',
 missing:['C','C++','Java','Python','mutant testing','memory and timing limits','full boundary review','example explanations','independent content review'],
 categories:Object.entries(targets).map(([topic,minimum])=>({topic,minimum,preview:catalog.filter(x=>x.topic===topic).length})),
 problems:catalog.map(({id,title,topic,difficulty})=>({id,title,topic,difficulty,version:1,status:'preview',javascriptChecks:'passed'}))}
writeFileSync('CONTENT_MANIFEST.json',JSON.stringify(report,null,2)+'\n')
