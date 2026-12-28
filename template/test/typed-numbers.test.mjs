// A box of type=number drops a typed comma without a word: "12,5" arrives as 125. The two settings forms use text boxes that
// read whole numbers only; any other text is refused with a word under the box and nothing is saved from it.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {settings} from '../mail/scripts/settings.mjs';
const read=name=>fs.readFileSync(new URL('../'+name,import.meta.url),'utf8');
test('no box of type=number in the page or its forms',()=>{
  for(const file of ['index.html',...fs.readdirSync(new URL('../board/',import.meta.url)).filter(x=>x.endsWith('.mjs')).map(x=>'board/'+x)])
    assert.doesNotMatch(read(file).replace(/^\s*\/\/.*$/gm,''),/type\s*[:=]\s*["']number["']/,file);
});
test('both forms read their numbers through the same box',()=>{
  assert.match(read('board/mail-settings.mjs'),/wholeNumber\(/);assert.equal(read('board/cleanup.mjs').match(/wholeNumber\(/g)?.length,2);
});
test('whole numbers are read, other text is refused and kept in the box',async()=>{
  const {wholeNumber}=await import('../board/typed-number.mjs');
  const events={},attrs={},notes=[];let got,value;
  const label={after(node){notes.push(node);}},doc={createElement:()=>({setAttribute(){},remove(){notes.splice(notes.indexOf(this),1);}}),addEventListener(){}};
  const input={value:'',ownerDocument:doc,closest:()=>label,isConnected:true,addEventListener(k,fn){(events[k]??=[]).push(fn);},setAttribute(k,v){attrs[k]=v;},removeAttribute(k){delete attrs[k];}};
  wholeNumber(input,24,'no clear number',x=>{got=x;});
  const type=text=>{input.value=text;events.input.forEach(f=>f());events.change.forEach(f=>f());return got;};
  assert.equal(input.type,'text');assert.equal(input.inputMode,'numeric');assert.equal(input.value,24);
  for(value of ['48',' 48 '])assert.equal(type(value),48);
  for(value of ['12,5','12.5','1,234','-3','abc','1e2']){
    assert.equal(type(value),value);assert.equal(input.value,value);assert.equal(attrs['aria-invalid'],'true',value);assert.equal(notes.length,1,value);assert.equal(notes[0].textContent,'no clear number');
    assert.throws(()=>settings({frequency_hours:got}));assert.throws(()=>settings({rules:{O1:{clean_days:got}}}));
  }
  type('');assert.equal(notes.length,0);assert.equal(attrs['aria-invalid'],undefined);assert.throws(()=>settings({frequency_hours:got}));
  assert.equal(settings({frequency_hours:type('36')}).frequency_hours,36);assert.equal(notes.length,0);
});
