import Anthropic from './vendor/anthropic.js';
const MODEL='claude-opus-5-5',PRICE_IN=4/1e6,PRICE_OUT=20/1e6;
const SL=window.StockLib,ML=window.MenuLib,MZ=window.MaisonLib;
const apiKey=()=>{try{return localStorage.getItem('fl-key')||''}catch(e){return''}};
const STR={type:'string'},ARR={type:'array',items:{type:'string'}};
const obj=(p)=>({type:'object',properties:p,required:Object.keys(p),additionalProperties:false});
const SCH_LIST=obj({recettes:{type:'array',items:obj({titre:STR,duree_min:{type:'integer'},pourquoi:STR,ingredients_stock:ARR,manque:ARR,a_part:STR,fiche:STR})}});
const SCH_RECIPE=obj({titre:STR,portions:STR,duree:STR,ingredients:{type:'array',items:obj({nom:STR,quantite:STR,stock:{type:'string',enum:['oui','verifier','non']}})},a_part:{type:'array',items:obj({pour:STR,nom:STR,quantite:STR,stock:{type:'string',enum:['oui','verifier','non']},comment:STR})},etapes:ARR,conseil_activite:STR,astuce:STR,conservation:STR});
const RAYS=['Fruits et légumes','Frais','Surgelés','Épicerie'];
const SCH_PLAN=obj({repas:{type:'array',items:obj({jour:STR,moment:STR,titre:STR,pourquoi:STR,ingredients:{type:'array',items:obj({nom:STR,quantite:STR,rayon:{type:'string',enum:RAYS},en_stock:{type:'string',enum:['oui','partiel','non']},magasin:STR,conseil:STR,pour:STR})}})}});
const SCH_FIX=obj({repas:{type:'array',items:obj({numero:{type:'integer'},...SCH_PLAN.properties.repas.items.properties})}});
const SCH_COOK=obj({maj:{type:'array',items:obj({id:STR,reste:STR,niveau:{type:'string',enum:['ok','low','none']}})}});
const SCH_TICKET=obj({magasin:STR,type:{type:'string',enum:['ticket','commande']},retrait:STR,articles:{type:'array',items:obj({ticket:STR,nom:STR,quantite:STR,zone:{type:'string',enum:['frigo','congel','fl','plac']},stock_id:STR,alimentaire:{type:'boolean'},conservation_jours:{type:'integer'}})}});
const SCH_PACK=obj({nom:STR,quantite:STR,remarque:STR,zone:{type:'string',enum:['frigo','congel','fl','plac']},lisible:{type:'boolean'}});
function trackUsage(u){if(!u)return;const m=new Date().toISOString().slice(0,7);let c;try{c=JSON.parse(localStorage.getItem('fl-cost'))||{}}catch(e){c={}}if(c.m!==m)c={m,usd:0,n:0};c.usd+=(u.input_tokens||0)*PRICE_IN+(u.output_tokens||0)*PRICE_OUT;c.n++;try{localStorage.setItem('fl-cost',JSON.stringify(c))}catch(e){}}
async function ask(prompt,schema,files){
 const client=new Anthropic({apiKey:apiKey(),dangerouslyAllowBrowser:true,maxRetries:2,timeout:120000});
 const r=await client.beta.messages.create({model:MODEL,max_tokens:16000,betas:['server-side-fallback-2026-07-01'],fallbacks:'default',output_config:{effort:'low',format:{type:'json_schema',schema}},messages:[{role:'user',content:files&&files.length?[...files.map(f=>f.pdf?{type:'document',source:{type:'base64',media_type:'application/pdf',data:f.data}}:{type:'image',source:{type:'base64',media_type:'image/jpeg',data:f.data}}),{type:'text',text:prompt}]:prompt}]});
 trackUsage(r.usage);
 if(r.stop_reason==='refusal')throw{code:'refusal'};
 if(r.stop_reason==='max_tokens')throw{code:'trunc'};
 const t=r.content.filter(b=>b.type==='text').map(b=>b.text).join('');
 return JSON.parse(t);
}
function errText(e){const s=e&&e.status,m=String(e&&e.message||'');if(!navigator.onLine)return'Pas de connexion internet : la génération de recettes en a besoin.';if(s===401||s===403)return'Clé API refusée : vérifie-la dans Réglages.';if(s===429)return'Trop de demandes d’un coup : réessaie dans une minute.';if(/credit|billing|balance/i.test(m))return'Crédit API épuisé : recharge-le sur platform.claude.com.';if(s===529||s>=500)return'Claude est surchargé en ce moment, réessaie dans quelques minutes.';if(e&&e.code==='refusal')return'Claude n’a pas voulu répondre à cette demande, change un réglage et réessaie.';if(e&&e.code==='trunc')return'Réponse trop longue, réessaie.';return'La génération a échoué, réessaie.'}
const ZONES=[['frigo','Frigo'],['congel','Congélateur'],['fl','Fruits et légumes'],['plac','Placards']];
const ZN=Object.fromEntries(ZONES);
const LV={ok:'Assez',low:'Un peu',none:'Épuisé',unk:'À vérifier'};
const RAY={frigo:'Frais',congel:'Surgelés',fl:'Fruits et légumes',plac:'Épicerie'};
const R=[
['F01','Boulettes tomate-parmesan et légumes poêlés','c','bœuf haché, œuf, parmesan, tomate concentrée, courgette, aubergine'],
['F02','Cajou caramélisées à la fleur de sel','c','noix de cajou, cassonade, fleur de sel'],
['F03','Cinnamon rolls au beurre et à la cannelle','c','farine, lait, œuf, levure boulangère, beurre, cannelle, fromage frais'],
['F04','Clafoutis à la poêle aux abricots et à la nectarine','c','abricot, nectarine, œuf, farine, yaourt grec, noix de cajou'],
['F05','Colin croustillant, pâtes paprika-gingembre et carottes au miel','c','colin, pâtes, carotte, crème, gingembre, miel, poivron'],
['F06','Cookies chocolat au lait, noix et cœur caramel','c','farine, beurre, œuf, chocolat au lait, noix, crème, cassonade'],
['F07','Crumble pomme-amande au caramel beurre salé','c','pomme, amande, beurre, sucre, crème'],
['F08','Granola à la poêle','c','avoine, noix de cajou, amande, miel, graines'],
['F09','Hachis de bœuf à la patate douce','c','bœuf haché, patate douce, oignon, moutarde, lait ou crème'],
['F10','Nouilles de riz sautées aux crevettes','c','nouilles de riz, crevettes, brocoli, gingembre, marinade asiatique'],
['F11','Pancakes amande et nectarines caramélisées','c','œuf, farine, amande, yaourt grec, nectarine'],
['F12','Pâtes au saumon, citron et parmesan','c','pâtes, saumon, citron, parmesan, crème'],
['F13','Pâtes courgettes, lardons et burrata','c','pâtes, courgette, lardons, burrata, crème'],
['F14','Poulet coco-cacahuète et ananas rôti','c','poulet, ananas, lait de coco, beurre de cacahuète, riz'],
['F15','Poulet fermier rôti miel-moutarde, pommes fondantes et chips','c','poulet entier, pomme de terre, miel, moutarde'],
['F16','Poulet miel-soja, légumes, cajou et parmesan','c','poulet, sauce soja, miel, pomme de terre, noix de cajou, parmesan'],
['F17','Quesadilla poulet-ananas-cheddar','c','poulet, ananas, tortilla, cheddar, poivron, oignon'],
['F18','Steaks de porc, pommes de terre et carottes poêlées','c','steak de porc, pomme de terre, carotte, oignon'],
['F19','Tajine express de chipolatas aux abricots','c','chipolata, pomme de terre, carotte, abricot sec, raisin sec'],
['F20','Udon aux crevettes laquées, caramel de soja','c','udon, crevettes, carotte, marinade asiatique, sauce huître, cassonade'],
['F21','Bourdaloue aux pommes en éventail','a','pâte brisée, pomme, amande, beurre, œuf'],
['F22','Bœuf bourguignon au four','a','bœuf à mijoter, vin rouge, carotte, oignon'],
['F23','Carottes glacées au miel, coupées en biseau','a','carotte, beurre, miel, thym, citron'],
['F24','Cassoulet express au poulet et aux haricots blancs','a','poulet, haricot blanc, carotte, tomate, oignon'],
['F25','Coquillettes façon croziflette','a','coquillettes, poireau, champignon, lardons, comté'],
['F26','Crêpes gratinées jambon, champignons et comté','a','farine, œuf, lait, jambon, champignon, comté, mozzarella'],
['F27','Crêpes jambon-emmental à la béchamel','a','farine, œuf, lait, jambon, emmental, beurre'],
['F28','Crevettes miel-citron-soja, riz et poivron','a','crevettes, poivron, riz, miel, citron, sauce soja'],
['F29','Crumble pomme-amande au miel','a','pomme, amande, miel, farine, beurre'],
['F30','Financier géant au beurre noisette','a','beurre, sucre glace, amande, farine, œuf'],
['F31','Hauts de cuisse au miel, à la moutarde et au jus de pomme','a','hauts de cuisse de poulet, miel, moutarde, jus de pomme, crème'],
['F32','Loaded potatoes au porc effiloché','a','pomme de terre, porc effiloché, cheddar, sauce crémeuse'],
['F33','Loukoums maison','a','sucre, fécule de maïs, crème de tartre, eau de rose'],
['F34','Pancakes banane-amande','a','banane, œuf, farine, amande, lait'],
['F35','Pâtes au porc croustillant, paprika et citron vert','a','porc, pâtes, fécule, paprika, citron vert'],
['F36','Pâtes façon bolognaise aux pois chiches','a','pâtes, pois chiches, tomate, carotte, oignon'],
['F37','Pommes dauphine maison','a','pomme de terre, beurre, farine, œuf, huile de friture'],
['F38','Poulet miel-soja, riz et champignons','a','poulet, riz, champignon, miel, sauce soja, ail, échalote','Pour deux : 350 à 400 g de poulet, 250 à 300 g de champignons, 250 g de riz cru.'],
['F39','Poulet rôti à l’ail, au citron et au thym','a','poulet entier, pomme de terre, ail, citron, thym'],
['F40','Pulled pork BBQ au jus de pomme','a','épaule de porc, jus de pomme, vinaigre de cidre, bouillon, sauce barbecue'],
['F41','Risotto aux restes de poulet rôti','a','poulet rôti, riz à risotto, bouillon, parmesan ou comté, oignon'],
['F42','Risotto crémeux au chorizo et poivron caramélisé','a','riz, chorizo, poivron, bouillon, parmesan'],
['F43','Riz poêlé au bœuf et aux deux poivrons verts','a','bœuf haché, riz, poivron, tomate concentrée, ail'],
['F44','Sablés amande-chocolat','a','amande, farine, beurre, œuf, chocolat noir'],
['F45','Tarte fine aux pommes, abricot et amandes grillées','a','pâte feuilletée, pomme, confiture d’abricot, amande'],
['F46','Tarte fine aux pommes et glaçage aux pelures','a','pâte feuilletée, pomme, beurre, amande, œuf'],
['F47','Tartiflette aux pommes de terre dorées','a','pomme de terre, lardons, reblochon, oignon, crème'],
['F48','Tiramisu spéculoos-caramel sans café','a','mascarpone, œuf, biscuits cuillère, spéculoos, caramel'],
['F49','Pâtes crémeuses du carnet de juillet','s','pâtes'],
['F50','Poulet coco-curry aux champignons et carottes','s','poulet, lait de coco, curry, champignon, carotte, riz','Proportions et méthode manquantes : une reconstitution serait une nouvelle version.'],
['F51','Quesadilla poulet-mangue','s','poulet, mangue, tortilla'],
['F52','Saumon laqué miel-soja','s','saumon, miel, sauce soja'],
['F53','Bûche marron, vanille et cassis','p','marron, vanille, cassis, amande, châtaigne'],
['F54','Boîte de Noël aux trois biscuits','p','farine, beurre, noisette, cannelle, chocolat au lait'],
['F55','Foie gras aux figues et au porto','p','foie gras, figue, porto, armagnac'],
['F56','Gravlax de cabillaud rose, gel citron vert et pomme','p','cabillaud, betterave, citron vert, pomme'],
['F57','Poulet laqué soja-miel, maïs et semoule','p','poulet, sauce soja, miel, maïs, semoule'],
['G-PDJ-A','Gaufres chocolat-noisette et smoothie tropical','g','farine, avoine, chocolat noir, noisette, mangue, ananas, kiwi, skyr','Petit-déjeuner programmé, quinzaine A.'],
['G-PDJ-B','Brioche perdue vanille-amande et smoothie myrtille','g','brioche, œuf, lait, amande, myrtille, banane, kéfir, skyr','Petit-déjeuner programmé, quinzaine B.'],
['G-COL-A','Crunch Mix et chips de pomme','g','riz soufflé, edamame, pois chiches, noix de cajou, pomme, grué de cacao','Goûter programmé, lot de 14.'],
['E-PDJ-A','French Sunrise et Golden Sunset','e','brioche, jambon, comté, mangue, pêche, fruit de la passion, skyr','Petit-déjeuner de la 2e personne.'],
['E-PDJ-B','Maple Sunrise et Peach Melba','e','brioche, œuf, bacon, cheddar, sirop d’érable, pêche, framboise','Petit-déjeuner de la 2e personne. Aucun essai confirmé.']
];
const ALIAS={'steak hache surgele':['boeuf hache','steak hache'],'flocon d avoine':['avoine'],'poudre d amande':['amande'],'levure seche':['levure boulangere'],'sauce et couli de tomate':['tomate','sauce tomate','coulis de tomate'],'cacao':['grue de cacao'],'pate a lasagne':['lasagne'],'legume surgele haricot':['haricot vert','haricot']};
const ESS=['oeuf','lait','beurre','riz','pate','oignon','pomme de terre','farine','ail','echalote','creme','carotte','sauce soja','miel','moutarde'];
const norm=s=>String(s).toLowerCase().replace(/œ/g,'oe').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’'`-]/g,' ').replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(Boolean).map(w=>w.length>3?w.replace(/[sx]$/,''):w).join(' ');
const TITLES={cuisiner:'Cuisiner',stock:'Mon stock',courses:'Courses',prep:'Préparation',epices:'Mes épices',maison:'La maison',reglages:'Réglages'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById(id);
const S={load(k,d){try{const v=JSON.parse(localStorage.getItem('fl-'+k));return v??d}catch(e){return d}},save(k,v){try{localStorage.setItem('fl-'+k,JSON.stringify(v))}catch(e){toast('Mémoire du téléphone pleine')}}};
let stock=S.load('stock',[]),courses=S.load('courses',[]),journal=S.load('journal',[]),days=S.load('jours',{}),repas=S.load('repas',[]),open=null,sFilter='all';
let plan=S.load('plan',null);
let orders=S.load('pending',[]);
// 3 derniers menus (titres seulement) et charge reçue de Sport, gardés sur le téléphone.
let menus=S.load('menus',[]),sport=S.load('sport',null);
const saveMeals=()=>{repas=ML.keepMeals(repas,200);S.save('repas',repas)};
let G={act:null,h:'',meal:null,props:null,detail:null,cooked:null,busy:false,err:''};
function toast(t){const e=$('toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>e.classList.remove('on'),2400)}
const now=()=>new Date().toISOString();
function today(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function stamp(iso){const d=new Date(iso);return d.toLocaleDateString('fr-FR')+' '+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}
const fmtD=s=>s?new Date(s+'T12:00').toLocaleDateString('fr-FR'):'';
function daysTo(s){if(!s)return null;const a=new Date(today()+'T12:00'),b=new Date(s+'T12:00');return Math.round((b-a)/864e5)}
function slug(n){return norm(n).replace(/ /g,'-').slice(0,60)||('x'+Date.now())}
function log(txt){journal.unshift({t:now(),txt});journal=journal.slice(0,300);S.save('journal',journal)}
function putStock(it,msg){it={...it,upd:now()};if(it.na&&it.lvl!=='none')delete it.na;const i=stock.findIndex(s=>s.id===it.id);if(i>=0)stock[i]=it;else stock.push(it);S.save('stock',stock);if(msg)log(msg);renderAll()}
function delStock(id,msg){stock=stock.filter(s=>s.id!==id);S.save('stock',stock);if(msg)log(msg);renderAll()}
function putCourse(it,msg){it={...it,upd:now()};const i=courses.findIndex(c=>c.id===it.id);if(i>=0)courses[i]=it;else courses.push(it);S.save('courses',courses);if(msg)log(msg);renderAll()}
function delCourses(ids,msg){courses=courses.filter(c=>!ids.includes(c.id));S.save('courses',courses);if(msg)log(msg);renderAll()}
// Réserve petits-déj et goûters : ces produits ne servent jamais aux recettes générées.
const reserved=s=>SL.isReserved(s,[...RL.A.lot,...RL.B.lot,...RL.C.lot]);
const rank=l=>({ok:3,low:2,unk:1,none:0}[l]??0);
function findStock(name){const k=norm(name);if(!k)return null;let best=null,bs=0;for(const s of stock){const sk=norm(s.n);if(!ML.spiceFits(s,name))continue;const sc=SL.score(s.n,name,ALIAS[sk]);if(sc>bs||(sc&&sc===bs&&rank(s.lvl)>rank(best.lvl))){bs=sc;best=s}}return best}
// Date qui compte vraiment : celle de l'emballage, ou « ouvert le » + quelques jours si elle tombe avant.
const lim=s=>SL.limit(s),soon=s=>{const d=lim(s);return !!d&&daysTo(d)<=dlcN()&&s.zone!=='congel'};
// ---------- ALERTES
const dlcN=()=>{const n=+S.load('dlcN',3);return[2,3,5,7].includes(n)?n:3};
function urgent(){return stock.filter(s=>s.lvl!=='none'&&(soon(s)||s.p)).sort((a,b)=>(daysTo(lim(a))??99)-(daysTo(lim(b))??99))}
function shopState(){const std=stock.filter(s=>!ML.isSpice(s)||ESS.includes(norm(s.n)));const none=std.filter(s=>s.lvl==='none'&&!s.na);const low=std.filter(s=>s.lvl==='low');const essOut=none.filter(s=>ESS.includes(norm(s.n)));const essLow=low.filter(s=>ESS.includes(norm(s.n)));const level=essOut.length>=2||none.length>=4?'now':(essOut.length+essLow.length>=6||none.length+low.length>=12)?'soon':'';return{none,low,essOut,essLow,level}}
function planLeft(){return plan&&Array.isArray(plan.items)?plan.items.filter(x=>!x.done):[]}
function renderAlerts(){
 let h=pendingCards()+askYesterday()+routAlerts()+mzCard();const u=urgent();
 if(u.length)h+=`<div class="alert dlc"><b>À finir vite</b>${u.slice(0,6).map(s=>{const d=daysTo(lim(s));return `<div class="fin"><span>${esc(s.n)}${s.o?', ouvert':''}${d==null?'':d<0?' (date dépassée, vérifie)':d===0?' (aujourd’hui)':d===1?' (demain)':` (${d} j)`}</span><button type="button" class="btn gh" data-fin="${esc(s.id)}" aria-label="${esc(s.n)} : c’est fini">C’est fini</button></div>`}).join('')}${u.length>6?`<div class="note">et ${u.length-6} autre(s), dans Stock → À finir.</div>`:''}<div class="note" style="margin-top:4px">Les recettes les utiliseront en premier.</div></div>`;
 const left=planLeft().length,had=plan&&plan.items&&plan.items.length;
 const lvl=left===0&&(had||shopState().level)?'now':left===1?'soon':'';
 if(lvl)h+=`<div class="alert shop"><b>${lvl==='now'?'Courses à prévoir':'Bientôt les courses'}</b>${lvl==='now'?(had?'Tous les repas prévus sont faits.':'Ton stock baisse et aucun repas n’est prévu.'):'Il ne reste qu’un repas prévu.'} Je peux préparer la liste de tes prochains repas.<br><button type="button" class="btn" data-go="prep">Préparer ma liste</button></div>`;
 const nx=planLeft()[0];
 if(nx)h+=`<div class="alert info"><b>Prévu au menu : ${esc(nx.titre)}</b>${esc([nx.jour,nx.moment].filter(Boolean).join(' · '))}<br><button type="button" class="btn gh" data-go="plan" data-id="${esc(nx.id)}">Voir la recette</button></div>`;
 $('alerts').innerHTML=h;
}
$('alerts').addEventListener('click',e=>{if(e.target.closest('[data-mzb]')){mzToList();return}const pk=e.target.closest('[data-pick]');if(pk){pickup(pk.dataset.pick);return}const fn=e.target.closest('[data-fin]');if(fn){const s=stock.find(x=>x.id===fn.dataset.fin);if(s){putStock({...s,lvl:'none',qty:'',d:'',p:false},`${s.n} : fini`);toast(s.n+' : fini')}return}const rb=e.target.closest('[data-rl]');if(rb){rb.dataset.rl.split(',').forEach(routBuy);return}const pp=e.target.closest('[data-prep]');if(pp){openPrep(pp.dataset.prep);return}const y=e.target.closest('[data-y]');if(y){const d=shift(-1),pl=plOf(d)||{act:'basket',h:''};setDay(d,y.dataset.y,pl.act,pl.h);toast('Noté, j’adapte les repas');renderAll();return}const b=e.target.closest('[data-go]');if(!b)return;if(b.dataset.go==='prep')location.hash='courses';else if(b.dataset.go==='plan')openPlan(b.dataset.id)});
// ---------- ACTIVITÉ / REPAS
const ACTS=[['repos','Repos'],['basket','Entraînement basket'],['perso','Séance perso'],['match','Match']];
const MEALS=[['pdj','Petit-déj'],['dej','Déjeuner'],['gouter','Goûter'],['diner','Dîner'],['recup','Après la séance']];
// ---------- SÉANCES : planning hebdo + exceptions du jour (annulée, sautée, rattrapage)
const DEFPLAN={};
let planning=S.load('planning',DEFPLAN);
const dkey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const shift=n=>{const d=new Date();d.setDate(d.getDate()+n);return d};
const ST={prevu:'prévue',fait:'faite',annule:'annulée',saute:'sautée',rattrapage:'rattrapage',change:'modifiée'};
// Pause basket (appli Sport) : le planning de la semaine ne compte plus pour le basket, sauf saisie à la main.
const pauseOn=d=>FoodBus.inPause(sport&&sport.pauses,dkey(d));
const plOf=d=>{const p=planning[d.getDay()];return p&&p.act&&p.act!=='repos'&&!(FoodBus.isClub(p.act)&&pauseOn(d))?p:null};
function dayOf(d){const k=dkey(d),pl=plOf(d),o=days[k];
 if(o&&o.st){if(o.st==='annule'||o.st==='saute')return{act:'repos',h:'',st:o.st,pl};return{act:o.act||(pl&&pl.act)||'basket',h:o.h||(o.src!=='ap'&&pl&&pl.h)||'',st:o.st,pl}}
 return pl?{act:pl.act,h:pl.h||'',st:'prevu',pl}:{act:'repos',h:'',st:'',pl:null}}
function setDay(d,st,act,h){const k=dkey(d);days[k]={st,act:act||'',h:h||'',upd:now()};const ks=Object.keys(days).sort();while(ks.length>90)delete days[ks.shift()];S.save('jours',days);log(`Séance du ${fmtD(k)} : ${ST[st]||st}`)}
function syncAct(){const t=dayOf(new Date());G.act=t.act;G.h=t.h;G.st=t.st}
function dayTxt(d,label){const x=dayOf(d);const nm=x.act==='repos'?'repos':ACTS.find(a=>a[0]===x.act)[1].toLowerCase()+(x.h?' à '+x.h:', heure inconnue');
 const st=x.st==='annule'||x.st==='saute'?`pas de séance (${x.pl?ACTS.find(a=>a[0]===x.pl.act)[1].toLowerCase()+' : ':''}séance ${ST[x.st]})`:x.st==='rattrapage'?nm+' (séance de rattrapage)':x.st==='prevu'?nm+' (prévue)':x.st?nm+' ('+ST[x.st]+')':nm;
 return `${label} ${DAYN[d.getDay()]} ${d.getDate()}/${d.getMonth()+1} : ${st}`}
const hm=(h,dh)=>{const [a,b]=h.split(':').map(Number);let m=a*60+b+dh*60;m=Math.max(0,Math.min(23*60+59,Math.round(m/15)*15));return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
function evening(){syncAct();if(G.act==='repos'||!G.h)return null;const s=+G.h.split(':')[0];if(s<17)return null;return{gouter:hm(G.h,-4),diner:hm(G.h,-2),recup:hm(G.h,1.75)}}
function defMeal(){syncAct();const n=new Date(),h=n.getHours()+n.getMinutes()/60;if(G.act!=='repos'&&G.h){const s=G.h.split(':').map(Number),sh=s[0]+s[1]/60;if(h>=sh-0.5&&h<sh+4)return'recup'}return h<10.5?'pdj':h<14.5?'dej':h<17.5?'gouter':'diner'}
function orgaTxt(){const e=evening();if(!e)return G.act!=='repos'&&!G.h?'Séance aujourd’hui, heure inconnue : touche « Modifier » pour l’indiquer.':'';return`Ce soir ${ACTS.find(a=>a[0]===G.act)[1].toLowerCase()} à ${G.h}${G.st==='rattrapage'?' (rattrapage)':''} : Crunch Mix vers ${e.gouter}, dîner léger vers ${e.diner}, collation de récup vers ${e.recup}.`}
function askYesterday(){const y=shift(-1),k=dkey(y),pl=plOf(y);if(!pl||(days[k]&&days[k].st))return'';return `<div class="alert info"><b>Hier, ${ACTS.find(a=>a[0]===pl.act)[1].toLowerCase()} à ${esc(pl.h)} : ça s’est passé comment ?</b><div class="chipset" style="margin-top:6px"><button type="button" class="chip" data-y="fait">Fait</button><button type="button" class="chip" data-y="annule">Annulé</button><button type="button" class="chip" data-y="saute">Je l’ai sauté</button></div></div>`}
// Charge du jour et des 7 derniers jours, d'après l'appli Sport ; jamais inventée.
const loadOf=d=>{const k=dkey(d),e=sport&&sport.days&&sport.days[k];return FoodBus.dayLoad(dayOf(d).act,e&&e.plan&&k<today()?null:e)}; // prévue mais jamais confirmée : inconnue
// Une séance encore à venir, ou seulement au planning et inconnue de Sport, ne compte pas dans les 7 jours.
const load7=()=>FoodBus.weekLoad([0,1,2,3,4,5,6].map(i=>{const d=shift(-i),x=dayOf(d),l=loadOf(d);return l.plan||(x.st==='prevu'&&(i===0||(sport&&!days[dkey(d)])))?{lvl:'repos'}:l}));
function renderCharge(){const el=$('charge'),t=new Date(),l=loadOf(t),p=pauseOn(t);el.hidden=!sport&&l.lvl==='repos';if(el.hidden)return;const w=load7();
 el.innerHTML=`Charge du jour : <b>${esc([FoodBus.loadTxt(l),l.min?l.min+' min':'',l.plan?'prévue':''].filter(Boolean).join(' · '))}</b><br>7 derniers jours : ${esc(FoodBus.loadTxt(w))}${w.n?` (${w.n} séance${w.n>1?'s':''})`:''}${p?`<br>Pause basket jusqu’au ${esc(fmtD(p.end))}`:''}`}
// Infos personnelles (prénoms, goûts, avis, magasins) : jamais dans ce code public, seulement sur le téléphone.
const LK=['ouA','nonA','ouB','nonB'];
const PF=()=>{const p=S.load('profil',{})||{},t=(v,d,n)=>String(v||d).slice(0,n);return{a:t(p.a,'Moi',30),b:t(p.b,'2e personne',30),sport:t(p.sport,'',60),gouts:t(p.gouts,'',2000),...Object.fromEntries(LK.map(k=>[k,t(p[k],'',1000)])),avis:p.avis&&typeof p.avis==='object'&&!Array.isArray(p.avis)?p.avis:{}}};
const WHO=()=>{const p=PF();return{g:p.a+' (1 pers.)',ge:p.a+' et '+p.b,e:p.b+' (1 pers.)'}};
// Étiquettes des notes : prénoms du téléphone, sinon mots neutres.
const NM=()=>{const p=S.load('profil',{})||{};return{a:String(p.a||'').slice(0,30)||'Toi',b:String(p.b||'').slice(0,30)||'L’autre personne'}};
const rateBox=(r,at)=>{const n=NM();return `<div class="rates" ${at}>${[['note',n.a],['note2',n.b]].map(([f,t])=>`<label>Note : ${esc(t)}<select data-nt="${f}"><option value="">Pas de note</option>${[10,9,8,7,6,5,4,3,2,1].map(v=>`<option value="${v}"${r&&r[f]===v?' selected':''}>${v}/10</option>`).join('')}</select></label>`).join('')}</div>`};
document.addEventListener('change',e=>{const f=e.target.dataset&&e.target.dataset.nt;if(!f)return;const b=e.target.closest('.rates'),v=ML.note(+e.target.value);let r=repas.find(x=>x.rid&&x.rid===b.dataset.rid);
 if(b.dataset.plr){const x=plan&&plan.items.find(y=>y.id===b.dataset.plr);if(x)r=mealOf(x)}
 if(!r)return;r[f]=v;saveMeals();toast(v?'Note enregistrée':'Note retirée');renderCourses();renderTastes();if(G.cooked&&G.cooked.rid===r.rid)renderDetail()});
// Plat coché dans le menu : il entre dans l'historique (sans toucher au stock) et peut être noté.
function mealOf(x){let r=x.rid&&repas.find(y=>y.rid===x.rid);if(r)return r;const t=plan&&plan.t||'';r=!x.rid&&repas.find(y=>y.rid&&y.t>=t&&norm(y.titre)===norm(x.titre));
 if(!r){r=x.old||{rid:'m'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),t:now(),titre:x.titre,repas:/d[ée]jeuner|midi/i.test(x.moment)?'dej':'diner',activite:'',h:'',note:null,note2:null,src:'menu'};repas.unshift(r)}
 x.rid=r.rid;delete x.old;S.save('plan',plan);saveMeals();return r}
function unMeal(x){const r=repas.find(y=>y.rid===x.rid);if(r&&r.src==='menu'){x.old=r;repas=repas.filter(y=>y!==r);saveMeals();delete x.rid}}
// Goûts envoyés à l'IA : tous les plats notés, pas seulement les derniers.
const tl=l=>l.slice(0,40).map(x=>`${x.titre} (${String(x.moy).replace('.',',')}/10)`).join(' ; ')||'rien pour l’instant';
function tasteCtx(){const t=ML.tastes(repas),p=PF();return [[p.a,t.a],[p.b,t.b]].filter(x=>x[1].total).map(([n,x])=>`GOÛTS DE ${n.toUpperCase()} D'APRÈS SES NOTES (${x.total} plats notés) — aimés : ${tl(x.aimes)}. À ÉVITER : ${tl(x.eviter)}.`).join('\n')||'GOÛTS D’APRÈS LES NOTES : aucune note pour l’instant.'}
// Ingrédients aimés ou non (v2.4). Seul : la liste de la personne. À deux : plat commun sans les refus de chacun, et la version de l'autre à part.
const eaters=()=>{const p=PF(),w=who(),a={nom:p.a,oui:ML.list(p.ouA),non:ML.list(p.nonA)},b={nom:p.b,oui:ML.list(p.ouB),non:ML.list(p.nonB)};return w==='g'?[a]:w==='e'?[b]:[a,b]};
function likeCtx(){const l=eaters();if(!l.some(x=>x.oui.length||x.non.length))return'';
 let t='INGRÉDIENTS (listes écrites par les personnes qui mangent, à respecter avant tout le reste) :\n'+l.map(x=>`- ${x.nom} : aime ${x.oui.join(', ')||'non précisé'} ; N'AIME PAS ${x.non.join(', ')||'rien de noté'}`).join('\n')+'\n';
 if(l.length===1)return t+`Repas pour ${l[0].nom} seulement : n'utilise aucun ingrédient de sa liste « n'aime pas », même en petite quantité ou caché dans une sauce.\n`;
 const s=ML.shared(l[0].non,l[1].non);if(!s.commun.length)return t;
 t+=`REPAS À DEUX : le plat commun ne contient AUCUN de ces ingrédients : ${s.commun.join(', ')}.\n`;
 for(const [x,k,o] of [[l[0],s.partA,l[1]],[l[1],s.partB,l[0]]])if(k.length)t+=`${x.nom} peut manger ${k.join(', ')} (seulement ${o.nom} n'en veut pas) : quand un de ces ingrédients va bien avec le plat, propose-le À PART, dans l'assiette de ${x.nom} uniquement, ou une deuxième version simple du plat, sans que l'autre portion y touche. Ne prive pas ${x.nom} de ce qui est dans sa liste « aime ».\n`;
 return t+`Mets ces ajouts dans « a_part » (ou « pour » = le prénom, dans un menu), jamais dans les ingrédients communs.\n`}
const refusedBy=n=>eaters().filter(x=>ML.refused(n,x.non)).map(x=>x.nom);
function renderTastes(){const t=ML.tastes(repas),n=NM(),l=(x,e)=>x.length?esc(x.slice(0,12).map(y=>y.titre+' ('+String(y.moy).replace('.',',')+')').join(' · '))+(x.length>12?` et ${x.length-12} autre(s)`:''):e;const el=$('tastes'),op=el.querySelector('details')?.open;
 el.innerHTML=[[n.a,t.a],[n.b,t.b]].map(([m,x])=>`<div class="tl"><b>${esc(m)}</b>${x.total?`<div><span>Aimés :</span> ${l(x.aimes,'aucun')}</div><div><span>À éviter :</span> ${l(x.eviter,'aucun')}</div>`:'<span>Aucun plat noté.</span>'}</div>`).join('')+(repas.some(r=>r.rid)?`<details${op?' open':''}><summary>Noter ou corriger un plat récent</summary>${repas.filter(r=>r.rid).slice(0,15).map(r=>`<div class="rt"><div class="nm">${esc(r.titre)}<small>${esc(stamp(r.t).split(' ')[0])}</small></div>${rateBox(r,`data-rid="${esc(r.rid)}"`)}</div>`).join('')}</details>`:'')}
function who(){const w=S.load('who','g');return ['g','ge','e'].includes(w)?w:'g'}
function renderGen(){
 renderStat();renderCharge();syncAct();if(!G.meal||(G.meal==='recup'&&G.act==='repos'))G.meal=defMeal();
 const ml=MEALS.filter(m=>m[0]!=='recup'||G.act!=='repos');
 $('ctx').textContent=[ml.find(m=>m[0]===G.meal)[1],WHO()[who()]].join(' · ');
 const hasPl=plOf(new Date());
 const opts=hasPl?[['prevu','Séance prévue'],['annule','Annulée'],['saute','Sautée']]:[['','Pas de séance'],['rattrapage','Séance de rattrapage']];
 const cur=G.st==='fait'||G.st==='change'?'prevu':G.st;
 $('act').innerHTML=opts.map(([k,t])=>`<button type="button" class="chip" data-st="${k}" aria-pressed="${cur===k}">${t}</button>`).join('');
 $('actTime').hidden=G.act==='repos';$('actH').value=G.h||'';
 {const t=[busNote(),orgaTxt()].filter(Boolean).join(' ');$('actNote').textContent=t;$('actNote').hidden=!t}
 $('meal').innerHTML=ml.map(([k,t])=>`<button type="button" class="chip" data-meal="${k}" aria-pressed="${G.meal===k}">${t}</button>`).join('');
 $('who').innerHTML=Object.entries(WHO()).map(([k,t])=>`<button type="button" class="chip" data-who="${k}" aria-pressed="${who()===k}">${esc(t)}</button>`).join('');
 renderProg();$('stocklist').innerHTML=stock.filter(s=>s.lvl!=='none'&&!reserved(s)).map(s=>`<option value="${esc(s.n)}">`).join('');
 $('go').disabled=!!G.busy;$('go').textContent=G.busy==='list'?'Je cherche des idées…':'Générer des recettes';
}
$('who').addEventListener('click',e=>{const b=e.target.closest('[data-who]');if(!b)return;S.save('who',b.dataset.who);renderGen()});
$('act').addEventListener('click',e=>{const b=e.target.closest('[data-st]');if(!b)return;const st=b.dataset.st,t=new Date();
 if(st===''){delete days[dkey(t)];S.save('jours',days)}else if(st==='prevu'){delete days[dkey(t)];S.save('jours',days)}else if(st==='rattrapage')setDay(t,'rattrapage','basket','20:30');else setDay(t,st);
 G.meal=null;renderAll()});
$('actH').addEventListener('change',e=>{const t=new Date(),x=dayOf(t);setDay(t,x.st==='rattrapage'?'rattrapage':'change',x.act,e.target.value);G.meal=null;renderAll()});

$('meal').addEventListener('click',e=>{const b=e.target.closest('[data-meal]');if(!b)return;G.meal=b.dataset.meal;G.mealT=Date.now();renderGen()});
// ---------- CONTEXTE POUR CLAUDE
const MEALRULE={pdj:'C’EST UN PETIT-DÉJEUNER : uniquement des préparations de petit-déjeuner (tartines, porridge, pancakes, crêpes, œufs brouillés ou au plat, omelette, bowl skyr-granola-fruits, smoothie, pain perdu, brioche…), sucrées ou salées, prêtes en 15 minutes maximum. Jamais un plat de déjeuner ou de dîner (pas de pâtes, riz, viande en sauce, gratin, curry…).',gouter:'C’EST UN GOÛTER : une collation simple, rapide (10 minutes maximum) et facile à emporter si besoin, sucrée ou sucrée-salée. Pas un plat.',recup:'C’EST LA COLLATION DE RÉCUPÉRATION APRÈS LA SÉANCE : prête en 10 minutes, légère et digeste, avec une protéine (laitage, œuf…), un féculent et un fruit. Pas un vrai repas.',dej:'C’est un déjeuner : un plat complet.',diner:'C’est un dîner : un plat complet.'};
const PORT=()=>{const p=PF();return{g:p.a+' (1 portion)',e:p.b+' (1 portion)',ge:p.a+' et '+p.b+' (2 portions)'}};
// Épices : liste à part, toujours envoyée ; une épice absente n'est jamais supposée présente.
function spiceCtx(){const l=stock.filter(s=>ML.isSpice(s)&&!reserved(s)),f=(k)=>l.filter(s=>s.lvl===k&&!s.na).map(s=>s.n).join(', ')||'aucun';if(!l.length)return'ÉPICES, HERBES SÈCHES ET CONDIMENTS : liste pas encore remplie. Ne suppose que sel et poivre ; signale tout le reste comme manquant.';
 return `ÉPICES, HERBES SÈCHES ET CONDIMENTS (liste tenue à la main) — en stock : ${f('ok')}. BIENTÔT FINIS (petites quantités seulement) : ${f('low')}. À vérifier : ${f('unk')}. FINIS : ${f('none')}. Sers-t'en pour varier les saveurs. Toute épice absente de « en stock » ou « bientôt finis » est à compter comme manquante.`}
function context(menu){
 const L=s=>{const ld=lim(s),d=daysTo(ld);return `- ${s.n} (${ZN[s.zone]||s.zone}) : ${LV[s.lvl]}${s.qty?', '+s.qty:''}${s.note&&s.note!=='date estimée'?`, remarque : ${s.note}`:''}${s.o?`, OUVERT le ${fmtD(s.o)}`:''}${ld?`, à finir avant le ${fmtD(ld)}${d<0?' (DÉPASSÉE)':d<=3?' (PROCHE)':''}`:''}${s.p?', À FINIR EN PRIORITÉ':''}`};
 const mk=norm($('must').value),free=s=>!reserved(s)||(mk&&norm(s.n)===mk);
 const std=stock.filter(s=>!ML.isSpice(s)),have=std.filter(s=>(s.lvl==='ok'||s.lvl==='low')&&free(s)),ver=std.filter(s=>s.lvl==='unk'&&free(s)),kept=stock.filter(s=>s.lvl!=='none'&&!free(s)),out=std.filter(s=>s.lvl==='none');
 const w=who(),meal=MEALS.find(m=>m[0]===G.meal)[1];
 syncAct();const act=[dayTxt(shift(-2),'avant-hier'),dayTxt(shift(-1),'hier'),dayTxt(new Date(),'AUJOURD’HUI'),dayTxt(shift(1),'demain')].join('\n')+`\nHeure actuelle : ${new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}.`;const ev=evening();
 const avis=PF().avis,fav=R.filter(r=>typeof avis[r[0]]==='string').map(r=>`${r[0]} ${r[1]} — ${avis[r[0]].slice(0,300)}`).join('\n');
 const carnet=R.filter(r=>r[2]==='c'||r[2]==='a').map(r=>`${r[0]} ${r[1]}`).join(' ; ');
 return `Tu es le cuisinier de Food Lab, l'assistant cuisine d'un foyer en France. Réponds en français.
REPAS DEMANDÉ : ${meal.toUpperCase()}. POUR : ${PORT()[w]}.
${MEALRULE[G.meal]||''}
ACTIVITÉ SPORTIVE DE ${PF().a.toUpperCase()}${PF().sport?' ('+PF().sport+')':''} — sers-t'en pour adapter les quantités et les sources d'énergie, sans en faire un long discours :
${act}
${FoodBus.loadRule(loadOf(new Date()),load7(),loadOf(shift(-1)))}${pauseOn(new Date())?`PAUSE BASKET jusqu'au ${fmtD(pauseOn(new Date()).end)} : pas d'entraînement ni de match de basket, sauf séance indiquée ci-dessus.\n`:''}RÈGLES D'ADAPTATION : jour de séance ou de match (rattrapage compris) : féculents plus généreux (complets loin de la séance, plus simples et digestes près de la séance), protéine à chaque repas, gras et fibres modérés dans les 3 h avant, hydratation. Jour de repos ou séance annulée ou sautée : féculents modérés, plus de légumes, protéines normales. Lendemain de séance ou de match : repas de récupération (protéines, féculents, fruits et légumes riches en eau). Veille de match : dîner digeste avec un peu plus de féculents.
${FoodBus.sleepRule(nightToday())}${ev?`ORGANISATION CE SOIR (séance à ${G.h}) : déjeuner complet ; goûter vers ${ev.gouter} : c'est le Crunch Mix programmé (+ un fruit frais si faim, rien à cuisiner) ; dîner léger et digeste vers ${ev.diner} (féculents, protéine maigre, peu de gras et de fibres) ; collation de récupération vers ${ev.recup}, prête en moins de 10 minutes (laitage ou protéine + féculent + fruit, et boire). Si le repas demandé est le dîner, c'est le dîner léger d'avant séance ; si c'est « Après la séance », c'est la collation de récupération.\n`:''}${routCtx()}Ne donne aucun calcul de calories et aucun conseil médical.
OBJECTIFS PERMANENTS, toujours les deux à la fois : 1) DIÉTÉTIQUE : assiettes équilibrées (légumes ou fruits à chaque repas, protéine de qualité, féculents ajustés à l'activité), cuissons légères, peu de friture et de sucre ajouté ; 2) ORIGINALITÉ : associations nouvelles, épices et cuisines du monde, textures, sans répéter les derniers repas. Le tout reste gourmand et dans ses goûts.
PROFILS : ${PF().gouts||'non précisés'}
LECTURE DU STOCK : une ligne = UN produit. Un nom composé est un seul produit déjà préparé (« bocal de tomates au basilic et au vinaigre » = des tomates déjà assaisonnées : ce n'est ni du basilic ni du vinaigre). Lis les remarques : « 2 boîtes de 120 g » = 240 g ; « égoutté » = poids sans le liquide. Les pâtes sont rangées par sorte (coquillettes, capellini…) : choisis la sorte qui convient au plat et écris son nom exact.
STOCK DISPONIBLE (déclaré, quantités approximatives) :
${have.map(L).join('\n')||'(vide)'}
À VÉRIFIER (présence signalée, quantité inconnue) : ${ver.map(s=>s.n).join(', ')||'aucun'}
RÉSERVÉS AUX PRÉPARATIONS DE PETITS-DÉJEUNERS ET GOÛTERS (INTERDIT de les utiliser, même un peu ; considère qu'ils ne sont pas en stock) : ${kept.map(s=>s.n).join(', ')||'aucun'}
ÉPUISÉS (ne pas utiliser) : ${out.map(s=>s.n).join(', ')||'aucun'}
${spiceCtx()}
Ingrédients de base supposés présents : sel, poivre, eau, huile de cuisson.
FAVORIS NOTÉS DU FOYER :
${fav}
CARNET DU FOYER (titres, pour t'inspirer si c'est faisable) : ${carnet}
${likeCtx()}${tasteCtx()}
Tiens compte des goûts des personnes qui mangent : ne propose pas un plat « à éviter » ni un plat très proche ; inspire-toi des plats aimés sans les recopier.
${planLeft().length?menu?'REPAS DU MENU PRÉCÉDENT PAS ENCORE CUISINÉS (leurs ingrédients sont peut-être achetés : réutilise-les dans des plats DIFFÉRENTS) : '+planLeft().map(x=>x.titre).join(' ; ')+'\n':'REPAS DÉJÀ PRÉVUS AU MENU (leurs ingrédients ont été achetés pour eux, garde-les si possible) : '+planLeft().map(x=>x.titre).join(' ; ')+'\n':''}${orders.length?'EN COMMANDE (pas encore récupéré, ne pas racheter ; utilisable à partir du retrait) : '+orders.map(o=>o.items.map(a=>a.nom).join(', ')+(o.when?' (retrait '+stamp(o.when)+')':'')).join(' ; ')+'\n':''}DERNIERS REPAS CUISINÉS (avec notes sur 10 si données, pour éviter de répéter) :
${repas.slice(0,15).map(r=>'- '+r.titre+([[PF().a,r.note],[PF().b,r.note2]].filter(x=>ML.note(x[1])).map((x,i)=>(i?', ':' : ')+x[0]+' '+x[1]+'/10').join(''))).join('\n')||'aucun pour l’instant'}`;
}
// ---------- GÉNÉRATION
function setBusy(b){G.busy=b;renderGen();renderProps()}
async function generate(){
 if(!apiKey()){G.err='Ajoute d’abord ta clé API Claude dans Réglages.';return renderProps()}
 const must=$('must').value.trim();
 G.props=null;G.detail=null;G.cooked=null;G.err='';$('detail').innerHTML='';setBusy('list');
 const urg=urgent().map(s=>s.n);
 const prompt=context()+`

DEMANDE : propose exactement 4 recettes différentes (styles et techniques variés), qui correspondent STRICTEMENT au type de repas demandé (${MEALS.find(m=>m[0]===G.meal)[1]}), toutes conformes aux deux objectifs permanents : 2 qui revisitent ses goûts connus, 2 plus audacieuses, réalisables MAINTENANT avec le stock disponible. Au plus 1 ingrédient secondaire manquant par recette, à signaler (zéro de préférence). N'utilise pas les produits épuisés.
${urg.length?'Utilise en priorité ces produits à consommer vite : '+urg.join(', ')+'.':''}
${must?'OBLIGATOIRE : chacune des 4 recettes doit utiliser « '+must+' ».':''}
Si une recette correspond à une fiche du carnet, indique son code (ex. F43).
Réponds uniquement en JSON : {"recettes":[{"titre":"…","duree_min":25,"pourquoi":"une phrase : ce qu'elle utilise du stock et pourquoi elle convient à l'activité du jour","ingredients_stock":["noms exacts du stock utilisés"],"manque":["ingrédient manquant éventuel"],"a_part":"ce qui est servi à part et pour qui, sinon vide","fiche":"F43 ou vide"}]}`;
 try{const r=await ask(prompt,SCH_LIST);G.props=(r&&Array.isArray(r.recettes)?r.recettes:[]).slice(0,4).map(checkProp);if(!G.props.length)G.err='Pas de proposition reçue, réessaie.';G.must=must}
 catch(e){G.err=errText(e)}
 setBusy(false);try{localStorage.setItem('foodlab-props',JSON.stringify({props:G.props,t:Date.now()}))}catch(e){}
}
// Contrôle fait par l'appli, sans se fier seulement à l'IA : stock réel et réserve.
function takes(name){const s=findStock(name);return !!(s&&s.lvl!=='none'&&reserved(s)&&norm(s.n)!==norm(G.must||$('must').value))}
function checkProp(p){const ko=(p.ingredients_stock||[]).filter(n=>{const s=findStock(n);return !s||s.lvl==='none'||takes(n)});if(!ko.length)return p;return{...p,ingredients_stock:p.ingredients_stock.filter(n=>!ko.includes(n)),manque:[...new Set([...(p.manque||[]).filter(Boolean),...ko])]}}
const partOf=r=>(Array.isArray(r&&r.a_part)?r.a_part:[]).filter(x=>x&&x.nom);
function checkRecipe(r){const one=x=>{if(BASICS.includes(norm(x.nom))||/^huile/.test(norm(x.nom)))return x;const s=findStock(x.nom);if(!s||s.lvl==='none')return{...x,stock:'non'};if(takes(x.nom))return{...x,stock:'non',res:true};return s.lvl==='unk'?{...x,stock:'verifier'}:x};return{...r,ingredients:(r.ingredients||[]).map(one).map(x=>{const q=refusedBy(x.nom);return q.length?{...x,refus:q.join(' et ')}:x}),a_part:partOf(r).map(one)}}
function renderProps(){
 const el=$('props');
 if(G.busy==='list'){el.innerHTML='<p class="wait">Je regarde ton stock et ta journée…</p>';return}
 if(G.err){el.innerHTML=`<div class="alert info">${esc(G.err)}</div>`;return}
 if(!G.props){el.innerHTML='';return}
 el.innerHTML=`<h2>4 idées pour toi <small>touche pour la recette</small></h2>`+G.props.map((p,i)=>`<button type="button" class="prop" data-p="${i}" aria-pressed="${G.detail&&G.detail.i===i}"><h3>${esc(p.titre)}</h3><div class="meta">${p.duree_min?esc(p.duree_min)+' min':''}${p.fiche?' · fiche '+esc(p.fiche):''}</div><p>${esc(p.pourquoi)}</p>${p.a_part?`<div class="meta">À part : ${esc(p.a_part)}</div>`:''}${(k=>k.length?`<div class="miss">Attention, ingrédient refusé : ${esc(k.join(', '))}</div>`:'')((p.ingredients_stock||[]).filter(n=>refusedBy(n).length))}${p.manque&&p.manque.filter(Boolean).length?`<div class="miss">Manque : ${esc(p.manque.filter(Boolean).join(', '))}</div>`:''}</button>`).join('');
}
$('go').addEventListener('click',generate);
$('props').addEventListener('click',e=>{const b=e.target.closest('[data-p]');if(b)openRecipe(+b.dataset.p)});
function openPlan(id){const x=planLeft().find(y=>y.id===id)||(plan&&plan.items||[]).find(y=>y.id===id);if(!x)return;location.hash='cuisiner';G.props=null;G.err='';openP({titre:x.titre,pourquoi:x.pourquoi,fiche:'',planId:x.id},null)}
function openRecipe(i){const p=G.props&&G.props[i];if(p)openP(p,i)}
async function openP(p,i){
 if(!p||G.busy)return;if(!apiKey()){G.err='Ajoute d’abord ta clé API Claude dans Réglages.';return renderProps()}G.cooked=null;G.detail={i,p,r:null};renderDetail(true);
 const prompt=context()+`

RECETTE CHOISIE : « ${p.titre} » (${p.pourquoi})${p.fiche?' — fiche '+p.fiche+' du carnet':''}.
Donne la recette complète et précise pour les portions demandées : quantités en grammes ou unités, ordre des cuissons, indices de cuisson et de texture, températures à cœur pour viandes et volailles si utile. Ajoute un conseil lié à l'activité du jour (moment de manger, portion, collation). Indique pour chaque ingrédient s'il est en stock. « a_part » : liste vide si tout le monde mange la même chose.
Réponds uniquement en JSON : {"titre":"…","portions":"…","duree":"…","ingredients":[{"nom":"nom exact du stock si possible","quantite":"…","stock":"oui|verifier|non"}],"a_part":[{"pour":"prénom","nom":"ingrédient servi à cette personne seulement","quantite":"…","stock":"oui|verifier|non","comment":"quand et comment l'ajouter dans son assiette"}],"etapes":["…"],"conseil_activite":"…","astuce":"variante ou astuce utile","conservation":"restes : conservation et réchauffage"}`;
 try{const r=checkRecipe(await ask(prompt,SCH_RECIPE));if(G.detail&&G.detail.p===p){G.detail.r=r;renderDetail()}}
 catch(e){if(G.detail&&G.detail.p===p){G.detail.err=errText(e);renderDetail()}}
}
function lvlDown(l){return{ok:'low',low:'none',unk:'low',none:'none'}[l]||'low'}
async function cookAuto(d){const ing=[...(d.r.ingredients||[]),...partOf(d.r)],seen=new Set();const used=ing.filter(x=>!x.res).map(x=>({s:findStock(x.nom),q:x.quantite||'',n:x.nom})).filter(c=>c.s&&!ML.isSpice(c.s)&&!seen.has(c.s.id)&&seen.add(c.s.id));
 G.cooked='busy';renderDetail();let maj=null;
 if(used.length&&apiKey()){try{const r=await ask(`Mets à jour un stock de cuisine après une recette. Pour chaque produit, estime ce qu'il reste après avoir retiré la quantité utilisée. « reste » : quantité restante lisible (ex. « 200 g », « 3 », « ≈ ½ pot ») ou vide si inconnue ; « niveau » : ok (il en reste assez pour un autre usage), low (il en reste un peu), none (épuisé). Si la quantité en stock est inconnue, baisse prudemment d'un cran. Lis la remarque : elle peut donner le format (« 2 » + « 120 g égoutté » = 2 boîtes de 120 g égoutté).
RECETTE : ${d.r.titre||d.p.titre} (${d.r.portions||''})
PRODUITS (id | nom | niveau actuel | quantité en stock | remarque | quantité utilisée) :
${used.map(c=>`${c.s.id} | ${c.s.n} | ${LV[c.s.lvl]} | ${c.s.qty||'inconnue'} | ${c.s.note||'aucune'} | ${c.q||'inconnue'}`).join('\n')}
Réponds uniquement en JSON : {"maj":[{"id":"…","reste":"…","niveau":"ok|low|none"}]}`,SCH_COOK);maj=r.maj||[]}catch(e){maj=null}}
 const prev=[],ch=[];for(const c of used){const m=maj&&maj.find(x=>x.id===c.s.id);const lvl=m&&LV[m.niveau]?m.niveau:lvlDown(c.s.lvl);const qty=lvl==='none'?'':(m?m.reste:c.s.qty)||'';
  if(lvl===c.s.lvl&&qty===(c.s.qty||''))continue;prev.push({...c.s});const op=lvl!=='none'&&!c.s.o&&SL.openDays(c.s.n,c.s.zone)&&!mzFood(c.s);putStock({...c.s,lvl,qty,p:lvl==='none'?false:c.s.p,...(op?{o:today()}:{})});ch.push({n:c.s.n,avant:[LV[c.s.lvl],c.s.qty].filter(Boolean).join(', '),apres:[LV[lvl],qty].filter(Boolean).join(', ')})}
 const titre=d.r.titre||d.p.titre,px=d.p.planId&&plan&&plan.items&&plan.items.find(y=>y.id===d.p.planId&&y.done&&y.rid),old=px&&repas.find(y=>y.rid===px.rid),rid=old?old.rid:'r'+Date.now().toString(36);
 if(old){old.src='';old.titre=titre}else repas.unshift({rid,t:now(),titre,repas:G.meal,activite:G.act,h:G.h||'',note:null,note2:null});saveMeals();markPlanDone(d.p.planId,titre,rid);
 log(`Repas cuisiné : ${titre}${ch.length?' — stock mis à jour ('+ch.map(x=>x.n+' : '+x.apres).join(', ')+')':''}`);G.cooked={ch,prev,rid};toast('Bon appétit ! Stock mis à jour');renderDetail();renderAll()}
function renderDetail(scroll){
 renderProps();const el=$('detail');const d=G.detail;if(!d){el.innerHTML='';return}
 if(d.err){el.innerHTML=`<div class="alert info">${esc(d.err)}</div>`;return}
 if(!d.r){el.innerHTML=`<div class="recipe"><h3>${esc(d.p.titre)}</h3><p class="wait">J’écris la recette…</p></div>`;if(scroll)el.scrollIntoView({behavior:'smooth',block:'start'});return}
 const r=d.r,ing=Array.isArray(r.ingredients)?r.ingredients:[],et=Array.isArray(r.etapes)?r.etapes:[];
 const part=partOf(r),missing=[...ing,...part].filter(x=>x.stock==='non');
 let h=`<div class="recipe"><h3>${esc(r.titre||d.p.titre)}</h3><div class="note">${esc([r.portions,r.duree].filter(Boolean).join(' · '))}</div>
 <h4>Ingrédients</h4><ul>${ing.map(x=>`<li${x.stock==='non'?' class="no"':''}>${esc(x.quantite)} ${esc(x.nom)}${x.res?' (réservé petits-déj et goûters : à acheter en plus)':x.stock==='non'?' (à acheter)':x.stock==='verifier'?' (à vérifier)':''}${x.refus?` <b class="no">(${esc(x.refus)} n’aime pas : ne l’ajoute pas au plat commun)</b>`:''}</li>`).join('')}</ul>
 ${part.length?`<h4>À part</h4><ul>${part.map(x=>`<li><b>Pour ${esc(x.pour)} :</b> ${esc(x.quantite)} ${esc(x.nom)}${x.stock==='non'?' (à acheter)':x.stock==='verifier'?' (à vérifier)':''}${x.comment?'. '+esc(x.comment):''}</li>`).join('')}</ul>`:''}
 <h4>Étapes</h4><ol>${et.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>
 ${r.conseil_activite?`<div class="tip"><b>Avec ta journée :</b> ${esc(r.conseil_activite)}</div>`:''}
 ${r.astuce?`<p class="note"><b>Astuce :</b> ${esc(r.astuce)}</p>`:''}${r.conservation?`<p class="note"><b>Restes :</b> ${esc(r.conservation)}</p>`:''}
 <div class="acts">${G.cooked?'':'<button type="button" class="btn acc" data-r="cook">Je l’ai cuisinée</button>'}${missing.length?`<button type="button" class="btn gh" data-r="buy">Ajouter les ${missing.length} manquants aux courses</button>`:''}<button type="button" class="btn gh" data-r="copy">Copier la recette</button></div>`;
 if(G.cooked==='busy')h+=`<p class="wait">Je mets le stock à jour…</p>`;
 else if(G.cooked){const c=G.cooked;h+=`<div class="tip"><b>Stock mis à jour tout seul</b><ul style="margin:6px 0 0">${c.ch.length?c.ch.map(x=>`<li>${esc(x.n)} : ${esc(x.avant)} → ${esc(x.apres)}</li>`).join(''):'<li>Aucun produit du stock reconnu dans cette recette.</li>'}</ul></div><div class="t" style="margin:12px 0 0;font-weight:500">Vos notes du plat (pour que je connaisse vos goûts)</div>${rateBox(repas.find(x=>x.rid===c.rid),`data-rid="${esc(c.rid)}"`)}<div class="note" style="margin-top:6px">Les épices ne baissent pas toutes seules : change-les dans Stock → Mes épices.</div><div class="acts">${c.ch.length?'<button type="button" class="btn gh" data-r="undo">Annuler la mise à jour</button>':''}<button type="button" class="btn gh" data-r="fix">Corriger dans le Stock</button></div>`}
 el.innerHTML=h+'</div>';if(scroll)el.scrollIntoView({behavior:'smooth',block:'start'});
}
$('detail').addEventListener('click',async e=>{
 const d=G.detail;if(!d||!d.r)return;
 const ck=e.target.closest('[data-ck]');if(ck){G.cooked[+ck.dataset.ck].v=ck.dataset.v;renderDetail();return}
 const a=e.target.closest('[data-r]')?.dataset.r;const ing=[...(d.r.ingredients||[]),...partOf(d.r).map(x=>({...x,nom:x.nom}))];
 if(a==='cook'){if(G.cooked)return;cookAuto(d)}
 else if(a==='undo'){const c=G.cooked;if(!c||!c.prev)return;for(const p of c.prev)putStock(p);log(`Mise à jour du stock annulée (${d.r.titre||d.p.titre})`);c.ch=[];c.prev=null;toast('Stock remis comme avant');renderDetail()}
 else if(a==='fix'){location.hash='stock'}
 else if(a==='buy'){const m=ing.filter(x=>x.stock==='non');m.forEach(x=>addCourse(x.nom,x.quantite,null,true,{pour:d.r.titre||d.p.titre}));toast(m.length+' article(s) ajouté(s) aux courses');log(`Courses : manquants de « ${d.r.titre} » ajoutés`)}
 else if(a==='copy'){const r=d.r;const t=`${r.titre}\n${[r.portions,r.duree].filter(Boolean).join(' · ')}\n\nIngrédients\n${ing.map(x=>'- '+x.quantite+' '+x.nom+(x.pour?' (à part, pour '+x.pour+')':'')).join('\n')}\n\nÉtapes\n${(r.etapes||[]).map((x,i)=>(i+1)+'. '+x).join('\n')}${r.conseil_activite?'\n\n'+r.conseil_activite:''}`;try{await navigator.clipboard.writeText(t);toast('Recette copiée')}catch(err){toast('Copie refusée par le navigateur')}}
});
// ---------- STOCK
function renderStock(){
 $('sf').innerHTML=[['all','Tout'],['prio','À finir'],['unk','À vérifier'],['open','Ouverts'],['nodate','Sans date'],['res','Réservés']].map(([k,t])=>`<button type="button" class="chip" data-sf="${k}" aria-pressed="${sFilter===k}">${t}</button>`).join('');
 const q=norm($('sq').value);
 const f=s=>sFilter==='all'||(sFilter==='prio'?s.p||soon(s):sFilter==='res'?reserved(s):sFilter==='open'?!!s.o&&s.lvl!=='none':sFilter==='nodate'?(s.zone==='frigo'||s.zone==='fl')&&s.lvl!=='none'&&!s.d:s.lvl===sFilter);
 const own=s=>sFilter==='all'&&!q&&open!==s.id&&ML.isSpice(s);let items=stock.filter(s=>(!q||norm(s.n).includes(q))&&f(s)&&!s.na&&!own(s));{const l=stock.filter(s=>ML.isSpice(s)&&s.lvl!=='none'),b=stock.filter(s=>ML.isSpice(s)&&!s.na&&(s.lvl==='low'||s.lvl==='none')).length;$('spN').textContent=l.length?`${l.length} chez toi${b?` · ${b} à racheter`:''}`:'Coche ce que tu as : épices, herbes, condiments'}
 $('slist').innerHTML=ZONES.map(([z,t])=>{const its=items.filter(s=>s.zone===z).sort((a,b)=>((daysTo(lim(a))??99)-(daysTo(lim(b))??99))||(b.p-a.p)||a.n.localeCompare(b.n,'fr'));if(!its.length)return'';return `<h2>${t} <small>${its.length}</small></h2>`+its.map(rowHTML).join('')}).join('')||`<p class="empty">${stock.length?'Aucun produit ne correspond.':'Aucun produit pour l’instant.'}</p>`;
 $('log').innerHTML=journal.slice(0,25).map(j=>`<li>${esc(stamp(j.t))} · ${esc(j.txt)}</li>`).join('')||'<li>Rien pour l’instant.</li>';
}
function rowHTML(s){
 const ld=lim(s),dd=daysTo(ld);const dtxt=(s.o?`ouvert le ${fmtD(s.o)}${ld?' · ':''}`:'')+(ld?(dd<0?`${s.o&&ld!==s.d?'à vérifier, ouvert depuis longtemps':'date dépassée'} (${fmtD(ld)})`:dd===0?'à consommer aujourd’hui':dd<=dlcN()?`à consommer d’ici ${dd} j (${fmtD(ld)})`:`date ${fmtD(ld)}`):'');
 const res=reserved(s),sub=[s.qty,s.note,res?'réservé petits-déj et goûters':''].filter(Boolean).map(esc).join(' · ');
 const ed=open===s.id?`<div class="ed">
  <div class="full lvls">${Object.entries(LV).map(([k,v])=>`<button type="button" class="l-${k}" data-lvl="${k}" aria-pressed="${s.lvl===k}">${v}</button>`).join('')}</div>
  <div><label for="e-q">Quantité</label><input id="e-q" data-f="qty" value="${esc(s.qty)}" placeholder="ex. 3, ≈200 g"></div>
  <div><label for="e-d">Date limite (DLC/DDM)</label><input id="e-d" type="date" data-f="d" value="${esc(s.d)}"></div>
   ${s.zone==='congel'?'':`<div class="full opn"><button type="button" class="btn" data-act="open" aria-pressed="${!!s.o}">${s.o?'Pas ouvert, annuler':'Je viens de l’ouvrir'}</button>${s.o?`<label>À finir en <input data-f="od" inputmode="numeric" aria-label="Jours après ouverture" value="${s.od||SL.openDays(s.n,s.zone)||''}" placeholder="?"> jours (l’emballage a raison)</label>`:''}</div>`}
   <div><label for="e-z">Zone</label><select id="e-z" data-f="zone">${ZONES.map(([z,t])=>`<option value="${z}"${s.zone===z?' selected':''}>${t}</option>`).join('')}</select></div>
  <div><label for="e-n">Note</label><input id="e-n" data-f="note" value="${esc(s.note)}" placeholder="ex. 120 g égoutté"></div>
  <div class="full" style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn acc" data-act="buy">Ajouter aux courses</button><button type="button" class="btn gh" data-act="res" aria-pressed="${res}">${res?'Ne plus réserver':'Réserver aux petits-déj et goûters'}</button><button type="button" class="btn gh" data-act="del">Supprimer</button><button type="button" class="btn gh" data-act="close">Fermer</button></div>
 </div>`:'';
 return `<div class="row" data-id="${esc(s.id)}"><div class="rh"><span class="dot l-${esc(s.lvl)}"></span><span class="nm">${esc(s.n)}${dtxt?`<small class="${dd!=null&&dd<=dlcN()&&s.zone!=='congel'?'late':''}">${esc(dtxt)}</small>`:''}${sub?`<small>${sub}</small>`:''}</span>
 <button type="button" class="ic" data-act="prio" aria-pressed="${!!s.p}" aria-label="À finir en priorité" title="À finir en priorité">★</button>
 <button type="button" class="lv l-${esc(s.lvl)}" data-act="cycle" aria-label="Niveau : ${LV[s.lvl]||''}, toucher pour changer">${LV[s.lvl]||'?'}</button>
 <button type="button" class="ic" data-act="edit" aria-expanded="${open===s.id}" aria-label="Modifier ${esc(s.n)}">✎</button></div>${ed}</div>`;
}
const CYC={ok:'low',low:'none',none:'ok',unk:'ok'};
$('v-stock').addEventListener('click',e=>{
 const f=e.target.closest('[data-sf]');if(f){sFilter=f.dataset.sf;renderStock();return}
 const row=e.target.closest('.row');if(!row)return;const s=stock.find(x=>x.id===row.dataset.id);if(!s)return;
 const lv=e.target.closest('[data-lvl]');if(lv){const l=lv.dataset.lvl;putStock({...s,lvl:l},`${s.n} : ${LV[l]}`);return}
 const a=e.target.closest('[data-act]')?.dataset.act;
 if(a==='cycle'){const l=CYC[s.lvl]||'ok';putStock({...s,lvl:l},`${s.n} : ${LV[l]}`)}
  else if(a==='open'){const v={...s,o:s.o?'':today()};delete v.od;if(!v.o)delete v.o;putStock(v,`${s.n} : ${v.o?'ouvert':'pas ouvert'}`)}
  else if(a==='prio'){putStock({...s,p:!s.p},`${s.n} : ${s.p?'retiré des priorités':'à finir en priorité'}`)}
 else if(a==='res'){const v=!reserved(s);putStock({...s,r:v},`${s.n} : ${v?'réservé aux petits-déj et goûters':'utilisable dans les recettes'}`)}
 else if(a==='edit'||a==='close'){open=open===s.id?null:s.id;renderStock();if(open)row.scrollIntoView({block:'nearest'})}
 else if(a==='del'){if(row.dataset.arm){open=null;delStock(s.id,`${s.n} supprimé du stock`)}else{row.dataset.arm=1;e.target.textContent='Confirmer la suppression'}}
 else if(a==='buy'){addCourse(s.n,'',RAY[s.zone]||'Épicerie')}
});
$('v-stock').addEventListener('change',e=>{const f=e.target.dataset.f;if(!f)return;const row=e.target.closest('.row');const s=stock.find(x=>x.id===row?.dataset.id);if(!s)return;const v=e.target.value.trim();if(String(s[f]||'')===v)return;if(f==='od'){const n=Math.round(+v.replace(',','.'));if(v&&!(n>0&&n<400))return toast('Écris un nombre de jours');const x={...s,od:n};if(!v)delete x.od;putStock(x,`${s.n} : à finir ${v?n+' jours après ouverture':'selon le conseil'}`);return}
 const y={...s,[f]:v},l=f==='qty'||(f==='note'&&s.lvl==='unk')?SL.level(s.n,SL.amount(y)):null;if(l)y.lvl=l;if(l==='none'){delete y.o;delete y.od}
 putStock(y,`${s.n} : ${f==='qty'?'quantité '+(v||'effacée')+(l?' ('+LV[l]+')':''):f==='d'?'date limite '+(v?fmtD(v):'effacée'):f==='zone'?'déplacé vers '+ZN[v]:'note modifiée'}`)});
$('sq').addEventListener('input',renderStock);
$('sa-z').innerHTML=ZONES.map(([z,t])=>`<option value="${z}">${t}</option>`).join('');
$('sadd').addEventListener('submit',e=>{e.preventDefault();const n=$('sa-n').value.trim();if(!n)return;if(MZ.match(n,maison)){mzBuy(n,'');$('sa-n').value='';location.hash='maison';return}let id=slug(n);if(stock.some(s=>s.id===id))id+='-'+Date.now().toString(36);putStock({id,n,zone:$('sa-z').value,lvl:'ok',qty:'',d:'',p:false,note:''},`${n} ajouté (${ZN[$('sa-z').value]})`);$('sa-n').value='';open=id;toast(ML.isSpice(stock.find(x=>x.id===id))?n+' ajouté dans Mes épices':n+' ajouté : touche ✎ pour sa date')});
// ---------- MES ÉPICES (v2.2) : ce sont des produits du stock, vus comme une liste à cocher. Seule la main change leur état.
const SPL=[['ok','J’en ai','l-ok'],['low','Bientôt fini','l-low'],['none','Fini','l-none'],['na','Je n’en ai pas','l-na']];
const spSt=s=>!s||s.na?'na':s.lvl;
const spToBuy=()=>stock.filter(s=>ML.isSpice(s)&&!s.na&&(s.lvl==='low'||s.lvl==='none')&&!onList(s.n));
function renderEpices(){const b=spToBuy();$('spBuy').innerHTML=b.length?`<div class="alert shop"><b>À racheter</b>${esc(b.map(s=>s.n+(s.lvl==='none'?' (fini)':'')).join(', '))}<br><button type="button" class="btn" data-spb="*">Ajouter aux courses</button></div>`:'';
 $('spList').innerHTML=ML.spiceRows(stock).map(c=>`<h3 class="ray">${esc(c.cat)} <span class="q">${c.rows.filter(x=>x.s&&x.s.lvl!=='none').length} / ${c.rows.length}</span></h3>`+c.rows.map(x=>{const st=spSt(x.s),k=`data-sid="${esc(x.s?x.s.id:'')}" data-cat="${esc(x.id)}"`;
  if(st==='na')return `<div class="sp" ${k}><div class="sph"><span class="nm">${esc(x.n)}</span>${x.id?'':`<button type="button" class="ic" data-spx aria-label="Retirer ${esc(x.n)}">✕</button>`}<button type="button" class="btn" data-ss="ok" aria-label="J’en ai : ${esc(x.n)}">J’en ai</button></div></div>`;
  const sub=[st==='unk'?'à vérifier':'',x.s.qty,x.s.d?'date '+fmtD(x.s.d):'',reserved(x.s)?'réservé petits-déj et goûters':''].filter(Boolean).join(' · '),buy=st==='low'||st==='none';
  return `<div class="sp on" ${k}><div class="sph"><span class="dot l-${st}"></span><span class="nm">${esc(x.n)}${sub?`<small>${esc(sub)}</small>`:''}</span>${buy?onList(x.n)?'<small class="note" style="margin:0">Sur ta liste</small>':`<button type="button" class="btn" data-spb="${esc(x.s.id)}">+ Courses</button>`:''}${x.id?'':`<button type="button" class="ic" data-spx aria-label="Retirer ${esc(x.n)}">✕</button>`}</div><div class="lvls">${SPL.map(([v,t,c])=>`<button type="button" class="${c}" data-ss="${v}" aria-pressed="${st===v}">${t}</button>`).join('')}</div></div>`}).join('')).join('')}
function newSpice(n,x){let id=slug(n);if(stock.some(s=>s.id===id))id+='-'+Date.now().toString(36);return{id,n,zone:'plac',lvl:'ok',qty:'',d:'',p:false,note:'',ep:true,...x}}
function setSpice(sid,cat,st){let s=stock.find(x=>x.id===sid);const c=ML.SPICES.flatMap(x=>x.l).find(x=>x.id===cat);if(!s&&c)s=stock.find(x=>ML.spiceId(x.n,x.zone)===cat)||newSpice(c.n);if(!s)return;
 const v=st==='na'?{...s,lvl:'none',na:true}:{...s,lvl:st};if(st!=='na')delete v.na;if(v.ep===false)delete v.ep;putStock(v,`${s.n} : ${SPL.find(x=>x[0]===st)[1].toLowerCase()}`)}
$('v-epices').addEventListener('click',e=>{const b=e.target.closest('[data-spb]');if(b){let n=0;for(const s of spToBuy())if((b.dataset.spb==='*'||b.dataset.spb===s.id)&&addCourse(s.n,'','Épicerie',true))n++;log(`Courses : ${n} épice(s) ou condiment(s) ajouté(s)`);toast(n+' article(s) ajouté(s) aux courses');renderAll();return}
 const row=e.target.closest('.sp');if(!row)return;
 if(e.target.closest('[data-spx]')){const s=stock.find(x=>x.id===row.dataset.sid);if(!s)return;if(s.na)delStock(s.id,`${s.n} retiré de Mes épices`);else{putStock({...s,ep:false},`${s.n} : rangé dans ${ZN[s.zone]}`);toast(s.n+' reste dans ton stock : '+ZN[s.zone])}return}
 const st=e.target.closest('[data-ss]');if(st)setSpice(row.dataset.sid,row.dataset.cat,st.dataset.ss)});
$('spAdd').addEventListener('submit',e=>{e.preventDefault();const n=$('spNew').value.trim();if(!n)return;const cat=ML.spiceId(n),s=stock.find(x=>norm(x.n)===norm(n)&&x.zone!=='fl'&&x.zone!=='congel')||(cat&&stock.find(x=>ML.isSpice(x)&&ML.spiceId(x.n,x.zone)===cat));
 putStock(s?{...s,ep:true,lvl:s.lvl==='none'||s.na?'ok':s.lvl}:newSpice(n),`${n} ajouté dans Mes épices`);$('spNew').value='';toast(n+' : dans Mes épices')});
// ---------- LA MAISON (v2.3) : papier toilette, lessive… et aliments utilisés hors recettes (lait du matin).
let maison=(()=>{const l=S.load('maison',null);return Array.isArray(l)?l.map(x=>MZ.clean(x,today())).filter(Boolean):MZ.first(today())})(),mzOpen=null;
const mzSave=()=>S.save('maison',maison),mzOn=()=>maison.filter(i=>!i.off);
const fresh=s=>{const x={...s};delete x.o;delete x.od;return x}; // un nouveau paquet n'est pas ouvert
const mzStock=i=>i.food?findStock(i.n):null;
const mzFood=s=>mzOn().some(i=>i.food&&i.w&&(mzStock(i)||{}).id===s.id);
function mzLeft(i){if(!i.food)return MZ.left(i,today());const s=mzStock(i);if(!s)return null;if(s.lvl==='none')return 0;const a=SL.amount(s);return a&&a.u===i.u?a.v:null}
const mzDays=i=>MZ.daysFor(mzLeft(i),i.w);
const mzNeed=()=>mzOn().filter(i=>{const l=mzLeft(i),d=mzDays(i);return l===0||(d!=null&&d<=MZ.LEAD)});
const mzName=i=>{const s=mzStock(i);return s?s.n:i.n};
const mzListed=i=>onList(mzName(i))||courses.some(c=>!c.done&&!i.food&&(MZ.match(c.n,maison)||{}).id===i.id);
const mzTodo=()=>mzNeed().filter(i=>!mzListed(i));
function mzPut(i){const k=maison.findIndex(x=>x.id===i.id);if(k>=0)maison[k]=i;else maison.push(i);mzSave()}
// Chaque jour, l'usage hors recettes est retiré du stock alimentaire, une seule fois par jour.
function mzDay(){let ch=false;for(const i of mzOn().filter(x=>x.food)){const r=MZ.drip(i,today());if(r.i.last===i.last&&r.i.acc===i.acc)continue;mzPut(r.i);const s=mzStock(i),a=s&&s.lvl!=='none'&&SL.amount(s);if(!r.use||!a||a.u!==i.u)continue;const v=Math.max(0,a.v-r.use),k=stock.findIndex(x=>x.id===s.id),d=MZ.daysFor(v,i.w);
  stock[k]={...(v?s:fresh(s)),qty:v?'≈ '+SL.fmt(v,i.u):'',lvl:!v?'none':d<=MZ.LEAD?'low':s.lvl==='unk'?'ok':s.lvl,...(v?{}:{d:'',p:false}),upd:now()};ch=true;log(`${s.n} : usage de tous les jours retiré (${SL.fmt(r.use,i.u)})`)}
 if(ch)S.save('stock',stock)}
function mzBuy(n,q,quiet){const m=MZ.match(n,maison);let i=maison.find(x=>x.id===m.id)||MZ.start(m,today());const c=MZ.count(q,i);i={...MZ.buy(i,c,today())};delete i.off;mzPut(i);log(`La maison : ${i.n}, + ${MZ.show(c,i)}`);if(!quiet)toast(`${i.n} : + ${MZ.show(c,i)}`);renderAll();return i}
function mzToList(quiet){let n=0;for(const i of mzTodo())if(addCourse(mzName(i),MZ.show(i.pack||1,i),i.food?null:'Hygiène et maison',true,i.food?{}:{mag:MAG0()}))n++;if(n)log(`Courses : ${n} article(s) pour la maison`);if(!quiet){toast(n+' article(s) ajouté(s) aux courses');renderAll()}return n}
function mzImport(l){let n=0;for(const x of l.slice(0,100)){const old=maison.find(i=>x&&(i.id===x.id||(!x.id&&norm(i.n)===norm(x.n||'')))),i=MZ.clean(x,today(),old);if(!i)continue;if(!old&&maison.some(y=>y.id===i.id))continue;mzPut(i);n++}return n}
const mzWhen=i=>{const l=mzLeft(i),d=mzDays(i);return l===0?'fini':d==null?'':d===0?'fini aujourd’hui':'≈ '+MZ.time(d)};
function mzCard(){const t=mzTodo();return t.length?`<div class="alert shop"><b>Bientôt à court à la maison</b>${esc(t.map(i=>`${mzName(i)} (${mzWhen(i)})`).join(', '))}.<br><button type="button" class="btn" data-mzb>Ajouter aux courses</button></div>`:''}
const mzNum=v=>{const t=String(v).trim().replace(',','.');return /^\d+(\.\d+)?$/.test(t)?+t:null};
const mzU=i=>i.food&&i.u==='ml'?['L',1000]:i.food&&i.u==='u'?['unités',1]:[i.u,1];
function renderMaison(){const on=mzOn(),need=mzNeed().length;$('mzN').textContent=`${on.length} suivi${on.length>1?'s':''}${need?` · ${need} à racheter`:''}`;$('mzTop').innerHTML=mzCard();
 const mv=stock.filter(s=>MZ.match(s.n,maison));$('mzMove').innerHTML=mv.length?`<div class="alert info"><b>Rangés avec la nourriture</b>${esc(mv.map(s=>s.n).join(', '))}.<br><button type="button" class="btn" data-mzm>Les déplacer ici</button></div>`:'';
 const groups=[...MZ.CATS.map(c=>[c.cat,on.filter(i=>c.l.some(x=>x.id===i.id))]),['Ajoutés par toi',on.filter(i=>!MZ.byId(i.id))]].filter(g=>g[1].length);
 $('mzList').innerHTML=groups.map(([t,l])=>`<h3 class="ray">${esc(t)}</h3>`+l.map(mzRow).join('')).join('');
 const has=new Set(on.map(i=>i.id));$('mzMore').innerHTML=MZ.CATS.map(c=>[c,c.l.filter(x=>!has.has(x.id))]).filter(x=>x[1].length).map(([c,l])=>`<h3 class="ray">${esc(c.cat)}</h3><div class="sug">${l.map(x=>`<button type="button" data-mza="${x.id}">+ ${esc(x.n)}</button>`).join('')}</div>`).join('')}
function mzRow(i){const l=mzLeft(i),d=mzDays(i),st=l==null?'unk':l===0?'none':d!=null&&d<=MZ.LEAD?'low':'ok',[u,k]=mzU(i),v=x=>x==null?'':String(Math.round(x/k*100)/100).replace('.',','),src={est:'moyenne pour 2, à ajuster',mes:'mesuré chez vous',toi:'réglé par toi'}[i.src];
 const line=l==null?(i.food?(mzStock(i)?'Écris sa quantité pour que je la suive':'Pas encore dans ton stock'):'Combien en as-tu ?'):l===0?'Fini':`${i.food?'':'≈ '}${MZ.show(l,i)}${d!=null?' · encore '+MZ.time(d):''}`,op=mzOpen===i.id||l==null||!i.w;
 return `<div class="sp${op?' on':''}" data-mz="${esc(i.id)}"><div class="sph"><span class="dot l-${st}"></span><span class="nm">${esc(i.n)}<small>${esc(line)}</small>${i.w?`<small>${esc(MZ.pace(i))} (${src})</small>`:'<small class="tip">Dis-moi combien vous en utilisez</small>'}</span>${mzListed(i)?'<small class="note" style="margin:0">Sur ta liste</small>':''}${l!=null&&i.w?`<button type="button" class="ic" data-mzx="edit" aria-expanded="${op}" aria-label="Modifier ${esc(i.n)}">✎</button>`:''}</div>${op?`<div class="mzf"><label>Il en reste (${esc(u)})<input data-mf="b" inputmode="decimal" placeholder="ex. ${i.food?1:Math.max(1,Math.round((i.pack||1)/2))}" value="${l==null?'':v(i.food?l:Math.round(l*10)/10)}"></label><label>Utilisé par semaine (${esc(u)})<input data-mf="w" inputmode="decimal" placeholder="à remplir" value="${v(i.w)}"></label><label>Un achat = (${esc(u)})<input data-mf="pack" inputmode="decimal" value="${v(i.pack)}"></label></div>`:''}<div class="row2"><button type="button" class="btn" data-mzx="buy">J’en ai racheté</button>${l?'<button type="button" class="btn gh" data-mzx="end">C’est fini</button>':''}${op?'<button type="button" class="btn gh" data-mzx="off">Ne plus suivre</button>':''}</div></div>`}
// Aliment suivi : la quantité vit dans le stock alimentaire, jamais en double.
function mzSetFood(i,v){const s=mzStock(i),q=v?SL.fmt(v,i.u):'',d=MZ.daysFor(v,i.w),lvl=!v?'none':d!=null&&d<=MZ.LEAD?'low':'ok';if(s)putStock({...(v?s:fresh(s)),qty:q,lvl},`${s.n} : ${q||'fini'}`);else{let id=slug(i.n);if(stock.some(x=>x.id===id))id+='-'+Date.now().toString(36);putStock({id,n:i.n,zone:['jus','beurre','oeufs','yaourts','lait'].includes(i.id)?'frigo':'plac',lvl,qty:q,d:'',p:false,note:''},`${i.n} ajouté au stock (${q||'fini'})`)}}
$('v-maison').addEventListener('click',e=>{if(e.target.closest('[data-mzb]')){mzToList();return}
 if(e.target.closest('[data-mzm]')){for(const s of stock.filter(s=>MZ.match(s.n,maison))){if(s.lvl!=='none')mzBuy(s.n,s.qty,true);stock=stock.filter(x=>x.id!==s.id);log(`${s.n} : déplacé dans La maison`)}S.save('stock',stock);toast('Déplacés dans La maison');renderAll();return}
 const a=e.target.closest('[data-mza]');if(a){const x=MZ.byId(a.dataset.mza),o=maison.find(i=>i.id===x.id),i=o?{...o,last:today(),acc:0}:MZ.start(x,today());delete i.off;mzPut(i);mzOpen=i.id;toast(i.n+' : suivi');renderAll();return}
 const x=e.target.closest('[data-mzx]'),i=x&&maison.find(y=>y.id===x.closest('[data-mz]').dataset.mz);if(!i)return;const act=x.dataset.mzx;
 if(act==='edit')mzOpen=mzOpen===i.id?null:i.id;
 else if(act==='off'){mzPut({...i,off:true});mzOpen=null;toast(i.n+' : plus suivi')}
 else if(act==='end'){if(i.food)mzSetFood(i,0);else mzPut(MZ.recount(i,0,today()));toast(i.n+' : fini')}
 else if(act==='buy'){if(i.food)mzSetFood(i,(mzLeft(i)||0)+(i.pack||1));else mzPut(MZ.buy(i,i.pack||1,today()));const c=courses.find(c=>!c.done&&(norm(c.n)===norm(mzName(i))||(!i.food&&(MZ.match(c.n,maison)||{}).id===i.id)));if(c)delCourses([c.id]);log(`La maison : ${i.n}, + ${MZ.show(i.pack||1,i)}`);toast(`${i.n} : + ${MZ.show(i.pack||1,i)}`)}
 renderAll()});
$('v-maison').addEventListener('change',e=>{const f=e.target.dataset.mf;if(!f)return;const i=maison.find(y=>y.id===e.target.closest('[data-mz]').dataset.mz),t=e.target.value.trim();if(!i||!t)return;const n=mzNum(t);if(n==null||(f==='pack'&&!n))return toast('Écris un nombre, ex. 1,5');const v=n*mzU(i)[1];mzOpen=i.id;
 if(f==='b'){if(i.food)mzSetFood(i,v);else mzPut(MZ.recount(i,v,today()))}
 else if(f==='pack')mzPut({...i,pack:v});
 else if(i.food)mzPut({...i,w:v||null,src:'toi',last:today(),acc:0});
 else{const l=MZ.left(i,today());mzPut({...i,w:v||null,src:'toi',...(l==null?{}:{b:l,bt:today(),add:0})})}
 log(`La maison : ${i.n} mis à jour`);toast('Noté');setTimeout(renderAll,300)});
$('mzList').addEventListener('focusout',()=>setTimeout(()=>{if(!$('mzList').contains(document.activeElement)||document.activeElement.tagName!=='INPUT')renderMaison()},300)); // laisse le temps au bouton touché de répondre
$('mzAdd').addEventListener('submit',e=>{e.preventDefault();const n=$('mzNew').value.trim();if(!n)return;const m=MZ.match(n,maison),i=m?{...(maison.find(x=>x.id===m.id)||MZ.start(m,today()))}:MZ.clean({n},today());delete i.off;mzPut(i);mzOpen=i.id;$('mzNew').value='';toast(i.n+' : suivi');renderAll()});
// ---------- COURSES
const RORDER=SL.DRIVE,ray=c=>c.ray==='Hygiène et maison'?c.ray:SL.driveRay(c.n,c.ray);
function guessRay(x){const s=findStock(x);if(s)return RAY[s.zone];const n=norm(x);if(/surgele/.test(n))return'Surgelés';if(/poulet|boeuf|porc|chipolata|lardon|jambon|bacon|chorizo|saumon|colin|crevette|cabillaud|oeuf|lait|creme|beurre|fromage|parmesan|comte|cheddar|emmental|mozzarella|burrata|reblochon|mascarpone|yaourt|skyr|kefir|pate feuilletee|pate brisee/.test(n))return'Frais';if(/pomme|poire|banane|ananas|mangue|kiwi|peche|nectarine|framboise|myrtille|citron|carotte|courgette|aubergine|poivron|brocoli|champignon|oignon|echalote|\bail\b|gingembre|poireau|patate|tomate$|figue|betterave|thym|epinard|salade|persil|coriandre/.test(n))return'Fruits et légumes';return'Épicerie'}
function addCourse(n,qty,ray,silent,extra){if(!(extra&&extra.src==='plan')&&MZ.match(n,maison)){ray='Hygiène et maison';extra={mag:MAG0(),...(extra||{})}}if(!extra||!extra.mag){const sf=storeFor(n);extra={...(extra||{}),...(sf||{})}}const k=norm(n);const ex=courses.find(c=>norm(c.n)===k&&!c.done);if(ex){if(!silent)toast(n+' est déjà sur la liste');return false}putCourse({id:slug(n)+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),n,qty:qty||'',ray:ray||guessRay(n),done:false,...(extra||{})},silent?null:`Courses : ${n} ajouté`);if(!silent)toast(n+' ajouté aux courses');return true}
const DAYN=['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
function nextDays(k){const out=[];for(let i=0;i<k;i++){const d=shift(i);let t=dayTxt(d,i===0?'aujourd’hui':'');const x=dayOf(d);if(x.act!=='repos'&&x.h&&+x.h.split(':')[0]>=17)t+=` → soir de séance : goûter renforcé vers ${hm(x.h,-4)}, dîner léger vers ${hm(x.h,-2)}, collation de récup après`;else if(x.act!=='repos'&&!x.h)t+=' → heure de séance inconnue : ne la suppose pas';const l=loadOf(d);if(x.act!=='repos')t+=` ; charge ${FoodBus.loadTxt(l)}`;out.push(t)}return out}
let planS=S.load('planS',false),planN=S.load('planN',5),planBusy=false,planErr='';
function routDue(hz){const out=[];for(const k of ['pdj','gouter']){const l=left(k),r=ROUT[k];if(r.buy===(r.d||'x'))continue;if(!l||l<=hz)out.push(k)}const r=ROUT.pdj,l=left('pdj');if(r.d&&!r.s2&&l>3&&sinceD(r.d)>=6-hz)out.push('pdj2');return out}
const DEFMAGS=`Drive — magasin principal, toutes les courses courantes
Magasin discount — basiques moins chers (farine, lait, œufs, skyr, beurre, conserves)
Marché — fruits, légumes, herbes et épices moins chers
Magasin bio — vrac : fruits secs et à coque, graines, flocons, riz soufflé, céréales, légumineuses sèches, épices, miel
KORO (en ligne) — gros formats moins chers au kilo : edamames et pois chiches grillés, fruits à coque, purées d’oléagineux
Épicerie spécialisée — grué de cacao
Épicerie asiatique — sauces, nouilles, riz et épices introuvables ailleurs`;
const mags=()=>S.load('mags',DEFMAGS);
// Règles sûres : où acheter selon le type de produit (priment sur le choix de l'IA)
const SRULES=[
 [/edamame|poi chiche grille|feve grillee|legumineuse grillee/,'koro','Introuvable au supermarché · commande en ligne 4 à 7 jours avant'],
 [/grue de cacao|eclat de feve de cacao/,'grue de cacao','Rare · à réserver en ligne'],
 [/miso|gochujang|udon|kimchi|nori|panko|mirin|furikake|sauce huitre|nuoc mam|sauce poisson|pate de curry|garam masala|sauce hoisin|vinaigre de riz/,'asiatique','Plus sûr et moins cher en épicerie asiatique'],
 [/puree de noisette|puree d amande|puree de cajou|beurre de cacahuete/,'vrac','En pot, pas en vrac · disponibilité à vérifier au magasin, sinon KORO (pot de 1 kg)'],
 [/cajou|amande|noisette|\bnoi\b|noix|pistache|cacahuete|graine|sesame|chia|\blin\b|courge|tournesol|raisin sec|abricot sec|datte|figue seche|cranberr|baie de goji|flocon|avoine|riz souffle|lentille|poi chiche|haricot sec|quinoa|boulgour|semoule|sarrasin|epice|cumin|paprika|curcuma|cannelle|garam|curry|gingembre moulu|puree de noisette|puree d amande|puree de cajou|beurre de cacahuete|noi de coco rapee|cacao en poudre|\bmiel\b/,'vrac','En vrac, au poids exact : moins cher que les petits sachets']];
function consolidate(){const main=MAG0(),cnt={};const todo=courses.filter(c=>!c.done);todo.forEach(c=>{const m=c.mag||main;cnt[m]=(cnt[m]||0)+1});let ch=0;
 courses=courses.map(c=>{if(c.done)return c;const m=c.mag||main;if(m===main||storeFor(c.n)||cnt[m]>=5)return c;ch++;return{...c,mag:main,tip:''}});if(ch)S.save('courses',courses);return ch}
function magBy(kw){const ls=mags().split('\n').map(l=>l.trim()).filter(Boolean);const l=ls.find(x=>norm(x).includes(norm(kw)));return l?l.split('—')[0].trim():null}
function storeFor(name){const n=norm(name);if(/surgele|frai|creme|yaourt|skyr|kefir|conserve|boite|cuit/.test(n)&&!/edamame/.test(n))return null;for(const [re,kw,tip] of SRULES){if(re.test(n)){const m=magBy(kw);if(m)return{mag:m,tip}}}return null}const MAG0=()=>(mags().split('\n')[0]||'Drive').split('—')[0].trim();
const BASICS=['sel','poivre','eau','sel et poivre','sel poivre'];
function buildList(rep){const agg=new Map();
 for(const m of rep)for(const g of (m.ingredients||[])){if(!g||!g.nom)continue;const k=norm(g.nom);if(!k||BASICS.includes(k))continue;
  if(pendingHas(g.nom))continue;const s=findStock(g.nom);let need=false,maybe=false;
  if(!s||s.lvl==='none'||reserved(s))need=true;else if(ML.isSpice(s)&&s.lvl==='ok')continue;else if(g.en_stock==='non'||g.en_stock==='partiel'||s.lvl==='low')need=true;else if(s.lvl==='unk'||(g.en_stock!=='oui'&&SL.composed(s.n,g.nom)))maybe=true;
  if(!need&&!maybe)continue;
  const a=agg.get(k)||{n:g.nom,q:[],pour:[],ray:RAYS.includes(g.rayon)?g.rayon:null,mag:String(g.magasin||'').split('—')[0].trim(),tip:String(g.conseil||''),maybe:true};
  if(g.quantite)a.q.push(g.quantite);const t=(m.titre||'').split(/[,(]/)[0].trim();if(t&&!a.pour.includes(t))a.pour.push(t);if(need)a.maybe=false;agg.set(k,a)}
 let k=0;setTimeout(()=>{if(consolidate())renderCourses()},0);for(const a of agg.values()){const q=a.q.join(' + ')+(a.maybe?' (si tu n’en as plus)':'');const sf=storeFor(a.n);if(addCourse(a.n,q,a.ray,true,{src:'plan',pour:a.pour.join(', '),mag:sf?sf.mag:(a.mag&&mags().includes(a.mag)?a.mag:MAG0()),tip:sf?sf.tip:a.tip}))k++;else{const ex=courses.find(c=>!c.done&&norm(c.n)===norm(a.n));if(ex){putCourse({...ex,qty:[ex.qty,q].filter(Boolean).join(' + '),pour:[ex.pour,a.pour.join(', ')].filter(Boolean).join(' ; ')});k++}}}
 return k}
async function prepList(){
 const mzn=mzToList(true);if(mzn)toast(mzn+' article(s) pour la maison ajouté(s)');const hz=Math.ceil(planN/1.5)+1,due=routDue(hz);if(due.length){const n0=courses.length;due.forEach(k=>routBuy(k));toast(`Programmés : ${courses.length-n0} article(s) ajouté(s) (petit-déj / Crunch Mix)`)}
 if(!apiKey()){planErr='Ajoute d’abord ta clé API Claude dans Réglages : les programmés sont ajoutés, mais le menu des repas a besoin de l’IA.';return renderCourses()}
 if(planBusy)return;planBusy=true;planErr='';renderCourses();
 const seen=[...(plan&&plan.items&&plan.items.length?[{t:plan.t,titres:plan.items.map(x=>x.titre)}]:[]),...menus].slice(0,3);
 const ctx=context(true),stockRule=planS?`- MENU AVEC LE STOCK : construis ces repas à partir de ce qui est déjà là. Au plus UN ingrédient à acheter par repas, et zéro de préférence. Si le stock ne suffit pas pour ${planN} repas, prévois moins de repas plutôt que d'ajouter des achats.\n`:'';
 const rules=`RÈGLES CONTRÔLÉES PAR L'APPLI :
- Aucun plat déjà présent dans les 3 derniers menus ou dans les derniers repas cuisinés, ni deux fois dans ce menu.
- Jamais la même protéine principale deux repas de suite (volaille, porc, bœuf, poisson, œufs, légumes secs…).
- Au moins un vrai légume dans chaque repas (ail, oignon et concentré de tomate ne comptent pas).
- Le repas qui suit une séance (le lendemain pour une séance du soir) contient une protéine et un féculent.
- Féculents plus généreux après une grosse charge, plus légers les jours de repos.
3 DERNIERS MENUS (plats à ne pas reprendre) : ${seen.flatMap(m=>m.titres).join(' ; ')||'aucun'}`;
 const prompt=ctx+`

DEMANDE : prévois les ${planN} prochains repas principaux (déjeuners ou dîners, en commençant au prochain repas) pour ${PORT()[who()]}, et donne pour CHACUN la liste COMPLÈTE de ses ingrédients avec les quantités. L'appli calcule elle-même la liste de courses à partir de ces ingrédients et du stock.
JOURS À VENIR ET ACTIVITÉ :
${nextDays(Math.ceil(planN/1.5)+1).join('\n')}
RÈGLES :
- Les soirs de séance, le dîner prévu est le dîner léger d'avant séance ; ajoute aussi à la liste de quoi faire la collation de récupération de ces soirs-là (sans la compter dans le nombre de repas). Le goûter de ces soirs-là est le Crunch Mix programmé.
- Les petits-déjeuners et goûters de ${PF().a} sont PROGRAMMÉS (routines ci-dessus) : ne les prévois pas et n'ajoute rien pour eux, leurs courses sont gérées à part. Exception : s'il n'y a AUCUN LOT PRÊT, ajoute de quoi faire des petits-déjeuners et goûters simples jusqu'à la session de préparation (2 à 3 jours, quantités modestes).
- Les deux objectifs permanents (diététique et originalité) s'appliquent à chaque repas. Varie protéines, légumes et cuisines d'un repas à l'autre. Adapte chaque repas à l'activité du jour.
${stockRule}- Utilise d'abord le stock, surtout les produits à finir vite${urgent().length?' ('+urgent().map(s=>s.n).join(', ')+')':''}.
- INGRÉDIENTS : n'oublie RIEN, y compris la viande ou le poisson, les matières grasses (huile, beurre), les aromates, épices, sauces et condiments. Quantités pour les portions demandées. Seuls sel, poivre et eau peuvent être omis. Nom simple et générique (ex. « Filets de poulet », « Huile d'olive »).
- « pour » : vide si tout le monde en mange ; sinon le prénom de la seule personne servie avec cet ingrédient.
- « en_stock » : « oui » seulement si le stock disponible en a assez pour ce repas, « partiel » s'il en reste un peu, « non » sinon.
- « magasin » : choisis dans MES MAGASINS ci-dessous le meilleur endroit pour cet ingrédient (le magasin principal par défaut ; un autre s'il est introuvable au principal, nettement moins cher, ou intéressant en gros format). « conseil » : quelques mots seulement si c'est utile (ex. « moins cher en vrac », « prendre le format 1 kg, sert aussi aux petits-déj »), sinon vide. N'invente aucun prix. Règles fixes : un magasin secondaire (discount, marché…) seulement s'il y a au moins 5 articles à y acheter, sinon tout au magasin principal ; lait, yaourts, œufs, beurre et produits courants au magasin principal ; fruits secs, fruits à coque, graines, flocons, légumineuses sèches et épices au magasin VRAC ; edamames et pois chiches grillés chez KORO ; grué de cacao dans le magasin de la liste qui en vend ; produits asiatiques rares en épicerie asiatique ; produits frais et courants au magasin principal.
MES MAGASINS :
${mags()}
${rules}
Réponds uniquement en JSON : {"repas":[{"jour":"mardi 22/12","moment":"Dîner","titre":"…","pourquoi":"une phrase","ingredients":[{"nom":"…","quantite":"…","rayon":"Fruits et légumes|Frais|Surgelés|Épicerie","en_stock":"oui|partiel|non","magasin":"…","conseil":"","pour":""}]}]}`;
 try{
  const r=await ask(prompt,SCH_PLAN);r.repas=(Array.isArray(r.repas)?r.repas:[]).slice(0,12).filter(x=>x&&x.titre);
  if(!r.repas.length)throw{code:'vide'};
  const chk=await verify(r,ctx,rules,stockRule,seen);
  const items=(r.repas||[]).slice(0,12).map((x,i)=>({id:'p'+Date.now().toString(36)+i,jour:String(x.jour||''),moment:String(x.moment||''),titre:String(x.titre||''),pourquoi:String(x.pourquoi||''),ing:(x.ingredients||[]).map(g=>({n:String(g.nom||''),q:String(g.quantite||''),...(g.pour?{pour:String(g.pour).slice(0,30)}:{})})),done:false})).filter(x=>x.titre);
  menus=seen;S.save('menus',menus);plan={t:now(),items,check:chk};S.save('plan',plan);
  courses=courses.filter(c=>c.done||c.src!=='plan');S.save('courses',courses);
  const k=buildList(r.repas||[]);
  log(`Courses : menu de ${items.length} repas et ${k} article(s) préparés`);toast(`${items.length} repas prévus, ${k} article(s) à acheter`);
 }catch(e){planErr=errText(e)}
 planBusy=false;renderAll();
}
// Contrôle du menu par l'appli, sans IA. S'il reste des défauts : UNE seule demande de correction, puis on montre ce qui reste.
const chkMeals=l=>l.map(x=>({jour:String(x.jour||''),moment:String(x.moment||''),titre:String(x.titre||''),ing:(Array.isArray(x.ingredients)?x.ingredients:[]).map(g=>({n:String(g&&g.nom||''),pour:String(g&&g.pour||'')}))}));
async function verify(r,ctx,rules,stockRule,seen){
 const c={today:today(),gouts:eaters(),history:[...seen.flatMap(m=>m.titres),...repas.slice(0,15).map(x=>x.titre)],sessions:[-1,0,1,2,3,4,5,6,7,8].map(i=>shift(i)).filter(d=>dayOf(d).act!=='repos').map(d=>({date:dkey(d),time:dayOf(d).h||null}))};
 let k=ML.checkMenu(chkMeals(r.repas),c),fix='';
 if(k.ko.length){try{const f=await ask(ctx+`

MENU DÉJÀ PROPOSÉ (numéro. jour, moment : titre — ingrédients) :
${r.repas.map((x,i)=>`${i+1}. ${x.jour}, ${x.moment} : ${x.titre} — ${(x.ingredients||[]).map(g=>g.nom+' '+g.quantite).join(', ')}`).join('\n')}
JOURS À VENIR ET ACTIVITÉ :
${nextDays(Math.ceil(planN/1.5)+1).join('\n')}
${rules}
${stockRule}DÉFAUTS TROUVÉS PAR L'APPLI :
${k.ko.map(x=>`- repas ${x.i+1} : ${x.txt}`).join('\n')}
DEMANDE : corrige seulement ces défauts, pour ${PORT()[who()]}. Renvoie UNIQUEMENT les repas à changer, complets (tous les ingrédients avec quantités), avec leur numéro, le même jour et le même moment. Vérifie que le changement ne crée pas un nouveau défaut avec les repas voisins. « magasin » : ${MAG0()} sauf produit introuvable là-bas ; « conseil » vide.
Réponds uniquement en JSON : {"repas":[{"numero":2,"jour":"…","moment":"…","titre":"…","pourquoi":"une phrase","ingredients":[{"nom":"…","quantite":"…","rayon":"Fruits et légumes|Frais|Surgelés|Épicerie","en_stock":"oui|partiel|non","magasin":"…","conseil":"","pour":""}]}]}`,SCH_FIX);
   const m=ML.mergeFix(r.repas,f&&f.repas),k2=ML.checkMenu(chkMeals(m),c);if(k2.ko.length<k.ko.length){r.repas=m;k=k2;fix='fait'}else fix='rien'}catch(e){fix='echec'}}
 return{ok:k.ok,ko:k.ko.map(x=>x.txt),flou:k.flou,fix}}
function checkCard(){const k=plan&&plan.check;if(!k)return'';const l=x=>(Array.isArray(x)?x:[]).map(String),ok=l(k.ok),ko=l(k.ko),fl=l(k.flou),fx={fait:'J’ai fait corriger le menu une fois.',rien:'J’ai demandé une correction, mais elle n’a pas fait mieux : j’ai gardé le premier menu.',echec:'La demande de correction a échoué : c’est le premier menu.'}[k.fix];
 return `<div class="alert ${ko.length?'shop':'ready'} chk">${ok.length?`<p><b class="v">Vérifié :</b> ${esc(ok.join(', '))}.</p>`:''}${ko.length?`<p><b class="r">À revoir :</b></p><ul>${ko.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}${fl.length?`<p><b>Pas pu vérifier :</b> ${esc(fl.join(', '))}.</p>`:''}${fx?`<p class="note">${fx}</p>`:''}</div>`}
function markPlanDone(id,titre,rid){if(!plan||!plan.items)return;const k=norm(titre);const x=plan.items.find(y=>!y.done&&(y.id===id||norm(y.titre)===k));if(x){x.done=true;if(rid)x.rid=rid;S.save('plan',plan)}else if(rid){const y=plan.items.find(z=>z.id===id);if(y){y.rid=rid;S.save('plan',plan)}}}
// Avant le drive : chaque repas prévu est comparé au stock du moment, sans appel à l'IA.
function short(x){return SL.shortage(x.ing,findStock,reserved,BASICS)}
function onList(n){const k=norm(n);return courses.some(c=>!c.done&&norm(c.n)===k)||pendingHas(n)}
function missTxt(x){if(!x.ing||!x.ing.length)return'';const m=short(x);return m.missing.length?`<small class="no">Manque : ${esc(m.missing.map(g=>g.n+(g.res?' (réservé)':'')).join(', '))}</small>`:m.check.length?`<small>À vérifier : ${esc(m.check.map(g=>g.n).join(', '))}</small>`:'<small class="tip">Tout est en stock</small>'}
function driveMiss(){const by=new Map();for(const x of planLeft())for(const g of short(x).missing){const k=norm(g.n);if(onList(g.n))continue;const a=by.get(k)||{n:g.n,q:[],pour:[]};if(g.q)a.q.push(g.q);a.pour.push(x.titre);by.set(k,a)}return[...by.values()]}
function driveCard(){if(!planLeft().length)return'';const m=driveMiss();return `<div class="alert ${m.length?'shop':'info'}" style="margin-top:10px"><b>Avant le drive</b>${m.length?`Il manque encore sur ta liste : ${esc(m.map(x=>x.n).join(', '))}.<br><button type="button" class="btn" data-act="drive">Ajouter à la liste</button>`:'Tout ce qui manque pour le menu est déjà sur ta liste.'}</div>`}
function addDrive(){let n=0;for(const x of driveMiss())if(addCourse(x.n,x.q.join(' + '),null,true,{pour:[...new Set(x.pour)].join(', ')}))n++;log(`Courses : ${n} manquant(s) du menu ajouté(s)`);toast(n+' article(s) ajouté(s)')}
// Carnet : ce qui est faisable avec le stock, sans clé et sans internet.
function carnet(){return R.filter(r=>'cap'.includes(r[2])).map(r=>{const ing=r[3].split(',').map(n=>({n:n.split(' ou ')[0].trim(),q:''})).filter(g=>g.n);return{id:r[0],titre:r[1],...SL.shortage(ing,findStock,reserved,BASICS)}}).sort((a,b)=>a.missing.length-b.missing.length||a.check.length-b.check.length)}
let carN=6;
function renderCarnet(){const el=$('carnet');if(!el)return;const op=el.querySelector('details')?.open,l=carnet();el.innerHTML=`<details class="rd"${op?' open':''}><summary><b>Mes recettes et mon stock</b><span>${l.filter(x=>!x.missing.length).length} faisable(s) sans courses</span></summary>`+l.slice(0,carN).map(x=>`<div class="ci"><div class="nm">${esc(x.titre)}${x.missing.length?`<small class="no">Manque : ${esc(x.missing.map(g=>g.n+(g.res?' (réservé)':'')).join(', '))}</small>`:x.check.length?`<small>À vérifier : ${esc(x.check.map(g=>g.n).join(', '))}</small>`:'<small class="tip">Tout est en stock</small>'}</div>${x.missing.length?`<button type="button" class="btn gh" data-cb="${x.id}">Ajouter</button>`:`<button type="button" class="btn gh" data-cr="${x.id}">Recette</button>`}</div>`).join('')+(carN<l.length?'<button type="button" class="btn gh" data-cm>Voir plus</button>':'')+'</details>'}
$('carnet').addEventListener('click',e=>{if(e.target.closest('[data-cm]')){carN+=10;renderCarnet();return}const b=e.target.closest('[data-cb]'),q=e.target.closest('[data-cr]');const x=carnet().find(y=>y.id===(b?b.dataset.cb:q&&q.dataset.cr));if(!x)return;if(b){let n=0;x.missing.forEach(g=>{if(!onList(g.n)&&addCourse(g.n,'',null,true,{pour:x.titre}))n++});toast(n?n+' article(s) ajouté(s) aux courses':'Déjà sur ta liste');renderAll()}else{G.props=null;G.err='';openP({titre:x.titre,pourquoi:'recette du carnet, faisable avec le stock',fiche:x.id},null)}});
function renderCourses(){
  $('mzC').innerHTML=mzCard();
 const todo=courses.filter(c=>!c.done).length;
 $('pn').innerHTML=[3,5,7].map(n=>`<button type="button" class="chip" data-pn="${n}" aria-pressed="${planN===n}">${n} repas</button>`).join('')+`<button type="button" class="chip" data-ps aria-pressed="${planS}">Surtout avec mon stock</button>`;
 $('cprep').disabled=planBusy;$('cprep').textContent=planBusy?'Je prépare ton menu et ta liste…':'Préparer le menu et la liste';
 $('cerr').innerHTML=planErr?`<div class="alert info">${esc(planErr)}</div>`:'';
 const its=plan&&plan.items||[];
 $('plan').innerHTML=its.length?`<h2>Menu prévu <small>${its.filter(x=>!x.done).length} à cuisiner</small></h2>`+checkCard()+its.map(x=>`<div class="pli"><div class="ci${x.done?' done':''}" data-pl="${esc(x.id)}"><input type="checkbox" id="pl-${esc(x.id)}" ${x.done?'checked':''} aria-label="Cuisiné : ${esc(x.titre)}"><label class="nm" for="pl-${esc(x.id)}">${esc(x.titre)}<small>${esc([x.jour,x.moment].filter(Boolean).join(' · '))}</small>${x.done?'':missTxt(x)}</label>${x.done?'':`<button type="button" class="btn gh" data-act="recipe">Recette</button>`}</div>${x.done?rateBox(repas.find(y=>y.rid&&y.rid===x.rid),`data-plr="${esc(x.id)}"`):''}</div>`).join('')+driveCard():'';
 const cg=S.load('cgroup','ray'),magOf=c=>(c.mag||MAG0()),groups=cg==='mag'?[...new Set(courses.map(magOf))].sort((a,b)=>(a===MAG0()?-1:b===MAG0()?1:a.localeCompare(b,'fr'))):RORDER,inG=(c,g)=>cg==='mag'?magOf(c)===g:ray(c)===g;
 $('clist').innerHTML=courses.length?`<h2>À acheter <small>${todo}</small></h2><div class="chipset" id="cg" style="margin-bottom:6px"><button type="button" class="chip" data-cg="mag" aria-pressed="${cg==='mag'}">Par magasin</button><button type="button" class="chip" data-cg="ray" aria-pressed="${cg==='ray'}">Par rayon</button></div>`+groups.map(r=>{const its=courses.filter(c=>inG(c,r)).sort((a,b)=>(a.done-b.done)||(cg==='mag'?RORDER.indexOf(ray(a))-RORDER.indexOf(ray(b)):0)||a.n.localeCompare(b.n,'fr'));if(!its.length)return'';return `<h3 class="ray">${esc(r)} <span class="q">${its.filter(c=>!c.done).length}</span></h3>`+its.map(c=>`<div class="ci${c.done?' done':''}" data-id="${esc(c.id)}"><input type="checkbox" id="c-${esc(c.id)}" ${c.done?'checked':''} aria-label="Acheté : ${esc(c.n)}"><label class="nm" for="c-${esc(c.id)}">${esc(c.n)}${c.qty?` <span class="q">${esc(c.qty)}</span>`:''}${c.pour?`<small>pour ${esc(c.pour)}</small>`:''}${c.tip||(cg==='ray'&&c.mag&&c.mag!==MAG0())?`<small class="tip">${esc([cg==='ray'&&c.mag!==MAG0()?c.mag:'',c.tip].filter(Boolean).join(' · '))}</small>`:''}</label>${c.done?`<button type="button" class="btn gh" data-act="tostock">Au stock</button>`:''}<button type="button" class="ic" data-act="rm" aria-label="Retirer ${esc(c.n)}">✕</button></div>`).join('')}).join(''):'<p class="empty">Liste vide. Choisis un nombre de repas et touche « Préparer la liste ».</p>';
 $('t-courses').innerHTML='Courses'+(todo?` <b>${todo}</b>`:'');
}
$('cprep').addEventListener('click',prepList);
$('pn').addEventListener('click',e=>{if(e.target.closest('[data-ps]')){planS=!planS;S.save('planS',planS);renderCourses();return}const b=e.target.closest('[data-pn]');if(!b)return;planN=+b.dataset.pn;S.save('planN',planN);renderCourses()});
$('mzC').addEventListener('click',e=>{if(e.target.closest('[data-mzb]'))mzToList()});
$('plan').addEventListener('click',e=>{if(e.target.closest('[data-act=drive]')){addDrive();renderAll();return}const row=e.target.closest('[data-pl]');if(row&&e.target.closest('[data-act=recipe]'))openPlan(row.dataset.pl)});
$('plan').addEventListener('change',e=>{const row=e.target.closest('[data-pl]');const x=plan&&plan.items.find(y=>y.id===row?.dataset.pl);if(x&&e.target.type==='checkbox'){x.done=e.target.checked;if(x.done){mealOf(x);toast('Noté comme cuisiné : tu peux donner vos notes')}else unMeal(x);S.save('plan',plan);renderAll()}});
$('clist').addEventListener('click',e=>{const g=e.target.closest('[data-cg]');if(g){S.save('cgroup',g.dataset.cg);renderCourses();return}
 const row=e.target.closest('.ci');if(!row)return;const c=courses.find(x=>x.id===row.dataset.id);if(!c)return;const a=e.target.closest('[data-act]')?.dataset.act;
 if(a==='rm'){delCourses([c.id],`Courses : ${c.n} retiré`)}
 else if(a==='tostock'&&MZ.match(c.n,maison)){mzBuy(c.n,c.qty);delCourses([c.id])}
  else if(a==='tostock'){const s=findStock(c.n);const zone=s?s.zone:({'Frais':'frigo','Surgelés':'congel','Fruits et légumes':'fl'}[c.ray]||'plac');const it=s?{...fresh(s),lvl:'ok',qty:c.qty||'',d:''}:{id:slug(c.n),n:c.n,zone,lvl:'ok',qty:c.qty||'',d:'',p:false,note:''};putStock(it,`${c.n} reçu et mis au stock${c.qty?' ('+c.qty+')':''}`);delCourses([c.id]);open=it.id;toast(c.n+' mis au stock : ajoute sa date dans Stock')}
});
$('clist').addEventListener('change',e=>{if(e.target.type!=='checkbox')return;const row=e.target.closest('.ci');const c=courses.find(x=>x.id===row?.dataset.id);if(c)putCourse({...c,done:e.target.checked},`Courses : ${c.n} ${e.target.checked?'acheté':'décoché'}`)});
$('cadd').addEventListener('submit',e=>{e.preventDefault();const n=$('ca-n').value.trim();if(!n)return;addCourse(n,$('ca-q').value.trim());$('ca-n').value='';$('ca-q').value=''});
$('ccopy').addEventListener('click',async()=>{const by=new Map();const byRay=S.load('cgroup','ray')==='ray';for(const c of courses.filter(c=>!c.done).sort((a,b)=>RORDER.indexOf(ray(a))-RORDER.indexOf(ray(b)))){const m=byRay?ray(c):c.mag||MAG0();if(!by.has(m))by.set(m,[]);by.get(m).push(c)}const t=[...by.entries()].map(([m,its])=>m.toUpperCase()+'\n'+its.sort((a,b)=>RORDER.indexOf(ray(a))-RORDER.indexOf(ray(b))).map(c=>'- '+c.n+(c.qty?' ('+c.qty+')':'')+(byRay&&c.mag&&c.mag!==MAG0()?' — '+c.mag:c.tip&&!byRay?' — '+c.tip:'')).join('\n')).join('\n\n');if(!t)return toast('Rien à copier');try{await navigator.clipboard.writeText('COURSES FOOD LAB\n\n'+t);toast('Liste copiée')}catch(err){toast('Copie refusée par le navigateur')}});
$('cclear').addEventListener('click',()=>{const d=courses.filter(c=>c.done);if(!d.length)return toast('Aucun article coché');delCourses(d.map(c=>c.id));log(`Courses : ${d.length} article(s) coché(s) retiré(s)`);toast(d.length+' article(s) retiré(s)')});
// ---------- ROUTINES PROGRAMMÉES (petit-déj A/B en alternance, goûter Crunch Mix)
const RL={
 A:{titre:'Gaufres chocolat-noisette et smoothie tropical',jour:'Réchauffer 8 à 12 min au mini-four à 160-170 °C, déballé ; mixer le kit mangue-ananas-kiwi avec 100 g de skyr, 120 ml de lait et 10 g de chia pendant la chauffe. Boire un verre d’eau.',
  lot:[['Farine T80','560 g','Épicerie'],['Flocons d’avoine','280 g','Épicerie'],['Levure chimique','4 sachets de 11 g','Épicerie'],['Purée de noisettes','168 g','Épicerie'],['Chocolat noir 70 %','112 g','Épicerie'],['Graines de chia','140 g','Épicerie'],['Sucre','56 g (facultatif)','Épicerie'],['Œufs','14','Frais'],['Beurre','70 g','Frais'],['Lait demi-écrémé','1,82 L (gaufres + 1re semaine)','Frais'],['Skyr nature','1,4 kg (gaufres + 1re semaine)','Frais'],['Mangue','1,4 kg de chair','Fruits et légumes'],['Ananas','980 g de chair','Fruits et légumes'],['Kiwis','7','Fruits et légumes'],['Gingembre frais','28 g','Fruits et légumes']],
  s2:[['Lait demi-écrémé','840 ml (2e semaine)','Frais'],['Skyr nature','700 g (2e semaine)','Frais']]},
 B:{titre:'Brioche perdue vanille-amande et smoothie myrtille',jour:'Réchauffer 8 à 12 min au mini-four à 160-170 °C, déballé ; mixer le kit myrtille-banane avec 150 ml de kéfir, 100 g de skyr et 5 g de lin pendant la chauffe. Boire un verre d’eau.',
  lot:[['Farine T55','560 g','Épicerie'],['Farine T80','240 g','Épicerie'],['Levure boulangère sèche','12 g','Épicerie'],['Sucre','64 g','Épicerie'],['Amandes effilées','140 g','Épicerie'],['Lin moulu','70 g','Épicerie'],['Vanille','au goût','Épicerie'],['Œufs','18','Frais'],['Beurre','190 g','Frais'],['Lait demi-écrémé','1,05 L','Frais'],['Kéfir de lait nature','1,05 L (1re semaine)','Frais'],['Skyr nature','700 g (1re semaine)','Frais'],['Myrtilles','1,4 kg (surgelées)','Surgelés'],['Bananes','7','Fruits et légumes']],
  s2:[['Kéfir de lait nature','1,05 L (2e semaine)','Frais'],['Skyr nature','700 g (2e semaine)','Frais']]},
 C:{titre:'Crunch Mix',jour:'Sortir une portion congelée la veille ou le matin, la laisser revenir à température ambiante dans son emballage fermé. Emporter de l’eau et un fruit si envie.',
  lot:[['Riz soufflé nature','280 g (2 sachets de 200 g)','Épicerie'],['Edamames grillés secs','280 g','Épicerie'],['Pois chiches grillés secs','210 g','Épicerie'],['Noix de cajou nature','140 g','Épicerie'],['Amandes nature','70 g','Épicerie'],['Graines de courge','112 g','Épicerie'],['Graines de sésame','42 g','Épicerie'],['Miel','56 g','Épicerie'],['Cerneaux de noix','70 g','Épicerie'],['Grué de cacao nature','42 g','Épicerie'],['Pommes Golden ou Granny','800 g à 1 kg (chips)','Fruits et légumes'],['Paprika et cumin','au goût','Épicerie']],s2:[]}};
const RKW=(()=>{const m={};['Riz soufflé nature','Noix de cajou nature','Amandes nature','Graines de courge','Graines de sésame','Miel','Cerneaux de noix','Graines de chia','Lin moulu','Purée de noisettes','Amandes effilées'].forEach(x=>m[norm(x)]='vrac');['Edamames grillés secs','Pois chiches grillés secs'].forEach(x=>m[norm(x)]='koro');m[norm('Grué de cacao nature')]='grue de cacao';return m})();
const routMag=nm=>{const k=RKW[norm(nm)];return k?magBy(k):null};
let ROUT=S.load('routines',{pdj:{v:'A',d:'',adj:0,s2:false,buy:''},gouter:{d:'',adj:0,buy:''}});
const N14=14;
function sinceD(d){return d?-daysTo(d):null}
function left(k){const r=ROUT[k];if(!r.d)return null;const used=Math.max(0,sinceD(r.d)+(k==='gouter'?1:0));return Math.max(0,Math.min(N14,N14-used+(r.adj||0)))}
function rkey(k){return k==='pdj'?ROUT.pdj.v:'C'}
function nextKey(k){return k==='pdj'?(ROUT.pdj.v==='A'?'B':'A'):'C'}
function saveRout(){S.save('routines',ROUT)}
function routCtx(){const p=left('pdj'),g=left('gouter');const none=[p==null||p===0?'petit-déjeuner':'',g==null||g===0?'goûter':''].filter(Boolean);let t='ROUTINES PROGRAMMÉES DE '+PF().a.toUpperCase()+' (ne pas les remplacer) : petit-déjeuner = '+(p!=null?RL[ROUT.pdj.v].titre+' (lot en cours, '+p+' portions restantes)':'routine alternée Gaufres chocolat-noisette / Brioche perdue vanille-amande, par quinzaine')+' ; goûter = Crunch Mix sucré-salé (riz soufflé, edamames, pois chiches, fruits à coque, chips de pomme)'+(g!=null?', '+g+' portions restantes':'')+'. Leurs ingrédients réservés sont listés à part : ne les utilise jamais.\n'+(none.length?`AUCUN LOT PRÊT pour : ${none.join(' et ')} (session de préparation prévue ${prepDay()}). En attendant, un ${none.join(' ou ')} demandé doit être rapide (moins de 10 min, sans cuisson longue), dans l'esprit de la routine (glucides + protéines + fruit).\n`:'');return t}
function routBuy(k){const nk=k==='pdj2'?null:ROUT[k].d?nextKey(k):rkey(k),list=k==='pdj2'?RL[ROUT.pdj.v].s2:RL[nk].lot;let n=0;
 for(const [nm,q,ray] of list){if(k!=='pdj2'&&SL.itemState([nm,q],stock,today()).st==='oui')continue;if(addCourse(nm,q,ray,true,{src:'routine',mag:(storeFor(nm)||{}).mag||routMag(nm)||MAG0(),tip:(storeFor(nm)||{}).tip||'',pour:k==='pdj2'?'petit-déj (2e semaine)':k==='pdj'?'petit-déj '+(nk==='A'?'Gaufres':'Brioche'):'Crunch Mix'}))n++}
 if(k==='pdj2')ROUT.pdj.s2=true;else ROUT[k].buy=ROUT[k].d||'x';if(k!=='pdj2'){ROUT[k].next=nk}saveRout();log(`Courses : ${n} article(s) ajouté(s) pour ${k==='gouter'?'le Crunch Mix':'le petit-déj'}`);toast(n+' article(s) ajouté(s) aux courses');renderAll()}
// Séance petits-déj et goûters : jour fixe choisi par l'utilisateur, un contrôle à chaque affichage.
const sessDay=()=>{const n=S.load('prepJour',0);return Number.isInteger(n)&&n>=0&&n<7?n:0};
const toSess=()=>SL.daysTo(sessDay(),new Date().getDay());
function sessions(){return['pdj','gouter'].filter(k=>SL.lotDue(left(k),toSess())).map(k=>{const key=ROUT[k].d?nextKey(k):rkey(k);return{k,key,titre:RL[key].titre.split(' et ')[0],left:left(k)||0,...SL.lotState(RL[key].lot,stock,today())}})}
function sessCard(){const due=sessions();if(!due.length)return'';const d=toSess(),when=d===0?'aujourd’hui':d===1?'demain':DAYN[sessDay()],lab=x=>x.k==='pdj'?'petits-déj':'goûters';
 return due.map(x=>{const rest=x.left?`encore ${x.left} portion${x.left>1?'s':''}`:'aucune portion prête',todo=x.missing.filter(g=>!onList(g.n)),pb=`<button type="button" class="btn${x.ready||d===0?' acc':' gh'}" data-prep="${x.k}">Lancer la préparation</button>`;
  if(!x.missing.length)return `<div class="alert ready"><b>${x.ready?'Tu as tout':'Tu as presque tout'} pour tes ${lab(x)} : ${esc(x.titre)}</b>Séance ${esc(when)} · ${rest}.${x.check.length?` Vérifie d’abord qu’il y a assez de : ${esc(x.check.map(g=>g.n).join(', '))}.`:''}<br>${pb}</div>`;
  return `<div class="alert shop"><b>${x.k==='pdj'?'Petits-déj':'Goûters'} à préparer ${esc(when)} : ${esc(x.titre)}</b>${rest.charAt(0).toUpperCase()+rest.slice(1)}. ${todo.length?`Il manque ${todo.length} ingrédient${todo.length>1?'s':''} : ${esc(todo.slice(0,6).map(g=>g.n).join(', '))}${todo.length>6?'…':''}.<br><button type="button" class="btn" data-rl="${x.k}">Ajouter les courses</button>`:`Les ${x.missing.length} ingrédients manquants sont sur ta liste ou en commande.<br>${pb}`}</div>`}).join('')}
function routAlerts(){let h=sessCard();const hr=new Date().getHours(),due=[],txt=[];
 if(ROUT.pdj.d&&!ROUT.pdj.s2&&sinceD(ROUT.pdj.d)>=6&&left('pdj')>3){due.push('pdj2');txt.push('laitages de la 2e semaine de petit-déj')}
 if(due.length)h+=`<div class="alert shop"><b>Programmés à racheter</b>${esc(txt.join(' · '))}.<br><button type="button" class="btn" data-rl="${due.join(',')}">Ajouter leurs courses</button></div>`;
 const out=[];if(left('pdj')>0)out.push('une portion de petit-déj (au frigo)');if(left('gouter')>0)out.push('une portion de Crunch Mix');
 if(hr>=19&&out.length)h+=`<div class="alert info"><b>Avant de dormir</b>Sors du congélateur ${out.join(' et ')}.</div>`;
 return h}
function renderProg(){const el=$('prog');const k=G.meal==='pdj'?'pdj':G.meal==='gouter'?'gouter':null;if(!k||who()==='e'){el.innerHTML='';return}
 const l=left(k),key=rkey(k);if(!l){el.innerHTML=`<div class="prog"><b>Pas encore de ${k==='pdj'?'petit-déj':'Crunch Mix'} prêt</b><div class="note">Le bouton te propose un ${k==='pdj'?'petit-déj':'goûter'} rapide en attendant la préparation du lot (${esc(prepDay())}).</div></div>`;return}el.innerHTML=`<div class="prog"><b>Programmé : ${esc(RL[key].titre)}</b>${l!=null?` <span class="q">· ${l} portion${l>1?'s':''} restante${l>1?'s':''}</span>`:''}<div class="note">${esc(RL[key].jour)}</div><div class="note">Le bouton ci-dessous propose autre chose si tu veux changer.</div></div>`}
function renderRout(){const el=$('rout');const row=(k,lab)=>{const r=ROUT[k],l=left(k);return `<div class="rt"><div class="nm">${lab}${k==='pdj'?`<small>${esc(RL[r.v].titre)}</small>`:'<small>Crunch Mix</small>'}<small>${!l?'Aucun lot prêt':l+' portion'+(l>1?'s':'')+' restante'+(l>1?'s':'')}</small></div>
 <div class="rtc">${k==='pdj'?`<select data-rv aria-label="Recette en cours"><option value="A"${r.v==='A'?' selected':''}>Gaufres (A)</option><option value="B"${r.v==='B'?' selected':''}>Brioche (B)</option></select>`:''}<label class="note" style="margin:0">Lot préparé le (vide si rien de prêt)</label><input type="date" data-rd="${k}" value="${esc(r.d)}" aria-label="Lot préparé le"><div class="row2" style="margin:0"><button type="button" class="btn gh" data-ra="${k}" data-x="-1" aria-label="Une portion de moins">−1</button><button type="button" class="btn gh" data-ra="${k}" data-x="1" aria-label="Une portion de plus">+1</button><button type="button" class="btn" data-pk="${k}">Préparer un lot</button>${r.d?`<button type="button" class="btn gh" data-r0="${k}">Rien de prêt</button>`:''}</div></div></div>`};
 const lp=left('pdj'),lg=left('gouter'),f=l=>!l?'aucun lot prêt':l+' restante'+(l>1?'s':'');const op=el.querySelector('details')?.open;el.innerHTML=`<details class="rd"${op?' open':''}><summary><b>Programmés</b><span>Petit-déj ${f(lp)} · Crunch Mix ${f(lg)}</span></summary><label class="note" for="sessD">Jour de ma séance petits-déj et goûters</label><select id="sessD" data-sd style="margin:4px 0 10px">${[1,2,3,4,5,6,0].map(n=>`<option value="${n}"${n===sessDay()?' selected':''}>${DAYN[n]}</option>`).join('')}</select>`+row('pdj','Petit-déjeuner')+row('gouter','Goûter')+'</details>'}
$('rout').addEventListener('change',e=>{if(e.target.dataset.sd!=null){S.save('prepJour',+e.target.value);log('Séance petits-déj et goûters : '+DAYN[+e.target.value]);renderAll();return}if(e.target.dataset.rv!=null){ROUT.pdj.v=e.target.value}else if(e.target.dataset.rd){const k=e.target.dataset.rd;ROUT[k].d=e.target.value;ROUT[k].adj=0;ROUT[k].s2=false}else return;saveRout();renderAll()});
$('rout').addEventListener('click',e=>{const a=e.target.closest('[data-ra]');if(a){ROUT[a.dataset.ra].adj=(ROUT[a.dataset.ra].adj||0)+(+a.dataset.x);saveRout();renderAll();return}
 const z=e.target.closest('[data-r0]');if(z){const k=z.dataset.r0;ROUT[k]={...ROUT[k],d:'',adj:0,s2:false,buy:''};saveRout();log(`${k==='pdj'?'Petit-déj':'Crunch Mix'} : aucun lot prêt`);toast('Noté : aucun lot prêt');renderAll();return}const pk=e.target.closest('[data-pk]');if(pk){openPrep(pk.dataset.pk);return}const n=e.target.closest('[data-rn]');if(n){const k=n.dataset.rn;if(k==='pdj'&&ROUT.pdj.d)ROUT.pdj.v=nextKey('pdj');ROUT[k]={...ROUT[k],d:today(),adj:0,s2:false};saveRout();log(`Nouveau lot : ${RL[rkey(k)].titre}`);toast('Nouveau lot noté : 14 portions');renderAll()}});

// ---------- PRÉPARATION DES LOTS (étapes reprises des fiches)
const STEPS={
 A:{temps:'1 h 30 à 2 h 30, plus le refroidissement',mat:'balance, gaufrier, grille, blender, 14 emballages et 14 sachets',et:[
  ['Préparer la pâte','Mélanger 560 g de farine T80, 280 g d’avoine moulue, 42 g de levure chimique, le sel et 56 g de sucre. Fouetter 14 œufs, 980 ml de lait et 700 g de skyr ; réunir, puis ajouter 70 g de beurre fondu tiédi. Repos 10 min : pâte épaisse mais coulante.'],
  ['Cuire 28 petites gaufres','Diviser la pâte en 28 parts, cuire 3 à 5 min par fournée jusqu’à coloration dorée et cuisson à cœur. Refroidir sur une grille sans empiler.'],
  ['Garnir et congeler','Faire fondre doucement 112 g de chocolat noir avec 168 g de purée de noisettes. Étaler 20 g entre deux gaufres, emballer par portion et congeler dès refroidissement (14 sandwiches).'],
  ['Préparer 14 kits de smoothie','Par kit : 100 g de mangue, 70 g d’ananas, ½ kiwi, 2 g de gingembre. Congeler. Préparer 14 doses de chia de 10 g à sec. Garder lait et skyr au frais.']]},
 B:{temps:'3 h 30 à 5 h avec les pousses, dont 1 h 30 à 2 h actives',mat:'balance, 2 moules pour le mini-four, poêle, grille, blender, 14 emballages et 14 sachets',et:[
  ['Pétrir deux pâtes','Pour chacune : 280 g de T55, 120 g de T80, 6 g de levure sèche, 32 g de sucre, 2 œufs, 175 ml de lait tiède ; ajouter 6 g de sel et pétrir 8 à 10 min. Incorporer 60 g de beurre mou peu à peu, pétrir encore 8 à 12 min. Vanille si envie.'],
  ['Pousse et cuisson','Couvrir 1 h à 1 h 30. Façonner dans les 2 moules, laisser pousser 45 à 75 min. Cuire à 170 °C 25 à 35 min (dessus doré, mie cuite). Refroidir sur grille.'],
  ['Pain perdu','Couper chaque brioche en 7 portions. Pour chacune : 1 œuf, 50 ml de lait et vanille ; imbiber sans détremper, dorer 3 à 5 min par face dans 5 g de beurre, œuf bien cuit. Torréfier à sec 140 g d’amandes effilées et les répartir.'],
  ['Conditionner les 14 matins','Refroidir, emballer et congeler séparément. Préparer 14 kits (100 g de myrtilles et ½ banane). Lin moulu au frais dans un pot fermé.']]},
 C:{temps:'45 à 60 min actives, plus 2 à 3 h de séchage des pommes',mat:'balance, mini-four, papier cuisson, poêle, 14 sachets ou boîtes hermétiques',et:[
  ['Chips de pomme (à lancer en premier)','800 g à 1 kg de pommes en rondelles de 1 à 2 mm, peau gardée, sans chevauchement. 90 à 95 °C 1 h, retourner, puis 1 à 2 h ou plus jusqu’à ce qu’elles soient sèches et cassantes une fois froides. Peser 112 g.'],
  ['Croquants au miel','Mélanger 140 g de cajou concassées, 42 g de sésame, 140 g de riz soufflé et 56 g de miel tiédi. Former de petits tas, cuire à 160 °C 10 à 15 min en surveillant. Refroidir avant de détacher.'],
  ['Croquant salé','Mélanger 280 g d’edamames et 210 g de pois chiches grillés avec paprika, cumin et poivre. Goûter avant de saler.'],
  ['Torréfier et assembler','Griller à sec 70 g d’amandes et 112 g de graines de courge 3 à 5 min, refroidir. Tout mélanger avec les 140 g de riz soufflé restants, 70 g de noix, 42 g de grué et les chips. Répartir en 14 portions et congeler dès refroidissement.']]}};
let PREP=S.load('prep',{k:null,key:null,done:[]});
function prepDay(){const d=toSess();return d===0?'aujourd’hui':d===1?'demain':DAYN[sessDay()]}
function openPrep(k){const key=k==='pdj'?(ROUT.pdj.d?nextKey('pdj'):ROUT.pdj.v):'C';if(PREP.k!==k||PREP.key!==key)PREP={k,key,done:[]};S.save('prep',PREP);location.hash='prep';renderPrep()}
function renderPrep(){const el=$('v-prep');if(!PREP.k){el.innerHTML='<p class="empty">Aucune préparation en cours.</p>';return}const st=STEPS[PREP.key],r=RL[PREP.key];const n=PREP.done.length;
 el.innerHTML=`<button type="button" class="btn gh" data-pa="back">← Retour</button><h2>${esc(r.titre)} <small>14 portions</small></h2><p class="note" style="margin-top:0">${esc(st.temps)} · Matériel : ${esc(st.mat)}</p>
 <details class="paste"><summary>Ingrédients du lot</summary><ul>${r.lot.map(x=>`<li>${esc(x[0])} : ${esc(x[1].replace(/ \((1re semaine|gaufres \+ 1re semaine)\)/,''))}</li>`).join('')}</ul></details>`+
 st.et.map((x,i)=>`<div class="ci step${PREP.done.includes(i)?' done':''}"><input type="checkbox" id="st-${i}" data-st="${i}" ${PREP.done.includes(i)?'checked':''}><label class="nm" for="st-${i}">${i+1}. ${esc(x[0])}<small>${esc(x[1])}</small></label></div>`).join('')+
 `<div class="row2" style="margin-top:12px"><button type="button" class="btn acc" data-pa="fin" ${n<st.et.length?'disabled':''}>Lot terminé : 14 portions au congélateur</button></div><p class="note">Refroidir vite et mettre au froid dans les 2 h. Étiqueter avec la date.</p>`}
$('v-prep').addEventListener('change',e=>{const i=e.target.dataset.st;if(i==null)return;const k=+i;PREP.done=e.target.checked?[...new Set([...PREP.done,k])]:PREP.done.filter(x=>x!==k);S.save('prep',PREP);renderPrep()});
$('v-prep').addEventListener('click',e=>{const a=e.target.closest('[data-pa]')?.dataset.pa;if(a==='back')location.hash='courses';else if(a==='fin'){const k=PREP.k;if(k==='pdj')ROUT.pdj.v=PREP.key;ROUT[k]={...ROUT[k],d:today(),adj:k==='gouter'?1:0,s2:false,buy:''};saveRout();log(`Lot préparé : ${RL[PREP.key].titre}`);PREP={k:null,key:null,done:[]};S.save('prep',PREP);toast('Bravo ! 14 portions prêtes. Pense à ajuster le stock.');location.hash='stock'}});
{let ch=0;courses=courses.map(c=>{const sf=storeFor(c.n);if(sf&&(c.mag!==sf.mag||c.tip!==sf.tip)){ch++;return{...c,mag:sf.mag,tip:sf.tip}}return c});if(ch)S.save('courses',courses);consolidate()}
// ---------- ROUTING & INIT
const VIEWS=['cuisiner','stock','courses','reglages','prep','epices','maison'];
function route(){const v=VIEWS.includes(location.hash.slice(1))?location.hash.slice(1):'cuisiner';$('ttl').textContent=TITLES[v]||'Food Lab';VIEWS.forEach(x=>{$('v-'+x).hidden=x!==v;const t=$('t-'+x);if(t)t.setAttribute('aria-current',x===v||(v==='prep'&&x==='courses')||((v==='epices'||v==='maison')&&x==='stock')?'page':'false')});renderAll();if(v==='prep'||v==='epices'||v==='maison')scrollTo(0,0)}
addEventListener('hashchange',route);
let pending=false;
function renderAll(){if(location.hash==='#prep')renderPrep();if(location.hash==='#epices')renderEpices();const a=document.activeElement;if(!(a&&a.closest&&a.closest('#mzList')&&a.tagName==='INPUT'))renderMaison();if(a&&a.closest&&a.closest('.ed')&&/INPUT|SELECT/.test(a.tagName)){pending=true;return}pending=false;renderRout();renderCarnet();renderAlerts();renderGen();renderStock();renderCourses();renderSettings()}
document.addEventListener('focusout',()=>setTimeout(()=>{if(pending)renderAll()},0));
syncAct();mzDay();
const UI=S.load('ui',{});if(UI.G&&UI.day===today())G={...G,props:UI.G.props||null,detail:UI.G.detail||null,busy:false};
addEventListener('pagehide',()=>S.save('ui',{day:today(),G:{meal:G.meal,props:G.props,detail:G.detail&&G.detail.r?G.detail:null}}));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')dispatchEvent(new Event('pagehide'));else{if(!G.mealT||Date.now()-G.mealT>90*60e3){G.meal=null;G.mealT=0}mzDay();renderAll();busSync()}});
route();renderProps();if(G.detail)renderDetail();busSync();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
// ---------- RÉGLAGES
function renderPlanning(){$('wplan').innerHTML=[1,2,3,4,5,6,0].map(d=>{const p=planning[d]||{act:'repos',h:''};return `<div class="wp"><span>${DAYN[d].charAt(0).toUpperCase()+DAYN[d].slice(1)}</span><select data-wd="${d}" aria-label="Activité du ${DAYN[d]}">${ACTS.map(([k,t])=>`<option value="${k}"${p.act===k?' selected':''}>${t.replace('Entraînement basket','Basket')}</option>`).join('')}</select><input type="time" data-wh="${d}" value="${esc(p.h||'')}" aria-label="Heure du ${DAYN[d]}" ${p.act==='repos'?'hidden':''}></div>`}).join('')}
$('wplan').addEventListener('change',e=>{const d=e.target.dataset.wd??e.target.dataset.wh;if(d==null)return;const p={...(planning[d]||{act:'repos',h:''})};if(e.target.dataset.wd!=null){p.act=e.target.value;if(p.act!=='repos'&&!p.h)p.h=p.act==='basket'?'20:30':'18:00'}else p.h=e.target.value;planning={...planning,[d]:p};S.save('planning',planning);log('Planning sportif modifié');renderAll()});
$('dlcSel').addEventListener('change',e=>{S.save('dlcN',+e.target.value);renderAll()});
function renderSettings(){renderProfil();renderTastes();$('dlcSel').value=String(dlcN());renderPlanning();renderBus();if(document.activeElement!==$('magTxt'))$('magTxt').value=mags();
 const k=apiKey();$('keyState').textContent=k?`Clé enregistrée sur ce téléphone (…${k.slice(-4)}).`:'Aucune clé enregistrée : la génération de recettes est désactivée.';
 let c;try{c=JSON.parse(localStorage.getItem('fl-cost'))||{}}catch(e){c={}}const m=new Date().toISOString().slice(0,7);
 $('cost').textContent=c.m===m?`${c.n} demande${c.n>1?'s':''} ce mois-ci, environ ${(c.usd*0.95).toFixed(2).replace('.',',')} € (estimation d’après les tokens).`:'Aucune demande ce mois-ci.';
}
$('keySave').addEventListener('click',()=>{const v=$('keyIn').value.trim();if(!/^sk-ant-/.test(v))return toast('Une clé Claude commence par sk-ant-');try{localStorage.setItem('fl-key',v)}catch(e){}$('keyIn').value='';toast('Clé enregistrée');renderSettings()});
// ---------- BOÎTE AUX LETTRES (Sport + Sommeil, 19/12/2026) : lecture automatique, rien à saisir
function ghKey(){try{return localStorage.getItem('fl-gh')||''}catch(e){return''}}
// Style commun : en haut de Cuisiner, ce que disent AP (séance) et Sleep Lab (nuit), en une ligne.
function renderStat(){const el=$('stat');if(!el)return;const t=dayOf(new Date()),n=nightToday();
 const sp=t.act==='repos'?'Repos':(ACTS.find(a=>a[0]===t.act)||[,'Séance'])[1].replace('Entraînement ','')+(t.h?' · '+t.h.replace(':',' h '):'');
 const ni=n?(n.duration!=null?Math.floor(n.duration/60)+' h '+String(n.duration%60).padStart(2,'0'):'notée')+(n.bad?' · difficile':' · bonne'):'pas encore reçue';
 el.innerHTML=`<div><span><i style="color:var(--sport)">●</i> Sport${t.act!=='repos'&&!t.h?' · heure inconnue':''}</span><b>${esc(sp)}</b></div><div><span><i style="color:var(--sleep)">●</i> Nuit</span><b>${esc(ni)}</b></div>`}
function nightToday(){const n=S.load('nuit',null);return n&&n.date===today()?n:null}
function busNote(){const n=nightToday(),t=days[today()],a=[];if(n&&n.bad)a.push('Nuit difficile (Sleep Lab) : repas adaptés pour tenir la journée.');if(t&&t.src==='ap')a.push('Séance du jour reçue d’Athlete Performance.');return a.join(' ')}
async function busSync(force){const k=ghKey();if(!k||!window.Mailbox)return;if(busSync.run)return;const last=S.load('busst',{});if(!force&&last.t&&Date.now()-Date.parse(last.t)<120e3)return;busSync.run=true;
 try{const res=await Mailbox.readAll(fetch.bind(window),k,localStorage.getItem('fl-gist'));try{localStorage.setItem('fl-gist',res.id)}catch(e){}
  const r=FoodBus.applySport(days,planning,res.athlete_performance,today(),now());if(r.changed.length){days=r.days;S.save('jours',days);log(`Séances reçues d’Athlete Performance : ${r.changed.map(fmtD).join(', ')}`)}
  const si=FoodBus.sportInfo(res.athlete_performance,today());if(si){sport=si;S.save('sport',sport)}
  const n=FoodBus.lastNight(res.sleep_lab,today());if(n)S.save('nuit',n);
  S.save('busst',{t:now(),ok:true,sport:!!res.athlete_performance,sleep:!!res.sleep_lab,n:r.changed.length});if(force)toast('Boîte aux lettres lue');renderAll()}
 catch(e){S.save('busst',{t:now(),ok:false,msg:e.message});if(force)toast(e.message);renderSettings()}
 finally{busSync.run=false}}
function renderBus(){const k=ghKey(),st=S.load('busst',{});const when=st.t?new Date(st.t).toLocaleString('fr-FR',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'}):'';
 $('ghState').textContent=!k?'Pas encore reliée : colle ta clé GitHub ci-dessous.':!st.t?`Clé enregistrée (…${k.slice(-4)}). Première lecture à la prochaine ouverture.`:st.ok?`Reliée. Dernière lecture le ${when} : sport ${st.sport?'reçu':'pas encore envoyé'}, sommeil ${st.sleep?'reçu':'pas encore envoyé'}.`:`Dernier essai le ${when} : ${st.msg}`}
$('ghSave').addEventListener('click',()=>{const v=$('ghIn').value.trim();if(!Mailbox.checkToken(v))return toast('Une clé GitHub commence par github_pat_ ou ghp_');try{localStorage.setItem('fl-gh',v)}catch(e){}$('ghIn').value='';S.save('busst',{});toast('Clé enregistrée');busSync(true)});
$('ghDel').addEventListener('click',()=>{try{localStorage.removeItem('fl-gh');localStorage.removeItem('fl-gist')}catch(e){}S.save('busst',{});toast('Boîte aux lettres déconnectée');renderSettings()});
$('ghSync').addEventListener('click',()=>busSync(true));
$('keyDel').addEventListener('click',()=>{try{localStorage.removeItem('fl-key')}catch(e){}toast('Clé supprimée de ce téléphone');renderSettings()});
$('expBtn').addEventListener('click',async()=>{const t=JSON.stringify({app:'foodlab',v:1,t:now(),stock,courses,repas,jours:days,plan,planning,routines:ROUT,pending:orders,prepJour:sessDay(),codes,maison,profil:PF(),mags:mags(),menus});try{await navigator.clipboard.writeText(t);toast('Sauvegarde copiée : colle-la dans Food Lab (Claude) ou dans une note')}catch(e){$('impTxt').value=t;$('impTxt').select();toast('Sélectionné : copie-le manuellement')}});
// Code d'infos personnelles : gardé sur ce téléphone, sans toucher au stock.
function setProfil(d){let ok=false;const p=d.profil;if(p&&typeof p==='object'&&!Array.isArray(p)){const avis={};for(const [k,v] of Object.entries(p.avis&&typeof p.avis==='object'?p.avis:{}))if(R.some(r=>r[0]===k)&&typeof v==='string')avis[k]=v.slice(0,300);const t=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';S.save('profil',{a:t(p.a,30),b:t(p.b,30),sport:t(p.sport,60),gouts:t(p.gouts,2000),...Object.fromEntries(LK.map(k=>[k,t(p[k],1000)]).filter(x=>x[1])),avis});ok=true}
 if(typeof d.mags==='string'&&d.mags.trim()){S.save('mags',d.mags.trim().slice(0,3000));ok=true}
 if(p&&d.planning&&typeof d.planning==='object'){const pl={};for(const [k,v] of Object.entries(d.planning))if(/^[0-6]$/.test(k)&&v&&ACTS.some(a=>a[0]===v.act)&&/^(\d{2}:\d{2})?$/.test(v.h||''))pl[k]={act:v.act,h:v.h||''};if(Object.keys(pl).length){planning=pl;S.save('planning',planning)}}return ok}
$('impBtn').addEventListener('click',()=>{let d;try{d=JSON.parse($('impTxt').value.trim())}catch(e){return toast('Texte non reconnu : colle le code complet')}
  if(!Array.isArray(d)&&d&&d.codes&&typeof d.codes==='object'){for(const [k,v] of Object.entries(d.codes).slice(-400))if(SL.barcode(k)===k&&v&&typeof v.n==='string'&&!codes[k])codes[k]={n:v.n.slice(0,80),qty:String(v.qty||'').slice(0,60),zone:ZN[v.zone]?v.zone:'plac',sid:String(v.sid||'')};S.save('codes',codes)}
  const mz=!Array.isArray(d)&&d&&Array.isArray(d.maison)?mzImport(d.maison):0;
  if(mz&&!d.stock&&!d.profil){$('impTxt').value='';log(`Import : ${mz} produit(s) de la maison réglé(s)`);toast(mz+' réglage(s) de la maison enregistré(s)');location.hash='maison';renderAll();return}
  const pf=!Array.isArray(d)&&d&&setProfil(d);if(pf&&!d.stock){$('impTxt').value='';log('Import : infos personnelles');toast('Prénoms, goûts et magasins enregistrés');renderAll();renderSettings();return}
 const arr=Array.isArray(d)?d:d&&d.stock;if(!Array.isArray(arr)||!arr.every(s=>s&&typeof s.n==='string'&&typeof s.zone==='string'))return toast('Code non reconnu');
 const clean=s=>({id:String(s.id||slug(s.n)),n:String(s.n).slice(0,80),zone:ZN[s.zone]?s.zone:'plac',lvl:LV[s.lvl]?s.lvl:'unk',qty:String(s.qty||'').slice(0,60),d:/^\d{4}-\d{2}-\d{2}$/.test(s.d||'')?s.d:'',p:!!s.p,note:String(s.note||'').slice(0,120),...(typeof s.r==='boolean'?{r:s.r}:{}),...(/^\d{4}-\d{2}-\d{2}$/.test(s.o||'')?{o:s.o,...(s.od>0?{od:+s.od}:{})}:{}),...(typeof s.ep==='boolean'?{ep:s.ep}:{}),...(s.na===true&&s.lvl==='none'?{na:true}:{}),upd:s.upd||now()});
 stock=arr.map(clean);S.save('stock',stock);
 if(Array.isArray(d.courses)){courses=d.courses.filter(c=>c&&typeof c.n==='string').map(c=>({id:String(c.id||slug(c.n)+Date.now()),n:String(c.n).slice(0,80),qty:String(c.qty||''),ray:String(c.ray||guessRay(c.n)),done:!!c.done}));S.save('courses',courses)}
 if(Array.isArray(d.repas)){repas=d.repas.filter(x=>x&&typeof x.titre==='string').map(x=>({...x,note:ML.note(x.note),note2:ML.note(x.note2)}));saveMeals()}
 if(Array.isArray(d.menus)||d.plan){const pt=d.plan&&Array.isArray(d.plan.items)?[{t:d.plan.t,titres:d.plan.items.map(x=>x&&x.titre)}]:[];menus=[...pt,...(Array.isArray(d.menus)?d.menus:[])].filter(m=>m&&Array.isArray(m.titres)).slice(0,3).map(m=>({t:String(m.t||''),titres:m.titres.filter(t=>typeof t==='string').slice(0,12)}));S.save('menus',menus)}
 log(`Import : ${stock.length} produits chargés`);$('impTxt').value='';toast(stock.length+' produits importés');location.hash='cuisiner';renderAll()});

// ---------- TICKETS DE CAISSE / COMMANDES DRIVE
let T={busy:false,err:'',items:null,mag:''};
function readFile(f){return new Promise((ok,ko)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=ko;r.readAsDataURL(f)})}
async function prepFile(f){
 if(f.type==='application/pdf'){if(f.size>20e6)throw{msg:'PDF trop lourd (20 Mo max)'};return{pdf:true,data:(await readFile(f)).split(',')[1]}}
 const url=await readFile(f);const img=await new Promise((ok,ko)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>ko({msg:'Image illisible : prends la photo en JPEG'});i.src=url});
 const M=2000,k=Math.min(1,M/Math.max(img.naturalWidth,img.naturalHeight));const c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*k);c.height=Math.round(img.naturalHeight*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);
 return{data:c.toDataURL('image/jpeg',0.85).split(',')[1]};
}
async function scanTicket(files,text){
 if(!apiKey()){T.err='Ajoute d’abord ta clé API Claude dans Réglages.';return renderTicket()}
 T={busy:true,err:'',items:null,mag:''};renderTicket();
 try{
  const fs=[];for(const f of [...(files||[])].slice(0,5))fs.push(await prepFile(f));
  const prompt=`Tu mets à jour le stock alimentaire d'un foyer à partir ${text?'du texte d’une commande ci-dessous':fs.length>1?'de ces photos ou fichiers (un même ticket ou une même commande en plusieurs parties)':'de ce ticket de caisse ou de cette commande drive'}.
STOCK ACTUEL (id : nom) :
${stock.map(s=>s.id+' : '+s.n).join('\n')}
Pour chaque article acheté : « ticket » = libellé tel qu'écrit ; « nom » = nom simple et clair en français (ex. « Filets de poulet », pas de marque ni de code) ; « quantite » = quantité achetée lisible (ex. « 2 x 500 g ») ; « zone » = frigo, congel (surgelés), fl (fruits et légumes frais) ou plac (épicerie, placard) ; « stock_id » = id du produit correspondant dans le stock actuel s'il existe, sinon chaîne vide ; « alimentaire » = false pour hygiène, entretien, animaux, sacs, consignes, remises (pour papier toilette, lessive, éponges… mets dans « quantite » le nombre total d'unités, ex. « 12 rouleaux », « 40 lavages ») ; « conservation_jours » = durée de conservation typique après achat pour un produit frais (ex. viande 3, poisson 2, yaourt 20, salade 4), 0 pour épicerie, surgelés et produits stables.
« type » : « commande » s'il s'agit d'une commande drive ou en ligne pas encore récupérée (bon de commande, mail de confirmation, créneau de retrait), sinon « ticket » (achat déjà fait). « retrait » : date et heure de retrait ou de livraison au format AAAA-MM-JJ HH:MM si elle figure dans le document (année ${new Date().getFullYear()} si absente), sinon vide.
Regroupe les lignes identiques. Ignore totaux, remises et moyens de paiement. N'invente rien d'illisible.${text?'\n\nCOMMANDE :\n'+text.slice(0,20000):''}
Réponds uniquement en JSON : {"magasin":"…","type":"ticket|commande","retrait":"","articles":[{"ticket":"…","nom":"…","quantite":"…","zone":"frigo","stock_id":"","alimentaire":true,"conservation_jours":3}]}`;
  const r=await ask(prompt,SCH_TICKET,fs);
  T.items=(r.articles||[]).filter(a=>a&&a.nom).map((a,i)=>({...a,i,on:a.alimentaire!==false||!!MZ.match(a.nom,maison)}));T.mag=r.magasin||'';T.type=r.type==='commande'?'commande':'ticket';T.when=/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}$/.test(r.retrait||'')?r.retrait.replace(' ','T'):'';
  if(!T.items.length)T.err='Je n’ai reconnu aucun article : reprends la photo bien à plat et éclairée.';
 }catch(e){T.err=e&&e.msg?e.msg:errText(e)}
 T.busy=false;renderTicket();
}
function renderTicket(){
 const el=$('tk');
 if(T.busy){el.innerHTML='<p class="wait">Je lis le ticket…</p>';return}
 if(T.err){el.innerHTML=`<div class="alert info">${esc(T.err)}</div>`;return}
 if(!T.items){el.innerHTML='';return}
 const n=T.items.filter(a=>a.on).length;
 el.innerHTML=`<div class="card"><h2>Articles reconnus <small>${esc(T.mag)}</small></h2><div class="chipset" style="margin-bottom:8px"><button type="button" class="chip" data-tt="ticket" aria-pressed="${T.type!=='commande'}">Déjà chez moi</button><button type="button" class="chip" data-tt="commande" aria-pressed="${T.type==='commande'}">Commande à récupérer</button></div>${T.type==='commande'?`<label class="note" for="tkWhen">Retrait prévu</label><input id="tkWhen" type="datetime-local" value="${esc(T.when||'')}" style="margin-bottom:8px">`:''}<p class="note" style="margin-top:0">Décoche ce qui ne va pas dans le stock.</p>`+T.items.map(a=>{const mz=MZ.match(a.nom,maison);if(mz)return `<div class="ci${a.on?'':' done'}"><input type="checkbox" id="tk-${a.i}" data-tk="${a.i}" ${a.on?'checked':''}><label class="nm" for="tk-${a.i}">${esc(a.nom)} <span class="q">${esc(a.quantite)}</span><small>La maison · ${esc(mz.n)}</small></label></div>`;const s=(a.stock_id&&stock.find(x=>x.id===a.stock_id))||findStock(a.nom);return `<div class="ci${a.on?'':' done'}"><input type="checkbox" id="tk-${a.i}" data-tk="${a.i}" ${a.on?'checked':''}><label class="nm" for="tk-${a.i}">${esc(a.nom)} <span class="q">${esc(a.quantite)}</span><small>${esc(ZN[a.zone]||'')} · ${s?'mise à jour de « '+esc(s.n)+' »':'nouveau produit'}${a.conservation_jours>0?' · à consommer sous ≈'+a.conservation_jours+' j':''}</small></label></div>`}).join('')+`<div class="row2"><button type="button" class="btn acc" id="tkOk" ${n?'':'disabled'}>${T.type==='commande'?'Enregistrer la commande ('+n+')':'Mettre à jour le stock ('+n+')'}</button><button type="button" class="btn gh" id="tkNo">Annuler</button></div></div>`;
}
function applyTicket(){
 const its=T.items.filter(a=>a.on);
 if(T.type==='commande'){const ids=[];for(const a of its){const c=courses.find(c=>!c.done&&norm(c.n)===norm(a.nom));if(c)ids.push(c.id)}if(ids.length)delCourses(ids);
  orders.push({id:'o'+Date.now().toString(36),mag:T.mag||'Drive',when:T.when||'',items:its.map(a=>({nom:a.nom,quantite:a.quantite,zone:a.zone,stock_id:a.stock_id,conservation_jours:a.conservation_jours}))});S.save('pending',orders);
  log(`Commande ${T.mag||''} enregistrée (${its.length} article(s), retrait ${T.when?stamp(T.when):'à confirmer'})`);toast(`Commande enregistrée : le stock sera mis à jour quand tu l’auras récupérée`);T={busy:false,err:'',items:null,mag:''};renderAll();renderTicket();return}
 stockIn(its,'Ticket'+(T.mag?' '+T.mag:''));T={busy:false,err:'',items:null,mag:''};renderAll();renderTicket();
}
function stockIn(its,label){let up=0,nw=0,bought=[];
  for(const a of its){if(MZ.match(a.nom,maison)){const m=mzBuy(a.nom,a.quantite,true);up++;const c=courses.find(c=>!c.done&&(MZ.match(c.n,maison)||{}).id===m.id);if(c)bought.push(c.id);continue}const s=(a.stock_id&&stock.find(x=>x.id===a.stock_id))||findStock(a.nom);let d='';if(a.conservation_jours>0){const x=shift(a.conservation_jours);d=dkey(x)}
  if(s){putStock({...fresh(s),lvl:'ok',qty:a.quantite||s.qty,d:d||s.d,note:s.note});up++}else{let id=slug(a.nom);if(stock.some(x=>x.id===id))id+='-'+Date.now().toString(36);putStock({id,n:a.nom,zone:a.zone,lvl:'ok',qty:a.quantite||'',d,p:false,note:d?'date estimée':''});nw++}
  const c=courses.find(c=>!c.done&&(norm(c.n)===norm(a.nom)||findStock(c.n)===(s||null)&&s));if(c)bought.push(c.id)}
 if(bought.length)delCourses(bought);
 log(`${label} : ${up} produit(s) mis à jour, ${nw} ajouté(s)${bought.length?', '+bought.length+' retiré(s) de la liste de courses':''}`);
 toast(`Stock à jour : ${up+nw} produit(s)${bought.length?', '+bought.length+' coché(s) sur la liste':''}`);
}
function pickup(id){const o=orders.find(x=>x.id===id);if(!o)return;stockIn(o.items,'Commande '+o.mag+' récupérée');orders=orders.filter(x=>x.id!==id);S.save('pending',orders);renderAll()}
function pendingCards(){return orders.map(o=>{const w=o.when?new Date(o.when):null,due=!w||Date.now()>=w-30*60e3,lbl=w?w.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'numeric'})+' à '+w.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}):'date à confirmer';
 return due?`<div class="alert shop"><b>Courses ${esc(o.mag)} à récupérer</b>Retrait ${esc(lbl)} · ${o.items.length} article(s). Le stock se met à jour quand tu confirmes.<br><button type="button" class="btn" data-pick="${esc(o.id)}">C’est récupéré</button></div>`:`<div class="alert info"><b>Commande ${esc(o.mag)} en cours</b>Retrait ${esc(lbl)} · ${o.items.length} article(s), pas encore dans le stock.</div>`}).join('')}
function pendingHas(name){const k=norm(name);return orders.some(o=>o.items.some(a=>{const n=norm(a.nom);return n===k||(n.length>3&&k.includes(n))||(k.length>3&&n.includes(k))}))}
$('tkFile').addEventListener('change',e=>{const f=e.target.files;if(f&&f.length)scanTicket(f);e.target.value=''});
$('tkPaste').addEventListener('click',()=>{const t=$('tkTxt').value.trim();if(t.length<20)return toast('Colle d’abord le texte de la commande');$('tkTxt').value='';scanTicket(null,t)});
$('tk').addEventListener('change',e=>{if(e.target.id==='tkWhen'){T.when=e.target.value;return}const i=e.target.dataset.tk;if(i==null)return;T.items[+i].on=e.target.checked;renderTicket()});
$('tk').addEventListener('click',e=>{const tt=e.target.closest('[data-tt]');if(tt){T.type=tt.dataset.tt;renderTicket();return}if(e.target.id==='tkOk')applyTicket();else if(e.target.id==='tkNo'){T.items=null;renderTicket()}});

// ---------- CODE-BARRES (v2.0) : caméra, photo ou numéro. Seul le numéro part chez Open Food Facts.
let codes=S.load('codes',{}),BC=null,cam=null;
const FMT=['ean_13','ean_8','upc_a'];
function zxing(){return zxing.p||(zxing.p=new Promise((ok,ko)=>{if(window.ZXing)return ok(window.ZXing);const s=document.createElement('script');s.src='vendor/zxing.min.js';s.onload=()=>ok(window.ZXing);s.onerror=()=>{zxing.p=null;ko(Error('lecteur'))};document.head.append(s)}))}
async function reader(){const Z=await zxing(),h=new Map([[Z.DecodeHintType.POSSIBLE_FORMATS,[Z.BarcodeFormat.EAN_13,Z.BarcodeFormat.EAN_8,Z.BarcodeFormat.UPC_A]],[Z.DecodeHintType.TRY_HARDER,true]]);return new Z.BrowserMultiFormatReader(h,200)}
async function native(){try{if(!('BarcodeDetector'in window))return null;const f=await BarcodeDetector.getSupportedFormats();return f.includes('ean_13')?new BarcodeDetector({formats:FMT.filter(x=>f.includes(x))}):null}catch(e){return null}}
function camStop(){const c=cam;cam=null;if(!c)return;c.on=false;try{c.rd&&c.rd.reset()}catch(e){}if(c.st)c.st.getTracks().forEach(t=>t.stop())}
async function camStart(){camStop();const c=cam={on:true};BC={cam:true,msg:'Vise le code-barres, à 10-15 cm.'};renderScan();
 try{if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw{name:'NoCam'};
  const st=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280}}});if(!c.on)return st.getTracks().forEach(t=>t.stop());c.st=st;
  const v=$('bcVid');v.srcObject=st;await v.play().catch(()=>{});const nat=await native(),rd=nat?null:await reader();if(!c.on)return;c.rd=rd;
  const cv=document.createElement('canvas'),Z=window.ZXing;
  const tick=async()=>{if(!c.on)return;let t='';if(v.videoWidth){try{if(nat){const x=await nat.detect(v);t=x[0]&&x[0].rawValue}else{cv.width=v.videoWidth;cv.height=v.videoHeight;cv.getContext('2d',{willReadFrequently:true}).drawImage(v,0,0);t=rd.decodeBitmap(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(cv)))).getText()}}catch(e){}}
   if(!c.on)return;const k=SL.barcode(t);if(k){camStop();lookup(k);return}setTimeout(tick,180)};tick();
 }catch(e){if(cam===c)camStop();BC={msg:e&&e.name==='NotAllowedError'?'Caméra refusée. Autorise-la dans les réglages de Safari, ou utilise la photo ou le numéro.':'Caméra indisponible ici. Utilise la photo ou le numéro.'};renderScan()}}
