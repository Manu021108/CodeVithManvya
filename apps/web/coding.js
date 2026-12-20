export function coding(box,state,request,esc,refresh){
 const staff=state.role!=='Student'
 const tasks=state.tasks
 const status=t=>staff? (t.total-t.reviewed)+' awaiting review / '+t.total+' submitted':
  t.grade!=null?t.grade+'/100':t.submitted?'In review':t.saved?'Draft':'Open'
 box.innerHTML=`<div class="row"><div><strong>Coding challenges</strong>
   <p>${state.judging?'Submitted solutions may be sent to a separate judge for private checks. Trainers release final grades.':'Manual review by your trainer. Code is stored as text and never executed here.'}</p></div>
   ${staff?'<button class="primary" id="newTask">New challenge</button>':''}</div>
   ${tasks.map(t=>`<div class="row"><div><strong>${esc(t.title)}</strong><p>${t.language} &middot; ${status(t)}</p></div>
   <button data-task="${t.id}">${staff?'Review':t.submitted?'View':'Open'}</button></div>`).join('')||'<p class="empty">No challenges published yet.</p>'}`
 if(staff)box.querySelector('#newTask').onclick=()=>{
  box.innerHTML=`<form><h3>New challenge</h3>
   <button type="button" id="sample">Load Python example</button>
   <label>Title<input name="title" required maxlength="160"></label>
   <label>Language<select name="language">${['Python','JavaScript','Java','C','C++'].map(x=>'<option>'+x+'</option>').join('')}</select></label>
   <label>Instructions, examples and grading criteria<textarea name="prompt" required rows="7" maxlength="5000"></textarea></label>
   <label>Starter code (optional)<textarea class="editor" name="starter" rows="7" spellcheck="false" maxlength="5000"></textarea></label>
   ${state.judging?'<label>Private checks (optional JSON array)<textarea name="tests" rows="5" placeholder=\'[{"input":"1 2","output":"3"}]\'></textarea></label>':''}
   <label>Reference program (optional, staff only)<textarea class="editor" name="reference" rows="7" spellcheck="false" maxlength="30000"></textarea></label>
   <p>${state.judging?'After publication, the judge checks this program against any private tests. View results in Review.':'For manual comparison during review. Automatic judging is off.'}</p>
   <button class="primary">Publish to students</button></form>`
  box.querySelector('#sample').onclick=async()=>{
   const fields=box.querySelector('form').elements
   const example=await request('challenge-example')
   if(!box.isConnected)return
   if(([...fields].some(x=>x.value&&x.name&&x.name!=='language')||fields.language.value!=='Python')&&!confirm('Replace this draft with the Python example?'))return
   fields.language.value='Python'
   fields.title.value='Net change'
   fields.prompt.value='Read space-separated integer changes from one line. Print the total change.\nExample input: 8 -3 2\nExpected output: 7'
   fields.starter.value='# Read the changes and print their sum\n'
   fields.reference.value=example.reference
   if(fields.tests)fields.tests.value=JSON.stringify(example.tests,null,2)
  }
  box.querySelector('form').onsubmit=async e=>{
   e.preventDefault()
   const data=Object.fromEntries(new FormData(e.target))
   if(data.tests)try{data.tests=JSON.parse(data.tests)}catch{throw Error('Check the private tests JSON format')}
   await request('challenge',data)
   await refresh()
  }
 }
 box.querySelectorAll('[data-task]').forEach(btn=>btn.onclick=()=>open(+btn.dataset.task))
 async function open(id){
  const {task,solution:s,submissions,reference}=await request('task',{id})
  if(!box.isConnected)return
  box.innerHTML=`<button id="back">All challenges</button><div class="split"><article>
   <small>${task.language} / MANUAL REVIEW</small><h2>${esc(task.title)}</h2>
   <div class="prose">${esc(task.prompt)}</div></article><section id="work"></section></div>`
  const work=box.querySelector('#work')
  box.querySelector('#back').onclick=refresh
  if(staff){
   work.innerHTML=submissions.map(x=>`<details><summary>${esc(x.email)} &middot; ${x.grade==null?'Pending':x.grade+'/100'}</summary>
    ${x.state?'<p>Private checks: '+(x.state==='complete'?x.passed+' / '+x.total+' passed':esc(x.state))+'</p>':''}
    <pre>${esc(x.source)}</pre>
    ${x.grade==null?`<form data-student="${x.student}"><label>Score out of 100<input type="number" name="grade" min="0" max="100" required></label>
    <label>Feedback<textarea rows="5" maxlength="2000" required name="feedback"></textarea></label>
    <button class="primary">Release grade</button></form>`:'<p class="prose">'+esc(x.feedback)+'</p>'}</details>`).join('')||'<p>No submissions yet.</p>'
   if(reference){
    const result=reference.state==='manual'?'Manual comparison only':reference.state==='complete'?
     reference.passed+' / '+reference.total+' private checks passed':'Private checks · '+reference.state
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
   return
  }
  work.innerHTML=`<label>Solution<textarea class="editor" wrap="off" spellcheck="false" autocapitalize="off" maxlength="30000" rows="20"></textarea></label>
   <div class="row"><span role="status">Draft</span><button id="save">Save draft</button><button class="primary" id="turnin">Submit</button></div>`
  const editor=work.querySelector('textarea'),notice=work.querySelector('span')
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
   if(!confirm('Submit for manual review? You cannot edit after submission.'))return
   editor.readOnly=true
   work.querySelectorAll('button').forEach(b=>b.disabled=true)
   save(true)
  }
  box.querySelector('#back').onclick=async()=>{if(dirty)save();await queue;if(!dirty)await refresh()}
 }
}
