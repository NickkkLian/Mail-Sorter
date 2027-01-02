import {ReviewController,undoStatus} from './review.mjs';
import {DealtController} from './dealt.mjs';
import {mailKey,mailboxOf} from '../mail/scripts/mailbox-key.mjs';
import {settings} from '../mail/scripts/settings.mjs';
import {READ_KINDS} from '../mail/scripts/signals.mjs?v=2053ef2ae59b';
import {ruleName} from './cleanup-copy.mjs';
import {nextSort,localTime,historySpan,groupSenders,selectedImpact,projectedDrop,meterData,safetyCopy,senderAddress,senderName} from './report.mjs';
import {todayGroups} from './kinds.mjs?v=cbf723f7727d';
import rulesData from '../mail/scripts/rule-data.mjs';
import {createDemoRunner} from './demo-runner.mjs';
import {installMailSettings} from './mail-settings.mjs?v=f85ff8806899';

const bridge=globalThis.HeadersortBoard;
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const svg=path=>`<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
const clock=svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>');
const warn=svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.01"/>');
const lock=svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>');
const out=svg('<path d="M7 17 17 7M8 7h9v9"/>');
const check=svg('<path d="m5 12 5 5 9-10"/>');
const down=svg('<path d="m6 9 6 6 6-6"/>');
const chevron=svg('<path d="m9 6 6 6-6 6"/>');
const back=svg('<path d="m15 6-6 6 6 6"/>');
const undoIcon=svg('<path d="M9 7 4 12l5 5M4 12h11a5 5 0 0 1 0 10"/>');
const translate=svg('<path d="M3 5h12M9 3v2M5 7c1 5 5 8 9 10M13 7c-1 5-5 8-9 10m10 3 4-10 4 10m-7-3h6"/>');
const runner=bridge.demo?createDemoRunner(bridge,bridge.getMail()):null;
const io=runner?.io||bridge,review=new ReviewController(io),dealt=new DealtController(io);
let loaded=false,busy=false,loading=null,error='',showAll=false,historyLimit=30,historyMailbox='all',expanded=new Set(),opener=null,openerKey=null,closingTimer=null;
let optimisticApproval=null,saveError=false,lastUndo=null,toastTimer=null,goPrefix=false,showMailDetails=false,fold='';
const optimisticDone=new Set(),openMail=new Set();
const t=(en,zh)=>bridge.language()==='zh'?zh:en;
const locale=()=>bridge.language()==='zh'?'zh-CN':'en-US';
const formatTime=value=>localTime(value,bridge.language());
const formatDay=value=>Number.isFinite(new Date(value).getTime())?new Intl.DateTimeFormat(locale(),{month:'short',day:'numeric'}).format(new Date(value)):'—';
const when=value=>new Date(value).toDateString()===new Date().toDateString()?formatTime(value):formatDay(value);
const stop=text=>text+(text.endsWith('.')?'':'.');   // "8:00 a.m." brings its own full stop
const count=(n,one,more,zh)=>t(n===1?one:more,zh);
const next=()=>nextSort(bridge.getConfig()?.sort_schedule_utc||bridge.getMail()?.sort_schedule_utc);
const sortTime=()=>next()?formatTime(next()):t('the next sort','下次整理');
const atSort=()=>next()?t('at the '+formatTime(next())+' sort','在 '+formatTime(next())+' 整理时'):t('at the next sort','下次整理时');
const freshListCopy=()=>next()?t('The next sort, about '+sortTime()+', prepares a fresh list. Approve then.','下次约 '+sortTime()+' 整理时重列清单，之后才能确认。'):t('The next sort prepares a fresh list. Its time is unavailable. Approve then.','下次整理会重新列清单，时间暂不可用。新清单出来后才能确认。');
let place=(()=>{const params=new URLSearchParams(location.search),requested=params.get('place');return ['today','sorted','rules','history'].includes(requested)?requested:params.has('filter')||params.has('q')||params.has('mailbox')?'sorted':'today';})();
const requestStatus=id=>optimisticDone.has(id)?'queued':dealt.status(id);
const effectiveReview=()=>optimisticApproval?{queued:true,consumed:false,data:{...review.data,approval:{...review.data.approval,selected:[...optimisticApproval]}}}:review;
const dropFor=mailbox=>mailboxOff(mailbox)?0:projectedDrop({mail:bridge.getMail()||{items:[]},mailbox,review:effectiveReview(),dealt:{status:requestStatus},markRead:bridge.getConfig()?.mark_dealt_read!==false,mode:meterData(bridge.getMail()||{items:[]},mailbox,{demo:bridge.demo}).available?'primary':'digest'});
const button=(label,action,extra='')=>`<button type="button" class="btn" data-command="${action}" ${extra}>${esc(label)}</button>`;
const mailboxOff=mailbox=>mailbox==='secondary'&&bridge.getConfig()?.second_mailbox_enabled!==true;
const noWrite=()=>busy||!loaded||!bridge.available()||bridge.getConfig()?.enabled===false;

function preserveFocus(fn){
  const active=document.activeElement,key=active?.dataset?.focus,selection=active?.selectionStart;
  const fallback=globalThis.focusKey?.(active);
  fn();
  if(key){const target=[...document.querySelectorAll('[data-focus]')].find(node=>node.dataset.focus===key);if(target){target.focus({preventScroll:true});if(typeof selection==='number'&&target.setSelectionRange)target.setSelectionRange(selection,selection);}}
  globalThis.restoreFocus?.(fallback);
}

function setPlace(value,{focus=false}={}){
  place=value;const url=new URL(location.href);if(value==='today')url.searchParams.delete('place');else url.searchParams.set('place',value);history.replaceState(null,'',url);
  render();if(focus){const target=$(value+'-view').querySelector('h1,h2,summary,input');target?.setAttribute('tabindex','-1');target?.focus();}
}

function announce(message,undo=null,isError=false){
  const host=$('toast');host.replaceChildren(document.createTextNode(message));host.className='toast show'+(isError?' err':'');host.setAttribute('role',isError?'alert':'status');
  if(undo){lastUndo=undo;const button=document.createElement('button');button.type='button';button.textContent=t('Undo','撤销');button.onclick=undo;host.append(' ',button);}
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>host.classList.remove('show'),8000);
}

async function load(){
  if(loading)return loading;
  if(!bridge.available()){loaded=false;render();return;}
  loading=(async()=>{
    try{await Promise.all([review.load(),dealt.load()]);loaded=true;error='';}
    catch{saveError=false;error=t('Could not load the cleanup list and history. Retry to get the latest results.','没能读取清理清单和记录，请重试获取最新结果。');}
    finally{loading=null;render();}
  })();
  return loading;
}

async function perform(action,{paint=true}={}){
  if(busy)return false;busy=true;error='';
  if(paint)render();else for(const control of document.querySelectorAll('[data-command=done],[data-command=approve-mailbox],[data-command=simulate]'))control.disabled=true;
  try{await action();await Promise.all([review.load(),dealt.load()]);return true;}
  catch(problem){
    saveError=!/changed|Refresh/.test(problem.message);   // the header already says what was not saved
    error=!saveError?t('This list changed since you opened it. Refresh the list before approving.','清单在打开后有了变化，请刷新清单再确认。'):t('Not saved. Check your connection and retry.','没能保存，请检查连接后重试。');
    announce(error,null,true);return false;
  }finally{busy=false;optimisticDone.clear();optimisticApproval=null;render();if($('cleanup-sheet').open)renderSheet();}
}

// The mails one Done request really changes: a Gmail id, not marked already, and at most 150 (DealtController).
const toMark=items=>items.filter(item=>/^\d+$/.test(item.gmailId)&&!requestStatus(mailKey(item)));
async function mark(all){
  const items=toMark(all).slice(0,150);
  if(noWrite()||!items.length)return;
  for(const item of items)optimisticDone.add(mailKey(item));
  const message=n=>n===1?t(`Done about ${sortTime()}; it stays in your inbox.`,`约 ${sortTime()} 生效，邮件仍留在收件箱。`):t(`${n} done about ${sortTime()}; they stay in your inbox.`,`${n} 封约 ${sortTime()} 生效，仍留在收件箱。`);
  render();
  const ok=await perform(()=>dealt.mark(items),{paint:false});
  if(ok){const request=dealt.requests.findLast(request=>items.some(item=>request.items.some(chosen=>mailKey(chosen)===mailKey(item))));announce(message(request?.items.length??items.length),()=>undoRequest(request));}
}

async function approve(mailbox=sheetMailbox,only=null){
  if(noWrite(mailbox)||!review.selected.size||review.consumed||review.policyChanged)return;
  const selected=new Set((review.data.proposal?.items||[]).filter(item=>(mailbox==='all'||mailboxOf(item)===mailbox)&&review.selected.has(mailKey(item))&&(!only||only.has(mailKey(item)))).map(mailKey));
  if(!selected.size){render();if($('cleanup-sheet').open)renderSheet();return;}   // the list was exchanged under the button: show the new one
  optimisticApproval=new Set([...(review.queued?review.data.approval.selected:[]),...selected]);render();
  let accepted;
  const ok=await perform(async()=>{accepted=await review.approve({append:review.queued,selected});},{paint:false});
  if(ok){closeSheet();announce(t(`Approved. Mail changes ${atSort()}, after a fresh check.`,`已确认。${atSort()}会逐封重新核对，再按规则清理。`),()=>undoApproval(accepted));}
}
async function undoRequest(request){if(!request)return;const ok=await perform(()=>dealt.undo(request));if(ok)announce(t(`Undo saved. Waiting choices are cancelled. Applied changes reverse ${atSort()}.`,`已保存撤销。尚未执行的会取消，已生效的会${atSort()}恢复。`));}
async function undoApproval(record){const ok=await perform(()=>review.undoApproval(record));if(ok)announce(t(`Undo saved. If this sort already started, the next sort puts changed mail back.`,`已保存撤销。如果这次整理已开始，下次整理会把已改动的邮件放回。`));}
async function undoRun(id,kind=null){const read=(review.data.journal.runs||[]).find(run=>run.id===id)?.kind==='read',ok=await perform(()=>review.undo(id,kind));if(ok)announce(read?t(`Undo saved. The mail is unread again ${atSort()}.`,`已保存撤销。${atSort()}会恢复未读。`):t(`Undo saved. Mail is put back ${atSort()}.`,`已保存撤销。${atSort()}会放回邮件。`));}

function stepLine(history){
  if(history.length<2)return '';
  const samples=history.slice(-14),values=samples.map(row=>row.inbox_unread_primary),max=Math.max(...values,1);   // the scale starts at zero, or the smallest value would look like none
  const points=values.map((value,index)=>({x:4+index/(values.length-1)*392,y:4+(max-value)/max*48}));
  const path=points.map((point,index)=>index?`H${point.x}V${point.y}`:`M${point.x} ${point.y}`).join('');
  return `<svg class="step-line" viewBox="0 0 400 56" preserveAspectRatio="none" role="img" aria-label="${esc(t('Unread conversations after each sort','每次整理后的未读会话数'))}"><path d="${path}"/></svg>`;
}
const boxName=address=>String(address||'').split('@')[0];
function mailboxLabel(key){return meterData(bridge.getMail()||{items:[]},key,{demo:bridge.demo}).address||t('Mailbox','邮箱');}
function renderMeter(mail,mailbox){
  const data=meterData(mail,mailbox,{demo:bridge.demo}),drop=dropFor(mailbox),value=data.value??'—';
  const earliest=data.history[0],change=earliest&&data.value!==null?earliest.inbox_unread_primary-data.value:0,span=historySpan(data.history);
  const delta=earliest&&span?t(`${change===0?'No change':`${Math.abs(change)} ${change<0?'more':'fewer'}`} since ${formatDay(earliest.at)}`,change===0?`和 ${formatDay(earliest.at)} 一样多`:`比 ${formatDay(earliest.at)}${change<0?'多':'少'}了 ${Math.abs(change)}`):t('A trend appears after two counts','记录两次后显示变化');
  const projection=drop&&data.value!==null?t(`About ${Math.max(0,data.value-drop)} after ${sortTime()}`,`${sortTime()} 整理后约剩 ${Math.max(0,data.value-drop)}`):'';
  const name=boxName(data.address)||t('this mailbox','本邮箱');
  return `<article class="meter${bridge.loading()?' updating':''}" data-meter="${esc(mailbox)}" tabindex="0" aria-label="${esc(data.address||mailbox)}">
    <p class="lab">${esc(data.available?t(`Unread in ${name}`,`${name} 收件箱未读`):t(`Unread in the sorted list, ${name}`,`${name} 已整理列表里的未读`))}</p><p class="big meter-value">${esc(value)}</p>${stepLine(data.history)}
    <p class="sub">${esc(delta)}${projection?`<br><span class="projection">${esc(projection)}</span>`:''}</p></article>`;
}
function incomingMeter(items){
  const days=Array.from({length:14},(_,i)=>{const date=new Date(Date.now()-(13-i)*86400000);return {date,n:items.filter(item=>new Date(item.date).toDateString()===date.toDateString()).length};});
  const top=Math.max(1,...days.map(day=>day.n)),sum=days.reduce((total,day)=>total+day.n,0),today=days[13].n;
  return `<article class="meter"><p class="lab">${esc(t('New today, in this list','列表里今天的新邮件'))}</p><p class="big">${today}</p><svg class="incoming-chart" viewBox="0 0 405 56" preserveAspectRatio="none" role="img" aria-label="${esc(t('Mail received in the last 14 days','近 14 天收到的邮件'))}">${days.map((day,i)=>{const h=day.n?Math.max(2,day.n/top*56):0;return `<rect x="${i*29}" y="${56-h}" width="23" height="${h}"${i===13?' class="now"':''}><title>${esc(formatDay(day.date)+': '+day.n)}</title></rect>`;}).join('')}</svg><p class="sub">${esc(count(sum,`${sum} mail in the last 14 days`,`${sum} mails in the last 14 days`,`近 14 天 ${sum} 封`))}</p></article>`;
}

function conciseImpact(items,selected){
  const impact=selectedImpact(items,selected);
  return impact.primary===null?t('Inbox impact unknown','未读变化未知'):t(`unread drops by about ${impact.primary}`,`未读约减少 ${impact.primary}`);
}
function impactText(items,selected){
  const impact=selectedImpact(items,selected),destination=[impact.archive?t(`Archive ${impact.archive}`,`归档 ${impact.archive} 封`):'',impact.trash?t(`Move ${impact.trash} to Trash`,`${impact.trash} 封移入垃圾箱`):''].filter(Boolean).join(' · ');
  const inbox=impact.primary===null?t('How much the Inbox number drops depends on which tab they are in', '收件箱未读能少多少，取决于邮件在哪个标签页'):
    t(`the Inbox number drops by about ${impact.primary}${impact.primary<impact.count?' · the rest are in other tabs or already read':''}`,`收件箱未读约少 ${impact.primary} 封${impact.primary<impact.count?' · 其余在其他标签页或已读':''}`);
  return (destination||t('Select mail to clean up','请选择要清理的邮件'))+' · '+inbox+' · '+t('Undo from Changes','可在「改动」里撤销');
}
const disclosureIcon=svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>');
function safetyInfo(items,selected,key){
  return `<details class="safety-info" data-disclosure="${key}"><summary aria-label="${esc(t('How this is safe','清理安全说明'))}">${disclosureIcon}${esc(t('Safety','安全说明'))}</summary><div class="disclosure-body"><p class="safety">${esc(safetyCopy(items,bridge.language()))}</p><p>${esc(impactText(items,selected))}</p>${button(t('How it works','整理过程'),'how')}${keptSafe()}</div></details>`;
}
const SHORT_RULE={O1:['one-time codes','验证码'],O2:['shipping notices','物流通知'],O3:['past events','过期活动'],O4:['shop offers','促销'],O5:['newsletters','订阅邮件'],O6:['app notices','应用通知'],O7:['sign-in notices','登录提醒']};
function kindsLine(items){
  const names=[...new Set(items.map(item=>item.rule))].sort().map(rule=>SHORT_RULE[rule]?.[bridge.language()==='zh'?1:0]).filter(Boolean);
  if(!names.length)return '';
  const list=names.length>3?[...names.slice(0,2),t(`${names.length-2} other kinds`,`另外 ${names.length-2} 类`)]:names;
  const joined=bridge.language()==='zh'?list.join('、'):list.length>1?list.slice(0,-1).join(', ')+' and '+list.at(-1):list[0];
  return t('Old '+joined,'过期的'+joined);
}

// Every mail is one strip on a shelf, standing with the others from the same sender.
// The picture knows senders by name: one sender writes from two addresses, or to both mailboxes.
const nameOf=item=>senderName(item.from);
const groupNames=items=>Object.entries(Object.groupBy(items,nameOf)).map(([name,items])=>({name,items})).sort((a,b)=>b.items.length-a.items.length||a.name.localeCompare(b.name));
function shelfKey(items){
  const groups=groupNames(items),top=groups.slice(0,3),rest=groups.slice(3),others=rest.reduce((sum,group)=>sum+group.items.length,0);
  return `<div class="key">${top.map((group,i)=>`<span><i class="t${i+1}"></i><b>${group.items.length}</b><em>${esc(group.name)}</em></span>`).join('')}${rest.length?`<span><i class="t4"></i><b>${others}</b><em>${esc(count(rest.length,'from 1 other',`from ${rest.length} others`,`另外 ${rest.length} 个发件人`))}</em></span>`:''}</div>`;
}
const shelves=new Map();
function drawShelves(){
  const scale=parseFloat(getComputedStyle(document.documentElement).fontSize)/16;
  for(const el of document.querySelectorAll('.shelf')){
    const items=shelves.get(el.dataset.shelf)||[],width=Math.round(el.clientWidth/scale);
    if(!width||!items.length){el.innerHTML='';continue;}
    const rank=new Map(groupNames(items).map((group,i)=>[group.name,i]));
    let strips=[...items].sort((a,b)=>rank.get(nameOf(a))-rank.get(nameOf(b)));
    const wide=width>700,rows=wide||strips.length*4<=width?1:2,unit=Math.min(wide?16:6,Math.max(2,Math.floor(width*rows/strips.length))),per=Math.floor(width/unit),limit=per*3;
    if(strips.length>limit)strips=Array.from({length:limit},(_,i)=>strips[Math.floor(i*strips.length/limit)]);
    const lines=Math.ceil(strips.length/per),h=wide?56:36,height=lines*h+(lines-1)*8,bar=Math.max(1,unit-(unit>=5?2:1));
    el.innerHTML=`<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges" aria-hidden="true">${strips.map((item,i)=>`<rect class="t${Math.min(4,rank.get(nameOf(item))+1)}${el.dataset.shelf==='sheet'&&!review.selected.has(mailKey(item))?' stay':''}" x="${i%per*unit}" y="${Math.floor(i/per)*(h+8)}" width="${bar}" height="${h}"/>`).join('')}</svg>`;
  }
}

