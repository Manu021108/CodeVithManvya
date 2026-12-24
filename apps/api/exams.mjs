import {createHash} from 'node:crypto'

export function rules(body,check){
 const {instructions='',passMark=null,shuffle=false,sections=[]}=body
 check(typeof instructions==='string'&&instructions.length<=2000,'Instructions must fit in 2,000 characters')
 check(passMark===null||Number.isInteger(passMark)&&passMark>=0&&passMark<=100,'Enter a passing percentage from 0 to 100')
 check(typeof shuffle==='boolean'&&Array.isArray(sections)&&(!sections.length||sections.length===body.ids.length))
 check(sections.every(s=>typeof s==='string'&&s.trim()&&s.length<=60),'Each question needs a section name')
 return {instructions:instructions.trim(),passMark,shuffle,sections:sections.map(s=>s.trim())}
}

export function paper(exam,ids,settings,user){
 const groups=new Map()
 ids.forEach((id,i)=>{
  const section=settings.sections?.[i]||'General'
  if(!groups.has(section))groups.set(section,[])
  const order=createHash('sha256').update([exam,user,id].join(':')).digest('hex')
  groups.get(section).push({id,section,order})
 })
 return [...groups.values()].flatMap(rows=>settings.shuffle?rows.sort((a,b)=>a.order.localeCompare(b.order)):rows)
}

export function roster(exam,settings,all,now){
 const audience=exam.audience&&new Set(JSON.parse(exam.audience))
 const total=JSON.parse(exam.ids).length
 const students=all(`SELECT m.u,email,answers,deadline,score,m.suspended FROM member m
  JOIN users ON users.id=m.u LEFT JOIN attempts a ON a.u=m.u AND a.e=?
  WHERE m.o=? AND m.role='Student' ORDER BY email`,exam.id,exam.o)
  .filter(s=>!audience||audience.has(s.u))
  .map(({answers,deadline,score,email,suspended})=>({
   email,deadline,score,suspended,answered:Object.keys(JSON.parse(answers||'{}')).length
  }))
 return {students,total,now,passMark:settings.passMark??null,paused:!!settings.paused}
}
