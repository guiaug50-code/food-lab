import Anthropic from './vendor/anthropic.js';
const MODEL='claude-opus-5-5',PRICE_IN=4/1e6,PRICE_OUT=20/1e6;
const SL=window.StockLib,ML=window.MenuLib,MZ=window.MaisonLib,FL=window.FoyerLib;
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
function trackUsage(u){if(!u)return;const m=new Date().toISOString().slice(0,7);let c;try{c=JSON.parse(localStorage.getItem('fl-cost'))||{}}catch(e){c={}}if(c.m!==m)c={m,usd:0,n:0};c.usd+=(u.input_tokens||0)*PRICE_IN+(u.output_tokens||0)*PRICE_OUT;c.n++;try{localStorage.setItem('fl-cost',JSON.stringify(c))}catch(e){}}
async function ask(prompt,schema,files){
 const client=new Anthropic({apiKey:apiKey(),dangerouslyAllowBrowser:true,maxRetries:2,timeout:240000});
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
const TITLES={cuisiner:'Cuisiner',stock:'Mon stock',courses:'Courses',prep:'Ma semaine',epices:'Mes épices',maison:'La maison',reglages:'Réglages'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById(id);
let resC=null; // réserves calculées, à refaire quand le stock ou la semaine change
const S={load(k,d){try{const v=JSON.parse(localStorage.getItem('fl-'+k));return v??d}catch(e){return d}},save(k,v){if(k==='stock'||k==='semaine')resC=null;try{localStorage.setItem('fl-'+k,JSON.stringify(v))}catch(e){toast('Mémoire du téléphone pleine')}}};
let stock=S.load('stock',[]),courses=S.load('courses',[]),journal=S.load('journal',[]),days=S.load('jours',{}),repas=S.load('repas',[]),open=null,sFilter='all';
let plan=S.load('plan',null);
let orders=S.load('pending',[]);
// Semaine de petits-déj et goûters. Les anciens lots programmés encore à manger sont repris.
const semClean=w=>{const o=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{},rec=x=>x&&typeof x.titre==='string'&&Array.isArray(x.ing)?{...x,done:Array.isArray(x.done)?x.done:[]}:null,r={hist:Array.isArray(o(w).hist)?w.hist.filter(t=>typeof t==='string').slice(0,10):[]};
 for(const k of ['pdj','gouter']){const x=o(o(w)[k]),l=x.lot;r[k]={lot:l&&typeof l.titre==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(l.d||'')?{titre:l.titre,jour:String(l.jour||''),d:l.d,j:l.j>0?+l.j:7,adj:+l.adj||0}:null,next:rec(x.next),props:Array.isArray(x.props)?x.props.map(rec).filter(Boolean):null}}return r};
const oldLots=()=>{const r=S.load('routines',null)||{},T={A:'Gaufres chocolat-noisette et smoothie tropical',B:'Brioche perdue vanille-amande et smoothie myrtille',C:'Crunch Mix'},J='Réchauffer 8 à 12 min au mini-four à 160-170 °C, et mixer un kit de smoothie avec du skyr et du lait.',w={};
 if(r.pdj&&r.pdj.d)w.pdj={lot:{titre:T[r.pdj.v]||T.A,jour:J,d:r.pdj.d,j:14,adj:r.pdj.adj}};if(r.gouter&&r.gouter.d)w.gouter={lot:{titre:T.C,jour:'Sortir une portion congelée la veille ou le matin.',d:r.gouter.d,j:14,adj:(r.gouter.adj||0)-1}};return w};
let WK=semClean(S.load('semaine',null)||oldLots());
// 3 derniers menus (titres seulement) et charge reçue de Sport, gardés sur le téléphone.
let menus=S.load('menus',[]),sport=S.load('sport',null);
const saveMeals=()=>{repas=ML.keepMeals(repas,200);S.save('repas',repas)};
let G={act:null,h:'',meal:null,props:null,detail:null,cooked:null,busy:false,err:''};
function toast(t,undo){const e=$('toast');e.textContent=t;e.classList.toggle('act',!!undo);if(undo){const b=document.createElement('button');b.type='button';b.textContent='Annuler';b.onclick=()=>{e.classList.remove('on','act');undo()};e.append(b)}e.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>e.classList.remove('on','act'),undo?6000:2400)}
const now=()=>new Date().toISOString();
function today(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function stamp(iso){const d=new Date(iso);return d.toLocaleDateString('fr-FR')+' '+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}
const fmtD=s=>s?new Date(s+'T12:00').toLocaleDateString('fr-FR'):'';
function daysTo(s){if(!s)return null;const a=new Date(today()+'T12:00'),b=new Date(s+'T12:00');return Math.round((b-a)/864e5)}
function slug(n){return norm(n).replace(/ /g,'-').slice(0,60)||('x'+Date.now())}
function log(txt){journal.unshift({t:now(),txt});journal=journal.slice(0,300);S.save('journal',journal)}
function putStock(it,msg){it={...it,upd:now()};if(it.na&&it.lvl!=='none')delete it.na;const i=stock.findIndex(s=>s.id===it.id);if(i>=0)stock[i]=it;else stock.push(it);S.save('stock',stock);if(msg)log(msg);renderAll()}
function delStock(id,msg){stock=stock.filter(s=>s.id!==id);S.save('stock',stock);if(msg)log(msg);renderAll()}
// Fini ou jeté : le produit quitte l'écran Stock (gardé en mémoire, à remettre d'un geste). Un reste est effacé.
function endStock(s,how){const old={...s},txt=`${s.n} : ${how}`;if(s.rs)delStock(s.id,txt);else putStock({...fresh(s),lvl:'none',qty:'',d:'',p:false,fin:today()},txt);toast(txt,()=>{putStock(old,`${s.n} : remis dans le stock`)})}
const later=(s,n)=>{const l=lim(s),b=l&&daysTo(l)>0?new Date(l+'T12:00'):new Date();b.setDate(b.getDate()+n);putStock({...s,x:dkey(b)},`${s.n} : gardé jusqu’au ${fmtD(dkey(b))}`);toast(`${s.n} : je te redemande le ${fmtD(dkey(b))}`)};
const outBtns=s=>`<div class="outb"><button type="button" class="btn" data-out="fini" data-oid="${esc(s.id)}" aria-label="${esc(s.n)} : c’est fini">C’est fini</button><button type="button" class="btn" data-out="jete" data-oid="${esc(s.id)}" aria-label="${esc(s.n)} : jeter">Jeter</button><button type="button" class="btn" data-out="1" data-oid="${esc(s.id)}" aria-label="${esc(s.n)} : garder un jour de plus">J+1</button><button type="button" class="btn" data-out="2" data-oid="${esc(s.id)}" aria-label="${esc(s.n)} : garder deux jours de plus">J+2</button></div>`;
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-out]'),s=b&&stock.find(x=>x.id===b.dataset.oid);if(!s)return;const o=b.dataset.out;if(o==='fini'||o==='jete')endStock(s,o==='fini'?'fini':'jeté');else later(s,+o)});
function putCourse(it,msg){it={...it,upd:now()};const i=courses.findIndex(c=>c.id===it.id);if(i>=0)courses[i]=it;else courses.push(it);S.save('courses',courses);if(msg)log(msg);renderAll()}
function delCourses(ids,msg){courses=courses.filter(c=>!ids.includes(c.id));S.save('courses',courses);if(msg)log(msg);renderAll()}
// Réserve : ingrédients de la préparation choisie, à la quantité près (v2.5). Le choix à la main (s.r) gagne toujours.
// Produits de tous les jours en quantité inconnue : jamais bloqués en entier, sinon plus de beurre ni d'œufs pour les repas.
const STAPLE=/^(beurre|lait|oeuf|farine|sucre|miel|huile|levure|sel|creme)( |$)/;
function resMap(){if(resC)return resC;const m=new Map();for(const k of ['pdj','gouter'])for(const g of (WK[k].next||{ing:[]}).ing){const s=findStock(g.n);if(!s||s.lvl==='none'||s.r===false||ML.isSpice(s))continue;const o=m.get(s.id)||{s,v:0,ok:true},b=FL.base(g.q,FL.rowOf(s.n));if(b){o.v+=b.v;o.u=b.u}else o.ok=false;m.set(s.id,o)}
 for(const o of m.values()){const h=o.ok&&FL.have(o.s,FL.rowOf(o.s.n));if(h&&(h.u===o.u||(h.u!=='u'&&o.u!=='u'))){o.free=Math.max(0,h.v-o.v);o.fu=h.u;o.all=o.free<h.v*0.1}else o.all=!STAPLE.test(norm(SL.unbox(o.s.n)))}return resC=m}
const resOf=s=>typeof s.r==='boolean'?null:resMap().get(s.id)||null;
const reserved=s=>!!s&&(typeof s.r==='boolean'?s.r:!!(resOf(s)||{}).all);
// Ce qu'on peut utiliser d'un produit en dehors des petits-déj et goûters.
const avail=s=>{if(!s||reserved(s))return null;const o=resOf(s);return o&&o.free!=null?{...s,qty:SL.fmt(o.free,o.fu),note:''}:s};
const resTxt=s=>{const o=resOf(s);return !o||o.all?'':o.free!=null?`, EN PARTIE RÉSERVÉ : utilise au plus ${SL.fmt(o.free,o.fu)}`:', EN PARTIE RÉSERVÉ : très petites quantités seulement'};
const stockTxt=()=>stock.filter(s=>s.lvl!=='none'&&!s.rs&&!ML.isSpice(s)&&!reserved(s)&&!(FL.risky(s)&&daysTo(lim(s))<0)).map(s=>`- ${s.n} : ${avail(s).qty||LV[s.lvl]}${s.note&&s.note!=='date estimée'?' ('+s.note+')':''}${soon(s)?', à finir vite':''}`).join('\n')||'(vide)';
const rank=l=>({ok:3,low:2,unk:1,none:0}[l]??0);
function findStock(name){const k=norm(name);if(!k)return null;let best=null,bs=0;for(const s of stock){const sk=norm(s.n);if(s.rs){if(s.lvl!=='none'&&(sk===k||(/^reste /.test(k)&&(k.includes(norm(s.pl||s.n))||norm(s.pl||s.n).includes(k.replace(/^reste (de |du |d )?/,''))))))return s;continue}if(!ML.spiceFits(s,name))continue;const sc=SL.score(s.n,name,ALIAS[sk]);if(sc>bs||(sc&&sc===bs&&rank(s.lvl)>rank(best.lvl))){bs=sc;best=s}}return best}
// Date qui compte vraiment : celle de l'emballage, ou « ouvert le » + quelques jours si elle tombe avant.
const lim=s=>SL.limit(s),soon=s=>{const d=lim(s);return !!d&&daysTo(d)<=dlcN()&&s.zone!=='congel'};
// ---------- ALERTES
const dlcN=()=>{const n=+S.load('dlcN',3);return[2,3,5,7].includes(n)?n:3};
function urgent(){return stock.filter(s=>s.lvl!=='none'&&(soon(s)||s.p)).sort((a,b)=>(daysTo(lim(a))??99)-(daysTo(lim(b))??99))}
function shopState(){const std=stock.filter(s=>!ML.isSpice(s)||ESS.includes(norm(s.n)));const none=std.filter(s=>s.lvl==='none'&&!s.na);const low=std.filter(s=>s.lvl==='low');const essOut=none.filter(s=>ESS.includes(norm(s.n)));const essLow=low.filter(s=>ESS.includes(norm(s.n)));const level=essOut.length>=2||none.length>=4?'now':(essOut.length+essLow.length>=6||none.length+low.length>=12)?'soon':'';return{none,low,essOut,essLow,level}}
// Repas prévus lors des dernières courses, oubliés après 10 jours.
function planLeft(){return plan&&Array.isArray(plan.items)&&!(Date.now()-Date.parse(plan.t)>10*864e5)?plan.items.filter(x=>!x.done):[]}
// Raison de l'alerte, et prudence en plus pour ce qui rend malade une fois la date passée.
function dueTxt(s){const d=daysTo(lim(s)),q=d===0?'aujourd’hui':d===-1?'depuis hier':`depuis ${-d} jours`,past=s.d&&s.d<today();
 const t=s.rs?`Reste cuisiné il y a ${daysTo(s.o)===0?'moins d’un jour':-daysTo(s.o)+' jour'+(daysTo(s.o)<-1?'s':'')}`:s.zone==='fl'?`Durée habituelle atteinte ${q} : regarde s’il est encore beau`:s.o&&!past?`Ouvert depuis ${-daysTo(s.o)} jours`:`Date atteinte ${q}`;
 return t+(FL.risky(s)&&d<0?(s.rs?'. Au-delà de 3 jours au frigo, mieux vaut jeter.':'. Viande, poisson ou charcuterie : après la date limite, mieux vaut jeter.'):'')}
function renderAlerts(){
 let h=feedCards();const all=urgent(),D=s=>daysTo(lim(s)),due=all.filter(s=>D(s)!=null&&D(s)<=0),u=all.filter(s=>!due.includes(s));
 if(due.length)h+=`<div class="alert dlc"><b>Arrivé à échéance : à toi de décider</b>${due.map(s=>`<div class="due"><span>${esc(s.n)}${s.qty?` <span class="q">${esc(s.qty)}</span>`:''}<small>${esc(dueTxt(s))}</small></span>${outBtns(s)}</div>`).join('')}<div class="note" style="margin-top:4px">Tant que tu ne touches pas « Jeter », je le compte comme utilisable.</div></div>`;
 if(u.length)h+=`<div class="alert dlc"><b>À finir vite</b>${u.slice(0,6).map(s=>{const d=D(s);return `<div class="fin"><span>${esc(s.n)}${s.o&&!s.rs?', ouvert':''}${d==null?'':d===1?' (demain)':` (${d} j)`}</span><button type="button" class="btn gh" data-out="fini" data-oid="${esc(s.id)}" aria-label="${esc(s.n)} : c’est fini">C’est fini</button></div>`}).join('')}${u.length>6?`<div class="note">et ${u.length-6} autre(s), dans Stock → À finir.</div>`:''}<div class="note" style="margin-top:4px">Les recettes les utiliseront en premier.</div></div>`;
 h+=pendingCards()+askYesterday()+routAlerts()+mzCard();
 h+=weekCard();
 $('alerts').innerHTML=h;
}
$('alerts').addEventListener('click',e=>{if(e.target.closest('[data-mzb]')){mzToList();return}const pk=e.target.closest('[data-pick]');if(pk){pickup(pk.dataset.pick);return}const y=e.target.closest('[data-y]');if(y){const d=shift(-1),pl=plOf(d)||{act:'basket',h:''};setDay(d,y.dataset.y,pl.act,pl.h);toast('Noté, j’adapte les repas');renderAll();return}const b=e.target.closest('[data-go]');if(!b)return;if(b.dataset.go==='prep')location.hash='courses'});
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
function orgaTxt(){const e=evening();if(!e)return G.act!=='repos'&&!G.h?'Séance aujourd’hui, heure inconnue : touche « Modifier » pour l’indiquer.':'';return`Ce soir ${ACTS.find(a=>a[0]===G.act)[1].toLowerCase()} à ${G.h}${G.st==='rattrapage'?' (rattrapage)':''} : ${lotName('gouter')||'goûter'} vers ${e.gouter}, dîner léger vers ${e.diner}, collation de récup vers ${e.recup}.`}
function askYesterday(){const y=shift(-1),k=dkey(y),pl=plOf(y);if(!pl||(days[k]&&days[k].st))return'';return `<div class="alert info"><b>Hier, ${ACTS.find(a=>a[0]===pl.act)[1].toLowerCase()} à ${esc(pl.h)} : ça s’est passé comment ?</b><div class="chipset" style="margin-top:6px"><button type="button" class="chip" data-y="fait">Fait</button><button type="button" class="chip" data-y="annule">Annulé</button><button type="button" class="chip" data-y="saute">Je l’ai sauté</button></div></div>`}
// Charge du jour et des 7 derniers jours, d'après l'appli Sport ; jamais inventée.
const loadOf=d=>{const k=dkey(d),e=sport&&sport.days&&sport.days[k];return FoodBus.dayLoad(dayOf(d).act,e&&e.plan&&k<today()?null:e)}; // prévue mais jamais confirmée : inconnue
// Une séance encore à venir, ou seulement au planning et inconnue de Sport, ne compte pas dans les 7 jours.
const load7=()=>FoodBus.weekLoad([0,1,2,3,4,5,6].map(i=>{const d=shift(-i),x=dayOf(d),l=loadOf(d);return l.plan||(x.st==='prevu'&&(i===0||(sport&&!days[dkey(d)])))?{lvl:'repos'}:l}));
function renderCharge(){const el=$('charge'),t=new Date(),l=loadOf(t),p=pauseOn(t);el.hidden=!sport&&l.lvl==='repos';if(el.hidden)return;const w=load7();
 el.innerHTML=`Charge du jour : <b>${esc([FoodBus.loadTxt(l),l.min?l.min+' min':'',l.plan?'prévue':''].filter(Boolean).join(' · '))}</b><br>7 derniers jours : ${esc(FoodBus.loadTxt(w))}${w.n?` (${w.n} séance${w.n>1?'s':''})`:''}${p?`<br>Pause basket jusqu’au ${esc(fmtD(p.end))}`:''}`}
// Infos personnelles (prénoms, goûts, avis, magasins) : jamais dans ce code public, seulement sur le téléphone.
// nonA, nonB : déteste. tolA, tolB : tolère. Tout le reste compte comme aimé (v2.4.2).
const LK=['nonA','tolA','nonB','tolB'];
const PF=()=>{const p=S.load('profil',{})||{},t=(v,d,n)=>String(v||d).slice(0,n);return{a:t(p.a,'Moi',30),b:t(p.b,'2e personne',30),sport:t(p.sport,'',60),gouts:t(p.gouts,'',2000),...Object.fromEntries(LK.map(k=>[k,t(p[k],'',1000)])),avis:p.avis&&typeof p.avis==='object'&&!Array.isArray(p.avis)?p.avis:{}}};
const WHO=()=>{const p=PF();return{g:p.a+' (1 pers.)',ge:p.a+' et '+p.b,e:p.b+' (1 pers.)'}};
// Étiquettes des notes : prénoms du téléphone, sinon mots neutres.
const NM=()=>{const p=S.load('profil',{})||{};return{a:String(p.a||'').slice(0,30)||'Toi',b:String(p.b||'').slice(0,30)||'L’autre personne'}};
const rateBox=(r,at)=>{const n=NM();return `<div class="rates" ${at}>${[['note',n.a],['note2',n.b]].map(([f,t])=>`<label>Note : ${esc(t)}<select data-nt="${f}"><option value="">Pas de note</option>${[10,9,8,7,6,5,4,3,2,1].map(v=>`<option value="${v}"${r&&r[f]===v?' selected':''}>${v}/10</option>`).join('')}</select></label>`).join('')}</div>`};
document.addEventListener('change',e=>{const f=e.target.dataset&&e.target.dataset.nt;if(!f)return;const b=e.target.closest('.rates'),v=ML.note(+e.target.value),r=repas.find(x=>x.rid&&x.rid===b.dataset.rid);
 if(!r)return;r[f]=v;saveMeals();toast(v?'Note enregistrée':'Note retirée');renderTastes();if(G.cooked&&G.cooked.rid===r.rid)renderDetail()});
// Goûts envoyés à l'IA : tous les plats notés, pas seulement les derniers.
const tl=l=>l.slice(0,40).map(x=>`${x.titre} (${String(x.moy).replace('.',',')}/10)`).join(' ; ')||'rien pour l’instant';
function tasteCtx(){const t=ML.tastes(repas),p=PF();return [[p.a,t.a],[p.b,t.b]].filter(x=>x[1].total).map(([n,x])=>`GOÛTS DE ${n.toUpperCase()} D'APRÈS SES NOTES (${x.total} plats notés) — aimés : ${tl(x.aimes)}. À ÉVITER : ${tl(x.eviter)}.`).join('\n')||'GOÛTS D’APRÈS LES NOTES : aucune note pour l’instant.'}
// Ingrédients aimés ou non (v2.4). Seul : la liste de la personne. À deux : plat commun sans les refus de chacun, et la version de l'autre à part.
const eaters=(w=who())=>{const p=PF(),one=(nom,n,t)=>{const non=ML.list(n);return{nom,non,tol:ML.list(t).filter(x=>!ML.refused(x,non))}},a=one(p.a,p.nonA,p.tolA),b=one(p.b,p.nonB,p.tolB);return w==='g'?[a]:w==='e'?[b]:[a,b]};
function likeCtx(w=who()){const l=eaters(w);if(!l.some(x=>x.non.length||x.tol.length))return'';
 let t='INGRÉDIENTS (listes écrites par les personnes qui mangent, à respecter avant tout le reste) :\n'+l.map(x=>`- ${x.nom} : DÉTESTE ${x.non.join(', ')||'rien de noté'} ; TOLÈRE ${x.tol.join(', ')||'rien de noté'} ; aime tout le reste`).join('\n')+'\n';
 if(l.some(x=>x.tol.length))t+='« Tolère » : possible de temps en temps, en petite quantité ; jamais l\'ingrédient principal du plat, et prends autre chose si tu as le choix.\n';
 if(l.length===1)return t+`Repas pour ${l[0].nom} seulement : n'utilise aucun ingrédient de sa liste « déteste », même en petite quantité ou caché dans une sauce.\n`;
 const s=ML.shared(l[0].non,l[1].non);if(!s.commun.length)return t;
 t+=`REPAS À DEUX : le plat commun ne contient AUCUN de ces ingrédients : ${s.commun.join(', ')}.\n`;
 for(const [x,k,o] of [[l[0],s.partA,l[1]],[l[1],s.partB,l[0]]])if(k.length)t+=`${x.nom} peut manger ${k.join(', ')} (seulement ${o.nom} n'en veut pas) : quand un de ces ingrédients va bien avec le plat, propose-le À PART, dans l'assiette de ${x.nom} uniquement, ou une deuxième version simple du plat, sans que l'autre portion y touche. Ne prive pas ${x.nom} de ce que seul l'autre déteste.\n`;
 return t+`Mets ces ajouts dans « a_part » (ou « pour » = le prénom, dans un menu), jamais dans les ingrédients communs.\n`}
const refusedBy=(n,w=who())=>eaters(w).filter(x=>ML.refused(n,x.non)).map(x=>x.nom);
function renderTastes(){const t=ML.tastes(repas),n=NM(),l=(x,e)=>x.length?esc(x.slice(0,12).map(y=>y.titre+' ('+String(y.moy).replace('.',',')+')').join(' · '))+(x.length>12?` et ${x.length-12} autre(s)`:''):e;const el=$('tastes'),op=el.querySelector('details')?.open;
 el.innerHTML=[[n.a,t.a],[n.b,t.b]].map(([m,x])=>`<div class="tl"><b>${esc(m)}</b>${x.total?`<div><span>Aimés :</span> ${l(x.aimes,'aucun')}</div><div><span>À éviter :</span> ${l(x.eviter,'aucun')}</div>`:'<span>Aucun plat noté.</span>'}</div>`).join('')+`<div class="tl"><b>Vos portions</b>${[['a',n.a],['b',n.b]].map(([k,m])=>{const x=FL.appetite(repas,k);return `<div>${esc(m)} : ${x.n<FL.MIN?`${x.n} réponse${x.n>1?'s':''} sur ${FL.MIN} avant d’adapter`:FL.pct(x.f)}</div>`}).join('')}</div>`+(repas.some(r=>r.rid)?`<details${op?' open':''}><summary>Noter ou corriger un plat récent</summary>${repas.filter(r=>r.rid).slice(0,15).map(r=>`<div class="rt"><div class="nm">${esc(r.titre)}<small>${esc(stamp(r.t).split(' ')[0])}</small></div>${rateBox(r,`data-rid="${esc(r.rid)}"`)}</div>`).join('')}</details>`:'')}
function who(){const w=S.load('who','g');return ['g','ge','e'].includes(w)?w:'g'}
// Invités : en plus des personnes choisies, pour le repas demandé aujourd'hui.
let inv=S.load('inv',{});const invN=()=>inv.day===today()?Math.min(20,Math.max(0,inv.n|0)):0,invT=()=>invN()?String(inv.t||'').slice(0,200):'';
const setInv=x=>{inv={day:today(),n:invN(),t:invT(),...x};S.save('inv',inv)};
const nWho=()=>who()==='ge'?2:1,nEat=()=>nWho()+invN(),plus=n=>n?` + ${n} invité${n>1?'s':''}`:'';
const eatK=w=>w==='g'?['a']:w==='e'?['b']:['a','b'];
const stepper=(k,n)=>`<button type="button" class="btn" data-${k}="-1" aria-label="Un invité de moins" ${n?'':'disabled'}>−</button><b aria-live="polite">${n}</b><button type="button" class="btn" data-${k}="1" aria-label="Un invité de plus">+</button>`;
const servedTxt=()=>`${PORT()[who()].replace(/ \(.*/,'')}${plus(invN())} (${nEat()} portion${nEat()>1?'s':''})`;
// Appétit appris : repères de quantité envoyés à l'IA, seulement pour déjeuner et dîner.
function hungerCtx(menu){if(!menu&&!['dej','diner'].includes(G.meal))return'';const p=PF(),l=eatK(who()).map(k=>({nom:p[k],...FL.appetite(repas,k)})),t=FL.totals(l.reduce((a,x)=>a+x.f,0)+(menu?0:invN()));
 return `QUANTITÉS (priorité : pas de restes) : ${l.map(x=>`${x.nom} : ${x.n<FL.MIN?'appétit pas encore appris, portions normales':FL.pct(x.f)+' d’après ses repas'}`).join(' ; ')}. Total à cuisiner ${menu?'par repas, hors invités':'pour ce repas, invités compris'} : environ ${t.prot} g de viande ou poisson cru, ${t.fec} g de féculents secs (pommes de terre : 3 fois plus), ${t.leg} g de légumes. Ajuste les féculents à l'activité du jour, mais ne prévois jamais de portion en plus.\n`}
function renderGen(){
 renderStat();renderCharge();syncAct();if(!G.meal||(G.meal==='recup'&&G.act==='repos'))G.meal=defMeal();
 const ml=MEALS.filter(m=>m[0]!=='recup'||G.act!=='repos');
 $('ctx').textContent=[ml.find(m=>m[0]===G.meal)[1],WHO()[who()]+plus(invN())].join(' · ');
 $('inv').innerHTML=stepper('inv',invN());$('invT').hidden=!invN();if(document.activeElement!==$('invT'))$('invT').value=invT();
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
function spiceCtx(){const l=stock.filter(s=>ML.isSpice(s)&&!reserved(s)),f=(k)=>l.filter(s=>s.lvl===k&&!s.na).map(s=>s.n+(s.qty&&k!=='none'?` (${s.qty})`:'')).join(', ')||'aucun';if(!l.length)return'ÉPICES, HERBES SÈCHES ET CONDIMENTS : liste pas encore remplie. Ne suppose que sel et poivre ; signale tout le reste comme manquant.';
 return `ÉPICES, HERBES SÈCHES ET CONDIMENTS (liste tenue à la main) — en stock : ${f('ok')}. BIENTÔT FINIS (petites quantités seulement) : ${f('low')}. À vérifier : ${f('unk')}. FINIS : ${f('none')}. Sers-t'en pour varier les saveurs. Toute épice absente de « en stock » ou « bientôt finis » est à compter comme manquante.`}
function context(menu){
 const L=s=>{const ld=lim(s),d=daysTo(ld);return `- ${s.n} (${ZN[s.zone]||s.zone}) : ${LV[s.lvl]}${s.qty?', '+s.qty:''}${s.note&&s.note!=='date estimée'?`, remarque : ${s.note}`:''}${s.o?`, ${s.rs?'cuisiné':'OUVERT'} le ${fmtD(s.o)}`:''}${ld?`, à finir avant le ${fmtD(ld)}${d<0?(FL.risky(s)?' (DATE PASSÉE, gardé par le foyer : utilisable, mais jamais cru, et rappelle de le vérifier avant)':' (date passée, encore bon selon le foyer : utilisable normalement)'):d<=3?' (PROCHE)':''}`:''}${s.p?', À FINIR EN PRIORITÉ':''}${resTxt(s)}`};
 const mk=norm($('must').value),rst=stock.filter(s=>s.rs&&s.lvl!=='none'),free=s=>!reserved(s)||(mk&&norm(s.n)===mk);
 const std=stock.filter(s=>!ML.isSpice(s)&&!s.rs),have=std.filter(s=>(s.lvl==='ok'||s.lvl==='low')&&free(s)),ver=std.filter(s=>s.lvl==='unk'&&free(s)),kept=stock.filter(s=>s.lvl!=='none'&&!free(s)),out=std.filter(s=>s.lvl==='none');
 const w=who(),meal=MEALS.find(m=>m[0]===G.meal)[1];
 syncAct();const act=[dayTxt(shift(-2),'avant-hier'),dayTxt(shift(-1),'hier'),dayTxt(new Date(),'AUJOURD’HUI'),dayTxt(shift(1),'demain')].join('\n')+`\nHeure actuelle : ${new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}.`;const ev=evening();
 const avis=PF().avis,fav=R.filter(r=>typeof avis[r[0]]==='string').map(r=>`${r[0]} ${r[1]} — ${avis[r[0]].slice(0,300)}`).join('\n');
 const carnet=R.filter(r=>r[2]==='c'||r[2]==='a').map(r=>`${r[0]} ${r[1]}`).join(' ; ');
 return `Tu es le cuisinier de Food Lab, l'assistant cuisine d'un foyer en France. Réponds en français.
REPAS DEMANDÉ : ${meal.toUpperCase()}. POUR : ${menu?PORT()[w]:servedTxt()}.${!menu&&invT()?' INVITÉS, à respecter absolument (allergies, régimes) : '+invT()+'.':''}
${MEALRULE[G.meal]||''}
ACTIVITÉ SPORTIVE DE ${PF().a.toUpperCase()}${PF().sport?' ('+PF().sport+')':''} — sers-t'en pour adapter les quantités et les sources d'énergie, sans en faire un long discours :
${act}
${FoodBus.loadRule(loadOf(new Date()),load7(),loadOf(shift(-1)))}${pauseOn(new Date())?`PAUSE BASKET jusqu'au ${fmtD(pauseOn(new Date()).end)} : pas d'entraînement ni de match de basket, sauf séance indiquée ci-dessus.\n`:''}RÈGLES D'ADAPTATION : jour de séance ou de match (rattrapage compris) : féculents plus généreux (complets loin de la séance, plus simples et digestes près de la séance), protéine à chaque repas, gras et fibres modérés dans les 3 h avant, hydratation. Jour de repos ou séance annulée ou sautée : féculents modérés, plus de légumes, protéines normales. Lendemain de séance ou de match : repas de récupération (protéines, féculents, fruits et légumes riches en eau). Veille de match : dîner digeste avec un peu plus de féculents.
${FoodBus.sleepRule(nightToday())}${ev?`ORGANISATION CE SOIR (séance à ${G.h}) : déjeuner complet ; goûter vers ${ev.gouter} : ${lotName('gouter')?`c'est « ${lotName('gouter')} », déjà prêt (+ un fruit frais si faim)`:'collation simple'} ; dîner léger et digeste vers ${ev.diner} (féculents, protéine maigre, peu de gras et de fibres) ; collation de récupération vers ${ev.recup}, prête en moins de 10 minutes (laitage ou protéine + féculent + fruit, et boire). Si le repas demandé est le dîner, c'est le dîner léger d'avant séance ; si c'est « Après la séance », c'est la collation de récupération.\n`:''}${routCtx()}Ne donne aucun calcul de calories et aucun conseil médical.
OBJECTIFS PERMANENTS, toujours les deux à la fois : 1) DIÉTÉTIQUE : assiettes équilibrées (légumes ou fruits à chaque repas, protéine de qualité, féculents ajustés à l'activité), cuissons légères, peu de friture et de sucre ajouté ; 2) ORIGINALITÉ : associations nouvelles, épices et cuisines du monde, textures, sans répéter les derniers repas. Le tout reste gourmand et dans ses goûts.
PROFILS : ${PF().gouts||'non précisés'}
LECTURE DU STOCK : une ligne = UN produit. Un nom composé est un seul produit déjà préparé (« bocal de tomates au basilic et au vinaigre » = des tomates déjà assaisonnées : ce n'est ni du basilic ni du vinaigre). Lis les remarques : « 2 boîtes de 120 g » = 240 g ; « égoutté » = poids sans le liquide. Les pâtes sont rangées par sorte (coquillettes, capellini…) : choisis la sorte qui convient au plat et écris son nom exact.
STOCK DISPONIBLE (déclaré, quantités approximatives) :
${have.map(L).join('\n')||'(vide)'}
${rst.length?`RESTES DÉJÀ CUISINÉS, À FINIR AVANT QU'ILS SOIENT PERDUS (une ligne = un plat cuisiné ; à réchauffer ou transformer, en recopiant son nom exact) :
${rst.map(L).join('\n')}
`:''}À VÉRIFIER (présence signalée, quantité inconnue) : ${ver.map(s=>s.n).join(', ')||'aucun'}
RÉSERVÉS AUX PRÉPARATIONS DE PETITS-DÉJEUNERS ET GOÛTERS (INTERDIT de les utiliser, même un peu ; considère qu'ils ne sont pas en stock) : ${kept.map(s=>s.n).join(', ')||'aucun'}
ÉPUISÉS (ne pas utiliser) : ${out.map(s=>s.n).join(', ')||'aucun'}
NOMS : quand un ingrédient est dans le stock, recopie EXACTEMENT son nom du stock, et préfère-le à un produit voisin à acheter (jus de citron en bouteille plutôt que citron à presser, riz déjà là plutôt qu'une autre sorte).
${spiceCtx()}
Ingrédients de base supposés présents : sel, poivre, eau, huile de cuisson.
FAVORIS NOTÉS DU FOYER :
${fav}
CARNET DU FOYER (titres, pour t'inspirer si c'est faisable) : ${carnet}
${likeCtx()}${hungerCtx(menu)}${tasteCtx()}
Tiens compte des goûts des personnes qui mangent : ne propose pas un plat « à éviter » ni un plat très proche ; inspire-toi des plats aimés sans les recopier.
${planLeft().length?menu?'REPAS DU MENU PRÉCÉDENT PAS ENCORE CUISINÉS (leurs ingrédients sont peut-être achetés : réutilise-les dans des plats DIFFÉRENTS) : '+planLeft().map(x=>x.titre).join(' ; ')+'\n':'REPAS DÉJÀ PRÉVUS AU MENU (leurs ingrédients ont été achetés pour eux, garde-les si possible) : '+planLeft().map(x=>x.titre).join(' ; ')+'\n':''}${orders.length?'EN COMMANDE (pas encore récupéré, ne pas racheter ; utilisable à partir du retrait) : '+orders.map(o=>o.items.map(a=>a.nom).join(', ')+(o.when?' (retrait '+stamp(o.when)+')':'')).join(' ; ')+'\n':''}${realCtx()}DERNIERS REPAS CUISINÉS (avec notes sur 10 si données, pour éviter de répéter) :
${repas.slice(0,15).map(r=>'- '+r.titre+([[PF().a,r.note],[PF().b,r.note2]].filter(x=>ML.note(x[1])).map((x,i)=>(i?', ':' : ')+x[0]+' '+x[1]+'/10').join(''))).join('\n')||'aucun pour l’instant'}`;
}
// ---------- GÉNÉRATION
function setBusy(b){G.busy=b;renderGen();renderProps()}
const NB=3; // idées proposées, toutes faisables avec ce qu'il y a à la maison
// Plats dont les courses sont faites : proposés parmi les 3 (2 au plus), seulement si tout est encore là.
function plannedIdeas(must){if(!['dej','diner'].includes(G.meal))return[];const k=norm(must);return planLeft().filter(x=>x.ing&&x.ing.length&&!short(x).missing.length&&!x.ing.some(g=>!g.pour&&refusedBy(g.n).length)&&(!k||x.ing.some(g=>norm(g.n).includes(k)))).slice(0,NB-1).map(x=>({titre:x.titre,duree_min:0,pourquoi:x.pourquoi||'',ingredients_stock:[],manque:[],a_part:'',fiche:'',planId:x.id}))}
async function generate(){
 if(!apiKey()){G.err='Ajoute d’abord ta clé API Claude dans Réglages.';return renderProps()}
 const must=$('must').value.trim();
 G.props=null;G.detail=null;G.cooked=null;if(U&&U.k==='detail')U=null;G.err='';$('detail').innerHTML='';setBusy('list');
 const urg=urgent().filter(s=>!(FL.risky(s)&&daysTo(lim(s))<0)).map(s=>s.n),rest=stock.filter(s=>s.rs&&s.lvl!=='none'&&urg.includes(s.n)).map(s=>s.n),ready=plannedIdeas(must),nb=NB-ready.length;
 const ok=[],ko=[],base=context(),mk=n=>base+`

DEMANDE : propose exactement ${n} recettes différentes (styles et techniques variés), qui correspondent STRICTEMENT au type de repas demandé (${MEALS.find(m=>m[0]===G.meal)[1]}), toutes conformes aux deux objectifs permanents : ${Math.ceil(n/2)} qui revisitent ses goûts connus, ${Math.floor(n/2)} plus audacieuses, réalisables MAINTENANT avec le stock disponible. AUCUN ingrédient à acheter : tout doit être dans le stock libre ou les ingrédients de base, en quantité suffisante. Une recette à laquelle il manque un seul ingrédient est refusée. « manque » reste vide.${ko.length?'\nREFUSÉES car il manque quelque chose : '+ko.map(x=>x.titre+' ('+x.manque.join(', ')+')').join(' ; ')+'. Propose autre chose.':''}
${urg.length?'Utilise en priorité ces produits à consommer vite : '+urg.join(', ')+'.':''}
${rest.length?'RESTES : au moins une recette doit réutiliser un de ces restes : '+rest.join(', ')+'.':''}
${ready.length?'Déjà proposés à côté, à ne pas reprendre : '+ready.map(x=>x.titre).join(' ; ')+'.':''}
${must?'OBLIGATOIRE : chacune des recettes doit utiliser « '+must+' ».':''}
Si une recette correspond à une fiche du carnet, indique son code (ex. F43).
Réponds uniquement en JSON : {"recettes":[{"titre":"…","duree_min":25,"pourquoi":"une phrase : ce qu'elle utilise du stock et pourquoi elle convient à l'activité du jour","ingredients_stock":["noms exacts du stock utilisés"],"manque":["ingrédient manquant éventuel"],"a_part":"ce qui est servi à part et pour qui, sinon vide","fiche":"F43 ou vide"}]}`;
 // Une idée de réserve à chaque demande, et une seule relance s'il manque des plats faisables.
 G.must=must;
 try{for(let i=0;i<2&&ok.length<nb;i++){const r=await ask(mk(nb-ok.length+1),SCH_LIST);for(const p of (r&&Array.isArray(r.recettes)?r.recettes:[]).filter(p=>p&&p.titre).map(checkProp))if(![...ok,...ready].some(x=>ML.sameDish(x.titre,p.titre)))(p.manque||[]).filter(Boolean).length?ko.push(p):ok.push(p)}
  G.props=[...ready,...ok.slice(0,nb)];if(!G.props.length)G.err=ko.length?'Je n’ai rien trouvé que tu puisses cuisiner sans faire de courses. Vérifie ton stock, ou prépare une liste dans Courses.':'Pas de proposition reçue, réessaie.'}
 catch(e){G.err=errText(e)}
 setBusy(false);try{localStorage.setItem('foodlab-props',JSON.stringify({props:G.props,t:Date.now()}))}catch(e){}
}
// Contrôle fait par l'appli, sans se fier seulement à l'IA : stock réel et réserve.
function takes(name){const s=findStock(name);return !!(s&&s.lvl!=='none'&&reserved(s)&&norm(s.n)!==norm(G.must||$('must').value))}
function checkProp(p){const ko=(p.ingredients_stock||[]).filter(n=>{if(BASICS.includes(norm(n))||/^huile/.test(norm(n)))return false;const s=findStock(n);return !s||s.lvl==='none'||takes(n)});if(!ko.length)return p;return{...p,ingredients_stock:p.ingredients_stock.filter(n=>!ko.includes(n)),manque:[...new Set([...(p.manque||[]).filter(Boolean),...ko])]}}
const partOf=r=>(Array.isArray(r&&r.a_part)?r.a_part:[]).filter(x=>x&&x.nom);
function checkRecipe(r){const one=x=>{if(BASICS.includes(norm(x.nom))||/^huile/.test(norm(x.nom)))return x;const s=findStock(x.nom);if(!s||s.lvl==='none')return{...x,stock:'non'};if(takes(x.nom))return{...x,stock:'non',res:true};const rz=resOf(s),bq=rz&&rz.free!=null&&FL.base(x.quantite,FL.rowOf(s.n));if(bq&&bq.v>rz.free*1.1)x={...x,trop:SL.fmt(rz.free,rz.fu)};return s.lvl==='unk'?{...x,stock:'verifier'}:{...x,...(daysTo(lim(s))<0&&s.zone!=='congel'?{vieux:true}:{})}};return{...r,ingredients:(r.ingredients||[]).map(one).map(x=>{const q=refusedBy(x.nom);return q.length?{...x,refus:q.join(' et ')}:x}),a_part:partOf(r).map(one)}}
function renderProps(){
 const el=$('props');
 if(G.busy==='list'){el.innerHTML='<p class="wait">Je regarde ton stock et ta journée…</p>';return}
 if(G.err){el.innerHTML=`<div class="alert info">${esc(G.err)}</div>`;return}
 if(!G.props){el.innerHTML='';return}
 el.innerHTML=`<h2>${G.props.length} idée${G.props.length>1?'s':''} pour toi <small>touche pour la recette</small></h2>${G.props.length<NB?'<p class="note" style="margin-top:0">Je n’ai pas trouvé plus de plats faisables avec ton stock.</p>':''}`+G.props.map((p,i)=>`<button type="button" class="prop" data-p="${i}" aria-pressed="${G.detail&&G.detail.i===i}"><h3>${esc(p.titre)}</h3><div class="meta">${p.duree_min?esc(p.duree_min)+' min':''}${p.fiche?' · fiche '+esc(p.fiche):''}${p.planId?'<span class="tip">Courses déjà faites pour ce plat</span>':''}</div><p>${esc(p.pourquoi)}</p>${p.a_part?`<div class="meta">À part : ${esc(p.a_part)}</div>`:''}${(k=>k.length?`<div class="miss">Attention, ingrédient refusé : ${esc(k.join(', '))}</div>`:'')((p.ingredients_stock||[]).filter(n=>refusedBy(n).length))}${p.manque&&p.manque.filter(Boolean).length?`<div class="miss">Manque : ${esc(p.manque.filter(Boolean).join(', '))}</div>`:''}</button>`).join('');
}
$('go').addEventListener('click',generate);
$('inv').addEventListener('click',e=>{const b=e.target.closest('[data-inv]');if(!b)return;setInv({n:Math.min(20,Math.max(0,invN()+ +b.dataset.inv))});renderGen()});
$('invT').addEventListener('input',e=>setInv({t:e.target.value}));
$('props').addEventListener('click',e=>{const b=e.target.closest('[data-p]');if(b)openRecipe(+b.dataset.p)});
function openRecipe(i){const p=G.props&&G.props[i];if(p)openP(p,i)}
async function openP(p,i){
 if(!p||G.busy)return;if(!apiKey()){G.err='Ajoute d’abord ta clé API Claude dans Réglages.';return renderProps()}G.cooked=null;if(U&&U.k==='detail')U=null;G.detail={i,p,r:null};renderDetail(true);
 const prompt=context()+`

${p.planId?'':'AUCUN INGRÉDIENT À ACHETER : utilise seulement le stock libre et les ingrédients de base.\n'}RECETTE CHOISIE : « ${p.titre} » (${p.pourquoi})${p.fiche?' — fiche '+p.fiche+' du carnet':''}.${(x=>x&&x.ing&&x.ing.length?' Les courses ont été faites pour ces ingrédients, garde-les : '+x.ing.map(g=>g.n+(g.q?' '+g.q:'')+(g.pour?' (pour '+g.pour+')':'')).join(', ')+'.':'')(p.planId&&plan&&plan.items.find(y=>y.id===p.planId))}
Donne la recette complète et précise pour les portions demandées : quantités en grammes ou unités, ordre des cuissons, indices de cuisson et de texture, températures à cœur pour viandes et volailles si utile. Ajoute un conseil lié à l'activité du jour (moment de manger, portion, collation). Indique pour chaque ingrédient s'il est en stock. « a_part » : liste vide si tout le monde mange la même chose.
Réponds uniquement en JSON : {"titre":"…","portions":"…","duree":"…","ingredients":[{"nom":"nom exact du stock si possible","quantite":"…","stock":"oui|verifier|non"}],"a_part":[{"pour":"prénom","nom":"ingrédient servi à cette personne seulement","quantite":"…","stock":"oui|verifier|non","comment":"quand et comment l'ajouter dans son assiette"}],"etapes":["…"],"conseil_activite":"…","astuce":"variante ou astuce utile","conservation":"restes : conservation et réchauffage"}`;
 try{const r=checkRecipe(await ask(prompt,SCH_RECIPE));if(G.detail&&G.detail.p===p){G.detail.r=r;renderDetail()}}
 catch(e){if(G.detail&&G.detail.p===p){G.detail.err=errText(e);renderDetail()}}
}
function lvlDown(l){return{ok:'low',low:'none',unk:'low',none:'none'}[l]||'low'}
// ---------- CE QUE TU AS VRAIMENT UTILISÉ (v2.3.2) : la recette propose, tu corriges, puis le stock baisse.
const useDraw=()=>U&&U.k==='sem'?renderPrep():renderDetail();
let U=null; // { k : 'detail' ou 'sem' (préparation de la semaine), titre, portions, rows : [{ id, n, q prévu, v réel }], busy }
function useRows(ing,all){const by=new Map();for(const x of ing){if(x.res)continue;const s=findStock(x.n);if(!s||s.lvl==='none'||ML.isSpice(s)||!all&&reserved(s)&&norm(s.n)!==norm(x.n))continue;const o=by.get(s.id);if(o){if(x.q)o.q=o.v=[o.q,x.q].filter(Boolean).join(' + ')}else by.set(s.id,{id:s.id,n:s.n,q:x.q||'',v:x.q||''})}return[...by.values()]}
function useLeft(r){const s=stock.find(x=>x.id===r.id);if(!s)return'';if(!r.v.trim())return'Pas retiré du stock';const z=SL.rest(s,r.v);return !z?'Reste estimé à la validation':z.same?'Pas utilisé':z.lvl==='none'?'Il n’en restera plus':`Il restera ${z.qty}`}
function useForm(k){if(!U||U.k!==k)return'';if(U.busy)return'<p class="wait">Je mets le stock à jour…</p>';
 return `<div class="use"><b>Qu’as-tu vraiment utilisé ?</b><p class="note" style="margin:2px 0 8px">J’ai mis les quantités de la recette. Corrige ce qui est différent.</p>${U.rows.map((r,i)=>{const s=stock.find(x=>x.id===r.id)||{};return `<div class="usr"><label class="nm" for="us-${i}">${esc(r.n)}<small>${esc([r.q?'prévu : '+r.q:'',s.qty?'stock : '+s.qty:'stock : '+(LV[s.lvl]||'').toLowerCase()].filter(Boolean).join(' · '))}</small><small class="ul" data-ul="${i}">${esc(useLeft(r))}</small></label><input id="us-${i}" data-ui="${i}" value="${esc(r.v)}" placeholder="ex. 200 g" maxlength="60" autocomplete="off"><button type="button" class="ic" data-u0="${i}" aria-label="${esc(r.n)} : pas utilisé">✕</button></div>`}).join('')||'<p class="note">Aucun produit du stock reconnu. Ajoute-les ci-dessous si besoin.</p>'}
 <div class="usr"><input class="nm" data-un list="stocklist" placeholder="Autre produit utilisé" aria-label="Autre produit utilisé" autocomplete="off"><button type="button" class="btn" data-ua>Ajouter</button></div><div class="row2"><button type="button" class="btn acc" data-uok>Valider et baisser le stock</button><button type="button" class="btn gh" data-uno>Annuler</button></div></div>`}
document.addEventListener('input',e=>{const i=e.target.dataset&&e.target.dataset.ui;if(i==null||!U||!U.rows[i])return;U.rows[i].v=e.target.value;const l=e.target.closest('.use').querySelector(`[data-ul="${i}"]`);if(l)l.textContent=useLeft(U.rows[i])});
document.addEventListener('click',e=>{const box=e.target.closest&&e.target.closest('.use');if(!box||!U||U.busy)return;const z=e.target.closest('[data-u0]');
 if(z){U.rows[+z.dataset.u0].v='0';useDraw()}
 else if(e.target.closest('[data-ua]')){const n=box.querySelector('[data-un]').value.trim(),s=n&&findStock(n);if(!n)return;if(!s)return toast('Pas trouvé dans ton stock');if(U.rows.some(r=>r.id===s.id))return toast(s.n+' est déjà dans la liste');U.rows.push({id:s.id,n:s.n,q:'',v:''});useDraw();const f=$('us-'+(U.rows.length-1));if(f)f.focus()}
 else if(e.target.closest('[data-uno]')){const d=U.k;U=null;d==='sem'?renderPrep():renderDetail()}
 else if(e.target.closest('[data-uok]')){if(U.k==='sem')semUsed();else if(G.detail&&G.detail.r)cookDone(G.detail)}});
// Baisse le stock d'après les quantités réelles. Calcul exact quand c'est possible ; l'IA n'estime que le reste.
async function takeStock(u){const used=u.rows.filter(r=>r.v.trim()).map(r=>({r,s:stock.find(x=>x.id===r.id)})).filter(c=>c.s).map(c=>({...c,z:SL.rest(c.s,c.r.v)})).filter(c=>!(c.z&&c.z.same)),ai=used.filter(c=>!c.z);let maj=null;
 if(ai.length&&apiKey()){try{const r=await ask(`Mets à jour un stock de cuisine après une recette. Pour chaque produit, estime ce qu'il reste après avoir retiré la quantité réellement utilisée. « reste » : quantité restante lisible (ex. « 200 g », « 3 », « ≈ ½ pot ») ou vide si inconnue ; « niveau » : ok (il en reste assez pour un autre usage), low (il en reste un peu), none (épuisé). Si la quantité en stock est inconnue, baisse prudemment d'un cran. Lis la remarque : elle peut donner le format (« 2 » + « 120 g égoutté » = 2 boîtes de 120 g égoutté).
RECETTE : ${u.titre} (${u.portions||''})
PRODUITS (id | nom | niveau actuel | quantité en stock | remarque | quantité utilisée) :
${ai.map(c=>`${c.s.id} | ${c.s.n} | ${LV[c.s.lvl]} | ${c.s.qty||'inconnue'} | ${c.s.note||'aucune'} | ${c.r.v}`).join('\n')}
Réponds uniquement en JSON : {"maj":[{"id":"…","reste":"…","niveau":"ok|low|none"}]}`,SCH_COOK);maj=r.maj||[]}catch(e){maj=null}}
 const prev=[],ch=[];for(const c of used){const s=stock.find(x=>x.id===c.s.id);if(!s)continue;const m=!c.z&&maj&&maj.find(x=>x.id===s.id),lvl=c.z?c.z.lvl:m&&LV[m.niveau]?m.niveau:lvlDown(s.lvl),qty=lvl==='none'?'':(c.z?c.z.qty:m?m.reste:s.qty)||'';
  if(lvl===s.lvl&&qty===(s.qty||''))continue;prev.push({...s});const op=lvl!=='none'&&!s.o&&SL.openDays(s.n,s.zone)&&!mzFood(s),b=lvl==='none'?fresh(s):s;putStock({...b,lvl,qty,p:lvl==='none'?false:s.p,...(op?{o:today(),...(s.zone==='plac'&&!s.zm&&FL.cold(s.n)?{zone:'frigo'}:{})}:{})});ch.push({n:s.n,avant:[LV[s.lvl],s.qty].filter(Boolean).join(', '),apres:[LV[lvl],qty].filter(Boolean).join(', ')})}
 // Écarts gardés avec le plat : l'IA s'en sert pour mieux doser la prochaine fois.
 return{prev,ch,ec:u.rows.filter(r=>r.q&&r.v.trim()&&norm(r.q)!==norm(r.v)).slice(0,12).map(r=>({n:r.n,q:r.q.slice(0,60),v:r.v.trim().slice(0,60)}))}}
function cookAsk(d){const x=d.p.planId&&plan&&plan.items&&plan.items.find(y=>y.id===d.p.planId);if(x&&x.used)return toast('Déjà retiré du stock depuis le menu');U={k:'detail',titre:d.r.titre||d.p.titre,portions:d.r.portions,rows:useRows([...(d.r.ingredients||[]),...partOf(d.r)].map(g=>({n:g.nom,q:g.quantite,res:g.res})))};renderDetail();$('detail').querySelector('.use')?.scrollIntoView({behavior:'smooth',block:'start'})}
async function cookDone(d){const u=U;u.busy=true;G.cooked='busy';renderDetail();const{prev,ch,ec}=await takeStock(u);U=null;
 const titre=d.r.titre||d.p.titre,px=d.p.planId&&plan&&plan.items&&plan.items.find(y=>y.id===d.p.planId&&y.done&&y.rid),old=px&&repas.find(y=>y.rid===px.rid),rid=old?old.rid:'r'+Date.now().toString(36);
 if(old){old.src='';old.titre=titre;old.ec=ec}else repas.unshift({rid,t:now(),titre,repas:G.meal,activite:G.act,h:G.h||'',note:null,note2:null,ec});{const m=repas.find(y=>y.rid===rid),p={};for(const k of eatK(who()))p[k]=FL.appetite(repas,k).f;Object.assign(m,{t:now(),who:who(),inv:invN(),pers:nEat(),pf:p})}setInv({n:0,t:''});saveMeals();markPlanDone(d.p.planId,titre,rid);
 const pi=plan&&plan.items&&plan.items.find(y=>y.rid===rid);if(pi){pi.used=true;S.save('plan',plan)}
 log(`Repas cuisiné : ${titre}${ch.length?' — stock mis à jour ('+ch.map(x=>x.n+' : '+x.apres).join(', ')+')':''}`);if(G.detail===d){G.cooked={ch,prev,rid};renderDetail()}else G.cooked=null;toast('Bon appétit ! Stock mis à jour');renderAll()}
// Écarts récents entre recette et réalité, envoyés à l'IA.
function realCtx(){const l=repas.slice(0,15).flatMap(r=>Array.isArray(r.ec)?r.ec.map(c=>`${c.n} : ${c.q} prévu, ${c.v} utilisé (${r.titre})`):[]).slice(0,15);return l.length?`QUANTITÉS RÉELLEMENT UTILISÉES, différentes de la recette (tiens-en compte pour doser les portions) : ${l.join(' ; ')}\n`:''}
// ---------- APRÈS LE REPAS (v2.5) : faim et restes. Demandé sur l'accueil jusqu'à la réponse, pendant 2 jours.
const rsOf=r=>stock.find(s=>s.rs&&s.id==='rs-'+r.rid);
function feedBox(r){if(!r||!r.who)return'';const n=NM(),z=(rsOf(r)||{}).zone;return `<div class="fb" data-rid="${esc(r.rid)}">${eatK(r.who).map(k=>`<div class="t">${esc(n[k])} : encore faim ?</div><div class="chipset">${FL.FEEL.map(([v,t])=>`<button type="button" class="chip" data-ap="${k}" data-v="${v}" aria-pressed="${!!r.ap&&r.ap[k]===v}">${t}</button>`).join('')}</div>`).join('')}${moreBox(r)}<div class="t">Il y a des restes ?</div><div class="chipset">${[[0,'Non'],[0.5,'½ portion'],[1,'1 portion'],[2,'2 portions'],[3,'3 ou plus']].map(([v,t])=>`<button type="button" class="chip" data-rs="${v}" aria-pressed="${!r.rq&&r.rest===v}">${t}</button>`).join('')}</div><input data-rq maxlength="40" autocomplete="off" style="margin-top:6px" placeholder="Ou écris la quantité : 300 g, 1 bol…" aria-label="Quantité de restes" value="${esc(r.rq||'')}">${r.rest?`<div class="chipset" style="margin-top:6px">${[['frigo','Au frigo, 3 jours'],['congel','Au congélateur']].map(([v,t])=>`<button type="button" class="chip" data-rz="${v}" aria-pressed="${z===v}">${t}</button>`).join('')}</div>`:''}</div>`}
const feedTodo=()=>repas.filter(r=>r.who&&!r.fbk&&Date.now()-Date.parse(r.t)<48*36e5&&!(G.cooked&&G.cooked.rid===r.rid)).slice(0,2);
const feedCards=()=>feedTodo().map(r=>`<div class="alert info"><b>Après manger : ${esc(r.titre)}</b>${rateBox(r,`data-rid="${esc(r.rid)}"`)}${feedBox(r)}<div class="row2"><button type="button" class="btn acc" data-fbk="${esc(r.rid)}">C’est répondu</button></div></div>`).join('');
// Encore faim : 3 idées en 5 minutes avec le stock, à la demande.
const SCH_MORE=obj({idees:{type:'array',items:obj({titre:STR,minutes:{type:'integer'},comment:STR})}});let moreRid='';
const hungry=r=>eatK(r.who).filter(k=>r.ap&&r.ap[k]<0);
function moreBox(r){if(!hungry(r).length)return'';if(moreRid===r.rid)return'<p class="wait">Je regarde ce que tu as…</p>';return Array.isArray(r.more)?`<div class="tip2"><b>Pour compléter, en 5 minutes</b>${r.more.map(x=>`<p><b>${esc(x.titre)}</b>${x.minutes?` · ${esc(x.minutes)} min`:''}<br>${esc(x.comment)}</p>`).join('')}</div>`:`<button type="button" class="btn acc" data-more="${esc(r.rid)}" style="margin-top:8px">Propose-moi un petit complément</button>`}
async function moreAsk(r){if(moreRid)return;if(!apiKey())return toast('Ajoute d’abord ta clé API Claude dans Réglages');moreRid=r.rid;const draw=()=>{if(G.cooked&&G.cooked.rid===r.rid)renderDetail();renderAll()};draw();const n=NM(),h=hungry(r),rst=stock.filter(s=>s.rs&&s.lvl!=='none').map(s=>s.n+(s.qty?' ('+s.qty+')':'')).join(', ');
 try{const x=await ask(`Tu es le cuisinier de Food Lab. Réponds en français. ${h.map(k=>n[k]).join(' et ')} ${h.length>1?'ont':'a'} encore ${h.some(k=>r.ap[k]===-2)?'très ':''}faim après ce repas : « ${r.titre} ».
Propose exactement 3 compléments tout de suite : 5 minutes maximum, presque sans vaisselle, petites portions, avec SEULEMENT ce stock. Varie : un salé avec des protéines, un laitage ou un fruit, un autre au choix.${rst?' Commence par les restes si ça convient : '+rst+'.':''} Aucun calcul de calories, aucun commentaire sur l'appétit.
PROFILS : ${PF().gouts||'non précisés'}
${likeCtx(h.length>1?'ge':h[0]==='a'?'g':'e')}STOCK LIBRE :\n${stockTxt()}
${spiceCtx()}
« comment » : une ou deux phrases avec les quantités. Réponds uniquement en JSON : {"idees":[{"titre":"…","minutes":3,"comment":"…"}]}`,SCH_MORE);const l=(x&&Array.isArray(x.idees)?x.idees:[]).filter(y=>y&&y.titre).slice(0,3).map(y=>({titre:String(y.titre),minutes:y.minutes|0,comment:String(y.comment||'')}));if(!l.length)throw{};r.more=l;saveMeals()}catch(e){toast(errText(e))}
 moreRid='';draw()}
// Quantité écrite à la main → part de portion, pour apprendre l'appétit (une portion ≈ 400 g).
function restPart(q){const g=SL.used(q,'g'),n=/^\s*(?:(\d+(?:[.,]\d+)?)|(½|un demi|une demi))/i.exec(q);return g!=null?Math.max(0.1,Math.round(g/40)/10):n?(n[1]?+n[1].replace(',','.'):0.5):1}
document.addEventListener('change',e=>{if(!e.target.dataset||e.target.dataset.rq==null)return;const r=repas.find(x=>x.rid===e.target.closest('.fb').dataset.rid),q=e.target.value.trim();if(!r||q===(r.rq||''))return;const no=!q||/^0(?![.,\d])/.test(q);if(no)delete r.rq;else r.rq=q;setTimeout(()=>{setRest(r,no?0:restPart(q));saveMeals();if(G.cooked&&G.cooked.rid===r.rid)renderDetail();renderAll();toast(no?'Pas de reste':'Reste noté : '+q)},250)});
function setRest(r,v,zone){r.rest=v;const s=rsOf(r),id='rs-'+r.rid;if(!v){if(s)delStock(id,`${s.n} : pas de reste`);return}
 putStock({...(s||{id,n:'Reste : '+r.titre.slice(0,60),pl:r.titre.slice(0,60),lvl:'ok',d:'',p:false,note:'',rs:true,o:dkey(new Date(r.t)),od:3}),zone:zone||(s&&s.zone)||'frigo',qty:r.rq||`${v===0.5?'½':v} portion${v>1?'s':''}`},s?null:`Reste ajouté au stock : ${r.titre}`)}
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-ap],[data-rs],[data-rz],[data-fbk],[data-more]');if(!t)return;const d=t.dataset,box=t.closest('.fb'),r=repas.find(x=>x.rid&&x.rid===(d.fbk||(box&&box.dataset.rid)));if(!r)return;
 if(d.more){moreAsk(r);return}
 if(d.fbk)r.fbk=true;else if(d.ap)r.ap={...r.ap,[d.ap]:+d.v};else if(d.rs!=null){delete r.rq;setRest(r,+d.rs)}else setRest(r,r.rest,d.rz);
 saveMeals();if(d.fbk)toast('Noté, j’adapte les prochaines quantités');if(G.cooked&&G.cooked.rid===r.rid)renderDetail();renderAll()});
