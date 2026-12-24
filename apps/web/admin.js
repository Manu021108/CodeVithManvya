export async function adminPanel(box,page,state,request,esc,go){
 const platform=page==='Platform'
 box.innerHTML='<p role="status">Loading records…</p>'
 const data=await request(platform?'directory':'engagement')
 if(!box.isConnected)return
 const cutoff=state.now-7*86400000
 const active=data.filter(x=>!x.suspended&&x.last>=cutoff).length
 const enrolled=data.filter(x=>!x.suspended).length
 const sum=k=>data.reduce((n,x)=>n+x[k],0)
 const metrics=platform?
  [['Workspaces',data.length],['Active seats',sum('students')],['Active this week',sum('active')]]:
  [['Enrolled',enrolled],['Active · 7 days',active],['Needs attention',enrolled-active]]
 const org=state.orgs.find(x=>x.id===state.o)
 box.innerHTML=`<div class="console">
 <div class="consoleHero"><div><small>${platform?'NETWORK OVERVIEW':esc(org.name)}</small>
 <h3>${platform?'Institutions & clients':active+' of '+enrolled+' active this week'}</h3>
 <p>${platform?'Create a workspace, invite its administrators and manage assessments.':'Activity includes practice saves, coding work and exam starts or submissions in the last 7 days.'}</p></div>
 ${platform?'<button class="primary" id="addOrg">＋ New workspace</button>':'<button class="primary" id="people">Manage students</button>'}</div>
 <div class="consoleStats">${metrics.map(([label,n])=>`<div><span>${label}</span><strong>${n.toLocaleString()}</strong></div>`).join('')}</div>
 ${platform?`<form hidden id="provision"><h3>Create workspace</h3>
 <label>Institution or client name<input required name="org" maxlength="60" placeholder="e.g. Northview College"></label>
 <label>Workspace type<select name="kind"><option value="Institute">Institution</option><option value="Tutor">Client / training provider</option></select></label>
 ${state.managed?'<label>College administrator email<input name="recipient" type="email" placeholder="coordinator@college.edu"></label><p>Enter an email to generate a private invitation code, or assign access later.</p>':'<p>Invite administrators from Members after creation.</p>'}
 <button class="primary">Create & manage access</button><button type="button" id="cancelOrg">Cancel</button></form>`:''}
 <div class="consoleTools"><input type="search" aria-label="Search records" placeholder="Search ${platform?'by workspace name':'by student email'}">
 <select aria-label="Filter records">${(platform?['All types','Institute','Tutor','Batch']:['All students','Active','Needs attention','Suspended']).map(v=>'<option>'+v+'</option>').join('')}</select></div>
 <div class="consoleList"></div>
 ${platform?'':'<p>Practice counts distinct saved problems. Exams and average scores include graded attempts only. Earlier exam activity may lack a date.</p>'}</div>`
 const find=s=>box.querySelector(s)
 if(platform){
  const form=find('#provision')
  find('#addOrg').onclick=()=>{form.hidden=false;form.elements.org.focus()}
  find('#cancelOrg').onclick=()=>{form.hidden=true;form.reset()}
  form.onsubmit=async e=>{
   e.preventDefault()
   e.submitter.disabled=true
   try{
    const invite=await request('provision',Object.fromEntries(new FormData(form)))
    await go('Members',invite)
   }finally{e.submitter.disabled=false}
  }
 }else find('#people').onclick=()=>go('Members')
 const search=find('[type=search]'),filter=find('.consoleTools select'),list=find('.consoleList')
 const status=x=>x.suspended?'Suspended':x.last>=cutoff?'Active':'Needs attention'
 function draw(){
  const rows=data.filter(x=>(platform?x.name:x.email).toLowerCase().includes(search.value.trim().toLowerCase())&&
   (!filter.selectedIndex||filter.value===(platform?x.kind:status(x))))
  if(!rows.length){
   list.innerHTML='<p class="empty">'+(data.length?'No matching records.':platform?'Create your first workspace to get started.':'Invite students from Members to start tracking engagement.')+'</p>'
   return
  }
  if(platform){
   list.innerHTML=rows.map(x=>`<div class="orgRow"><div class="orgName"><b aria-hidden="true">${esc(x.name.slice(0,2).toUpperCase())}</b><div><strong>${esc(x.name)}</strong><span>${x.kind==='Tutor'?'Client':esc(x.kind)}${x.parent?' · '+esc(x.parent):''} · #${x.id}</span></div></div>
    <div class="collegePulse"><strong>${x.active} / ${x.students} students active</strong><progress aria-label="Active in seven days" value="${x.active}" max="${x.students||1}"></progress><span>Last 7 days &middot; ${x.staff} staff</span></div>
    <div><strong>${x.challenges} coding tests</strong><span>${x.submitted} submissions</span></div>
    <div class="orgActions">${['Members','Coding','Engagement','Publish'].map((dest,i)=>`<button data-id="${x.id}" data-page="${dest}">${['Access','Coding tests','Engagement','MCQs'][i]}</button>`).join('')}</div></div>`).join('')
   list.querySelectorAll('button').forEach(btn=>btn.onclick=async()=>{
    if(list.inert)return
    list.inert=true
    try{await request('manage',{id:Number(btn.dataset.id)});await go(btn.dataset.page)}
    finally{list.inert=false}
   })
  }else{
   list.innerHTML=`<table><thead><tr>${['Student','Last activity','Practice','Code submitted','Exams','Average'].map(t=>'<th>'+t+'</th>').join('')}</tr></thead>
    <tbody>${rows.map(x=>`<tr><td>${esc(x.email)}<span class="${status(x)==='Active'?'recent':''}">${status(x)}</span></td><td>${x.last?new Date(x.last).toLocaleDateString():'No record'}</td><td>${x.problems}</td><td>${x.submissions}</td><td>${x.completed}</td><td>${x.average==null?'—':x.average+'%'}</td></tr>`).join('')}</tbody></table>`
  }
 }
 search.oninput=filter.onchange=draw
 draw()
}
