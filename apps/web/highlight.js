const grammars={Python:'python','C++':'cpp',C:'c',Java:'java',JavaScript:'javascript'}

export function liveCode(editor,lines){
 const view=document.createElement('div')
 view.className='syntaxView'
 view.setAttribute('aria-hidden','true')
 const paint=document.createElement('pre')
 view.append(paint)
 lines.append(view)
 editor.autocapitalize='off'
 editor.setAttribute('autocorrect','off')
 editor.setAttribute('autocomplete','off')
 const language=()=>editor.form?.querySelector('#language')?.value||editor.dataset.language
 function sync(){
  paint.style.transform='translate('+(-editor.scrollLeft)+'px,'+(-editor.scrollTop)+'px)'
 }
 editor.addEventListener('scroll',sync)
 editor.addEventListener('keydown',e=>{
  if(editor.readOnly||e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return
  const {selectionStart:start,selectionEnd:end,value}=editor
  const left=value.slice(0,start),right=value.slice(end)
  const before=left.at(-1),after=right[0]
  const pairs={'(':')','[':']','{':'}','"':'"',"'":"'"}
  function insert(text,back=0){
   e.preventDefault()
   if(value.length-end+start+text.length>editor.maxLength)return
   // Preserve native browser undo history when supported.
   if(!document.execCommand('insertText',false,text)){
    editor.setRangeText(text,start,end,'end')
    editor.dispatchEvent(new Event('input',{bubbles:true}))
   }
   if(back)editor.setSelectionRange(start+text.length-back,start+text.length-back)
  }
  if(e.key==='Enter'){
   const line=left.slice(left.lastIndexOf('\n')+1)
   const indent=line.match(/^\s*/)[0]
   const deeper=/[({\[]\s*$/.test(line)||language()==='Python'&&/:\s*(#.*)?$/.test(line)
   const tail=deeper&&after&&pairs[before]===after?'\n'+indent:''
   insert('\n'+indent+(deeper?'    ':'')+tail,tail.length)
  }else if(e.key==='Tab'&&!e.shiftKey){
   if(start===end)insert('    ')
   else{
    const block=value.slice(start,end).replace(/\n(?=.)/g,'\n    ')
    insert('    '+block)
    editor.setSelectionRange(start,start+4+block.length)
   }
  }else if(start===end&&after===e.key&&Object.values(pairs).includes(after)&&before!=='\\'){
   e.preventDefault()
   editor.setSelectionRange(start+1,start+1)
  }else if(Object.hasOwn(pairs,e.key)&&(!after||/[\s)\]},;]/.test(after))&&
    (pairs[e.key]!==e.key||!before||!/[\\\w]/.test(before))){
   insert(e.key+value.slice(start,end)+pairs[e.key],1)
  }
 })
 return ()=>{
  const lang=grammars[language()]
  const grammar=window.Prism?.languages[lang]
  if(!grammar){lines.classList.remove('highlighted');return}
  try{
   paint.innerHTML=window.Prism.highlight(editor.value,grammar,lang)
   lines.classList.add('highlighted')
   sync()
  }catch{lines.classList.remove('highlighted')}
 }
}
