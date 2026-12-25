/* TAMBOUR·5 — moteur · Bibliothèque : KITS, PATTERNS et SONGS rangés par nom dans IndexedDB (bien plus grand que localStorage).
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 * Niveaux : KIT = les 8 sons · PATTERN = la séquence + son kit · SONG = le projet entier (64 séquences avec leurs sons).
 * Les boucles audio restent dans le magasin « boucles » (24-boucles.js). Export / import = un fichier JSON « tambour5-lib ».
 */
/* ============================ BIBLIOTHÈQUE ============================ */
const LIB_KINDS=['kit','pattern','song'];
// [BUNDLE] un kit/pattern de la bibliothèque ne doit jamais réintroduire un son hors du rôle.
function kitRoleOK(k){return !SONS_ROLE||!k||!Array.isArray(k.v)||k.v.every(kv=>!kv||sonPermis(kv.type));}
function libPut(kind,name,data,meta){if(!LIB_KINDS.includes(kind))return Promise.reject(new Error('Type inconnu'));name=String(name||'').trim().toUpperCase().slice(0,32);if(!name)return Promise.reject(new Error('Nom vide'));
 const rec={id:kind+'/'+name,kind,name,date:Date.now(),bpm:Math.round(S.bpm),data};if(meta&&meta.pistes!=null)rec.pistes=+meta.pistes;
 return idbTx('readwrite',st=>st.put(rec),'lib').then(()=>name);}
function libGet(kind,name){return idbTx('readonly',st=>st.get(kind+'/'+name),'lib');}
function libDel(kind,name){return idbTx('readwrite',st=>st.delete(kind+'/'+name),'lib');}
function libAll(){return idbTx('readonly',st=>st.getAll(),'lib').then(a=>a||[]);}
function libList(kind){return libAll().then(a=>a.filter(x=>x.kind!=='doc'&&(!kind||x.kind===kind)).map(x=>({kind:x.kind,name:x.name,date:x.date,bpm:x.bpm,pistes:x.pistes})).sort((a,b)=>a.name<b.name?-1:1));}
// [COPIE COMPLÈTE] un PATTERN de la bibliothèque emporte tout l'état en cours qui le définit : séquence, sons et effets,
// tempo, quantification, couches, pistes actives, lancement des patterns et affectation des effets DJ / de jeu.
// Les 64 emplacements de séquences, le numéro d'emplacement, les modes « nouvelle séquence / les sons suivent » et les
// réglages MIDI sont des réglages du projet, pas du pattern : ils restent en place. Les anciens PATTERNS (pat, kit, bpm)
// restent lisibles : seuls les champs présents dans leur fichier sont rappelés.
function patMetaCopy(){return{
 bpm:S.bpm,quant:S.quant,launch:S.launch==null?2:S.launch,
 djfx:Array.isArray(S.djfx)?S.djfx.slice():null,pfxl:PFX.slot.slice(),
 lay:Array.isArray(S.lay)?clone(S.lay):null,act:Array.isArray(S.act)?S.act.slice():null,dj:{xf:DJ.xf,cut:DJ.cut,curve:DJ.curve,ham:DJ.ham}};}
function patMetaApply(m){
 if(!m||typeof m!=='object')return false;
 if(m.bpm!=null&&isFinite(+m.bpm))S.bpm=clamp(+m.bpm,20,420);
 if(m.quant!=null)S.quant=m.quant|0;
 if(m.launch!=null){S.launch=clamp(m.launch|0,0,5);emit({type:'dj'});}
 if('djfx' in m&&Array.isArray(m.djfx)&&m.djfx.length===16){S.djfx=m.djfx.slice();DJFX.slot=S.djfx.slice();emit({type:'djfx',k:-1});}
 if(Array.isArray(m.pfxl)){PFX.slot=pfxSlotFix(m.pfxl);emit({type:'pfx',k:-1});}
 if('lay' in m){S.lay=Array.isArray(m.lay)?clone(m.lay):null;if(Array.isArray(S.lay)){layFix();S.lay.forEach(layRowFix);}}
 if('act' in m)S.act=Array.isArray(m.act)&&m.act.length===NV?m.act.map(x=>x?1:0):null;
 if(m.dj&&typeof m.dj==='object'){if(isFinite(+m.dj.xf))DJ.xf=clamp(+m.dj.xf);if(isFinite(+m.dj.cut)){DJ.cut=Math.max(0,Math.min(1,+m.dj.cut));DJ.curve=DJ.cut>0?1:0;}if(m.dj.curve!=null)DJ.curve=m.dj.curve?1:0;if(m.dj.ham!=null)DJ.ham=m.dj.ham?1:0;djXf();}
 return true;}
