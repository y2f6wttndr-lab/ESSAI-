/* TAMBOUR·5 — moteur · Régulateur de charge : plafond de voix adaptatif et horizon de planification.
 * Morceau du moteur : assemblé avec les autres dans moteur/moteur.js par « node outils/assembler.js » (voir sources/assemblage.json).
 */
/* ============================ RÉGULATEUR DE CHARGE ============================ */
// [RÉGULATEUR] Quand le rendu audio approche de sa limite (renderCapacity, voir loadRC), le plafond de voix des synthés descend par
// paliers (6, 4 puis 3 voix) ; il remonte lentement quand la charge retombe. Le régulateur ne fait que RESSERRER le plafond choisi par
// la qualité (éco 4 voix, moyenne 8) : il ne le relève jamais. Seuils à hystérésis : monte après 2 s au-dessus de 75 %, redescend après
// 10 s sous 45 %, ne bouge pas entre les deux. Sans mesure du rendu audio (navigateur sans renderCapacity), il reste inactif : le retard
// du fil principal n'est pas une mesure fiable de la charge audio. Interrupteur : clé tambour5.regulateur (« non » = éteint).
const GOVK='tambour5.regulateur',GOVP=[0,6,4,3],GOV_HAUT=.75,GOV_BAS=.45,GOV_MONTE=4,GOV_DESCEND=20;   // relevés toutes les 500 ms
const GOV={niv:0,hi:0,lo:0,t:0,on:(()=>{try{return STORE.lireTexte(GOVK)!=='non';}catch(e){return true;}})()};
// plafond de voix d'origine de la qualité (0 = pas de plafond particulier : 8 voix par synthé)
const govBase=()=>ECO?4:MOY?8:0;
const govCap=(niv)=>{const b=govBase();return niv>0?Math.min(GOVP[niv],b||8):b;};
// le message est sans heure (t absent) : le worklet l'applique tout de suite ; un synthé recréé plus tard le reçoit dans mkNode
function govPoser(n){const m={y:'mp',v:govCap(GOV.niv)};
 try{if(n._nouveau)n.envoyer(m);else n.port.postMessage(m);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-04a-regulateur', e); }}
function govAppliquer(niv){if(niv===GOV.niv)return;GOV.niv=niv;for(let i=0;i<NV;i++){const n=nodes[i];if(n&&KIND[i]!='drum')govPoser(n);}}
function govTick(){
 if(!GOV.on||!LIVE||O)return;
 if(!LOAD.rc){GOV.hi=0;GOV.lo=0;return;}
 const v=LOAD.v;
 if(v>GOV_HAUT){GOV.hi++;GOV.lo=0;}else if(v<GOV_BAS){GOV.lo++;GOV.hi=0;}else{GOV.hi=0;GOV.lo=0;}
 if(GOV.hi>=GOV_MONTE){GOV.hi=0;if(GOV.niv<GOVP.length-1)govAppliquer(GOV.niv+1);}
 else if(GOV.lo>=GOV_DESCEND){GOV.lo=0;if(GOV.niv>0)govAppliquer(GOV.niv-1);}}
function setGov(b){GOV.on=!!b;try{STORE.ecrireTexte(GOVK,GOV.on?'oui':'non');}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-04a-regulateur', e); }
 if(!GOV.on){GOV.hi=0;GOV.lo=0;govAppliquer(0);}}
// [ANTICIPATION] horizon de planification du séquenceur : 160 ms au calme ; quand le fil principal prend du retard (LOAD.lag, en ms,
// lissé par loadWatch), jusqu'à 260 ms. Les pads joués en direct n'en dépendent pas (ils partent à currentTime) ; seule la prise en compte
// d'une édition de motif ou d'un tempo arrive un peu plus tard pendant ces à-coups.
const lookAhead=()=>.16+Math.min(.1,Math.max(0,(LOAD.lag||0)-15)/1000*2);
