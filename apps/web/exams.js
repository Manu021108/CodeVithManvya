const date=value=>value?new Date(value).getTime():null
const when=value=>value?new Date(value).toLocaleString():''
export const outcome=(score,total,mark)=>mark==null?'':score*100>=total*mark?'Passed':'Below pass mark'

export function studio(box,state,request,esc,go){
 const {questions,members,exams}=state
 box.innerHTML=`<div class="examStudio">
 <div class="examTabs"><button id="build">Create exam</button><button id="watch">Monitor · ${exams.length}</button><button id="bank">Question bank ↗</button></div>
 <div id="live" hidden></div>
 <form id="builder">
 <div class="examIntro"><small>01 &nbsp; / &nbsp; EXAM DETAILS</small>
 <label>Assessment title<input required name="title" maxlength="160" placeholder="Campus placement · Round 1"></label>
 <div class="examGrid"><label>Time limit (minutes)<input name="minutes" type="number" min="1" max="180" value="30" required></label>
 <label>Pass mark (%)<input name="passMark" type="number" min="0" max="100" placeholder="No threshold"></label></div>
 <label>Student instructions<textarea name="instructions" rows="3" maxlength="2000" placeholder="Explain the sections and permitted resources."></textarea></label></div>
 <div class="examBlock"><small>02 &nbsp; / &nbsp; QUESTION PAPER</small>
 <div class="examGrid"><label>Search the bank<input type="search" name="search" placeholder="Find a question"></label>
 <label>Section for new selections<input name="section" list="topics" maxlength="60" value="General"></label></div>
 <datalist id="topics"><option>Quantitative aptitude</option><option>Logical reasoning</option><option>Verbal ability</option><option>Technical</option></datalist>
 <div class="examBank">${questions.map(q=>`<label><input type="checkbox" value="${q.id}"> ${esc(q.title)}</label>`).join('')||'<p>Use Question bank to add your first question.</p>'}</div>
 <div id="sections"></div>
 <label><input type="checkbox" name="shuffle"> Shuffle within sections for each student</label>
 <button type="button" id="preview">Preview paper</button>
 <div id="paper" hidden></div></div>
 <div class="examBlock"><small>03 &nbsp; / &nbsp; SCHEDULE & ACCESS</small>
 <div class="examGrid"><label>Opens (optional)<input type="datetime-local" name="opens"></label><label>Closes (optional)<input type="datetime-local" name="closes"></label></div>
 <p>Times use ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}. Closing ends all attempts, including late starts.</p>
 <label>Audience<select name="audience"><option value="all">All students</option><option value="selected">Selected students only</option></select></label>
 <fieldset id="audience" hidden><legend>Eligible students</legend>${members.filter(m=>m.role==='Student'&&!m.suspended).map(m=>`<label><input type="checkbox" name="student" value="${m.u}"> ${esc(m.email)}</label>`).join('')||'No active students yet.'}</fieldset></div>
 <div class="examFooter"><output></output><button class="primary" type="submit"></button></div></form></div>`
 const find=s=>box.querySelector(s),form=find('#builder'),f=form.elements,live=find('#live')
 const chosen=new Map(),send=find('[type=submit]')
 const selected=()=>Array.from(form.querySelectorAll('[name=student]:checked'),x=>+x.value)
 const bank=new Map(questions.map(q=>[q.id,q]))
 function groups(){
  const map=new Map()
  for(const [id,name] of chosen){
   if(!map.has(name))map.set(name,[])
   map.get(name).push(bank.get(id))
  }
  return [...map]
 }
 function update(){
  const limited=f.audience.value==='selected'
  find('#audience').hidden=!limited
  const n=selected().length
  send.textContent=limited?'Publish to selected students':'Publish to all students'
  send.disabled=!chosen.size||chosen.size>100||(limited&&!n)
  find('output').textContent=chosen.size+' / 100 questions · '+f.minutes.value+' min · '+(limited?n+' students':'All students')
  find('#preview').disabled=!chosen.size
  find('#sections').innerHTML=groups().map(([name,items])=>'<span>'+esc(name)+' · '+items.length+'</span>').join('')
 }
 find('.examBank').onchange=e=>{
  const id=+e.target.value
  if(e.target.checked)chosen.set(id,f.section.value.trim()||'General')
  else chosen.delete(id)
  find('#paper').hidden=true
  update()
 }
 f.search.oninput=()=>find('.examBank').querySelectorAll('label').forEach(label=>label.hidden=!label.textContent.toLowerCase().includes(f.search.value.trim().toLowerCase()))
 form.oninput=()=>{form.dataset.dirty='true';update()}
 find('#preview').onclick=()=>{
  const paper=find('#paper')
  paper.hidden=!paper.hidden
  paper.innerHTML=groups().map(([name,items])=>'<h3>'+esc(name)+'</h3>'+items.map((q,i)=>'<strong>'+(i+1)+'. '+esc(q.title)+'</strong><ol type="A">'+JSON.parse(q.choices).map(c=>'<li>'+esc(c)+'</li>').join('')+'</ol>').join('')).join('')
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(send.disabled)return
  send.disabled=true
  try{
   await request('publish',{title:f.title.value,minutes:+f.minutes.value,passMark:f.passMark.value===''?null:+f.passMark.value,
    instructions:f.instructions.value,shuffle:f.shuffle.checked,ids:[...chosen.keys()],sections:[...chosen.values()],
    students:f.audience.value==='selected'?selected():undefined,opens:date(f.opens.value),closes:date(f.closes.value)})
   delete form.dataset.dirty
   await go('Overview')
  }finally{update()}
 }
 find('#bank').onclick=()=>{if(!form.dataset.dirty||confirm('Discard this draft and open the question bank?'))go('Questions')}
 find('#build').onclick=()=>{form.hidden=false;live.hidden=true;find('#build').className='active';find('#watch').className=''}
 find('#watch').onclick=()=>{
  form.hidden=true;live.hidden=false;find('#watch').className='active';find('#build').className=''
  if(!live.children.length)monitor(live,exams,request,esc)
 }
 find('#build').click()
 update()
}


