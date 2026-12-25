import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url)),template=path.join(root,'template');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
// every local file the page asks for: script/stylesheet/module references, then static imports
function needed(){
  const seen=new Set(['index.html']),queue=[...read('index.html').matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="(?!https?:|data:|#)([^"?]+)[^"]*"/g)].map(m=>m[1]);
  while(queue.length){const file=path.posix.normalize(queue.pop());if(seen.has(file))continue;seen.add(file);
    if(!file.endsWith('.mjs'))continue;
    for(const m of read(file).matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g))queue.push(path.posix.join(path.posix.dirname(file),m[1]));
  }
  return [...seen];
}
for(const readme of ['README.md','template/README.md'])test(readme+' step 5 names every file the board needs',()=>{
  const step=read(readme).split('\n').find(line=>line.startsWith('5. ')),served=[...step.matchAll(/`([^`]+)`/g)].map(m=>m[1]);
  const missing=needed().filter(file=>!served.some(s=>s.endsWith('/')?file.startsWith(s):file===s));
  assert.deepEqual(missing,[]);
});
test('every offline command in template/README.md runs inside a copy of template/',()=>{
  const commands=[...read('template/README.md').split('## Offline checks')[1].split('```')[1].matchAll(/^(?:DRY_RUN=1 )?node (\S+)(.*)$/gm)];
  assert(commands.length>=5);
  for(const [,script,args]of commands){
    assert(fs.existsSync(path.join(template,script)),script+' does not exist in a copy of template/');
    if(script.endsWith('check.mjs')&&!script.includes('-'))continue; // the full suite, run by CI itself
    execFileSync(process.execPath,[script,...args.trim().split(/\s+/).filter(Boolean)],{cwd:template,env:{...process.env,DRY_RUN:'1'},stdio:'pipe'});
  }
});
