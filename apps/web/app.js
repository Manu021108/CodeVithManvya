import {studio,outcome} from './exams.js'
import {adminPanel} from './admin.js'
import {accessForm,securitySettings,options} from './account.js'
import {landing,icon,enhanceEditor} from './experience.js'
import {practice} from './practice.js'
import {coding} from './coding.js'
const $=s=>document.querySelector(s), main=$('main'),tools=$('#tools')
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let state,page='Overview',timer,pending=Promise.resolve()
function dirty(){return !!$('#body form[data-dirty]')}
function canLeave(){return !dirty()||confirm('Discard unsaved edits?')}
window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue=true}})
window.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&$('#jump')){
  e.preventDefault()
  $('#jump').click()
 }
})
const themeButton=$('#theme')
themeButton.setAttribute('aria-label','Switch theme')
themeButton.title='Switch theme'
themeButton.innerHTML=icon('theme')
new MutationObserver(()=>{
 const editor=$('.split textarea.editor')
 if(editor)enhanceEditor(main,editor)
}).observe(main,{childList:true,subtree:true})
function theme(){document.body.className=localStorage.theme||''}
theme()
$('#theme').onclick=()=>{localStorage.theme=document.body.className?'':'light';theme()}
function error(e){($('#formError')||$('#error')).textContent=e.message}
window.onunhandledrejection=e=>error(e.reason)
async function request(path,data={}){
 $('#error').textContent=''
 const r=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({workspace:state?.o,...data})})
 if(r.status===401){auth();if(path==='state')return null;throw Error('Session expired. Sign in again.')}
 const result=await r.json()
 if(!r.ok)throw Error(result.error)
 return result
}
const field=(name,label,type='text',extra='')=>`<label>${label}<input name="${name}" type="${type}" required ${extra}></label>`
function auth(register,kindChoice='Institute'){
 window.scrollTo(0,0);$('#error').textContent=''
 clearInterval(timer);state=null;tools.innerHTML='';page='Overview'
 if(register===undefined){
  landing(main,tools,auth)
  if(options.managed)main.querySelectorAll('[data-kind]').forEach(btn=>{
   if(btn.dataset.kind==='Personal')return
   btn.textContent='Join with a college code'
   btn.onclick=()=>{auth(true,'Personal');$('[name=invite]').focus()}
  })
  return
 }
 tools.innerHTML='<button id="home">Back to home</button>'
 $('#home').onclick=()=>auth()
 main.innerHTML=`<section class="welcome"><article><small>CODEVTHMANVYA / LEARNING STUDIO</small><h1>Learn with purpose.<br><em>Code with confidence.</em><br>Prove your skills.</h1><p>Build a practice routine, teach a cohort or assess a team in one workspace.</p></article>
 <form><h2>${register?'Create account':'Welcome back'}</h2>${register?'':'<p>Use your practice account for institution and admin access.</p>'}${field('email','Email','email')}${field('pass','Password · 12 characters minimum','password','minlength="12"')}
 ${register?'<label>Workspace type<select name="kind"><option value="Institute">Institute</option><option value="Tutor">Independent tutor</option><option value="Personal">Personal practice</option></select></label><label id="orgLabel">Workspace name<input name="org" placeholder="Leave blank if invited"></label><label>Or enter invitation code<input name="invite"></label>':''}
 <button class="primary">${register?'Create account':'Sign in'} →</button><button type="button" id="toggle">${register?'Already registered? Sign in':'Create an account'}</button></form></section>`
 $('#toggle').onclick=()=>auth(!register)
 const password=$('[name=pass]')
 password.autocomplete=register?'new-password':'current-password'
 $('[name=email]').autocomplete='email'
 password.insertAdjacentHTML('afterend','<button type="button" id="reveal">Show password</button>')
 $('#reveal').onclick=()=>{
  password.type=password.type==='password'?'text':'password'
  $('#reveal').textContent=password.type==='password'?'Show password':'Hide password'
 }
 $('form').insertAdjacentHTML('beforeend','<p id="formError" role="alert"></p>')
 $('form').oninput=()=>$('#formError').textContent=''
 $('[name=email]').focus({preventScroll:true})
 if(register){
  const kind=$('[name=kind]'),invite=$('[name=invite]')
  if(options.managed){
   kindChoice='Personal'
   kind.closest('label').hidden=true
   invite.closest('label').firstChild.textContent='College invitation code (optional)'
   invite.placeholder='Leave blank for personal practice'
  }
  kind.value=kindChoice
  kind.onchange=invite.oninput=()=>{
   kind.disabled=!!invite.value
   $('#orgLabel').hidden=kind.value==='Personal'||!!invite.value
   $('[name=org]').required=!$('#orgLabel').hidden
  }
  kind.onchange()
 }
 bind(register?'register':'login')
 accessForm($('form'),register,request,refresh)
}
function bind(route,transform=x=>x){
 $('form').onsubmit=async e=>{
  e.preventDefault()
  const send=e.submitter
  if(send)send.disabled=true
  let result
  try{result=await request(route,transform(Object.fromEntries(new FormData(e.target))))}
  finally{if(send)send.disabled=false}
  if(route==='publish'||route==='join')page='Overview'
  if(result.code){
   const output=e.target.querySelector('code')
   output.dataset.ref=result.ref
   output.textContent=result.code
   output.previousElementSibling.textContent='Invitation #'+result.ref.slice(0,8)+' · Share only the code below. Valid once for 24 hours.'
   await loadAccess($('#access'),true)
   return
  }
  await refresh()
 }
}
async function refresh(){clearInterval(timer);state=await request('state');if(state)render()}
const empty=t=>'<p class="empty">'+t+'</p>'
async function loadAccess(list,invites=false){
 if(!list)return
 const rows=await request(invites?'invitations':'sessions')
 if(!list.isConnected)return
 const action=invites?'Revoke invitation':'Sign out session'
 list.innerHTML=rows.map(row=>{
  const label=invites?row.role+(row.recipient?' · '+row.recipient:'')+' #'+row.ref.slice(0,8):row.browser+' · '+row.name
  return `<div class="row"><div><strong>${esc(label)}</strong><p>Expires ${new Date(row.expires).toLocaleString()}</p></div>
  ${row.current?'<small>This session</small>':`<button data-ref="${row.ref}">${action}</button>`}</div>`
 }).join('')||empty('No pending invitations.')
 for(const button of list.querySelectorAll('button'))button.onclick=async()=>{
  if(!confirm(action+' for '+button.parentElement.querySelector('strong').textContent+'?'))return
  const ref=button.dataset.ref
  await request(invites?'revoke-invite':'revoke-session',{ref})
  if(invites&&$('#code')?.dataset.ref===ref)$('#code').textContent=''
  if(invites)document.getElementById('invite-'+ref)?.remove()
  await loadAccess(list,invites)
 }
}
function render(){
 const {role,orgs,o,email,questions,exams,results,members}=state,staff=role!=='Student'
 const kind=orgs.find(x=>x.id===o).kind
 if(state.platform&&page==='Overview'&&kind==='Personal')page='Platform'
 if(kind==='Personal'&&page==='Overview')page='Practice'
 const pages=kind==='Personal'?['Practice','Workspace']:['Overview','Coding','Practice',...(staff?['Questions','Publish','Members']:[]),'Results','Workspace']
 if(state.platform)pages.unshift('Platform')
 if(staff)pages.splice(pages.indexOf('Results'),0,'Engagement')
 if(!pages.includes(page))page=pages[0]
 tools.innerHTML=`<select aria-label="Workspace">${orgs.map(x=>`<option value="${x.id}" ${o===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select><button id="out">Sign out</button>`
 $('select').onchange=async e=>{if(!canLeave()){e.target.value=o;return}await request('switch',{id:+e.target.value});page='Overview';await refresh()}
 $('#out').onclick=async()=>{if(!canLeave())return;await request('signout');auth()}
 main.innerHTML=`<nav>${pages.map(p=>`<button class="${page===p?'active':''}">${p}</button>`).join('')}</nav><small>${esc(kind.toUpperCase())} / ${role.toUpperCase()} &nbsp; / &nbsp; ${esc(email)}</small><h2>${page==='Overview'?'Assessments':page}</h2><section id="body"></section>`
 const nav=$('nav')
 const links=[...nav.querySelectorAll('button')]
 links.forEach(link=>link.insertAdjacentHTML('afterbegin',icon(link.textContent)))
 nav.setAttribute('aria-label','Workspace navigation')
 nav.querySelector('.active').setAttribute('aria-current','page')
 links.forEach(btn=>btn.onclick=async()=>{if(!canLeave())return;page=btn.textContent;await refresh()})
 tools.insertAdjacentHTML('afterbegin','<button id="menu" aria-label="Toggle navigation">☰</button><button id="jump">Search · Ctrl K</button>')
 const toggle=$('#menu')
 toggle.innerHTML=icon('menu')
 $('#jump').innerHTML=icon('search')+'<span>Search</span><kbd>Ctrl K</kbd>'
 $('#jump').setAttribute('aria-label','Search workspace')
 $('#jump').title='Search workspace (Ctrl K)'
 main.dataset.page=page
 function collapse(hidden){nav.hidden=hidden;toggle.setAttribute('aria-expanded',String(!hidden))}
 collapse(localStorage.navHidden==='yes')
 toggle.onclick=()=>{collapse(!nav.hidden);localStorage.navHidden=nav.hidden?'yes':'no'}
 main.insertAdjacentHTML('beforeend','<dialog aria-label="Search workspace"><input type="search" aria-label="Search pages and assessments" placeholder="Find a page, test or assignment"><section></section><button id="closeSearch">Close</button></dialog>')
 const dialog=$('dialog'),query=dialog.querySelector('input'),matches=dialog.querySelector('section')
 $('#jump').onclick=()=>{query.value='';query.oninput();dialog.showModal();query.focus()}
 $('#closeSearch').onclick=()=>dialog.close()
 query.oninput=()=>{
  const targets=[...pages.map(label=>({label,to:label})),...exams.map(x=>({label:x.title,to:'Overview'})),...state.tasks.map(x=>({label:x.title,to:'Coding'}))]
  const filtered=targets.filter(x=>pages.includes(x.to)&&x.label.toLowerCase().includes(query.value.trim().toLowerCase())).slice(0,12)
  matches.innerHTML=filtered.map(x=>'<button>'+esc(x.label)+(x.label===x.to?'':' · '+x.to)+'</button>').join('')||empty('No matches')
  matches.querySelectorAll('button').forEach((btn,i)=>btn.onclick=async()=>{
   if(!canLeave())return
   dialog.close()
   page=filtered[i].to
   await refresh()
   const target=[...document.querySelectorAll('#body .row strong')].find(el=>el.textContent===filtered[i].label)
   if(target){target.tabIndex=-1;target.focus();target.scrollIntoView({block:'center'})}
  })
 }
 query.onkeydown=e=>{if(e.key==='Enter')matches.querySelector('button')?.click()}
 const box=$('#body')
 const titles={Platform:'Platform admin',Engagement:'Student engagement',Overview:staff?(kind==='Tutor'?'Tutor workspace':'Institute overview'):'My college',Practice:'Practice',Coding:'Code Studio',Questions:'Question bank',Publish:'Assessment Studio',Members:'People & access',Results:'Results',Workspace:'Workspace settings'}
 main.querySelector('h2').textContent=titles[page]
 if(['Platform','Engagement'].includes(page))adminPanel(box,page,state,request,esc,async (dest,invite)=>{page=dest;await refresh()
  if(invite?.code&&$('#code')){
   $('#code').textContent=invite.code
   $('#code').dataset.ref=invite.ref
   $('#code').previousElementSibling.textContent='Administrator invitation for '+invite.recipient+'. Share privately. Single use, valid 24 hours.'
   $('#code').scrollIntoView({block:'center'})
  }
 })
 if(page==='Practice')practice(box,state,request,esc,(title,prompt)=>{
  page='Coding'
  render()
  $('#newTask').click()
  const fields=$('#body form').elements
  fields.title.value=title
  fields.prompt.value=prompt
  fields.language.value='JavaScript'
  fields.title.focus()
 })
 if(page==='Coding')coding(box,state,request,esc,refresh)
 if(page==='Overview'){
  const availability=x=>x.opens>state.now?'Scheduled':x.closes&&x.closes<=state.now?'Closed':x.paused&&!x.deadline?'Paused':'Open'
  const windowText=x=>[x.opens?'Opens '+new Date(x.opens).toLocaleString():'',x.closes?'Closes '+new Date(x.closes).toLocaleString():''].filter(Boolean).join(' / ')

  const stats=[['Coding tests',state.tasks.length],['Code submitted',state.tasks.reduce((n,t)=>n+(staff?t.total:Number(!!t.submitted)),0)],staff?['Active students',members.filter(x=>x.role==='Student'&&!x.suspended).length]:['MCQs open',exams.filter(x=>x.score===null&&availability(x)==='Open').length]]
  box.innerHTML='<div class="stats">'+stats.map(([k,v])=>`<article>${k}<strong>${v}</strong></article>`).join('')+'</div>'+ (exams.map(x=>`<div class="row"><div><strong>${esc(x.title)}</strong><p>${x.total} questions · ${x.minutes} min</p>${esc(windowText(x))}${x.passMark==null?'':' · Pass '+x.passMark+'%'}${x.shuffle?' · Shuffled':''}
 ${x.sections?.length?'<p>'+[...new Set(x.sections)].map(esc).join(' · ')+'</p>':''}
 ${x.instructions?'<details><summary>Instructions</summary><p class="examNotes">'+esc(x.instructions)+'</p></details>':''}</div>${staff?availability(x):x.score!==null?x.score+' / '+x.total+' '+outcome(x.score,x.total,x.passMark):availability(x)!=='Open'?availability(x):`<button class="primary" data-id="${x.id}">${x.deadline?'Resume':'Start'}</button>`}</div>`).join('')||(state.tasks.length?'':empty('No tests published yet.')))
  box.querySelectorAll('[data-id]').forEach(btn=>btn.onclick=()=>{if(btn.textContent==='Resume'||confirm([exams.find(x=>x.id===+btn.dataset.id).instructions,'Start the timer? You have one attempt.'].filter(Boolean).join('\n\n')))exam(+btn.dataset.id)})
 }
 if(page==='Overview'){
  const next=staff?(!state.tasks.length?'Coding':members.length===1&&role!=='Trainer'?'Members':'Coding'):state.tasks.some(x=>!x.submitted)?'Coding':'Practice'
  const actions={Questions:'Create your first question',Publish:'Build an assessment',Members:'Invite your students',Results:'View results',Practice:'Explore practice problems',Coding:staff?'Manage coding tests':'Continue coding'}
  const active=state.breakdown.reduce((n,x)=>n+x.active,0)
  const review=state.tasks.reduce((n,t)=>n+(staff?t.total-t.reviewed:0),0)
  const lead=staff?(state.tasks.length?state.tasks.length+' coding tests':'Create your first coding test'):(exams.some(x=>x.deadline&&x.score===null)?'Your assessment is in progress':'Your learning workspace')
  const desc=staff?(state.tasks.length?active+' assessment attempts in progress · '+review+' coding submissions awaiting review':'Write a problem, add sample and hidden cases, then schedule it for this workspace.'):'Your tests and coding tasks are separate. Resume a timed test below or open your study space.'
  box.insertAdjacentHTML('afterbegin','<section class="next"><div><small>'+esc(orgs.find(x=>x.id===o).name)+'</small><h3>'+lead+'</h3><p>'+desc+'</p></div><button class="primary">'+actions[next]+' '+icon('arrow')+'</button></section>')
  box.querySelector('.next button').onclick=()=>links[pages.indexOf(next)].click()
  const recent=state.tasks.slice(0,4).map(t=>{
   const status=staff?t.total+' submitted · '+t.reviewed+' reviewed':t.submitted?'Submitted':t.opens>state.now?'Scheduled':t.closes&&t.closes<=state.now?'Closed':t.saved?'Draft':'Open'
   return `<div class="row"><div><strong>${esc(t.title)}</strong><p>${esc(t.language)} · ${status}</p></div><button data-coding="${t.id}">${staff?'Review':'View test'}</button></div>`
  }).join('')
  box.querySelector('.stats').insertAdjacentHTML('afterend',(recent?'<h3>Coding tests</h3>'+recent:'')+(exams.length?'<h3>Multiple choice</h3>':''))
  box.querySelectorAll('[data-coding]').forEach(btn=>btn.onclick=()=>{
   page='Coding'
   render()
   $('#body [data-task="'+btn.dataset.coding+'"]')?.click()
  })
  if(!staff)box.querySelector('.stats').insertAdjacentHTML('afterend','<button id="refreshData">Refresh exams</button>')
  if(staff&&exams.length)box.insertAdjacentHTML('beforeend','<div class="row"><strong>Participation</strong><button id="refreshData">Refresh counts</button></div>'+state.breakdown.map(x=>'<p>'+esc(x.title)+' · '+x.active+' in progress · '+x.completed+' completed</p>').join(''))
  if($('#refreshData'))$('#refreshData').onclick=refresh
 }
 if(page==='Questions'){
  box.innerHTML='<form>'+field('title','Question prompt','text','maxlength="600"')+[1,2,3,4].map(i=>field('a'+i,'Option '+i)).join('')+'<label>Correct option<select name="key"><option>1</option><option>2</option><option>3</option><option>4</option></select></label><button class="primary">Save question</button></form><h3>Question bank · '+questions.length+'</h3>'+questions.map(x=>'<div class="row"><div>'+esc(x.title)+(x.previous?'<p>Revision of #'+x.previous+'</p>':'')+'</div><button data-edit="'+x.id+'">Revise</button></div>').join('')
  let previous=null
  box.querySelectorAll('[data-edit]').forEach(btn=>btn.onclick=()=>{
   previous=+btn.dataset.edit
   const q=questions.find(x=>x.id===previous),f=box.querySelector('form')
   f.elements.title.value=q.title
   JSON.parse(q.choices).forEach((v,i)=>f.elements['a'+(i+1)].value=v)
   f.elements.key.value=q.key+1
   f.querySelector('button').textContent='Save revision (published tests stay unchanged)'
   f.elements.title.focus()
  })
  bind('question',d=>({previous,title:d.title,choices:[d.a1,d.a2,d.a3,d.a4],key:d.key-1}))
 }
 if(page==='Publish')studio(box,state,request,esc,async dest=>{page=dest;await refresh()})
 if(page==='Members'){
  box.innerHTML=members.map(m=>`<div class="row"><div>#${m.u} ${esc(m.email)}<p>${m.role} ${m.suspended?'(suspended)':''}</p></div>${(m.u!==state.u&&(role==='Owner'||state.platform)&&!['Owner','Platform'].includes(m.role)||m.u!==state.u&&role==='Administrator'&&['Trainer','Student'].includes(m.role))?`<button data-user="${m.u}">${m.suspended?'Restore':'Suspend'}</button>`:''}</div>`).join('')
  const people=[...box.children]
  box.insertAdjacentHTML('afterbegin','<div class="consoleTools"><input id="rosterSearch" type="search" placeholder="Find a member by email or role" aria-label="Search members"><select id="rosterFilter" aria-label="Filter members"><option>Everyone</option><option>Student</option><option>Trainer</option><option>Administrator</option><option>Suspended</option></select></div>')
  $('#rosterSearch').oninput=$('#rosterFilter').onchange=()=>{
   const term=$('#rosterSearch').value.toLowerCase().trim(),filter=$('#rosterFilter').value
   people.forEach((row,i)=>{
    const m=members[i]
    row.hidden=!(m.email+' '+m.role).toLowerCase().includes(term)||!(filter==='Everyone'||filter===m.role||filter==='Suspended'&&m.suspended)
   })
  }
  if(['Owner','Administrator'].includes(role)){
   box.innerHTML+='<form><label>New member role<select name="role"><option>Student</option><option>Trainer</option></select></label><button>Create invitation</button><p>Share privately. Single use, valid for 24 hours.</p><code id="code"></code></form>'
   const inviteForm=box.querySelector('form')
   if(options.firebase||options.emailEnabled)inviteForm.insertAdjacentHTML('afterbegin',field('recipient','Invited email','email'))
   if(role==='Owner'||state.platform){
    inviteForm.querySelector('select').add(new Option('Administrator','Administrator'))
    if(role==='Owner')for(const member of members.filter(x=>x.role==='Administrator'&&!x.suspended)){
     const button=document.createElement('button')
     button.textContent='Transfer ownership to '+member.email
     button.onclick=async()=>{
      if(!confirm('Transfer ownership and become an administrator?'))return
      await request('transfer',{user:member.u});await refresh()
     }
     box.append(button)
    }
   }
   bind('invite')
   if(options.emailEnabled||options.firebase){
    inviteForm.insertAdjacentHTML('afterend',`<details id="bulk"><summary>Invite a class of students</summary>
     <form><label>Student emails · up to 100<textarea rows="5" required placeholder="One address per line, or separate with commas"></textarea></label>
     <button>Generate individual codes</button></form><p>Share each code only with its recipient. Codes expire in 24 hours. Existing accounts can join from Workspace.</p><section></section></details>`)
    $('#bulk form').onsubmit=async e=>{
     e.preventDefault()
     const button=e.submitter
     button.disabled=true
     try{
      const emails=$('#bulk textarea').value.split(/[\s,;]+/).filter(Boolean)
      const rows=await request('invite-students',{emails})
      $('#bulk section').innerHTML=rows.map(r=>`<div class="row" id="invite-${r.ref||'existing-'+esc(r.recipient)}"><strong>${esc(r.recipient)}</strong>${r.existing?'Already a member':'<code>'+esc(r.code)+'</code>'}</div>`).join('')
      await loadAccess($('#access'),true)
     }finally{button.disabled=false}
    }
   }
   box.prepend(inviteForm)
   if($('#bulk'))inviteForm.after($('#bulk'))

   box.insertAdjacentHTML('beforeend','<h3>Pending invitations</h3><section id="access" aria-live="polite">Loading…</section>')
   loadAccess($('#access'),true)
   box.querySelectorAll('[data-user]').forEach(btn=>btn.onclick=async()=>{
    const m=members.find(x=>x.u===+btn.dataset.user)
    if(!confirm(btn.textContent+' access for '+m.email+'?'))return
    await request('access',{user:m.u,suspended:!m.suspended})
    await refresh()
   })
   box.insertAdjacentHTML('beforeend','<button id="audit">Recent activity</button><section id="events"></section>')
   $('#audit').onclick=async()=>{
    const events=await request('audit')
    box.querySelector('#events').innerHTML=events.map(x=>`<div class="row"><div>${esc(x.event)}<p>${esc(x.email)}</p></div>${new Date(x.stamp).toLocaleString()}</div>`).join('')||empty('No activity yet.')
   }
  }
 }
 if(page==='Workspace'){
  box.innerHTML='<form>'+field('invite','Join another organization with an invitation code')+'<button>Join workspace</button></form>'
  bind('join')
  box.insertAdjacentHTML('beforeend','<h3>Active sessions across workspaces</h3><section id="access" aria-live="polite">Loading…</section>')
  loadAccess($('#access'))
  box.insertAdjacentHTML('beforeend','<form id="password"><h3>Change password</h3>'+field('pass','Current password','password','autocomplete="current-password"')+field('next','New password (12 to 256 characters)','password','minlength="12" maxlength="256" autocomplete="new-password"')+'<button>Change password and sign out other sessions</button><p role="status"></p></form>')
  $('#password').onsubmit=async e=>{
   e.preventDefault()
   const form=e.target
   await request('password',{email,...Object.fromEntries(new FormData(form))})
   form.reset()
   await loadAccess($('#access'))
   form.querySelector('p').textContent='Password changed. Other sessions signed out.'
  }
 }
 if(page==='Workspace')securitySettings(box,state,request,refresh)
 if(page==='Results'){
  box.innerHTML=results.length?'<button id="csv">Export CSV ↓</button>'+results.map(x=>`<div class="row"><div>${esc(x.title)}<p>${esc(x.email)}</p></div><strong>${x.score} / ${x.total}</strong></div>`).join(''):empty('No completed attempts yet.')
  const rows=state.breakdown.filter(x=>x.completed||x.active)
  if(rows.length)box.insertAdjacentHTML('afterbegin',`<h3>${staff?'Cohort performance':'My performance'}</h3>
   ${rows.map(x=>`<div class="row"><div><strong>${esc(x.title)} (#${x.id})</strong>
   <p>${x.completed} completed &middot; ${x.active} in progress</p></div>
   ${x.average==null?'Waiting for scores':`<div><progress aria-label="Mean score" value="${x.average}" max="100"></progress> ${x.average}%</div>`}</div>`).join('')}
   <h3>Completed attempts</h3>`)
  if(results.length)$('#csv').onclick=()=>{
   const csv=['Email,Assessment,Score,Total',...results.map(x=>Object.values(x).map(v=>'"'+String(v).replace(/^([\s=+@-])/,"'$1").replaceAll('"','""')+'"').join(','))].join('\n')
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv]));a.download='results.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
 }
}
async function exam(id){
 const x=await request('start',{id})
 if(x.score!==undefined)return refresh()
 const end=Date.now()+x.left
 tools.innerHTML=''
 main.innerHTML='<div class="row sticky"><strong id="time"></strong><span id="saved">Autosave enabled</span><button id="submit" class="primary">Submit</button></div>'+x.questions.map((q,i)=>`<fieldset><legend><span class="examSection">${esc(q.section)} · </span>${i+1}. ${esc(q.title)}</legend>${q.choices.map((c,j)=>`<label><input type="radio" name="${q.id}" value="${j}" ${x.answers[q.id]===j?'checked':''}> ${esc(c)}</label>`).join('')}</fieldset>`).join('')
 const title=state.exams.find(t=>t.id===id).title
 const sets=[...main.querySelectorAll('fieldset')]
 const instructions=state.exams.find(t=>t.id===id).instructions
 if(instructions)sets[0].insertAdjacentHTML('beforebegin','<details><summary>Exam instructions</summary><p class="examNotes">'+esc(instructions)+'</p></details>')
 const marksKey=['flags',state.o,state.u,id].join('-')
 const marks=new Set(JSON.parse(sessionStorage.getItem(marksKey)||'[]'))
 const bar=main.querySelector('.sticky')
 bar.insertAdjacentHTML('afterbegin','<strong>'+esc(title)+'</strong><span id="network"></span>')
 $('#saved').setAttribute('role','status')
 bar.insertAdjacentHTML('afterend','<section id="examMap"><strong></strong><div></div></section>')
 function count(){
  const answered=sets.filter(set=>set.querySelector(':checked')).length
  $('#examMap strong').textContent=answered+' of '+sets.length+' answered · '+marks.size+' flagged'
  sets.forEach((set,i)=>{
   const btn=$('#examMap div').querySelectorAll('button')[i],answered=!!set.querySelector(':checked')
   btn.className=answered?'answered':''
   btn.textContent=(i+1)+(marks.has(i)?' ⚑':answered?' ✓':'')
   btn.setAttribute('aria-label','Question '+(i+1)+(answered?', answered':', unanswered')+(marks.has(i)?', flagged':''))
  })
  return sets.length-answered
 }
 sets.forEach((set,i)=>{
  const jump=document.createElement('button')
  jump.onclick=()=>{set.tabIndex=-1;set.focus({preventScroll:true});set.scrollIntoView({block:'start'})}
  if(i===0||x.questions[i-1].section!==x.questions[i].section){
   const label=document.createElement('span')
   label.className='examSection'
   label.textContent=x.questions[i].section
   $('#examMap div').append(label)
  }
  $('#examMap div').append(jump)
  const flag=document.createElement('button')
  const label=()=>{flag.textContent=marks.has(i)?'Remove flag':'Flag for review';flag.setAttribute('aria-pressed',marks.has(i))}
  flag.onclick=()=>{
   if(marks.has(i))marks.delete(i);else marks.add(i)
   sessionStorage.setItem(marksKey,JSON.stringify([...marks]))
   label();count()
  }
  label();set.append(flag)
 })
 count()
 let failed=false,queued=0
 main.querySelectorAll('input').forEach(el=>el.onchange=()=>{
  count();queued++
  $('#saved').textContent='Saving…'
  pending=pending.then(async()=>{
   try{await request('save',{id,q:+el.name,value:+el.value});if($('#saved')&&!failed&&queued===1)$('#saved').textContent='Saved'}
   catch{failed=true;if($('#saved'))$('#saved').textContent='Save failed';error(Error('Save failed. Reload to check answers.'))}
   finally{queued--}
  })
 })
 async function submit(){
  clearInterval(timer);main.querySelectorAll('input').forEach(el=>el.disabled=true)
  await pending
  if(failed&&Date.now()<end)return location.reload()
  await request('submit',{id});sessionStorage.removeItem(marksKey);page='Results';await refresh()
 }
 $('#submit').onclick=()=>{if(confirm(count()+' unanswered · '+marks.size+' flagged. Submit your saved answers?'))submit()}
 function tick(){
  const sec=Math.max(0,Math.ceil((end-Date.now())/1000))
  $('#network').textContent=navigator.onLine?'Online':'Offline'
  $('#time').classList.toggle('urgent',sec<60)
  $('#time').textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')
  if(!sec)submit()
 }
 timer=setInterval(tick,500);tick()
}
refresh()