function tray(){
  const note=(icon,text)=>`<p class="next">${icon}<span>${text}</span></p>`;
  if(!loaded)return `<div class="tray"><p class="decision-line">${esc(error||t('Getting the latest cleanup list…','正在获取最新清理清单…'))}</p></div>`;
  const proposal=review.data.proposal,at=next()?formatTime(next()):'';
  if(review.policyChanged){const mailbox=mailboxOf(proposal?.items?.[0]||{});return `<div class="tray"><h2>${esc(t('Waiting for a fresh list','等待新清单'))}</h2>${config().enabled===false?note(warn,esc(t('Sorting is off. Turn it on to get one.','整理已关闭，开启后才会有新清单。'))):note(clock,esc(freshListCopy()))}<div class="go">${button(t('Review status','查看清单状态'),'review',`data-focus="review-${mailbox}" data-mailbox="${mailbox}"`)}${button(t('Get the latest list','获取最新清单'),'reload-review')}</div></div>`;}
  const items=proposal&&!review.consumed?proposal.items||[]:[];
  const approved=approvedKeys();
  const leaving=items.filter(item=>approved.has(mailKey(item))),open=items.filter(item=>!approved.has(mailKey(item))),live=open.filter(item=>review.selected.has(mailKey(item)));
  offered.today=new Set(live.map(mailKey));
  const trashed=list=>list.filter(item=>item.action==='trash').length;
  const kept=list=>trashed(list)?t(`${trashed(list)} of them go to Trash, where Gmail deletes for good after 30 days.`,`其中 ${trashed(list)} 封进垃圾箱，Gmail 30 天后彻底删除。`):t('Nothing is deleted. Gmail keeps them in All Mail.','不会删除任何邮件，Gmail「所有邮件」里都在。');
  const picture=(name,list)=>{shelves.set(name,list);return `<button type="button" class="shelf" data-shelf="${name}" data-command="review" data-focus="shelf" aria-label="${esc(t('See all senders','看全部发件人'))}"></button>${shelfKey(list)}`;};
  const leaveAt=n=>at?count(n,`1 leaves at ${at}`,`${n} leave at ${at}`,`${n} 封 ${at} 移出`):count(n,'1 leaves at the next sort',`${n} leave at the next sort`,`${n} 封下次整理时移出`);
  let body,choose=items.length?button(t('Choose','挑一挑'),'review','data-focus="review-all"'):'';
  if(leaving.length&&!live.length){
    body=`<div class="leaving"><h2 class="decision-line pending">${esc(leaveAt(leaving.length))}</h2><p class="sub">${esc(t('Until then they stay in the inbox.','在那之前它们还在收件箱。'))}</p>${picture('out',leaving)}
      <div class="go">${button(t('Undo approval','撤销确认'),'undo-approval',busy?'disabled':'')}${open.length?choose:''}</div>${note(lock,esc(kept(leaving)))}</div>`;
  }else if(live.length){
    const n=live.length,all=n===items.length,mailbox='all';
    const label=all?count(n,'Move it out',`Move all ${n} out`,'全部移出'):count(n,'Move 1 out',`Move ${n} out`,`移出这 ${n} 封`);
    const leave=config().enabled===false?esc(t('Sorting is off. Turn it on before anything can leave.','整理已关闭，打开后才能移出。')):
      (at?t(`Leaves the inbox at <b>${esc(at)}</b>${at.endsWith('.')?'':'.'}`,`<b>${esc(at)}</b> 移出收件箱。`):esc(t('Leaves the inbox at the next sort.','下次整理时移出收件箱。')))+t(' ','')+esc(kept(live));
    body=`<h2>${esc(count(n,'1 can go',`${n} can go`,`${n} 封可以清走`))}</h2><p class="sub">${esc(kindsLine(live))}</p>${picture('live',live)}
      <div class="go"><button type="button" class="btn primary big" data-command="approve-mailbox" data-mailbox="${mailbox}" data-focus="approve" ${noWrite()?'disabled':''}>${esc(label)}</button>${choose}</div>${note(config().enabled===false?warn:clock,leave)}`;
  }else{
    body=`<h2>${esc(t('Nothing old to clear','没有旧邮件要清'))}</h2>${note(clock,next()?t(`Next look at <b>${esc(at)}</b>${at.endsWith('.')?'':'.'}`,`下次 <b>${esc(at)}</b> 再看。`):esc(t('The next sort looks again.','下次整理时再看。')))}${open.length?`<div class="go">${button(count(open.length,'1 you kept',`${open.length} you kept`,`你留下的 ${open.length} 封`),'review','data-focus="review-all"')}</div>`:''}`;
  }
  const waiting=leaving.length&&live.length?`<p class="past wait"><span>${esc(leaveAt(leaving.length))}</span>${button(t('Undo approval','撤销确认'),'undo-approval',busy?'disabled':'')}</p>`:'';
  return `<div class="tray">${body}</div>${waiting}`;
}

