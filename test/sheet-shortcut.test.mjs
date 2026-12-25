import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Runs the real Cmd/Ctrl+Enter handler of the review sheet with a fake footer.
function press(button){
  const source=fs.readFileSync(new URL('../board/mailroom.mjs',import.meta.url),'utf8'),start=source.indexOf("$('cleanup-sheet').addEventListener('keydown'"),end=source.indexOf('\n});',start)+4;
  let handler,direct=0;
  const sheet={addEventListener:(type,fn)=>{handler=fn;}},panel={querySelector:selector=>selector==='[data-command=approve]'?button:null};
  vm.runInNewContext(source.slice(start,end),{$:id=>id==='cleanup-sheet'?sheet:panel,approve:()=>{direct++;},document:{querySelectorAll:()=>[]}});
  handler({metaKey:true,key:'Enter',preventDefault(){}});
  return direct;
}
test('Cmd+Enter approves nothing when the sheet offers no Approve button',()=>{
  assert.equal(press(null),0,'already approved, consumed or stale list: no approval');
});
test('Cmd+Enter does what the Approve button does, and respects its disabled state',()=>{
  let clicks=0;
  assert.equal(press({disabled:false,click:()=>{clicks++;}}),0);assert.equal(clicks,1);
  assert.equal(press({disabled:true,click:()=>{clicks++;}}),0);assert.equal(clicks,1);
});
