/* TAMBOUR·5 — moteur · Effets de jeu (STRAWBERRY / VANILLA).
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ [interface] EFFETS DE JEU ============================ */
const PFXN=['CRUSH','PITCH','REVERB','STUTTER','FILTER','REVERSE','DIRTY','COMPRESSOR','COMB','RING','CUTTER','TALKBOX','VIBROFLANGE','DUB','TEMPO DELAY','GATE','ROLL','SLICE'];
const PFX={on:Array(16).fill(0),x:Array(16).fill(.5),slot:Array.from({length:16},(_,k)=>k)};
// [CHOIX] les 16 barres STRAWBERRY / VANILLA sont 16 cases : chacune reçoit un des 18 effets (PFXN), chacun au plus une fois.
// La table PFX.slot (case → effet) est gardée avec le projet (toJSON / load), comme celle des cases DJ ; elle ne passe pas
// par l'historique annuler / rétablir. Par défaut case k = effet k : les huit premières STRAWBERRY, les huit VANILLA, ROLL
// (effet 16) est libre et s'installe par l'appui long sur le nom d'une barre (interface/ui-effets.js).
// Reçoit une table de 16 entrées (ou rien) et rend une table valable : effets 0..16, sans doublon, toutes les cases remplies.
function pfxSlotFix(L){
 const n=PFXN.length,out=Array(16).fill(-1),used=new Set();
 if(Array.isArray(L))for(let k=0;k<16;k++){const e=L[k];if(typeof e!=='number'||e%1||e<0||e>=n||used.has(e))continue;out[k]=e;used.add(e);}
 for(let k=0;k<16;k++)if(out[k]<0){let e=k%n;while(used.has(e))e=(e+1)%n;out[k]=e;used.add(e);}
 return out;
}
const pfxEffect=(k)=>{k=k|0;const e=PFX.slot[k];return e==null?k:e;};
const pfxName=(k)=>{const e=pfxEffect(k);return PFXN[e]||'—';};
// [GATE] le GATE coupe la LONGUEUR DES NOTES : tenu, il raccourcit chaque note de toutes les pistes,
// qu'elles passent par les effets ou soient en direct (l'envoi aux effets démarre à zéro, voir defKit). Barre en bas :
// longueur écrite ; barre en haut : note de 8 %. Le seuil, lui, reste dans le worklet (le bus des effets est coupé net
// sous le seuil : queues de réverb, souffle). Appliqué à la programmation : les notes déjà parties ne bougent pas.
// Depuis que l'effet d'une barre se choisit, GATE peut être sur n'importe quelle case : on retrouve sa case.
const gateMul=()=>{const k=PFX.slot.indexOf(15);return k>=0&&PFX.on[k]?clamp(1-.92*clamp(PFX.x[k]),.08,1):1;};
function pfxSet(k,on,x){k=k|0;if(k<0||k>15)return;const e=pfxEffect(k),m={y:'fx',k:e};if(x!=null){PFX.x[k]=clamp(x);m.x=PFX.x[k];}if(on!=null){PFX.on[k]=on?1:0;m.on=PFX.on[k];}
 if(G&&G.pfx&&!O)G.pfx.port.postMessage(m);emit({type:'pfx',k});}
// place l'effet e (0–16) dans la case k ; s'il est déjà dans une autre case j, les deux cases s'échangent.
// Les cases touchées s'arrêtent (on = 0) : changer l'effet d'une barre ne la relance pas toute seule ; la hauteur du
// doigt (x) de chaque case est gardée. Rendu : la case j échangée, ou -1.
function pfxPlace(k,e){k=k|0;e=e|0;if(k<0||k>15||e<0||e>=PFXN.length)return-1;
 const old=PFX.slot[k];if(old===e)return-1;const j=PFX.slot.indexOf(e),wasK=PFX.on[k],wasJ=j>=0?PFX.on[j]:0;
 if(j>=0){PFX.slot[j]=old;PFX.slot[k]=e;PFX.on[j]=0;PFX.on[k]=0;}else{PFX.slot[k]=e;PFX.on[k]=0;}
 const off=(eff)=>{if(eff>=0&&G&&G.pfx&&!O)G.pfx.port.postMessage({y:'fx',k:eff,on:0});};
 // un effet qui sonnait dans une de ces deux cases est coupé ; un effet venu du DJ (sans état ici) n'est pas touché
 if(wasK)off(old);if(j>=0&&j!==k&&wasJ)off(e);
 emit({type:'pfx',k});return j;}
function pfxKill(){PFX.on.fill(0);if(G&&G.pfx&&!O)G.pfx.port.postMessage({y:'kill'});emit({type:'pfx',k:-1});}