function ledgerRows(){
  const runs=(review.data.journal.runs||[]).map(run=>({...run,type:'run'}));
  const requests=dealt.requests.filter(request=>!runs.some(run=>run.dealt_request_id===request.id)).map(request=>({...request,type:'request',at:request.requested_at}));
  return [...runs,...requests].sort((a,b)=>String(b.at).localeCompare(String(a.at)));
}
function runSummary(run){
  const entries=run.entries||[],archive=entries.filter(entry=>entry.action==='archive'&&entry.status==='done').length,trash=entries.filter(entry=>entry.action==='trash'&&entry.status==='done').length,read=entries.filter(entry=>entry.action==='dealt'&&entry.status==='done').length,opened=entries.filter(entry=>entry.action==='read'&&entry.status==='done').length;
  const restored=entries.length&&entries.every(entry=>entry.status==='undone');
  if(restored&&run.kind==='read')return t('Set back to unread','已恢复未读');
  if(restored)return t('Put back'+(run.restored_at?' at '+formatTime(run.restored_at):''),'已放回'+(run.restored_at?' · '+formatTime(run.restored_at):''));
  const parts=[run.sorted_count?t(`Sorted ${run.sorted_count}`,`整理 ${run.sorted_count} 封`):'',archive?t(`archived ${archive}`,`归档 ${archive} 封`):'',trash?t(`moved ${trash} to Trash`,`${trash} 封移入垃圾箱`):'',read?t(`marked ${read} done`,`${read} 封已处理`):'',opened?t(`marked ${opened} as read`,`${opened} 封标为已读`):''].filter(Boolean);
  return parts.join(' · ')||t('Checked · nothing to change','已检查 · 无需改动');
}
const capital=text=>text.charAt(0).toUpperCase()+text.slice(1);
function readKindRows(run,closed){
  return Object.entries(Object.groupBy(run.entries||[],entry=>entry.read_kind)).map(([key,entries])=>{
    const undone=entries.every(entry=>entry.status==='undone'),saved=review.data.undo.requests.some(request=>request.run_id===run.id&&request.read_kind===key);
    return `<p class="read-kind"><span>${esc(readName(key))} · ${entries.length}</span>${button(undone?t('Unread again','已恢复未读'):saved?t('Undo saved','撤销已保存'):t('Undo','撤销'),'undo-kind',`data-id="${esc(run.id)}" data-kind="${esc(key)}" ${closed||undone||saved||noWrite(run.mailbox)?'disabled':''}`)}</p>`;}).join('');
}
function renderLedgerRow(row,compact=false){
  if(row.type==='request'){
    const undone=dealt.undone(row),text=undone?t('Cancelled','已取消'):t(`${row.items.length} marked done`,`${row.items.length} 封处理完`);
    return `<article class="ledger-row" data-request="${esc(row.id)}"><time>${esc(formatDay(row.at))}</time><div class="ledger-copy"><strong>${esc(text)}</strong>${undone?'':`<p>${esc(t('Applies about '+sortTime(),'约 '+sortTime()+' 生效'))}</p>`}</div><div class="ledger-actions">${!undone?button(t('Undo','撤销'),'undo-request',`data-id="${esc(row.id)}" ${noWrite()?'disabled':''}`):''}</div></article>`;
  }
  const state=undoStatus(row,review.data.undo.requests),pending=state==='Undo queued'||row.dealt_request_id&&review.data.undo.requests.some(request=>request.dealt_request_id===row.dealt_request_id),restored=state==='Restored',expired=state==='Trash undo expired';
  const uncertain=(row.entries||[]).filter(entry=>['intent','uncertain','retry'].includes(entry.status)||['retry','missing'].includes(entry.undo_status)).length;
  const disabled=noWrite(row.mailbox)||pending||restored||expired||!row.entries?.length;
  const summary=runSummary(row).split(' · ').filter(text=>!/^Sorted|^整理/.test(text)).join(' · ')||t('Checked','已检查'),idle=!row.entries?.length;
  return `<article class="ledger-row${idle?' idle':''}" data-run="${esc(row.id)}"><time>${esc(formatDay(row.at))}</time><div class="ledger-copy"><strong title="${esc(runSummary(row))}">${esc(capital(summary))}</strong><p class="ledger-secondary">${esc(uncertain?t('Change not confirmed · check details','改动尚未确认，请查看详情'):row.mailbox_address||mailboxLabel(row.mailbox||'primary'))}</p></div><div class="ledger-actions">${row.entries?.length?button(restored?t('Put back','已放回'):expired?t('30 days passed','已过 30 天'):pending?t('Undo saved','撤销已保存'):row.entries.some(entry=>['archive','trash'].includes(entry.action))?t('Put back','放回去'):t('Undo','撤销'),'undo-run',`data-id="${esc(row.id)}" ${disabled?'disabled':''}`):''}<details class="run-details" name="run-details"><summary>${esc(t('Details','详情'))}</summary><div class="disclosure-body"><p>${esc(formatDay(row.at)+' · '+formatTime(row.at))}</p><p>${esc(capital(runSummary(row)))}</p>${row.skipped_count?`<p>${esc(t(`${row.skipped_count} skipped · no longer matched`,`${row.skipped_count} 封已不符合条件，没动`))}</p>`:''}${uncertain?`<p>${esc(t(`${uncertain} changes not confirmed. Undo can put them back. Check Gmail if unsure.`,`${uncertain} 封的改动尚未确认，仍可撤销恢复，不确定时请到 Gmail 核对。`))}</p>`:''}${row.entries?.some(entry=>entry.action==='trash')?`<p>${esc(t('Trash can be undone for 30 days, until Gmail deletes it for good.','垃圾箱邮件可在 30 天内撤销，此后 Gmail 会彻底删除。'))}</p>`:''}${row.kind==='read'?readKindRows(row,pending||restored):''}${pending?`<p>${esc(row.kind==='read'?t('Unread again about '+sortTime(),'约 '+sortTime()+' 恢复未读'):t('Puts mail back about '+sortTime(),'约 '+sortTime()+' 放回邮件'))}</p>`:''}</div></details></div></article>`;
}
function keptSafe(){
  const proposal=review.data.proposal,scopes=proposal?.scopes?Object.values(proposal.scopes).map(scope=>scope.kept_back).filter(Boolean):proposal?.kept_back?[proposal.kept_back]:[];
  if(!scopes.length)return '';
  const counts=Object.fromEntries(['wrote_to','starred','protected','labels','uncertain'].map(key=>[key,scopes.reduce((sum,count)=>sum+(count[key]||0),0)]));
  return `<div class="safe-summary"><h3>${esc(t('Kept safe','已保护'))}</h3><p>${esc(t(`Never proposed in the latest scan · ${counts.wrote_to} from people you wrote to, ${counts.starred} starred, ${counts.protected} protected`, `本次没有进清单的 · 你回过信的人 ${counts.wrote_to} 封，加星 ${counts.starred} 封，受保护 ${counts.protected} 封`))}</p>${counts.labels||counts.uncertain?`<p>${esc(t(`${counts.labels} with keep labels · ${counts.uncertain} left because the checks were uncertain`,`${counts.labels} 封有保留标签 · ${counts.uncertain} 封因无法确定而保留`))}</p>`:''}</div>`;
}

