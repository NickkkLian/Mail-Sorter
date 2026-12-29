import test from 'node:test';
import assert from 'node:assert/strict';
import {matches,readEntry,unreadable} from '../board/mail-settings.mjs';
import {protectedReason} from '../mail/scripts/rules.mjs';
import {settings} from '../mail/scripts/settings.mjs';

test('a typed entry is saved in a form the sorter matches, or refused with a reason',()=>{
  assert.deepEqual(readEntry('senders',' Person <Alerts@example.com> '),{value:'Alerts@example.com'});
  assert.deepEqual(readEntry('folders','Bills@Example.com'),{value:'bills@example.com'});
  assert.deepEqual(readEntry('domains','@example.com'),{value:'example.com'});
  assert.deepEqual(readEntry('labels','Keep this'),{value:'Keep this'});
  for(const [kind,text,problem] of [['senders','','empty'],['senders','example.com','no-at'],['senders','a@example.com, c@example.org','one'],
    ['senders','a@example','address'],['domains','a@example.com','is-address'],['domains','https://example.com','domain'],
    ['domains','com','domain'],['labels','x'.repeat(201),'long']])assert.equal(readEntry(kind,text).problem,problem,kind+' '+text.slice(0,30));
  for(const [kind,text] of [['senders','Alerts@example.com'],['domains','example.com']]){
    const saved=settings({protected:{[kind]:[readEntry(kind,text).value]}});
    assert.equal(protectedReason({from:'alerts@example.com'},saved),'protected sender');
  }
});

test('an entry is marked as unmatched exactly when the sorter cannot use it',()=>{
  const from='alerts@example.com';
  for(const [kind,value] of [['senders','not-an-address'],['senders','Name <alerts@example.com>'],['senders','ALERTS@example.com'],
    ['domains','@example.com'],['domains','https://example.com'],['domains','example.com'],['domains','com'],['domains','.com']]){
    const used=protectedReason({from},settings({protected:{[kind]:[value]}}))==='protected sender';
    // "not-an-address" matches no sender at all; the others are written for this one.
    assert.equal(matches(kind,value),used,kind+' '+value);
  }
  assert.equal(matches('folders','News@example.com'),false);assert.equal(matches('folders','news@example.com'),true);
});

test('entries that keep the settings from being read are listed as they stand',()=>{
  assert.deepEqual(unreadable({protected:{senders:['a@example.com',5],domains:'example.com'},sender_labels:{'a@example.com':'receipts','c@example.org':'job'}}),
    ['protected.senders: 5','protected.domains: "example.com"','sender_labels: "a@example.com": "receipts"']);
  assert.deepEqual(unreadable({protected:{senders:['not-an-address']}}),[]);
});