function renderDetail(scroll){
 renderProps();const el=$('detail');const d=G.detail;if(!d){el.innerHTML='';return}
 if(d.err){el.innerHTML=`<div class="alert info">${esc(d.err)}</div>`;return}
 if(!d.r){el.innerHTML=`<div class="recipe"><h3>${esc(d.p.titre)}</h3><p class="wait">J’écris la recette…</p></div>`;if(scroll)el.scrollIntoView({behavior:'smooth',block:'start'});return}
 const r=d.r,ing=Array.isArray(r.ingredients)?r.ingredients:[],et=Array.isArray(r.etapes)?r.etapes:[];
 const part=partOf(r),missing=[...ing,...part].filter(x=>x.stock==='non');
 let h=`<div class="recipe"><h3>${esc(r.titre||d.p.titre)}</h3><div class="note">${esc([r.portions,r.duree].filter(Boolean).join(' · '))}</div>
 <h4>Ingrédients</h4><ul>${ing.map(x=>`<li${x.stock==='non'?' class="no"':''}>${esc(x.quantite)} ${esc(x.nom)}${x.res?' (réservé petits-déj et goûters : à acheter en plus)':x.stock==='non'?' (à acheter)':x.stock==='verifier'?' (à vérifier)':x.trop?` (max ${esc(x.trop)} : le reste est réservé aux petits-déj et goûters)`:x.vieux?' (date passée : vérifie-le avant)':''}${x.refus?` <b class="no">(${esc(x.refus)} déteste : ne l’ajoute pas au plat commun)</b>`:''}</li>`).join('')}</ul>
 ${part.length?`<h4>À part</h4><ul>${part.map(x=>`<li><b>Pour ${esc(x.pour)} :</b> ${esc(x.quantite)} ${esc(x.nom)}${x.stock==='non'?' (à acheter)':x.stock==='verifier'?' (à vérifier)':''}${x.comment?'. '+esc(x.comment):''}</li>`).join('')}</ul>`:''}
 <h4>Étapes</h4><ol>${et.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>
 ${r.conseil_activite?`<div class="tip"><b>Avec ta journée :</b> ${esc(r.conseil_activite)}</div>`:''}
 ${r.astuce?`<p class="note"><b>Astuce :</b> ${esc(r.astuce)}</p>`:''}${r.conservation?`<p class="note"><b>Restes :</b> ${esc(r.conservation)}</p>`:''}
 <div class="acts">${G.cooked||(U&&U.k==='detail')?'':'<button type="button" class="btn acc" data-r="cook">Je l’ai cuisinée</button>'}${missing.length?`<button type="button" class="btn gh" data-r="buy">Ajouter les ${missing.length} manquants aux courses</button>`:''}<button type="button" class="btn gh" data-r="copy">Copier la recette</button></div>`;
 if(!G.cooked)h+=useForm('detail');
 if(G.cooked==='busy')h+=`<p class="wait">Je mets le stock à jour…</p>`;
 else if(G.cooked){const c=G.cooked;h+=`<div class="tip"><b>Stock mis à jour</b><ul style="margin:6px 0 0">${c.ch.length?c.ch.map(x=>`<li>${esc(x.n)} : ${esc(x.avant)} → ${esc(x.apres)}</li>`).join(''):'<li>Rien n’a changé dans le stock.</li>'}</ul></div><div class="t" style="margin:12px 0 0;font-weight:500">Vos notes du plat (pour que je connaisse vos goûts)</div>${rateBox(repas.find(x=>x.rid===c.rid),`data-rid="${esc(c.rid)}"`)}${feedBox(repas.find(x=>x.rid===c.rid))}<div class="note" style="margin-top:6px">Les épices ne baissent pas toutes seules : change-les dans Stock → Mes épices.</div><div class="acts">${c.ch.length?'<button type="button" class="btn gh" data-r="undo">Annuler la mise à jour</button>':''}<button type="button" class="btn gh" data-r="fix">Corriger dans le Stock</button></div>`}
 el.innerHTML=h+'</div>';if(scroll)el.scrollIntoView({behavior:'smooth',block:'start'});
}
$('detail').addEventListener('click',async e=>{
 const d=G.detail;if(!d||!d.r)return;
 const ck=e.target.closest('[data-ck]');if(ck){G.cooked[+ck.dataset.ck].v=ck.dataset.v;renderDetail();return}
 const a=e.target.closest('[data-r]')?.dataset.r;const ing=[...(d.r.ingredients||[]),...partOf(d.r)];
 if(a==='cook'){if(G.cooked)return;cookAsk(d)}
 else if(a==='undo'){const c=G.cooked;if(!c||!c.prev)return;for(const p of c.prev)putStock(p);log(`Mise à jour du stock annulée (${d.r.titre||d.p.titre})`);c.ch=[];c.prev=null;{const x=plan&&plan.items&&plan.items.find(y=>y.rid===c.rid);if(x){x.used=false;S.save('plan',plan)}}toast('Stock remis comme avant');renderDetail()}
 else if(a==='fix'){location.hash='stock'}
 else if(a==='buy'){const m=ing.filter(x=>x.stock==='non');const k=m.filter(x=>needCourse(x.nom,[x.quantite],null,{})).length;toast(k+' article(s) ajouté(s) aux courses');log(`Courses : manquants de « ${d.r.titre} » ajoutés`)}
 else if(a==='copy'){const r=d.r;const t=`${r.titre}\n${[r.portions,r.duree].filter(Boolean).join(' · ')}\n\nIngrédients\n${ing.map(x=>'- '+x.quantite+' '+x.nom+(x.pour?' (à part, pour '+x.pour+')':'')).join('\n')}\n\nÉtapes\n${(r.etapes||[]).map((x,i)=>(i+1)+'. '+x).join('\n')}${r.conseil_activite?'\n\n'+r.conseil_activite:''}`;try{await navigator.clipboard.writeText(t);toast('Recette copiée')}catch(err){toast('Copie refusée par le navigateur')}}
});
// ---------- STOCK
function renderStock(){
 $('sf').innerHTML=[['all','Tout'],['prio','À finir'],['unk','À vérifier'],['open','Ouverts'],['nodate','Sans date'],['res','Réservés']].map(([k,t])=>`<button type="button" class="chip" data-sf="${k}" aria-pressed="${sFilter===k}">${t}</button>`).join('');
 const q=norm($('sq').value);
 const f=s=>sFilter==='all'||(sFilter==='prio'?s.p||soon(s):sFilter==='res'?reserved(s):sFilter==='open'?!!s.o&&s.lvl!=='none':sFilter==='nodate'?(s.zone==='frigo'||s.zone==='fl')&&s.lvl!=='none'&&!s.d:s.lvl===sFilter);
 const gone=s=>s.lvl==='none'&&!ML.isSpice(s)&&!s.na;const own=s=>sFilter==='all'&&!q&&open!==s.id&&ML.isSpice(s);let items=stock.filter(s=>(!q||norm(s.n).includes(q))&&f(s)&&!s.na&&!gone(s)&&!own(s));{const l=stock.filter(s=>ML.isSpice(s)&&s.lvl!=='none'),b=stock.filter(s=>ML.isSpice(s)&&!s.na&&(s.lvl==='low'||s.lvl==='none')).length;$('spN').textContent=l.length?`${l.length} chez toi${b?` · ${b} à racheter`:''}`:'Coche ce que tu as : épices, herbes, condiments'}
 $('slist').innerHTML=ZONES.map(([z,t])=>{const its=items.filter(s=>s.zone===z).sort((a,b)=>((daysTo(lim(a))??99)-(daysTo(lim(b))??99))||(b.p-a.p)||a.n.localeCompare(b.n,'fr'));if(!its.length)return'';return `<h2>${t} <small>${its.length}</small></h2>`+its.map(rowHTML).join('')}).join('')||`<p class="empty">${stock.length?'Aucun produit ne correspond.':'Aucun produit pour l’instant.'}</p>`;
 {const l=stock.filter(s=>gone(s)&&!s.rs&&(!q||norm(s.n).includes(q))).sort((a,b)=>String(b.upd).localeCompare(String(a.upd))).slice(0,30);$('gone').hidden=!l.length;$('goneL').innerHTML=l.map(s=>`<div class="ci"><span class="nm">${esc(s.n)}</span><button type="button" class="btn gh" data-back="${esc(s.id)}">Remettre</button></div>`).join('')}
 $('log').innerHTML=journal.slice(0,25).map(j=>`<li>${esc(stamp(j.t))} · ${esc(j.txt)}</li>`).join('')||'<li>Rien pour l’instant.</li>';
}
function rowHTML(s){
 const ld=lim(s),dd=daysTo(ld);const dtxt=(s.o?`${s.rs?'cuisiné':'ouvert'} le ${fmtD(s.o)}${ld?' · ':''}`:'')+(ld?(dd<0?`${s.rs?'reste à finir ou à jeter':s.zone==='fl'?'à vérifier, encore beau ?':s.o&&ld!==s.d?'à vérifier, ouvert depuis longtemps':'date passée, à toi de décider'} (${fmtD(ld)})`:dd===0?'à consommer aujourd’hui':dd<=dlcN()?`à consommer d’ici ${dd} j (${fmtD(ld)})`:`date ${fmtD(ld)}`):'');
 const res=reserved(s),sub=[s.qty,s.note,res?'réservé petits-déj et goûters':(o=>o?`en partie réservé petits-déj et goûters${o.free!=null?', libre : '+SL.fmt(o.free,o.fu):''}`:'')(resOf(s))].filter(Boolean).map(esc).join(' · ');
 const ed=open===s.id?`<div class="ed">
  <div class="full lvls">${Object.entries(LV).map(([k,v])=>`<button type="button" class="l-${k}" data-lvl="${k}" aria-pressed="${s.lvl===k}">${v}</button>`).join('')}</div>
  <div><label for="e-q">Quantité</label><input id="e-q" data-f="qty" value="${esc(s.qty)}" placeholder="ex. 3, ≈200 g"></div>
  <div><label for="e-d">Date limite (DLC/DDM)</label><input id="e-d" type="date" data-f="d" value="${esc(s.d)}"></div>
   ${s.zone==='congel'?'':`<div class="full opn"><button type="button" class="btn" data-act="open" aria-pressed="${!!s.o}">${s.o?'Pas ouvert, annuler':'Je viens de l’ouvrir'}</button>${s.o?`<label>À finir en <input data-f="od" inputmode="numeric" aria-label="Jours après ouverture" value="${s.od||SL.openDays(s.n,s.zone)||''}" placeholder="?"> jours (l’emballage a raison)</label>`:''}</div>`}
   <div><label for="e-z">Zone</label><select id="e-z" data-f="zone">${ZONES.map(([z,t])=>`<option value="${z}"${s.zone===z?' selected':''}>${t}</option>`).join('')}</select></div>
  <div><label for="e-n">Note</label><input id="e-n" data-f="note" value="${esc(s.note)}" placeholder="ex. 120 g égoutté"></div>
  <div class="full">${outBtns(s)}</div>
  <div class="full" style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn acc" data-act="buy">Ajouter aux courses</button><button type="button" class="btn gh" data-act="res" aria-pressed="${res}">${res?'Ne plus réserver':'Réserver aux petits-déj et goûters'}</button><button type="button" class="btn gh" data-act="del">Supprimer</button><button type="button" class="btn gh" data-act="close">Fermer</button></div>
 </div>`:'';
 return `<div class="row" data-id="${esc(s.id)}"><div class="rh"><span class="dot l-${esc(s.lvl)}"></span><span class="nm">${esc(s.n)}${dtxt?`<small class="${dd!=null&&dd<=dlcN()&&s.zone!=='congel'?'late':''}">${esc(dtxt)}</small>`:''}${sub?`<small>${sub}</small>`:''}</span>
 <button type="button" class="ic" data-act="prio" aria-pressed="${!!s.p}" aria-label="À finir en priorité" title="À finir en priorité">★</button>
 <button type="button" class="lv l-${esc(s.lvl)}" data-act="cycle" aria-label="Niveau : ${LV[s.lvl]||''}, toucher pour changer">${LV[s.lvl]||'?'}</button>
 <button type="button" class="ic" data-act="edit" aria-expanded="${open===s.id}" aria-label="Modifier ${esc(s.n)}">✎</button></div>${ed}</div>`;
}
const CYC={ok:'low',low:'ok',none:'ok',unk:'ok'};
$('v-stock').addEventListener('click',e=>{
 const f=e.target.closest('[data-sf]');if(f){sFilter=f.dataset.sf;renderStock();return}
 const bk=e.target.closest('[data-back]');if(bk){const s=stock.find(x=>x.id===bk.dataset.back);if(s){open=s.id;putStock({...s,lvl:'ok'},`${s.n} : remis dans le stock`);toast(s.n+' : remis dans le stock')}return}
 const row=e.target.closest('.row');if(!row)return;const s=stock.find(x=>x.id===row.dataset.id);if(!s)return;
 const lv=e.target.closest('[data-lvl]');if(lv){const l=lv.dataset.lvl;if(l==='none'&&!ML.isSpice(s)){open=null;endStock(s,'fini');return}putStock({...s,lvl:l},`${s.n} : ${LV[l]}`);return}
 const a=e.target.closest('[data-act]')?.dataset.act;
 if(a==='cycle'){const l=CYC[s.lvl]||'ok';putStock({...s,lvl:l},`${s.n} : ${LV[l]}`)}
  else if(a==='open'){const v={...s,o:s.o?'':today()};delete v.od;delete v.x;if(v.o&&s.zone==='plac'&&!s.zm&&FL.cold(s.n))v.zone='frigo';if(!v.o)delete v.o;putStock(v,`${s.n} : ${v.o?'ouvert':'pas ouvert'}`);if(v.zone!==s.zone)toast('Une fois ouvert, je le range au frigo')}
  else if(a==='prio'){putStock({...s,p:!s.p},`${s.n} : ${s.p?'retiré des priorités':'à finir en priorité'}`)}
 else if(a==='res'){const v=!reserved(s);putStock({...s,r:v},`${s.n} : ${v?'réservé aux petits-déj et goûters':'utilisable dans les recettes'}`)}
 else if(a==='edit'||a==='close'){open=open===s.id?null:s.id;renderStock();if(open)row.scrollIntoView({block:'nearest'})}
 else if(a==='del'){if(row.dataset.arm){open=null;delStock(s.id,`${s.n} supprimé du stock`)}else{row.dataset.arm=1;e.target.textContent='Confirmer la suppression'}}
 else if(a==='buy'){addCourse(s.n,'',RAY[s.zone]||'Épicerie')}
});
$('v-stock').addEventListener('change',e=>{const f=e.target.dataset.f;if(!f)return;const row=e.target.closest('.row');const s=stock.find(x=>x.id===row?.dataset.id);if(!s)return;const v=e.target.value.trim();if(String(s[f]||'')===v)return;if(f==='od'){const n=Math.round(+v.replace(',','.'));if(v&&!(n>0&&n<400))return toast('Écris un nombre de jours');const x={...s,od:n};if(!v)delete x.od;putStock(x,`${s.n} : à finir ${v?n+' jours après ouverture':'selon le conseil'}`);return}
 const y={...s,[f]:v,...(f==='zone'?{zm:true}:{})};if(f==='d')delete y.x;const l=f==='qty'||(f==='note'&&s.lvl==='unk')?(ML.isSpice(s)?spLvl(v):SL.level(s.n,SL.amount(y))):null;if(l)y.lvl=l;if(l==='none'&&!ML.isSpice(s)){open=null;endStock(s,'fini');return}if(l==='none'){delete y.o;delete y.od}
 putStock(y,`${s.n} : ${f==='qty'?'quantité '+(v||'effacée')+(l?' ('+LV[l]+')':''):f==='d'?'date limite '+(v?fmtD(v):'effacée'):f==='zone'?'déplacé vers '+ZN[v]:'note modifiée'}`)});
