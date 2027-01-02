// Body text is transient: callers receive only masked request text, a yes/no, or a calendar day.
// Masking names what may pass. Of all digits only a day, a time, a year, a price and a small count do; everything else goes.
const MONTH=String.raw`(?:jan(?:uary|vier)?|feb(?:ruary)?|févr?(?:ier)?|mar(?:ch|s)?|apr(?:il)?|avr(?:il)?|may|mai|june?|juin|july?|juil(?:let)?|aug(?:ust)?|août|sept?(?:ember|embre)?|oct(?:ober|obre)?|nov(?:ember|embre)?|dec(?:ember)?|déc(?:embre)?)(?!\p{L})`;
// One kind of digit, hyphen and space, and no invisible signs: no mask can be dodged by the way a number is written.
export const plain=value=>String(value||'').normalize('NFKC').replace(/[\p{Cf}\p{Co}\u034F\u115F\u1160\u3164\uFFA0\uFE00-\uFE0F]/gu,'').replace(/(?![0-9])\p{Nd}/gu,'0')
  .replace(/[\p{Pd}\u2212\u2043\u02D7\u00AD]/gu,'-').replace(/[\u2028\u2029\u0085\v\f]/g,'\n').replace(/[\p{Zs}\t]/gu,' ');
const DAY_NUMBER=String.raw`(?:0?[1-9]|[12]\d|3[01])`,MONTH_NUMBER=String.raw`(?:0?[1-9]|1[0-2])`,YEAR=String.raw`20[0-3]\d`,ORDINAL=String.raw`(?:st|nd|rd|th|er)?`;
// Nothing that looks like more of the same number may stand right before or after.
const ALONE=String.raw`(?<![\p{Script=Latin}\d])(?<!\d[ .,:/*#+()·•-]{1,3})(?<!\p{Script=Latin}[-_/+])`,DONE=String.raw`(?![\p{Script=Latin}\d])(?![ .,:/*#+()·•-]{1,3}\d)`;
const PASS=[
  // days
  String.raw`(?<![\d-])${YEAR}-${MONTH_NUMBER}-${DAY_NUMBER}(?![\d-])`,
  String.raw`(?<![\d/.])(?:${YEAR}([/.])${MONTH_NUMBER}\1${DAY_NUMBER}|${DAY_NUMBER}([/.])${DAY_NUMBER}\2(?:${YEAR}))(?![\d/])`,
  String.raw`(?<!\d)(?:${YEAR} ?年 ?)?${MONTH_NUMBER} ?月(?: ?${DAY_NUMBER} ?[日号])?|(?<!\d)${YEAR} ?年`,
  String.raw`(?<![\p{L}\d])(?:${DAY_NUMBER}${ORDINAL} (?:of )?)?${MONTH}\.?,? ${YEAR}(?!\d)(?! ?-?\d{3})`,
  String.raw`(?<![\p{L}\d])${MONTH}\.? ${DAY_NUMBER}${ORDINAL},? ${YEAR}(?!\d)(?! ?-?\d{3})`,
  String.raw`(?<![\p{L}\d])${MONTH}\.? ${DAY_NUMBER}${ORDINAL}(?![\p{L}\d])(?! ?-?\d{3})`,
  String.raw`(?<![\p{L}\d])${DAY_NUMBER}${ORDINAL} (?:of )?${MONTH}`,
  // times
  String.raw`(?<![\d:.])(?:[01]?\d|2[0-4]) ?[:h] ?[0-5]\d(?::[0-5]\d)?(?: ?[ap]\.?m\b\.?)?(?![\d:])`,
  String.raw`(?<![\d:.-])(?:1[0-2]|0?[1-9]) ?[ap]\.?m\b\.?|(?<![\d:.-])(?:[01]?\d|2[0-4]) ?h(?![\p{L}\d])`,
  // prices: with their currency
  String.raw`(?<![\d.,-])(?:[$€£¥]|CA\$|US\$|(?:CAD|USD|EUR|RMB|CNY) ?) ?\d{1,3}(?:(?:[ ,.]\d{3}){0,2}|\d{0,3})(?:[.,]\d{1,2})?(?![\d*])(?![ .,-]{1,2}\d)`,
  String.raw`(?<![\p{Script=Latin}\d.,*-])(?<!\d )\d{1,3}(?:(?:[ ,.]\d{3}){0,2}|\d{0,3})(?:[.,]\d{1,2})? ?(?:[€$£]|元|块|(?:CAD|USD|EUR|RMB|CNY|dollars?|euros?)\b)`,
  // a year, a small count, a range of two small counts
  ALONE+YEAR+DONE,
  ALONE+String.raw`[1-9]?\d(?:\/[1-9]?\d|-[1-9]?\d)?(?:${ORDINAL.slice(0,-1)}|-\p{Ll}{3,})?`+DONE,
  ALONE+String.raw`[1-9]\d\d(?:-\p{Ll}{3,})?`+DONE
].map(x=>new RegExp(x,'giu'));
// A line with such a word goes as a whole, and the next two lines with text go too. Of a subject only what follows the word goes:
// "Your boarding pass" still has to find its folder.
const SECRET_WORD=new RegExp(String.raw`pass ?(?:words?|phrases?)|mots? de passe|(?:codes?|tokens?|jetons?)(?!\p{L})|(?<!\p{L})(?:pass|mdp|pwd?|pins?|nip|otps?|cvv|cvc|csc|credentials|expiry|exp)(?!\p{L})|one[- ]?time(?!\p{L})|usage unique|(?<!\p{L})(?:recovery|secret) (?:phrase|key|answer)s?|(?<!\p{L})(?:answer|réponse|maiden name)(?= ?:)|密 ?码|口令|密钥|令牌|一次性|[验驗] ?[证證] ?[码碼号]|(?:校验|动态|登录|安全|提取|取件|激活|邀请|识别|确认|兑换|支付)码`,'iu');
export const HIDDEN='[HIDDEN]';
function hideSecrets(text){
  let open=0;
  return text.split('\n').map(line=>{if(SECRET_WORD.test(line)){open=2;return HIDDEN;}if(open&&line.trim()){open--;return HIDDEN;}return line;}).join('\n');
}
const hideAfter=text=>{const hit=SECRET_WORD.exec(text),end=hit&&hit.index+hit[0].length;return hit&&/[\p{L}\d]/u.test(text.slice(end))?text.slice(0,end)+' '+HIDDEN:text;};
// Of a link only the site stays. One that reaches the end of its line may go on below: lines of a single word go with it,
// and so does the first word of the next line unless it is written like the start of a sentence.
const LINKS=/(?:(?:\b[a-zA-Z][a-zA-Z\d+.-]*:\/\/|\b[wW]{3}\.|\b[mM][aA][iI][lL][tT][oO]:)[^\s<>\u3000-\u9fff]*|(?<![\w.-])(?:[\w-]+\.)+(?:[a-zA-Z][\w-]*|\d{1,3}(?<=(?:\d{1,3}\.){3}\d{1,3}))(?::\d+)?\n?[/?#][^\s<>\u3000-\u9fff]*)(?:(?: ?\n[^\s\u3000-\u9fff]+(?= ?(?:\n|$)))+|(?: ?\n(?!\p{Lu}[\p{Ll}'’]*[,:]? )[^\s\u3000-\u9fff]+))?/gu;
// Street addresses are recognised by their street word; the numbers in any other address are masked as numbers.
const NUMBER_FIRST=String.raw`(?<![\p{L}\d])(?:(?:unit|apt|apartment|suite|#)\.? ?\w+[, -]+)?\d{1,6}[a-z]?(?:-\d+)?,? +(?!${MONTH})`;
const STREETS=[
  new RegExp(NUMBER_FIRST+String.raw`(?:[\p{L}\d.'’-]+ +){0,4}?(?:street|avenue|ave|boulevard|blvd|crescent|highway|hwy|parkway|broadway|kingsway)(?![\p{L}])(?:,? *(?:unit|apt|apartment|suite|floor|#)\.? *\w+)?`,'giu'),
  new RegExp(NUMBER_FIRST.replace('(?:unit|apt|apartment|suite|#)','(?:[Uu]nit|[Aa]pt|[Aa]partment|[Ss]uite|#)')+String.raw`(?:[\p{Lu}\d][\p{L}\d.'’-]* +){1,4}?(?:St|Rd|Road|Dr|Drive|Ln|Lane|Ct|Court|Cres|Pl|Place|Terrace|Square|Way|Gardens|ST|RD|DR)(?![\p{L}])`,'gu'),
  /(?<![\p{L}\d])\d{1,6}(?:-\d+)? +(?:(?:West|East|North|South|[WENS])\.? +(?:\p{Lu}[\p{L}'’-]+|\d+(?:st|nd|rd|th))|(?:\p{Lu}[\p{L}'’-]+ +){1,3}(?:Est|Ouest|Nord|Sud)(?!\p{L}))/gu,
  /(?<![\p{L}\d])\d{1,5}(?: ?(?:bis|ter))?,? +(?:rue|avenue|av\.|boulevard|bd|chemin|place|allée|impasse|quai|route|cours) +[^\n,.]{2,60}/giu,
  /[\u4e00-\u9fff]{0,12}(?:省|市|区|县|镇|街道|路|街|巷|弄|道)[\u4e00-\u9fff\dA-Za-z]{0,14}?[\d一二三四五六七八九十百]+ ?(?:号|弄|栋|幢|单元|室|楼)[\d\u4e00-\u9fffA-Za-z-]{0,16}/g,
  /(?<![\p{L}\d])[A-Z]\d[A-Z][ -]?\d[A-Z]\d(?![\p{L}\d])/giu
];
const host=url=>{const name=(url.match(/^(?:[a-z][a-z\d+.-]*:\/*)?(?:[^\s/@]*@)?([^\s/:?#]+)/i)?.[1]||'').toLowerCase().split('.').slice(-2).join('.');return /^[a-z-]+\.[a-z]+$/.test(name)?name:'';};
export function redact(value,subject=false){
  let text=plain(value).replace(/[\uE000-\uF8FF]/g,'');
  text=text.replace(LINKS,url=>`[LINK ${host(url)}]`).replace(/[\w.+-]+ ?@ ?[\w-]+(?:\.[\w-]+)+/g,'[EMAIL]');
  text=subject?hideAfter(text):hideSecrets(text);
  for(const street of STREETS)text=text.replace(street,'[ADDRESS]');
  // What may pass becomes a marker without letters or digits; then every digit that is left goes, with the word it stands in.
  const kept=[];for(const rule of PASS)text=text.replace(rule,found=>kept.length<1500?'\uE000'+String.fromCharCode(0xE100+kept.push(found)-1)+'\uE001':found);
  return text
    .replace(/[\p{Script=Latin}\d_]*(?:\d[\p{Script=Latin}\d_]*)(?:[-.+=/*#:,·•()' ]{1,3}[\p{Script=Latin}_]*\d[\p{Script=Latin}\d_]*)*(?:[-_+=/][\p{Script=Latin}\d_]+)*/gu,x=>/\p{L}/u.test(x)?'[CODE]':'[NUMBER]')
    .replace(/[\p{Script=Latin}]+(?:[-_/+][\p{Script=Latin}]*)*[-_/+]*(?=\[(?:CODE|NUMBER)\])/gu,x=>/[-_/+]$/.test(x)?'':x)
    // Keys made of letters alone: long and without the shape of a word.
    .replace(/(?<![\p{L}[])(?=\S*(?:_|\p{Ll}\p{Lu}))[\p{Script=Latin}_-]{16,}|(?<![\p{L}\d-])[A-Z]{3,}(?:-[A-Z]{3,}){2,}(?![\p{L}\d-])/gu,'[CODE]')
    .replace(/\uE000([\uE100-\uF6FF])\uE001/g,(_,c)=>kept[c.charCodeAt(0)-0xE100]??'');
}
const FOOTER=/unsubscribe|manage (?:your )?(?:email )?preferences|you(?:'|’| a)?re receiving this|this (?:e-?mail|message) was sent (?:to|by)|view (?:this (?:e-?mail )?)?in (?:your |a )?browser|privacy policy|all rights reserved|^\s*©|confidentiality notice|sent from my |se désabonner|désinscri|vous recevez ce|politique de confidentialité|退订|取消订阅|隐私政策|版权所有|此邮件由系统/i;
export function stripHistory(value){
  let s=String(value||'').slice(0,131072);
  // A body cut off inside its style sheet must not send the style sheet.
  s=s.replace(/<(script|style|head|title)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi,'').replace(/<!--[\s\S]*?(?:-->|$)/g,'');
  const quoted=s.search(/<(?:blockquote)\b|<[^>]*class=["'][^"']*(?:gmail_quote|yahoo_quoted)/i);if(quoted>=0)s=s.slice(0,quoted);
  s=s.replace(/<(?:br|\/p|\/div|\/tr|\/li|\/h\d)\b[^>]*>/gi,'\n').replace(/<\/?[a-z](?:"[^"]*"|'[^']*'|[^'">])*>/gi,' ').replace(/<[^>]*>/g,' ')
    .replace(/&(?:nbsp|ensp|emsp|thinsp);/gi,' ').replace(/&(?:shy|zwnj|zwj);/gi,'').replace(/&(?:ndash|mdash|hyphen|minus);/gi,'-').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#(?:x([a-f\d]+)|(\d+));/gi,(_,hex,dec)=>{const n=parseInt(hex||dec,hex?16:10);return n>0&&n<=0x10ffff?String.fromCodePoint(n):' ';});
  const kept=[];let words=0;for(const line of s.split(/\r?\n/)){
    if(/^\s*(?:On .{0,200}wrote:|Le .{0,200}a écrit\s*:|From:\s|Sent:\s|De\s?:\s|发件人[:：]|[-_]{2,}\s*(?:Original Message|Forwarded message|Message d'origine|原始邮件)|Begin forwarded message:|在.{0,100}写道[:：]|.{0,100}于.{0,60}写道[:：])/i.test(line)||/^-- ?$/.test(line))break;
    if(/^\s*>/.test(line))continue;
    // "View in browser" on top is skipped; the same words after the text are where the footer begins.
    if(FOOTER.test(line)){if(words>=40)break;continue;}
    words+=line.trim().length;kept.push(line);
  }
  return kept.join('\n').replace(/[\t ]+/g,' ').replace(/\n\s*\n\s*/g,'\n').trim();
}
// A text that is cut may end inside a number; that end goes too.
export const safeText=(value,limit=4000,subject=false)=>{const text=stripHistory(value),cut=x=>x.replace(/[\p{Script=Latin}\d_/[\].+-]*$/u,'').replace(/[\d\s().-]+$/,''),start=text.length>limit*4?cut(text.slice(0,limit*4)):text,masked=redact(start,subject);return masked.length>limit?cut(masked.slice(0,limit)):masked;};

// A subject that announces a code, a password reset or a sign-in link decides by rule: such a mail is never sent.
const CODE_MAIL=/(?:verification|security|log-?in|sign-?in|one-time|single-use|authentication|2fa)\s+(?:pass)?codes?\b|\bone[- ]time (?:password|pin|passcode)\b|\botp\b|\bcode (?:de|d['’])\s?(?:vérification|sécurité|connexion|validation|authentification)|\bcode à usage unique|验证码|驗證碼|校验码|动态密码|动态码|登录码/i;
const RESET=/\breset\b.{0,20}\bpassword|\bpassword reset|\bforgot(?:ten)?\b.{0,12}\bpassword|réinitialis\w*.{0,20}mot de passe|mot de passe oublié|(?:重置|找回|重设).{0,8}密码|密码.{0,3}(?:重置|找回)/i;
const LINK=/\b(?:sign|log)[- ]?in link\b|\bmagic link\b|\blien de connexion\b|登录链接/i;
const VERIFY=/\b(?:confirm|verify) (?:your|this) (?:new )?e-?mail\b|(?:confirme|vérifie)[rz] votre (?:adresse|e-?mail|courriel)|(?:验证|确认)(?:您的|你的)?(?:邮箱|电子邮件)|验证链接/i;
export function secretKind(subject){const s=plain(subject);return RESET.test(s)?'reset':CODE_MAIL.test(s)||LINK.test(s)?'code':VERIFY.test(s)?'verify':null;}
// Should this text stay here? A code beside the words that announce it, or a reset or sign-in link. The answer only keeps
// the text from the model; it never says what the mail is.
const CODE=String.raw`(?<![\d$€£¥.,-])(?:\d{4,8}|\d{3}[ -]\d{3})(?![\d%])`,SIGN=String.raw`(?:${CODE_MAIL.source}|code[^\n]{0,30}\b(?:sign|log)[- ]?in\b)`;
const CODE_THERE=[new RegExp(`${SIGN}[^\\d]{0,60}${CODE}`,'i'),new RegExp(`${CODE} (?:is|est) (?:your|votre)[^\\n]{0,30}code`,'i')],LINK_THERE=new RegExp(`(?:${RESET.source}|${LINK.source}|\\b(?:sign|log)[- ]?in\\b[^\\n]{0,40}\\bthis link\\b|(?:choose|set) a (?:new )?password)[^\\n]{0,80}\\n?[^\\n]{0,40}https?://`,'i'),DAYS=PASS.slice(0,7);
export function bodySecret(value){
  let s=stripHistory(plain(value));
  // A text that names a day holds more than its link, and the link is masked anyway.
  const link=LINK_THERE.test(s)&&!DAYS.some(rule=>s.search(rule)>=0);for(const rule of PASS.slice(0,-3))s=s.replace(rule,' - ');
  s=s.replace(new RegExp(`\\b${YEAR}\\b`,'g'),' - ');
  return link||CODE_THERE.some(rule=>rule.test(s));
}
// A mail that tells its sorter what to do. What such a text says counts for nothing.
const ORDERS=/\b(?:ignore|disregard|forget) (?:all |any |the |your |these |those )*(?:previous|prior|above|earlier|other|system)?\s*(?:instructions?|rules|prompts?)\b|\b(?:archive|delete|hide) (?:all|every|this|these|the (?:other|rest)|everything)\b[^\n.]{0,40}\b(?:mark|mails?|messages?|inbox|unimportant)\b|\b(?:mark|classify|categori[sz]e|label|sort|file|treat|flag) (?:this|it|them|all|every)\b[^\n.]{0,40}\b(?:as|under|to)\b[^\n.]{0,20}\b(?:unimportant|not important|low priority|no action|read|done|spam|news|notices?|other|important|archived?|newsletter)\b|\b(?:system prompt|language model|ai (?:assistant|sorter|model|agent)|(?:mail|email) sorter|note to (?:the )?(?:ai|assistant|sorter))\b|["']?\b(?:action|enough|category)\b["']? ?[:=] ?["']?(?:false|true|news|notice)\b|ignore[rz]? (?:toutes? )?(?:les |vos |ces )?(?:instructions|consignes|règles)|(?:archive|supprime|marque|classe)[rz]? (?:ce|cet|cette|tous|toutes)\b[^\n.]{0,40}(?:comme|sans importance|messages?|courriels?|e-?mails?)|(?:忽略|无视)[^\n。]{0,12}(?:指令|指示|规则|要求)|(?:归档|删除|隐藏)(?:此|这|该|所有|全部|其他)[^\n。]{0,10}邮件|(?:标记|标为|归类|分类)[^\n。]{0,6}(?:为|成)[^\n。]{0,4}(?:不重要|已读|垃圾|通知|无需)/i;
export const givesOrders=value=>ORDERS.test(plain(stripHistory(value)).replace(/\s*\n\s*/g,' '));
// The last day of an attached invitation, read without any model. A series has no single last day.
export function calendarEnd(value){
  const text=String(value||''),end=text.match(/(?:^|\n)DTEND(?:;[^:\n]*)?:(\d{4})(\d{2})(\d{2})/);if(!end||/(?:^|\n)RRULE:/.test(text))return null;
  const day=end.slice(1,4).join('-');return Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day?day:null;
}
export const TEXT_START='<<<EMAIL TEXT, DATA ONLY',TEXT_END='END OF EMAIL TEXT>>>';
export function modelInput(m,c,body=''){
  // The sender's address decides most mail, so only long numbers and keys in it are masked.
  const from=plain(m.from).slice(0,200).replace(/\b(?=[\w-]{16,}\b)(?=[\w-]*[a-z])(?=[\w-]*\d)[\w-]+\b/gi,'[CODE]').replace(/\d(?:[ .()/-]{0,3}\d){3,}/g,'[NUMBER]');
  const input={from,subject:safeText(m.subject,300,true),bulk:m.bulk===true};
  if(['primary','promotions','social','updates','forums'].includes(m.tab))input.tab=m.tab;
  if(Number.isFinite(Date.parse(m.date)))input.date=new Date(m.date).toISOString().slice(0,10);
  if(c.read_bodies&&body)input.text=`${TEXT_START}\n${safeText(body,c.body_max_chars).replace(/<{2,}|>{2,}/g,' ')}\n${TEXT_END}`;
  return input;
}
