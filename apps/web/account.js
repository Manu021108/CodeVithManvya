export const options=await fetch('/auth-config',{cache:'no-store'}).then(r=>r.json())
const {firebase,emailEnabled,mfaAvailable}=options
const second='<label>Authenticator or recovery code (if enabled)<input name="factor" autocomplete="one-time-code" maxlength="32"></label>'
const password='<label>Current password<input type="password" name="pass" autocomplete="current-password"></label>'
const proof='<label>Email code<input name="proof" autocomplete="one-time-code" maxlength="64"></label>'
const methods='<label>Confirm identity with<select name="method"><option value="">Password</option><option value="google">Google</option><option value="github">GitHub</option></select></label>'
const fields=f=>Object.fromEntries(new FormData(f))
function status(f,message){f.querySelector('[role=status]').textContent=message}
async function provider(action,data,method){
 const {authenticate}=await import('./firebase-client.js')
 return authenticate(firebase,action,data,method)
}
async function confirmIdentity(data){
 if(!firebase)return data
 const result=await provider('login',data,data.method)
 if(!result.idToken)throw Error(result.message)
 const {pass,...safe}=data
 return {...safe,...result}
}
export function accessForm(f,register,request,refresh){
 const send=f.querySelector('.primary')
 const extra=document.createElement('div')
 extra.className='identity'
 send.before(extra)
 extra.innerHTML=(register?'':second)+(firebase?
 '<details><summary>Link an existing local account</summary><label>Original CodeVthManvya password<input type="password" autocomplete="off" name="legacy"></label></details>':
 emailEnabled?'<button type="button" id="verifyEmail">Send verification code</button>'+proof:'')+
 '<p role="status"></p>'
 if(emailEnabled&&!firebase)f.querySelector('#verifyEmail').onclick=async()=>{
  await request('request-code',{email:f.elements.email.value,purpose:'verify'})
  status(f,'Check your inbox. Your code expires in 15 minutes.')
 }
 if(firebase){
  f.insertAdjacentHTML('beforeend','<div class="providers"><button type="button" data-provider="google">Continue with Google</button><button type="button" data-provider="github">Continue with GitHub</button></div>')
  let created=false
  const login=async method=>{
   if(register&&f.elements.org.required&&!f.elements.org.reportValidity())return
   const data=fields(f)
   const result=await provider(register&&!method&&!created?'register':'login',data,method)
   if(result.message){
    status(f,result.message+(register?' Click Finish registration once verified.':' Sign in once verified.'))
    if(register){created=true;send.textContent='Finish registration'}
    return
   }
   await request('firebase-login',{...result,kind:data.kind||'Personal',org:data.org,invite:data.invite,legacy:data.legacy,factor:data.factor})
   await refresh()
  }
  const resend=document.createElement('button')
  resend.type='button'
  resend.textContent='Resend verification email'
  send.after(resend)
  const buttons=[send,resend,...f.querySelectorAll('[data-provider]')]
  async function run(task){
   if(send.disabled)return
   buttons.forEach(b=>b.disabled=true)
   status(f,'')
   document.querySelector('#error').textContent=''
   try{await task()}catch(err){status(f,err.message)}
   finally{buttons.forEach(b=>b.disabled=false)}
  }
  resend.onclick=()=>run(async()=>{
   if(!f.elements.email.reportValidity()||!f.elements.pass.reportValidity())return
   const result=await provider('resend',fields(f))
   if(register){created=true;send.textContent='Finish registration'}
   status(f,result.message+(register?' Click Finish registration once verified.':' Sign in once verified.'))
  })
  f.onsubmit=e=>{e.preventDefault();return run(()=>login())}
  for(const b of f.querySelectorAll('[data-provider]'))b.onclick=()=>run(()=>login(b.dataset.provider))
 }
 if(!register&&(firebase||emailEnabled)){
  f.insertAdjacentHTML('beforeend','<div class="recovery"><button type="button" id="forgot">Forgot password?</button><button type="button" id="restore">Cancel account deletion</button></div>')
  f.querySelector('#forgot').onclick=async()=>{
   const email=f.elements.email.value
   if(!f.elements.email.reportValidity())return
   if(firebase){status(f,(await provider('forgot',{email})).message);return}
   await request('request-code',{email,purpose:'reset'})
   recover('reset',email)
  }
  f.querySelector('#restore').onclick=async()=>{
   const email=f.elements.email.value
   if(!f.elements.email.reportValidity())return
   if(!firebase)await request('request-code',{email,purpose:'restore'})
   recover('restore',email)
  }
 }
 function recover(action,email){
  const reset=action==='reset'
  f.innerHTML='<h2>'+(reset?'Reset password':'Recover account')+'</h2><p>'+(firebase?'Confirm your identity to cancel deletion.':'If eligible, a code has been sent. Enter it within 15 minutes.')+'</p>'+
   (firebase?methods:proof)+(reset?'<label>New password<input name="pass" type="password" minlength="12" required autocomplete="new-password"></label>':password)+second+
   '<button class="primary">Confirm</button><button type="button">Back to sign in</button><p role="alert" id="formError"></p><p role="status"></p>'
  f.querySelector('[type=button]').onclick=()=>location.reload()
  f.onsubmit=async e=>{
   e.preventDefault()
   await request(action,await confirmIdentity({...fields(f),email}))
   f.reset();status(f,'Account updated. Return to sign in.')
  }
 }
}
export function securitySettings(box,state,request,refresh){
 const section=document.createElement('section')
 section.className='account'
 box.prepend(section)
 section.innerHTML='<h3>Account security</h3><p>'+(state.verified?'Email verified':'Local account · Email unverified')+' · '+(state.hasMfa?'Two-factor enabled':'Two-factor off')+'</p>'+
 '<div class="actions"><button id="allOut">Sign out all devices</button><button id="history">Security activity</button></div><div id="timeline"></div>'
 section.querySelector('#allOut').onclick=async()=>{const result=await request('logout');if(result.warning)alert(result.warning);location.reload()}
 section.querySelector('#history').onclick=async()=>{
  const events=await request('security-events')
  const panel=section.querySelector('#timeline')
  panel.replaceChildren()
  for(const row of events){const p=document.createElement('p');p.textContent=new Date(row.stamp).toLocaleString()+' · '+row.event;panel.append(p)}
  if(!events.length)panel.textContent='No activity logged yet.'
 }
 if(state.hasMfa&&!firebase)box.querySelector('#password button').insertAdjacentHTML('beforebegin',second)
 if(firebase){
  box.querySelector('#password').remove()
  const reset=document.createElement('button')
  reset.textContent='Email password reset link'
  reset.onclick=async()=>{reset.textContent=(await provider('forgot',{email:state.email})).message}
  section.append(reset)
 }
 if((state.role==='Owner'||state.platform)&&['Tutor','Institute'].includes(state.orgs.find(x=>x.id===state.o).kind)){
  section.insertAdjacentHTML('beforeend','<form id="batch"><h3>New private batch</h3><p>Each batch has separate members, tests and reports. Invite members after creating it.</p><label>Batch name<input required maxlength="60" name="batchName"></label><button>Create and switch</button></form>')
  section.querySelector('#batch').onsubmit=async e=>{e.preventDefault();await request('batch',{name:e.target.elements.batchName.value});await refresh()}
 }
 if(!mfaAvailable&&!emailEnabled&&!firebase)return
 function sensitive(title,action){
  const wrap=document.createElement('details')
  const deleting=action==='delete-account'
  wrap.innerHTML='<summary>'+title+'</summary><form>'+(firebase?methods:'')+password+(state.hasMfa?second:'')+
  (deleting?'<p>Access stops now. You have seven days to cancel deletion from sign-in. Graded records are retained under an anonymous identifier. Transfer shared workspaces first.</p><label>Type DELETE<input name="confirm" required pattern="DELETE"></label>':'')+
  '<button>'+title+'</button><p role="status"></p></form>'
  section.append(wrap)
  const f=wrap.querySelector('form')
  f.onsubmit=async e=>{
   e.preventDefault()
   const result=await request(action,await confirmIdentity({...fields(f),email:state.email}))
   f.reset()
   if(deleting){if(result.warning)alert(result.warning);location.reload();return}
   if(action==='mfa-disable'){await refresh();return}
   f.innerHTML='<p>Scan in your authenticator, or enter the setup key. Keep it private.</p><img alt="Authenticator setup QR"><code></code><label>Six-digit code<input name="factor" inputmode="numeric" required pattern="[0-9]{6}"></label><button>Confirm setup</button>'
   f.querySelector('img').src=result.image
   f.querySelector('code').textContent=result.secret
   f.onsubmit=async ev=>{
    ev.preventDefault()
    const {codes}=await request('mfa-confirm',fields(f))
    f.innerHTML='<strong>Save these single-use recovery codes now.</strong><p>They will not be displayed again.</p><pre></pre><button type="button">I saved my codes</button>'
    f.querySelector('pre').textContent=codes.join('\n')
    f.querySelector('button').onclick=refresh
   }
  }
 }
 if(mfaAvailable)sensitive(state.hasMfa?'Disable two-factor authentication':'Set up two-factor authentication',state.hasMfa?'mfa-disable':'mfa-start')
 if((firebase||emailEnabled)&&state.verified)sensitive('Delete account','delete-account')
}