$('sq').addEventListener('input',renderStock);
$('sadd').addEventListener('submit',e=>{e.preventDefault();const n=$('sa-n').value.trim();if(!n)return;if(MZ.match(n,maison)){mzBuy(n,'');$('sa-n').value='';location.hash='maison';return}const z=FL.zoneOf(n),old=stock.find(s=>s.lvl==='none'&&!s.rs&&norm(s.n)===norm(n));let id=old?old.id:slug(n);if(!old&&stock.some(s=>s.id===id))id+='-'+Date.now().toString(36);const it=old?{...fresh(old),lvl:'ok',zone:old.zm?old.zone:z||old.zone}:{id,n,zone:z||'plac',lvl:'ok',qty:'',d:'',p:false,note:''};putStock(it,`${n} ajouté (${ZN[it.zone]})`);$('sa-n').value='';if(ML.isSpice(it)){toast(n+' ajouté dans Mes épices');return}open=id;renderStock();document.querySelector(`#slist [data-id="${CSS.escape(id)}"]`)?.scrollIntoView({block:'center'});toast(z||old?`${n} : rangé dans ${ZN[it.zone]}`:`${n} : je ne connais pas, rangé dans Placards. Change sa zone ici si besoin`)});
// Un reste noté à la main, sans passer par une recette.
$('rsadd').addEventListener('submit',e=>{e.preventDefault();const n=$('rs-n').value.trim();if(!n)return;const z=$('rs-z').value,q=$('rs-q').value.trim()||'1 portion';putStock({id:'rs-m'+Date.now().toString(36),n:'Reste : '+n,pl:n,zone:z,lvl:'ok',qty:q,d:'',p:false,note:'',rs:true,o:today(),od:3},`Reste ajouté au stock : ${n}`);$('rs-n').value='';$('rs-q').value='';toast(z==='congel'?'Reste noté au congélateur':'Reste noté, à finir sous 3 jours')});
// ---------- MES ÉPICES (v2.2) : ce sont des produits du stock, vus comme une liste à cocher. Seule la main change leur état.
const SPL=[['ok','J’en ai','l-ok'],['low','Bientôt fini','l-low'],['none','Fini','l-none'],['na','Je n’en ai pas','l-na']];
const spSt=s=>!s||s.na?'na':s.lvl;
const spToBuy=()=>stock.filter(s=>ML.isSpice(s)&&!s.na&&(s.lvl==='low'||s.lvl==='none')&&!onList(s.n));
function renderEpices(){const b=spToBuy();$('spBuy').innerHTML=b.length?`<div class="alert shop"><b>À racheter</b>${esc(b.map(s=>s.n+(s.lvl==='none'?' (fini)':'')).join(', '))}<br><button type="button" class="btn" data-spb="*">Ajouter aux courses</button></div>`:'';
 $('spList').innerHTML=ML.spiceRows(stock).map(c=>`<h3 class="ray">${esc(c.cat)} <span class="q">${c.rows.filter(x=>x.s&&x.s.lvl!=='none').length} / ${c.rows.length}</span></h3>`+c.rows.map(x=>{const st=spSt(x.s),k=`data-sid="${esc(x.s?x.s.id:'')}" data-cat="${esc(x.id)}"`;
  if(st==='na')return `<div class="sp" ${k}><div class="sph"><span class="nm">${esc(x.n)}</span>${x.id?'':`<button type="button" class="ic" data-spx aria-label="Retirer ${esc(x.n)}">✕</button>`}<button type="button" class="btn" data-ss="ok" aria-label="J’en ai : ${esc(x.n)}">J’en ai</button></div></div>`;
  const sub=[st==='unk'?'à vérifier':'',x.s.d?'date '+fmtD(x.s.d):'',reserved(x.s)?'réservé petits-déj et goûters':''].filter(Boolean).join(' · '),buy=st==='low'||st==='none';
  return `<div class="sp on" ${k}><div class="sph"><span class="dot l-${st}"></span><span class="nm">${esc(x.n)}${sub?`<small>${esc(sub)}</small>`:''}</span>${buy?onList(x.n)?'<small class="note" style="margin:0">Sur ta liste</small>':`<button type="button" class="btn" data-spb="${esc(x.s.id)}">+ Courses</button>`:''}${x.id?'':`<button type="button" class="ic" data-spx aria-label="Retirer ${esc(x.n)}">✕</button>`}</div><div class="lvls">${SPL.map(([v,t,c])=>`<button type="button" class="${c}" data-ss="${v}" aria-pressed="${st===v}">${t}</button>`).join('')}</div>${st==='none'?'':`<label class="spq">Quantité <input data-spq maxlength="60" autocomplete="off" placeholder="ex. 40 g, 2 pots" aria-label="Quantité : ${esc(x.n)}" value="${esc(x.s.qty)}"></label>`}</div>`}).join('')).join('')}