const config=()=>bridge.getConfig()||{};
const boxesOf=mail=>{const boxes=[...new Set([...Object.keys(mail.mailboxes||{}),...(mail.items||[]).map(mailboxOf)])];return boxes.length?boxes:['primary'];};
function healthLine(mail,config,boxes){
  const readError=bridge.loadError?.(),stale=boxes.map(key=>meterData(mail,key,{demo:bridge.demo})).find(data=>data.at&&Date.now()-Date.parse(data.at)>36*3600000);
  let state,content;
  if(readError||error&&!saveError){
    state='error';const message=readError?[readError.reason,readError.fix,t('Your saved work is unchanged.','已保存的内容没有改动。')].filter(Boolean).join(' '):error;
    const action=readError?`<button class="btn" type="button" data-act="${readError.kind==='auth'?'openSettings':'loadAll'}">${esc(readError.kind==='auth'?t('Settings','设置'):t('Retry','重试'))}</button>`:button(t('Get latest','获取最新结果'),'reload-review');
    content=`<details class="health-details"><summary>${esc(readError||!loaded?t('Results unavailable','结果暂不可用'):t('The list has changed','清单有变化'))}</summary><p class="disclosure-body">${esc(message)}</p></details>${action}`;
  }else if(config?.enabled===false){state='off';content=`<span>${esc(t('Sorting is off. New mail is not sorted and nothing moves.','整理已关闭：新邮件不再归类，也不会移动任何邮件。'))}</span>${button(t('Turn on','开启'),'settings')}`;
  }else if(stale){
    const days=Math.floor((Date.now()-Date.parse(stale.at))/86400000),age=count(days,'1 day ago',`${days} days ago`,`${days} 天前`);
    state='stale';content=`<span title="${esc(stale.address)}">${esc(t(`Last sorted ${formatDay(stale.at)}, ${formatTime(stale.at)} · ${age} · newer mail is missing here`,`上次整理 ${formatDay(stale.at)} ${formatTime(stale.at)} · ${age} · 之后的新邮件还没列出来`))}</span> <a href="${esc(runLogURL())}" target="_blank" rel="noopener">${esc(t('Check runs','检查运行记录'))}</a>`;
  }else if(bridge.loading()){state='updating';content=`<span>${esc(t('Updating results…','正在更新结果…'))}</span>`;
  }else return '';
  return `<div class="notice-line sort-health" data-state="${state}" role="${state==='error'?'alert':'status'}">${warn}${content}</div>`;
}

function gmailLink(item){const home=item.mailbox_address?'https://mail.google.com/mail/?authuser='+encodeURIComponent(item.mailbox_address):'https://mail.google.com/mail/u/0/';return item.msgid?home+'#search/rfc822msgid:'+encodeURIComponent(item.msgid):home;}

// Nine bars drawn from the mail's own id, so a mail keeps its mark.
function code(id){
  let h=0;for(const c of String(id))h=(h*31+c.charCodeAt(0))>>>0;
  let bars='';for(let i=0;i<9;i++){const v=h>>>i*2&3,y=v&1?1:9,end=v&2?25:17;bars+=`<rect x="${i*5+1}" y="${y}" width="2" height="${end-y}" rx="1"/>`;}
  return `<svg class="code" viewBox="0 0 44 26" aria-hidden="true">${bars}</svg>`;
}
// the sorter's note, unless it only repeats the folder
const why=item=>{const text=bridge.reasonFor(item);return /^(?:Keep signal|Unsorted)$/.test(item.reason||'')?'':text;};
const mailFacts=(item,address)=>[address,formatDay(item.date)+', '+formatTime(item.date),bridge.catLabel(item.category),why(item)].filter(Boolean).join(' · ');
function renderNeed(item,big=false){
  const id=mailKey(item),address=item.mailbox_address||mailboxLabel(mailboxOf(item));
  return `<details class="need-entry slip${big?' lg':''}${item.unread===false?' seen':''}" data-id="${esc(id)}"${openMail.has(id)?' open':''}><summary class="head" data-focus="need-${esc(id)}">${code(item.gmailId)}<span class="txt"><span class="line"><span class="who">${esc(senderName(item.from))}</span><time>${esc(when(item.date))}</time></span><span class="subj">${esc(bridge.subjectFor(item.subject))}</span></span></summary><div class="need-actions"><p class="entry-details"><b>${esc(senderAddress(item.from))}</b><br>${esc(mailFacts(item,t('to ','寄到 ')+address))}</p><div class="actions"><a class="btn primary gmail-link" href="${esc(gmailLink(item))}" target="_blank" rel="noopener" data-demo-gmail="${bridge.demo}" data-focus="open-${esc(id)}">${esc(t('Open in Gmail','在 Gmail 打开'))}${out}</a><button type="button" class="btn" data-command="done" data-id="${esc(id)}" data-dealt-id="${esc(id)}" data-focus="done-${esc(id)}" ${noWrite()||!/^\d+$/.test(item.gmailId)?'disabled':''}>${check}${esc(t('Done','处理完'))}</button></div></div></details>`;
}
function headline(groups,mail){
  const n=groups.employers.length,m=groups.others.length;
  if(n){const unopened=groups.employers.every(item=>item.unread===true);const num=`<span class="n">${n}</span>`;
    return unopened?count(n,`${num} from an employer, not opened yet`,`${num} from employers, not opened yet`,`${num} 封雇主来信，还没打开`):count(n,`${num} from an employer`,`${num} from employers`,`${num} 封雇主来信`);}
  if(m)return count(m,`<span class="n">1</span> thing for you`,`<span class="n">${m}</span> things for you`,`<span class="n">${m}</span> 件事要你看`);
  if(!mail.updated_at&&!(mail.items||[]).length)return esc(bridge.loadError?.()?t('Results unavailable','结果暂不可用'):bridge.loading()?t('Getting your mail…','正在读取邮件…'):t('No sort yet','还没有整理过'));
  return esc(t('Nothing needs you','没有要你处理的'));
}
// nothing was read yet: no repository, still loading, or the first read failed
const hollow=()=>!bridge.available()&&!(bridge.getMail()?.items||[]).length;
const changeRows=()=>ledgerRows().filter(row=>row.type==='request'?!dealt.undone(row):row.entries?.length);
function lastChange(){
  const rows=changeRows().filter(row=>row.kind!=='read'),row=rows[0];
  // both mailboxes are cleaned on the same day: the sum, and each part with its own button
  const day=value=>new Date(value).toDateString(),moves=row=>row.entries?.filter(entry=>['archive','trash'].includes(entry.action)).length||0;
  const parts=row?rows.filter(other=>other.type==='run'&&moves(other)&&day(other.at)===day(row.at)):[];
  if(parts.length>1&&parts.includes(row)){
    const sum=parts.reduce((total,part)=>total+moves(part),0);
    return `<p class="past"><span>${esc(t(`${formatDay(row.at)}: ${sum} moved out`,`${formatDay(row.at)}移出了 ${sum} 封`))}</span></p>`+parts.map(part=>changeLine(part,boxName(part.mailbox_address||mailboxLabel(part.mailbox||'primary')))).join('');
  }
  return changeLine(row);
}
function changeLine(row,box=''){
  if(!row)return `<p class="past"><span>${esc(t('No changes yet','还没有改动'))}</span></p>`;
  if(row.type==='request')return `<p class="past latest-change" data-request="${esc(row.id)}"><span>${esc(count(row.items.length,'1 marked done',`${row.items.length} marked done`,`${row.items.length} 封处理完`))}</span>${button(t('Undo','撤销'),'undo-request',`data-id="${esc(row.id)}" data-focus="latest-undo" ${noWrite()?'disabled':''}`)}</p>`;
  const moved=row.entries.filter(entry=>['archive','trash'].includes(entry.action)),n=moved.length||row.entries.length,state=undoStatus(row,review.data.undo.requests);
  const day=box||formatDay(row.at);
  const text=state==='Restored'?t(`${day}: ${n} put back`,`${day}放回了 ${n} 封`):state==='Undo queued'?(box?box+': ':'')+t(`${n} come back at the next sort`,`${n} 封下次整理时放回`):state==='Trash undo expired'?t(`${day}: ${n} moved to Trash, 30 days passed`,`${day} ${n} 封进了垃圾箱，已过 30 天`):moved.length?t(`${day}: ${n} moved out`,box?`${box}：${n} 封`:`${day}移出了 ${n} 封`):t(`${day}: ${n} marked done`,`${day}处理完 ${n} 封`);
  const open=!['Restored','Undo queued','Trash undo expired'].includes(state);
  return `<p class="past latest-change" data-run="${esc(row.id)}"><span>${esc(text)}</span>${open?button(moved.length?t('Put back','放回去'):t('Undo','撤销'),'undo-run',`data-id="${esc(row.id)}" data-focus="latest-undo${box?'-'+esc(row.id):''}" ${noWrite()?'disabled':''}`):''}</p>`;
}

function doneRows(items){
  const words={queued:['Waiting for the next sort','等待下次整理'],uncertain:['Change not confirmed','改动尚未确认']};
  return items.map(item=>`<p class="done-tray"><span>${esc(item.subject)}</span> <small>${esc(t(...(words[requestStatus(mailKey(item))]||['Applied','已生效'])))}</small></p>`).join('');
}
function renderToday(){
  const mail=bridge.getMail()||{items:[]},settings=bridge.getConfig(),boxes=boxesOf(mail);
  if(hollow()){
    const failed=bridge.loadError?.();
    $('today-view').innerHTML=failed?`<div class="notice sort-health" data-state="error" role="alert">${$('loadError').innerHTML}</div>`:bridge.loading()?`<p class="quiet-line" role="status">${esc(t('Getting your mail…','正在读取邮件…'))}</p>`:'';return;
  }
  shelves.delete('live');shelves.delete('out');
  const groups=todayGroups(mail.items||[],{status:item=>requestStatus(mailKey(item))});
  const lead=groups.employers.length?groups.employers:groups.others,also=groups.employers.length?groups.others:[];
  const big=lead.slice(0,3),rest=lead.slice(3),shown=showAll?rest:rest.slice(0,rest.length>6?5:6),hidden=rest.length-shown.length;
  const calm=!lead.length;
  const receipts=[...new Set(groups.receipts.map(item=>senderName(item.from).replace(/^[^\s@]+@/,'')))],away=[...new Set(groups.away.map(item=>senderName(item.from)))];
  const foldButton=(key,label)=>`<button type="button" class="fold" data-command="fold" data-id="${key}" data-focus="fold-${key}" aria-expanded="${fold===key}">${esc(label)}${down}</button>`;
  const folds=[];
  const more=hidden||showAll&&rest.length>6?`<div class="needs-more"><button type="button" class="fold" data-command="show-all" data-show-needs data-focus="show-all" aria-expanded="${showAll}">${esc(showAll?t('Show fewer','收起'):t(`${hidden} more, not opened`,`另外 ${hidden} 封没打开`))}${down}</button></div>`:'';
  if(groups.older.length)folds.push(foldButton('older',t(`${groups.older.length} older, not opened`,`${groups.older.length} 封更早的没打开`)));
  if(groups.read.length)folds.push(foldButton('read',t(`${groups.read.length} opened`,`${groups.read.length} 封已打开`)));
  if(receipts.length)folds.push(foldButton('acks',count(receipts.length,'1 got your application',`${receipts.length} got your application`,`${receipts.length} 家收到了申请`)));
  if(away.length)folds.push(foldButton('away',count(away.length,'1 is away',`${away.length} are away`,`${away.length} 人不在`)));
  if(groups.done.length)folds.push(foldButton('done',t(`${groups.done.length} done`,`${groups.done.length} 封处理完`)));
  const list=items=>`<div class="list">${items.map(item=>renderNeed(item)).join('')}</div>`;
  const names=(values,note='')=>`<div class="names">${values.map(value=>`<span>${esc(value)}${note?`<small>${esc(note)}</small>`:''}</span>`).join('')}</div>`;
  const inside={older:()=>list(groups.older),read:()=>list(groups.read),acks:()=>receipts.length?names(receipts):'',away:()=>away.length?names(away,t('Automatic reply','自动回复')):'',
    done:()=>doneRows(groups.done)}[fold]?.()||'';
  $('today-view').innerHTML=`<div class="today${calm?' calm':''}"><section class="lead" aria-labelledby="needs-title">${healthLine(mail,settings,boxes)}<h1 id="needs-title">${headline(groups,mail)}</h1>
    ${big.length?`<div class="slips">${big.map(item=>renderNeed(item,true)).join('')}</div>`:''}
    ${shown.length?`<div class="list more">${shown.map(item=>renderNeed(item)).join('')}</div>`:''}
    ${more}
    ${also.length?`<div class="also"><h2>${esc(t('Also for you','还有这些'))}</h2>${list(also)}</div>`:''}
    ${folds.length?`<div class="folds">${folds.join('')}</div>`:''}
    ${inside?`<div class="folded">${inside}</div>`:''}</section>
    <aside class="cango" aria-label="${esc(t('What can go','可以清走的'))}">${tray()}${loaded?lastChange():''}${bridge.demo?`<button type="button" class="btn demo-sort" data-command="simulate" data-focus="simulate" ${busy?'disabled':''}>${clock}${esc(t('Run next sort','模拟下次整理'))}</button>`:''}</aside></div>`;
  drawShelves();
}

