import '../scripts/offline-guard.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {connectMailbox} from '../mail/scripts/imap.mjs';
import {settings} from '../mail/scripts/settings.mjs';
import {fake} from './helpers/fake-imap.mjs';
// ImapFlow's search() resolves to false (it does not throw) when the server refuses SEARCH.
const env={GMAIL_USER:'fixture@mail.example',GMAIL_APP_PASSWORD:'fixture-only'};
const config=settings({enabled:true});
function failing(when){
  const f=fake({sent:1});
  return class extends f.Client{async search(query,options){return when(this.box,query)?false:super.search(query,options);}};
}
test('a failed Sent search must not pass as "you never wrote to anyone"',async()=>{
  await assert.rejects(connectMailbox(config,env,failing(box=>box==='Sent')));
});
test('a failed Inbox lookup must not pass as "no longer in the Inbox"',async()=>{
  const Client=failing((box,q)=>box==='INBOX'&&q.emailId);
  // as in Gmail, All Mail also holds what is in the Inbox
  class Gmail extends Client{async search(q,o){return this.box==='All'&&q.emailId?[11]:super.search(q,o);}}
  const mailbox=await connectMailbox(config,env,Gmail);
  await assert.rejects(mailbox.get('9007199254740993001'));
});
test('failed lookups must not pass as "message is gone"',async()=>{
  const mailbox=await connectMailbox(config,env,failing((box,q)=>q.emailId));
  await assert.rejects(mailbox.get('9007199254740993001'));
});
test('a failed Inbox listing must not pass as an empty Inbox',async()=>{
  const mailbox=await connectMailbox(config,env,failing((box,q)=>box==='INBOX'&&q.all));
  await assert.rejects(mailbox.scan({after:0,limit:10}));
});