// Épice : un petit pot de 40 g est « assez ». Sous 10 g (ou 30 ml), c'est bientôt fini.
const spLvl=q=>{const a=SL.qty(q);const p=/^\s*(\d+(?:[.,]\d+)?)\s*(pot|flacon|sachet|bo[iî]te|bouteille|tube|paquet|cube|bocal|bocaux)/i.exec(q);return !a||a.u==='u'?(p||a?(+(p?p[1].replace(',','.'):a.v)>=1?'ok':+(p?p[1].replace(',','.'):a.v)>0?'low':'none'):null):a.v<=0?'none':a.v<(a.u==='g'?10:30)?'low':'ok'};
function newSpice(n,x){let id=slug(n);if(stock.some(s=>s.id===id))id+='-'+Date.now().toString(36);return{id,n,zone:'plac',lvl:'ok',qty:'',d:'',p:false,note:'',ep:true,...x}}
function setSpice(sid,cat,st){let s=stock.find(x=>x.id===sid);const c=ML.SPICES.flatMap(x=>x.l).find(x=>x.id===cat);if(!s&&c)s=stock.find(x=>ML.spiceId(x.n,x.zone)===cat)||newSpice(c.n);if(!s)return;
 const v=st==='na'?{...s,lvl:'none',na:true,qty:''}:{...s,lvl:st,...(st==='none'?{qty:''}:{})};if(st!=='na')delete v.na;if(v.ep===false)delete v.ep;putStock(v,`${s.n} : ${SPL.find(x=>x[0]===st)[1].toLowerCase()}`)}
