const starters={
 Python:`a = list(map(int, input().split()))

# Replace this example with your solution
print(sum(a))`,
 'C++':`#include <iostream>
using namespace std;

int main() {
    long long x, total = 0;
    while (cin >> x) total += x;
    // Replace the sum with your solution
    cout << total << '\\n';
}`,
 C:`#include <stdio.h>

int main(void) {
    long long x, total = 0;
    while (scanf("%lld", &x) == 1) total += x;
    // Replace the sum with your solution
    printf("%lld\\n", total);
    return 0;
}`,
 Java:`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner in = new Scanner(System.in);
        long total = 0;
        while (in.hasNextLong()) total += in.nextLong();
        // Replace the sum with your solution
        System.out.println(total);
    }
}`,
 JavaScript:`const a = require('node:fs').readFileSync(0, 'utf8')
    .trim().split(/\\s+/).map(Number)

// Replace the sum with your solution
console.log(a.reduce((sum, x) => sum + x, 0))`
}
const marker='#!practice-v1\n'
export function setupRunner(f,x,draft,request){
 const editor=f.elements.source
 const language=f.querySelector('#language')
 const input=f.querySelector('#stdin')
 const result=f.querySelector('#runResult')
 const run=f.querySelector('#runCode'),test=f.querySelector('#testCode')
 const drafts=new Map()
 let current='Python'
 if(draft.revision){
  if(draft.source.startsWith(marker)){
   const saved=JSON.parse(draft.source.slice(marker.length))
   current=saved.language
   for(const [key,value] of Object.entries(saved.files))drafts.set(key,value)
  }else{
   current='JavaScript'
   drafts.set(current,draft.source)
  }
 }
 for(const name of Object.keys(starters))language.add(new Option(name,name))
 language.value=current
 editor.value=drafts.get(current)??starters[current]
 input.value=x.samples[0].input
 input.oninput=event=>event.stopPropagation()
 language.onchange=()=>{
  drafts.set(current,editor.value)
  current=language.value
  editor.value=drafts.get(current)??starters[current]
  editor.setSelectionRange(0,0)
  editor.dispatchEvent(new Event('input',{bubbles:true}))
  result.textContent=''
 }
 const submit=f.querySelector('#submitCode'),status=f.querySelector('#judgement')
 const remote=draft.judge==='remote'
 const info=remote?'Remote judge':'Local Docker'
 let timer
 function show(job){
  clearTimeout(timer)
  if(!f.isConnected)return
  submit.disabled=draft.judge==='off'||!!job&&job.state!=='finished'
  if(!job){
   status.textContent=draft.judge==='off'?'Judge disabled':info+' · Submit checks examples and hidden cases.'
   return
  }
  const label=job.verdict||(job.state==='queued'?'Queued':'Judging…')
  status.textContent='Latest submission · '+job.language+' · '+(job.backend==='remote'?'Remote':'Local')+' · '+label
  status.className=job.verdict?(job.verdict==='Accepted'?'success':'failed'):''
  if(!job.verdict)timer=setTimeout(poll,3000)
 }
 async function poll(){
  if(!f.isConnected)return
  try{show((await request('practice-status',{id:x.id})).latest)}
  catch{status.textContent='Status unavailable. Reopen this problem to check your submission.'}
 }
 submit.onclick=async()=>{
  if(remote&&!confirm('Send this solution to the configured remote judge for evaluation?'))return
  submit.disabled=true
  status.textContent='Submitting…'
  try{show(await request('practice-submit',{id:x.id,language:current,source:editor.value}))}
  catch(err){status.textContent=err.message;submit.disabled=false}
 }
 show(draft.latest)
 async function execute(mode){
  if(run.disabled)return
  const source=editor.value,stdin=input.value
  const start=performance.now()
  run.disabled=test.disabled=language.disabled=true
  result.textContent='Running '+current+'…'
  try{
   const response=await request('practice-run',{id:x.id,language:current,source,mode,input:stdin})
   if(response.compileError){result.textContent='Compilation failed\n'+response.compileError;return}
   const cases=response.cases
   const summary=mode==='custom'?'Custom run':cases.filter(c=>c.passed).length+' / '+cases.length+' tests passed'
   result.textContent=summary+'  ·  '+((performance.now()-start)/1000).toFixed(2)+' s\n'
   cases.forEach((c,i)=>{
    const line=document.createElement('div')
    line.className=c.error||c.passed===false?'failed':'success'
    const title=mode==='samples'?'Case '+(i+1)+(c.passed?'  ✓ Passed':'  ✗ Failed')+'\nInput     '+x.samples[i].input+'\nExpected  '+c.expected+'\n':''
    line.textContent=title+(c.error?'Error     '+c.error:'Output    '+(c.output.trimEnd()||'(empty)'))+(c.stderr?'\nStderr    '+c.stderr:'')
    result.append(line)
   })
   if(source!==editor.value||mode==='custom'&&stdin!==input.value)result.append('Showing results from before your edits.')
  }catch(err){result.textContent=err.message}
  finally{run.disabled=test.disabled=language.disabled=false}
 }
 run.onclick=()=>execute('custom')
 test.onclick=()=>execute('samples')
 editor.addEventListener('keydown',event=>{
  if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){
   event.preventDefault()
   execute(event.shiftKey?'samples':'custom')
  }
 })
 return ()=>{
  drafts.set(current,editor.value)
  return marker+JSON.stringify({language:current,files:Object.fromEntries(drafts)})
 }
}