function runLogURL(){const config=globalThis.cfg?.();return config?.owner&&config?.repo?'https://github.com/'+encodeURIComponent(config.owner)+'/'+encodeURIComponent(config.repo)+'/actions/workflows/mail-sync.yml':'https://github.com/NickkkLian/Mail-Sorter/actions';}

// All mail opens with about two screens of rows; the rest comes on a button. Filters and bulk actions work on all of them.
const LIST_FIRST=30,LIST_STEP=40;
let listLimit=LIST_FIRST,listKey='';
function moreMail(all){
  const from=$('list').querySelectorAll('.mail').length;listLimit=all?Infinity:listLimit+LIST_STEP;renderSorted();
  $('list').querySelectorAll('.mail a.subj')[from]?.focus();
}

function renderSorted(){
  const mail=bridge.getMail()||{items:[]},all=mail.items||[],state=bridge.viewState(),counts={};
  for(const item of all)counts[item.category]=(counts[item.category]||0)+1;
  $('sorted-title').textContent=t('All mail','全部邮件');$('clear-filters').textContent=t('Clear filters','清除筛选');$('q').placeholder=t('Sender or subject','发件人或主题');$('q').setAttribute('aria-label',t('Search mail','搜索邮件'));
  $('mailbox-filter-label').textContent=t('Mailbox','邮箱');
  $('mail-details-toggle').textContent=showMailDetails?t('Hide mail details','收起邮件详情'):t('Show mail details','显示邮件详情');
  $('mail-details-toggle').setAttribute('aria-pressed',String(showMailDetails));
  const boxes=[...new Set(all.map(mailboxOf))];
  $('mailbox-filter').innerHTML=`<option value="all">${esc(t('All mailboxes','全部邮箱'))}</option>`+boxes.map(key=>`<option value="${esc(key)}">${esc(mailboxLabel(key))}</option>`).join('');$('mailbox-filter').value=state.mailboxFilter;
  const chip=(key,label,n)=>`<button type="button" data-filter="${esc(key)}" aria-pressed="${state.filter===key}" data-focus="filter-${esc(key)}">${esc(label)}<span class="n">${n.toLocaleString(locale())}</span></button>`;
  $('filter').setAttribute('aria-label',t('Filter by folder','按文件夹筛选'));$('filter').innerHTML=chip('all',t('All','全部'),all.length)+chip('__action',t('Needs you','需要你处理'),all.filter(item=>item.action&&!requestStatus(mailKey(item))).length)+Object.keys(counts).sort((a,b)=>counts[b]-counts[a]).map(key=>chip(key,bridge.catLabel(key),counts[key])).join('');
  let items=all.filter(item=>state.mailboxFilter==='all'||mailboxOf(item)===state.mailboxFilter);
  if(state.filter==='__action')items=items.filter(item=>item.action&&!requestStatus(mailKey(item)));else if(state.filter!=='all')items=items.filter(item=>item.category===state.filter);
  if(state.query)items=items.filter(item=>(item.subject+' '+item.from).toLowerCase().includes(state.query));
  const key=JSON.stringify([state.filter,state.mailboxFilter,state.query]);if(key!==listKey){listKey=key;listLimit=LIST_FIRST;}
  const shown=items.slice(0,listLimit),left=items.length-shown.length,step=Math.min(left,LIST_STEP);bridge.setShownItems(items);
  const filtered=state.filter!=='all'||state.mailboxFilter!=='all'||Boolean(state.query);
  const since=days=>all.filter(item=>Date.now()-Date.parse(item.date)<days*86400000).length,number=value=>Number(value||0).toLocaleString(locale());
  $('filterRow').hidden=$('filter').hidden=$('sorted-note').hidden=!all.length;
  $('sorted-count').textContent=!all.length?'':filtered?count(all.length,`${items.length} of 1 mail`,`${number(items.length)} of ${number(all.length)} mails`,`${number(all.length)} 封中的 ${number(items.length)} 封`)
    :count(all.length,`1 mail in this list, ${since(1)} in the last 24 hours`,`${number(all.length)} mails in this list, ${since(1)} in the last 24 hours, ${since(7)} in the last 7 days`,`列表里 ${number(all.length)} 封，过去 24 小时 ${since(1)} 封，过去 7 天 ${since(7)} 封`);
  const total=Number(mail.total_classified||0),floor=Boolean(mail.total_is_floor);
  $('sorted-note').textContent=t(`${floor?'At least ':''}${number(total)} sorted in total. The list keeps the newest ${mail.keep_items||300}.`,`${floor?'至少':''}已累计整理 ${number(total)} 封。列表保留最新 ${mail.keep_items||300} 封。`);
  $('clear-filters').hidden=!filtered||!items.length;   // an empty result carries the button itself
  // One request holds at most 150 mails (DealtController), and the button says so.
  const open=toMark(items).length,bulk=$('bulk');bulk.hidden=!filtered||!open;bulk.disabled=noWrite();
  bulk.textContent=open>150?t('Mark the newest 150 done','最新 150 封标记处理完'):count(open,'Mark it done',`Mark these ${open} done`,`这 ${open} 封标记处理完`);
  $('list').innerHTML=shown.length?`<div class="mail-list">${shown.map(item=>{
    const id=mailKey(item),status=requestStatus(id),address=item.mailbox_address||mailboxLabel(mailboxOf(item));
    return `<article class="mail${item.unread===false?' read':''}" data-id="${esc(id)}"><span class="sender" title="${esc(item.from+' · '+formatDay(item.date)+' · '+bridge.catLabel(item.category)+(why(item)?' · '+why(item):''))}">${new Set((bridge.getMail()?.items||[]).map(mailboxOf)).size>1?`<i class="mailbox-dot ${mailboxOf(item)==='secondary'?'secondary':''}" role="img" aria-label="${esc(item.mailbox_address||mailboxLabel(mailboxOf(item)))}" title="${esc(item.mailbox_address||mailboxLabel(mailboxOf(item)))}"></i>`:''}${esc(senderName(item.from))}</span><time>${esc(when(item.date))}</time><a class="subj" href="${esc(gmailLink(item))}" target="_blank" rel="noopener" data-demo-gmail="${bridge.demo}" data-focus="sorted-open-${esc(id)}" title="${esc(bridge.subjectFor(item.subject))}">${esc(bridge.subjectFor(item.subject))}</a><span class="cat sr-only">${esc(bridge.catLabel(item.category))}</span><button type="button" class="btn bare" data-command="done" data-dealt-id="${esc(id)}" data-id="${esc(id)}" data-focus="sorted-done-${esc(id)}" ${noWrite()||status||!/^\d+$/.test(item.gmailId)?'disabled':''}>${esc(status==='queued'?t('Waiting','待生效'):status==='uncertain'?t('Check Changes','查看改动'):status?t('Done','已处理'):t('Done','处理完'))}</button>${showMailDetails?`<p class="entry-details">${esc(mailFacts(item,address))}</p>`:''}</article>`;
  }).join('')}</div>${left?`<div class="list-more">${button(t(`Show ${step} more`,`再显示 ${step} 封`),'list-more','data-focus="list-more"')}${left>step?button(t(`Show all ${number(items.length)}`,`全部 ${number(items.length)} 封`),'list-all','data-focus="list-all"'):''}</div>`:''}`:`<div class="empty"><h2>${esc(all.length?t('No mail matches','没有匹配的邮件'):t('No mail yet','还没有邮件'))}</h2>${filtered?button(t('Clear filters','清除筛选'),'clear'):''}</div>`;
  document.dispatchEvent(new Event('headersort-list'));
}