$('v-epices').addEventListener('click',e=>{const b=e.target.closest('[data-spb]');if(b){let n=0;for(const s of spToBuy())if((b.dataset.spb==='*'||b.dataset.spb===s.id)&&addCourse(s.n,'','Épicerie',true))n++;log(`Courses : ${n} épice(s) ou condiment(s) ajouté(s)`);toast(n+' article(s) ajouté(s) aux courses');renderAll();return}
 const row=e.target.closest('.sp');if(!row)return;
 if(e.target.closest('[data-spx]')){const s=stock.find(x=>x.id===row.dataset.sid);if(!s)return;if(s.na)delStock(s.id,`${s.n} retiré de Mes épices`);else{putStock({...s,ep:false},`${s.n} : rangé dans ${ZN[s.zone]}`);toast(s.n+' reste dans ton stock : '+ZN[s.zone])}return}
 const st=e.target.closest('[data-ss]');if(st)setSpice(row.dataset.sid,row.dataset.cat,st.dataset.ss)});
// Quantité écrite à la main ; l'écran se redessine un peu après, pour laisser répondre le bouton touché.
const spTyping=()=>{const a=document.activeElement;return !!(a&&a.matches&&a.matches('[data-spq]'))};
$('spList').addEventListener('change',e=>{if(e.target.dataset.spq==null)return;const id=e.target.closest('.sp').dataset.sid,k=stock.findIndex(x=>x.id===id),s=stock[k],v=e.target.value.trim();if(!s||(s.qty||'')===v)return;const l=spLvl(v);
 stock[k]={...s,qty:l==='none'?'':v,...(l?{lvl:l}:{}),upd:now()};S.save('stock',stock);log(`${s.n} : quantité ${v||'effacée'}`);toast(s.n+' : '+(v||'quantité effacée'))});
$('spList').addEventListener('focusout',()=>setTimeout(()=>{if(!spTyping())renderAll()},300));
$('spAdd').addEventListener('submit',e=>{e.preventDefault();const n=$('spNew').value.trim();if(!n)return;const cat=ML.spiceId(n),s=stock.find(x=>norm(x.n)===norm(n)&&x.zone!=='fl'&&x.zone!=='congel')||(cat&&stock.find(x=>ML.isSpice(x)&&ML.spiceId(x.n,x.zone)===cat));
 putStock(s?{...s,ep:true,lvl:s.lvl==='none'||s.na?'ok':s.lvl}:newSpice(n),`${n} ajouté dans Mes épices`);$('spNew').value='';toast(n+' : dans Mes épices')});
// ---------- LA MAISON (v2.3) : papier toilette, lessive… et aliments utilisés hors recettes (lait du matin).
let maison=(()=>{const l=S.load('maison',null);return Array.isArray(l)?l.map(x=>MZ.clean(x,today())).filter(Boolean):MZ.first(today())})(),mzOpen=null;
const mzSave=()=>S.save('maison',maison),mzOn=()=>maison.filter(i=>!i.off);
function fresh(s){const x={...s};delete x.o;delete x.od;delete x.x;delete x.fin;return x} // un nouveau paquet n'est pas ouvert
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
// Quantité à acheter = besoin moins le stock, dans une taille vendue. false = rien ajouté.
function needCourse(n,needs,ray,extra,s=findStock(n)){const x=FL.decide(n,needs,avail(s),!!ML.spiceId(n));if(x.st!=='buy'){if(extra.skip)extra.skip.push({n,q:needs.filter(Boolean).join(' + '),st:x.st,s:s.n});return false}
 const ex=courses.find(c=>norm(c.n)===norm(n)&&!c.done);if(ex){if(ex.nb!=null&&x.full!=null&&ex.u===x.u){const nb=ex.nb+x.full;putCourse({...ex,nb,...(extra.src==='plan'?{}:{nr:(ex.nr||0)+x.full}),qty:FL.packText(n,nb,x.u,!!ML.spiceId(n)),pour:[ex.pour,extra.pour].filter(Boolean).join(' ; ')})}return false}
 const{skip,...o}=extra;return addCourse(n,x.qty,ray,true,{...o,...(x.nb!=null?{nb:x.nb,u:x.u,...(o.src==='plan'?{}:{nr:x.nb})}:{})})}
