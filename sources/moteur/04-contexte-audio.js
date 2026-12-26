/* TAMBOUR·5 — moteur · Contexte audio : worklet, graphe (tranches, bus, BBD, réverb, master), application des réglages, init.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ CONTEXTE AUDIO ============================ */
let ctx=null,G=null,SR=48000,LIVE=null,O=null,wkReady=new WeakMap();
const nodes=Array(NV).fill(null);
// le module est fabriqué à partir du texte de la fonction : blob (https, localhost) puis data: (fichier ouvert en local, file://)
let WKSRC=null,WKURL=null;
function wkSrc(){if(WKSRC)return WKSRC;const a=typeof TB_MODULES_DSP=='function'?TB_MODULES_DSP():'{}';const b=typeof TB_INSTRUMENTS_DSP=='function'?TB_INSTRUMENTS_DSP():'{}';WKSRC='('+TB_SYNTH_WORKLET.toString()+')('+((a!='{}'||b!='{}')?'Object.assign('+a+','+b+')':'null')+');';return WKSRC;}
async function loadWorklet(c){if(wkReady.get(c))return;
 if(typeof self!=='undefined'&&self.TB_WORKLET_TEXT){try{const b=URL.createObjectURL(new Blob([self.TB_WORKLET_TEXT],{type:'application/javascript'}));await c.audioWorklet.addModule(b);URL.revokeObjectURL(b);wkReady.set(c,1);return;}catch(e){try{await c.audioWorklet.addModule('data:application/javascript;charset=utf-8,'+encodeURIComponent(self.TB_WORKLET_TEXT));wkReady.set(c,1);return;}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-04-contexte-audio', e); }}}
 if(!c.__tbNouveau){c.__tbNouveau=1;try{await c.audioWorklet.addModule('moteur/engine/worklet.js');wkReady.set(c,1);return;}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-04-contexte-audio', e); }}if(!c.audioWorklet)throw new Error('AudioWorklet indisponible (navigateur trop ancien ou page non sécurisée)');
 // [interface] le module est préparé une seule fois (les aperçus du son en créent un contexte à chaque fois)
 const src=wkSrc();let err=null;
 if(!WKURL)WKURL=URL.createObjectURL(new Blob([src],{type:'application/javascript'}));
 try{await c.audioWorklet.addModule(WKURL);wkReady.set(c,1);}catch(e){err=e;}
 if(!wkReady.get(c)){try{await c.audioWorklet.addModule('data:application/javascript;charset=utf-8,'+encodeURIComponent(src));wkReady.set(c,1);}catch(e){err=e;}}
 // [interface] dernier recours : le même module en fichier (pages hébergées dont la politique de sécurité refuse blob: et data:)
 if(!wkReady.get(c)){const f=(typeof self!='undefined'&&self.TB_WORKLET_URL)||'moteur/tb-synth-module.js';try{await c.audioWorklet.addModule(f);wkReady.set(c,1);}catch(e){throw new Error('Chargement du moteur temps réel impossible : '+(err&&err.message)+' / '+e.message);}}}
// [stabilité] un réglage identique n'est pas renvoyé : chaque envoi modifie la file d'automation que lit le fil audio
function sp(p,v,tc){tc=tc||.012;if(p._tv===v&&p._tc===tc)return;p._tv=v;p._tc=tc;const t=ctx.currentTime;try{if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(t);else{const x=p.value;p.cancelScheduledValues(t);p.setValueAtTime(x,t);}}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-04-contexte-audio', e); }p.setTargetAtTime(v,t,tc);}
// [MODULE DJ] interrupteur lu au démarrage de l'app (RÉGLAGES › AUDIO › MODULE DJ) : NON = TAMBOUR seul, sans platines, effets DJ,
// entrée vinyle, Mixfader ni session iOS « enregistrement + lecture » ; sert aussi à vérifier d'où viennent les craquements
const DJK='tambour5.dj',DJ_ON=(()=>{try{return STORE.lireTexte(DJK)!=='non';}catch(e){return true;}})();
function setDjOn(b){try{STORE.ecrireTexte(DJK,b?'oui':'non');}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-04-contexte-audio', e); }}
function buildGraph(c){
 const TA=typeof TB_AUDIO!=='undefined'?TB_AUDIO:null;
 if(!TA||!TA.Moteur||!TA.plan) throw new Error('moteur-audio indisponible');
 const moteur=new TA.Moteur(c,{qualite:'haute'});
 moteur.monter(typeof TA.plan.avecDJ==='function'?TA.plan.avecDJ():TA.plan.standard());
 const inst=(id)=>moteur.noeud(id);
 const port=(n)=>({port:{postMessage:(m)=>{try{if(n.envoyer)n.envoyer(m);else if(m&&m.k&&n.regler)n.regler(m.k,m.v);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-04-contexte-audio', e); }}},envoyer:(m)=>n.envoyer&&n.envoyer(m),regler:(k,v)=>n.regler&&n.regler(k,v)});
 // [DÉMASQUAGE] pan / dry / wet : la tranche du moteur les expose pour que dmqPose puisse insérer ses cloches
 // entre le panoramique de la piste et ses sorties directe (dry = out) et mouillée (wet = fx).
 const V=Array.from({length:NV},(_,i)=>{const t=inst('t'+(i+1));return{inp:t.entree,ins:port(t),scp:t.sorties.vu,cur:[],fxs:'',pan:t.pan,dry:t.sorties.out,wet:t.sorties.fx};});
 const an=inst('master.vu').sorties.out, somme=inst('somme').entree;
 const djfxIn=c.createGain();djfxIn.connect(inst('fx.jeu').entree);
 // [DJ] avec le plan DJ, les platines arrivent sur dj.djb et TAMBOUR passe par dj.tam : le crossfader peut alors couper TAMBOUR
 let djb=somme,tam=null;try{const n=inst('dj.djb');if(n&&n.entree)djb=n.entree;tam=inst('dj.tam');}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-04-contexte-audio', e); }
 return {c,moteur,V,an,sum:somme,djb,djfxIn,pfx:port(inst('fx.jeu')),mst:port(inst('master.mst')),djfx:port(inst('fx.jeu')),tam,last:Array.from({length:NV},()=>({}))};
}
function use(g){G=g;ctx=g.c;SR=ctx.sampleRate;}
// [DÉVELOPPEUR] notes parties en retard (heure prévue déjà passée quand elles arrivent au moteur) : lu par RÉGLAGES › DÉVELOPPEUR
const DEVST={late:0,ev:0,froid:0,froidMs:0};function devLate(t){if(!ctx||O||t==null)return;DEVST.ev++;if(t<ctx.currentTime-.002)DEVST.late++;}
// [stabilité] pendant un geste, applyParams est appelé à chaque mouvement du doigt : on regroupe (au plus une fois toutes les 16 ms)
let apT=0;function applyParamsSoon(){if(!O)batToucher();if(O||!G||G!==LIVE){applyParams();return;}if(apT)return;apT=setTimeout(()=>{apT=0;applyParams();},16);}
function applyParams(){
 if(!O)batToucher();
 if(!G||!G.moteur)return;const m=G.moteur,K=S.kit;
 K.v.forEach((kv,i)=>{const t=m.noeud('t'+(i+1));if(!t)return;const mix=kv.type==='drum'?{drive:kv.p.drive||0,send:kv.p.send||0,level:kv.p.level==null?.8:kv.p.level}:kv.mix||{drive:0,send:0,level:.7};
   t.regler({drive:mix.drive==null?0:mix.drive,send:mix.send==null?0:mix.send,level:mix.level==null?.7:mix.level,fcurve:S.fcurve==null?0:S.fcurve,pan:kv.p&&kv.p.pan||0,cutoff:20000,filtre:kv.filt||0,pfx:K.pfxs&&K.pfxs[i]?1:0,bpm:S.bpm});
  if(kv.fx)t.regler('fx',kv.fx);});
 m.regler('bbd',Object.assign({},K.bbd||{},{bpm:S.bpm}));
 m.regler('reverb',K.rev||{});
 m.regler('retours',{gain:1,fx:K.pfxs&&K.pfxs[8]?1:0});
 m.regler('fx.jeu',K.pfxp||{});
 const ms=K.mst||{},r=1+(ms.amt||0)*11;
  // [MASTERING] v1 garde le make-up interne historique en plus du makeup explicite ;
  // v2 n’en a qu’un : le nœud makeup explicite ci-dessous. Le limiteur de sortie v2
  // reste à gain unitaire (le limiteur final est alors celui de tb-mst).
 const autoMakeup=kitAutoMakeup(K);
 m.regler('comp.master',{threshold:-(ms.thr||0)*40,ratio:r,makeup:Math.pow(10,(ms.thr||0)*40*(1-1/r)*.45/20),autoMakeup});
 m.regler('master.drive','drive',ms.drive||0);
 m.regler('master.mst',Object.assign({on:1},K.mstr||{}));
 const mx=fixMixeur(K.mixeur);
 m.regler('mixeur',{tone:mx.tone,flt:mx.flt});
 m.regler('master.vol','gain',Math.pow(ms.vol==null?.78:ms.vol,2)*1.1);
 const bu=K.bus||{},br=1+(bu.amt||0)*7;
 for(const id of ['comp.batterie','comp.batterie.fx'])m.regler(id,{threshold:-(bu.thr||0)*36,ratio:br,makeup:Math.pow(10,(bu.thr||0)*36*(1-1/br)*.4/20),autoMakeup});
 m.regler('master.lim',{autoMakeup});
 postMst();postPfxCfg();G.last.forEach(l=>{for(const x in l)delete l[x]});applyCont(ctx.currentTime);
}
// latence demandée : 'min' (le plus petit tampon que le navigateur accepte), 'normale' ('interactive'), 'stable' ('balanced', par défaut),
// 'large' ('playback', le plus grand tampon : pour les iPad qui craquent encore). [LATENCE] STABLE (12 ms sur l'app native) est le
// nouveau défaut : les correctifs de réverbération/batterie rendent ce tampon tenable. TRÈS STABLE reste choisissable dans RÉGLAGES › AUDIO.
const LATK='tambour5.latence.v3',LATH={min:0,normale:'interactive',stable:'balanced',large:'playback'},LATD='stable';
function latPref(){try{const v=STORE.lireTexte(LATK);return v in LATH?v:LATD;}catch(e){return LATD;}}
function setLatPref(v){try{STORE.ecrireTexte(LATK,v);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-04-contexte-audio', e); }}
// [ÉCO] mode léger pour les iPad qui crépitent (iPad mini, Air 2) : moteur à 24 kHz, grand tampon, drive sans suréchantillonnage,
// réverbe de 1,6 s au plus, 4 voix par synthé au plus. Lu au démarrage du son (il faut relancer). Les rendus WAV restent en qualité pleine.
// [QUALITÉ] trois niveaux, du plus léger au plus lourd : 0 BASSE (= ÉCO), 1 MOYENNE, 2 HAUTE. Lu au démarrage du son (il faut relancer).
const ECOK='tambour5.eco',QK='tambour5.qualite',QN=['basse','moyenne','haute'];
function qualPref(){try{const v=STORE.lireTexte(QK);const i=QN.indexOf(v);if(i>=0)return i;if(STORE.lireTexte(ECOK)==='1')return 0;}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-04-contexte-audio', e); }return 2;}
let QUAL=qualPref();let ECO=QUAL===0,MOY=QUAL===1;
function setQual(q){q=Math.max(0,Math.min(2,q|0));try{STORE.ecrireTexte(QK,QN[q]);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-04-contexte-audio', e); }}// s'applique au prochain démarrage du son
function setEco(b){setQual(b?0:2);}
// charge : la part du temps disponible que le rendu audio utilise (renderCapacity quand le navigateur la donne),
// sinon le retard du fil principal (interface + séquenceur), qui précède le plus souvent les craquements.
const LOAD={v:0,src:'',lag:0};
(function loadWatch(){let t=performance.now();setInterval(()=>{const n=performance.now(),lag=Math.max(0,n-t-250);t=n;LOAD.lag+= (lag-LOAD.lag)*(lag>LOAD.lag?.5:.15);
 if(!LOAD.rc){LOAD.v=Math.min(1,LOAD.lag/120);LOAD.src='interface';}},250);})();
function loadRC(c){try{if(c&&c.renderCapacity&&c.renderCapacity.start){c.renderCapacity.addEventListener('update',e=>{LOAD.rc=1;LOAD.v=Math.max(e.averageLoad||0,0);LOAD.src='audio';});c.renderCapacity.start({updateInterval:.5});}}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-04-contexte-audio', e); }}
// [SESSION] le WebView iOS remet l'AVAudioSession en SoloAmbient au lancement (son coupé par le commutateur silencieux)
// et parfois après une reprise. On réaffirme « playback » avant chaque lecture ; jamais pendant une entrée micro/vinyle.
// [DVS · ENTRÉE USB] plus de DJ.usbOut ici : ce drapeau restait à 1 après un échec d'ouverture ou un retour en MORCEAU,
// et la session restait alors « enregistrement » (micro actif) sans que sessionLecture puisse la remettre en playback.
function sessionEnregistrement(){try{if(typeof FREDONNE!=='undefined'&&FREDONNE.actif)return true;}catch(e){/* module absent */}try{if(DJ_ON&&(DJ.natOn||DJ.stream||DJ.opening))return true;}catch(e){/* DJ absent */}return false;}
let sessionEnCours=null;
async function sessionLecture(){
 if(sessionEnregistrement())return false;
 if(sessionEnCours)return sessionEnCours;
 sessionEnCours=(async()=>{
  try{if(typeof navigator!=='undefined'&&navigator.audioSession&&'type' in navigator.audioSession)navigator.audioSession.type='playback';}catch(e){/* API absente */}
  try{const NP=typeof window!=='undefined'&&window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.TambourNatif;
   if(NP){if(typeof NP.sessionPlayback==='function')await NP.sessionPlayback();else if(typeof NP.djSession==='function')await NP.djSession({rec:false});}}catch(e){/* module natif absent */}
  return true;
 })();
 try{return await sessionEnCours;}finally{sessionEnCours=null;}
}
async function init(){if(LIVE)return TB;
 // [CACHE] la qualité se relit ICI (et plus seulement au chargement du moteur) : un repli posé juste avant le démarrage
 // (tampon refusé la fois précédente, lu dans le cache par l'interface) s'applique à cette session, sans recharger la page.
 // Les rendus hors ligne (render) n'appellent pas init() : ils gardent la valeur du chargement, comme avant.
 QUAL=qualPref();ECO=QUAL===0;MOY=QUAL===1;
 await sessionLecture();
 const AC=window.AudioContext||window.webkitAudioContext;let c;const lh=latPref();let tsr=0;try{const t=JSON.parse(STORE.lireTexte('tambour5.audio.test')||'{}');tsr=t.sr|0;}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-04-contexte-audio', e); }const co=ECO?{latencyHint:'playback',sampleRate:24000}:{latencyHint:LATH[lh]};if(tsr)co.sampleRate=tsr;try{c=new AC(co);}catch(e){try{const co2=Object.assign({},co);delete co2.sampleRate;c=new AC(co2);}catch(e2){c=new AC();}}
 loadRC(c);if(!GOV.t)GOV.t=setInterval(govTick,500);await loadWorklet(c);LIVE=buildGraph(c);use(LIVE);lfoSt.t=ctx.currentTime;syncKinds();for(let i=0;i<NV;i++)if(KIND[i]!='drum'&&!playerOf(i))mkNode(i);applyParams();actApply();
 for(const id in MODS)if(MODS[id].player&&MODS[id].player.init)try{MODS[id].player.init(API);}catch(e){console.warn(e);}
 dmqDemarre();   // [DÉMASQUAGE] EQ entre les pistes (28-demasquage.js), si le kit l'a allumée
 // [CINÉMATIQUE] ne PAS attendre ici la reprise du contexte : sans geste, resume() reste en attente (règle des
 // navigateurs) et bloquerait tout le démarrage. L'interface attend le son signature sur son écran d'accueil ;
 // le premier toucher relance le contexte (ui-base.js : attendreSon). Le graphe, lui, est déjà construit.
 if(ctx.state!='running')ctx.resume().then(()=>sessionLecture()).catch(()=>{});else sessionLecture();return TB;}
function mkNode(i,events){const kv=S.kit.v[i];const TA=typeof TB_AUDIO!=='undefined'?TB_AUDIO:null;
 // [POLYPHONIE MAX] en direct : plafond qualité/régulateur + réglage de la piste ; hors ligne (WAV) : le seul réglage de la piste
 const mp=O?polyChoisi(i):polyPlafond(i);
 if(TA&&TA.creerSynthe){const s=TA.creerSynthe(ctx,{kind:kv.type,reglages:clone(kv.p),events:events||[],eco:ECO&&!O,maxPoly:mp});
  s.sorties.out.connect(G.V[i].inp);s._kind=kv.type;s._nouveau=1;if(!O){nodes[i]=s;govPoser(i,s);if(!actOK(i))s.sommeil(true);}return s;}
 const n=new AudioWorkletNode(ctx,'tb-synth',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{kind:kv.type,params:clone(kv.p),events:events||[],eco:ECO&&!O,maxPoly:mp}});
 n.connect(G.V[i].inp);n._kind=kv.type;if(!O){nodes[i]=n;govPoser(i,n);if(!actOK(i))n.port.postMessage({y:'sleep',v:1});}return n;}
// [modules] un module « player » (échantillons) reçoit les messages des notes au lieu du worklet, aussi pendant un rendu hors ligne
function post(i,m){if(m&&m.t!=null)devLate(m.t);const pl=playerOf(i);if(pl){if(ctx)pl.msg(i,O&&m.t==null?Object.assign({},m,{t:0}):m,API);return;}if(O){if(m.t==null)m=Object.assign({},m,{t:0});O.ev[i].push(m);return;}const n=nodes[i];if(n){if(n._nouveau){if(m.y==='on')n.noteOn(m.n,m.v,m.t);else if(m.y==='off')n.noteOff(m.n,m.t);else if(m.y==='p')n.param(m.k,m.v);else if(m.y==='P')n.params(m.p);else if(m.y==='pb'||m.y==='mw'||m.y==='sus')n.ctl(m.y,m.v);else if(m.y==='all')n.toutesNotesOff(m.hard);else if(m.y==='sleep')n.sommeil(!!m.v);else n.envoyer(m);}else n.port.postMessage(m);}}
