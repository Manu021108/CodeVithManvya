import {setupRunner} from './runner.js'
export async function practice(box,state,request,esc,assign){
 box.innerHTML='<p role="status">Loading exercises…</p>'
 const {items,history}=await request('library')
 const saved=new Map(history.map(x=>[x.slug,x]))
 const staff=state.role!=='Student'
 const options=a=>[...new Set(a)].map(x=>'<option>'+esc(x)+'</option>').join('')
 const tracks={
  'Foundation':['Arrays','Hashing','Mathematics and Number Theory'],
  'TCS preparation':['Arrays','Searching and Sorting','Bit Manipulation'],
  'Infosys preparation':['Two Pointers','Sliding Window','Hashing'],
  'Amazon preparation':['Dynamic Programming','Stacks and Queues','Sliding Window']
 }
 box.innerHTML=`<div class="intro"><div><small>PRACTICE LAB / PREVIEW</small><h2>Choose a problem</h2>
 <p>Progress is self-reported. Preview exercises are awaiting full language verification.</p></div>
 <div><strong id="total"></strong><p>Practised</p></div></div>
 <div class="filters"><input id="find" type="search" placeholder="Search title or pattern" aria-label="Search exercises">
 <select aria-label="Topic"><option value="">All topics</option>${options(items.map(x=>x.topic))}</select>
 <select aria-label="Difficulty"><option value="">All levels</option><option>Easy</option><option>Medium</option></select>
 <select aria-label="Preparation"><option value="">All tracks</option>${options(Object.keys(tracks))}</select>
 <select aria-label="Progress"><option value="">Any progress</option>${options(['New','Studying','Review','Practised','Bookmarked'])}</select></div>
 <p>Company tracks are general study suggestions. No affiliation or claims about past interviews.</p>
 <section id="track"></section>
 <div class="listHeader"><div id="matches" role="status"></div><select aria-label="Sort exercises" id="sort"><option>Recommended order</option><option>Title A–Z</option><option>Last updated</option></select><button id="clear">Reset filters</button></div>
 <div id="problems"></div><div id="pager"></div>`
 const controls=[...box.querySelectorAll('input,select')]
 const list=box.querySelector('#problems')
 let page=0
 const limit=10
 function render(){
  const [term,topic,level,path,progress]=controls.map(x=>x.value)
  const visible=items.filter(x=>{
   const h=saved.get(x.id)
   return [x.title,x.topic,x.pattern].join(' ').toLowerCase().includes(term.toLowerCase().trim())&&(!topic||x.topic===topic)&&(!level||x.difficulty===level)&&(!path||tracks[path].includes(x.topic))&&(!progress||(progress==='Bookmarked'?h?.star:(h?.stage||'New')===progress))
  })
  box.querySelector('#total').textContent=[...saved.values()].filter(x=>x.stage==='Practised').length+' / '+items.length
  if(controls[5].selectedIndex===1)visible.sort((a,b)=>a.title.localeCompare(b.title))
  if(controls[5].selectedIndex===2)visible.sort((a,b)=>(saved.get(b.id)?.updated||0)-(saved.get(a.id)?.updated||0))
  const track=box.querySelector('#track')
  const set=items.filter(x=>!path||tracks[path].includes(x.topic))
  const completed=set.filter(x=>saved.get(x.id)?.stage==='Practised').length
  const pending=set.filter(x=>['Studying','Review'].includes(saved.get(x.id)?.stage)).sort((a,b)=>saved.get(b.id).updated-saved.get(a.id).updated)[0]
  const next=pending||set.find(x=>!saved.has(x.id))
  track.innerHTML=`<div><strong>${esc(path||'Study progress')}</strong> · ${completed} / ${set.length} practised
   <progress aria-label="Self-reported progress" max="${set.length}" value="${completed}"></progress>
   ${path?'<p>'+tracks[path].map(esc).join(' / ')+'</p>':''}</div>
   ${next?'<button id="continue">'+(pending?'Resume':'Try')+' '+esc(next.title)+' →</button>':''}`
  if(next)track.querySelector('button').onclick=()=>show(next)
  page=Math.min(page,Math.max(0,Math.ceil(visible.length/limit)-1))
  const count=visible.length
  box.querySelector('#matches').textContent=count+' exercises'
  const pager=box.querySelector('#pager')
  pager.innerHTML=count>limit?`<button ${page===0?'disabled':''}>Previous</button> Page ${page+1} of ${Math.ceil(count/limit)} <button ${(page+1)*limit>=count?'disabled':''}>Next</button>`:''
  pager.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{page+=i?1:-1;render();list.querySelector('button')?.focus()})
  visible.splice(0,page*limit)
  visible.splice(limit)
  list.innerHTML=visible.map(x=>`<button class="problem" data-slug="${x.id}"><span><strong>${esc(x.title)}</strong><br>${esc(x.pattern)}</span><span>${esc(x.topic)}</span><span class="level">${x.difficulty}</span><span>${saved.get(x.id)?.star?'★ ':''}${saved.get(x.id)?.stage||'New'} &rarr;</span></button>`).join('')||'<p class="empty">No matches. Try a different topic or clear the search.</p>'
  list.querySelectorAll('button').forEach(b=>b.onclick=()=>show(items.find(x=>x.id===b.dataset.slug)))
 }
 controls.forEach(c=>c.oninput=()=>{page=0;render()})
 box.querySelector('#clear').onclick=()=>{controls.forEach(c=>c.tagName==='SELECT'?c.selectedIndex=0:c.value='');page=0;render();controls[0].focus()}
 render()
 async function show(x){
  const draft=await request('exercise',{id:x.id})
  if(!box.isConnected)return
  const library=box.querySelectorAll(':scope > *')
  library.forEach(el=>el.hidden=true)
  const pane=document.createElement('section')
  box.append(pane)
  const format='Read one line of 1 to 100,000 space-separated integers from -100 to 100. Print one integer.'
  const prompt=x.prompt+'\n\n'+format+'\n'+x.samples.map(s=>'Input: '+s.input+'\nOutput: '+s.output).join('\n')
  pane.innerHTML=`<button id="return">&larr; Problem library</button><div class="split lab"><article>
  <small>${esc(x.topic)} / ${x.difficulty}</small><h2>${esc(x.title)}</h2><p>${esc(x.prompt)}</p><p>${format}</p>
  <h3>Examples</h3>${x.samples.map(s=>'<pre>'+esc(s.input)+'  →  '+esc(s.output)+'</pre>').join('')}
  <details><summary>Hint</summary>${esc(x.pattern)}</details><details><summary>Approach</summary>${esc(x.hint)}<p>Time O(${x.time}) &middot; Space O(${x.space})</p></details>
  ${staff?'<button id="assign">Create coding assignment</button>':''}</article>
  <form>
  <div class="runbar"><select id="language" aria-label="Language"></select>
  <button type="button" id="runCode" title="Ctrl + Enter">▶ Run</button>
  <button type="button" id="testCode" class="primary" title="Ctrl + Shift + Enter">Run tests</button>
  <button type="button" id="submitCode" class="primary">Submit</button></div>
  <div role="status" id="judgement"></div>
  <label><textarea class="editor" name="source" rows="12" maxlength="24000" spellcheck="false"></textarea></label>
  <div class="console">
  <label>Custom input<textarea id="stdin" rows="2" maxlength="16000" spellcheck="false"></textarea></label>
  <div><strong>Results</strong><pre id="runResult" role="status">Run uses your input. Run tests checks all problem examples.</pre></div></div>
  <label>Revision notes<textarea name="notes" rows="3" maxlength="3000"></textarea></label>
  <label>My progress<select name="stage">${options(['Studying','Review','Practised'])}</select></label>
  <label><input type="checkbox" name="star"> Bookmark</label><button class="primary">Save progress</button><output role="status"></output></form></div>`
  const f=pane.querySelector('form'),e=f.elements
  const pack=setupRunner(f,x,draft,request)
  e.notes.value=draft.notes
  e.star.checked=!!draft.star
  if(draft.revision)e.stage.value=draft.stage
  f.oninput=()=>{f.dataset.dirty='true';f.querySelector('output').textContent='Unsaved edits'}
  f.onsubmit=async event=>{
   event.preventDefault()
   const source=pack()
   if(source.length>24000){f.querySelector('output').textContent='Combined drafts exceed the 24,000 character save limit.';return}
   const data={id:x.id,source,notes:e.notes.value,star:e.star.checked,stage:e.stage.value,revision:draft.revision}
   const output=f.querySelector('output')
   output.textContent='Saving…'
   const result=await request('study',data)
   draft.revision=result.revision
   saved.set(x.id,{...data,updated:Date.now()})
   if(output.textContent==='Saving…'){output.textContent='Progress saved';delete f.dataset.dirty}
   render()
  }
  const leave=()=>!f.dataset.dirty||confirm('Discard unsaved edits?')
  pane.querySelector('#return').onclick=()=>{if(leave()){pane.remove();library.forEach(el=>el.hidden=false);list.querySelector('[data-slug="'+x.id+'"]')?.focus()}}
  if(staff)pane.querySelector('#assign').onclick=()=>{if(leave())assign(x.title,prompt)}
  pane.scrollIntoView()
 }
}