async function photoCode(f){camStop();BC={msg:'Je lis la photo…'};renderScan();
 try{const url=await readFile(f),img=await new Promise((ok,ko)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=ko;i.src=url});const nat=await native();let k=null;
  if(nat){try{const x=await nat.detect(img);k=SL.barcode(x[0]&&x[0].rawValue)}catch(e){}}
  if(!k){const rd=await reader(),Z=window.ZXing;for(const M of [1200,2000,700]){for(const rot of [0,90]){const q=Math.min(1,M/Math.max(img.naturalWidth,img.naturalHeight)),w=Math.round(img.naturalWidth*q),h=Math.round(img.naturalHeight*q),c=document.createElement('canvas');c.width=rot?h:w;c.height=rot?w:h;const x=c.getContext('2d');if(rot){x.translate(h,0);x.rotate(Math.PI/2)}x.drawImage(img,0,0,w,h);try{k=SL.barcode(rd.decodeBitmap(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(c)))).getText())}catch(e){}if(k)break}if(k)break}}
  if(k)return lookup(k);BC={msg:'Code non lu : reprends la photo de près, bien nette, ou tape le numéro.'}
 }catch(e){BC={msg:'Photo illisible : essaie en JPEG, ou tape le numéro.'}}renderScan()}
async function otherBase(k){const ask1=async u=>{const ac=new AbortController(),h=setTimeout(()=>ac.abort(),6000);try{const r=await fetch(u,{credentials:'omit',referrerPolicy:'no-referrer',signal:ac.signal});return r.ok?SL.product(await r.json().catch(()=>null)):null}catch(e){return null}finally{clearTimeout(h)}};return(await Promise.all(SL.otherUrls(k).map(ask1))).find(Boolean)||null}
// Produit inconnu des bases : l'IA lit l'emballage (une photo, une demande), puis tu vérifies.
async function readPack(f){const k=BC&&BC.code;if(!k)return;if(!apiKey())return toast('Il faut ta clé API Claude (Réglages)');BC={...BC,busy:true,msg:'Je lis l’emballage…'};renderScan();
 try{const r=await ask(`Lis l'emballage de ce produit acheté en France. « nom » : nom simple et clair, sans marque (ex. « Tomates au basilic et au vinaigre », « Coquillettes ») ; « quantite » : contenance écrite (ex. « 500 g ») ou vide ; « remarque » : seulement une précision utile écrite dessus (ex. « 120 g égoutté »), sinon vide ; « zone » : frigo, congel, fl (fruits et légumes frais) ou plac ; « lisible » : false si tu ne peux pas lire le produit. N'invente rien.
Réponds uniquement en JSON : {"nom":"…","quantite":"…","remarque":"","zone":"plac","lisible":true}`,SCH_PACK,[await prepFile(f)]);if(!BC||BC.code!==k)return;
  BC=r.lisible&&r.nom?{code:k,unk:true,n:String(r.nom).slice(0,80),qty:String(r.quantite||'').slice(0,60),note:String(r.remarque||'').slice(0,120),zone:ZN[r.zone]?r.zone:'plac',msg:'Lu sur l’emballage : vérifie, puis ajoute.'}:{...BC,busy:false,msg:'Emballage illisible : reprends la photo de face, ou écris le nom.'}}
 catch(e){if(!BC||BC.code!==k)return;BC={...BC,busy:false,msg:e&&e.msg?e.msg:errText(e)}}renderScan(true)}