// Avant une nouvelle liste : seule la part des anciens repas prévus est retirée (nr = le reste, petits-déj ou ajout à la main).
const dropPlan=()=>{courses=courses.flatMap(c=>c.done||c.nb==null?(c.done||c.src!=='plan'?[c]:[]):c.nr>0?[{...c,src:c.src==='plan'?'routine':c.src,nb:c.nr,qty:FL.packText(c.n,c.nr,c.u,!!ML.spiceId(c.n))}]:c.src==='plan'?[]:[c]);S.save('courses',courses)};
const needTxt=c=>c.nb>0&&c.nb>=5&&!/^\d+$/.test(c.qty||'')?'il manque '+SL.fmt(c.nb,c.u):'';
function addCourse(n,qty,ray,silent,extra){if(!(extra&&extra.src==='plan')&&MZ.match(n,maison)){ray='Hygiène et maison';extra={mag:MAG0(),...(extra||{})}}if(!extra||!extra.mag){const sf=storeFor(n);extra={...(extra||{}),...(sf||{})}}const k=norm(n);const ex=courses.find(c=>norm(c.n)===k&&!c.done);if(ex){if(!silent)toast(n+' est déjà sur la liste');return false}putCourse({id:slug(n)+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),n,qty:qty||'',ray:ray||guessRay(n),done:false,...(extra||{})},silent?null:`Courses : ${n} ajouté`);if(!silent)toast(n+' ajouté aux courses');return true}
const DAYN=['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
function nextDays(k){const out=[];for(let i=0;i<k;i++){const d=shift(i);let t=dayTxt(d,i===0?'aujourd’hui':'');const x=dayOf(d);if(x.act!=='repos'&&x.h&&+x.h.split(':')[0]>=17)t+=` → soir de séance : goûter renforcé vers ${hm(x.h,-4)}, dîner léger vers ${hm(x.h,-2)}, collation de récup après`;else if(x.act!=='repos'&&!x.h)t+=' → heure de séance inconnue : ne la suppose pas';const l=loadOf(d);if(x.act!=='repos')t+=` ; charge ${FoodBus.loadTxt(l)}`;out.push(t)}return out}
let planI=S.load('planI',{n:0,all:false});let planS=S.load('planS',false),planN=S.load('planN',5),planBusy=false,planErr='';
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
function buildList(rep){const agg=new Map(),skip=[];
 for(const m of rep)for(const g of (m.ingredients||[])){if(!g||!g.nom)continue;const k=norm(g.nom);if(!k||BASICS.includes(k)||/^reste /.test(k)||pendingHas(g.nom))continue;
  const s=findStock(g.nom),id=s&&s.lvl!=='none'&&!reserved(s)?'s:'+s.id:k,a=agg.get(id)||{n:g.nom,q:[],s,ray:RAYS.includes(g.rayon)?g.rayon:null,mag:String(g.magasin||'').split('—')[0].trim(),tip:String(g.conseil||'')};
  a.q.push(String(g.quantite||''));agg.set(id,a)}
 let k=0;for(const a of agg.values()){const sf=storeFor(a.n);if(needCourse(a.n,a.q,a.ray,{src:'plan',skip,mag:sf?sf.mag:(a.mag&&mags().includes(a.mag)?a.mag:MAG0()),tip:sf?sf.tip:a.tip},a.s))k++}
 S.save('cskip',[...S.load('cskip',[]),...skip].slice(0,60));setTimeout(()=>{if(consolidate())renderCourses()},0);return k}
// Ce qui n'est pas sur la liste, et pourquoi : on peut toujours l'ajouter.
function skipCard(){const l=S.load('cskip',[]).filter(x=>!onList(x.n)),ck=l.filter(x=>x.st==='check'),ok=l.filter(x=>x.st!=='check'),row=x=>`<div class="ci"><span class="nm">${esc(x.s||x.n)}</span><button type="button" class="btn gh" data-sk="${esc(x.n)}">Ajouter</button></div>`,op=$('cskip').querySelector('details')?.open;
 $('cskip').innerHTML=(ck.length?`<h2>À vérifier chez toi <small>${ck.length}</small></h2><p class="note" style="margin-top:0">Tu en as, mais je ne sais pas combien. Pas sur la liste.</p>`+ck.map(row).join(''):'')+(ok.length?`<details class="paste"${op?' open':''}><summary>Déjà chez toi, pas à acheter (${ok.length})</summary>${ok.map(row).join('')}</details>`:'')}
$('cskip').addEventListener('click',e=>{const b=e.target.closest('[data-sk]');if(!b)return;const x=S.load('cskip',[]).find(y=>y.n===b.dataset.sk);if(x)needCourse(x.n,[x.q],null,{src:'plan'},null);renderAll()});
async function prepList(){
 if(planBusy)return;S.save('cskip',[]);const mzn=mzToList(true);if(mzn)toast(mzn+' article(s) pour la maison ajouté(s)');
 if(!apiKey()){planErr='Ajoute d’abord ta clé API Claude dans Réglages : la liste des repas a besoin de l’IA.';return renderCourses()}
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
 const gi=planI.n?`- INVITÉS : ${planI.n} personne(s) en plus ${planI.all?'à CHAQUE repas':'au PREMIER repas seulement'}. Ajoute leurs portions dans les quantités.\n`:'';
 const prompt=ctx+`

DEMANDE : prévois les ${planN} prochains repas principaux (déjeuners ou dîners, en commençant ${inShop()&&toShop()>0?'le jour des courses, '+DAYN[shopDay()]:'au prochain repas'}) pour ${PORT()[who()]}, et donne pour CHACUN la liste COMPLÈTE de ses ingrédients avec les quantités. L'appli calcule elle-même la liste de courses à partir de ces ingrédients et du stock.
JOURS À VENIR ET ACTIVITÉ :
${nextDays(Math.ceil(planN/1.5)+1+(inShop()?toShop():0)).join('\n')}
RÈGLES :
- Les soirs de séance, le dîner prévu est le dîner léger d'avant séance ; ajoute aussi à la liste de quoi faire la collation de récupération de ces soirs-là (sans la compter dans le nombre de repas). Le goûter de ces soirs-là est déjà préparé.
- Les petits-déjeuners et goûters sont préparés à part, une fois par semaine : ne les prévois pas et n'ajoute rien pour eux.
- Les deux objectifs permanents (diététique et originalité) s'appliquent à chaque repas. Varie protéines, légumes et cuisines d'un repas à l'autre. Adapte chaque repas à l'activité du jour.
${gi}- FRAÎCHEUR (courses une seule fois par semaine, ${shopTxt()}) : poisson frais et viande hachée au plus tard le lendemain des courses, autres viandes fraîches et salades dans les 3 jours ; ensuite, surgelés, œufs, légumes secs, conserves et légumes qui se gardent (carotte, chou, poireau, courge).
${stockRule}- Utilise d'abord le stock, surtout les produits à finir vite${urgent().length?' ('+urgent().filter(s=>!(FL.risky(s)&&daysTo(lim(s))<0)).map(s=>s.n).join(', ')+')':''}.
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
  menus=seen;S.save('menus',menus);plan={t:now(),items,check:chk};S.save('plan',plan);if(inShop())S.save('listeLe',today());
  dropPlan();
  const k=buildList(r.repas||[]);planI={n:0,all:false};S.save('planI',planI);
  log(`Courses : ${k} article(s) préparés pour ${items.length} repas`);toast(`Liste prête : ${k} article(s) pour ${items.length} repas`);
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
${nextDays(Math.ceil(planN/1.5)+1+(inShop()?toShop():0)).join('\n')}
${rules}
${stockRule}DÉFAUTS TROUVÉS PAR L'APPLI :
${k.ko.map(x=>`- repas ${x.i+1} : ${x.txt}`).join('\n')}
DEMANDE : corrige seulement ces défauts, pour ${PORT()[who()]}${planI.n?plus(planI.n)+(planI.all?' à chaque repas':' au premier repas seulement'):''}. Renvoie UNIQUEMENT les repas à changer, complets (tous les ingrédients avec quantités), avec leur numéro, le même jour et le même moment. Vérifie que le changement ne crée pas un nouveau défaut avec les repas voisins. « magasin » : ${MAG0()} sauf produit introuvable là-bas ; « conseil » vide.
Réponds uniquement en JSON : {"repas":[{"numero":2,"jour":"…","moment":"…","titre":"…","pourquoi":"une phrase","ingredients":[{"nom":"…","quantite":"…","rayon":"Fruits et légumes|Frais|Surgelés|Épicerie","en_stock":"oui|partiel|non","magasin":"…","conseil":"","pour":""}]}]}`,SCH_FIX);
   const m=ML.mergeFix(r.repas,f&&f.repas),k2=ML.checkMenu(chkMeals(m),c);if(k2.ko.length<k.ko.length){r.repas=m;k=k2;fix='fait'}else fix='rien'}catch(e){fix='echec'}}
 return{ok:k.ok,ko:k.ko.map(x=>x.txt),flou:k.flou,fix}}
function markPlanDone(id,titre,rid){if(!plan||!plan.items)return;const k=norm(titre);const x=plan.items.find(y=>!y.done&&(y.id===id||norm(y.titre)===k));if(x){x.done=true;if(rid)x.rid=rid;S.save('plan',plan)}else if(rid){const y=plan.items.find(z=>z.id===id);if(y){y.rid=rid;S.save('plan',plan)}}}
// Avant le drive : chaque repas prévu est comparé au stock du moment, sans appel à l'IA.
function short(x){return SL.shortage(x.ing,findStock,reserved,BASICS)}
function onList(n){const k=norm(n);return courses.some(c=>!c.done&&norm(c.n)===k)||pendingHas(n)}
function driveMiss(){const by=new Map();for(const x of planLeft())for(const g of short(x).missing){const k=norm(g.n);if(onList(g.n))continue;const a=by.get(k)||{n:g.n,q:[],pour:[]};if(g.q)a.q.push(g.q);a.pour.push(x.titre);by.set(k,a)}return[...by.values()]}
function driveCard(){const m=planLeft().length?driveMiss():[];if(!m.length)return'';return `<div class="alert shop" style="margin-top:10px"><b>Avant le drive</b>Il manque encore sur ta liste : ${esc(m.map(x=>x.n).join(', '))}.<br><button type="button" class="btn" data-act="drive">Ajouter à la liste</button></div>`}
function addDrive(){let n=0;for(const x of driveMiss())if(needCourse(x.n,x.q,null,{src:'plan'}))n++;log(`Courses : ${n} manquant(s) des repas prévus ajouté(s)`);toast(n+' article(s) ajouté(s)')}
// Carnet : ce qui est faisable avec le stock, sans clé et sans internet.
function carnet(){return R.filter(r=>'cap'.includes(r[2])).map(r=>{const ing=r[3].split(',').map(n=>({n:n.split(' ou ')[0].trim(),q:''})).filter(g=>g.n);return{id:r[0],titre:r[1],...SL.shortage(ing,findStock,reserved,BASICS)}}).sort((a,b)=>a.missing.length-b.missing.length||a.check.length-b.check.length)}
let carN=6;
function renderCarnet(){const el=$('carnet');if(!el)return;const op=el.querySelector('details')?.open,l=carnet();el.innerHTML=`<details class="rd"${op?' open':''}><summary><b>Mes recettes et mon stock</b><span>${l.filter(x=>!x.missing.length).length} faisable(s) sans courses</span></summary>`+l.slice(0,carN).map(x=>`<div class="ci"><div class="nm">${esc(x.titre)}${x.missing.length?`<small class="no">Manque : ${esc(x.missing.map(g=>g.n+(g.res?' (réservé)':'')).join(', '))}</small>`:x.check.length?`<small>À vérifier : ${esc(x.check.map(g=>g.n).join(', '))}</small>`:'<small class="tip">Tout est en stock</small>'}</div>${x.missing.length?`<button type="button" class="btn gh" data-cb="${x.id}">Ajouter</button>`:`<button type="button" class="btn gh" data-cr="${x.id}">Recette</button>`}</div>`).join('')+(carN<l.length?'<button type="button" class="btn gh" data-cm>Voir plus</button>':'')+'</details>'}
$('carnet').addEventListener('click',e=>{if(e.target.closest('[data-cm]')){carN+=10;renderCarnet();return}const b=e.target.closest('[data-cb]'),q=e.target.closest('[data-cr]');const x=carnet().find(y=>y.id===(b?b.dataset.cb:q&&q.dataset.cr));if(!x)return;if(b){let n=0;x.missing.forEach(g=>{if(!onList(g.n)&&addCourse(g.n,'',null,true,{pour:x.titre}))n++});toast(n?n+' article(s) ajouté(s) aux courses':'Déjà sur ta liste');renderAll()}else{G.props=null;G.err='';openP({titre:x.titre,pourquoi:'recette du carnet, faisable avec le stock',fiche:x.id},null)}});
function renderCourses(){
  $('mzC').innerHTML=mzCard();
 const todo=courses.filter(c=>!c.done).length;
 $('pn').innerHTML=[3,5,7,10].map(n=>`<button type="button" class="chip" data-pn="${n}" aria-pressed="${planN===n}">${n} repas</button>`).join('')+`<button type="button" class="chip" data-ps aria-pressed="${planS}">Surtout avec mon stock</button>`;
 if(document.activeElement!==$('shopD'))$('shopD').innerHTML=[1,2,3,4,5,6,0].map(n=>`<option value="${n}"${n===shopDay()?' selected':''}>${DAYN[n]}</option>`).join('');
 $('cprep').disabled=planBusy;$('cprep').textContent=planBusy?'Je prépare ta liste…':'Préparer ma liste';$('pinv').innerHTML=`<div class="stp">${stepper('pinv',planI.n)}</div>`+(planI.n?`<div class="chipset" style="margin-top:8px"><button type="button" class="chip" data-pall="0" aria-pressed="${!planI.all}">Au premier repas</button><button type="button" class="chip" data-pall="1" aria-pressed="${!!planI.all}">À tous les repas</button></div>`:'')+`<p class="note" style="margin-top:6px">En plus de : ${esc(WHO()[who()].replace(' (1 pers.)',''))} (se change dans Cuisiner).</p>`;
 $('cerr').innerHTML=planErr?`<div class="alert info">${esc(planErr)}</div>`:'';
  $('plan').innerHTML=driveCard();skipCard();
 const cg=S.load('cgroup','ray'),magOf=c=>(c.mag||MAG0()),groups=cg==='mag'?[...new Set(courses.map(magOf))].sort((a,b)=>(a===MAG0()?-1:b===MAG0()?1:a.localeCompare(b,'fr'))):RORDER,inG=(c,g)=>cg==='mag'?magOf(c)===g:ray(c)===g;
 $('clist').innerHTML=courses.length?`<h2>À acheter <small>${todo}</small></h2><div class="chipset" id="cg" style="margin-bottom:6px"><button type="button" class="chip" data-cg="mag" aria-pressed="${cg==='mag'}">Par magasin</button><button type="button" class="chip" data-cg="ray" aria-pressed="${cg==='ray'}">Par rayon</button></div>`+groups.map(r=>{const its=courses.filter(c=>inG(c,r)).sort((a,b)=>(a.done-b.done)||(cg==='mag'?RORDER.indexOf(ray(a))-RORDER.indexOf(ray(b)):0)||a.n.localeCompare(b.n,'fr'));if(!its.length)return'';return `<h3 class="ray">${esc(r)} <span class="q">${its.filter(c=>!c.done).length}</span></h3>`+its.map(c=>`<div class="ci${c.done?' done':''}" data-id="${esc(c.id)}"><input type="checkbox" id="c-${esc(c.id)}" ${c.done?'checked':''} aria-label="Acheté : ${esc(c.n)}"><label class="nm" for="c-${esc(c.id)}">${esc(c.n)}${c.qty?` <span class="q">${esc(c.qty)}</span>`:''}${needTxt(c)||(c.src==='routine'&&c.pour)?`<small>${esc([needTxt(c),c.src==='routine'&&c.pour?'pour '+c.pour:''].filter(Boolean).join(' · '))}</small>`:''}${c.tip||(cg==='ray'&&c.mag&&c.mag!==MAG0())?`<small class="tip">${esc([cg==='ray'&&c.mag!==MAG0()?c.mag:'',c.tip].filter(Boolean).join(' · '))}</small>`:''}</label>${c.done?`<button type="button" class="btn gh" data-act="tostock">Au stock</button>`:''}<button type="button" class="ic" data-act="rm" aria-label="Retirer ${esc(c.n)}">✕</button></div>`).join('')}).join(''):'<p class="empty">Liste vide. Choisis un nombre de repas et touche « Préparer la liste ».</p>';
 $('t-courses').innerHTML='Courses'+(todo?` <b>${todo}</b>`:'');
}
$('cprep').addEventListener('click',prepList);
$('pn').addEventListener('click',e=>{if(e.target.closest('[data-ps]')){planS=!planS;S.save('planS',planS);renderCourses();return}const b=e.target.closest('[data-pn]');if(!b)return;planN=+b.dataset.pn;S.save('planN',planN);renderCourses()});
$('shopD').addEventListener('change',e=>{S.save('coursesJour',+e.target.value);log('Jour des courses : '+DAYN[+e.target.value]);toast('Courses chaque '+DAYN[+e.target.value]);e.target.blur();renderAll()});
$('mzC').addEventListener('click',e=>{if(e.target.closest('[data-mzb]'))mzToList()});
$('plan').addEventListener('click',e=>{if(e.target.closest('[data-act=drive]')){addDrive();renderAll()}});
$('pinv').addEventListener('click',e=>{const a=e.target.closest('[data-pinv]'),b=e.target.closest('[data-pall]');if(a)planI={...planI,n:Math.min(20,Math.max(0,planI.n+ +a.dataset.pinv))};else if(b)planI={...planI,all:b.dataset.pall==='1'};else return;S.save('planI',planI);renderCourses()});
$('clist').addEventListener('click',e=>{const g=e.target.closest('[data-cg]');if(g){S.save('cgroup',g.dataset.cg);renderCourses();return}
 const row=e.target.closest('.ci');if(!row)return;const c=courses.find(x=>x.id===row.dataset.id);if(!c)return;const a=e.target.closest('[data-act]')?.dataset.act;
 if(a==='rm'){delCourses([c.id],`Courses : ${c.n} retiré`)}
 else if(a==='tostock'&&MZ.match(c.n,maison)){mzBuy(c.n,c.qty);delCourses([c.id])}
  else if(a==='tostock'){const s=findStock(c.n);const zone=newZone(c.n,{'Frais':'frigo','Surgelés':'congel','Fruits et légumes':'fl'}[c.ray],s);const it=s?{...fresh(s),zone,lvl:'ok',qty:addQty(s,c.qty)||'',d:''}:{id:slug(c.n),n:c.n,zone,lvl:'ok',qty:c.qty||'',d:'',p:false,note:''};putStock(it,`${c.n} reçu et mis au stock${c.qty?' ('+c.qty+')':''}`);delCourses([c.id]);open=it.id;toast(c.n+' mis au stock : ajoute sa date dans Stock')}
});
$('clist').addEventListener('change',e=>{if(e.target.type!=='checkbox')return;const row=e.target.closest('.ci');const c=courses.find(x=>x.id===row?.dataset.id);if(c)putCourse({...c,done:e.target.checked},`Courses : ${c.n} ${e.target.checked?'acheté':'décoché'}`)});
$('cadd').addEventListener('submit',e=>{e.preventDefault();const n=$('ca-n').value.trim();if(!n)return;addCourse(n,$('ca-q').value.trim());$('ca-n').value='';$('ca-q').value=''});
$('ccopy').addEventListener('click',async()=>{const by=new Map();const byRay=S.load('cgroup','ray')==='ray';for(const c of courses.filter(c=>!c.done).sort((a,b)=>RORDER.indexOf(ray(a))-RORDER.indexOf(ray(b)))){const m=byRay?ray(c):c.mag||MAG0();if(!by.has(m))by.set(m,[]);by.get(m).push(c)}const t=[...by.entries()].map(([m,its])=>m.toUpperCase()+'\n'+its.sort((a,b)=>RORDER.indexOf(ray(a))-RORDER.indexOf(ray(b))).map(c=>'- '+c.n+(c.qty?' ('+c.qty+')':'')+(byRay&&c.mag&&c.mag!==MAG0()?' — '+c.mag:c.tip&&!byRay?' — '+c.tip:'')).join('\n')).join('\n\n');if(!t)return toast('Rien à copier');try{await navigator.clipboard.writeText('COURSES FOOD LAB\n\n'+t);toast('Liste copiée')}catch(err){toast('Copie refusée par le navigateur')}});
$('cclear').addEventListener('click',()=>{const d=courses.filter(c=>c.done);if(!d.length)return toast('Aucun article coché');delCourses(d.map(c=>c.id));log(`Courses : ${d.length} article(s) coché(s) retiré(s)`);toast(d.length+' article(s) retiré(s)')});
// ---------- MA SEMAINE (v2.5) : une séance par semaine, 3 choix de petits-déj et 3 de goûters. Choisir, acheter, préparer.
// next : recette choisie, ses ingrédients sont réservés. lot : ce qui est prêt et se mange en ce moment.
const SEM={pdj:{un:'petit-déj',p:'Petits-déj'},gouter:{un:'goûter',p:'Goûters'}},KS=['pdj','gouter'],SEMJ=7;
const SCH_SEM=obj({choix:{type:'array',items:obj({titre:STR,pourquoi:STR,temps_min:{type:'integer'},jour:STR,ingredients:{type:'array',items:obj({nom:STR,quantite:STR})}})}});
const SCH_STEPS=obj({temps:STR,materiel:STR,etapes:{type:'array',items:obj({titre:STR,texte:STR})}});
let semBusy='',semErr='';
const semSave=()=>S.save('semaine',WK);
const semW=()=>{const w=S.load('semW','g');return['g','ge','e'].includes(w)?w:'g'};
function sinceD(d){return d?-daysTo(d):null}
function left(k){const l=WK[k].lot;return l?Math.max(0,Math.min(l.j,l.j-Math.max(0,sinceD(l.d))+(l.adj||0))):null}
const sessDay=()=>{const n=S.load('prepJour',0);return Number.isInteger(n)&&n>=0&&n<7?n:0};
const toSess=()=>SL.daysTo(sessDay(),new Date().getDay());
function prepDay(){const d=toSess();return d===0?'aujourd’hui':d===1?'demain':DAYN[sessDay()]}
const semDue=()=>KS.filter(k=>SL.lotDue(left(k),toSess()));
const semMiss=k=>(WK[k].next?WK[k].next.ing:[]).filter(g=>!BASICS.includes(norm(g.n))&&FL.decide(g.n,[g.q],findStock(g.n),!!ML.spiceId(g.n)).st==='buy'&&!onList(g.n));
const lotName=k=>left(k)?WK[k].lot.titre:'';
function routCtx(){const none=KS.filter(k=>!left(k)).map(k=>SEM[k].un);return `PETITS-DÉJ ET GOÛTERS PRÉPARÉS D'AVANCE CHAQUE SEMAINE (ne pas les remplacer) : ${KS.map(k=>`${SEM[k].un} = ${lotName(k)?lotName(k)+' ('+left(k)+' jours prêts)':'rien de prêt'}`).join(' ; ')}. Les ingrédients réservés à la prochaine préparation sont signalés dans le stock.\n${none.length?`Un ${none.join(' ou ')} demandé doit être rapide (moins de 10 min) : glucides, protéines et fruit.\n`:''}`}
// ---------- ROUTINE FIXE : liste 2 jours avant, courses le même jour chaque semaine, préparation le jour de la séance.
const shopDay=()=>{const n=S.load('coursesJour',6);return Number.isInteger(n)&&n>=0&&n<7?n:6};
const toShop=()=>SL.daysTo(shopDay(),new Date().getDay()),inShop=()=>toShop()<=2;
const shopTxt=()=>{const d=toShop();return d===0?'aujourd’hui':d===1?'demain':DAYN[shopDay()]};
const listDone=()=>S.load('listeLe','')>=dkey(shift(toShop()-2));
const semTodo=()=>semDue().filter(k=>!WK[k].next);
function weekCard(){if(!inShop())return'';const todo=semTodo(),done=listDone(),n=courses.filter(c=>!c.done).length,ver=stock.filter(s=>s.lvl==='unk'&&!ML.isSpice(s)).length,st=(ok,t)=>`<li${ok?' class="ok"':''}>${ok?'✓ ':''}${t}</li>`;
 if(done&&!todo.length)return n?`<div class="alert ready"><b>Courses ${esc(shopTxt())} : liste prête</b>${n} article${n>1?'s':''} à acheter.<br><button type="button" class="btn" data-go="prep">Voir ma liste</button></div>`:'';
 return `<div class="alert shop"><b>Courses ${esc(shopTxt())} : prépare ta semaine</b><ol class="wk">${st(false,`Regarde ton stock${ver?` (${ver} à vérifier)`:''}`)}${st(!todo.length,'Choisis petits-déj et goûters')}${st(done,'Prépare la liste')}</ol><button type="button" class="btn" ${todo.length?'data-sem>Voir les choix':'data-go="prep">Préparer ma liste'}</button></div>`}
