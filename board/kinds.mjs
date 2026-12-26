// What a listed mail is to the reader, from the fields the digest already carries (category, sender, subject).
// Pure: no model call and nothing stored. It only decides where Today shows a mail. When unsure, a mail that was
// flagged for action stays "need", so nothing that needs a person is folded away.
const AWAY=/^\s*(?:(?:re|fwd?|回复|答复)\s*[:：]\s*)*(?:automatic reply|auto[- ]?reply|autoreply|auto\s*:|out of (?:the )?office|自动回复|自動回覆|自动答复)/i;
const ALERT_FROM=/job[-._]?alerts?|jobs?[-._]?notifications?|jobs-noreply|jobs-listings/i;
const ALERT_SUBJECT=/\bjob alerts?\b|\bnew jobs\b|\bjobs (?:for you|you may|matching)\b|\byou may be a fit\b|职位推荐|职位推送|新职位/i;
// Hiring systems write on behalf of an employer, whatever folder the mail was sorted into.
const HIRING=/@(?:[\w-]+\.)*(?:greenhouse(?:-mail)?\.io|lever\.co|ashbyhq\.com|workablemail\.com|bamboohr\.com|smartrecruiters\.com|myworkday\.com|applytojob\.com|teamtailor-mail\.com|icims\.com|successfactors\.com|jobvite\.com|recruitee\.com)\b/i;
const RECEIPT=/\bthank(?:s| you)\b[^.|!?]{0,30}?\b(?:for )?(?:applying|your application|submitting your (?:application|resume))\b|\b(?:we(?:'|’)?ve|we have|we) received your (?:application|resume|cv)\b|\byour application (?:has been|was) (?:received|submitted|sent)\b|\bapplication (?:has been )?(?:received|submitted|success(?:ful)?\b(?! candidate))|\bkeep track of your application\b|已收到(?:您|你)的(?:申请|简历|投递)|(?:申请|简历)(?:已收到|已提交|已送达|投递成功)|投递成功|感谢(?:您|你)的?(?:申请|投递)/i;
// A social network's own notices talk about "next steps" in other people's posts.
const SOCIAL=/(?:updates|notifications|news|newsletters?|editors)[-._]?(?:no-?reply)?@(?:[\w-]+\.)*linkedin\.com\b/i;
// Somebody else's post that mentions next steps or interviews is not a letter to the reader.
const SHARED_POST=/\b(?:view|see) [^|]{0,60}\bpost\b/i;
// Words that mean somebody answered. They win over a receipt ("thank you for applying: book your interview").
const ANSWER=/\binterview|\bassessment|\bnext steps?\b|\baction (?:required|needed|to complete)\b|\bactions to complete\b|\bunfortunately\b|\bjob offer\b|\boffer letter\b|\bshortlist|\binternship update\b|\bupdate[^|]{0,30}\b(?:application|candidacy|candidature)\b|\b(?:your|the) [^|]{0,60}\bapplication\b[^|]{0,40}\b(?:update|status)\b|\bapplication (?:update|status)\b|\binterest in (?:the|our) [^|]{0,60}\b(?:position|role)\b|^your [^|]{0,30}application\b(?![^|]{0,20}\b(?:received|submitted|sent)\b)|面试|笔试|测评|录用|(?:申请|应聘|投递)(?:进展|状态|结果|更新)/i;
const REPLY=/^\s*(?:re|回复|回覆|答复)\s*[:：]/i;
const WORK_WORDS=/\b(?:job bank|position|role|application|resume|intern(?:ship)?|coordinator|analyst|assistant|developer|engineer|accountant|specialist|associate|clerk|inquiry|hiring)\b|岗位|职位|实习|应聘|申请|简历|招聘/i;

export function mailKind(item={}){
  const subject=String(item.subject||''),from=String(item.from||'');
  const other=item.action?'need':'rest';
  if(AWAY.test(subject))return 'away';
  const hiring=HIRING.test(from),work=hiring||item.category==='job'||item.category==='people';
  if(!work||SOCIAL.test(from)||SHARED_POST.test(subject))return other;
  if(ALERT_FROM.test(from)||ALERT_SUBJECT.test(subject))return item.action?'need':'alert';
  if(ANSWER.test(subject)||REPLY.test(subject)&&WORK_WORDS.test(subject))return RECEIPT.test(subject)&&!/interview|assessment|next step|action|unfortunately|面试|笔试|测评/i.test(subject)?'receipt':'employer';
  if(RECEIPT.test(subject))return 'receipt';
  // Job mail that the sorter itself flagged for action is an employer asking for something.
  if(item.action&&item.category==='job')return 'employer';
  return other;
}

// Today's groups. `status(item)` is the Done state (null when open); `now` in ms.
export function todayGroups(items,{status=()=>null,now=Date.now(),freshDays=14}={}){
  const out={employers:[],others:[],older:[],read:[],receipts:[],away:[],done:[]};
  const fresh=item=>!(now-Date.parse(item.date)>freshDays*86400000);
  for(const item of [...items].sort((a,b)=>String(b.date).localeCompare(String(a.date)))){
    const kind=mailKind(item);
    if(status(item)){if(item.action||kind==='employer')out.done.push(item);continue;}
    if(kind==='receipt')out.receipts.push(item);
    else if(kind==='away')out.away.push(item);
    else if(kind==='employer'||kind==='need'){
      if(item.unread===false)out.read.push(item);
      else if(!fresh(item))out.older.push(item);
      else out[kind==='employer'?'employers':'others'].push(item);
    }
  }
  return out;
}