$('pkFile').addEventListener('change',e=>{const f=e.target.files&&e.target.files[0];if(f)readPack(f);e.target.value=''});
async function lookup(k){const old=codes[k];if(old){BC={code:k,...old,msg:'Déjà connu de ton téléphone.'};return renderScan(true)}
 BC={code:k,busy:true,msg:'Je cherche le nom du produit…'};renderScan();let p=null,msg='';
 try{const ac=new AbortController(),h=setTimeout(()=>ac.abort(),8000);const r=await fetch(SL.productUrl(k),{credentials:'omit',referrerPolicy:'no-referrer',signal:ac.signal});clearTimeout(h);if(r.status===429)msg='Trop de recherches d’un coup : attends une minute, ou écris le nom.';else if(r.ok||r.status===404)p=SL.product(await r.json().catch(()=>null));else msg='Base de produits indisponible : écris le nom.';if(!p&&!msg)p=await otherBase(k)}catch(e){msg='Pas de réponse de la base de produits : écris le nom.'}
 if(!BC||BC.code!==k)return;BC={code:k,unk:!p,n:p?p.n:'',qty:p?p.qty:'',zone:p?p.zone:'plac',msg:p?'Vérifie le nom et la date, puis ajoute.':msg||'Les bases publiques ne connaissent pas ce produit. Prends l’emballage en photo ou écris le nom : au prochain scan, je le reconnaîtrai.'};renderScan(true)}
