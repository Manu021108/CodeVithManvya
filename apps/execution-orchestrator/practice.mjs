import {execFile} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {catalog} from '../api/catalog.mjs'

const languages={
 C:['main.c','gcc -std=c17 main.c -o solution -lm','./solution'],
 'C++':['main.cpp','g++ -std=c++17 main.cpp -o solution','./solution'],
 Java:['Main.java','javac -J-Xmx192m Main.java','java -Xmx128m Main'],
 Python:['main.py','','python3 main.py'],
 JavaScript:['main.js','','node main.js']
}
// Fixed commands only. Source and inputs arrive as JSON on stdin.
const driver=`
import json,sys,subprocess,tempfile
file,build,run,source,inputs=json.load(sys.stdin)
with open(file,'w') as f: f.write(source)
def execute(cmd,data,seconds):
    with tempfile.TemporaryFile() as out,tempfile.TemporaryFile() as err:
        try:
            p=subprocess.run(cmd.split(),input=data.encode(),stdout=out,stderr=err,timeout=seconds)
        except subprocess.TimeoutExpired:
            return {'error':'Time limit exceeded'}
        def read(stream):
            stream.seek(0)
            return stream.read(8193).decode('utf8','replace')
        if p.returncode: return {'error':read(err) or 'Exit code '+str(p.returncode)}
        text=read(out)
        if len(text)>8192: return {'error':'Output limit exceeded'}
        return {'output':text,'stderr':read(err)}
result=execute(build,'',10) if build else {}
if 'error' not in result:
    result={'cases':[execute(run,i+'\\n',3) for i in inputs]}
print(json.dumps(result))
`
let active=0
function container(payload){
 const name='practice-'+randomUUID()
 return new Promise((resolve,reject)=>{
  const proc=execFile('docker',['run','--rm','--pull=never','--name',name,'-i','--network=none',
   '--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--user=65534:65534',
   '--pids-limit=64','--memory=512m','--memory-swap=512m','--cpus=1','--ulimit','fsize=8388608:8388608',
   '--tmpfs','/tmp:rw,exec,nosuid,nodev,size=96m,mode=1777','manvya-practice:1','timeout','24','python3','-c',driver],
   {windowsHide:true,timeout:32000,maxBuffer:700000},(err,out)=>{
    if(err){
     if(err.killed)execFile('docker',['rm','-f',name],{windowsHide:true,timeout:5000},()=>{})
     return reject(Error(err.code===124||err.killed?'Execution timed out.':'Compiler unavailable. Start Docker Desktop and run npm run compiler:setup if needed.'))
    }
    try{resolve(JSON.parse(out))}catch{reject(Error('Compiler returned incomplete output.'))}
   })
  proc.stdin.on('error',()=>{})
  proc.stdin.end(JSON.stringify(payload))
 })
}
export async function runPractice({id,language,source,input,mode},privateInput){
 const problem=catalog.find(x=>x.id===id)
 const hidden=mode==='hidden'&&typeof privateInput==='string'
 if(!hidden&&!problem||typeof language!=='string'||!Object.hasOwn(languages,language)||(!hidden&&!['custom','samples'].includes(mode)))throw Error('Choose a problem and language.')
 if(typeof source!=='string'||!source.trim()||source.length>24000)throw Error('Enter up to 24,000 characters of code.')
 if(mode==='custom'&&(typeof input!=='string'||input.length>16000))throw Error('Custom input must be at most 16,000 characters.')
 if(active>=2)throw Error('Both runners are busy. Try again shortly.')
 const cases=hidden?[{input:privateInput}]:mode==='samples'?problem.samples:[{input}]
 active++
 try{
  const result=await container([...languages[language],source,cases.map(c=>c.input)])
  if(typeof result.error==='string')return {compileError:result.error}
  if(!Array.isArray(result.cases)||result.cases.length!==cases.length)throw Error('Incomplete test run.')
  return {cases:cases.map(({output:expected},i)=>{
   const {output='',error,stderr}=result.cases[i]
   return {output,error,stderr,expected,passed:expected===undefined?undefined:!error&&String(output).trim()===expected.trim()}
  })}
 }finally{active--}
}

