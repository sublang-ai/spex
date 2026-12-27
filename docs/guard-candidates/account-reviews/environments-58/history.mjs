// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import * as f from 'node:fs'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
const work=f.mkdtempSync(join(process.env.TMPDIR,'hard-'))
const root=join(work,'project')
console.log(root)
const mkdir=p=>f.mkdirSync(p,{recursive:true})
mkdir(join(root,'.git'))
process.chdir(root)
mkdir('specs')
const path='specs/packages/kit.md', record='.spex/placed.json'
const read=p=>f.readFileSync(p,'utf8'), write=f.writeFileSync
const edit='<!-- Placed by Spex from acme/kit 1.0.0; an edit makes this file yours. -->\n\n# kit\n\nMy saved edit.\n'
function install(){
 const r=spawnSync(process.execPath,[join(process.env.DIST,'cli.js'),'install'],{encoding:'utf8'})
 console.log(r.stdout.trim(),r.stderr.trim(),'exit='+r.status)
 return r.status
}
write('spex.yaml','format: 2\npackages: {}\n')
mkdir('specs/packages')
write(path,edit)
f.linkSync(path,'.gitattributes')
 console.log('before='+JSON.stringify(read(path)),'record='+f.existsSync(record),'physical='+f.realpathSync(path))
 if(f.existsSync('.gitattributes'))console.log('same inode='+ (f.statSync(path).ino===f.statSync('.gitattributes').ino))
const status=install()
if(f.existsSync(path)){
 const after=read(path)
 console.log('after='+JSON.stringify(after))
 if(after.startsWith(edit))console.log('appended='+JSON.stringify(after.slice(edit.length)))
}else console.log('after=missing','packages='+f.existsSync('specs/packages'))
console.log('record='+ (f.existsSync(record)?read(record):'absent'))
process.exitCode=status??1
