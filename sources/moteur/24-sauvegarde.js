/* TAMBOUR·5 — moteur · Sauvegarde : JSON, localStorage.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ SAUVEGARDE ============================ */
const KEY='tambour5.v1';
function toJSON(savedAt){bankFix();const o={format:'tambour5',version:1,bpm:S.bpm,quant:S.quant,kit:S.kit,pat:S.pat,midi:S.midi,bank:S.bank,slot:S.slot,bankNew:S.bankNew|0,bankKit:S.bankKit===0?0:1,launch:S.launch==null?2:S.launch,djfx:S.djfx||null,pfxl:PFX.slot.slice(),lay:S.lay||null,act:S.act||null,fcurve:S.fcurve==null?0:S.fcurve,repetition:(typeof TB_REPETITION!=='undefined'?TB_REPETITION.exporter():null),dj:{xf:DJ.xf,cut:DJ.cut,curve:DJ.curve,ham:DJ.ham}};if(savedAt)o.savedAt=savedAt;return JSON.stringify(o);}
function load(str){const j=typeof str=='string'?JSON.parse(str):str;if(!j||!j.kit||!j.pat)throw new Error('Fichier invalide');
 // [BUNDLE] un projet qui contient un son interdit par le rôle est refusé EN ENTIER, avant toute mutation de l'état.
 if(SONS_ROLE&&Array.isArray(j.kit.v)){const mauvais=[];j.kit.v.forEach((kv,i)=>{if(kv&&!sonPermis(kv.type))mauvais.push('T'+(i+1)+' : '+kv.type);});
  if(mauvais.length)throw new Error('projet incompatible avec ce rôle ('+mauvais.join(', ')+')');}
 S.bpm=j.bpm||120;S.quant=j.quant||0;S.kit=fixKit(j.kit);S.pat=j.pat;S.bank=j.bank||null;S.slot=j.slot==null?-1:j.slot;S.bankNew=j.bankNew|0;S.bankKit=j.bankKit===0?0:1;S.launch=j.launch==null?2:j.launch|0;S.lay=Array.isArray(j.lay)?j.lay:null;S.act=Array.isArray(j.act)?j.act:null;S.fcurve=j.fcurve==null?0:clamp(+j.fcurve||0,0,1);if(LIVE)actApply();if(Array.isArray(j.djfx)&&j.djfx.length===16){S.djfx=j.djfx;DJFX.slot=j.djfx.slice();}
 if(j.dj&&typeof j.dj==='object'){if(isFinite(+j.dj.xf))DJ.xf=clamp(+j.dj.xf);if(isFinite(+j.dj.cut)){DJ.cut=Math.max(0,Math.min(1,+j.dj.cut));DJ.curve=DJ.cut>0?1:0;}if(j.dj.curve!=null)DJ.curve=j.dj.curve?1:0;if(j.dj.ham!=null)DJ.ham=j.dj.ham?1:0;djXf();}
 // [CHOIX] l'affectation des 16 barres d'effets de jeu (ROLL compris) suit le projet ; un ancien projet repart à l'ordre par défaut
 PFX.slot=pfxSlotFix(Array.isArray(j.pfxl)?j.pfxl:null);
 bankFix();
 // [MÉMOIRE] un song importé peut viser un emplacement inexistant ou contenir un slot corrompu :
 // on borne S.slot et on retire les emplacements invalides plutôt que de laisser un état intermédiaire.
 const corr=[];const si=Number.isFinite(+S.slot)?Math.trunc(+S.slot):-1,sok=clamp(si,-1,63);
 if(sok!==S.slot){corr.push('slot '+S.slot+' → '+sok);S.slot=sok;}
 for(let k=0;k<64;k++){const e=S.bank[k];if(e!=null&&(typeof e!=='object'||!Array.isArray(e.t))){corr.push('séquence '+(k+1)+' invalide retirée');S.bank[k]=null;}}
 if(corr.length&&typeof console!=='undefined')console.warn('[TAMBOUR] chargement corrigé : '+corr.join(', '));
 pend=-1;if(j.midi)S.midi=Object.assign(S.midi,j.midi);if(typeof TB_REPETITION!=='undefined')TB_REPETITION.importer(j.repetition);pushAllParams();applyParams();commit();}
