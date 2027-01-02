// Sixty made-up mails in English, Chinese and French, with the right answers written down before the sorter saw them.
// Every sender, person, code and number is invented. Numbers that look secret are there to prove that they are masked.
// want.folder: where it belongs (the first is the best; any listed one counts as right). want.need: the reader has to do
// or answer something. want.ends: the day it is over, when the mail says so. want.out: it may be offered for archiving later.
import {normalizeMetadata} from '../mail/scripts/metadata.mjs';
export const NOW='2027-01-02T18:00:00.000Z';
const day=n=>new Date(Date.parse('2027-01-02T09:00:00.000Z')-n*86400000).toISOString();
const rows=[
// English
['Northwind Shop <news@northwind.example>','Winter warm-up: 30% off boots',1,'promotions',true,'Our winter sale is on. 30% off all boots until January 6, 2027. Free shipping over $80.\nShop now https://northwind.example/sale?u=8f3a9c1d2e4b5f6a7c8d\nUnsubscribe | 120 Market Street, Springfield',{folder:['news'],ends:'2027-01-06',out:true}],
['Daily Ledger <editors@ledger.example>','What the rate cut means for renters',1,'updates',true,'Good morning. Today: the rate cut, a new bridge, and three long reads for the weekend.\n1. Renters may see lower prices by spring...\nYou are receiving this email because you subscribed.',{folder:['news'],out:true}],
['Casey Long <casey.long@friends.example>','Saturday?',1,'primary',false,'Hey! Are you free on Saturday for lunch? I can do noon or 1. Let me know by Friday so I can book.\nCasey',{folder:['people'],need:true}],
['Harbour Analytics Careers <careers@harbour.example>','An update from Harbour Analytics',1,'primary',false,'Hello,\nThank you for your interest in the Junior Analyst role. We would like to invite you to a 30 minute video interview. Please pick a time before January 8, 2027.\nBest regards, Talent team',{folder:['job'],need:true}],
['Harbour Analytics Careers <no-reply@harbour.example>','Thank you for applying to Harbour Analytics',2,'primary',false,'We have received your application for Junior Analyst. If your profile matches we will contact you. There is nothing you need to do.',{folder:['job']}],
['Pinewood Talent <no-reply@pinewood.example>','Regarding your profile',2,'primary',false,'Dear candidate,\nThank you for the time you invested. After careful review we will not be moving forward with your application for Data Assistant. We wish you success.',{folder:['job']}],
['Lumen Cloud <billing@lumen.example>','Information about your account',1,'updates',false,'Your payment of $14.00 on January 1 did not go through. Please update your payment method within 5 days, otherwise your projects will be paused.\nAccount number: 4471 9920 1183',{folder:['finance','security'],need:true}],
['Lumen Cloud <billing@lumen.example>','Your receipt from Lumen Cloud',3,'updates',false,'Amount paid $14.00. Card ending in 4242. Thank you.',{folder:['finance']}],
['Parcelway <tracking@parcelway.example>','Your parcel was delivered',2,'updates',false,'Your parcel PW483920114 was delivered today at 14:20 to the front desk at 1420 Maple Avenue, Unit 5, Vancouver V6B 1A1.',{folder:['notice'],ends:'2026-12-31',out:true}],
['Parcelway <tracking@parcelway.example>','We could not deliver your parcel',1,'updates',false,'We tried to deliver parcel PW774410225 today and nobody was home. Pick it up at our depot by January 9, 2027 with photo ID, or it goes back to the sender.',{folder:['notice'],need:true}],
['Tidepool <no-reply@tidepool.example>','Your Tidepool verification code',0,'primary',false,'Your verification code is 482913. It expires in 10 minutes. Do not share it.',{folder:['notice'],ends:'2027-01-02',out:true}],
['Tidepool <no-reply@tidepool.example>','Welcome back',0,'primary',false,'Use this code to sign in to Tidepool: 730155\nThe code works for 15 minutes.',{folder:['notice'],ends:'2027-01-02',out:true}],
['Quillbox <accounts@quillbox.example>','Reset your password',3,'updates',false,'Somebody asked to reset the password of your Quillbox account. Reset it here: https://quillbox.example/reset/9f8e7d6c5b4a39281706f5e4',{folder:['security','notice']}],
['Quillbox <security@quillbox.example>','New sign-in to your account',2,'updates',false,'We noticed a sign-in from a new device in Lisbon, Portugal. If this was not you, change your password now.',{folder:['security','notice'],need:true}],
['City Makers <hello@citymakers.example>','See you at the robotics night!',6,'updates',true,'You are registered for Robotics Night on December 29, 2026, 6:30 PM at the library. Bring a laptop.',{folder:['notice','people'],ends:'2026-12-29',out:true}],
['City Makers <hello@citymakers.example>','You are in: Founders breakfast',1,'updates',true,'Your spot for Founders Breakfast is confirmed: January 14, 2027, 8:00 AM, Harbour Hall. No need to bring anything.',{folder:['notice'],ends:'2027-01-14',out:true}],
['Westbridge University <registrar@westbridge.example>','Notice from the Registrar',2,'primary',false,'Your request for an official transcript is incomplete. Upload the signed consent form by January 15, 2027, or the request is cancelled.',{folder:['school'],need:true}],
['Westbridge Library <library@westbridge.example>','Library hours over the holidays',9,'updates',true,'The library is open 10 to 4 until January 3, 2027. Normal hours return on January 4.',{folder:['school','notice'],ends:'2027-01-03'}],
['Immigration Services <no-reply@services.gov.example>','A new message in your account',1,'primary',false,'You have a new message about your application. Sign in to your account to read it. Do not reply to this email.',{folder:['official'],need:true}],
['Birch & Lane Law <office@birchlane.example>','Document for your records',4,'primary',false,'Please find attached the signed copy of your agreement. Nothing further is needed from you. Keep it for your records.',{folder:['official']}],
['SkyNorth <bookings@skynorth.example>','SkyNorth QX7L2M',3,'updates',false,'Your trip is booked: Vancouver to Montreal, February 11, 2027, 7:05 AM. Booking reference QX7L2M. Passport AB1234567 is on file.',{folder:['travel']}],
['Cedar Clinic <frontdesk@cedarclinic.example>','Reminder from Cedar Clinic',1,'primary',false,'You have an appointment with Dr. Hale on January 7, 2027 at 9:15 AM. Reply YES to confirm, or call us to change it.',{folder:['health'],need:true}],
['LinkHub <notifications@linkhub.example>','Jordan and 4 others viewed your profile',1,'social',true,'See who is looking at your profile this week.',{folder:['notice'],out:true}],
['LinkHub Job Alerts <jobalerts-noreply@linkhub.example>','Data analyst: 12 new jobs near you',1,'updates',true,'New jobs that match your alert: Data Analyst at Bluefin, Reporting Analyst at Oakline...',{folder:['notice','job'],out:true}],
['CodeForge <notifications@codeforge.example>','[demo/site] Run failed: nightly build',1,'updates',true,'The workflow nightly build failed on main. View the run.',{folder:['notice'],out:true}],
['CodeForge <noreply@codeforge.example>','Your access token is about to expire',1,'updates',false,'Your personal access token "deploy" expires in 6 days. Create a new one if you still need it.',{folder:['security','notice'],need:true}],
['Streamly <info@streamly.example>','Changes to our terms',5,'updates',true,'We are updating our terms of service on February 1, 2027. You do not need to do anything.',{folder:['notice','official','security'],out:true}],
['Maple Credit Union <statements@maplecu.example>','Your December statement is ready',1,'updates',false,'Your statement for the account ending in 8831 is ready. Minimum payment of $35.00 is due January 21, 2027.',{folder:['finance'],need:true}],
['Alex Romero <alex@romero.example>','Re: notes from Tuesday',2,'primary',false,'Thanks, these are great. Nothing else from my side, have a good weekend!\nOn Tue, Dec 29, 2026 at 4:10 PM you wrote:\n> Here are my notes. Can you send me the contract by Friday?',{folder:['people']}],
['Greenleaf Property <manager@greenleaf.example>','Unit 1204',1,'primary',false,'Hi,\nThe plumber comes on January 5 between 9 and 11. Somebody has to be home to let him in. Please tell me if that works.\nSam, building manager',{folder:['people','official'],need:true}],
['Fitbarn <team@fitbarn.example>','We miss you!',3,'promotions',true,'Come back this month and your first week is free.',{folder:['news'],out:true}],
['Opal Survey <survey@opal.example>','How did we do?',2,'updates',true,'Tell us about your last visit. It takes two minutes. Your answer helps us improve.',{folder:['notice','news'],out:true}],
// Chinese
['云杉商城 <promo@yunshan.example>','年终好物，满300减80',1,'promotions',true,'年货节来了！全场满300减80，活动截止到2027年1月5日。\n退订请回复T',{folder:['news'],ends:'2027-01-05',out:true}],
['快马物流 <notice@kuaima.example>','您的包裹已签收',2,'updates',false,'您的快递 KM20261231778 已于今日签收，签收人：前台。地址：上海市浦东新区芳草路88号3栋502室。',{folder:['notice'],ends:'2026-12-31',out:true}],
['星河账号 <no-reply@xinghe.example>','星河登录验证码',0,'primary',false,'您的验证码是 905127，5分钟内有效，请勿告诉他人。',{folder:['notice'],ends:'2027-01-02',out:true}],
['王小禾 <xiaohe@penpal.example>','关于下周',1,'primary',false,'你好！下周三下午你有空吗？想请你看看我的简历，麻烦周一前回我一下。谢谢！',{folder:['people'],need:true}],
['青禾科技招聘 <hr@qinghe.example>','青禾科技来信',1,'primary',false,'同学你好，你的简历已通过初筛，请在1月8日前完成在线测评，链接见正文。',{folder:['job'],need:true}],
['青禾科技招聘 <no-reply@qinghe.example>','感谢您的投递',3,'primary',false,'我们已收到您的简历，合适会与您联系，无需回复。',{folder:['job']}],
['东湖银行 <service@donghu.example>','账户提醒',1,'updates',false,'您的信用卡本期账单应还 ¥1,280.00，到期还款日 2027年1月12日，请按时还款。卡号 4111 1111 1111 1111',{folder:['finance'],need:true}],
['东湖银行 <service@donghu.example>','账户提醒',4,'updates',false,'您尾号7890的账户于12月29日收入工资 ¥3,000.00。本通知仅供参考。',{folder:['finance']}],
['读书周刊 <weekly@dushu.example>','本周书单：五本关于城市的书',2,'updates',true,'这一期我们聊城市。第一本……\n如不想再收到，请点击退订。',{folder:['news'],out:true}],
['梧桐大学教务处 <jwc@wutong.example>','通知',2,'primary',false,'各位同学：请于2027年1月10日前在系统中确认选课结果，逾期视为放弃。',{folder:['school'],need:true}],
['梧桐活动 <events@wutongclub.example>','活动报名成功',8,'updates',true,'您已报名12月27日的新年音乐会，地点：大礼堂。期待与您见面。',{folder:['notice'],ends:'2026-12-27',out:true}],
['听见音乐 <service@tingjian.example>','会员服务提醒',1,'updates',false,'您的会员将于2027年1月4日自动续费 ¥25。如不需要，请提前取消。',{folder:['finance','notice'],need:true}],
['友邻社区 <noreply@youlin.example>','有3位朋友赞了你的动态',1,'social',true,'快来看看是谁吧！',{folder:['notice'],out:true}],
['平安诊所 <clinic@pingan.example>','检查结果',1,'primary',false,'您的检查结果已出，一切正常，无需复诊。',{folder:['health']}],
// French
['Maison Lavande <offres@lavande.example>','Derniers jours : -40 % sur tout le linge',1,'promotions',true,"Profitez de -40 % jusqu'au 4 janvier 2027 inclus.\nSe désabonner",{folder:['news'],ends:'2027-01-04',out:true}],
['Colis Express <suivi@colisexpress.example>','Votre colis a été livré',2,'updates',false,"Votre colis CE55291043 a été livré aujourd'hui au 14 rue des Lilas, 75011 Paris.",{folder:['notice'],ends:'2026-12-31',out:true}],
['Banque du Parc <ne-pas-repondre@parc.example>','Votre code de connexion',0,'primary',false,'Votre code de connexion est 618204. Il est valable 5 minutes.',{folder:['notice'],ends:'2027-01-02',out:true}],
['Banque du Parc <ne-pas-repondre@parc.example>','Information importante',1,'updates',false,'Votre paiement de 62,40 € a été refusé. Merci de régulariser votre compte avant le 9 janvier 2027.',{folder:['finance'],need:true}],
['Élodie Marchand <elodie@marchand.example>','Petit service',1,'primary',false,"Salut ! Tu pourrais relire ma lettre de motivation d'ici mardi ? Merci mille fois. Élodie",{folder:['people'],need:true}],
['École Horizon <secretariat@horizon.example>',"Votre dossier d'inscription",2,'primary',false,'Il manque une pièce à votre dossier : la copie de votre diplôme. Merci de nous la transmettre avant le 11 janvier 2027.',{folder:['school'],need:true}],
['École Horizon <secretariat@horizon.example>','Calendrier du semestre',5,'primary',true,'Le semestre commence le 11 janvier. Le calendrier complet est joint. Aucune action requise.',{folder:['school']}],
['Atelier Numérique <bonjour@atelier.example>','Merci pour votre inscription',7,'updates',true,"Vous êtes inscrit à l'atelier du 28 décembre 2026 à 18 h. À bientôt !",{folder:['notice'],ends:'2026-12-28',out:true}],
['La Lettre Verte <lettre@verte.example>','Cinq idées pour un jardin en hiver',2,'updates',true,'Bonjour, cette semaine on parle de semis. Bonne lecture !',{folder:['news'],out:true}],
['Trains du Nord <billets@trainsnord.example>','Votre voyage',3,'updates',false,'Billet confirmé : Montréal - Québec, 20 février 2027, 8 h 15, voiture 4, siège 12.',{folder:['travel']}],
['Recrutement Boréal <recrutement@boreal.example>','Votre candidature',1,'primary',false,'Bonjour, votre profil nous intéresse. Quelles sont vos disponibilités la semaine prochaine pour un entretien ?',{folder:['job'],need:true}],
['Assurance Érable <contact@erable.example>','Votre contrat',3,'updates',false,'Votre attestation pour 2027 est disponible dans votre espace client. Conservez-la.',{folder:['official','health','finance']}],
['Ciné Plus <infos@cineplus.example>','Les sorties de la semaine',1,'promotions',true,'Trois films à voir cette semaine et un concours.',{folder:['news'],out:true}],
['Service des Impôts <ne-pas-repondre@impots.gouv.example>','Un nouveau document est disponible',1,'primary',false,'Un avis est disponible dans votre espace. Une réponse de votre part est attendue avant le 30 janvier 2027.',{folder:['official','finance'],need:true}],
];
// The headers go through the runner's own reading, so a mail looks here exactly as it would look to the sorter.
export const toSet=rows=>rows.map(([from,subject,age,tab,bulk,body,want],i)=>{
  const [,name,address]=from.match(/^(.*) <(.+)>$/),uid=i+1;
  return {id:'m'+uid,body,want,message:normalizeMetadata({uid,emailId:String(5000+uid),threadId:String(7000+uid),flags:new Set(),labels:new Set(),internalDate:day(age),headers:bulk?'List-Unsubscribe: <x>':'',envelope:{from:[{name,address}],subject}},{tabSets:{[tab]:new Set([uid])},protectionComplete:true})};
});
export const SET=toSet(rows);
export const fromObjects=list=>toSet(list.map(x=>[x.from,x.subject,x.age||0,x.tab,x.bulk,x.body,{...x.want,ends:x.want.ends||undefined}]));
