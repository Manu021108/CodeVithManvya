import {processNext} from './adapter.mjs'
import {runPractice} from './practice.mjs'

export function validateTests(tests,check){
 check(Array.isArray(tests)&&tests.length>=1&&tests.length<=10,'Add 1 to 10 cases.')
 return tests.map(test=>{
  check(test&&typeof test.input==='string'&&test.input.length<=4000&&typeof test.output==='string'&&test.output.length<=4000,'Each case needs input and expected output of at most 4,000 characters.')
  return {input:test.input,output:test.output,sample:test.sample===true}
 })
}

const normalize=text=>text.replaceAll('\r\n','\n').trim()
async function execute(language,source,test){
 const result=await runPractice({language,source,mode:'hidden'},test.input)
 if(result.compileError)return {error:result.compileError,passed:false}
 const item=result.cases[0]
 return {...item,expected:test.output,passed:test.output==null?undefined:!item.error&&normalize(item.output)===normalize(test.output)}
}

// Only public cases or staff-authored drafts may be returned to the browser.
export async function trial({language,source,tests}){
 const results=[]
 for(const test of tests)results.push(await execute(language,source,test))
 return {results}
}

export function startCollegeJudge(db){
 let timer,stopped=false
 const judge=async(language,source,test)=>(await execute(language,source,test)).passed
 async function tick(){
  let busy=false
  try{
   busy=await processNext(db,judge)
   if(!stopped)busy=await processNext(db,judge,true)||busy
  }catch{console.error('College judge queue unavailable')}
  if(!stopped)timer=setTimeout(tick,busy?100:1800).unref()
 }
 timer=setTimeout(tick,1000).unref()
 return ()=>{stopped=true;clearTimeout(timer)}
}
