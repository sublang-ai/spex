// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import * as f from 'node:fs'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
const dist=process.env.DIST+'/'
const {ContentStore,install,requestsDigest,serializeLock,parseLock}=await import(dist+'lib/environment/index.js')
const {fileVersion}=await import(dist+'lib/files.js')
const mode=process.argv[2], base=f.mkdtempSync(join(process.cwd(),mode+'-'))
console.log(base)
const root=join(base,'project'),home=join(base,'home'),cache=join(home,'cache'),store=new ContentStore(home)
process.env.SPEX_HOME=home
f.mkdirSync(join(root,'.git'),{recursive:true})
const hash=b=>createHash('sha256').update(b).digest('hex')
const registry='https://example.invalid',version='1.0.0',name='team/kit',path='skills/greet/SKILL.md'
const text='format: 2\nregistry: '+registry+'\npackages:\n  team/kit: {version: 1.0.0}\n'
const main=['skills/greet']
const meta=JSON.stringify({format:3,org:'team',name:'kit',version,description:'A greeting',license:'Apache-2.0',main})+'\n'
const good='---\nname: greet\ndescription: Greet the reader.\n---\n\nHello.\n',bad=good.replace('Hello','Other')
const files=[['meta.yaml',meta],[path,good]].map(([path,b])=>({path,sha256:hash(b),executable:false}))
const entry={source:{registry,version,checksum:hash('offline')},requiredBy:[],main,files}
const disk=join(root,'spex.lock')
f.writeFileSync(join(root,'spex.yaml'),text)
f.writeFileSync(disk,serializeLock({format:2,requests:requestsDigest(text),packages:{[name]:entry}}))
const lock=parseLock(f.readFileSync(disk,'utf8')),lockVersion=fileVersion(disk)
const key=store.pathOf(hash(good)),target=join(root,'.spex/packages',name,path)
store.put(Buffer.from(meta),hash(meta))
console.log(path,'locked',hash(good))
const inspect=p=>f.existsSync(p)?hash(f.readFileSync(p)):'absent'
store.put(Buffer.from(good),hash(good))

 f.chmodSync(key,0o600)
 f.writeFileSync(key,bad)
 console.log('before',inspect(key))
 f.chmodSync(key,0o444)
 f.chmodSync(store.root,0o555)
 try{
 const res=spawnSync(process.execPath,[dist+'cli.js','install'],{cwd:root,encoding:'utf8',timeout:15000})
 console.log('exit',res.status,res.stdout,res.stderr,'named', (res.stderr+res.stdout).includes(path))
 try{await install({root,lock,lockVersion,pathRoot:root,store,cache})}catch(e){console.log("library repeat",e.cause?.code,e.cause?.syscall,"at key",e.cause?.path===key)}
 }finally{f.chmodSync(store.root,0o755);f.chmodSync(key,0o444)}
console.log('store',inspect(key),'installed',inspect(target),'disk lock unchanged',lockVersion===fileVersion(disk))
