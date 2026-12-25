import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('a first visit leaves light or dark to the phone',()=>{
  const writes=[],dataset={};
  vm.runInNewContext(fs.readFileSync(new URL('../assets/save-status-bridge.js',import.meta.url),'utf8'),{window:{},localStorage:{getItem:()=>null},document:{documentElement:{dataset}},
    HubSettingsContract:{hosted:false,preferenceKey:key=>key},HubSettingsRuntime:{write:(app,value)=>writes.push(value)}});
  assert.deepEqual(writes,[],'nothing is chosen for the visitor');
  assert.equal(dataset.scheme,undefined);
});