function renderScan(focus){const el=$('bc');if(!BC){el.innerHTML='';return}
 if(BC.code&&!BC.busy){const s=BC.n&&(stock.find(x=>x.id===BC.sid)||findStock(BC.n));el.innerHTML=`<form class="card" id="bcF"><h2>Produit scanné <small>${esc(BC.code)}</small></h2><p class="note" style="margin-top:0">${esc(BC.msg)}</p>${BC.unk?'<label class="btn bcl" for="pkFile" style="margin-bottom:10px">Photographier l’emballage</label>':''}<div class="ed" style="padding:0"><div class="full"><label for="bc-n">Nom</label><input id="bc-n" list="stocklist" required maxlength="80" value="${esc(BC.n)}"></div><div><label for="bc-q">Quantité</label><input id="bc-q" maxlength="60" value="${esc(BC.qty)}"></div><div><label for="bc-d">Date limite</label><input id="bc-d" type="date"></div><div class="full"><label for="bc-z">Zone</label><select id="bc-z">${ZONES.map(([z,t])=>`<option value="${z}"${BC.zone===z?' selected':''}>${t}</option>`).join('')}</select></div>${s?`<label class="full bcs"><input type="checkbox" id="bc-m" checked> Mettre à jour « ${esc(s.n)} » déjà en stock</label>`:''}</div><div class="row2"><button class="btn acc">Ajouter au stock</button><button type="button" class="btn gh" data-bc="stop">Annuler</button></div></form>`;el.querySelector('form').dataset.sid=s?s.id:'';if(focus)el.scrollIntoView({block:'nearest'});return}
 el.innerHTML=`<div class="card">${BC.cam?'<video id="bcVid" muted playsinline autoplay></video>':''}<p class="note" style="margin-top:0" role="status">${esc(BC.msg||'')}</p><div class="row2">${BC.cam||BC.busy?'':'<button type="button" class="btn acc" data-bc="cam">Ouvrir la caméra</button>'}<label class="btn bcl" for="bcFile">Prendre une photo</label><button type="button" class="btn gh" data-bc="stop">Fermer</button></div><form class="row2" id="bcNum"><input id="bc-num" inputmode="numeric" autocomplete="off" placeholder="Ou tape le numéro sous le code" aria-label="Numéro du code-barres" style="flex:1"><button class="btn">OK</button></form><p class="note">Seul le numéro du code-barres est envoyé, à Open Food Facts et ses bases sœurs (publiques), pour trouver le nom. L’image reste sur ton téléphone.</p></div>`}
