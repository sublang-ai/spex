// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {subscribe} from 'node:diagnostics_channel'
const lib = name=>import(process.env.DIST+'/guards/'+name+'.js')
const f=await lib('guards-fixture.test')
const {checkGuard,passes}=await lib('verify')
const {findTools}=await lib('tlc')
const {sayGuard}=await lib('report')
const dir=mkdtempSync(process.cwd()+'/attempt-')
const root=dir+'/project'
console.log(dir)
for(const [path,data] of Object.entries(f.FILES)) f.write(root,path,data)
f.write(root,f.GUARD_FILE,f.GUARD_YAML.replace('seconds: 60','seconds: 10'))
f.write(root,f.MODULE,f.BINDING_MJS+`
import {readFileSync} from 'node:fs'
if(readFileSync(new URL('../../../src/lock.mjs',import.meta.url),'utf8')===${JSON.stringify(f.CODE)}){
  process.once('exit',()=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,60000))
}
`)
const approval=spawnSync(process.execPath,[process.env.DIST+'/cli.js','approve',f.GUARD],{cwd:root,encoding:'utf8'})
console.log('approve status',approval.status,approval.stderr)
if(approval.status!==0) throw Error(approval.stdout)
const tools=await findTools()
console.log(tools.proof)
let n=0
subscribe('child_process',({process:child})=>{
 child.once('spawn',()=>{
  if(!child.spawnargs.some(a=>a.endsWith('/runner.js')))return
  const start=Date.now(),id=++n
  const job=JSON.parse(readFileSync(child.spawnargs.at(-1)))
  child.once('exit',(code,signal)=>{
   const lines=readFileSync(job.result,'utf8')
   writeFileSync(dir+'/runner-'+id+'.jsonl',lines)
   console.log('runner',id,'pid',child.pid,'ms',Date.now()-start,'code',code,'signal',signal,'last',lines.trim().split('\n').at(-1))
  })
 })
})
const report=await checkGuard(root,f.GUARD,{tools:async()=>tools,keep:null,full:true})
writeFileSync(dir+'/report.json',JSON.stringify(report,null,2))
sayGuard(report)
console.log('passes =',passes(report),'reasons =',report.reasons)