// Alertes de l'accueil : choisir avant les courses, puis préparer le jour de la séance.
function semCards(){const d=toSess(),due=semDue(),todo=inShop()?[]:due.filter(k=>!WK[k].next&&d<=1);let h='';
 if(todo.length)h+=`<div class="alert shop"><b>Choisis tes ${esc(todo.map(k=>SEM[k].p.toLowerCase()).join(' et '))} de la semaine</b>Préparation ${esc(prepDay())}. Choisis avant les courses, pour tout acheter en une fois.<br><button type="button" class="btn" data-sem>Voir les choix</button></div>`;
 for(const k of KS){const x=WK[k].next;if(!x)continue;const m=semMiss(k);
  if(m.length)h+=`<div class="alert shop"><b>${SEM[k].p} : ${esc(x.titre)}</b>Il manque ${esc(m.slice(0,6).map(g=>g.n).join(', '))}${m.length>6?'…':''}.<br><button type="button" class="btn" data-semb="${k}">Ajouter aux courses</button></div>`;
  else if(d===0)h+=`<div class="alert ready"><b>C’est le jour : ${esc(x.titre)}</b>${SEM[k].p} pour ${SEMJ} jours.<br><button type="button" class="btn acc" data-sem>Préparer</button></div>`}
 return h}
function routAlerts(){let h=semCards();const out=KS.filter(k=>left(k)>0&&(WK[k].lot.j>SEMJ||sinceD(WK[k].lot.d)>=3));if(new Date().getHours()>=19&&out.length)h+=`<div class="alert info"><b>Avant de dormir</b>Sors du congélateur pour demain : ${esc(out.map(k=>WK[k].lot.titre).join(', '))}.</div>`;return h}
document.addEventListener('click',e=>{if(!e.target.closest)return;if(e.target.closest('[data-sem]')){location.hash='prep';return}const b=e.target.closest('[data-semb]');if(b){const n=semBuy(b.dataset.semb,semMiss(b.dataset.semb));toast(n+' article(s) ajouté(s) aux courses');renderAll()}});
// Achats de la recette choisie. On retient ce qui a été ajouté, pour pouvoir le retirer si tu changes d'avis.
function semBuy(k,ing){const x=WK[k].next,skip=[],before=new Map(courses.map(c=>[c.id,c.nb]));let n=0;
 WK[k].next=null;S.save('semaine',WK); // sa propre réserve ne doit pas compter contre elle
 for(const g of ing)if(!BASICS.includes(norm(g.n))&&!pendingHas(g.n)&&needCourse(g.n,[g.q],null,{src:'routine',skip,pour:SEM[k].un}))n++;
 x.add=[...(x.add||[]),...courses.flatMap(c=>!before.has(c.id)?[{id:c.id,v:c.nb,neuf:true}]:c.nb!=null&&c.nb!==before.get(c.id)?[{id:c.id,v:c.nb-before.get(c.id)}]:[])];
 WK[k].next=x;semSave();if(skip.length)S.save('cskip',[...S.load('cskip',[]),...skip].slice(0,60));return n}
function semDrop(k){const x=WK[k].next;if(!x)return;for(const a of x.add||[]){const c=courses.find(y=>y.id===a.id&&!y.done);if(!c)continue;const v=c.nb!=null&&a.v!=null?c.nb-a.v:0;if(v>0)putCourse({...c,nb:v,nr:Math.max(0,(c.nr||0)-a.v),qty:FL.packText(c.n,v,c.u,!!ML.spiceId(c.n))});else if(a.neuf||c.nb!=null)delCourses([c.id])}WK[k].next=null;semSave()}
async function semAsk(k){if(semBusy)return;if(!apiKey()){semErr='Ajoute d’abord ta clé API Claude dans Réglages.';return renderPrep()}semBusy=k;semErr='';renderPrep();
 const w=semW(),np=w==='ge'?2:1,p=PF(),old=[...(WK.hist||[]),...KS.map(x=>WK[x].lot&&WK[x].lot.titre),...(WK[k].props||[]).map(x=>x.titre)].filter(Boolean),other=WK[k==='pdj'?'gouter':'pdj'].next;
 const prompt=`Tu es le cuisinier de Food Lab, l'assistant cuisine d'un foyer en France. Réponds en français.
DEMANDE : propose exactement 3 choix de ${k==='pdj'?'PETITS-DÉJEUNERS':'GOÛTERS'} à préparer en UNE séance (${prepDay()}) pour toute la semaine : ${SEMJ} jours, pour ${PORT()[w].replace(/ \(.*/,'')}, soit ${SEMJ*np} portions. Un choix = la même recette toute la semaine.
Les 3 choix sont très différents entre eux : 1 proche de leurs goûts, 1 nouveau, 1 qui utilise surtout le stock.
${k==='pdj'?'PETIT-DÉJEUNER : gourmand et nourrissant (glucides, protéines, fruit), sucré ou salé, moins de 5 minutes le matin.':'GOÛTER : facile à emporter, sucré ou sucré-salé, donne de l\'énergie avant le sport, rien à préparer le jour même.'}
CONTRAINTES : tout doit se garder ${SEMJ} jours (3 jours au frigo, le reste au congélateur), séance de 2 h maximum, matériel : mini-four, plaques, poêle, gaufrier, blender.
PROFILS : ${p.gouts||'non précisés'}
${likeCtx(w)}SPORT DE LA SEMAINE :\n${nextDays(SEMJ).join('\n')}
STOCK LIBRE (à utiliser d'abord, en recopiant EXACTEMENT ces noms) :\n${stockTxt()}
${spiceCtx()}
${other?'DÉJÀ CHOISI CETTE SEMAINE À CÔTÉ : '+other.titre+'.\n':''}DÉJÀ MANGÉS OU DÉJÀ PROPOSÉS, à ne pas reprendre : ${old.join(' ; ')||'aucun'}.
« ingredients » : TOUS les ingrédients avec le total pour les ${SEMJ*np} portions (sauf sel, poivre, eau). « jour » : quoi faire le jour même, une phrase. Aucun calcul de calories.
Réponds uniquement en JSON : {"choix":[{"titre":"…","pourquoi":"une phrase","temps_min":90,"jour":"…","ingredients":[{"nom":"…","quantite":"560 g"}]}]}`;
 try{const r=await ask(prompt,SCH_SEM),l=(r&&Array.isArray(r.choix)?r.choix:[]).filter(x=>x&&x.titre&&Array.isArray(x.ingredients)&&x.ingredients.length).slice(0,3).map(x=>({titre:String(x.titre).slice(0,120),pourquoi:String(x.pourquoi||''),min:x.temps_min|0,jour:String(x.jour||''),w,ing:x.ingredients.filter(g=>g&&g.nom).map(g=>({n:String(g.nom).slice(0,80),q:String(g.quantite||'').slice(0,60)}))}));
  if(l.length){WK[k].props=l;semSave()}else semErr='Pas de proposition reçue, réessaie.'}catch(e){semErr=errText(e)}
 semBusy='';renderPrep()}
function semPick(k,i){const x=WK[k].props&&WK[k].props[i];if(!x)return;WK[k].next={...x,done:[],steps:null,run:false};WK[k].props=null;const n=semBuy(k,x.ing);log(`${SEM[k].p} de la semaine : ${x.titre}`);toast(n?`Choisi : ${n} article(s) ajouté(s) aux courses`:'Choisi : tu as déjà tout');renderAll()}
async function semRun(k){const x=WK[k].next;if(!x||semBusy)return;if(!x.steps){if(!apiKey()){semErr='Ajoute d’abord ta clé API Claude dans Réglages.';return renderPrep()}semBusy=k;semErr='';renderPrep();const np=x.w==='ge'?2:1;
  try{const r=await ask(`Tu es le cuisinier de Food Lab. Réponds en français.
Écris la séance de préparation de : « ${x.titre} », ${SEMJ*np} portions pour ${SEMJ} jours. Le jour même : ${x.jour}
INGRÉDIENTS (total, n'en ajoute aucun autre) : ${x.ing.map(g=>g.n+' '+g.q).join(', ')}, sel, poivre, eau.
MATÉRIEL : mini-four, plaques, poêle, gaufrier, blender.
4 à 7 étapes dans l'ordre le plus rapide, avec quantités, températures, durées et signes de cuisson. La dernière étape : refroidir vite, mettre au froid dans les 2 h, portions des 3 premiers jours au frigo, les autres au congélateur avec la date.
Réponds uniquement en JSON : {"temps":"1 h 30","materiel":"…","etapes":[{"titre":"…","texte":"…"}]}`,SCH_STEPS);if(!r||!Array.isArray(r.etapes)||!r.etapes.length)throw{};x.steps={temps:String(r.temps||''),mat:String(r.materiel||''),et:r.etapes.map(s=>[String(s.titre||''),String(s.texte||'')])}}
  catch(e){semErr=errText(e);semBusy='';return renderPrep()}semBusy=''}
 x.run=true;semSave();renderPrep()}
function semDone(k){const x=WK[k].next;if(!x)return;const rows=useRows(x.ing.map(g=>({n:g.n,q:g.q})),true);WK[k].lot={titre:x.titre,jour:x.jour,d:today(),j:SEMJ,adj:0};WK.hist=[x.titre,...(WK.hist||[])].slice(0,10);WK[k].next=null;semSave();log(`Lot préparé : ${x.titre}`);U={k:'sem',titre:x.titre,portions:SEMJ+' jours',rows};toast('Bravo, ta semaine est prête !');renderAll();scrollTo(0,0)}
async function semUsed(){const u=U;u.busy=true;renderPrep();const{prev,ch}=await takeStock(u);U=null;renderAll();toast(`Stock mis à jour : ${ch.length} produit(s)`,()=>{for(const p of prev)putStock(p);log('Mise à jour du stock annulée')})}
function renderProg(){const el=$('prog'),k=KS.includes(G.meal)?G.meal:null,l=k&&left(k);if(!k){el.innerHTML='';return}
 el.innerHTML=l?`<div class="prog"><b>Déjà prêt : ${esc(WK[k].lot.titre)}</b> <span class="q">· encore ${l} jour${l>1?'s':''}</span><div class="note">${esc(WK[k].lot.jour)}</div><div class="note">Le bouton ci-dessous propose autre chose si tu veux changer.</div></div>`:`<div class="prog"><b>Pas de ${SEM[k].un} prêt</b><div class="note">Le bouton te propose une idée rapide en attendant ta préparation (${esc(prepDay())}).</div></div>`}
