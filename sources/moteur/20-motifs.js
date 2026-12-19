/* TAMBOUR·5 — moteur · Motifs par piste et chaîne.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ [MOTIFS] MOTIFS PAR PISTE + CHAÎNE ============================ */
// T.slots : 64 motifs par piste. Format complet : { v:2, trk:{ tous les champs de la piste }, kv, lay, arp, pfx, lfo, prio }.
// L'ancien format { s, len, div, mul, mode, kv } reste lu tel quel ; les champs créés à la demande restent valables.
function mfix(T){if(!Array.isArray(T.slots)||T.slots.length!==64)T.slots=Array.from({length:64},(_,k)=>(T.slots&&T.slots[k])||null);
 if(!Array.isArray(T.chain)||T.chain.length!==16)T.chain=Array.from({length:16},(_,k)=>(T.chain&&T.chain[k])|0);
 T.chainOn=T.chainOn?1:0;if(T.slot==null)T.slot=0;return T;}
const mk64=k=>{k=k|0;return k>=0&&k<64?k:-1;};
// [COPIE COMPLÈTE] un motif de piste garde tous les réglages de la piste : pas, longueur, division, multiplicateur, sens,
// sourdine, groove, courbes d'automation, couches, arpège, envoi aux effets, LFO et priorité de démasquage.
// Les 64 mémoires elles-mêmes (slots/slot) et la chaîne ne sont pas recopiées dedans : elles restent des réglages de la banque de motifs.
const TRK_MEM={slots:1,slot:1,chain:1,chainOn:1};
function trkCopy(T){const o={};for(const k in T)if(!TRK_MEM[k])o[k]=clone(T[k]);return o;}
function kitTrackCopy(i){const K=S.kit;return{
 arp:clone(K.arp&&K.arp[i]||arpDef()),
 pfx:K.pfxs&&K.pfxs[i]?1:0,
 lfo:{dest:K.lfo&&Array.isArray(K.lfo.dest)?K.lfo.dest[i]|0:0,depth:K.lfo&&Array.isArray(K.lfo.depth)?clamp(K.lfo.depth[i]||0):0},
 prio:K.dmq&&Array.isArray(K.dmq.prio)?K.dmq.prio[i]|0:0};}
function motifApply(i,m,k){
 const T=mfix(S.pat.t[i]);
 if(m.trk){
  for(const k in T)if(!TRK_MEM[k]&&!(k in m.trk))delete T[k];
  for(const k in m.trk)T[k]=clone(m.trk[k]);
 }else{
  T.s=Array.from({length:64},(_,j)=>m.s&&m.s[j]?clone(m.s[j]):newStep());
  T.len=clamp(m.len|0||16,1,64);
  if(m.div!=null){T.div=m.div;T.mul=m.mul;T.mode=m.mode;}
 }
 T.s=Array.from({length:64},(_,j)=>T.s&&T.s[j]?clone(T.s[j]):newStep());
 T.len=clamp(T.len|0||16,1,64);
 if('lay' in m){
  if(!Array.isArray(S.lay)||S.lay.length!==NV)S.lay=Array.from({length:NV},()=>null);
  S.lay[i]=Array.isArray(m.lay)?clone(m.lay):null;
  layFix();if(S.lay[i])layRowFix(S.lay[i]);
 }
 let kitChange=false;
 if(m.kv&&typesOf(i).some(t=>t.id===m.kv.type)){S.kit.v[i]=clone(m.kv);S.kit.v[i].fx=Object.assign(fxDef(),m.kv.fx||{});kitChange=true;}
 if(m.arp&&typeof m.arp==='object'){S.kit.arp[i]=Object.assign(arpDef(),clone(m.arp));kitChange=true;}
 if('pfx' in m){S.kit.pfxs[i]=m.pfx?1:0;kitChange=true;}
 if(m.lfo&&typeof m.lfo==='object'){
  if(!Array.isArray(S.kit.lfo.dest))S.kit.lfo.dest=Array(NV).fill(0);
  if(!Array.isArray(S.kit.lfo.depth))S.kit.lfo.depth=Array(NV).fill(0);
  S.kit.lfo.dest[i]=m.lfo.dest|0;S.kit.lfo.depth[i]=clamp(+m.lfo.depth||0);kitChange=true;
 }
 if(m.prio!=null){
  const D=S.kit.dmq||(S.kit.dmq=dmqDef());
  if(!Array.isArray(D.prio)||D.prio.length!==NV)D.prio=dmqDef().prio;
  D.prio[i]=m.prio|0;kitChange=true;
 }
 if(kitChange){syncKinds();pushParams(i);applyParams();emit({type:'kit',v:i});}
 T.slot=k|0;resyncTrack(i);emit({type:'motif',v:i,k});return true;}
function motifStore(i,k){k=mk64(k);if(k<0)return false;const T=mfix(S.pat.t[i]);
 T.slots[k]=Object.assign({v:2,trk:trkCopy(T),kv:clone(S.kit.v[i]),lay:Array.isArray(S.lay)&&Array.isArray(S.lay[i])?clone(S.lay[i]):null},kitTrackCopy(i));
 T.slot=k;emit({type:'motif',v:i,k});return true;}   // [MATRICE 8×8] motif complet + son de la piste
function motifLoad(i,k){k=mk64(k);if(k<0)return false;const T=mfix(S.pat.t[i]),m=T.slots[k];if(!m)return false;return motifApply(i,m,k);}
function motifClear(i,k){k=mk64(k);if(k<0)return false;const T=mfix(S.pat.t[i]);T.slots[k]=null;emit({type:'motif',v:i,k});return true;}
function chainSet(i,a){const T=mfix(S.pat.t[i]);T.chain=Array.from({length:16},(_,j)=>clamp((a&&a[j])|0,0,64));emit({type:'motif',v:i});return T.chain.slice();}
function chainOnSet(i,on){const T=mfix(S.pat.t[i]);T.chainOn=on?1:0;trk[i].con=0;emit({type:'motif',v:i});return T.chainOn;}
function motifGet(i){const T=S.pat.t[i],sl=Array.isArray(T.slots)?T.slots:[];
 return{slots:Array.from({length:64},(_,k)=>{const m=sl[k],q=m&&(m.trk||m);return q?{len:q.len,notes:(q.s||[]).slice(0,q.len).filter(x=>x&&x.on).length}:null;}),
  slot:T.slot|0,chain:Array.isArray(T.chain)?T.chain.slice():Array(16).fill(0),chainOn:T.chainOn?1:0,pos:chainLen(T)?trk[i].cp:-1};}
// [MÉMOIRE › MOTIF] les 64 mémoires d'une piste s'exportent et s'importent en bloc (fichier .json).
function motifDump(i){const T=mfix(S.pat.t[i]);return clone(T.slots);}
function motifRestore(i,a){if(!Array.isArray(a))return false;const T=mfix(S.pat.t[i]);
 T.slots=Array.from({length:64},(_,k)=>a[k]&&typeof a[k]==='object'?clone(a[k]):null);emit({type:'motif',v:i});return true;}
