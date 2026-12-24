import {liveCode} from './syntax.js'
const iconPaths={
 Platform:'M3 21h18M5 21V8h14v13M3 8l9-5 9 5H3M9 12v5m6-5v5',
 Engagement:'M4 20V10m8 10V4m8 16v-7',
 Overview:'M3 3h7v8H3zM14 3h7v5h-7zM3 15h7v6H3zM14 12h7v9h-7z',
 Practice:'M3 4h7l2 2 2-2h7v15h-7l-2 2-2-2H3zM12 6v15',
 Coding:'m8 6-6 6 6 6m8-12 6 6-6 6M14 3l-4 18',
 Questions:'M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h3',
 Publish:'M12 16V3m-5 5 5-5 5 5M4 14v7h16v-7',
 Members:'M14 20v-2a6 6 0 0 0-12 0v2M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0m4-3a4 4 0 0 1 0 7m1 2q5 0 5 7',
 Results:'M4 20V9m8 11V3m8 17v-7',
 Workspace:'M3 7h18M3 17h18M8 4v6m8 4v6',
 theme:'M21 13a9 9 0 1 1-10-10 9 9 0 0 0 10 10Z',
 menu:'M3 5h18v14H3zM9 5v14',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',
 arrow:'M4 12h16m-7-7 7 7-7 7'
}
export const icon=name=>`<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${iconPaths[name]}"/></svg>`
export function landing(main,tools,auth){
 tools.innerHTML='<button id="signin">Sign in</button><button class="primary" id="toggle">Get started</button>'
 main.innerHTML=`<section class="hero">
 <article><small><span></span> CODING &amp; ASSESSMENT</small>
 <h1>Don’t just learn to code.<br><em>Become an engineer.</em></h1>
 <p>Practice intelligently, build real-world skills and prove your potential with a complete coding and assessment ecosystem.</p>
 <div class="actions"><button class="primary" id="start">Start Coding ${icon('arrow')}</button><a href="#institutes">Explore for Institutes</a></div></article>
 <section class="demo"><div class="toolbar">${icon('Coding')}<strong>Algorithm lab</strong><span>Interactive example</span></div>
 <div class="demoBody"><small>ARRAYS &nbsp; / &nbsp; PREFIX SUMS</small><h2>Battery reserve</h2>
 <p>How much initial charge keeps the battery from falling below zero?</p>
 <div id="plot"></div><div id="steps" aria-label="Sequence steps"></div>
 <div class="answer"><span id="trace" aria-live="polite"></span><button id="step">Next step &rarr;</button></div></div></section></section>
 <section id="institutes"><small>ONE WORKSPACE FOR EACH ROLE</small><h2>Where do you want to begin?</h2><p>Already registered for practice? <button id="institutionLogin">Sign in to your institution</button></p>
 <div class="paths">${[['Personal','Practice','Study independently','Find a pattern, explore company-oriented study tracks and keep a private revision list.'],['Tutor','Coding','Teach a cohort','Turn a practice exercise into a coding assignment and return feedback on submissions.'],['Institute','Members','Run assessments','Invite trainers, schedule tests for selected students and export scores.']].map(([kind,i,title,desc])=>`<article>${icon(i)}<h3>${title}</h3><p>${desc}</p><button data-kind="${kind}">${kind==='Personal'?'Student':kind} setup ${icon('arrow')}</button></article>`).join('')}</div></section>
 <section class="faq"><h2>Before you start</h2><details><summary>Can I join an existing class?</summary>Choose Get started and enter the invitation code your instructor shared. Existing users can join from Workspace.</details>
 <details><summary>How are assignments marked?</summary>Teachers review code and release feedback. Multiple-choice tests are scored automatically. The practice editor saves drafts without running them.</details>
 <details><summary>What is included in this preview?</summary>This local evaluation has no paid plans. Practice problems are previews. Mission labs and verified skill passports are not available yet.</details>
 <button class="primary" id="begin">Create a workspace</button></section>`
 const find=id=>document.getElementById(id)
 find('institutionLogin').onclick=find('signin').onclick=()=>auth(false)
 find('toggle').onclick=find('begin').onclick=()=>auth(true)
 find('start').onclick=()=>auth(true,'Personal')
 main.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>auth(true,b.dataset.kind))
 const values=[3,-2,-4,5,-3,2],totals=[0]
 values.forEach(x=>totals.push(totals.at(-1)+x))
 let active=3
 const points=totals.map((v,i)=>[24+i*66,95-v*19])
 function draw(){
  const line=points.map(p=>p.join(','))
  find('plot').innerHTML=`<svg viewBox="0 0 444 174" role="img" aria-label="Running totals up to this step: ${totals.slice(0,active+1).join(', ')}">
   ${[19,57,95,133,171].map(y=>`<path d="M8 ${y}H436" stroke="${y===95?'#7394b6':'#273b53'}" stroke-dasharray="4 5"/>`).join('')}
   <polyline points="${line.join(' ')}" stroke="#3a546d" fill="none" stroke-width="2"/>
   <polyline points="${line.slice(0,active+1).join(' ')}" stroke="#50e6c7" fill="none" stroke-width="3"/>
   ${points.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i===active?7:4}" fill="${i<=active?'#50e6c7':'#7898b4'}"/><text x="${x}" y="${y-14}" font-size="14" text-anchor="middle" fill="#d5e6fa">${totals[i]}</text>`).join('')}</svg>`
  find('steps').innerHTML=values.map((v,i)=>`<button aria-label="Step ${i+1}, change ${v}" aria-pressed="${active===i+1}">${v>0?'+':''}${v}</button>`).join('')
  find('steps').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{active=i+1;draw();find('steps').children[i].focus()})
  find('trace').textContent='Reserve needed so far: '+Math.max(0,-Math.min(...totals.slice(0,active+1)))
  find('step').textContent=active===values.length?'Restart':'Next step →'
 }
 find('step').onclick=()=>{active=active%values.length+1;draw()}
 draw()
}
export function enhanceEditor(box,editor){
 if(!editor||editor.dataset.enhanced)return
 editor.dataset.enhanced='yes'
 const area=editor.closest('.split')
 const bar=document.createElement('div')
 bar.className='codebar'
 bar.innerHTML='<strong>Source</strong><span></span><button type="button" aria-label="Decrease font size">A−</button><button type="button" aria-label="Increase font size">A+</button><button type="button" aria-pressed="false">Focus</button>'
 editor.closest('label').before(bar)
 const lines=document.createElement('div')
 lines.className='codebox'
 editor.before(lines)
 const gutter=document.createElement('pre')
 gutter.setAttribute('aria-hidden','true')
 lines.append(gutter,editor)
 editor.wrap='off'
 editor.setAttribute('aria-label','Source code')
 const track=()=>{
  const before=editor.value.slice(0,editor.selectionStart)
  bar.querySelector('span').textContent='Ln '+before.split('\n').length+' · Col '+(before.length-before.lastIndexOf('\n'))
 }
 const highlight=liveCode(editor,lines)
 const update=()=>{
  highlight()
  gutter.textContent=editor.value.split('\n').map((_,i)=>i+1).join('\n')
  track()
 }
 for(const evt of ['keyup','click','select'])editor.addEventListener(evt,track)
 editor.addEventListener('input',update)
 editor.addEventListener('scroll',()=>gutter.scrollTop=editor.scrollTop)
 const [minus,plus,focus]=bar.querySelectorAll('button')
 let size=14
 function resize(n){size=Math.max(12,Math.min(22,n));lines.style.setProperty('--size',size+'px')}
 minus.onclick=()=>resize(-1)
 plus.onclick=()=>resize(1)
 focus.onclick=()=>{focus.setAttribute('aria-pressed',area.classList.toggle('focused'));editor.focus()}
 const handle=document.createElement('input')
 handle.type='range';handle.min=25;handle.max=60;handle.value=40
 handle.setAttribute('aria-label','Problem panel width')
 handle.oninput=()=>area.style.setProperty('--split',handle.value+'%')
 area.classList.add('studio')
 area.querySelector('article').prepend(handle)
 update()
}