function monitor(live,exams,request,esc){
 if(!exams.length){live.innerHTML='<p class="empty">Publish your first exam to monitor participation.</p>';return}
 live.innerHTML=`<label>Exam<select>${exams.map(x=>`<option value="${x.id}">${esc(x.title)} · #${x.id}</option>`).join('')}</select></label>
 <div class="examTabs"><button id="pause"></button><button id="reloadExam">Refresh</button><span role="status"></span></div>
 <p>Pausing blocks new attempts. Students already taking the exam can continue.</p>
 <div id="roster"></div>`
 const find=s=>live.querySelector(s),select=find('select'),pause=find('#pause')
 let paused=false,version=0,timeout
 async function load(change=false){
  clearTimeout(timeout)
  if(!live.isConnected)return
  const current=++version,id=+select.value
  if(!live.hidden){
   pause.disabled=true
   try{
    const data=await request(change?'admissions':'monitor',{id,paused:!paused})
    if(current!==version||!live.isConnected)return
    const {students,total,now,passMark}=data
    const exam=exams.find(x=>x.id===id)
    const done=students.filter(x=>x.score!=null).length
    const running=students.filter(x=>x.deadline&&x.score==null).length
    paused=data.paused
    pause.textContent=paused?'Resume new starts':'Pause new starts'
    pause.disabled=!!exam.closes&&exam.closes<=now
    find('[role=status]').textContent='Updated '+new Date(now).toLocaleTimeString()+' · Every 15s'
    find('#roster').innerHTML=`<p>${exam.closes&&exam.closes<=now?'Closed':exam.opens&&exam.opens>now?'Scheduled for '+when(exam.opens):paused?'Starts paused':'Open'} · ${total} questions · ${exam.minutes} min${passMark==null?'':' · Pass '+passMark+'%'}</p>
     <div class="consoleStats"><div>Not started<strong>${students.length-running-done}</strong></div><div>In progress<strong>${running}</strong></div><div>Completed<strong>${done}</strong></div></div>
     <div class="consoleList"><table><thead><tr><th>Student</th><th>Status</th><th>Answered</th><th>Score</th></tr></thead><tbody>
     ${students.map(s=>`<tr><td>${esc(s.email)}${s.suspended?' (suspended)':''}</td>
     <td>${s.score!=null?'Completed':s.deadline?'Due '+when(s.deadline):'Not started'}</td>
     <td><progress max="${total}" value="${s.answered}"></progress> ${s.answered}/${total}</td>
     <td>${s.score==null?'—':s.score+'/'+total+' '+outcome(s.score,total,passMark)}</td></tr>`).join('')}</tbody></table>
     ${students.length?'':'<p class="empty">No eligible students yet.</p>'}</div>`
   }catch(err){
    find('[role=status]').textContent='Update failed. '+err.message
   }
  }
  if(current===version&&live.isConnected)timeout=setTimeout(()=>load(),15000)
 }
 select.onchange=()=>{find('#roster').replaceChildren();load()}
 pause.onclick=()=>load(true)
 find('#reloadExam').onclick=()=>load()
 load()
}