function renderRules(){
  const config=bridge.getConfig();
  if(!config){$('rules-view').innerHTML=`<h1>${esc(t('Rules','规则'))}</h1><p class="sub">${esc(t('Connect your data repository to see the rules.','连接数据仓库后可查看规则。'))}</p>`;return;}
  const auto=config.approval_mode==='eligible_rules'&&rulesData.some(rule=>config.rules?.[rule.id]?.auto);
  const days=rule=>count(rule.days,'after 1 day',`after ${rule.days} days`,`超过 ${rule.days} 天`);
  const lines=rulesData.map(rule=>{const own=config.rules?.[rule.id]||{},on=own.enabled!==false,extra=[on&&own.action==='trash'?t('to Trash','进垃圾箱'):'',on&&own.auto&&config.approval_mode==='eligible_rules'?t('may move by itself','可自动移出'):''].filter(Boolean).join(' · ');
    return `<div class="ln${on?'':' off'}"><span class="nm">${esc(ruleName(rule.id,bridge.language()))}${extra?`<small>${esc(extra)}</small>`:''}</span><span>${esc(on?days(rule):t('Never listed','不列入'))}</span></div>`;}).join('');
  const protectedList=config.protected||{},senders=[...(protectedList.senders||[]),...(protectedList.domains||[]).map(domain=>'@'+domain)];
  $('rules-view').innerHTML=`<div class="cols"><section><h1>${esc(t('When mail may go','什么时候可以清走'))}</h1><p class="sub">${esc(auto?t('A rule you opted in can move mail by itself after a clean history. The rest wait for your yes on Today.','你开启自动的规则，积累无否决记录后会自行移出；其余的在「今天」等你点头。'):t('It still waits for your yes on Today.','到时列在「今天」，你点头才移出。'))}</p><div class="lines">${lines}</div>
    <div class="go">${button(t('Change the rules','修改规则'),'cleanup-settings','data-focus="rules-edit"')}</div></section>
    <section><h2>${esc(t('Senders that always stay','永远留下的发件人'))}</h2><p class="sub">${esc(t('Also never offered: people you wrote to, and starred mail.','你写过信的人和加星标的邮件也不会列入。'))}</p>
    ${senders.length?`<div class="stays">${senders.map(value=>`<span>${esc(value).replace(/[@.]/g,'<wbr>$&')}</span>`).join('')}</div>`:`<p class="empty">${esc(t('No sender is listed yet.','名单里还没有发件人。'))}</p>`}
    <div class="go">${button(t('Edit the list','编辑名单'),'protected-settings','data-focus="rules-protected"')}</div>${keptSafe()}</section></div>${markReadSection(config)}`;
}

// Names of the groups that are over by themselves; ages and keys come from the runner's own list.
const READ_NAMES={job_alerts:['Job alerts','职位推送'],applications:['Applications received','申请已收到的回执'],payments:['Payments, receipts and statements','付款、收据和对账单'],orders:['Orders and deliveries','订单和物流'],sign_ins:['Sign-ins and linked accounts','登录和账号关联提醒'],codes:['One-time codes','一次性验证码'],events:['Event reminders','活动提醒'],newsletters:['Newsletters and offers','订阅和优惠'],notices:['App notices, new terms, automatic replies','应用通知、条款更新和自动回复'],job:['Other automatic job mail','其他自动发送的求职邮件'],school:['Automatic school mail','自动发送的学校邮件'],travel:['Trips that are over','已结束的行程'],cleanup:['Other mail your rules above cover','符合上面规则的其他邮件']};
const readName=key=>t(...(READ_NAMES[key]||[key,key]));
function readCounts(mode){
  const out={};
  if(mode==='on')for(const run of review.data.journal.runs||[])if(run.kind==='read')for(const entry of run.entries)if(entry.status==='done')out[entry.read_kind]=(out[entry.read_kind]||0)+1;
  if(mode==='count')for(const box of Object.values(bridge.getMail()?.mailboxes||{}))if(box.marked_read?.mode==='count')for(const [key,n] of Object.entries(box.marked_read.kinds))out[key]=(out[key]||0)+n;
  return out;
}
function markReadSection(config){
  const mark=settings(config).mark_read,counts=readCounts(mark.mode),total=Object.values(counts).reduce((a,b)=>a+b,0),off=mark.mode==='off';
  const counted=Object.values(bridge.getMail()?.mailboxes||{}).some(box=>box.marked_read?.mode==='count');
  const status=off?t('Off. Nothing is marked.','已关闭，不会标记任何邮件。'):mark.mode==='count'?(counted?t(`Trial: nothing was changed. ${total} would be marked as read.`,`试算：没有改动任何邮件。有 ${total} 封会标为已读。`):t('Trial: the next sort counts, and changes nothing.','试算：下次整理只计数，不改动邮件。')):count(total,'1 mail marked as read so far.',`${total} mails marked as read so far.`,`至今已将 ${total} 封标为已读。`);
  const lines=READ_KINDS.map(({key,days})=>`<label class="ln${off||!mark.kinds[key]?' off':''}"><span class="nm">${esc(readName(key))}<small>${esc(t(`after ${days} days`,`${days} 天后`)+(counts[key]?' · '+t(`${counts[key]} mails`,`${counts[key]} 封`):''))}</small></span><input type="checkbox" data-read-kind="${key}" data-focus="read-${key}" ${mark.kinds[key]?'checked':''} ${off||noWrite()?'disabled':''}></label>`).join('');
  return `<section class="mark-read"><h2>${esc(t('What is marked as read','哪些会标为已读'))}</h2><p class="sub">${esc(t('Mail in the Primary tab that needs nothing from you any more. It stays in the Inbox and can still be archived on Today. When unsure, it stays unread.','「主要」标签页里不再需要你处理的邮件。邮件留在收件箱，仍可在「今天」归档。拿不准的保持未读。'))}</p>
    <label class="read-mode"><span>${esc(t('Mark as read','标为已读'))}</span><select id="read-mode" data-focus="read-mode" ${noWrite()?'disabled':''}>${[['off',t('Off','关闭')],['count',t('Trial, count only','试算，只计数')],['on',t('On','开启')]].map(([value,label])=>`<option value="${value}" ${mark.mode===value?'selected':''}>${esc(label)}</option>`).join('')}</select></label>
    <p class="read-status" role="status">${esc(status)}</p><div class="lines">${lines}</div></section>`;
}
async function saveMarkRead(change){
  const baseline=bridge.getConfig(),next=settings(structuredClone(baseline));change(next.mark_read);
  const ok=await perform(()=>bridge.saveConfig(next,baseline));if(ok)announce(t(`Saved. It applies ${atSort()}.`,`已保存，${atSort()}生效。`));
}

function howItWorks(){
  const proposal=review.data.proposal,mail=bridge.getMail()||{},last=ledgerRows().find(row=>row.type==='run'),kept=proposal?.kept_back||{},safe=Object.values(kept).reduce((sum,count)=>sum+count,0);
  const steps=[
    [bridge.demo?120:'≤ '+(bridge.getConfig()?.max_per_run||120),t('newest unread headers · no bodies by default','封最新未读邮件头 · 默认不读正文'),'sorted'],
    [bridge.demo?42:mail.items?.length||0,t('in your kept list','封在保留列表中'),'sorted'],
    [proposal?.items.length||0,t('proposed by saved age rules','封符合你保存的清理规则'),'review'],
    [safe,t('left out for safety','封为安全起见保留'),'safe'],
    ['',t('Waits for your yes','等你确认'),'review'],
    [last?.skipped_count||0,t('no longer match on a fresh check','封复核时已不符合条件'),'ledger'],
    ['',t('Archives or moves to Trash, by rule','按规则归档或移入垃圾箱'),'ledger'],
    ['',t('Undo puts mail back · Trash: within 30 days','撤销可放回邮件 · 垃圾箱须在 30 天内'),'ledger']
  ];
  const arrow='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 10h14m-5-5 5 5-5 5"/></svg>';
  return `<details class="how-it-works" id="how-it-works"><summary>${esc(t('How it works','整理过程'))}</summary><div class="pipeline">${steps.map(([count,label,link],i)=>`<a href="#${link==='ledger'?'history-ledger':link}" data-pipeline="${link}"><span><b>${typeof count==='number'?count.toLocaleString(locale()):count}</b><span>${esc(label)}</span></span>${i<steps.length-1?arrow:''}</a>`).join('')}</div><ul class="how-facts"><li><a href="https://github.com/NickkkLian/Mail-Sorter/blob/main/mail/scripts/core.mjs#L90" target="_blank" rel="noopener">${esc(t('A model can suggest a folder or veto a cleanup. It can never approve one.','模型可以建议文件夹或否决清理，不能替你确认清理。'))}</a></li><li><a href="https://github.com/NickkkLian/Mail-Sorter/blob/main/mail/scripts/imap.mjs#L1" target="_blank" rel="noopener">${esc(t('The app has no permanent-delete operation. Gmail permanently deletes Trash after 30 days.','应用没有彻底删除操作。Gmail 会在 30 天后彻底删除垃圾箱邮件。'))}</a></li><li><a href="https://github.com/NickkkLian/Mail-Sorter/blob/main/mail/scripts/core.mjs#L19" target="_blank" rel="noopener">${esc(t('Automatic cleanup needs at least 28 clean review days and your opt-in for each rule.','每条规则都需你主动开启，并积累至少 28 个无否决确认日，才能自动清理。'))}</a></li><li><a href="https://github.com/NickkkLian/Mail-Sorter#offline-checks" target="_blank" rel="noopener">${esc(t('How this is tested · offline checks and deliberate failures','如何测试 · 离线检查与故障测试'))}</a></li></ul></details>`;
}

function renderHistory(){
  const rows=ledgerRows().filter(row=>historyMailbox==='all'||row.mailbox===historyMailbox||row.type==='request'&&row.items.some(item=>mailboxOf(item)===historyMailbox));
  const opened=$('how-it-works')?.open,mail=bridge.getMail()||{items:[]},boxes=boxesOf(mail),spans=boxes.map(key=>historySpan(meterData(mail,key,{demo:bridge.demo}).history)).filter(Boolean),at=mail.updated_at;
  const spanLabel=spans.length?count(Math.max(...spans),'Lines cover 1 day',`Lines cover ${Math.max(...spans)} days`,`曲线为近 ${Math.max(...spans)} 天`):'';
  const stamp=value=>formatDay(value)+', '+formatTime(value);
    $('history-view').innerHTML=`<h1>${esc(t('Your mailboxes','你的邮箱'))}</h1>${spanLabel?`<p class="sub">${esc(spanLabel)}</p>`:''}<div class="meters">${boxes.map(mailbox=>renderMeter(mail,mailbox)).join('')}${incomingMeter(mail.items||[])}</div>
    <div class="logs"><section class="log"><div class="history-toolbar"><h2>${esc(t('What was moved','移动记录'))}</h2><label><span class="sr-only">${esc(t('Mailbox','邮箱'))}</span><select id="history-mailbox"><option value="all">${esc(t('All mailboxes','全部邮箱'))}</option>${['primary','secondary'].filter(key=>(mail.items||[]).some(item=>mailboxOf(item)===key)).map(key=>`<option value="${key}">${esc(mailboxLabel(key))}</option>`).join('')}</select></label>${review.data.proposal?.items.length?button(t('Review the current list','查看当前清单'),'review','data-focus="review-history"'):''}</div>
    <div id="history-ledger" class="ledger history-ledger">${rows.slice(0,historyLimit).map(row=>renderLedgerRow(row)).join('')||`<p class="empty">${esc(t('Your first sort will appear here.','第一次整理后，记录会出现在这里。'))}</p>`}</div>${rows.length>historyLimit?button(t('Older','更早的记录'),'older'):''}</section>
    <aside class="side"><h2>${esc(t('Sorting','整理'))}</h2><dl><dt>${esc(t('Last','上次'))}</dt><dd>${esc(at?stamp(at):t('No sort recorded','还没有整理记录'))}</dd><dt>${esc(t('Next','下次'))}</dt><dd>${esc(config().enabled===false?t('Sorting is off','整理已关闭'):next()?t('about '+stamp(next()),'约 '+stamp(next())):t('Time unavailable','时间暂不可用'))}</dd></dl>
    <p class="sub">${esc(t('Scheduled times are approximate. GitHub can start a sort hours later.','计划时间仅供参考，GitHub 有时会晚几小时才开始整理。'))}</p>
    <div class="actions"><button type="button" class="btn" data-act="loadAll">${esc(t('Load the newest list','载入最新名单'))}</button><a class="btn" href="${esc(runLogURL())}" target="_blank" rel="noopener">${esc(t('Open the run log','打开运行记录'))}</a></div>
    ${howItWorks()}<details class="history-safety"><summary>${esc(t('Kept safe','已保护'))}</summary>${keptSafe()}</details></aside></div>`;
  $('history-mailbox').value=historyMailbox;if(opened!==undefined)$('how-it-works').open=opened;
}

