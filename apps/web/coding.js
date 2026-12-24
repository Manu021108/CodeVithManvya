export function coding(box,state,request,esc,refresh){
 const staff=state.role!=='Student'
 const tasks=state.tasks
 const status=t=>staff? (t.total-t.reviewed)+' awaiting review / '+t.total+' submitted':
  t.grade!=null?t.grade+'/100':t.submitted?'In review':t.saved?'Draft':'Open'
 const workspace=state.orgs.find(x=>x.id===state.o)
 const schedule=t=>[t.opens?'Opens '+new Date(t.opens).toLocaleString():'',t.closes?'Closes '+new Date(t.closes).toLocaleString():''].filter(Boolean).join(' · ')
 const locked=t=>!staff&&t.opens>state.now
 const closed=t=>t.closes&&t.closes<=state.now
 const verdict=v=>!v?'':v.state==='complete'?(v.passed===v.total?'Accepted':'Not all cases passed')+' · '+v.passed+' / '+v.total:v.state==='failed'?'Judge unavailable · contact your trainer':'Checking submission…'
 async function execute(button,output,body){
  button.disabled=true
  output.textContent='Running in Docker…'
  try{
   const {results}=await request('trial',body)
   output.innerHTML=results.map((r,i)=>`<div class="caseResult"><strong>Case ${i+1} · ${r.error?'Execution error':r.passed==null?'Output':r.passed?'Passed':'Wrong answer'}</strong>
    <pre>${esc(r.error||r.output||'(empty output)')}</pre>${r.passed===false&&r.expected!=null?'<p>Expected</p><pre>'+esc(r.expected)+'</pre>':''}
    ${r.stderr?'<pre>'+esc(r.stderr)+'</pre>':''}</div>`).join('')
  }catch(err){output.textContent=err.message}
  finally{button.disabled=false}
 }
 box.innerHTML=`<section class="consoleHero"><div><small>${esc(workspace.name)} / CODE STUDIO</small><h3>Coding challenges</h3>
 <p>${state.localCollege?'Run custom input and sample cases. Final submissions are checked against all configured cases.':state.judging?'Submissions are checked by the external judge.':'Submissions are reviewed manually.'}</p></div>
 ${staff?'<button class="primary" id="newTask">New challenge</button>':''}</section>
 <div class="row"><strong>${tasks.length} coding tests</strong><button id="refreshTasks">Refresh</button></div>
 ${tasks.map(t=>`<div class="row"><div><strong>${esc(t.title)}</strong><p>${t.language} · ${status(t)}</p><small>${schedule(t)}</small></div>
 <button data-task="${t.id}" ${locked(t)?'disabled':''}>${staff?'Review':locked(t)?'Scheduled':t.submitted?'View':closed(t)?'Closed':'Open'}</button></div>`).join('')||'<p class="empty">No coding tests published in this workspace yet.</p>'}`
 box.querySelector('#refreshTasks').onclick=refresh
 if(staff)box.querySelector('#newTask').onclick=()=>{
  box.innerHTML=`<form class="taskBuilder"><div class="row"><h3>New coding test</h3><button type="button" id="sample">Load Python example</button></div>
   <small>01 / PROBLEM</small>
   <div class="examGrid"><label>Title<input name="title" required maxlength="160"></label>
   <label>Language<select name="language">${['Python','JavaScript','Java','C','C++'].map(x=>'<option>'+x+'</option>').join('')}</select></label></div>
   <label>Instructions, examples and grading criteria<textarea name="prompt" required rows="6" maxlength="5000" placeholder="Describe the task, input, constraints and expected output."></textarea></label>
   <label>Starter code (optional)<textarea class="editor" name="starter" rows="5" spellcheck="false" maxlength="5000"></textarea></label>
   ${state.judging?`<small>02 / TEST CASES</small><p>Samples are visible to students. Hidden checks run on final submission. Leave the list empty for manual grading.</p>
    <div id="cases"></div><div class="examGrid"><button type="button" id="addSample">+ Sample case</button><button type="button" id="addHidden">+ Hidden case</button></div>`:''}
   <label>Reference program (optional, staff only)<textarea class="editor" name="reference" rows="6" spellcheck="false" maxlength="24000"></textarea></label>
   ${state.localCollege?'<button type="button" id="verifyProgram">Verify reference against all cases</button><div id="verification" role="status"></div>':''}
   <small>03 / TEST WINDOW</small>
   <div class="examGrid"><label>Opens (optional)<input type="datetime-local" name="opens"></label><label>Closes (optional)<input type="datetime-local" name="closes"></label></div>
   <p>Local time · ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}. One final submission per student in ${esc(workspace.name)}. Save drafts before closing.</p>
   <button class="primary">Publish to students</button></form>`
  const form=box.querySelector('form'),fields=form.elements,list=form.querySelector('#cases')
  const cases=()=>list?[...list.children].map(row=>({sample:row.querySelector('select').value==='sample',input:row.querySelector('.stdin').value,output:row.querySelector('.expected').value})):[]
  function changed(){form.dataset.dirty='true';if(form.querySelector('#verification'))form.querySelector('#verification').replaceChildren()}
  form.oninput=changed
  function add(sample,input='',output=''){
   if(list.children.length>=10)throw Error('Maximum 10 cases per test.')
   const row=document.createElement('fieldset')
   row.innerHTML='<div class="row"><select aria-label="Case visibility"><option value="sample">Sample · visible</option><option value="hidden">Hidden · judge only</option></select><button type="button">Remove</button></div><div class="examGrid"><label>Input<textarea class="stdin" maxlength="4000" rows="3" spellcheck="false"></textarea></label><label>Expected output<textarea class="expected" maxlength="4000" rows="3" spellcheck="false"></textarea></label></div>'
   row.querySelector('select').value=sample?'sample':'hidden'
   row.querySelector('.stdin').value=input
   row.querySelector('.expected').value=output
   row.querySelector('button').onclick=()=>{row.remove();changed()}
   list.append(row)
   changed()
  }
  if(list){
   form.querySelector('#addSample').onclick=()=>add(true)
   form.querySelector('#addHidden').onclick=()=>add(false)
  }
  if(state.localCollege)form.querySelector('#verifyProgram').onclick=e=>execute(e.currentTarget,form.querySelector('#verification'),{mode:'verify',source:fields.reference.value,language:fields.language.value,tests:cases()})
  form.querySelector('#sample').onclick=async()=>{
   if(form.dataset.dirty&&!confirm('Replace this draft with the Python example?'))return
   const example=await request('challenge-example')
   fields.language.value='Python'
   fields.title.value='Net change'
   fields.prompt.value='Read space-separated integer changes from one line. Print the total change.\nExample input: 8 -3 2\nExpected output: 7'
   fields.starter.value='# Read the changes and print their sum\n'
   fields.reference.value=example.reference
   if(list){list.replaceChildren();example.tests.forEach((t,i)=>add(i===0,t.input,t.output))}
   changed()
  }
  form.onsubmit=async e=>{
   e.preventDefault()
   const data=Object.fromEntries(new FormData(form))
   for(const k of ['opens','closes'])data[k]=data[k]?Date.parse(data[k]):null
   if(cases().length)data.tests=cases()
   const button=form.querySelector('.primary')
   button.disabled=true
   try{await request('challenge',data);delete form.dataset.dirty;await refresh()}
   finally{button.disabled=false}
  }
 }
 box.querySelectorAll('[data-task]').forEach(btn=>btn.onclick=()=>open(+btn.dataset.task))
 async function open(id){
  const {task,solution:s,submissions,reference,verdict:result}=await request('task',{id})
  if(!box.isConnected)return
  box.innerHTML=`<button id="back">All challenges</button><div class="split"><article>
   <small>${task.language} / ${task.testCount?task.testCount+' TEST CASES':'MANUAL REVIEW'}</small><h2>${esc(task.title)}</h2>
   <div class="prose">${esc(task.prompt)}</div><p>${schedule(task)}</p>
   ${task.examples.map((t,i)=>`<details open><summary>${t.sample?'Sample':'Hidden'} ${i+1}</summary>Input<pre>${esc(t.input)}</pre>Expected output<pre>${esc(t.output)}</pre></details>`).join('')}</article><section id="work"></section></div>`
  const work=box.querySelector('#work')
  box.querySelector('#back').onclick=refresh
  if(staff){
   work.innerHTML=submissions.map(x=>`<details><summary>${esc(x.email)} &middot; ${x.grade==null?'Pending':x.grade+'/100'}</summary>
    ${x.state?'<p>Case results: '+(x.state==='complete'?x.passed+' / '+x.total+' passed':esc(x.state))+'</p>':''}
    <pre>${esc(x.source)}</pre>
    ${x.grade==null?`<form data-student="${x.student}"><label>Score out of 100<input type="number" name="grade" min="0" max="100" required></label>
    <label>Feedback<textarea rows="5" maxlength="2000" required name="feedback"></textarea></label>
    <button class="primary">Release grade</button></form>`:'<p class="prose">'+esc(x.feedback)+'</p>'}</details>`).join('')||'<p>No submissions yet.</p>'
   const reload=document.createElement('button')
   reload.textContent='Refresh checks'
   reload.onclick=()=>open(id)
   work.prepend(reload)
   if(reference){
    const result=reference.state==='manual'?'Manual comparison only':reference.state==='complete'?
     reference.passed+' / '+reference.total+' cases passed':'Private checks · '+reference.state
    box.querySelector('article').insertAdjacentHTML('beforeend',`<h3>Reference program</h3><small>STAFF ONLY</small><pre>${esc(reference.source)}</pre><p>${esc(result)}</p>`)
   }
   work.querySelectorAll('form').forEach(f=>f.onsubmit=async e=>{
    e.preventDefault()
    if(!confirm('Release this final grade and feedback to the student?'))return
    await request('review',{id,student:+f.dataset.student,grade:+f.elements.grade.value,feedback:f.elements.feedback.value})
    await open(id)
   })
   return
  }
  if(s?.submitted){
   work.innerHTML=`<h3>${s.grade==null?'Awaiting trainer review':s.grade+'/100'}</h3>
    <p class="prose">${esc(s.feedback??'')}</p><pre>${esc(s.source)}</pre>`
   if(result){
    const status=document.createElement('p')
    status.setAttribute('role','status')
    status.textContent=verdict(result)
    work.prepend(status)
    const poll=async()=>{
     if(!status.isConnected)return
     const latest=(await request('task',{id})).verdict
     status.textContent=verdict(latest)
     if(['queued','running'].includes(latest?.state))setTimeout(poll,2500)
    }
    if(['queued','running'].includes(result.state))setTimeout(poll,2500)
   }
   return
  }
  if(closed(task)){
   work.innerHTML='<h3>Test closed</h3><p>No final submission.</p><pre>'+esc(s?.source||'')+'</pre>'
   return
  }
  work.innerHTML=`<label>Solution<textarea class="editor" wrap="off" spellcheck="false" autocapitalize="off" maxlength="30000" rows="20"></textarea></label>
   <div class="row"><span role="status">Draft</span><button id="save">Save draft</button><button class="primary" id="turnin">Submit</button></div>`
  const editor=work.querySelector('textarea'),notice=work.querySelector('span')
  if(state.localCollege){
   editor.maxLength=24000
   work.insertAdjacentHTML('beforeend',`<label>Custom input<textarea id="programInput" maxlength="4000" rows="3"></textarea></label>
    <div class="row"><button id="customRun">Run code</button><button id="sampleRun" ${task.examples.length?'':'disabled'}>Run samples</button></div>
    <div id="programResult" role="status"></div>`)
   const input=work.querySelector('#programInput')
   input.value=task.examples[0]?.input||''
   for(const [selector,mode] of [['#customRun','custom'],['#sampleRun','samples']]){
    work.querySelector(selector).onclick=e=>execute(e.currentTarget,work.querySelector('#programResult'),{id,mode,source:editor.value,input:input.value})
   }
  }
  editor.dataset.language=task.language
  editor.value=s?.source??task.starter
  let revision=s?.revision??0,delay,queue=Promise.resolve(),dirty=false
  function save(final=false){
   clearTimeout(delay)
   const source=editor.value
   notice.textContent='Saving...'
   queue=queue.then(async()=>{
    try{
     const result=await request(final?'turnin':'draft',{id,source,revision})
     revision=result.revision
     dirty=source!==editor.value
     notice.textContent=dirty?'Unsaved changes':'Saved'
     if(final)await open(id)
    }catch(err){
     notice.textContent='Save failed'
     editor.readOnly=false
     work.querySelectorAll('button').forEach(b=>b.disabled=false)
     document.querySelector('#error').textContent=err.message
    }
   })
  }
  editor.oninput=()=>{
   dirty=true
   notice.textContent='Unsaved changes'
   clearTimeout(delay)
   delay=setTimeout(()=>save(),500)
  }
  editor.onkeydown=e=>{
   if((e.ctrlKey||e.metaKey)&&e.key==='s'&&!editor.readOnly){e.preventDefault();save()}
  }
  work.querySelector('#save').onclick=()=>save()
  work.querySelector('#turnin').onclick=()=>{
   if(!confirm('Submit your final code? You cannot edit after submission.'))return
   editor.readOnly=true
   work.querySelectorAll('button').forEach(b=>b.disabled=true)
   save(true)
  }
  box.querySelector('#back').onclick=async()=>{if(dirty)save();await queue;if(!dirty)await refresh()}
 }
}
