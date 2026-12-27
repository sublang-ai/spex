// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import * as fs from 'node:fs';
import {spawnSync} from 'node:child_process';
const {parseLock}=await import(process.env.DIST+'/lib/environment/lock.js');
const {readPlacedRecord}=await import(process.env.DIST+'/lib/environment/placed-record.js');

console.log(process.cwd());
fs.mkdirSync('specs');
fs.mkdirSync('.spex/skills',{recursive:true});
fs.symlinkSync('../.spex/skills','specs/packages');
const requests={format:2,packages:{}};
function add(org){
  fs.mkdirSync(org+'/spec',{recursive:true});
  fs.writeFileSync(org+'/meta.yaml',JSON.stringify({format:3,org,name:'kit',version:'1.0.0',description:'The kit package',license:'Apache-2.0',main:['spec']}));
  fs.writeFileSync(org+'/spec/kit.md',`# kit: Kit

## Intent

The ${org} kit.

## External Behavior

### kit-1

The kit shall stand.

## Verification

### kit-2

When read, the suite shall assert it stands [[kit-1](#kit-1)].
`);
  requests.packages[org+'/kit']={path:org};
  fs.writeFileSync('spex.yaml',JSON.stringify(requests)+'\n');
}
function install(){
  const result=spawnSync('node',[process.env.DIST+'/cli.js','install'],{encoding:'utf8'});
  console.log('install exit',result.status);
  process.stdout.write(result.stdout+result.stderr);
  if(result.status!==0) process.exit(1);
  const lock=parseLock(fs.readFileSync('spex.lock','utf8'));
  for(const [name,r] of Object.entries(lock.packages)) console.log('locked',name,r.main.join(','),'present='+fs.existsSync(r.source.path));
  console.log('packages ->',fs.readlinkSync('specs/packages'));
  console.log(fs.readFileSync('specs/packages/kit.md','utf8').split('\n')[0]);
  console.log('record',Object.keys(readPlacedRecord(process.cwd()).specs).join(','));
}
add('zeta'); install();
add('acme'); install();