function render(){
  preserveFocus(()=>{
    if(bridge.demo){let badge=$('phone-demo');if(!badge){badge=document.createElement('span');badge.id='phone-demo';badge.className='phone-demo';$('app-save-status').append(badge);}badge.textContent=t('Demo · fictional mail','演示 · 虚构邮件');}
    for(const name of ['today','sorted','rules','history'])$(name+'-view').hidden=name!==place;
    if(hollow()){for(const name of ['sorted','rules','history'])$(name+'-view').hidden=true;if(bridge.loading()&&!bridge.loadError?.()){$('today-view').hidden=false;renderToday();}}
    for(const tab of document.querySelectorAll('[data-place]')){tab.textContent=({today:t('Today','今天'),sorted:t('All mail','全部邮件'),rules:t('Rules','规则'),history:t('Changes','改动')})[tab.dataset.place];if(tab.dataset.place===place)tab.setAttribute('aria-current','page');else tab.removeAttribute('aria-current');}
    $('places').setAttribute('aria-label',t('Places','页面'));
    document.querySelector('.topbar .gh').hidden=true;
    $('refresh').hidden=true;
    document.querySelector('.topbar .gh').setAttribute('aria-label',t('Source','源码'));
    document.querySelector('.topbar .gh').title=t('Source','源码');
    if(place==='today')renderToday();
    renderSorted();
    if(place==='rules')renderRules();
    if(place==='history')renderHistory();
  });
}

let sheetMailbox='all';
const approvedKeys=()=>optimisticApproval||new Set(review.queued?review.data.approval?.selected:[]);
const offered={today:new Set(),sheet:new Set()};   // the mails counted on each approve button; an approval never covers more than these
function allSheetItems(){const sent=approvedKeys();return (review.data.proposal?.items||[]).filter(item=>!sent.has(mailKey(item)));}
function sheetItems(){return allSheetItems().filter(item=>sheetMailbox==='all'||mailboxOf(item)===sheetMailbox);}
function openSheet(button,mailbox='all'){
  opener=button||document.activeElement;openerKey=opener?.dataset?.focus||(place==='history'?'review-history':'review-all');sheetMailbox=mailbox;clearTimeout(closingTimer);renderSheet();
  const sheet=$('cleanup-sheet');if(!sheet.open)sheet.showModal();drawShelves();requestAnimationFrame(()=>sheet.classList.add('shown'));
  sheet.querySelector('button')?.focus();
}
function closeSheet(){
  const sheet=$('cleanup-sheet');render();sheet.classList.remove('shown');clearTimeout(closingTimer);   // Today counts the new ticks
  closingTimer=setTimeout(()=>{sheet.close();const target=opener?.isConnected&&opener.checkVisibility()?opener:[...document.querySelectorAll('[data-focus]')].find(node=>node.dataset.focus===openerKey)||document.querySelector('[data-place=today]');target?.focus({preventScroll:true});},matchMedia('(prefers-reduced-motion: reduce)').matches?0:220);
}
// Three fixed columns: opening a sender moves only the ones below it.
const inColumns=(rows,draw)=>{const size=Math.ceil(rows.length/3);return [0,1,2].map(i=>rows.slice(i*size,(i+1)*size)).filter(part=>part.length).map(part=>`<div>${part.map(draw).join('')}</div>`).join('');};
function renderSheet(){
  preserveFocus(()=>{
    const items=sheetItems(),proposal=review.data.proposal,groups=groupSenders(items,{byRule:true}),state=!loaded?'loading':!proposal?'none':review.policyChanged?'policy':review.consumed?'consumed':!items.length?review.queued?'approved':'empty':'waiting';
    const messages={policy:freshListCopy(),loading:t('Getting the latest list…','正在获取最新清单…'),none:t(stop(`No list yet. The next sort prepares one, about ${sortTime()}`),`还没有清单。下次整理时会准备，计划约 ${sortTime()}。`),consumed:t('This list was carried out. See Changes for the result and Undo.','这份清单已经执行，可到「改动」查看结果或撤销。'),approved:t(stop(`Approved. Waiting for ${sortTime()}`),`已确认，等待 ${sortTime()} 整理。`),empty:t('The last sort found nothing old to clean up.','上次整理没有找到需要清理的过期邮件。')};
    const boxes=[...new Set(allSheetItems().map(mailboxOf))],picked=items.filter(item=>review.selected.has(mailKey(item))),chosen=picked.length,at=next()?formatTime(next()):'';
    offered.sheet=new Set(picked.map(mailKey));
    const segment=boxes.length>1?`<div class="seg" role="group" aria-label="${esc(t('Mailbox','邮箱'))}">${['all',...boxes].map(key=>`<button type="button" data-command="sheet-box" data-id="${esc(key)}" data-focus="box-${esc(key)}" aria-pressed="${sheetMailbox===key}">${esc(key==='all'?t('Both','两个都看'):boxName(mailboxLabel(key)))}${key==='all'?'':` <b>${allSheetItems().filter(item=>mailboxOf(item)===key).length}</b>`}</button>`).join('')}</div>`:'';
    const title=items.length&&state==='waiting'?count(items.length,'1 can go',`${items.length} can go`,`${items.length} 封可以清走`):t('Cleanup review','查看清理清单');
    const move=chosen?(at?count(chosen,`Move 1 out at ${at}`,`Move ${chosen} out at ${at}`,`${at} 移出 ${chosen} 封`):count(chosen,'Move 1 out',`Move ${chosen} out`,`移出 ${chosen} 封`)):t('None chosen','没有选中');
    shelves.set('sheet',state==='waiting'?items:[]);
    $('cleanup-panel').innerHTML=`<header class="review-head"><button type="button" class="backto" data-command="close-sheet" aria-label="${esc(t('Close review','关闭清单'))}" data-focus="close-sheet">${back}${esc(t('Today','今天'))}</button><div class="bar"><h2 id="review-title">${esc(title)}</h2>${segment}</div><p class="review-impact">${esc(items[0]&&boxes.length<2&&items[0].mailbox_address?items[0].mailbox_address+' · ':'')}${esc(conciseImpact(items,review.selected))}</p></header>
      <div class="review-body">${state==='waiting'?'<div class="shelf" data-shelf="sheet"></div>':''}${safetyInfo(items,review.selected,'sheet')}<p class="review-status" role="status">${esc(error)}</p>${state==='waiting'?Object.entries(Object.groupBy(groups,group=>group.rule)).map(([rule,ruleGroups])=>`<fieldset class="review-rule"><legend><label class="check-label"><input type="checkbox" data-rule="${rule}" data-focus="rule-${rule}" ${busy?'disabled':''}>${esc(ruleName(rule,bridge.language()))} · ${ruleGroups.reduce((sum,group)=>sum+group.items.length,0)}</label></legend><div class="senders">${inColumns(ruleGroups,group=>{
        const n=group.items.filter(item=>review.selected.has(mailKey(item))).length,open=expanded.has(group.key);
        return `<div class="sender-group${n?'':' off'}" data-group="${esc(group.key)}"><div class="sender-row"><input type="checkbox" class="sender-select" data-sender="${esc(group.key)}" data-focus="sender-${esc(group.key)}" aria-label="${esc(t('Select mail from ','选择来自 ')+group.name)}" ${busy?'disabled':''}><button type="button" class="sender-expand" data-command="expand-sender" data-id="${esc(group.key)}" data-focus="expand-${esc(group.key)}" aria-expanded="${open}"><b class="${n!==group.items.length?'selected-count':''}">${n===group.items.length?n:n+' / '+group.items.length}</b><strong>${esc(group.name)}</strong>${chevron}</button></div>${open?`<p class="sender-address">${esc(senderAddress(group.from))} · ${esc(mailboxLabel(group.mailbox))}</p>${group.items.map(item=>`<div class="review-item"><input type="checkbox" id="review-${esc(mailKey(item))}" data-item="${esc(mailKey(item))}" data-focus="item-${esc(mailKey(item))}" ${review.selected.has(mailKey(item))?'checked':''}><label for="review-${esc(mailKey(item))}">${esc(item.subject)}</label><small>${esc(formatDay(item.date))} · ${item.ends?esc(t('Over since '+formatDay(item.ends+'T12:00:00'),formatDay(item.ends+'T12:00:00')+' 已结束'))+' · ':''}${esc(typeof item.primary!=='boolean'?t('Tab unknown','标签页未知'):item.primary?t('Primary','主要'):t('Other tab','其他标签页'))} · ${esc(typeof item.unread!=='boolean'?t('Read status unknown','已读状态未知'):item.unread?t('Unread','未读'):t('Read','已读'))}</small></div>`).join('')}<div class="actions sender-actions"><button type="button" class="btn" data-command="move-sender" data-id="${esc(group.key)}" data-focus="move-${esc(group.key)}" ${noWrite()||!n?'disabled':''}>${esc(count(n,'Move only this one out',`Move only these ${n} out`,`只移出这 ${n} 封`))}</button></div>`:''}${open||n<group.items.length?`<button type="button" class="btn bare protect-sender" data-command="protect" data-id="${esc(group.key)}" title="${esc(t('Never propose mail from '+group.name+' again','以后不再提议清理 '+group.name+' 的邮件'))}" ${busy?'disabled':''}>${lock}${esc(t('Always keep','以后都留下'))}</button>`:''}</div>`;
      })}</div></fieldset>`).join(''):`<p class="quiet-line">${esc(messages[state]||'')}</p>`}</div>
      <footer class="review-footer"><div class="actions">${state==='waiting'?`<button type="button" class="btn primary" data-command="approve" data-focus="sheet-approve" ${noWrite()||!chosen?'disabled':''}>${esc(move)}</button>`:''}${button(t('Refresh the list','刷新清单'),'reload-review')}${button(t('Change cleanup rules','修改清理规则'),'cleanup-settings')}</div>${config().enabled===false?`<p class="review-status">${esc(t('Sorting is off. Turn it on in Settings before approving.','整理已关闭，请在设置中开启后再确认。'))}</p>`:''}</footer>`;
    if(state==='policy'){
      for(const impact of $('cleanup-panel').querySelectorAll('.review-impact'))impact.textContent=t('Waiting for a fresh list','等待新清单');
      const approve=document.createElement('button');approve.type='button';approve.className='btn primary';approve.disabled=true;approve.textContent=t('Approve after the fresh list arrives','新清单出来后才能确认');
      $('cleanup-panel').querySelector('.review-footer .actions').prepend(approve);
    }
    for(const group of groups){const input=[...document.querySelectorAll('[data-sender]')].find(node=>node.dataset.sender===group.key);if(input){const n=group.items.filter(item=>review.selected.has(mailKey(item))).length;input.checked=n===group.items.length;input.indeterminate=n>0&&n<group.items.length;}}
    for(const input of document.querySelectorAll('[data-rule]')){const ruleItems=items.filter(item=>item.rule===input.dataset.rule),n=ruleItems.filter(item=>review.selected.has(mailKey(item))).length;input.checked=n===ruleItems.length;input.indeterminate=n>0&&n<ruleItems.length;}
    drawShelves();
  });
}
function openSettingsAt(id){
  if($('cleanup-sheet').open)closeSheet();
  setTimeout(()=>{bridge.showSettings();setTimeout(()=>{const section=$(id);if(section){section.open=true;section.scrollIntoView();}},0);},230);
}

