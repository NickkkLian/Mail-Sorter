import {settings,RULE_IDS} from '../mail/scripts/settings.mjs';
import {ruleName} from './cleanup-copy.mjs';
import {wholeNumber} from './typed-number.mjs';

export function installMailSettings(bridge){
  // lost: what each field held before a Save that failed, so that Cancel can take that change out of the kept copy too.
  let draft=null,baseline=null,drawn='',saving=false,lost=null;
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
      try{baseline=settings(bridge.getConfig()||{});draft=structuredClone(baseline);}
      catch{const note=el('p',t('Update the cleanup rules in your data repository before editing them here. See the setup guide in Source.','请先在数据仓库中更新清理规则，再到这里修改。配置方法见源码说明。'));container.append(note);return;}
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
    checkbox(form,t('Read bodies when a subject is not enough','主题不足以判断时读取正文'),draft.read_bodies,value=>draft.read_bodies=value);
    form.append(el('p',t('A short excerpt with personal details removed goes to your model. It is not stored.','少量去掉个人信息的正文会交给你配置的模型，不会存储。')));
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
    for(const [key,en,zh]of [['senders','Protected senders · one per line','受保护的发件地址 · 每行一个'],['domains','Protected domains · one per line','受保护的域名 · 每行一个'],['labels','Additional keep labels · one per line','额外保留的 Gmail 标签 · 每行一个']]){
      const area=el('textarea');area.value=draft.protected[key].join('\n');area.addEventListener('input',()=>{draft.protected[key]=area.value.split('\n').map(value=>value.trim()).filter(Boolean);dirty();});field(protectedForm,t(en,zh),area);
    }
    const senderRules=el('textarea');senderRules.value=JSON.stringify(draft.sender_labels,null,2);
    senderRules.addEventListener('input',()=>{try{draft.sender_labels=JSON.parse(senderRules.value);}catch{draft.sender_labels=null;}dirty();});field(protectedForm,t('Sender folder rules · JSON address to folder key','按发件人分组 · 用 JSON 写地址和文件夹标识'),senderRules);
    const actions=el('div');actions.className='suite-actions mail-savebar';
    const save=el('button',t('Save','保存'));save.type='button';save.id='mail-cleanup-save';save.className='btn primary';
    const cancel=el('button',t('Cancel','取消'));cancel.type='button';cancel.id='suite-mail-discard';cancel.className='btn';
    save.onclick=async()=>{
      const unclear=host.querySelector('[aria-invalid=true]');if(unclear){unclear.focus();return;}   // the word stands under that box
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
  function lock(host,on){for(const input of host.querySelectorAll('input,select,textarea'))input.disabled=on||!bridge.getConfig();}
  function bar(host){const actions=host.querySelector('.mail-savebar');if(actions)actions.hidden=!bridge.isDirty();}
  // The form is drawn again after a save, so the confirmation goes into the new one.
  function saved(text){const status=document.querySelector('#mail-rule-settings .review-status');if(status)status.textContent=text;}
}
