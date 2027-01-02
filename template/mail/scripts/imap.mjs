// Gmail-only adapter. Dynamic dependency loading keeps imports/tests/disabled CLI offline.
// No delete, expunge, reply, or arbitrary-folder operation is exposed.
// Gmail can return either decoded UTF-8 names or RFC 3501 modified UTF-7. Malformed encodings fail closed.
import {normalizeMetadata} from "./metadata.mjs";
export {decodeLabel} from "./metadata.mjs";
export async function connectMailbox(config,env,createClient){
  const ImapFlow=createClient||((await import('imapflow')).ImapFlow);
  const client=new ImapFlow({host:'imap.gmail.com',port:993,secure:true,auth:{user:env.GMAIL_USER,pass:env.GMAIL_APP_PASSWORD},logger:false,emitLogs:false});
  client.on?.('error',()=>{});await client.connect();
  try{
  // search() resolves to false when the server refuses it; that must never read as "nothing found".
  const find=async query=>{const u=await client.search(query,{uid:true});if(u===false)throw Error('Mailbox search failed');return u||[];};
  const boxes=await client.list();const folder=flag=>boxes.find(x=>x.specialUse===flag||x.flags?.has(flag))?.path;
  const all=folder('\\All'),trash=folder('\\Trash'),sent=folder('\\Sent');
  if(!all||!trash||!sent){await client.logout();throw Error('Required Gmail folders unavailable');}
  const sentThreads=new Set(),written=new Set();let protectionComplete=true;
  await client.mailboxOpen(sent);
  const sentUids=await find({all:true});
  if(sentUids.length>config.max_sent)protectionComplete=false;
  let sentFetched=0;
  if(protectionComplete&&sentUids.length)for await(const m of client.fetch(sentUids,{threadId:true,envelope:true},{uid:true})){
    sentFetched++;
    if(m.threadId==null){protectionComplete=false;continue;}sentThreads.add(String(m.threadId));
    for(const x of [...(m.envelope?.to||[]),...(m.envelope?.cc||[]),...(m.envelope?.bcc||[])])if(x.address)written.add(x.address.toLowerCase());
  }
  if(protectionComplete&&sentFetched!==sentUids.length)protectionComplete=false;
  const fetchFields={uid:true,emailId:true,threadId:true,envelope:true,internalDate:true,flags:true,labels:true,headers:['list-unsubscribe','precedence'],bodyStructure:true};
  let tabSets={};
  async function inbox(){await client.mailboxOpen('INBOX');}
  async function tabs(){tabSets={};for(const tab of ['primary','promotions','social','updates','forums'])tabSets[tab]=new Set(await find({gmailRaw:'category:'+tab}));}
  const metadata=(m,inInbox)=>normalizeMetadata(m,{inInbox,tabSets,sentThreads,written,protectionComplete});
  async function locate(id){
    if(!/^\d+$/.test(String(id)))throw Error('Invalid stable ID');
    // Recheck INBOX first so execution always has fresh flags, labels, and tab evidence.
    for(const box of ['INBOX',all,trash]){await client.mailboxOpen(box);const u=await find({emailId:String(id)});if(u.length===1){if(box==='INBOX')await tabs();const m=await client.fetchOne(u[0],fetchFields,{uid:true});if(m&&String(m.emailId)===String(id))return {m,box};throw Error('Message metadata unavailable');}}
    return null;
  }
  // false also means the connection ended; only a refusal on a live connection lets sorting go on.
  async function checked(operation){if(await operation===false)throw Object.assign(Error('Mailbox operation refused'),{refused:client.usable!==false});}
  async function withMessage(id,fn){const x=await locate(id);if(!x)throw Error('Message unavailable');return fn(x);}
  return {
    async inboxCounts(){
      await inbox();
      // Reuse the tab evidence collected by this run's scans. Count threads, not messages.
      if(!tabSets.primary)tabSets.primary=new Set(await find({gmailRaw:'category:primary'}));
      const uids=await find({gmailRaw:'in:inbox is:unread'});
      const allThreads=new Set(),primaryThreads=new Set();let fetched=0;
      if(uids.length)for await(const message of client.fetch(uids,{uid:true,threadId:true},{uid:true})){
        if(message.threadId==null)throw Error('Unread conversation count unavailable');
        fetched++;const thread=String(message.threadId);allThreads.add(thread);
        if(tabSets.primary.has(message.uid))primaryThreads.add(thread);
      }
      if(fetched!==uids.length)throw Error('Unread conversation count incomplete');
      return {inbox_unread_primary:primaryThreads.size,inbox_unread_all:allThreads.size};
    },
    async scan({after,expectedUidValidity,limit,primaryOnly}){await inbox();await tabs();const validity=String(client.mailbox.uidValidity||'');const reset=expectedUidValidity!=null&&expectedUidValidity!==validity;if(reset)after=0;const u=(await find(primaryOnly?{gmailRaw:'category:primary'}:{all:true})).filter(x=>x>after).sort((a,b)=>a-b);const page=u.slice(0,limit),messages=[];
      if(page.length)for await(const m of client.fetch(page,fetchFields,{uid:true}))messages.push(metadata(m,true));
      messages.sort((a,b)=>a.uid-b.uid);return {messages,done:u.length<=limit,uidValidity:validity,reset};},
    async scanReview({before=null,limit,primaryOnly,marked=[]}){
      await inbox();await tabs();
      // Mail this runner marked as read itself is still reviewed; mail the owner opened is not.
      const own=new Map(marked.map(x=>[x.uid,String(x.gmailId)])),messages=[];
      const u=[...new Set([...await find({gmailRaw:'in:inbox is:unread'+(primaryOnly?' category:primary':'')}),...own.keys()])];
      if(u.length)for await(const m of client.fetch(u,fetchFields,{uid:true})){const row=metadata(m,true);if(row.seen===false)messages.push(row);else if(own.get(row.uid)===row.gmailId)messages.push({...row,markedRead:true});}
      messages.sort((a,b)=>String(b.date).localeCompare(String(a.date))||b.uid-a.uid);
      const rows=messages.filter(m=>!before||m.date<before.date||(m.date===before.date&&m.uid<before.uid)),page=rows.slice(0,limit),last=page.at(-1);
      return {messages:page,done:rows.length<=limit,next:last?{date:last.date,uid:last.uid}:null};
    },
    get:async id=>{const x=await locate(id);return x?metadata(x.m,x.box==='INBOX'):null;},
    addLabel:(id,label)=>withMessage(id,async x=>{try{await client.mailboxCreate(label);}catch{/* existing label */}await checked(client.messageFlagsAdd(x.m.uid,[label],{uid:true,useLabels:true}));}),
    removeLabel:(id,label)=>withMessage(id,x=>checked(client.messageFlagsRemove(x.m.uid,[label],{uid:true,useLabels:true}))),
    // Many Inbox messages in one step. Each UID must still belong to its message; a starred or already read one is left out.
    async setSeen(items,seen){
      await inbox();const wanted=new Map(items.filter(x=>Number.isInteger(x.uid)).map(x=>[x.uid,String(x.gmailId)])),uids=[],ids=[];
      if(wanted.size)for await(const m of client.fetch([...wanted.keys()],{uid:true,emailId:true,flags:true},{uid:true}))
        if(m.flags&&String(m.emailId)===wanted.get(m.uid)&&(!seen||!m.flags.has('\\Seen')&&!m.flags.has('\\Flagged'))){uids.push(m.uid);ids.push(String(m.emailId));}
      if(uids.length)await checked(client[seen?'messageFlagsAdd':'messageFlagsRemove'](uids,['\\Seen'],{uid:true}));
      return ids;
    },
    markRead:id=>withMessage(id,x=>checked(client.messageFlagsAdd(x.m.uid,['\\Seen'],{uid:true}))),
    markUnread:id=>withMessage(id,x=>checked(client.messageFlagsRemove(x.m.uid,['\\Seen'],{uid:true}))),
    archive:id=>withMessage(id,x=>{if(x.box!=='INBOX')throw Error('Inbox changed');return checked(client.messageMove(x.m.uid,all,{uid:true}));}),
    trash:id=>withMessage(id,x=>{if(x.box!=='INBOX')throw Error('Inbox changed');return checked(client.messageMove(x.m.uid,trash,{uid:true}));}),
    restore:id=>withMessage(id,x=>x.box==='INBOX'?true:checked(x.box===trash?client.messageMove(x.m.uid,'INBOX',{uid:true}):client.messageCopy(x.m.uid,'INBOX',{uid:true}))),
    // Stage 2 supplies the privacy boundary; never fetch source/full MIME content here.
    async readBody(id){return withMessage(id,async x=>{
      if(x.m.flags==null)throw Error('Unread state unavailable');const wasSeen=x.m.flags.has('\\Seen');
      try{
      const parts=[];const visit=n=>{if(!n)return;if(['text/plain','text/calendar','text/html'].includes(n.type))parts.push(n);for(const ch of n.childNodes||[])visit(ch);};visit(x.m.bodyStructure);
      // The plain part, unless it is only a stub that points to the HTML one.
      const text1=parts.find(p=>p.type==='text/plain'),html=parts.find(p=>p.type==='text/html'),plain=text1&&!(text1.size<200&&html)?text1:html||text1,calendar=parts.find(p=>p.type==='text/calendar'),selected=[plain,calendar].filter(Boolean);if(!selected.length)return null;
      let text='',bytes=0;
      for(const part of selected){if(!part.part||bytes>=config.body_fetch_bytes)continue;
        // Only the first part of a long text is fetched. The library turns every other character set into UTF-8.
        const data=await client.download(x.m.uid,part.part,{uid:true,maxBytes:config.body_fetch_bytes-bytes}),decoder=new TextDecoder('utf-8');let current='';
        for await(const chunk of data.content){const room=config.body_fetch_bytes-bytes;if(room<=0)break;const section=chunk.subarray(0,room);bytes+=section.length;current+=decoder.decode(section,{stream:true});}text+=(text?'\n':'')+current+decoder.decode();
      }return text;
      }finally{
        // Explicit fallback from FIXES.md §3: do not assume download() uses PEEK in an uninspected dependency.
        // If the message began unread, restore that state on success, truncation, and download/stream errors.
        if(!wasSeen)await checked(client.messageFlagsRemove(x.m.uid,['\\Seen'],{uid:true}));
      }
    });},
    async close(){await client.logout();}
  };
  }catch{try{await client.logout();}catch{}throw Error('Mailbox initialization unavailable');}
}
