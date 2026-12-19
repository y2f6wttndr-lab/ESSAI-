/* TAMBOUR·5 — moteur · 64 séquences : ranger, rappeler, changer à la mesure.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ 64 SÉQUENCES ============================ */
// S.bank[k] : motif complet (pas, courbes, gamme, transposition, shuffle) ; S.slot : séquence en cours (−1 = aucune)
// Les modifications de la séquence en cours sont gardées dans son emplacement quand on change de séquence.
let pend=-1;
function bankFix(){if(!Array.isArray(S.bank)||S.bank.length!==64)S.bank=Array.from({length:64},(_,k)=>S.bank&&S.bank[k]||null);if(S.slot==null)S.slot=-1;}
// [PATTERNS] chaque emplacement garde aussi ses 8 sons (kit) : lancer un pattern change la séquence ET les sons (S.bankKit = 0 : les sons restent)
// _copy : tout ce qui définit le pattern en plus de la séquence et des sons (tempo, couches, pistes actives, effets, lancement).
// Les anciens emplacements, sans _copy, gardent le comportement d'avant (seuls la séquence et le kit changent).
const bankEntry=()=>{const e=clone(S.pat);e.kit=clone(S.kit);e._copy=patMetaCopy();return e;};
function storeSlot(k){bankFix();S.bank[k]=bankEntry();S.slot=k;emit({type:'slot',k});}
// prépare les sons de batterie d'un pattern en attente (Web Worker) : au changement de mesure, ils sont déjà rendus, rien ne craque
function primeEntry(e){if(!e||!e.kit||!ctx||O)return;for(let v=0;v<NV;v++){const kv=e.kit.v[v];if(!kv||kv.type!='drum')continue;const T=e.t[v],st=T.s.slice(0,T.len).find(x=>x.on);if(!st)continue;
 const P={algo:kv.algo,mode:kv.mode,nt:(st.nt||0)+(st.tr||0),q:S.quant};for(const k of RK)P[k]=clamp(kv.p[k]);try{getBuf(v,P,true);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-10-sequences', e); }}}
function clearSlot(k){bankFix();S.bank[k]=null;if(S.slot===k)S.slot=-1;if(pend===k)pend=-1;emit({type:'slot',k});}
function blankFrom(p){const n=newPat();n.ton=clone(p.ton||n.ton);n.tr=p.tr|0;n.shuf=p.shuf;n.grv=p.grv;n.galgo=p.galgo;n.t.forEach((T,i)=>{const o=p.t[i];T.len=o.len;T.div=o.div;T.mul=o.mul;T.mode=o.mode;T.grv=o.grv;});return n;}
function swapPat(k){bankFix();if(!(k>=0&&k<64))return;if(S.slot>=0)S.bank[S.slot]=bankEntry();const src=S.bank[k]||(S.bankNew==1?blankFrom(S.pat):S.pat),np=clone(src),kit=np.kit,meta=np._copy;delete np.kit;delete np._copy;
 if(!meta)np.t.forEach((T,i)=>{T.mute=S.pat.t[i].mute;});S.pat=np;
 if(meta)patMetaApply(meta);
 if(kit&&S.bankKit!==0){S.kit=fixKit(kit);syncKinds();pushAllParams();applyParams();emit({type:'kit',v:-1});}
 if(!S.bank[k])S.bank[k]=bankEntry();S.slot=k;
 if(meta){actApply();postClk();}
 // [ANNULER] le changement de séquence devient une étape d'historique : ↶ revient au motif d'avant SANS vider
 // l'historique des pads (H.u), contrairement à l'ancien H.u=[] / H.r=[].
 commit();emit({type:'slot',k,swap:1});}
function loadSlot(k,go){bankFix();if(!(k>=0&&k<64))return;if(playing){pend=k;primeEntry(S.bank[k]);emit({type:'slot',k,pend:1});return;}swapPat(k);if(go)play();}
