// What a mail is, in a few fixed words. The model picks one key from this list and never writes a reason of its own,
// so no text of a mail can reach a file. `rule` is the cleanup rule that a mail of this kind falls under once it is over.
export const KINDS={
  letter:{en:'Written by a person',zh:'有人写来的信'},application:{en:'About an application',zh:'申请进展'},
  bill:{en:'Payment or bill',zh:'付款或账单'},receipt:{en:'Receipt or statement',zh:'收据或对账单'},
  booking:{en:'Booking',zh:'预订'},appointment:{en:'Appointment',zh:'预约'},course:{en:'School matter',zh:'学校事务'},
  document:{en:'Document or official notice',zh:'文件或正式通知'},account:{en:'Account safety',zh:'账号安全'},
  code:{en:'Code or sign-in link',zh:'验证码或登录链接',rule:'O1'},delivery:{en:'Parcel',zh:'包裹',rule:'O2'},
  event:{en:'Event',zh:'活动',rule:'O3'},offer:{en:'Offer',zh:'促销',rule:'O4'},newsletter:{en:'Newsletter',zh:'订阅简报',rule:'O5'},
  job_alert:{en:'Job alert',zh:'职位推送',rule:'O6'},notice:{en:'Automatic notice',zh:'自动通知',rule:'O6'},other:{en:'Something else',zh:'其他'}
};
export const KIND_KEYS=Object.keys(KINDS);
// Folders for mail that is not worth keeping once it is over. They give no protection against cleanup; every other folder does.
export const PASSING=['news','notice'];
export const KIND_OF_RULE={O1:'code',O2:'delivery',O3:'event',O4:'offer',O5:'newsletter',O6:'notice',O7:'notice'};
export const folderOfRule=rule=>['O4','O5'].includes(rule)?'news':'notice';