$('bcGo').addEventListener('click',()=>camStart());
$('bcFile').addEventListener('change',e=>{const f=e.target.files&&e.target.files[0];if(f)photoCode(f);e.target.value=''});
$('bc').addEventListener('click',e=>{const a=e.target.closest('[data-bc]')?.dataset.bc;if(a==='stop'){camStop();BC=null;renderScan()}else if(a==='cam')camStart()});
$('bc').addEventListener('submit',e=>{e.preventDefault();if(e.target.id==='bcNum'){const k=SL.barcode($('bc-num').value);if(!k)return toast('Numéro à vérifier : 8 ou 13 chiffres');camStop();lookup(k);return}
 const n=$('bc-n').value.trim();if(!n)return;const q=$('bc-q').value.trim(),d=$('bc-d').value,z=$('bc-z').value,m=$('bc-m'),s=m?m.checked&&stock.find(x=>x.id===e.target.dataset.sid):stock.find(x=>norm(x.n)===norm(n)),nt=BC.note||'';let id;
  if(MZ.match(n,maison)){mzBuy(n,q);codes[BC.code]={n,qty:q,zone:z,sid:''};S.save('codes',codes);const c=courses.find(c=>!c.done&&norm(c.n)===norm(n));if(c)delCourses([c.id]);BC={msg:n+' : ajouté dans La maison. Un autre produit ?'};renderScan();return}
 if(s){id=s.id;const same=s.lvl!=='none'&&s.lvl!=='unk'&&SL.qty(s.qty)&&SL.qty(q);putStock({...(s.lvl==='none'?fresh(s):s),lvl:'ok',note:s.note||nt,qty:same?s.qty+' + '+q:q||s.qty,d:s.lvl!=='none'&&s.d&&(!d||s.d<d)?s.d:d,zone:z},`${s.n} : ajouté par code-barres`)}
 else{id=slug(n);if(stock.some(x=>x.id===id))id+='-'+Date.now().toString(36);putStock({id,n,zone:z,lvl:'ok',qty:q,d,p:false,note:nt},`${n} ajouté par code-barres (${ZN[z]})`)}
 codes[BC.code]={n,qty:q,zone:z,sid:id};const ks=Object.keys(codes);if(ks.length>400)delete codes[ks[0]];S.save('codes',codes);const c=courses.find(c=>!c.done&&norm(c.n)===norm(n));if(c)delCourses([c.id]);
 BC={msg:n+' ajouté. Un autre produit ?'};renderScan();toast(n+' ajouté au stock')});
