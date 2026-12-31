import {text,ruleName,historyText,undoText,pendingImpact} from './cleanup-copy.mjs';
import {mailKey} from '../mail/scripts/mailbox-key.mjs';
import {ReviewController,RULE_NAMES,undoStatus} from './review.mjs';
import {settings} from '../mail/scripts/settings.mjs';
import {demoBridge} from './demo.mjs';
import {wholeNumber} from './typed-number.mjs';

export function mountReview(bridge,document){
  const host=document.getElementById('cleanup-panel');if(!host)return;
  const language=()=>bridge.language?.()||'en',tr=key=>text(key,language()),t=(en,zh)=>language()==='zh'?zh:en;
  let controller,busy=false,configForm,configBaseline;const say=text=>{const status=host.querySelector('[role=status]');status.textContent=tr(text);status.setAttribute('tabindex','-1');status.focus();};
  const el=(tag,text,attrs={})=>{const n=document.createElement(tag);if(text)n.textContent=tr(text);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
  const button=(text,fn)=>{const b=el('button',text,{type:'button',class:'btn btn-sm'});b.addEventListener('click',()=>perform(fn,b));return b;};
  async function perform(fn,target){if(busy)return;busy=true;if(target)target.disabled=true;try{await (globalThis.HubSettingsRuntime?HubSettingsRuntime.track(fn):fn());}catch(e){say(['The review list changed. Refresh before approving.','Refresh the review list.'].includes(e.message)?e.message:'Could not save. Refresh and try again.');}finally{busy=false;if(target?.isConnected)target.disabled=false;}}
  function checkbox(text,on,fn){const label=el('label'),input=el('input',null,{type:'checkbox'});input.checked=on;input.addEventListener('change',()=>fn(input.checked));label.append(input,document.createTextNode(' '+tr(text)));return {label,input};}
  function select(values,value){const n=el('select');for(const[v,text]of values){const option=el('option',text,{value:v});option.selected=v===value;n.append(option);}return n;}
  async function load(){return (globalThis.HubSettingsRuntime?fn=>HubSettingsRuntime.track(fn):fn=>fn())(async()=>{
    if(bridge.isDirty?.())return;
    if(!bridge.available()){host.hidden=true;return;}host.hidden=false;
    if(!controller)controller=new ReviewController({get:bridge.get,put:bridge.put,getConfig:bridge.getConfig,saveConfig:bridge.saveConfig});
    try{await controller.load();render();}catch{host.replaceChildren(el('h2','Cleanup review'),el('p','Could not load the review list.'),button('Try again',load),el('p','',{role:'status','aria-live':'polite'}));}
  });}
  function render(){
    const c=settings(bridge.getConfig()),{proposal:p,journal,undo}=controller.data;
    host.replaceChildren(el('h2','Cleanup review'),el('p','Review outdated mail before it leaves your inbox. Unselected items stay. Changes are rechecked by the next runner.'),el('p','',{role:'status','aria-live':'polite',class:'review-status'}));
    const clock=hour=>{const d=new Date();d.setUTCHours(hour,0,0,0);return d.toLocaleTimeString(language()==='zh'?'zh-CN':undefined,{hour:'numeric',minute:'2-digit'});};
    host.append(el('p',t('Automatic checks are scheduled daily at '+clock(15)+' and '+clock(22)+' (your local time). Delays are possible. Classification and the email account must be enabled. Refresh this page after a check to see results.','自动检查计划于每天本地时间 '+clock(15)+' 和 '+clock(22)+' 开始，也可能延迟。分类和对应邮箱都需开启。检查后请刷新查看结果。')));
    if(!c.enabled)host.append(el('p','Classification is off. Enable it before approving cleanup.'));
    if(bridge.demo)host.append(el('p','Demo: fictional messages. Approval, undo and settings stay in this page and connect to nothing.'));
    const toolbar=el('div',null,{class:'review-toolbar'});toolbar.append(button('Refresh review',load));host.append(toolbar);
    if(!p)host.append(el('p','No review list yet. The next enabled run will prepare one.'));
    else if(controller.consumed)host.append(el('p','This review has been processed. See the run history below.'));
    else if(controller.queued)host.append(el('p','Approval queued. The next runner will recheck the selected messages.'));
    else if(!p.items.length)host.append(el('p','No outdated mail proposed in the latest scan.'));
    else{
      host.append(el('p',new Date(p.created_at).toLocaleString(language()==='zh'?'zh-CN':undefined)+' · '+t(p.items.length+' emails to review',p.items.length+' 封邮件待确认')));
      const checks=new Map(),protectButtons=new Map(),ruleChecks=new Map();let approve;const impact=el('p','',{class:'review-impact','aria-live':'polite'});host.append(impact);
      const update=()=>{impact.textContent=pendingImpact(p.items,controller.selected,language());approve.textContent=t('Approve cleanup of '+controller.selected.size+' emails','批准清理 '+controller.selected.size+' 封邮件');approve.disabled=!c.enabled;for(const[id,button]of protectButtons)button.hidden=controller.selected.has(id);for(const[rule,{input}]of ruleChecks){const group=p.items.filter(x=>x.rule===rule),n=group.filter(x=>controller.selected.has(mailKey(x))).length;input.checked=n===group.length;input.indeterminate=n>0&&n<group.length;}};
      for(const[rule,name]of Object.entries(RULE_NAMES)){
        const group=p.items.filter(x=>x.rule===rule);if(!group.length)continue;const field=el('fieldset'),legend=el('legend');const ruleCheck=checkbox(ruleName(rule,language())+' · '+t(group.length+' emails',group.length+' 封邮件'),true,on=>{controller.setRule(rule,on);for(const x of group)checks.get(mailKey(x)).checked=on;update();});ruleChecks.set(rule,ruleCheck);legend.append(ruleCheck.label);field.append(legend);
        for(const x of group){const row=el('div',null,{class:'review-item'}),input=el('input',null,{type:'checkbox','aria-label':t('Select ','选择 ')+x.subject});input.checked=controller.selected.has(mailKey(x));checks.set(mailKey(x),input);const body=el('span'),label=el('label',x.subject),id='cleanup-'+mailKey(x);input.id=id;label.setAttribute('for',id);body.append(label,el('small',(x.mailbox_address||x.mailbox||tr('Primary mailbox'))+' · '+x.from+' · '+new Date(x.date).toLocaleDateString(language()==='zh'?'zh-CN':undefined)),el('small',ruleName(x.rule,language())+' · '+tr(x.action==='trash'?'Trash — Gmail deletes after 30 days':'Archive — kept in All Mail')));
          const protect=button('Protect sender',async()=>{await controller.protect(x.from);controller.setItem(mailKey(x),false);input.checked=false;update();say('Sender protected. A new review will be prepared using your settings.');});protectButtons.set(mailKey(x),protect);protect.hidden=input.checked;input.addEventListener('change',()=>{controller.setItem(mailKey(x),input.checked);protect.hidden=input.checked;update();});row.append(input,body,protect);field.append(row);
        }host.append(field);
      }
      approve=button('',async()=>{await controller.approve();render();say('Approval queued. Mail changes only after the runner rechecks it.');});toolbar.append(approve);update();
      if(!c.enabled)host.append(el('p','Classification is off. Enable it before approving cleanup.'));
    }
    host.append(el('h3','Run history'));
    if(!journal.runs.length)host.append(el('p','No cleanup runs yet.'));
    for(const run of journal.runs.filter(r=>r.kind!=='dealt'&&r.kind!=='read').slice().reverse().slice(0,30)){
      const row=el('div',null,{class:'review-toolbar'}),done=run.entries.filter(x=>x.status==='done'||x.status==='undone').length,status=undoStatus(run,undo.requests);
      row.append(el('span',(run.mailbox_address||run.mailbox||tr('Primary mailbox'))+' · '+new Date(run.at).toLocaleString(language()==='zh'?'zh-CN':undefined)+' · '+historyText(run,language())));
      const undoButton=button(undoText(run,status,language()),async()=>{await controller.undo(run.id);render();say('Undo queued. Refresh after the next runner to see restoration status.');});undoButton.disabled=!c.enabled||['Restored','Trash undo expired','Undo queued'].includes(status)||!run.entries.length;row.append(undoButton);host.append(row);
      if(run.entries.some(x=>x.status==='intent'||x.status==='uncertain'))host.append(el('small','A run stopped during a change. Undo can recover a recorded intent; check Gmail if it remains uncertain.'));
      if(run.skipped_count)host.append(el('small','Some selected messages no longer qualified and stayed in place.'));
      if(run.entries.some(x=>x.action==='trash'))host.append(el('small','Trash undo is available only before Gmail removes mail after 30 days.'));
    }
    const details=el('details'),summary=el('summary','Cleanup settings and protected list');details.append(summary);configForm=structuredClone(c);configBaseline=structuredClone(c);const grid=el('div',null,{class:'review-settings'});
    grid.append(checkbox('Read bodies for sorting and cleanup',c.read_bodies,on=>{configForm.read_bodies=on;}).label);
    grid.append(checkbox('Only scan the Primary tab',c.primary_only,on=>{configForm.primary_only=on;}).label);
    const cadence=el('label','Hours between review lists'),unclear=t('Not saved: not a clear number. Write it like 30','读不准这个数，没有保存。请写成 30 这样。'),hours=wholeNumber(el('input'),c.frequency_hours,unclear,value=>{configForm.frequency_hours=value;});cadence.append(hours);grid.append(cadence);
    const approvalLabel=el('label','Approval'),approvalMode=select([['every_run','Approve every run'],['eligible_rules','Allow opted-in rules after clean history']],c.approval_mode);approvalMode.addEventListener('change',()=>{configForm.approval_mode=approvalMode.value;});approvalLabel.append(approvalMode);grid.append(approvalLabel);details.append(grid);details.append(el('p','Sorting labels are added on every run without approval; only cleanups wait for approval.'));
    details.append(el('p','Body reading sends a short redacted excerpt to your configured model for undecided mail. Quoted history is removed; bodies are never stored. Automatic cleanup requires explicit rule opt-in and at least 28 clean reviewed days.'));
    for(const[id,name]of Object.entries(RULE_NAMES)){
      const row=el('div',null,{class:'rule-options'});row.append(checkbox(ruleName(id,language()),c.rules[id].enabled,on=>{configForm.rules[id].enabled=on;}).label);
      const actionLabel=el('label','Destination'),action=select([['archive','Archive'],['trash','Trash (30 days)']],c.rules[id].action);action.addEventListener('change',()=>{configForm.rules[id].action=action.value;});actionLabel.append(action);row.append(actionLabel,checkbox(t('Allow automatic cleanup after '+c.rules[id].clean_days+' review days without rejections','连续 '+c.rules[id].clean_days+' 个确认日无否决后允许自动清理'),c.rules[id].auto,on=>{configForm.rules[id].auto=on;}).label);details.append(row);
      const daysLabel=el('label',ruleName(id,language())+t(' review days without rejections (at least 28)','：无否决的确认天数（至少 28 天）')),days=wholeNumber(el('input'),c.rules[id].clean_days,unclear,value=>{configForm.rules[id].clean_days=value;});daysLabel.append(days);details.append(daysLabel);
    }
    details.append(el('p','Trash is deleted by Gmail after 30 days. Archive keeps mail in All Mail. Existing labels remain.'));
    for(const [key,title]of [['senders','Protected senders'],['domains','Protected domains'],['labels','Additional keep labels']]){const label=el('label',tr(title)+t(' (one per line)','（每行一个）')),area=el('textarea',null,{'aria-label':title});area.value=c.protected[key].join('\n');area.addEventListener('change',()=>{configForm.protected[key]=area.value.split(/\n/).map(x=>x.trim()).filter(Boolean);});label.append(area);details.append(label);}
    const rulesLabel=el('label','Sender label rules (JSON address to category)'),rulesInput=el('textarea',null,{'aria-label':'Sender label rules'});rulesInput.value=JSON.stringify(c.sender_labels,null,2);rulesInput.addEventListener('change',()=>{try{configForm.sender_labels=JSON.parse(rulesInput.value);}catch{configForm.sender_labels=null;}});rulesLabel.append(rulesInput);details.append(rulesLabel);
    details.append(button('Save cleanup settings',async()=>{await bridge.saveConfig(settings(configForm),configBaseline);bridge.markDirty?.(false);await load();say('Settings saved. The next runner will create a new review before applying changed permissions.');}));host.append(details);
  }
  host.addEventListener('input',e=>{if(e.target.closest('.review-settings,details'))bridge.markDirty?.(true);});
  host.addEventListener('change',e=>{if(e.target.closest('.review-settings,details'))bridge.markDirty?.(true);});
  bridge.discardCleanupDraft=async()=>{bridge.markDirty?.(false);await load();};
  let shownLanguage=language();document.addEventListener?.('headersort-list',()=>{if(controller&&shownLanguage!==language()&&!bridge.isDirty?.()){shownLanguage=language();render();}});
  bridge.subscribe(load);const ready=load();return {load,ready,get controller(){return controller;}};
}
if(globalThis.document&&globalThis.HeadersortBoard)mountReview(globalThis.HeadersortBoard.demo?demoBridge(globalThis.HeadersortBoard):globalThis.HeadersortBoard,globalThis.document);
