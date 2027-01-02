import {settings,RULE_IDS,CATEGORIES} from '../mail/scripts/settings.mjs';
import {ruleName} from './cleanup-copy.mjs';
import {wholeNumber} from './typed-number.mjs';

// The protected lists and the folder-by-sender list, one entry at a time. Saved as before: three lists of texts, and
// address -> folder key. An entry nobody touches goes back into the file exactly as it was read.
const LISTS=['senders','domains','labels'];
// The same as address() in mail/scripts/rules.mjs, which needs Node and cannot load in the page (the tests hold them together).
const address=s=>{const m=String(s||'').match(/<([^<>]+)>/);return (m?m[1]:String(s||'')).trim().toLowerCase();};
const PLAIN=/^[^\s@<>,;]+@[^\s@<>,;]+$/;
// Whether the sorter can ever match a stored entry. One it cannot match is kept as written, and the form says so.
export function matches(kind,value){
  if(kind==='senders')return PLAIN.test(address(value));
  if(kind==='domains')return /^[^\s@\/:<>,;.]+(\.[^\s@\/:<>,;.]+)*$/.test(value);
  if(kind==='folders')return PLAIN.test(value)&&value===address(value);
  return true;
}
// What a typed entry is saved as, or why it cannot be saved.
export function readEntry(kind,text){
  let value=String(text).trim();
  if(!value)return {problem:'empty'};
  if(kind==='senders'||kind==='folders'){
    value=(value.match(/<([^<>]+)>/)?.[1]||value).trim();
    if(!value.includes('@'))return {problem:'no-at'};
    if(/[\s,;]/.test(value))return {problem:'one'};
    if(!PLAIN.test(value)||!/@[^@]+\.[^@.]+$/.test(value))return {problem:'address'};
    if(kind==='folders')value=value.toLowerCase();
  }
  if(kind==='domains'){
    value=value.replace(/^@/,'');
    if(value.includes('@'))return {problem:'is-address'};
    if(/[\s,;]/.test(value))return {problem:'one'};
    if(!/^[\p{L}\p{N}_-]+(\.[\p{L}\p{N}_-]+)+$/u.test(value))return {problem:'domain'};
  }
  return value.length>200?{problem:'long'}:{value};
}
const sameEntry=(kind,a,b)=>kind==='labels'?a===b:kind==='domains'?a.toLowerCase()===b.toLowerCase():address(a)===address(b);
const PROBLEMS={
  empty:['Empty. Press × to take it out.','这里空了。要删掉请按 ×。'],
  'no-at':['An address needs an @, like name@company.example. For a whole site, use Domains.','地址里要有 @，例如 name@company.example。要保护整个网站请用「域名」。'],
  one:['One entry at a time, without spaces or commas.','一次填一个，不要带空格或逗号。'],
  address:['This is not a whole address. Write it like name@company.example.','地址不完整。请写成 name@company.example 这样。'],
  'is-address':['That is an address. Add it under Addresses, or write only the part after the @.','这是邮件地址。请加到「发件地址」里，或只写 @ 后面的部分。'],
  domain:['Write a domain like company.example, without http or slashes.','请写成 company.example 这样的域名，不带 http 和斜杠。'],
  long:['Too long: 200 characters at most.','太长了：最多 200 个字符。'],
  twice:['Already on the list.','名单里已经有了。'],
};
const UNMATCHED={
  senders:['Not an address, so it protects no mail. Kept as written.','这不是邮件地址，保护不到任何邮件。按原样保留。'],
  domains:['Not a domain, so it protects no mail. Kept as written.','这不是域名，保护不到任何邮件。按原样保留。'],
  folders:['As written it matches no mail: it needs a plain address in lower case. Kept as written.','这样写匹配不到任何邮件：要用全小写的纯地址。按原样保留。'],
};
// Entries that keep the whole settings file from being read, as text, so the owner can find them.
export function unreadable(config){
  const found=[],keys=CATEGORIES.map(x=>x.key);
  for(const key of LISTS){const list=config?.protected?.[key];if(list===undefined)continue;
    for(const value of Array.isArray(list)?list:[list])if(typeof value!=='string'||!value.trim()||value.length>200||/[\r\n]/.test(value)||!Array.isArray(list))found.push(`protected.${key}: ${JSON.stringify(value)}`);}
  const folders=config?.sender_labels;
  if(folders!==undefined){
    if(!folders||typeof folders!=='object'||Array.isArray(folders))found.push(`sender_labels: ${JSON.stringify(folders)}`);
    else for(const [from,key] of Object.entries(folders))if(!from.includes('@')||!keys.includes(key))found.push(`sender_labels: ${JSON.stringify(from)}: ${JSON.stringify(key)}`);
  }
  return found;
}

