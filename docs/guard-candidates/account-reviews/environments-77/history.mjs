// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import {pathToFileURL} from 'node:url';
import {registerHooks} from 'node:module';
import {createHash} from 'node:crypto';
import {dirname,join} from 'node:path';
import {mkdirSync,rmSync,writeFileSync,readFileSync,existsSync,realpathSync,mkdtempSync,symlinkSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const [, , mode]=process.argv;
const lib=process.env.DIST+'/lib/environment/';
const site={late:'const hadTarget = standing(target);',prune:'rmSync(join(dir, name), { recursive: true });',unpair:'rmSync(join(dir, name), { recursive: true, force: true });'}[mode];
if(site) registerHooks({load(url,context,next){
 const result=next(url,context);
 if(url!==pathToFileURL(lib+'exports.js').href) return result;
 const js=String(result.source);
 assert.equal(js.split(site).length,2);
 return {...result,source:js.replace(site,'globalThis.readerStep(dir,name); '+site)};
}});
const {exportEnvironment,removeExports}=await import(lib+'exports.js');
const {installRecord,INSTALL_RECORD}=await import(lib+'install-record.js');
const {requestsDigest}=await import(lib+'requests.js');
// Release fixture only, from the skill-placements binding.
const SKILLS = ['kit', 'tool'];
const released = (id) => `---\nname: ${id}\ndescription: The ${id} skill of acme/kit\n---\n\nPlaced from the package.\n`;
function release(root, selected) {
  const dir = join(root, '.spex', 'packages', 'acme', 'kit');
  rmSync(dir, { recursive: true, force: true });
  // Changing the public entries takes a different release, even with
  // exactly the same supporting files.
  const ids = SKILLS.filter((id) => selected.includes(id));
  const main = ids.length ? ids.map((id) => `skills/${id}`) : ['applets/page'];
  const version = `1.0.0-${ids.join('.') || 'page'}`;
  const files = {
    'meta.yaml': [
      'format: 3', 'org: acme', 'name: kit', `version: ${version}`,
      'description: The acme/kit package', 'license: Apache-2.0',
      `main: [${main.join(', ')}]`,
      '',
    ].join('\n'),
    'applets/page/index.html': '<!doctype html><title>Package page</title>\n',
  };
  for (const id of SKILLS) files[`skills/${id}/SKILL.md`] = released(id);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return {
    source: { registry: 'https://spex.sublang.ai', version, checksum: '0'.repeat(64) },
    requiredBy: [],
    main,
    files: Object.keys(files).sort().map((path) => ({
      path,
      sha256: createHash('sha256').update(files[path]).digest('hex'),
      executable: false,
    })),
  };
}
for(const variant of (['prune','unpair'].includes(mode)?['placed','absent']:['free'])){
 const root=realpathSync(mkdtempSync(join(process.env.TMPDIR,mode+'-')));
 console.log(mode,variant,root);
 const agent=join(root,'.claude/skills'), name=site?'kit':'mine', target=join(agent,name);
 mkdirSync(join(root,'.git'));
 const mark=join(target,'.spex-placed'), file=join(target,'SKILL.md');
 const read=p=>readFileSync(p,'utf8');
 function put(){
   mkdirSync(target);
   writeFileSync(file,'---\nname: '+name+'\ndescription: Reader skill\n---\nREADER');
   writeFileSync(join(target,'personal.txt'),'unique');
   console.log('reader',realpathSync(target),read(file).split('\n').at(-1),readdirSync(target));
 }
 async function place(selected){
   const entry=release(root,selected);
   const req='format: 2\npackages:\n  acme/kit: {version: '+entry.source.version+'}\n';
   writeFileSync(join(root,'spex.yaml'),req);
   const lock={format:2,requests:requestsDigest(req),packages:{'acme/kit':entry}};
   writeFileSync(join(root,'.spex/packages',INSTALL_RECORD),JSON.stringify(installRecord(lock)));
   return exportEnvironment({root,lock,workingFolder:root,userHome:null,agents:[]});
 }
 let hit=0;
 globalThis.readerStep=()=>{};
 if(variant!=='free'){
   await place(['kit']);
   assert(existsSync(mark));
   console.log('prior',JSON.parse(read(join(agent,'.spex-exports.json'))));
   if(variant==='absent') rmSync(target,{recursive:true});
 }
 if(site) globalThis.readerStep=(dir,id)=>{
   if(join(dir,id)!==target)return;
   hit++;
   console.log('callback before',site,'exists',existsSync(target),'marked',existsSync(mark));
   assert.equal(existsSync(target),variant==='placed');
   if(variant==='placed') rmSync(target,{recursive:true});
   put();
 };
 else {
   const dest=join(root,'.spex/skills');
   mkdirSync(dirname(agent));
   mkdirSync(dest,{recursive:true});
   symlinkSync(dest,agent);
   put();
 }
 if(mode==='unpair') console.log('removed',removeExports(root));
 else {
   const report=await place(mode==='prune'?[]:['kit']);
   console.log('report',JSON.stringify({changed:report.changed,claude:report.skillChanges?.filter(x=>x.folder.includes('claude')),skipped:report.skipped}));
 }
 if(site)assert.equal(hit,1);
 console.log('after',name,existsSync(target)?readdirSync(target):'ABSENT',existsSync(file)?read(file).trim().split('\n').at(-1):'', 'agent',readdirSync(agent));
}
