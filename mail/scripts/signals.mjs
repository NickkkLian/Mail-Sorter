import {eventEnd} from './event-end.mjs';
// What a sender and subject say about a mail. Shared by the runner and the board. Pure: no model, nothing stored.
export const AWAY=/^\s*(?:(?:re|fwd?|回复|答复)\s*[:：]\s*)*(?:automatic reply|auto[- ]?reply|autoreply|auto\s*:|out of (?:the )?office|自动回复|自動回覆|自动答复)/i;
export const ALERT_FROM=/job[-._]?alerts?|jobs?[-._]?notifications?|jobs-noreply|jobs-listings/i;
export const ALERT_SUBJECT=/\bjob alerts?\b|\bnew jobs\b|\bjobs (?:for you|you may|matching)\b|\byou may be a fit\b|职位推荐|职位推送|新职位/i;
// Hiring systems write on behalf of an employer, whatever folder the mail was sorted into.
export const HIRING=/@(?:[\w-]+\.)*(?:greenhouse(?:-mail)?\.io|lever\.co|ashbyhq\.com|workablemail\.com|bamboohr\.com|smartrecruiters\.com|myworkday\.com|applytojob\.com|teamtailor-mail\.com|icims\.com|successfactors\.com|jobvite\.com|recruitee\.com)\b/i;
// "Your application for <position> was received" is a receipt only without another message in between.
export const RECEIPT=/\bthank(?:s| you)\b[^.|!?]{0,30}?\b(?:for )?(?:applying|your application|submitting your (?:application|resume))\b|\b(?:we(?:'|’)?ve|we have|we) received your (?:application|resume|cv)\b|\byour application (?:has been|was) (?:received|submitted|sent)\b|\byour application (?:for|to)\b(?:(?!offer|interview|invit|assessment)[^.|!?:;]){0,80}? (?:has been|was) received\b|\bapplication (?:has been )?(?:received|submitted|success(?:ful)?\b(?! candidate))|\bkeep track of your application\b|已收到(?:您|你)的(?:申请|简历|投递)|(?:申请|简历)(?:已收到|已提交|已送达|投递成功)|投递成功|感谢(?:您|你)的?(?:申请|投递)/i;
// A receipt that also brings an offer, an interview, an invitation or an assessment is not only a receipt.
export const MORE=/\b(?:offers?|interviews?|invit\w*|assessments?|congratulat\w*)\b|录用/i;
export const REPLY=/^\s*(?:re|回复|回覆|答复)\s*[:：]/i;
const DAY=86400000;
// The groups that are over by themselves. `days` counts from arrival; the page shows this list with a switch each.
export const READ_KINDS=[
  {key:'job_alerts',days:7},{key:'applications',days:14},{key:'payments',days:14},{key:'orders',days:14},
  {key:'sign_ins',days:7},{key:'codes',days:3},{key:'events',days:7},{key:'newsletters',days:14},
  {key:'notices',days:14},{key:'job',days:30},{key:'school',days:30},{key:'travel',days:3},{key:'cleanup',days:7}
];
export const READ_KIND_KEYS=READ_KINDS.map(k=>k.key);
// Something may still be open. These words win over every group; a doubtful hit only leaves a mail unread.
const OPEN=/\baction (?:is )?(?:required|needed|to complete)\b|\bactions to complete\b|\b(?:is|are|now|response|reply|signature|payment|verification|approval) (?:still )?(?:required|needed|requested)\b|\bdeadline\b|\b(?:over|past |payment |amount |balance |is |now |rent |fees? )due\b|\bdue (?:date|on|by|soon|today|tomorrow|in)\b|\b(?:your )?(?:new )?bill\b|\bexpir(?:es?|ing|ed|y|ation)\b|\brenew(?:s|al)?\b|\b(?:fail(?:ed|ure)?|declin(?:ed|e)|unsuccessful|bounced|reject(?:ed|ion)|returned|disput|chargeback|unpaid|overdraft|insufficient)\b|\b(?:unable|couldn(?:'|’)?t|could not|cannot|can(?:'|’)t) (?:to )?(?:process|complete|charge|verify|deliver|confirm)|\bproblem\b|\bissue with\b|\bon hold\b|\b(?:suspend|deactivat|restrict|locked|will be (?:deleted|closed|removed|cancel))|\bplease (?!note\b|do not reply)\w+|\b(?:confirm|verify|complete|finish|update|sign|submit|provide|upload|activate) (?:your|the|this)\b|\bincomplete\b|\bmissing\b|\brespond\b|\brsvp\b|\binterview|\bassessment\b|\bnext steps?\b|\bfollow(?:ing)?[- ]?up\b|\bjob offer\b|\boffer (?:letter|of employment)\b|\bshortlist|\binvit(?:e|ed|ation) to\b|\bpending\b|\bcall for\b|\bschedule (?:a|your)\b|\bavailability\b|\bappointment\b|\b(?:new )?messages? from\b|\bquestions? (?:about|regarding|for you)\b|\bimmigration\b|\bvisa (?:application|status)\b|\b(?:work|study) permit\b|\btax\b|\bT4\b|\brecovery codes?\b|\bidentity\b|需要|请(?!勿)|逾期|到期|截止|失败|未通过|补充|面试|笔试|测评|续费|欠费/i;
const INCIDENT=/suspicious|unauthori[sz]ed|unusual|unknown|unrecogni[sz]ed|compromis|breach|vulnerab|was this you|blocked|review this|critical|可疑|泄露|异常/i;
const ACCOUNT_SECURITY=/security alert|安全提醒|安全警报/i;
const GOVERNMENT=/@(?:[\w-]+\.)*(?:gc\.ca|canada\.ca|gov(?:\.[a-z]{2,3}|\.[a-z]{2}\.ca)?)(?:>|$)/i;
// An address no person answers from, and a shared one (info@, careers@) where a person might.
export const ROBOT=/no[-._]?reply|do[-._]?not[-._]?reply|pas-de-reponse|notification|alerts?[-._@]|automated|auto-?reply|mailer-daemon|(?:^|[-._+])(?:notify|auto|confirm|receipts?|invoice|billing|orders?|shipment|shipping|tracking|news|newsletters?|digest|system|systemmessage|calendar|statements?|payments|editors|marketing|invite|reminders?)(?=[-._+@\d])|@(?:[\w-]+\.)*(?:calendar|reminder|event|notifications?|notice|workflow)\.[\w-]+\.\w+/i;
const SHARED=/(?:^|[-._+])(?:info|support|hello|team|careers?|jobs?|recruiting|recruitment|hiring|talent|hr|accounts?|updates?|growth|messages|feedback|service|security|verify|events?|admin)(?=[-._+@\d])/i;
const NEWSLETTER_FROM=/newsletters?|e-?news\b|(?:^|[-._])(?:editors|digest)(?=[-._@])/i;
const EVENT_FROM=/@(?:[\w-]+\.)*(?:luma(?:-mail)?\.com|lu\.ma|eventbrite\.\w+|zoom\.us|meetup\.com|showpass\.com|ticketmaster\.\w+|feverup\.com)\b|zoomevents/i;
const EVENT=/\b(?:is )?(?:starting|starts) (?:tomorrow|today|now|soon|in \d+)|\blive now\b|\btomorrow\b|\bhours? left\b|^\W*(?:final |last )?reminder\b|\bthank(?:s| you) for (?:attending|coming|joining)\b|\benjoyed your visit\b|即将开始|明天/i;
const SIGN_IN=/\bnew (?:sign.?in|login|log.?in|device)\b|\ba new device logged in\b|\bsigned in (?:on|from|to)\b|\bnew login from\b|\b(?:sign.?in|login) (?:detected|notification)\b|新(?:的)?登录|\byou shared some .{0,30}account data\b|\baccounts? (?:are|is|has been|have been) (?:now )?linked\b|\bpasskey (?:was )?added\b|\b2-step verification turned on\b|\baccess token has been (?:added|regenerated)\b|\boauth application has been added\b|\b(?:payment method|visa|mastercard) was added\b|\byour (?:account|info) (?:has been|was) (?:successfully )?verified\b/i;
const CODE=/\bverification code\b|\bone.time (?:code|password|passcode)\b|\b(?:security|login|sign.?in|access) code\b|\bcode is\b|验证码/i;
const PAYMENT=/\breceipts?\b|\binvoice\b.*\bpaid\b|\bpayment (?:was |has been )?(?:received|sent|confirmed|successful|processed|confirmation)\b|\be.?transfer\b.*\b(?:sent|deposited|accepted)\b|\b(?:debit|credit|card|purchase) transaction\b|\bactivity statement\b|\b(?:e-?)?statement\b.*\b(?:ready|available)\b|\border has been filled\b|\byou made a (?:withdrawal|deposit)\b|\b(?:deposit|refund|withdrawal) (?:was |has been )?(?:received|sent|processed|completed|issued)\b|\bcurrency conversion\b|\bcredit added to your account\b|\bsubscription (?:is|was|has been) (?:confirmed|cancel)|\b(?:your|you received a) (?:refund|bonus)\b|\b(?:analyst ratings|earnings notification|exchange holidays|dividend)\b|\btrip with\b|收据|付款成功|支付成功|已到账/i;
const ORDER=/^\s*(?:ordered|shipped|delivered|out for delivery|arriving)\b|\border confirm(?:ation|ed)\b|\b(?:order|package|parcel) (?:was |has been |has )?(?:shipped|delivered|received|placed)\b|\bon its way\b|已发货|已送达|已签收/i;
const NOTICE=/\b(?:updat(?:e|es|ed|ing)|changes?)\b.{0,40}\b(?:terms|privacy|polic(?:y|ies)|agreement)\b|^\s*(?:re:\s*)?\[[^\]]+\]\s+(?:run (?:failed|cancelled|succeeded)|bump\b)|\bposted in\b|\bsolved our daily\b|\bone solve ahead\b|\b(?:rate your|write a review|wants? your feedback|share your feedback|what do you think)\b|隐私政策|服务条款/i;
const clean=s=>String(s||'').replace(/^\s*(?:(?:fwd?|fw|转发|轉寄)\s*[:：]\s*)+/i,'');

// Does the reader still have to do or answer something? Returns the group a mail belongs to once it is over,
// or null when it stays unread. `category` is the label on the mail; `flagged` is the sorter's own "needs reply".
export function overKind(m,{category='other',flagged=false,cleanup=false,forwarders=[],now=Date.now()}={}){
  const from=String(m.from||''),raw=String(m.subject||''),subject=clean(raw),address=(from.match(/<([^<>]+)>/)?.[1]||from).trim().toLowerCase();
  const age=(new Date(now).getTime()-Date.parse(m.date))/DAY,forwarded=raw!==subject&&forwarders.includes(address);
  const old=key=>age>READ_KINDS.find(k=>k.key===key).days?key:null;
  if(m.starred!==false||m.needsReply===true||!Number.isFinite(age))return null;
  const away=AWAY.test(subject),runs=/^\s*(?:re:\s*)?\[[^\]]+\]\s+(?:run (?:failed|cancelled|succeeded)|bump\b)/i.test(subject)&&/^(?:notifications|noreply)@/.test(address);
  if(runs||away)return old('notices');
  // A person: a conversation he takes part in, a reply, a mailing list post, or an address that people answer from.
  const robot=ROBOT.test(address)||EVENT_FROM.test(address)||m.bulk===true;
  if(!forwarded&&(m.threadParticipated===true||m.everWritten===true||m.list===true||REPLY.test(subject)||!(robot||HIRING.test(address)||SHARED.test(address))))return null;
  if(GOVERNMENT.test(address))return null;
  if(ALERT_FROM.test(address)&&!/\byour application\b|\binterview\b/i.test(subject))return old('job_alerts');
  if(category==='official'&&!NOTICE.test(subject)||INCIDENT.test(subject)||ACCOUNT_SECURITY.test(subject))return null;
  if(CODE.test(subject))return old('codes');
  if(OPEN.test(subject))return null;
  if(RECEIPT.test(subject))return MORE.test(subject)?null:old('applications');
  // The sorter saw something to do in it: only the plainest groups above may overrule that.
  if(flagged)return null;
  if(SIGN_IN.test(subject))return old('sign_ins');
  // A card statement can carry a due date about three weeks later.
  if(PAYMENT.test(subject))return /\bstatement\b/i.test(subject)&&age<=30?null:old('payments');
  if(ORDER.test(subject))return old('orders');
  if(NOTICE.test(subject))return old('notices');
  if(ALERT_SUBJECT.test(subject))return old('job_alerts');
  if(EVENT.test(subject)&&(EVENT_FROM.test(address)||m.bulk===true))return old('events');
  if(cleanup)return old('cleanup');
  if(category==='travel'){ // a trip may lie far ahead: only a date in the subject shows that it is over
    const end=eventEnd(subject);return end===null?(/\b(?:write a review|wrote you a review)\b/i.test(subject)?old('travel'):null):new Date(now).getTime()>end+3*DAY?'travel':null;
  }
  if((category==='job'||category==='school')&&(robot||forwarded)){
    // An employer's own words also come through hiring systems, as a question, or as an answer to an application: those stay.
    if(!HIRING.test(address)&&!(category==='job'&&(/[?？]\s*$|\bapplication\b|申请/i.test(subject)||/career|talent|recruit|hiring|\bhr\b/i.test(from))))return old(category);
    return null;
  }
  if(m.bulk===true&&!HIRING.test(address)&&(NEWSLETTER_FROM.test(address)||!['finance','security','official','health','people'].includes(category)))return old('newsletters');
  return null;
}