// [NOUVEAU PROJET VIDE] remet tous les réglages de piste, les effets globaux, les sons et les séquences à zéro.
// Les bibliothèques (SONS, KITS, PATTERNS, SONGS) restent en place ; ↶ ramène le projet d'avant.
function projetVide(){
 const p={format:'tambour5',version:1,bpm:120,quant:0,kit:defKit(),pat:newPat(),
  midi:{mode:0,target:4,drumCh:10,pbr:2,vcurve:1,zone:1,zb:36},
  bank:null,slot:-1,bankNew:0,bankKit:1,launch:2,djfx:[0,4,2,3,14,13,5,10,1,6,7,8,9,15,11,12],
  pfxl:Array.from({length:16},(_,k)=>k),lay:null,act:null,fcurve:0,repetition:null,
  dj:{xf:.5,cut:1,curve:1,ham:0}};
 if(SONS_ROLE&&Array.isArray(p.kit.v))p.kit.v.forEach((kv,i)=>{if(!kv||sonPermis(kv.type))return;
  const t=Array.isArray(KIT_ROLE)&&sonPermis(KIT_ROLE[i])?KIT_ROLE[i]:SONS_ROLE[0];p.kit.v[i]=voixDeDepartRole(i,t);});
 load(p);
 PFX.on.fill(0);PFX.x.fill(.5);
 if(typeof DJFX!=='undefined'){DJFX.on.fill(0);DJFX.x.fill(.5);DJFX.hold=0;DJFX.slot=[0,4,2,3,14,13,5,10,1,6,7,8,9,15,11,12];}
 emit({type:'kit',v:-1});emit({type:'pfx',k:-1});emit({type:'djfx',k:-1});
 return true;
}
// [STOCKAGE] le projet est sauvé dans IndexedDB (store « projet ») : plus de limite de ~5 Mo du localStorage.
// Le localStorage reste écrit en secours (et lu pour reprendre les anciennes sauvegardes) ; les écritures
// IndexedDB sont regroupées : une seule copie en attente, la plus récente.
let saveWarnAt=0,projetDernier=null,projetEnCours=false;
function warnSave(msg){const n=Date.now();if(n-saveWarnAt<8000)return;saveWarnAt=n;emit({type:'saveerr',msg:msg||'ÉCHEC SAUVEGARDE — EXPORTEZ LE PROJET'});}
function queueProjet(txt,date){projetDernier={txt:txt,date:+date||Date.now()};if(projetEnCours)return;projetEnCours=true;
 (async()=>{while(projetDernier!=null){const p=projetDernier;projetDernier=null;try{await projetPut(p.txt,p.date);}catch(e){warnSave();}}projetEnCours=false;})();}
// La date enregistrée avec le projet permet de choisir, au lancement, la copie la plus récente entre IndexedDB
// (écriture asynchrone) et le stockage local (écriture synchrone) : une app tuée en pleine écriture ne perd plus l'édition.
function dateProjet(txt,repli){try{const d=+JSON.parse(txt).savedAt;if(isFinite(d)&&d>0)return d;}catch (e) { if (globalThis.journal && globalThis.journal.avertir) globalThis.journal.avertir('moteur-24-sauvegarde', e); }return +repli||0;}
let dernierSauve='';
function save(){let txt;const date=Date.now();try{txt=toJSON(date);}catch(e){warnSave('EXPORT IMPOSSIBLE : '+e.message);return false;}
 const contenu=txt.replace(/,"savedAt":\d+$/,'');
 if(contenu===dernierSauve)return true;   // rien n'a changé : pas d'écriture synchrone ni de copie IndexedDB
 const local=STORE.ecrireTexte(KEY,txt);
 if(typeof indexedDB==='undefined'){if(!local)warnSave();else dernierSauve=contenu;return local;}
 dernierSauve=contenu;queueProjet(txt,date);return true;}
async function restoreLocal(){let txt=null,date=0,migrer=false;
 try{const rec=await projetGetRec();if(rec&&typeof rec.txt==='string'){txt=rec.txt;date=dateProjet(txt,rec.date);}}catch (e) { if (globalThis.journal && globalThis.journal.avertir) globalThis.journal.avertir('moteur-24-sauvegarde', e); }
 const local=STORE.lireTexte(KEY);
 if(local){const ld=dateProjet(local,0);if(!txt||ld>date){txt=local;date=ld;migrer=true;}}
 if(!txt)return false;
 load(txt);if(migrer)try{queueProjet(txt,date||Date.now());}catch (e) { if (globalThis.journal && globalThis.journal.avertir) globalThis.journal.avertir('moteur-24-sauvegarde', e); }
 return true;}