function renderRout(){const need=semTodo().filter(()=>inShop()||toSess()<=1);$('rout').innerHTML=(need.length?`<div class="alert shop"><b>Avant de faire ta liste</b>Choisis tes ${esc(need.map(k=>SEM[k].p.toLowerCase()).join(' et '))} de la semaine : leurs ingrédients s’ajouteront ici.<br><button type="button" class="btn" data-sem>Voir les choix</button></div>`:'')+`<a class="btn spl" href="#prep" style="margin-bottom:12px"><span><b>Petits-déj et goûters</b><small>${KS.map(k=>`${SEM[k].p} : ${WK[k].next?'choisis':left(k)?'encore '+left(k)+' j':'à choisir'}`).join(' · ')}</small></span><span aria-hidden="true">›</span></a>`}
const semBuyN=x=>x.ing.filter(g=>!BASICS.includes(norm(g.n))).filter(g=>{const s=findStock(g.n);return FL.decide(g.n,[g.q],s?avail(s):null,!!ML.spiceId(g.n)).st==='buy'}).map(g=>g.n);
function semBox(k){const l=left(k),x=WK[k].next,pr=WK[k].props,ingL=y=>`<details class="paste"><summary>Ingrédients pour la semaine</summary><ul>${y.ing.map(g=>`<li>${esc(g.n)} : ${esc(g.q)}</li>`).join('')}</ul></details>`;
 let h=`<h2>${SEM[k].p}</h2>`;
 if(l)h+=`<div class="ci"><span class="nm">${esc(WK[k].lot.titre)}<small>En ce moment · encore ${l} jour${l>1?'s':''}</small></span><button type="button" class="btn gh" data-sadj="-1" data-k="${k}" aria-label="Un jour de moins">−1</button><button type="button" class="btn gh" data-sadj="1" data-k="${k}" aria-label="Un jour de plus">+1</button></div>`;
 if(semBusy===k)return h+`<p class="wait">${x?'J’écris les étapes…':'Je cherche 3 idées pour ta semaine…'}</p>`;
 if(x){h+=`<div class="card"><h3 style="margin:0 0 4px">${esc(x.titre)}</h3><p class="note" style="margin-top:0">À préparer ${esc(prepDay())} · ${SEMJ} jours${x.steps&&x.steps.temps?' · '+esc(x.steps.temps):x.min?' · environ '+x.min+' min':''}. Ses ingrédients sont réservés.</p>${ingL(x)}`;
  if(x.run&&x.steps)h+=(x.steps.mat?`<p class="note">Matériel : ${esc(x.steps.mat)}</p>`:'')+x.steps.et.map((s,i)=>`<div class="ci step${x.done.includes(i)?' done':''}"><input type="checkbox" id="st-${k}${i}" data-st="${i}" data-k="${k}" ${x.done.includes(i)?'checked':''}><label class="nm" for="st-${k}${i}">${i+1}. ${esc(s[0])}<small>${esc(s[1])}</small></label></div>`).join('')+`<div class="row2"><button type="button" class="btn acc" data-sfin="${k}" ${x.done.length<x.steps.et.length?'disabled':''}>C’est prêt pour la semaine</button></div>`;
  else h+=`<div class="row2"><button type="button" class="btn acc" data-srun="${k}">Lancer la préparation</button><button type="button" class="btn gh" data-schg="${k}">Changer de choix</button></div>`;
  return h+'</div>'}
 if(pr)return h+pr.map((y,i)=>{const m=semBuyN(y),bad=y.ing.filter(g=>refusedBy(g.n,semW()).length).map(g=>g.n);return `<button type="button" class="prop" data-spick="${i}" data-k="${k}"><h3>${esc(y.titre)}</h3><div class="meta">${y.min?y.min+' min de préparation · ':''}${m.length?m.length+' article'+(m.length>1?'s':'')+' à acheter':'tu as déjà tout'}</div><p>${esc(y.pourquoi)}</p>${m.length?`<div class="meta">À acheter : ${esc(m.slice(0,8).join(', '))}${m.length>8?'…':''}</div>`:''}${bad.length?`<div class="miss">Attention, ingrédient refusé : ${esc(bad.join(', '))}</div>`:''}</button>`}).join('')+`<button type="button" class="btn gh" data-sask="${k}">3 autres choix</button>`;
 return h+`<button type="button" class="btn acc" style="width:100%" data-sask="${k}">Voir 3 choix</button>`}
function renderPrep(){const w=semW();$('v-prep').innerHTML=`<a class="btn gh back" href="#courses">← Retour aux courses</a>${useForm('sem')}<p class="note" style="margin-top:0">1. Tu choisis avant les courses. 2. J’ajoute ce qui manque à ta liste. 3. Tu prépares tout le jour de ta séance.</p>${semErr?`<div class="alert info">${esc(semErr)}</div>`:''}
 <div class="two"><label class="note" for="sessD" style="margin:0">Jour de ma séance<select id="sessD" style="margin-top:4px">${[1,2,3,4,5,6,0].map(n=>`<option value="${n}"${n===sessDay()?' selected':''}>${DAYN[n]}</option>`).join('')}</select></label><label class="note" for="semQ" style="margin:0">Pour qui<select id="semQ" style="margin-top:4px">${Object.entries(WHO()).map(([v,t])=>`<option value="${v}"${v===w?' selected':''}>${esc(t.replace(' (1 pers.)',''))}</option>`).join('')}</select></label></div>${KS.map(semBox).join('')}`}
$('v-prep').addEventListener('change',e=>{const t=e.target;if(t.id==='sessD'){S.save('prepJour',+t.value);log('Séance petits-déj et goûters : '+DAYN[+t.value]);renderAll()}else if(t.id==='semQ'){S.save('semW',t.value);renderPrep()}
 else if(t.dataset.st!=null){const x=WK[t.dataset.k].next,i=+t.dataset.st;if(!x)return;x.done=t.checked?[...new Set([...x.done,i])]:x.done.filter(y=>y!==i);semSave();renderPrep()}});
$('v-prep').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.sask)semAsk(d.sask);else if(d.spick!=null)semPick(d.k,+d.spick);else if(d.srun)semRun(d.srun);else if(d.sfin)semDone(d.sfin);
 else if(d.schg){semDrop(d.schg);toast('Choix annulé, ses courses sont retirées');renderAll()}
 else if(d.sadj){const l=WK[d.k].lot;if(l){l.adj=(l.adj||0)+ +d.sadj;semSave();renderAll()}}});
{let ch=0;courses=courses.map(c=>{const sf=storeFor(c.n);if(sf&&(c.mag!==sf.mag||c.tip!==sf.tip)){ch++;return{...c,mag:sf.mag,tip:sf.tip}}return c});if(ch)S.save('courses',courses);consolidate()}
// ---------- ROUTING & INIT
const VIEWS=['cuisiner','stock','courses','reglages','prep','epices','maison'];
function route(){const v=VIEWS.includes(location.hash.slice(1))?location.hash.slice(1):'cuisiner';$('ttl').textContent=TITLES[v]||'Food Lab';VIEWS.forEach(x=>{$('v-'+x).hidden=x!==v;const t=$('t-'+x);if(t)t.setAttribute('aria-current',x===v||(v==='prep'&&x==='courses')||((v==='epices'||v==='maison')&&x==='stock')?'page':'false')});renderAll();if(v==='prep'||v==='epices'||v==='maison')scrollTo(0,0)}
addEventListener('hashchange',route);
let pending=false;
function renderAll(){if(location.hash==='#prep')renderPrep();if(location.hash==='#epices'&&!spTyping())renderEpices();const a=document.activeElement;if(!(a&&a.closest&&a.closest('#mzList')&&a.tagName==='INPUT'))renderMaison();if(a&&a.closest&&a.closest('.ed')&&/INPUT|SELECT/.test(a.tagName)){pending=true;return}pending=false;renderRout();renderCarnet();renderAlerts();renderGen();renderStock();renderCourses();renderSettings();{const n=stock.filter(s=>s.lvl!=='none'&&s.zone!=='congel'&&lim(s)&&daysTo(lim(s))<=0).length;$('t-stock').innerHTML='Stock'+(n?` <b>${n}</b>`:'')}}
document.addEventListener('focusout',()=>setTimeout(()=>{if(pending)renderAll()},0));
// Passage à la 2.5, une seule fois : rangement, dates estimées trop courtes des fruits et légumes, liste de courses déjà faite.
if(!S.load('v25',0)){let mv=0,dt=0;stock=stock.map(s=>{let x=s;const z=!ML.isSpice(s)&&s.zone!=='congel'&&FL.sure(s.n)?FL.zoneOf(s.n):null;if(z&&z!=='congel'&&z!==s.zone){x={...x,zone:s.o&&z==='plac'&&FL.cold(s.n)?'frigo':z};if(x.zone!==s.zone)mv++}
  const kd=s.note==='date estimée'&&s.d&&s.upd?FL.keepDays(s.n):0;if(kd){const d=new Date(s.upd);d.setDate(d.getDate()+kd);if(dkey(d)>s.d){x={...x,d:dkey(d)};dt++}}return x});
 let rm=0;courses=courses.flatMap(c=>{if(c.done||c.nb!=null||!['plan','routine'].includes(c.src)||MZ.match(c.n,maison)||!c.qty)return[c];const s=findStock(c.n),x=FL.decide(c.n,c.qty.replace(/\(.*?\)/g,'').split('+'),c.src==='plan'&&s&&reserved(s)?null:s,!!ML.spiceId(c.n));if(x.st!=='buy'){rm++;return[]}return[{...c,qty:x.qty,...(x.nb!=null?{nb:x.nb,u:x.u,...(c.src==='plan'?{}:{nr:x.nb})}:{})}]});
 courses=courses.filter(c=>c.done||c.src!=='routine'); // petits-déj programmés d'avant : remplacés par les 3 choix
 if(mv||dt)S.save('stock',stock);S.save('courses',courses);S.save('v25',1);semSave();if(mv)log(`Rangement automatique : ${mv} produit(s) déplacé(s)`);if(rm)log(`Courses : ${rm} article(s) déjà chez toi retiré(s)`)}
syncAct();mzDay();
const UI=S.load('ui',{});if(UI.G&&UI.day===today())G={...G,props:UI.G.props||null,detail:UI.G.detail||null,busy:false};
addEventListener('pagehide',()=>S.save('ui',{day:today(),G:{meal:G.meal,props:G.props,detail:G.detail&&G.detail.r&&!G.cooked?G.detail:null}}));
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
$('expBtn').addEventListener('click',async()=>{const t=JSON.stringify({app:'foodlab',v:1,t:now(),stock,courses,repas,jours:days,plan,planning,semaine:WK,pending:orders,prepJour:sessDay(),coursesJour:shopDay(),maison,profil:PF(),mags:mags(),menus});try{await navigator.clipboard.writeText(t);toast('Sauvegarde copiée : colle-la dans Food Lab (Claude) ou dans une note')}catch(e){$('impTxt').value=t;$('impTxt').select();toast('Sélectionné : copie-le manuellement')}});
// Code d'infos personnelles : gardé sur ce téléphone, sans toucher au stock.
function setProfil(d){let ok=false;const p=d.profil;if(p&&typeof p==='object'&&!Array.isArray(p)){const avis={};for(const [k,v] of Object.entries(p.avis&&typeof p.avis==='object'?p.avis:{}))if(R.some(r=>r[0]===k)&&typeof v==='string')avis[k]=v.slice(0,300);const t=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';S.save('profil',{a:t(p.a,30),b:t(p.b,30),sport:t(p.sport,60),gouts:t(p.gouts,2000),...Object.fromEntries(LK.map(k=>[k,t(p[k],1000)]).filter(x=>x[1])),avis});ok=true}
 if(typeof d.mags==='string'&&d.mags.trim()){S.save('mags',d.mags.trim().slice(0,3000));ok=true}
 if(p&&d.planning&&typeof d.planning==='object'){const pl={};for(const [k,v] of Object.entries(d.planning))if(/^[0-6]$/.test(k)&&v&&ACTS.some(a=>a[0]===v.act)&&/^(\d{2}:\d{2})?$/.test(v.h||''))pl[k]={act:v.act,h:v.h||''};if(Object.keys(pl).length){planning=pl;S.save('planning',planning)}}return ok}
$('impBtn').addEventListener('click',()=>{let d;try{d=JSON.parse($('impTxt').value.trim())}catch(e){return toast('Texte non reconnu : colle le code complet')}
  const mz=!Array.isArray(d)&&d&&Array.isArray(d.maison)?mzImport(d.maison):0;
  if(mz&&!d.stock&&!d.profil){$('impTxt').value='';log(`Import : ${mz} produit(s) de la maison réglé(s)`);toast(mz+' réglage(s) de la maison enregistré(s)');location.hash='maison';renderAll();return}
  const pf=!Array.isArray(d)&&d&&setProfil(d);if(pf&&!d.stock){$('impTxt').value='';log('Import : infos personnelles');toast('Prénoms, goûts et magasins enregistrés');renderAll();renderSettings();return}
 const arr=Array.isArray(d)?d:d&&d.stock;if(!Array.isArray(arr)||!arr.every(s=>s&&typeof s.n==='string'&&typeof s.zone==='string'))return toast('Code non reconnu');
 const clean=s=>({id:String(s.id||slug(s.n)),n:String(s.n).slice(0,80),zone:ZN[s.zone]?s.zone:'plac',lvl:LV[s.lvl]?s.lvl:'unk',qty:String(s.qty||'').slice(0,60),d:/^\d{4}-\d{2}-\d{2}$/.test(s.d||'')?s.d:'',p:!!s.p,note:String(s.note||'').slice(0,120),...(typeof s.r==='boolean'?{r:s.r}:{}),...(/^\d{4}-\d{2}-\d{2}$/.test(s.o||'')?{o:s.o,...(s.od>0?{od:+s.od}:{})}:{}),...(/^\d{4}-\d{2}-\d{2}$/.test(s.x||'')?{x:s.x}:{}),...(s.rs===true?{rs:true,pl:String(s.pl||s.n).slice(0,80)}:{}),...(s.zm===true?{zm:true}:{}),...(typeof s.ep==='boolean'?{ep:s.ep}:{}),...(s.na===true&&s.lvl==='none'?{na:true}:{}),upd:s.upd||now()});
 stock=arr.map(clean);S.save('stock',stock);
 if(Array.isArray(d.courses)){courses=d.courses.filter(c=>c&&typeof c.n==='string').map(c=>({id:String(c.id||slug(c.n)+Date.now()),n:String(c.n).slice(0,80),qty:String(c.qty||''),ray:String(c.ray||guessRay(c.n)),done:!!c.done,...(typeof c.nb==='number'&&['g','ml','u'].includes(c.u)?{nb:c.nb,u:c.u,...(c.nr>0?{nr:+c.nr}:{})}:{}),...(c.src==='plan'||c.src==='routine'?{src:c.src}:{})}));S.save('courses',courses)}
 if(Array.isArray(d.repas)){repas=d.repas.filter(x=>x&&typeof x.titre==='string').map(x=>({...x,note:ML.note(x.note),note2:ML.note(x.note2)}));saveMeals()}
 if(Number.isInteger(d.coursesJour))S.save('coursesJour',d.coursesJour);
 if(d.semaine){WK=semClean(d.semaine);semSave()}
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
// Produit racheté : rangé selon son nom (sauf choix à la main), et ajouté à ce qu'il restait.
const newZone=(n,z,s)=>s&&(s.zm||s.lvl!=='none')?s.zone:z==='congel'?z:FL.zoneOf(n)||z||(s&&s.zone)||'plac';
function addQty(s,q){const a=s&&s.lvl!=='none'&&SL.amount(s),b=q&&SL.qty(q);return a&&b&&a.u===b.u?SL.fmt(a.v+b.v,a.u):q}
function applyTicket(){
 const its=T.items.filter(a=>a.on);
 if(T.type==='commande'){const ids=[];for(const a of its){const c=courses.find(c=>!c.done&&norm(c.n)===norm(a.nom));if(c)ids.push(c.id)}if(ids.length)delCourses(ids);
  orders.push({id:'o'+Date.now().toString(36),mag:T.mag||'Drive',when:T.when||'',items:its.map(a=>({nom:a.nom,quantite:a.quantite,zone:a.zone,stock_id:a.stock_id,conservation_jours:a.conservation_jours}))});S.save('pending',orders);
  log(`Commande ${T.mag||''} enregistrée (${its.length} article(s), retrait ${T.when?stamp(T.when):'à confirmer'})`);toast(`Commande enregistrée : le stock sera mis à jour quand tu l’auras récupérée`);T={busy:false,err:'',items:null,mag:''};renderAll();renderTicket();return}
 stockIn(its,'Ticket'+(T.mag?' '+T.mag:''));T={busy:false,err:'',items:null,mag:''};renderAll();renderTicket();
}
function stockIn(its,label){let up=0,nw=0,bought=[];
  for(const a of its){if(MZ.match(a.nom,maison)){const m=mzBuy(a.nom,a.quantite,true);up++;const c=courses.find(c=>!c.done&&(MZ.match(c.n,maison)||{}).id===m.id);if(c)bought.push(c.id);continue}const s=(a.stock_id&&stock.find(x=>x.id===a.stock_id))||findStock(a.nom);let d='';const kd=a.zone==='congel'?0:FL.keepDays(a.nom)||a.conservation_jours;if(kd>0)d=dkey(shift(kd));
  if(s){putStock({...fresh(s),zone:newZone(a.nom,a.zone,s),lvl:'ok',qty:addQty(s,a.quantite)||s.qty,d:d||s.d,note:s.note});up++}else{let id=slug(a.nom);if(stock.some(x=>x.id===id))id+='-'+Date.now().toString(36);putStock({id,n:a.nom,zone:newZone(a.nom,a.zone),lvl:'ok',qty:a.quantite||'',d,p:false,note:d?'date estimée':''});nw++}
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

function renderProfil(){const p=PF(),nn=NM();$('lkA').textContent=nn.a;$('lkB').textContent=nn.b;for(const [id,k] of [['pfA','a'],['pfB','b'],['pfS','sport'],['pfG','gouts'],...LK.map(k=>['pf-'+k,k])])if(document.activeElement!==$(id))$(id).value=S.load('profil',{})?.[k]||'';const n=Object.keys(p.avis).length;$('pfN').textContent=n?`${n} avis sur les recettes gardés sur ce téléphone.`:'Aucun avis de recette enregistré.'}
$('pfSave').addEventListener('click',()=>{setProfil({profil:{a:$('pfA').value,b:$('pfB').value,sport:$('pfS').value,gouts:$('pfG').value,...Object.fromEntries(LK.map(k=>[k,$('pf-'+k).value])),avis:PF().avis}});toast('Infos enregistrées sur ce téléphone');renderAll()});
$('magSave').addEventListener('click',()=>{const v=$('magTxt').value.trim();S.save('mags',v||DEFMAGS);toast('Magasins enregistrés');renderAll()});
$('magReset').addEventListener('click',()=>{S.save('mags',DEFMAGS);$('magTxt').value=DEFMAGS;toast('Liste par défaut remise')});