document.addEventListener('click',async event=>{
  const tab=event.target.closest('[data-place]');if(tab){setPlace(tab.dataset.place);return;}
  const fakeMail=event.target.closest('[data-demo-gmail=true]');if(fakeMail){event.preventDefault();announce(t('This email is fictional. In your connected mailbox, it opens directly in Gmail.','这是虚构邮件。连接你自己的邮箱后，会直接在 Gmail 打开。'));return;}
  const pipeline=event.target.closest('[data-pipeline]');if(pipeline){event.preventDefault();if(pipeline.dataset.pipeline==='sorted')setPlace('sorted');else if(pipeline.dataset.pipeline==='review')openSheet(pipeline);else if(pipeline.dataset.pipeline==='safe'){setPlace('history');document.querySelector('.history-safety').open=true;document.querySelector('.history-safety')?.scrollIntoView({block:'center'});}else $('history-ledger')?.scrollIntoView();return;}
  const control=event.target.closest('[data-command]');if(!control||control.disabled)return;
  const command=control.dataset.command,id=control.dataset.id;
  if(command==='done')return mark((bridge.getMail()?.items||[]).filter(item=>mailKey(item)===id));
  if(command==='bulk')return mark(bridge.shownItems().filter(item=>!requestStatus(mailKey(item))));
  if(command==='show-all'){showAll=!showAll;render();}
  if(command==='fold'){fold=fold===id?'':id;render();}
  if(command==='sheet-box'){sheetMailbox=id;renderSheet();}
  if(command==='protected-settings')openSettingsAt('settings-protected');
  if(command==='clear')bridge.clearFilters();
  if(command==='mail-details'){showMailDetails=!showMailDetails;renderSorted();}
  if(command==='history')setPlace('history');
  if(command==='how'){if($('cleanup-sheet').open)closeSheet();setPlace('history');$('how-it-works').open=true;$('how-it-works').scrollIntoView();}
  if(command==='older'){historyLimit+=30;renderHistory();}
  if(command==='list-more'||command==='list-all')moreMail(command==='list-all');
  if(command==='settings')bridge.showSettings();
  if(command==='review')openSheet(control,control.dataset.mailbox||'all');
  if(command==='close-sheet')closeSheet();
  if(command==='reload-review'){await load();if($('cleanup-sheet').open)renderSheet();}
  if(command==='approve-mailbox')await approve(control.dataset.mailbox,offered.today);
  if(command==='move-sender'){const group=groupSenders(sheetItems(),{byRule:true}).find(group=>group.key===id);if(group)await approve(group.mailbox,new Set(group.items.map(mailKey).filter(key=>offered.sheet.has(key))));}
  if(command==='approve')await approve(sheetMailbox,offered.sheet);
  if(command==='undo-approval')await undoApproval();
  if(command==='undo-request')await undoRequest(dealt.requests.find(request=>request.id===id));
  if(command==='undo-run')await undoRun(id);
  if(command==='undo-kind')await undoRun(id,control.dataset.kind);
  if(command==='expand-sender'){if(expanded.has(id))expanded.delete(id);else expanded.add(id);renderSheet();}
  if(command==='protect'){
    const group=groupSenders(sheetItems(),{byRule:true}).find(group=>group.key===id);
    const ok=await perform(async()=>{await review.protect(group.from);for(const item of review.data.proposal.items)if(senderAddress(item.from)===senderAddress(group.from))review.setItem(mailKey(item),false);});
    if(ok){announce(t('Sender protected. ','已保护这位发件人。')+freshListCopy());renderSheet();}
  }
  if(command==='cleanup-settings')openSettingsAt('settings-cleanup');
  if(command==='simulate'&&runner){const ok=await perform(()=>runner.run());if(ok)announce(t('Sort complete. The report shows what changed.','模拟整理完成，报告已更新。'));}
});

document.addEventListener('change',event=>{
  if(event.target.id==='read-mode'){const mode=event.target.value;saveMarkRead(mark=>{mark.mode=mode;});return;}
  if(event.target.matches('[data-read-kind]')){const {readKind}=event.target.dataset,on=event.target.checked;saveMarkRead(mark=>{mark.kinds[readKind]=on;});return;}
  if(event.target.id==='history-mailbox'){historyMailbox=event.target.value;historyLimit=30;renderHistory();return;}
  if(event.target.matches('[data-item]'))review.setItem(event.target.dataset.item,event.target.checked);
  if(event.target.matches('[data-rule]'))for(const item of sheetItems().filter(item=>item.rule===event.target.dataset.rule))review.setItem(mailKey(item),event.target.checked);
  if(event.target.matches('[data-sender]')){const group=groupSenders(sheetItems(),{byRule:true}).find(group=>group.key===event.target.dataset.sender);for(const item of group.items)review.setItem(mailKey(item),event.target.checked);}
  if(event.target.closest('#cleanup-panel')&&event.target.matches('input'))renderSheet();
});
$('cleanup-sheet').addEventListener('cancel',event=>{event.preventDefault();closeSheet();});
$('cleanup-sheet').addEventListener('keydown',event=>{
  if((event.metaKey||event.ctrlKey)&&event.key==='Enter'){event.preventDefault();const button=$('cleanup-panel').querySelector('[data-command=approve]');if(button&&!button.disabled)button.click();return;}
  const rows=[...document.querySelectorAll('.sender-expand')],row=event.target.closest('.sender-group'),index=rows.findIndex(button=>button.closest('.sender-group')===row);
  if(['ArrowDown','ArrowUp'].includes(event.key)&&rows.length){event.preventDefault();rows[(index+(event.key==='ArrowDown'?1:-1)+rows.length)%rows.length].focus();}
  if(event.key===' '&&event.target.matches('.sender-expand')){event.preventDefault();row.querySelector('[data-sender]').click();}
  if(event.key==='Tab'){
    const controls=[...$('cleanup-sheet').querySelectorAll('button,a[href],input,select,textarea,summary,[tabindex="0"]')].filter(node=>!node.disabled&&node.checkVisibility()),first=controls[0],last=controls.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  }
});

document.addEventListener('keydown',event=>{
  if(!globalThis.Appearance?.shortcutsOn()||event.metaKey||event.ctrlKey||event.altKey||event.target.closest('input,textarea,select,[contenteditable=true],dialog[open]'))return;
  const key=event.key.toLowerCase();
  if(goPrefix){goPrefix=false;const destination={t:'today',s:'sorted',r:'rules',h:'history'}[key];if(destination){event.preventDefault();setPlace(destination,{focus:true});}return;}
  if(key==='g'){goPrefix=true;setTimeout(()=>goPrefix=false,1000);return;}
  if(key==='/'){event.preventDefault();setPlace('sorted');$('q').focus();return;}
  if(key==='z'&&lastUndo){event.preventDefault();lastUndo();return;}
  if(key==='?'){event.preventDefault();announce(t('j / k · move through mail. o / Enter · open Gmail. e · done. z · undo. / · search. g then t / s / r / h · Today / All mail / Rules / Changes.','j / k 移动，o 或回车在 Gmail 打开，e 处理完，z 撤销，/ 搜索，g 后按 t / s / r / h 切换今天、全部邮件、规则、改动。'));return;}
  const entries=[...document.querySelectorAll(place==='today'?'.need-entry':place==='sorted'?'.mail':'.no-shortcuts')],current=document.activeElement.closest('.need-entry,.mail'),index=entries.indexOf(current);
  if((key==='j'||key==='k')&&entries.length){event.preventDefault();const target=entries[(index+(key==='j'?1:-1)+entries.length)%entries.length];target.querySelector('summary,a')?.focus();}
  if(key==='o'&&current){event.preventDefault();current.querySelector('a')?.click();}
  if(key==='e'&&current){event.preventDefault();current.querySelector('[data-command=done]')?.click();}
});

document.addEventListener('toggle',event=>{const entry=event.target;if(entry.classList?.contains('need-entry'))openMail[entry.open?'add':'delete'](entry.dataset.id);},true);
installMailSettings(bridge);
globalThis.Mailroom={render,renderSorted,setPlace,openSheet,closeSheet,review,dealt,runner,load};
const languageIcon=()=>{const node=$('suite-language-toggle');if(node&&!node.querySelector('svg'))node.innerHTML=translate;};
new MutationObserver(languageIcon).observe(document.querySelector('header.topbar'),{subtree:true,childList:true});languageIcon();
let resizeTimer=null;addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(drawShelves,120);});
bridge.subscribe(load);render();if(bridge.demo){await runner.ready;await bridge.localWrite('demo-initial-state',()=>{});}await load();