addEventListener('hashchange',()=>{if(cam){camStop();BC=null;renderScan()}});addEventListener('pagehide',()=>{if(cam){camStop();BC=null;renderScan()}});

function renderProfil(){const p=PF(),nn=NM();$('lkA').textContent=nn.a;$('lkB').textContent=nn.b;for(const [id,k] of [['pfA','a'],['pfB','b'],['pfS','sport'],['pfG','gouts'],...LK.map(k=>['pf-'+k,k])])if(document.activeElement!==$(id))$(id).value=S.load('profil',{})?.[k]||'';const n=Object.keys(p.avis).length;$('pfN').textContent=n?`${n} avis sur les recettes gardés sur ce téléphone.`:'Aucun avis de recette enregistré.'}
$('pfSave').addEventListener('click',()=>{setProfil({profil:{a:$('pfA').value,b:$('pfB').value,sport:$('pfS').value,gouts:$('pfG').value,...Object.fromEntries(LK.map(k=>[k,$('pf-'+k).value])),avis:PF().avis}});toast('Infos enregistrées sur ce téléphone');renderAll()});
$('magSave').addEventListener('click',()=>{const v=$('magTxt').value.trim();S.save('mags',v||DEFMAGS);toast('Magasins enregistrés');renderAll()});
$('magReset').addEventListener('click',()=>{S.save('mags',DEFMAGS);$('magTxt').value=DEFMAGS;toast('Liste par défaut remise')});
