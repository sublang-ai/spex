// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import fs from 'node:fs'
import os from 'node:os'
import {createRequire,registerHooks,syncBuiltinESMExports} from 'node:module'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
const [kind,op,dir]=process.argv.slice(2)
import {pathToFileURL} from 'node:url'
const base=pathToFileURL(process.env.DIST+'/lib/').href
const origin='https://example.invalid'
const home=dir||fs.mkdtempSync(process.env.SPEX_HOME+'/trial-')
const file=home+'/local/credentials.yaml', lock=file+'.lock'
const pair=x=>({access:x,accessExpiresAt:x==='A'?1000:3600000,refresh:'refresh-'+x})
const A=pair('A'), B=pair('B'), C=pair('C')
const {parse}=createRequire(base+'git-host.js')('yaml')
const disk=()=>fs.existsSync(file)?parse(fs.readFileSync(file,'utf8')).hosts['registry:'+origin]:null
const label=()=>disk()?.access??'absent'
if(kind==='child'){
  // Only this rival's view of host and elapsed time is simulated.
  const now=Date.now, uptime=os.uptime
  Date.now=()=>now()+660000
  os.uptime=()=>uptime()+660
  os.hostname=()=> 'rival.invalid'
  syncBuiltinESMExports()
  const holder=JSON.parse(fs.readFileSync(lock,'utf8'))
  console.log('simulated foreign='+ (holder.host!==os.hostname()),'ageMinutes='+Math.floor((Date.now()-Date.parse(holder.createdAt))/60000))
  const {fileCredentialStore}=await import(base+'git-host.js')
  const other=fileCredentialStore(home,origin)
  const read=await other.read()
  assert.deepEqual(read,A)
  console.log('rival replace='+other.replace(read,B),'disk='+label(),'lock='+fs.existsSync(lock))
  process.exit(0)
}
console.log(kind,op,home)
let armed=false, calls=0
globalThis.intervene=()=>{
  if(!armed)return
  calls++
  console.log('after check disk='+label(),'lock='+fs.existsSync(lock))
  if(kind==='foreign'){
    const result=spawnSync(process.execPath,[process.argv[1],'child',op,home],{encoding:'utf8'})
    process.stdout.write(result.stdout)
    process.stderr.write(result.stderr)
    assert.equal(result.status,0)
  }
  console.log('before resume disk='+label(),'lock='+fs.existsSync(lock))
  assert.deepEqual(disk(),B)
}
{
  const [target,mark]=op==='remove'?['git-host.js','rmSync(file, { force: true });']:['files.js','renameSync(temporary, file);']
  registerHooks({load(url,ctx,next){
    const loaded=next(url,ctx)
    if(url!==base+target)return loaded
    const source=Buffer.from(loaded.source).toString()
    assert.equal(source.split(mark).length,2)
    return {...loaded,source:source.replace(mark,'globalThis.intervene(); '+mark)}
  }})
}
const {fileCredentialStore,GitHostClient}=await import(base+'git-host.js')
const store=fileCredentialStore(home,origin)
assert.equal(store.replace(null,A),true)
const original=await store.read()
assert.deepEqual(original,A)
{
  armed=true
  const ok=store.replace(original,op==='remove'?null:C)
  console.log('resumed replace='+ok,'disk='+label(),'exists='+fs.existsSync(file))
  assert.equal(calls,1)
}