function patCopy(){return Object.assign({v:2,kit:clone(S.kit),pat:clone(S.pat)},patMetaCopy());}
function patApply(d){
 if(!d||typeof d!=='object'||!d.pat)throw new Error('Pattern invalide');
 if(!kitRoleOK(d.kit))throw new Error('Pattern incompatible avec ce rôle');
 S.pat=clone(d.pat);if(d.kit)S.kit=fixKit(clone(d.kit));patMetaApply(d);}
function libSnap(kind){bankFix();return kind==='kit'?clone(S.kit):kind==='pattern'?patCopy():JSON.parse(toJSON());}
function libSave(kind,name,meta){return libPut(kind,name,libSnap(kind),meta);}
function libApply(kind,d,meta){
 if(kind==='song'){load(d);return true;}
 if(kind==='pattern'){
  patApply(d);
  syncKinds();pushAllParams();applyParams();actApply();postClk();
  emit({type:'kit',v:-1});commit();return true;
 }
 // [KIT 4 PISTES] un kit de batterie ne remplace que T1–T4 ; les pistes 5 à 8 gardent leurs sons.
 if(kind==='kit'&&meta&&+meta.pistes===4){
   const k=fixKit(clone(d));
   if(!kitRoleOK(k))throw new Error('Kit incompatible avec ce rôle');
  for(let i=0;i<4;i++)if(k.v&&k.v[i])S.kit.v[i]=clone(k.v[i]);
  syncKinds();pushAllParams();applyParams();emit({type:'kit',v:-1});commit();return true;
 }
 if(!kitRoleOK(d))throw new Error('Kit incompatible avec ce rôle');
 S.kit=fixKit(clone(d));
 syncKinds();pushAllParams();applyParams();emit({type:'kit',v:-1});commit();return true;}
function libLoad(kind,name){return libGet(kind,name).then(x=>{if(!x)throw new Error('Introuvable');libApply(kind,x.data,x);save();return true;});}
// documents libres (par ex. la bibliothèque des SONS de l'interface) : id « doc/<nom> »
function docGet(k){return idbTx('readonly',st=>st.get('doc/'+k),'lib').then(x=>x?x.data:null);}
function docPut(k,data){return idbTx('readwrite',st=>st.put({id:'doc/'+k,kind:'doc',name:k,date:Date.now(),data}),'lib');}
// [STOCKAGE] projet en cours : un seul document « courant » dans le magasin « projet »
function projetGetRec(){return idbTx('readonly',st=>st.get('courant'),'projet');}
function projetPut(txt,date){return idbTx('readwrite',st=>st.put({id:'courant',date:+date||Date.now(),txt}),'projet');}
function libExport(kind){return libAll().then(items=>{if(kind)items=items.filter(x=>x.kind===kind);return JSON.stringify({format:'tambour5-lib',version:1,date:Date.now(),items});});}
// [BIBLIOTHÈQUE] import validé élément par élément : {format, items:[{kind, name, data}]}.
// Les éléments invalides sont ignorés et comptés ; le résolveur rend { n, ignores }.
function libImport(str,kind){let j;try{j=typeof str=='string'?JSON.parse(str):str;}catch(e){return Promise.reject(new Error('Fichier de bibliothèque illisible'));}
 if(!j||j.format!=='tambour5-lib'||!Array.isArray(j.items))return Promise.reject(new Error('Fichier de bibliothèque invalide'));
 const ok=[],mauvais=[];for(const x of j.items){
  if(!x||typeof x!=='object'||!(LIB_KINDS.includes(x.kind)||x.kind==='doc')||(kind&&x.kind!==kind)||typeof x.name!=='string'||!x.name.trim()||!x.data||typeof x.data!=='object'||Array.isArray(x.data)){mauvais.push(x&&x.name?String(x.name):'?');continue;}
  ok.push(x);}
 if(!ok.length)return Promise.reject(new Error('Aucun élément valide'+(mauvais.length?' ('+mauvais.length+' ignoré'+(mauvais.length>1?'s':'')+')':'')));
 return idbTx('readwrite',st=>{for(const x of ok)st.put({id:x.kind+'/'+x.name,kind:x.kind,name:x.name,date:x.date||Date.now(),bpm:x.bpm,pistes:x.pistes,data:x.data});return null;},'lib').then(()=>{
   if(mauvais.length&&typeof console!=='undefined')console.warn('[TAMBOUR] bibliothèque : '+mauvais.length+' élément(s) invalide(s) ignoré(s)',mauvais);
   return{n:ok.length,ignores:mauvais.length};});}