export function installMailSettings(bridge){
  // lost: what each field held before a Save that failed, so that Cancel can take that change out of the kept copy too.
  // lists: the rows of the protected form and what stands in its add boxes; made anew with every draft.
  let draft=null,baseline=null,drawn='',saving=false,lost=null,lists=null,flush=()=>{},pressed=false;
  // A message moves what stands below it, so it waits until a press is over, or the press would miss its target.
  for(const [event,down] of [['pointerdown',true],['pointerup',false],['pointercancel',false]])globalThis.addEventListener?.(event,()=>{pressed=down;},true);
  const afterPress=run=>{if(pressed)globalThis.addEventListener('pointerup',()=>setTimeout(run),{once:true});else run();};
  const language=()=>bridge.language(),t=(en,zh)=>language()==='zh'?zh:en;
  const el=(tag,value)=>{const node=document.createElement(tag);if(value)node.textContent=value;return node;};
  const dirty=()=>{bridge.markDirty(true);const host=document.querySelector('#mail-rule-settings');if(host)bar(host);};
  bridge.discardCleanupDraft=async()=>{
    const previous=lost;lost=null;draft=null;baseline=null;bridge.markDirty(false);globalThis.SuiteSettings?.refresh();
    if(!previous)return;
    const read=await bridge.abandon(Object.keys(previous),previous);drawn='';globalThis.SuiteSettings?.refresh();
    if(!read)saved(t('Could not check what was saved. Reload to see it.','没能确认是否已保存。请刷新查看。'));
  };
  bridge.renderSettings=container=>{
    if(!bridge.isDirty()||!draft){
      try{baseline=settings(bridge.getConfig()||{});draft=structuredClone(baseline);lists=null;}
      catch{
        container.querySelector('#mail-rules-unreadable')?.remove();
        const box=el('div'),bad=unreadable(bridge.getConfig());box.id='mail-rules-unreadable';
        box.append(el('p',t('Update the cleanup rules in your data repository before editing them here. See the setup guide in Source.','请先在数据仓库中更新清理规则，再到这里修改。配置方法见源码说明。')));
        if(bad.length){box.append(el('p',t('These entries cannot be read. They are left as they are.','这些条目读不懂，保持原样：')));const list=el('ul');for(const line of bad)list.append(el('li',line));box.append(list);}
        container.append(box);return;
      }
    }
    let host=container.querySelector('#mail-rule-settings');
    // While he is typing the form stays as it is; only its Save bar follows.
    if(host&&bridge.isDirty()&&drawn===language()){bar(host);return;}
    const open=[...(host?.querySelectorAll('details[open]')||[])].map(node=>node.id);
    if(host)host.remove();
    host=el('div');host.id='mail-rule-settings';drawn=language();
    const after=container.querySelector('#mail-group-cleanup');if(after)after.after(host);else container.append(host);
    const row=(id,name,state)=>{const node=el('details');node.id=id;node.open=open.includes(id);const summary=el('summary',name),note=el('span',state);note.className='row-state';summary.append(note);node.append(summary);return node;};
    const onCount=RULE_IDS.filter(id=>draft.rules[id].enabled).length,kept=draft.protected.senders.length+draft.protected.domains.length;
    const cleanup=row('settings-cleanup',t('Cleanup rules','清理规则'),t(`${onCount} on`,`开了 ${onCount} 条`));
    const form=el('div');form.className='cleanup-settings';cleanup.append(form);host.append(cleanup);
    const status=el('p');status.setAttribute('role','status');status.className='review-status';
    const field=(parent,label,input)=>{const line=el('label'),name=el('span',label);line.append(name,input);parent.append(line);return input;};
    const checkbox=(parent,label,value,change)=>{
      const row=el('label'),input=el('input');input.type='checkbox';input.setAttribute('role','switch');input.checked=value;input.disabled=!bridge.getConfig();
      input.addEventListener('change',()=>{change(input.checked);dirty();});row.className='check-label';row.append(input,document.createTextNode(label));parent.append(row);return input;
    };
    const number=(parent,label,value,change)=>field(parent,label,wholeNumber(el('input'),value,t('Not saved: not a clear number. Write it like 30','读不准这个数，没有保存。请写成 30 这样。'),got=>{change(got);dirty();}));
    const select=(parent,label,value,options,change)=>{
      const input=el('select');for(const [key,name]of options){const option=el('option',name);option.value=key;input.append(option);}input.value=value;
      input.addEventListener('change',()=>{change(input.value);dirty();});return field(parent,label,input);
    };
    checkbox(form,t('Read the text when sender and subject are not enough','发件人和主题不足以判断时读取正文'),draft.read_bodies,value=>draft.read_bodies=value);
    checkbox(form,t('Also read mail from protected senders','也读取保护名单发件人的正文'),draft.read_protected,value=>draft.read_protected=value);
    form.append(el('p',t('The beginning of the text goes to your model. Lines with a word like password or code, most numbers, and everything in a link but its site are hidden first. This is best effort: a secret written without such a word can reach the model. The text is not stored. Protected senders are never cleaned up, with or without this.','正文开头会交给你配置的模型，含有密码、验证码等字样的行、大部分数字、链接中网站名以外的部分会先隐去。这只是尽力而为：没有这类字样的秘密仍可能传给模型。正文不会存储。无论是否开启，保护名单里的邮件都不会被清理。')));
    checkbox(form,t('Only scan the Primary tab','只整理「主要」标签页'),draft.primary_only,value=>draft.primary_only=value);
    number(form,t('Hours between cleanup lists','清单间隔（小时）'),draft.frequency_hours,value=>draft.frequency_hours=value);
    select(form,t('When cleanup may happen','何时允许清理'),draft.approval_mode,[['every_run',t('Ask me every time','每次都先让我确认')],['eligible_rules',t('Rules I chose may clean alone','我开启的规则可自动清')]],value=>draft.approval_mode=value);
    for(const id of RULE_IDS){
      const row=el('div');row.className='cleanup-rule-settings';row.append(el('h3',ruleName(id,language())));
      checkbox(row,t('Include in cleanup lists','纳入清理清单'),draft.rules[id].enabled,value=>draft.rules[id].enabled=value);
      select(row,t('Where mail goes','邮件去向'),draft.rules[id].action,[['archive',t('Archive (kept)','归档（保留）')],['trash',t('Trash (gone in 30 days)','垃圾箱（30 天后删除）')]],value=>draft.rules[id].action=value);
      checkbox(row,t('Then clean without asking','之后不用问直接清'),draft.rules[id].auto,value=>draft.rules[id].auto=value);
      number(row,t('Days without a “no” first (28 or more)','先要多少天没否决过（至少 28）'),draft.rules[id].clean_days,value=>draft.rules[id].clean_days=value);
      form.append(row);
    }
    const protectedSection=row('settings-protected',t('Protected senders','受保护的发件人'),String(kept));
    const protectedForm=el('div');protectedForm.className='protected-settings';protectedSection.append(protectedForm);host.append(protectedSection);
    flush=protectedLists(protectedForm,protectedSection.querySelector('.row-state'));
    const actions=el('div');actions.className='suite-actions mail-savebar';
    const save=el('button',t('Save','保存'));save.type='button';save.id='mail-cleanup-save';save.className='btn primary';
    const cancel=el('button',t('Cancel','取消'));cancel.type='button';cancel.id='suite-mail-discard';cancel.className='btn';
    save.onclick=async()=>{
      flush();   // what still stands in an add box goes onto its list, and a wrong entry is named
      const unclear=host.querySelector('[aria-invalid=true]');if(unclear){unclear.closest('details').open=true;unclear.focus();return;}   // the word stands under that box
      // The fields are locked while the save runs: what was typed then would be drawn over by the saved values.
      save.disabled=true;cancel.disabled=true;saving=true;lock(host,true);
      const before=bridge.getConfig(),mine=draft;let changed=[];
      try{const value=settings(draft);changed=Object.keys(value).filter(k=>JSON.stringify(value[k])!==JSON.stringify(baseline[k]));await bridge.saveConfig(value,baseline);lost=null;draft=null;baseline=null;drawn='';saving=false;bridge.markDirty(false);globalThis.SuiteSettings?.refresh();saved(t('Saved. The next sort prepares a fresh list with these rules.','已保存。下次整理会按新规则重新列清单。'));}
      catch{if(changed.length){lost={...lost};for(const k of changed)if(!(k in lost))lost[k]=before?.[k];}
        // The form was discarded while this save still ran: its change is taken back now that the save has failed.
        if(draft!==mine){saving=false;await bridge.discardCleanupDraft();return;}
        status.textContent=t('Could not save. Check your entries and connection, then retry.','没能保存。请检查输入和连接，再重试。');}
      finally{saving=false;lock(host,false);save.disabled=false;cancel.disabled=false;}
    };
    cancel.onclick=async()=>{drawn='';await bridge.discardCleanupDraft();};
    actions.append(save,cancel);host.append(status,actions);bar(host);
    if(saving||!bridge.getConfig())lock(host,true);
  };
  function lock(host,on){for(const input of host.querySelectorAll('input,select,textarea,.protected-settings button'))input.disabled=on||!bridge.getConfig();}
  // Draws the protected form from lists. Returns what Save runs first.
  function protectedLists(parent,count){
    const row=(value,folder)=>({saved:value,value,text:value,folder,savedFolder:folder,problem:'',told:false});
    lists||={...Object.fromEntries(LISTS.map(kind=>[kind,{rows:draft.protected[kind].map(value=>row(value)),add:'',folder:''}])),
      folders:{rows:Object.entries(draft.sender_labels).map(([from,folder])=>row(from,folder)),add:'',folder:'people'}};
    const folderName=key=>bridge.catLabel?.(key)||draft.categories.find(x=>x.key===key)?.label||key;
    const store=kind=>{
      const rows=lists[kind].rows;
      if(kind==='folders')draft.sender_labels=Object.fromEntries(rows.map(r=>[r.value,r.folder]));
      else draft.protected={...draft.protected,[kind]:rows.map(r=>r.value)};
      count.textContent=String(draft.protected.senders.length+draft.protected.domains.length);
      dirty();
    };
    const note=(box,words,alert)=>{box.textContent=words;box.hidden=!words;if(alert)box.setAttribute('role','alert');else box.removeAttribute('role');};
    const noteBox=()=>{const box=el('p');box.className='entry-note';box.hidden=true;return box;};
    const textBox=(kind,value,label,hint)=>{
      const input=el('input');input.type='text';input.value=value;input.autocomplete='off';input.spellcheck=false;input.setAttribute('autocapitalize','off');
      input.inputMode=kind==='senders'||kind==='folders'?'email':kind==='domains'?'url':'text';input.setAttribute('aria-label',label);if(hint)input.placeholder=hint;return input;
    };
    const folderBox=(value,change)=>{
      const select=el('select');for(const {key} of CATEGORIES){const option=el('option',folderName(key));option.value=key;select.append(option);}
      select.value=value;select.setAttribute('aria-label',t('Folder','文件夹'));select.addEventListener('change',()=>change(select.value));return select;
    };
    const runs=[];
    for(const [kind,en,zh,hint] of [['senders','Addresses','发件地址','name@company.example'],['domains','Domains','域名','company.example'],
      ['labels','Gmail labels to keep','要保留的 Gmail 标签',''],['folders','Folder by sender','按发件人分文件夹','name@company.example']]){
      const group=lists[kind],name=t(en,zh),part=el('div');part.className='protected-group';part.dataset.kind=kind;part.append(el('h3',name));
      const line=el('div');line.className='entry entry-add';
      const input=textBox(kind,group.add,t('New entry: ','新增：')+name,hint||t('Label name','标签名称')),button=el('button',t('Add','添加')),said=noteBox();button.type='button';
      line.append(input);if(kind==='folders')line.append(folderBox(group.folder,value=>group.folder=value));line.append(button);
      const entries=el('div'),more=el('button');entries.className='entries';more.type='button';more.className='entry-more';part.append(line,said,entries,more);parent.append(part);
      // A long list shows its newest five rows. A row he has to see is never folded away: a mistake, a change not
      // saved yet, or an entry the sorter cannot match. Six rows or fewer all show.
      const fold=()=>{
        const long=group.rows.length>6,shown=[...group.rows].reverse();let folded=0;
        shown.forEach((entry,at)=>{
          const keep=!long||group.all||at<5||entry.problem||entry.saved===undefined||entry.text!==entry.saved||entry.folder!==entry.savedFolder||!matches(kind,entry.value);
          entries.children[at].hidden=!keep;if(!keep)folded++;
        });
        more.hidden=!long||!group.all&&!folded;
        more.textContent=group.all?t('Show less','收起'):t(`Show all ${group.rows.length}`,`显示全部 ${group.rows.length} 个`);
        more.setAttribute('aria-expanded',String(Boolean(group.all)));
      };
      more.addEventListener('click',()=>{group.all=!group.all;fold();if(!group.all)more.scrollIntoView({block:'nearest'});});
      const judge=(entry,text)=>{
        if(text===entry?.saved)return {value:entry.saved};   // back to what the file holds, understood or not
        const got=readEntry(kind,text);
        return !got.problem&&group.rows.some(other=>other!==entry&&sameEntry(kind,other.value,got.value))?{problem:'twice'}:got;
      };
      const add=()=>{
        const got=judge(null,input.value);
        if(got.problem){input.setAttribute('aria-invalid','true');note(said,t(...(got.problem==='empty'?['Type it first.','请先填写。']:PROBLEMS[got.problem])),true);return false;}
        const entry=row(got.value,kind==='folders'?group.folder:undefined);entry.saved=undefined;group.rows.push(entry);
        input.value=group.add='';input.removeAttribute('aria-invalid');note(said,'');store(kind);draw();return true;
      };
      input.addEventListener('input',()=>{group.add=input.value;input.removeAttribute('aria-invalid');note(said,'');if(input.value)dirty();});
      input.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();add();}});
      button.addEventListener('click',add);
      // Newest first, so that what was just added stands right under the add box. The file keeps its own order.
      const draw=()=>{
        entries.replaceChildren();entries.hidden=!group.rows.length;
        for(const entry of [...group.rows].reverse()){
          const wrap=el('div'),line=el('div');line.className='entry';wrap.append(line);
          const box=textBox(kind,entry.text,name),remove=el('button','×'),said=noteBox();remove.type='button';remove.className='entry-remove';
          remove.setAttribute('aria-label',t('Remove ','移除 ')+entry.text);
          const say=()=>{
            if(entry.problem){if(entry.told)note(said,t(...PROBLEMS[entry.problem]),true);else note(said,'');return;}
            note(said,matches(kind,entry.value)?'':t(...UNMATCHED[kind]));
          };
          box.addEventListener('input',()=>{
            const got=judge(entry,box.value);entry.text=box.value;entry.problem=got.problem||'';entry.told=false;
            if(got.problem)box.setAttribute('aria-invalid','true');else{box.removeAttribute('aria-invalid');entry.value=got.value;}
            say();store(kind);
          });
          box.addEventListener('change',()=>{entry.told=true;afterPress(say);});
          remove.addEventListener('click',()=>{
            const at=[...entries.children].indexOf(wrap);group.rows.splice(group.rows.indexOf(entry),1);store(kind);draw();
            const left=[...entries.children],next=left.slice(at).find(n=>!n.hidden)||left.slice(0,at).reverse().find(n=>!n.hidden);
            next?.querySelector('.entry-remove').focus();
          });
          line.append(box);if(kind==='folders')line.append(folderBox(entry.folder,value=>{entry.folder=value;store(kind);}));line.append(remove);
          if(entry.problem)box.setAttribute('aria-invalid','true');
          say();wrap.append(said);entries.append(wrap);
        }
        fold();
      };
      draw();
      runs.push(()=>{
        for(const entry of group.rows)if(entry.problem)entry.told=true;
        if(group.rows.some(entry=>entry.problem))draw();
        if(input.value.trim())add();
      });
    }
    const unknown=Object.entries(draft.protected).filter(([key])=>!LISTS.includes(key));
    if(unknown.length){
      parent.append(el('p',t('Also in your settings file, unknown to this form and kept as it is:','设置文件里还有这些，这个表单不认识，原样保留：')));
      for(const [key,value] of unknown){const line=el('p',`${key}: ${JSON.stringify(value)}`);line.className='entry-note';parent.append(line);}
    }
    return ()=>runs.forEach(run=>run());
  }
  function bar(host){const actions=host.querySelector('.mail-savebar');if(actions)actions.hidden=!bridge.isDirty();}
  // The form is drawn again after a save, so the confirmation goes into the new one.
  function saved(text){const status=document.querySelector('#mail-rule-settings .review-status');if(status)status.textContent=text;}
}
