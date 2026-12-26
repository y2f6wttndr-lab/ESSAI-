/* FICHIER FABRIQUÉ — NE PAS MODIFIER À LA MAIN.
 * Le moteur est écrit en morceaux dans sources/moteur/ (un fichier par partie) ; après une modification, lancer :
 *   node outils/assembler.js
 * La compilation iPad (GitHub Actions) refuse un moteur.js qui ne correspond plus à ses morceaux.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const TB=(()=>{
'use strict';
/* TAMBOUR·5 — moteur sans interface
 * Pistes 1–4 : batterie (rendu hors ligne, cache, Web Worker) — repris de TAMBOUR·4.
 * Pistes 5–8 : VOIX, FM, ANIMAUX, NAPPES en temps réel (AudioWorklet), polyphoniques, jouables au clavier MIDI.
 * Modules sonores (moteur/modules.js) : TB-303 (pistes 5–8), ÉCHANTILLONS (toutes les pistes) ; chaque piste choisit son moteur (TB.setType).
 * Effets de TAMBOUR·4 : BBD stéréo, réverb à convolution, compresseur/drive/limiteur master, + compresseur de bus batterie.
 * Effets de jeu (STRAWBERRY / VANILLA) sur un bus à part : chaque piste (et les retours delay/réverb) y est envoyée ou non (S.kit.pfxs).
 * Mastering intelligent (S.kit.mstr) : préréglage + 4 macros → EQ adaptative, colle, saturation, image, sonie visée, limiteur.
 * Séquenceur de TAMBOUR·4 (Div, Mult, longueurs, modes, proba, odds, ratchets, locks, groove, shuffle) + durée de gate par pas.
 * [MOTIFS] chaque piste garde jusqu'à 64 motifs et peut les enchaîner (chaîne de 16 cases) : TB.motif.store / load / clear / chain / chainOn / get.
 * API : TB.init(), TB.noteOn(piste, note, vélocité), TB.noteOff(piste, note), TB.setParam(piste, nom, valeur), TB.play(), TB.stop(),
 *       TB.random.style(piste, style), TB.random.full(piste), TB.midi.enable(), TB.render(secondes) → AudioBuffer, TB.wav(buffer) → Blob.
 * Licence : GPL-3.0 (voir CREDITS.md).
/* TAMBOUR·5 — moteur · Constantes : nombre de pistes, familles, divisions, probabilités, groove, noms des réglages.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
const DSP=TB_DRUM_DSP(),ALG=DSP.ALGOS,AI=DSP.AI,STY=TB_STYLES;
const clamp=TBX.clamp,clone=TBX.clone,R=TB_RNG.random,rr=(a,b)=>a+R()*(b-a),pick=a=>a[R()*a.length|0];
const NV=8,KIND=['fm','voix','acid','bassline','nappe','animal','tts','fm'],NAMES=['FM','VOIX','303','BASSLINE','NAPPES','ANIMAUX','TTS','FM'];
const DIVS=[1,2,4,4/3,3/2],MULS=[1,2,3,4,8],PROBS=[100,90,50,25,10],ODDS=[[1,1],[1,2],[1,3],[1,4],[3,4],[7,8],[1,8]];
const GROOVE=[[1,.55,.75,.55,.9,.55,.75,.6,1,.55,.75,.55,.9,.6,.8,.65],[.6,.8,1,.75,.6,.85,1,.75,.6,.8,1,.75,.6,.85,1,.8],[1,.6,.7,1,.6,.7,1,.6,.8,.6,1,.6,.7,1,.6,.85]];
const LFOS=[8,4,2,1,.5,.25,.125];
const DPN=['tune','decay','p1','p2','cutoff','drive','send','level'];
const NOTEMAP={35:0,36:0,41:1,43:1,45:1,47:1,48:1,50:1,37:2,38:2,39:2,40:2,42:3,44:3,46:3,49:3,51:3,52:4,53:5,54:6,55:7};
const FTYPES=['LP','HP','BP','COMB','COMB-','MS20','LP24'];
const GROUPS=['HOLD','TRILL','1+1','1+2','1+3','2+2','2+4','3+3','3+9','4+4','6+6','8+8','16+16','32+32'];
const AMODES=['CMOS','PULSE','WHSTL','WING','GLOTT'];
// noms des boutons ANIMAL selon le mode (pages CREATURE / HABITS de JIANT)
const ALABELS={CMOS:[['mode','touch','couple','cap'],['hyst','rate','cgroup','fm']],PULSE:[['mode','click','q','size'],['detune','rate','group','temp']],
 WHSTL:[['mode','press','chaos','size'],['sweep','rate','group','temp']],WING:[['mode','buzz','drift','size'],['dopplr','rate','group','temp']],GLOTT:[['mode','mouth','rough','size'],['sweep','rate','group','air']]};
const VLABELS={off:[['vowel','vowel2','talk','shift'],['buzz','breath','reso','rand']],words:[['pos','theme','artic','shift'],['buzz','breath','reso','loop']]};
/* TAMBOUR·5 — moteur · Réglages par défaut : sons, kit, pistes, séquence de démonstration, état S.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ PARAMÈTRES PAR DÉFAUT ============================ */
function common(){return{gain:1,tune:0,pan:0,img:1,vel:.8,atk:.005,dec:.3,sus:1,rel:.3,envDest:0,envAmt:0,a2:.01,d2:.4,s2:0,r2:.3,
 lfoRate:5,lfoWave:0,lfoMode:0,lfoFade:0,lfoDest:0,lfoDepth:0,lfoPhase:0,ftype:0,cut:18000,res:0,keytrk:0,
 vmode:0,poly:8,glide:0,prio:0,uniN:4,uniDet:12,mods:[{src:0,dst:'',amt:0},{src:0,dst:'',amt:0}]};}
const op=STY.op;
const DEFS={
 voix:()=>Object.assign(common(),{vowel:.45,vowel2:.1,talk:0,shift:0,buzz:.5,breath:.1,reso:.5,rand:.2,lang:0,lyric:0,text:'',cons:.5,pos:0,artic:.7,loop:0,theme:0,atk:.02,rel:.25}),
 animal:()=>Object.assign(common(),{mode:0,press:.7,chaos:.1,size:0,sweep:0,rate:4,group:0,temp:22,touch:0,couple:0,cap:.25,hyst:.35,fm:20,cgroup:0,
  click:1,q:.7,detune:.1,buzz:.5,drift:.3,dopplr:.3,mouth:.5,rough:.1,air:.2,atk:.005,rel:.12}),
 nappe:()=>Object.assign(common(),{eng:0,chord:3,inv:0,spread:0,uni:5,det:16,width:.85,sub:0,mid:.2,tex:.4,evo:.3,evoAmt:.4,fbreath:.25,chorus:.3,
  atk:.08,dec:.6,sus:.9,rel:.5,cut:5000,res:.15,envAmt:.25,poly:4}),
 fm:()=>Object.assign(common(),{alg:0,bright:1,ks:.3,atk:.001,dec:1,sus:1,rel:.3,
  ops:[op({ratio:1,lvl:.9,d:.8,s:.5}),op({ratio:2,lvl:.5,d:.3,s:.2,vel:.6}),op({ratio:3,lvl:.3,d:.4,s:.2}),op({ratio:1,lvl:.25,fb:.3,d:.3,s:.1})]})};
// [modules] réglages par défaut des modules : réglages communs + ceux du module
const MODS=(typeof TB_MODULES!='undefined')?TB_MODULES:{};
for(const id in MODS)DEFS[id]=()=>Object.assign(common(),MODS[id].defaults?MODS[id].defaults():{});
const ROOTS={voix:57,fm:48,animal:72,nappe:60},TNAMES={voix:'VOIX',fm:'FM',animal:'ANIMAUX',nappe:'NAPPES',drum:'BATTERIE'};
const modOf=t=>MODS[t]||null,playerOf=i=>{const m=MODS[S.kit.v[i].type];return m&&m.player?m.player:null;};
// [interface] insert de chaque piste (EQ, filtre + LFO, grain, drive, compresseur, sortie) : valeurs 0..1 ou −1..1, neutres par défaut
const FXDEF={lo:0,mid:0,mf:.5,hi:0,flt:0,res:.25,lfr:.5,lfd:0,bits:0,sr:0,drv:0,cmp:0,crel:.35,out:.5,dmqf:1000,dmqg:0},fxDef=()=>Object.assign({},FXDEF);
// envoi aux effets de jeu (8 pistes + retours delay/réverb), mastering, jeu des effets : ajoutés aux anciens kits ;
// les sons B d'un essai de morphing audio (abandonné : trop lourd pour l'iPad) sont retirés des sauvegardes
const mstrDef=()=>({on:1,pre:0,m0:.5,m1:.5,m2:.5,m3:.5}),pfxpDef=()=>({mix:.8,att:.35,hum:.5,sw:1});
// [MIXEUR CONSOLE] etage master : tilt BASS/AIGU a centre plat + filtre bipolaire (0,5 = neutre ; gauche = passe-bas ;
// droite = passe-haut : loi et reponse du FILTER STRAWBERRY). flt = position 0..1, 0,5 au centre.
// Migration : les essais precedents stockaient hp (0/1) ou hpf (passe-haut lineaire 0..1). hp=1 (HP 150 Hz) et hpf
// sont reportes sur le cote aigu (meme coupure, meme courbe). Le centre reste le neutre.
const MX_LEGACY_H150=Math.log(5)/Math.log(600);   // m (0..1) pour une coupure passe-haut a 150 Hz
const mxDef=()=>({tone:.5,flt:.5});
const mxFltDepuisHpf=(v)=>{v=Math.max(0,Math.min(1,+v||0));return v>0?.52+.48*v:.5;};
function fixMixeur(m){m=m&&typeof m==='object'?m:{};const t=+m.tone,f=+m.flt,g=+m.hpf,lim=(x)=>Math.max(0,Math.min(1,x));
 let flt; if(Number.isFinite(f))flt=lim(f); else if(Number.isFinite(g))flt=mxFltDepuisHpf(g); else flt=(+m.hp>.5?.52+.48*MX_LEGACY_H150:.5);
 return{tone:Number.isFinite(t)?lim(t):.5,flt};}
// [MASTERING] version de la loi de gain du kit. Un kit sans marqueur vient d'avant ce champ :
// il reste en version 1. On ne remplace pas ici une version positive par la version courante ;
// les conversions de DSP sont explicites et pourront ainsi lire la version d'origine.
const KIT_DSP_ACTUEL=2;
function kitDspVersion(k){const n=Number(k&&k.dsp);return Number.isFinite(n)&&n>=1?Math.trunc(n):1;}
function kitAutoMakeup(k){return kitDspVersion(k)>=2?0:1;}
// [ARPÈGE] réglages de l'arpège de chaque piste (voir 21-arpege.js) : rangés dans le kit, ils suivent l'annulation et les sauvegardes
// dest : '' = l'arpège égrène les notes ; sinon identifiant d'un réglage (« cut:5 », « morph:5 », « p:5:atk »…)
// que l'arpège fait monter et descendre de lo à hi (0..1) au lieu de jouer des notes.
const arpDef=()=>({on:0,mode:0,rate:3,oct:1,gate:.6,latch:0,dest:'',lo:0,hi:1});
// [SON SIGNATURE] petit accord + voix au démarrage : réglable dans le menu GLOBAL (sig.on / vol / voix / note)
const sigDef=()=>({on:1,vol:.6,voix:1,note:0});
function fixKit(k){if(k){k.dsp=kitDspVersion(k);if(k.v){k.v.forEach((kv)=>{if(!kv)return;if(kv.type==='drum'){const a=Math.min(ALG.length-1,Math.max(0,kv.algo|0)),d=drumDef(ALG[a].id,Math.min(ALG[a].modes.length-1,Math.max(0,kv.mode|0)),kv.filt|0,{});kv.algo=a;kv.mode=d.mode;kv.filt=d.filt;kv.choke=kv.choke|0;kv.poly=kv.poly==null?1:kv.poly;kv.p=Object.assign(d.p,kv.p||{});}});k.v.forEach(kv=>{if(MODS[kv.type]&&MODS[kv.type].defaults)kv.p=Object.assign(DEFS[kv.type](),kv.p||{});kv.fx=Object.assign(fxDef(),kv.fx||{});
 // [PRESETS] un son enregistré avant les styles de preset retrouve le sien au chargement
 if(kv.preset&&!kv.style){const st=presetStyleOf(kv.type,kv.preset);if(st)kv.style=st;}});
 // [ENVOIS] une piste sans valeur d'envoi démarre en DIRECT (0) ; seule la ligne RETOURS (9e) reste aux effets de jeu
 const ps=Array.isArray(k.pfxs)?k.pfxs:[];k.pfxs=Array.from({length:9},(_,j)=>ps[j]==null?(j<8?0:1):ps[j]);k.mstr=Object.assign(mstrDef(),k.mstr||{});
  delete k.mb;delete k.mx;k.pfxp=Object.assign(pfxpDef(),k.pfxp||{});k.mixeur=fixMixeur(k.mixeur);
  const ar=Array.isArray(k.arp)?k.arp:[];k.arp=Array.from({length:NV},(_,j)=>Object.assign(arpDef(),ar[j]||{}));k.sig=Object.assign(sigDef(),k.sig||{});k.dmq=Object.assign(dmqDef(),k.dmq||{});}return k;}}
function drumDef(id,mode,filt,p){return{type:'drum',algo:AI[id],mode,filt,choke:0,poly:1,style:'',char:'',fx:fxDef(),
 p:Object.assign({tune:.5,decay:.4,p1:.5,p2:.5,click:0,punch:0,pcurve:.5,sat:0,noise:0,ndec:.3,ncol:.6,crush:0,var:0,velb:0,pan:0,cutoff:1,drive:0,send:0,level:.8},p)};}
function synthDef(kind,root,mix){return{type:kind,root,mix:Object.assign({drive:0,send:0,level:.7},mix),p:DEFS[kind](),fx:fxDef()};}
const defKit=()=>({dsp:KIT_DSP_ACTUEL,v:[
 drumDef('fold',0,0,{tune:.2,decay:.4,p1:.25,p2:.55,click:.25,punch:.55,pcurve:.35,sat:.25,var:.08,cutoff:.9,drive:.08,send:0,level:.8}),
 drumDef('complex',0,0,{tune:.35,decay:.4,p1:.25,p2:.45,click:.15,punch:.15,pcurve:.55,sat:.1,noise:.03,ndec:.25,ncol:.6,cutoff:.85,drive:.05,send:.05,level:.75}),
 drumDef('reso',0,0,{tune:.48,decay:.35,p1:.55,p2:.35,click:.2,punch:.25,pcurve:.5,sat:.12,noise:.4,ndec:.24,ncol:.68,cutoff:.9,drive:.05,send:.08,level:.8}),
 drumDef('achat',0,0,{tune:.8,decay:.2,click:.55,p1:.8,p2:.35,noise:.15,ndec:.2,ncol:.7,sat:.05,var:.12,cutoff:.9,drive:0,send:.05,level:.75}),
 synthDef('nappe',60,{send:.4,level:.55}),
 synthDef('animal',72,{send:.3,level:.55}),
  synthDef('fm',60,{drive:.1,send:.1,level:.6}),
 synthDef('fm',60,{drive:.1,send:.1,level:.6})],
 bbd:{time:.45,fb:.4,tone:.5,ret:.6,mrate:.3,mdepth:.2,sync:1},rev:{size:.45,damp:.5,pre:.15,ret:.35},
 mst:{thr:.3,amt:.35,drive:.1,vol:.8},bus:{thr:.25,amt:.3},
 lfo:{rate:.45,shape:0,sync:1,dest:[0,0,0,3,0,0,0,0],depth:[0,0,0,.3,0,0,0,0]},
 // [ENVOIS] au démarrage, les huit pistes sont en DIRECT : les effets globaux (delay BBD, réverb master, effets de jeu)
 // ne reçoivent rien tant qu'on ne monte pas leur envoi. Seule la ligne RETOURS part aux effets de jeu.
 pfxs:[0,0,0,0,0,0,0,0,1],mstr:mstrDef(),pfxp:pfxpDef(),mixeur:mxDef(),arp:Array.from({length:NV},arpDef),sig:sigDef(),dmq:dmqDef(),
 amb:''});   // [MOTIF DU STYLE] l'ambiance (donc le genre) appliquée en dernier : elle donne son motif au style
const newStep=()=>({on:0,acc:0,rat:1,pr:0,odds:0,lk:null,nt:0,gt:1});
const newTrack=()=>({s:Array.from({length:64},newStep),mode:0,div:0,mul:0,len:16,mute:0,grv:1,tr:0});
const newPat=()=>({t:Array.from({length:NV},newTrack),shuf:0,grv:0,galgo:0,ton:{on:0,root:0,sc:0,drums:1}});
function demoPat(){const p=newPat(),on=(t,i,o={})=>Object.assign(p.t[t].s[i],{on:1},o);
 [0,4,8,12].forEach(i=>on(0,i));on(0,10,{pr:2});on(0,14,{odds:1});
 on(1,3,{rat:2});on(1,7);on(1,10,{acc:1,rat:3,pr:2});p.t[1].len=12;
 on(2,4,{acc:1});on(2,12,{acc:1});on(2,15,{pr:3});
 for(let i=0;i<16;i++)on(3,i,i%2?{pr:3}:(i%4==2?{acc:1}:{}));
 on(4,6,{nt:0,gt:2});on(4,14,{nt:3,pr:1,gt:2});
 [[0,0],[3,0],[6,12],[8,0],[11,7],[14,10]].forEach(([i,n])=>on(5,i,{nt:n,acc:i%8==0?1:0,gt:.8}));
 on(6,9,{pr:2,gt:4});on(7,0,{nt:0,gt:7.5});on(7,8,{nt:5,gt:7.5});
 p.shuf=.12;p.grv=.35;return p;}
let S={bpm:120,quant:0,kit:defKit(),pat:demoPat(),midi:{mode:0,target:4,drumCh:10,pbr:2,vcurve:1,zone:1,zb:36},bank:null,slot:-1,bankNew:0,fcurve:0};
/* TAMBOUR·5 — moteur · Historique : annuler / rétablir.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ HISTORIQUE ============================ */
const H={u:[],r:[],cur:null};
const hsnap=()=>JSON.stringify({kit:S.kit,pat:S.pat});
function commit(){const s=hsnap();if(H.cur==null){H.cur=s;return;}if(s===H.cur)return;H.u.push(H.cur);if(H.u.length>80)H.u.shift();H.r=[];H.cur=s;}
function act(fn){commit();const r=fn();commit();return r;}
function restore(str){const o=JSON.parse(str);S.kit=fixKit(o.kit);S.pat=o.pat;H.cur=str;pushAllParams();applyParams();}
function undo(){commit();if(!H.u.length)return false;H.r.push(H.cur);restore(H.u.pop());return true;}
function redo(){commit();if(!H.r.length)return false;H.u.push(H.cur);restore(H.r.pop());return true;}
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
// [POLYPHONIE MAX] plafond de voix propre à chaque piste (RÉGLAGES › DÉVELOPPEUR), gardé sur l'appareil : 0 = AUTO (plafond de la
// qualité / du régulateur), 1 à 8 = ce plafond au plus. Il ne fait que RESSERRER le plafond de la qualité et du régulateur.
const POLYK='tambour5.dev.polyMax';
const POLYM=(()=>{const a=Array(NV).fill(0);try{const j=JSON.parse(STORE.lireTexte(POLYK)||'null');if(Array.isArray(j))for(let i=0;i<NV;i++){const v=+j[i]|0;if(v>=1&&v<=8)a[i]=v;}}catch(e){/* réglage absent ou illisible */}return a;})();
const polyChoisi=(i)=>POLYM[i|0]||0;
// plafond de voix d'origine de la qualité (0 = pas de plafond particulier : 8 voix par synthé)
const govBase=()=>ECO?4:MOY?8:0;
const govCap=(niv)=>{const b=govBase();return niv>0?Math.min(GOVP[niv],b||8):b;};
// plafond réellement appliqué à une piste : le plus serré du plafond qualité/régulateur et du réglage développeur
const polyPlafond=(i)=>{const b=govCap(GOV.niv),p=polyChoisi(i);return p>0&&(!b||p<b)?p:b;};
// le message est sans heure (t absent) : le worklet l'applique tout de suite ; un synthé recréé plus tard le reçoit dans mkNode
function govPoser(i,n){const m={y:'mp',v:polyPlafond(i)};
 try{if(n._nouveau)n.envoyer(m);else n.port.postMessage(m);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-04a-regulateur', e); }}
function govAppliquer(niv){if(niv===GOV.niv)return;GOV.niv=niv;for(let i=0;i<NV;i++){const n=nodes[i];if(n&&KIND[i]!='drum')govPoser(i,n);}}
// [POLYPHONIE MAX] réglage par piste : 0 = AUTO, 1 à 8 = plafond ; vrai = accepté. Mémorisé sur l'appareil et appliqué tout de suite.
function setPolyMax(i,v){i=i|0;const n=Number(v==null||v===''?0:v);if(i<0||i>=NV||!Number.isInteger(n)||n<0||n>8)return false;
 if(POLYM[i]===n)return true;POLYM[i]=n;try{STORE.ecrireTexte(POLYK,JSON.stringify(POLYM));}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-04a-regulateur', e); }
 const nd=nodes[i];if(nd&&KIND[i]!='drum')govPoser(i,nd);return true;}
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
/* TAMBOUR·5 — moteur · Mastering intelligent : préréglages et macros.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ MASTERING INTELLIGENT ============================ */
// préréglages de mixage : cibles d'équilibre (dB par bande, relatives aux médiums), 4 macros propres à chaque préréglage → réglages du DSP tb-mst
const MPRE=[
 {n:'ÉQUILIBRÉ',m:['INTENSITÉ','CHALEUR','AIR','SONIE'],f:(a,b,c,d)=>({tB:[1,-1,0,-5],auto:.25+.55*a,rng:3+4*a,st:[0,(b-.5)*3,0,(c-.5)*6],thr:-10-12*a,ra:1.5+1.5*a,at:.02,rl:.2,kn:6,cmix:.55+.3*a,schp:90,drv:.05+.45*b,smix:.6,wid:1+.3*(c-.5),mono:120,monoA:.8,lu:-16+9*d,ceil:-1,lrl:.08})},
 {n:'PUNCH',m:['PUNCH','GRAVE','CLAQUE','SONIE'],f:(a,b,c,d)=>({tB:[2,-1.5,.5,-6],auto:.45,rng:5,st:[(b-.5)*8,0,(c-.5)*6,(c-.5)*2],thr:-14-8*a,ra:2+2.5*a,at:.03+.02*a,rl:.12,kn:4,cmix:.5+.35*a,schp:110,drv:.15+.2*a,smix:.5,wid:1.05,mono:130,monoA:.9,lu:-16+9*d,ceil:-1,lrl:.06})},
 {n:'CLUB',m:['SUB','PRESSION','LARGEUR','BRILLANCE'],f:(a,b,c,d)=>({tB:[3,-2,0,-4],auto:.5,rng:5,st:[(a-.5)*8,-1,0,(d-.5)*6],thr:-14-10*b,ra:2.5+2.5*b,at:.01,rl:.08,kn:4,cmix:.7+.25*b,schp:120,drv:.1+.3*d,smix:.5,wid:1+.6*c,mono:90+110*a,monoA:1,lu:-12+5*b,ceil:-.8,lrl:.05})},
 {n:'LO-FI CHAUD',m:['CHALEUR','USURE','POMPE','SONIE'],f:(a,b,c,d)=>({tB:[1,1.5,0,-10],auto:.4,rng:6,st:[0,1.5*b,0,-10*b],thr:-16-8*c,ra:2.5+5*c,at:.005,rl:.2+.4*c,kn:6,cmix:.45+.45*c,schp:60,drv:.3+.6*a,smix:.6+.3*a,wid:1-.5*b,mono:150,monoA:.6+.4*b,lu:-18+9*d,ceil:-1.2,lrl:.12})},
 {n:'AMBIENT',m:['ESPACE','DOUCEUR','PROFONDEUR','DYNAMIQUE'],f:(a,b,c,d)=>({tB:[0,-1,-.5,-4],auto:.35,rng:4,st:[(c-.5)*6,(c-.5)*3,-3*b,-4*b],thr:-24+8*d,ra:1.2+1.8*(1-d),at:.04,rl:.35,kn:10,cmix:.3+.5*(1-d),schp:80,drv:.05,smix:.3,wid:1+.8*a,mono:80,monoA:.5,lu:-16-4*d,ceil:-1,lrl:.15})},
 {n:'RADIO',m:['FORCE','CLARTÉ','GRAVE','LIMITE'],f:(a,b,c,d)=>({tB:[1,-2,1,-4],auto:.55,rng:5,st:[(c-.5)*6,-2*b,(b-.5)*6,(b-.5)*3],thr:-16-8*a,ra:3+3*a,at:.008,rl:.1,kn:4,cmix:.8+.15*a,schp:100,drv:.2+.3*a,smix:.6,wid:1.1,mono:140,monoA:.9,lu:-11+4*d,ceil:-1,lrl:.05})}];
const MSTR={st:null};
function mstrParams(){const M=Object.assign(mstrDef(),S.kit.mstr||{}),P=MPRE[M.pre|0]||MPRE[0],o=P.f(clamp(M.m0),clamp(M.m1),clamp(M.m2),clamp(M.m3));o.on=M.on?1:0;o.ag=1;return o;}
let mstSig='';
function postMst(){if(!G||!G.mst)return;const o=mstrParams(),s=JSON.stringify(o);if(!O&&s===mstSig&&G===LIVE)return;if(G===LIVE)mstSig=s;G.mst.port.postMessage({y:'P',p:o});}
/* TAMBOUR·5 — moteur · Batterie : rendu des sons, cache, Web Worker, déclenchement (drumHit).
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ BATTERIE : rendu et cache ============================ */
const CACHE=new Map(),LAST=new Map(),PEND=new Set(),ATTENTE=new Map();
// [CACHE] deux plafonds : le nombre de tampons (compatibilité) et surtout les OCTETS. Un rendu peut durer
// jusqu'à 4 s (soit ~768 Ko à 48 kHz en mono) : 160 tampons pouvaient approcher 120 Mo. 40 Mio est une
// valeur de départ prudente, à calibrer sur l'iPad le plus modeste (le processus web peut être tué pour mémoire).
const CACHE_MAX=160,CACHE_MAX_OCTETS=40*1024*1024,GESTE_MS=180;
let cacheOctets=0;
let batDernierReglage=0,WK=null;
// marque le début d'un geste de réglage : pendant GESTE_MS, le rendu du worker attend le relâchement
function batToucher(){batDernierReglage=typeof performance!=='undefined'?performance.now():0;}
try{if(typeof Worker!='undefined'&&typeof Blob!='undefined'){const src='const D=('+TB_DRUM_DSP.toString()+')();onmessage=e=>{const d=e.data;let o;try{o=D.render(d.P,d.sr);}catch(err){o=new Float32Array(1);}postMessage({key:d.key,v:d.v,nt:d.P.nt||0,sr:d.sr,o},[o.buffer]);};';
 WK=new Worker(URL.createObjectURL(new Blob([src],{type:'application/javascript'})));
 WK.onmessage=e=>{const d=e.data;PEND.delete(d.key);putBuf(d.key,d.v,d.nt,d.o,d.sr);};WK.onerror=()=>{WK=null;PEND.clear();};}}catch(e){WK=null;}
function mkBuf(d,sr){const b=new AudioBuffer({numberOfChannels:1,length:Math.max(1,d.length),sampleRate:sr});b.copyToChannel(d,0);return b;}
const octetsBuf=b=>b.length*b.numberOfChannels*4;
function putBuf(key,v,nt,d,sr){const b=mkBuf(d,sr),n=octetsBuf(b);
 if(CACHE.has(key)){cacheOctets-=octetsBuf(CACHE.get(key));CACHE.delete(key);}
 CACHE.set(key,b);cacheOctets+=n;
 while(CACHE.size>1&&(CACHE.size>CACHE_MAX||cacheOctets>CACHE_MAX_OCTETS)){
  const k=CACHE.keys().next().value;cacheOctets-=octetsBuf(CACHE.get(k));CACHE.delete(k);}
 if(CACHE.size===1&&cacheOctets>CACHE_MAX_OCTETS){CACHE.delete(key);cacheOctets-=n;}   // un seul tampon trop gros : ne pas le garder
 if(cacheOctets<0)cacheOctets=0;
 if(v!=null&&!O)LAST.set(v,{b,nt});return b;}
const RK=['tune','decay','p1','p2','click','punch','pcurve','sat','noise','ndec','ncol','crush'];
const estBruite=P=>!['fold','wt','simple','complex','zap','bbox'].includes(ALG[P.algo].id)||P.noise>0;
const cleBuf=(P,bruit,q)=>{q=q||400;return [q,SR,P.algo,P.mode,P.q,...RK.map(k=>Math.round((P[k]||0)*q)),P.nt||0,bruit].join(',');};
// pendant un geste, un seul rendu par piste est envoyé, GESTE_MS après le dernier mouvement, avec la clé exacte
function batProgrammer(v,P,bruit){const a=ATTENTE.get(v);if(a&&a.timer)clearTimeout(a.timer);
 const key=cleBuf(P,bruit,400);
 ATTENTE.set(v,{key,P:Object.assign({},P),timer:setTimeout(()=>{ATTENTE.delete(v);if(!WK||O||CACHE.has(key)||PEND.has(key))return;PEND.add(key);WK.postMessage({key,v,P,sr:SR});},GESTE_MS)});}
function batAnnuler(v){const a=ATTENTE.get(v);if(a){clearTimeout(a.timer);ATTENTE.delete(v);}}
function getBuf(v,P,async){const noisy=estBruite(P),bruit=noisy?(R()*2|0):0;
 const geste=!!(async&&!O&&batDernierReglage&&(typeof performance==='undefined'?0:performance.now())-batDernierReglage<GESTE_MS);
 const key=cleBuf(P,bruit,geste?100:400);
 let b=CACHE.get(key);if(b){CACHE.delete(key);CACHE.set(key,b);if(!O)LAST.set(v,{b,nt:P.nt||0});return{b,r:1};}
 if(async&&WK&&!O){const L=LAST.get(v);
  if(geste){batProgrammer(v,P,bruit);if(L)return{b:L.b,r:Math.pow(2,((P.nt||0)-L.nt)/12)};}
  else if(L){if(!PEND.has(key)){PEND.add(key);WK.postMessage({key,v,P,sr:SR});}return{b:L.b,r:Math.pow(2,((P.nt||0)-L.nt)/12)};}}
 if(!geste)batAnnuler(v);
 const tf=(typeof performance!=='undefined'?performance.now():0),d=DSP.render(P,SR);
 if(typeof DEVST!=='undefined'){DEVST.froid++;DEVST.froidMs+=(typeof performance!=='undefined'?performance.now():0)-tf;}
 return{b:putBuf(key,v,P.nt||0,d,SR),r:1};}
const precharger=()=>{if(!WK||!ctx||O||playing)return 0;let n=0;
 const demander=(v,P)=>{for(const b of (estBruite(P)?[0,1]:[0])){const key=cleBuf(P,b);if(CACHE.has(key)||PEND.has(key))continue;PEND.add(key);WK.postMessage({key,v,P,sr:SR});n++;}};
 for(let v=0;v<NV;v++){const kv=S.kit.v[v];if(!kv||kv.type!=='drum')continue;
  const P0={algo:kv.algo,mode:kv.mode,nt:0,q:S.quant};for(const k of RK)P0[k]=clamp(kv.p[k]);
  demander(v,P0);   // pad : note de base (nt 0), comme l'audition et le déclenchement à l'écran
  const T=S.pat.t[v],st=T.s.slice(0,T.len).find(x=>x.on);if(!st)continue;
  demander(v,Object.assign({},P0,{nt:(st.nt||0)+(st.tr||0)}));}
 return n;};
const VAR=[[0,0,0],[.6,.4,-.08],[-.5,-.3,.05],[.25,-.5,-.12]];
function drumHit(v,t,vel,lk,nt=0,gate=0){devLate(t);const kv=S.kit.v[v];
 if(kv.type!='drum'){const pl=playerOf(v);t=Math.max(t,ctx.currentTime);if(pl)pl.hit(v,t,vel,nt,API);emit({t,type:'hit',v});return;}
 const L=S.kit.lfo,P={algo:kv.algo,mode:kv.mode,nt,q:S.quant};
 for(const k of RK){let x=(lk&&lk[k]!=null)?lk[k]:kv.p[k];const di=DPN.indexOf(k);if(di>=0&&L.dest[v]==di+1)x+=lfoVal(t)*L.depth[v]*.5;P[k]=clamp(x);}
 if(lk&&lk.algo!=null){P.algo=lk.algo;P.mode=lk.mode||0;}
 if(kv.p.var>0){const o=VAR[R()*4|0],w=kv.p.var;P.tune=clamp(P.tune+o[0]*w*.03);P.decay=clamp(P.decay+o[1]*w*.08);vel*=1+o[2]*w*1.5;}
 const gb=getBuf(v,P,!!(playing&&!O)),src=ctx.createBufferSource(),g=ctx.createGain();t=Math.max(t,ctx.currentTime);
 src.buffer=gb.b;if(gb.r!==1)src.playbackRate.value=gb.r;g.gain.value=clamp(vel,0,1.5);src.connect(g);
 let out=g;const noeuds=[g];if(kv.p.velb>0){const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=800*Math.pow(24,1-kv.p.velb*(1-clamp(vel)));g.connect(f);out=f;noeuds.push(f);}
 if(kv.p.pan){const pn=ctx.createStereoPanner();pn.pan.value=kv.p.pan;out.connect(pn);out=pn;noeuds.push(pn);}
 out.connect(G.V[v].inp);src.start(t);
  // [GATE] tenu : le coup s'arrête au bout de la longueur demandée (fondu de 3 ms, aucun clic). La batterie n'a pas de
  // note-off : c'est ici, à la source, qu'on coupe — sinon le GATE ne faisait rien sur les quatre pistes de batterie.
  // gate (secondes) = DURÉE du pas (st.gt) transmise par le séquenceur, comme pour les synthés ; 0 = coup libre
  // (pad, pré-écoute) : seul l'effet GATE global (gateMul) le raccourcit alors.
  const gm=gateMul();
  let len=0;
  if(gate>0)len=Math.max(.02,gate*gm);
  else if(gm<.995){const Tv=S.pat.t[v],sd=base16()*((DIVS[Tv.div]||DIVS[0])/(MULS[Tv.mul]||MULS[0]));len=Math.max(.025,sd*gm);}
  if(len>0){
   try{g.gain.setTargetAtTime(0,t+len,.003);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-06-batterie', e); }try{src.stop(t+len+.02);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-06-batterie', e); }}
 const cur=G.V[v].cur,poly=Math.max(1,kv.poly|0),cut=(c,rl)=>{c.g.gain.setTargetAtTime(0,t,rl);try{c.src.stop(t+rl*8)}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-06-batterie', e); }};
 while(cur.length>=poly)cut(cur.shift(),.004);
 if(kv.choke)for(let j=0;j<NV;j++)if(j!=v&&S.kit.v[j].choke==kv.choke){const cj=G.V[j].cur;while(cj.length)cut(cj.shift(),.006);}
 cur.push({src,g});src.onended=()=>{const k=cur.findIndex(x=>x.src===src);if(k>=0)cur.splice(k,1);try{src.disconnect();}catch(e){/* source déjà arrêtée */}for(const n of noeuds){try{n.disconnect();}catch(e){/* nœud déjà déconnecté */}}};
 emit({t,type:'hit',v});}
/* TAMBOUR·5 — moteur · LFO des pistes batterie.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ LFO (pistes batterie) ============================ */
const lfoSt={ph:0,t:0};
function lfoHz(){const L=S.kit.lfo;return L.sync?(S.bpm/60)/LFOS[Math.min(6,Math.floor(L.rate*7))]:.1*Math.pow(200,L.rate);}
function lfoAdvance(now){lfoSt.ph+=(now-lfoSt.t)*lfoHz();lfoSt.t=now;}
function lfoVal(t){const ph=lfoSt.ph+(t-lfoSt.t)*lfoHz(),f=ph-Math.floor(ph),s=S.kit.lfo.shape*4,i=Math.floor(s),fr=s-i;
 const h=Math.sin(Math.floor(ph)*12.9898)*43758.5453,sh=(h-Math.floor(h))*2-1,W=[Math.sin(2*Math.PI*f),1-4*Math.abs(f-.5),2*f-1,f<.5?1:-1,sh];
 return i>=4?sh:W[i]*(1-fr)+W[i+1]*fr;}
const curLock=Array(NV).fill(null);
function effP(v,p,t){const lk=curLock[v];let x=(lk&&lk[p]!=null)?lk[p]:S.kit.v[v].p[p];const L=S.kit.lfo;if(L.dest[v]==DPN.indexOf(p)+1)x+=lfoVal(t)*L.depth[v]*.5;return clamp(x);}
function applyCont(now){if(!G||!G.moteur)return;for(let v=0;v<NV;v++){if(S.kit.v[v].type!='drum')continue;const t=G.moteur.noeud('t'+(v+1));if(!t)continue;const L=G.last[v],c=20*Math.pow(1000,effP(v,'cutoff',now)),d=effP(v,'drive',now),s=effP(v,'send',now),l=effP(v,'level',now);
 if(L.c==null||Math.abs(L.c-c)>.5){t.regler('cutoff',Math.min(c,SR*.45));L.c=c;}
 if(L.d!==d){t.regler('drive',d);L.d=d;}if(L.s!==s){t.regler('send',s);L.s=s;}if(L.l!==l){t.regler('level',l);L.l=l;}}}
/* TAMBOUR·5 — moteur · Pistes synthé : notes, réglages, moteur de chaque piste (setType).
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ PISTES SYNTHÉ ============================ */
function noteOn(i,note,vel=1,t){if(!ctx)return;const live=t==null;t=live?ctx.currentTime:t;
 if(KIND[i]=='drum'){drumHit(i,t,vel,null,note-60);return;}
 if(live&&arpNoteOn(i,note,clamp(vel)))return;   // [ARPÈGE] la note tenue nourrit l'arpège au lieu de sonner
 post(i,{y:'on',n:note,v:clamp(vel),t});emit({t,type:'on',v:i,n:note});}
function noteOff(i,note,t){if(!ctx||KIND[i]=='drum')return;if(t==null&&arpNoteOff(i,note))return;post(i,{y:'off',n:note,t:t==null?ctx.currentTime:t});}
function allOff(hard){const h=hard?1:0;for(let i=0;i<NV;i++){if(KIND[i]!=='drum')post(i,{y:'all',hard:h}); if(typeof arpCfg==='function'&&arpCfg(i).latch)arpClear(i);}for(const id in MODS){const pl=MODS[id].player;if(pl&&pl.allOff&&ctx)pl.allOff(API);}}
// [PANIQUE] coupe TOUT, y compris un arpège MAIN-TENU (MAINTIEN) qui continuerait à l'arrêt : le STOP ordinaire
// laisse l'arpège d'un accord réellement tenu, mais le bouton PANIQUE doit toujours rendre le silence.
function panicAll(){for(let i=0;i<NV;i++)arpClear(i);allOff(1);}
function setByPath(o,k,v){const ks=k.split('.');if(ks.length==2){const m=ks[0].match(/^op(\d)$/);if(m){o.ops[+m[1]-1][ks[1]]=v;return;}o[ks[0]][ks[1]]=v;return;}o[k]=v;}
function getByPath(o,k){const ks=k.split('.');if(ks.length==2){const m=ks[0].match(/^op(\d)$/);if(m)return o.ops[+m[1]-1][ks[1]];return o[ks[0]][ks[1]];}return o[k];}
function setParam(i,k,v,t){const kv=S.kit.v[i];
 if(k.startsWith('fx.')){if(!kv.fx)kv.fx=fxDef();const f=k.slice(3);kv.fx[f]=v;const V=G&&G.V[i];if(V&&V.ins&&!O){V.ins.port.postMessage({y:'p',k:f,v});V.fxs=JSON.stringify(kv.fx);}return;}
 if(kv.type=='drum'){if(['algo','mode','filt','choke','poly'].includes(k))kv[k]=v;else kv.p[k]=v;applyParamsSoon();return;}
 if(k.startsWith('mix.')){kv.mix[k.slice(4)]=v;applyParamsSoon();return;}
 if(k=='root'){kv.root=v;return;}
 setByPath(kv.p,k,v);if(k=='mods')post(i,{y:'P',p:clone(kv.p)});else post(i,t!=null?{y:'p',k,v,t}:{y:'p',k,v});}
function getParam(i,k){const kv=S.kit.v[i];if(k.startsWith('fx.'))return(kv.fx||FXDEF)[k.slice(3)];if(kv.type=='drum')return k in kv?kv[k]:kv.p[k];if(k.startsWith('mix.'))return kv.mix[k.slice(4)];if(k=='root')return kv.root;return getByPath(kv.p,k);}
function pushParams(i){if(KIND[i]!='drum')post(i,{y:'P',p:clone(S.kit.v[i].p)});}
function pushAllParams(){syncKinds();for(let i=0;i<NV;i++)pushParams(i);}
// [modules] moteur de chaque piste : KIND (famille), NAMES (nom des pistes 5–8) et nœud du worklet suivent le son de la piste
function syncKinds(){for(let i=0;i<NV;i++){const kv=S.kit.v[i];KIND[i]=kv.type;NAMES[i]=TNAMES[kv.type]||(modOf(kv.type)&&(modOf(kv.type).court||modOf(kv.type).n))||kv.type.toUpperCase();syncNode(i);}}
function syncNode(i){if(!ctx||O||!LIVE||G!==LIVE)return;const kv=S.kit.v[i],wk=!playerOf(i)&&kv.type!='drum',n=nodes[i];
 if(n&&(!wk||n._kind!==kv.type)){try{if(n._nouveau){n.toutesNotesOff();n.sorties.out.disconnect();}else{n.port.postMessage({y:'all'});n.disconnect();}}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-08-pistes-synthe', e); }nodes[i]=null;}
 if(wk&&!nodes[i])mkNode(i);}
// [BUNDLE] périmètre sonore du rôle : null = tous (rôles historiques), sinon liste blanche de types de son.
// RYTHME : drum + acoustique. SYNTHÉ : acid + bassline + fm + nappe + acoustique. Tout le reste est verrouillé ici.
let SONS_ROLE = null, KIT_ROLE = null, ROUTAGE_ROLE = null;
function perimetreSons(sons, kitRole, routage) {
  ROUTAGE_ROLE = routage === 'rythme' || routage === 'synthe' ? routage : null;
  if (typeof TB_AUDIO !== 'undefined' && TB_AUDIO.plan) TB_AUDIO.plan.role = ROUTAGE_ROLE || 'tout';
  if (!Array.isArray(sons) || !sons.length) { SONS_ROLE = null; KIT_ROLE = null; return null; }
  SONS_ROLE = sons.filter((x, i, a) => typeof x === 'string' && a.indexOf(x) === i);
  KIT_ROLE = Array.isArray(kitRole) ? kitRole.slice() : null;
  return SONS_ROLE.slice();
}
function sonPermis(id) { return !SONS_ROLE || SONS_ROLE.indexOf(id) >= 0; }
// moteurs possibles : rôles historiques = tous les modules sur les 8 pistes, BATTERIE sur les pistes 1–4 ;
// rôles du bundle = uniquement la liste blanche du rôle (BATTERIE sur les 8 pistes de RYTHME).
// (le moteur affiche quand même BATTERIE sur une piste où ce son est déjà chargé, pour ne pas laisser un choix vide)
function typesOf(i){
 const L=[],vu={};
 const ajoute=(id,n)=>{if(vu[id]||!sonPermis(id))return;vu[id]=1;L.push({id,n});};
 const drumPossible=SONS_ROLE?sonPermis('drum'):(i<4||S.kit.v[i].type==='drum');
 if(drumPossible)ajoute('drum',TNAMES.drum);
 ['voix','fm','animal','nappe'].forEach(id=>ajoute(id,TNAMES[id]));
 for(const id in MODS)if(!MODS[id].masque||S.kit.v[i].type===id)ajoute(id,MODS[id].n);
 return L;
}
// [MÉMOIRE] un son candidat est validé en entier avant toute affectation : `voice.set` ne laisse jamais la piste à moitié changée
function voiceOK(o,type){if(!o||typeof o!=='object'||Array.isArray(o))return false;if(typeof o.type!=='string'||!o.type)return false;
 if(type&&o.type!==type)return false;if(!o.p||typeof o.p!=='object'||Array.isArray(o.p))return false;
 if(o.fx!=null&&(typeof o.fx!=='object'||Array.isArray(o.fx)))return false;if(o.mix!=null&&(typeof o.mix!=='object'||Array.isArray(o.mix)))return false;return true;}
function setType(i,type){const kv=S.kit.v[i];if(kv.type===type||!typesOf(i).some(x=>x.id===type))return false;
 let nk;const lvl=kv.type=='drum'?{drive:kv.p.drive||0,send:kv.p.send||0,level:kv.p.level==null?.7:kv.p.level}:clone(kv.mix||{drive:0,send:0,level:.7});
 if(type=='drum'){nk=drumDef(['fold','complex','reso','nhat'][i%4],0,0);Object.assign(nk.p,{drive:lvl.drive,send:lvl.send,level:lvl.level});}
 else{const m=modOf(type),mix=kv.type=='drum'?Object.assign({drive:0},m&&m.mix||{},{level:lvl.level,send:lvl.send}):lvl;nk=synthDef(type,m&&m.root!=null?m.root:ROOTS[type]||60,mix);}
 nk.fx=Object.assign(fxDef(),kv.fx||{});const pl=playerOf(i);if(pl&&pl.allOff&&ctx)pl.allOff(API,i);
 S.kit.v[i]=nk;syncKinds();pushParams(i);applyParams();emit({type:'kit',v:i});return true;}
// [BUNDLE] un son chargé hors rôle (état historique, projet, pattern, kit) est remplacé par le son de départ du rôle
// pour cette piste. Les autres pistes ne bougent pas. Retourne le nombre de pistes remplacées.
function voixDeDepartRole(i,t){
 if(t==='drum')return drumDef(['fold','complex','reso','nhat'][i%4],0,0);
 const m=modOf(t);return synthDef(t,m&&m.root!=null?m.root:ROOTS[t]||60,Object.assign({drive:0},m&&m.mix||{}));
}
function normaliserSonsRole(){if(!SONS_ROLE)return 0;let n=0;
 for(let i=0;i<NV;i++){const kv=S.kit.v[i];if(kv&&sonPermis(kv.type))continue;
  const t=Array.isArray(KIT_ROLE)&&sonPermis(KIT_ROLE[i])?KIT_ROLE[i]:SONS_ROLE[0];if(setType(i,t))n++;}
 if(n){commit();emit({type:'kit',v:-1});}return n;}
function setFx(path,v){const[a,b]=path.split('.');S.kit[a][b]=v;applyParamsSoon();}
// noms des boutons selon le mode (pour la future interface et les contrôleurs)
function labels(i){const kv=S.kit.v[i],m=modOf(kv.type);if(m&&m.labels)return typeof m.labels=='function'?m.labels(kv):m.labels;if(kv.type=='animal')return ALABELS[AMODES[kv.p.mode|0]];if(kv.type=='voix')return kv.p.lang>0?VLABELS.words:VLABELS.off;
 if(kv.type=='drum')return[['algo','mode','tune','decay'],['p1','p2','click','noise']];if(kv.type=='fm')return[['alg','op1.ratio','op2.ratio','op2.lvl'],['op3.lvl','op4.lvl','op4.fb','bright']];return[['eng','chord','det','uni'],['cut','res','evo','chorus']];}
/* TAMBOUR·5 — moteur · Séquenceur : lecture des pas de chaque piste (stepTrack).
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ SÉQUENCEUR ============================ */
const trk=Array.from({length:NV},()=>({tick:0,next:0,lk:null,cp:0,cs:0,cyc:0,con:0})),master={tick:0,next:0,c0:0,cyc:0};let timer=null,playing=0,auHook=null,muHook=null;
// [FREEZE · TAMBOUR VINYLE] masque des pistes dont le clip est sélectionné sur les pads du bas. La piste est MUETTE
// dans le séquenceur mais r.tick / master.next continuent d'avancer (le moteur ne s'arrête pas).
let SEQ_FREEZE_MUTE=0;
const base16=()=>60/S.bpm/4;
const listeners=[];function emit(e){for(const f of listeners)try{f(e)}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-09-sequenceur', e); }}
// [MOTIFS] longueur de la chaîne active (cases jusqu'au premier 0), 0 si la chaîne est coupée ou vide
function chainLen(T){if(!T.chainOn||!Array.isArray(T.chain)||!Array.isArray(T.slots))return 0;const z=T.chain.findIndex(x=>!x);return z<0?T.chain.length:z;}
function stepTrack(i,T,r){
 // [MOTIFS] chaîne active : la piste lit le motif de la case en cours (pas + longueur) ; motif vide → grille de la piste
 const cn=chainLen(T);let steps=T.s,L=T.len,sl=-1;
 if(cn){if(!r.con||r.cp>=cn||r.cs>r.tick){r.cp=0;r.cs=r.tick;r.cyc=0;}const id=T.chain[r.cp]|0,m=T.slots[id-1],q=m&&(m.trk||m);if(q&&Array.isArray(q.s)&&q.s.length){steps=q.s;L=q.len||T.len;sl=id-1;}}
 r.con=cn?1:0;
 const lt=cn?r.tick-r.cs:r.tick;
 // [SÉQUENCEUR] une résolution absente ou hors bornes (projet ancien, motif importé) donnait DIVS[undefined]
 // → dur = NaN → r.next = NaN → la piste ne planifiait plus JAMAIS (JOUER continuait, lui). On retombe sur 1/16.
 const dv=DIVS[T.div]||DIVS[0], mu=MULS[T.mul]||MULS[0];
 const dur=base16()*dv/mu;
 let Lf=L; if(!isFinite(Lf)||Lf<1)Lf=16;   // longueur absente/corrompue : 16 pas au lieu de NaN
 const len=Math.max(1,Math.min(Lf,steps.length)),k=lt%len;let pos;
 if(T.mode==0)pos=k;else if(T.mode==1)pos=len-1-k;else if(T.mode==2){const per=Math.max(1,2*len-2),q=lt%per;pos=q<len?q:per-q;}else pos=Math.floor(R()*len);
 const pass=cn?r.cyc:Math.floor(r.tick/len);let t=r.next;if(r.tick%2==1)t+=S.pat.shuf*.5*dur;
 const st=steps[pos];emit({t,type:'pos',v:i,pos,d:dur,slot:sl,chain:cn?r.cp:-1});
 // [interface] courbes d'automation : le crochet programme les réglages des synthés dans le pas et rend les verrous des batteries
 const al=auHook?auHook(i,pos,t,dur):null,mh=muHook?muHook(i,pos):null,muted=(mh==null?T.mute:mh)||!actOK(i)||!!((SEQ_FREEZE_MUTE>>i)&1);
 if(S.lay)layHits(i,pos,t,dur,pass,muted);
  if(st.on&&!muted){const tr=st.tr|0,[N,Dd]=ODDS[st.odds]||ODDS[0];const pr=PROBS[st.pr]==null?100:PROBS[st.pr];
  if(pass%Dd<N&&R()*100<pr){let vel=st.acc?1:.72;
   if(T.grv&&S.pat.grv>0){const g=S.pat.galgo==3?R():GROOVE[S.pat.galgo][pos%16];vel*=1-S.pat.grv*(1-g)*.8;}
   const rat=Math.max(1,st.rat|0||1);
    // [SMART] un pas « figure intelligente » rejoue les événements enregistrés (accords, roulements, flams…)
    const sm=Array.isArray(st.sm)&&st.sm.length?st.sm:null;
     if(KIND[i]=='drum'){const kv=S.kit.v[i],lk=al?Object.assign(al,st.lk||{}):st.lk;curLock[i]=lk;
      // [GATE] la DURÉE du pas (st.gt) vaut aussi pour la batterie : même calcul que les synthés (pas × 0,92) ;
      // un ratchet garde un coup par sous-pas. Sans durée écrite (st.gt absent), le pas dure un pas entier.
      if(sm){for(const e of sm){if(!e)continue;const dn=stepNote(i,kv,(e.nt||0)+tr);drumHit(i,t+Math.max(0,+e.o||0)*dur,vel*Math.max(0,Math.min(1,e.v==null?1:+e.v)),lk,dn,(e.g==null?(st.gt||1):e.g)*dur*.92);}}
      else{const dn=stepNote(i,kv,(st.nt||0)+tr);for(let j=0;j<rat;j++)drumHit(i,t+j*dur/rat,vel*(j?.85:1),lk,dn,rat>1?dur/rat*.8:(st.gt||1)*dur*.92);}}
    else{const kv=S.kit.v[i];
     // locks : valeurs envoyées au début du pas, puis rétablies au pas suivant
     if(r.lk){for(const x in r.lk)post(i,{y:'p',k:x,v:getByPath(kv.p,x),t:t-.0005});r.lk=null;}
     if(st.lk){for(const x in st.lk)post(i,{y:'p',k:x,v:st.lk[x],t:t-.0004});r.lk=st.lk;}
     if(sm){for(const e of sm){if(!e)continue;const n=stepNote(i,kv,(e.nt||0)+tr),tj=t+Math.max(0,+e.o||0)*dur;const gd=Math.max(.02,(e.g==null?(st.gt||1):e.g)*dur*.92*gateMul());post(i,{y:'on',n,v:vel*Math.max(0,Math.min(1,e.v==null?1:+e.v)),t:tj});post(i,{y:'off',n,t:tj+gd});emit({t:tj,type:'on',v:i,n});}}
     else{const n=stepNote(i,kv,(st.nt||0)+tr);
      // [GATE] gd = durée du pas × longueur écrite du pas ; tenu, le GATE raccourcit la note (voir gateMul)
      const gd=Math.max(.02,(st.gt||1)*dur*.92*gateMul());
      for(let j=0;j<rat;j++){const tj=t+j*dur/rat;post(i,{y:'on',n,v:vel*(j?.85:1),t:tj});post(i,{y:'off',n,t:tj+(rat>1?dur/rat*.8:gd)});}
      emit({t,type:'on',v:i,n});}}}}
 r.tick++;r.next+=dur;
 // [MOTIFS] fin du motif (aller-retour compris) : case suivante ; au bout de la chaîne, on repart de la première (r.cyc compte les tours, pour les odds)
 if(cn){const span=T.mode==2?Math.max(1,2*len-2):len;if(r.tick-r.cs>=span){r.cs=r.tick;r.cp++;if(r.cp>=cn){r.cp=0;r.cyc++;}}}}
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
/* TAMBOUR·5 — moteur · Transport : programmation (sched), lecture, arrêt, horloge des effets, tempo.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
function nextBar(){const q=master.tick%16;return master.next+(q?16-q:0)*base16();}
// [LANCEMENT] quand le pattern demandé part : 0 LIBRE (au pas suivant, sans revenir au début), 1 au temps suivant (sans revenir au début),
// 2 / 3 / 4 = à la prochaine mesure, 2 mesures, 4 mesures (le pattern repart du début), 5 = à la fin du pattern en cours
const LAUNCH_N=['LIBRE','1 TEMPS','1 MESURE','2 MESURES','4 MESURES','FIN DU PATTERN'];
function launchAt(){const m=S.launch==null?2:S.launch|0,cyc=16*Math.ceil(Math.max(...S.pat.t.map(x=>x.len))/16),q=[1,4,16,32,64,cyc][m]||16,
 rel=m===5?master.c0:0,r=((master.tick-rel)%q+q)%q;return master.next+(r?q-r:0)*base16();}
function onCycle(t){master.cyc++;const kv=S.kit.v[4];if(kv.p.lang>0&&kv.p.loop>0&&master.cyc%kv.p.loop==0)post(4,{y:'syl',i:0,t});}
function sched(hz){hz=hz==null?ctx.currentTime+lookAhead():hz;if(!O)postPfxCfg();
 if(pend>=0){const tb=launchAt();if(tb<hz){schedTo(tb);const k=pend;pend=-1;swapPat(k);if((S.launch==null?2:S.launch|0)>=2){trk.forEach(r=>{r.tick=0;r.next=tb;r.lk=null;r.cp=0;r.cs=0;r.cyc=0;r.con=0});master.c0=master.tick;master.cyc=0;}emit({type:'slot',k,t:tb});if(typeof djTam2Go==='function')djTam2Go(tb);}}
 schedTo(hz);}
function schedTo(hz){
 while(master.next<hz){const cyc=16*Math.ceil(Math.max(...S.pat.t.map(x=>x.len))/16);
  const mt=master.tick-master.c0;if(mt>0&&mt%cyc==0)onCycle(master.next);if(master.tick%4==0){emit({t:master.next,type:'beat'});if(!O&&METRO.mode&&(METRO.mode==1||recFlag))click(master.next,master.tick%16==0);}master.tick++;master.next+=base16();}
 S.pat.t.forEach((T,i)=>{const r=trk[i];if(!isFinite(r.next))r.next=master.next;let guard=0;while(r.next<hz&&guard++<4096)stepTrack(i,T,r);});
 if(!O){lfoAdvance(ctx.currentTime);applyCont(ctx.currentTime);arpSched(hz);}}
function begin(t0){trk.forEach(r=>{r.tick=0;r.next=t0;r.lk=null;r.cp=0;r.cs=0;r.cyc=0;r.con=0});master.tick=0;master.c0=0;master.cyc=0;master.next=t0;
 lfoAdvance(ctx.currentTime);if(S.kit.lfo.sync)lfoSt.ph=-(t0-lfoSt.t)*lfoHz();}
function prime(){for(let v=0;v<NV;v++){if(LAST.has(v)||S.kit.v[v].type!='drum')continue;const T=S.pat.t[v],st=T.s.slice(0,T.len).find(x=>x.on);if(!st)continue;const kv=S.kit.v[v],P={algo:kv.algo,mode:kv.mode,nt:(st.nt||0)+(st.tr||0),q:S.quant};for(const k of RK)P[k]=clamp(kv.p[k]);getBuf(v,P,false);}}
async function play(){await init();await sessionLecture();if(playing)stop();prime();begin(ctx.currentTime+.08);playing=1;if(typeof djTam2Go==='function')djTam2Go(master.next);arpResync();timer=setInterval(()=>sched(),25);sched();postClk();}
function stop(){playing=0;clearInterval(timer);timer=null;allOff();curLock.fill(null);if(pend>=0){const k=pend;pend=-1;swapPat(k);}postClk();arpEnsure();}
// [interface] tempo et origine de la grille pour les effets calés sur le tempo (effets de jeu, LFO des inserts)
const pfxCfg=()=>Object.assign(pfxpDef(),S.kit.pfxp||{},{shuf:S.pat.shuf||0});let pfxSig='';
function postPfxCfg(){if(!G||!G.pfx)return;const c=pfxCfg(),s=JSON.stringify(c);if(G===LIVE&&s===pfxSig)return;if(G===LIVE)pfxSig=s;G.pfx.port.postMessage({y:'cfg',cf:c});if(G.djfx)G.djfx.port.postMessage({y:'cfg',cf:c});}
function postClk(){if(!G||O||!ctx)return;const run=playing?1:0,t0=run?master.next-master.tick*base16():ctx.currentTime,m={y:'clk',bpm:S.bpm,t0,run,shuf:S.pat.shuf||0};
 if(G.pfx)G.pfx.port.postMessage(m);if(G.djfx)G.djfx.port.postMessage(m);for(const V of G.V)if(V.ins)V.ins.port.postMessage(m);
 // les platines DJ reçoivent la même horloge (PLL de phase du worklet tb-deck) : appel à 25-dj.js (même portée, déclaration hissée)
 postClkDj();}
function resyncTrack(i){if(!playing)return;const T=S.pat.t[i],r=trk[i],k=DIVS[T.div]/MULS[T.mul],p=master.tick-master.c0;r.tick=Math.max(0,Math.ceil(p/k-1e-6));r.next=master.next+(r.tick*k-p)*base16();r.cs=r.tick;}
function setBpm(b){S.bpm=clamp(b,20,420);applyParamsSoon();postClk();}
// [HORLOGE MIDI] suivre un maître : F8 = 24 impulsions par noire · FA départ · FB reprise · FC arrêt · F2 position (double croches)
// Les impulsions arrivent HORODATÉES par le pilote (e.timeStamp, même base que performance.now()) : le tempo se mesure sur cet
// horodatage (sans la gigue des minuteurs), la phase se ramène sur l'horloge audio. À chaque double croche (6 impulsions) on mesure
// l'écart de phase et on le rattrape par de petites corrections bornées (jamais de saut) ; au-delà d'un quart de temps on ré-ancre.
const EXT={on:0,wait:0,cont:0,n:0,p0:0,lastAt:0,per:[],pos:0,posSet:0,err:[],bpmSet:0,bpmE:0,bpmB:0,offB:[],offI:0,off:0,tsMode:-1,anc:0,trans:0,transN:0};
const extMed=(a)=>{const s=a.slice().sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
function extVide(){EXT.wait=0;EXT.per=[];EXT.err=[];EXT.lastAt=0;EXT.bpmSet=0;EXT.bpmE=0;EXT.bpmB=0;EXT.offB=[];EXT.offI=0;EXT.off=0;EXT.tsMode=-1;EXT.anc=0;EXT.trans=0;EXT.transN=0;}
function extFollow(on){on=on?1:0;if(EXT.on===on)return;EXT.on=on;extVide();}
function extSpp(v){EXT.pos=Math.max(0,v|0);EXT.posSet=1;}
function extStart(){if(!EXT.on)return;init();if(playing)stop();EXT.cont=0;EXT.n=0;extVide();EXT.wait=1;}
function extCont(){if(!EXT.on||playing)return;init();EXT.cont=1;EXT.n=0;extVide();EXT.wait=1;}
function extStop(){if(!EXT.on)return;EXT.wait=0;if(playing)stop();}
// la lecture part (ou repart) sur cette impulsion ; une position reçue par F2 avant le départ est prise en compte
function extRun(tp){
 if(!EXT.cont){prime();begin(tp);}
 if(EXT.posSet){master.tick=EXT.pos|0;EXT.posSet=0;}
 playing=1;master.next=tp;EXT.p0=master.tick;
 S.pat.t.forEach((T,i)=>resyncTrack(i));arpResync();
 clearInterval(timer);timer=setInterval(()=>sched(),25);sched();postClk();
}
// t = DOMHighResTimeStamp du pilote MIDI (performance.now) ; sans t : heure d'arrivée (ctx.currentTime), comportement d'avant.
function extPulse(t){
 if(!EXT.on||!ctx)return;
 // heure audio de la phase : l'horodatage du pilote est ramené sur ctx.currentTime. currentTime est rafraîchi par blocs (≈10 ms
 // ici) : « performance.now() − currentTime × 1000 » oscille donc ; on en garde le minimum récent, la vraie correspondance des
 // deux horloges (acquise sur les 16 premières impulsions, puis suivie à pas minuscules). Sans cela la conversion ajouterait
 // une gigue de plusieurs ms à chaque impulsion.
 const now=ctx.currentTime,perf=performance.now();let when,hasT=t!=null;
 if(hasT){const raw=perf-now*1000,B=EXT.offB;
  if(B.length<32)B.push(raw);else{B[EXT.offI]=raw;EXT.offI=(EXT.offI+1)%32;}
  let off=EXT.off;
  if(!off&&B.length>=16){off=Infinity;for(let i=0;i<B.length;i++){const v=B[i];if(v<off)off=v;}EXT.off=off;}
  else if(off){let m=Infinity;for(let i=0;i<B.length;i++){const v=B[i];if(v<m)m=v;}
   // la correspondance dérive très lentement : on la suit à pas minuscules (jamais de saut qui fausserait les intervalles)
   EXT.off=off+(m-off)*.002;off=EXT.off;}
  // avant que la correspondance soit connue : formule simple (l'heure d'arrivée audio sert de repli)
  when=off?clamp((t-off)/1000,now-.25,now+.05):clamp(now-(perf-t)/1000,now-.25,now+.05);
 }else when=now;
 // la conversion n'est fiable qu'une fois la correspondance acquise : l'historique de tempo et la phase attendent ce moment
 const pret=!hasT||!!EXT.off;
 // instant de référence du tempo : horodatage du pilote (monotone) quand il existe, sinon heure d'arrivée audio
 const at=hasT?t/1000:when;
 if(EXT.tsMode!==hasT){EXT.tsMode=hasT;EXT.per=[];EXT.err=[];EXT.lastAt=0;EXT.bpmSet=0;EXT.bpmE=0;EXT.anc=0;EXT.trans=0;EXT.transN=0;EXT.bpmB=0;}
 // plus d'une seconde sans impulsion (station arrêtée sans FC, câble) : on repart de l'historique, sans arrêter la lecture
 if(EXT.lastAt&&at-EXT.lastAt>1){EXT.per=[];EXT.err=[];EXT.lastAt=0;EXT.bpmSet=0;EXT.bpmE=0;EXT.anc=0;EXT.trans=0;EXT.transN=0;EXT.bpmB=0;}
 let pas=1;                                              // impulsions attendues depuis la précédente (2+ si une a été manquée)
 if(pret){
  // intervalle : doublons/rafales (<2 ms) et valeurs à plus de 30 % de la médiane écartés. Un intervalle de 2×, 3× ou 4× la
  // médiane signale une impulsion PERDUE : on avance d'autant le compteur de phase (sinon la cible de phase restait une
  // impulsion en retard, d'où ~20 ms d'écart permanent après chaque perte).
  if(EXT.lastAt){const d=at-EXT.lastAt,med=EXT.per.length>=3?extMed(EXT.per):0;
   if(d>=.002&&d<.5){
    if(med&&d>med*1.5){const m=Math.round(d/med);if(m>=2&&m<=4&&Math.abs(d-med*m)<=med*.3)pas=m;}
    if(!med||Math.abs(d-med)<=med*.3){EXT.per.push(d);if(EXT.per.length>24)EXT.per.shift();}}}
  EXT.lastAt=at;
  // tempo : moyenne des 24 derniers intervalles filtrés, arrondie à 0,05 BPM. Le bruit de gigue du pilote (±3 ms) ne doit pas
  // devenir un changement de tempo : on lisse (0,04 par impulsion). Un écart franc (>1,6 BPM) ouvre un suivi rapide (0,65 par
  // impulsion) qui saute d'abord la moitié de l'écart, jusqu'au retour à moins de 0,10 BPM : rapide à rattraper, calme ensuite.
  if(EXT.per.length>=24){const avg=EXT.per.reduce((a,b)=>a+b,0)/EXT.per.length,b=clamp(Math.round(60/(avg*24)*20)/20,20,420);
   if(!EXT.bpmSet)EXT.bpmE=b;
   else{const bAv=EXT.bpmB?EXT.bpmB+(b-EXT.bpmB)*.25:b;EXT.bpmB=bAv;
    if(EXT.trans){EXT.bpmE+=(bAv-EXT.bpmE)*.65;if(Math.abs(bAv-EXT.bpmE)<.1){if(++EXT.transN>=2)EXT.trans=0;}else EXT.transN=0;}
    else{EXT.bpmE+=(b-EXT.bpmE)*.04;if(Math.abs(b-S.bpm)>1.6){EXT.trans=1;EXT.transN=0;EXT.bpmE+=(bAv-EXT.bpmE)*.45;}}}
   const nb=clamp(Math.round(EXT.bpmE*20)/20,20,420);
   if(!EXT.bpmSet||Math.abs(nb-S.bpm)>.08){EXT.bpmSet=1;if(Math.abs(nb-S.bpm)>.0001)setBpm(nb);}}
 }
 if(EXT.wait){EXT.wait=0;extRun(when);EXT.n=1;return;}
 if(!playing)return;
 const n=EXT.n;EXT.n+=pas;
 if(n%6)return;
 if(!pret){EXT.anc=0;return;}
 const kk=master.tick+(when-master.next)/base16(),tgt=EXT.p0+n/6,d=kk-tgt;
 // première mesure fiable : on prend la phase telle quelle (la correspondance des horloges vient d'être acquise)
 if(!EXT.anc){EXT.anc=1;EXT.p0=Math.round(kk)-n/6;EXT.err=[];return;}
 // plus d'un quart de temps d'écart (d est en doubles croches) : impulsion manquée ou transport décalé → on ré-ancre, on ne saute pas
 if(Math.abs(d)>1){EXT.p0=Math.round(kk)-n/6;EXT.err=[];return;}
 // erreur en secondes, moyenne des 3 dernières mesures, zone morte 1,5 ms, correction bornée à ±1,5 ms par correction
 EXT.err.push(d*base16());if(EXT.err.length>3)EXT.err.shift();
 const e=EXT.err.reduce((a,b)=>a+b,0)/EXT.err.length;
 if(Math.abs(e)<=.0015)return;
 djShiftTransport(clamp(e*.5,-.0015,.0015));
}
/* TAMBOUR·5 — moteur · Tonalité : gammes, note racine, transposition.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ TONALITÉ ============================ */
// une note racine (0 = do … 11 = si) et une gamme ; à la lecture, chaque note des pistes mélodiques est ramenée sur la gamme
const TONAL=[{n:'Majeur',s:'MAJ',i:[0,2,4,5,7,9,11]},{n:'Mineur',s:'MIN',i:[0,2,3,5,7,8,10]},{n:'Mineur harm.',s:'MIN H',i:[0,2,3,5,7,8,11]},{n:'Dorien',s:'DOR',i:[0,2,3,5,7,9,10]},
 {n:'Phrygien',s:'PHRY',i:[0,1,3,5,7,8,10]},{n:'Lydien',s:'LYD',i:[0,2,4,6,7,9,11]},{n:'Mixolydien',s:'MIXO',i:[0,2,4,5,7,9,10]},{n:'Penta maj.',s:'PENT+',i:[0,2,4,7,9]},{n:'Penta min.',s:'PENT−',i:[0,3,5,7,10]},
 {n:'Blues',s:'BLUES',i:[0,3,5,6,7,10]},{n:'Hijaz',s:'HIJAZ',i:[0,1,4,5,7,8,10]},{n:'Japonaise',s:'JAP',i:[0,1,5,7,8]},{n:'Par tons',s:'TONS',i:[0,2,4,6,8,10]},{n:'Chromatique',s:'CHROM',i:[0,1,2,3,4,5,6,7,8,9,10,11]}];
const NOTES_FR=['DO','DO♯','RÉ','MI♭','MI','FA','FA♯','SOL','LA♭','LA','SI♭','SI'];
const TON=()=>{const p=S.pat;if(!p.ton)p.ton={on:0,root:0,sc:0,drums:1};return p.ton;};
// note la plus proche dans la gamme (à égalité : la plus grave)
// R = racine maîtresse de la piste (kv.mr) ; absente → racine globale de la séquence
function snapAbs(n,R){const T=TON();if(!T.on)return n;const sc=(TONAL[T.sc]||TONAL[0]).i,r=(R==null?T.root:R)|0,rel=n-r,o=Math.floor(rel/12),pc=rel-o*12;
 let best=0,bd=99;for(const d of sc.concat([12]))for(const x of[d,d-12]){const dd=Math.abs(pc-x);if(dd<bd){bd=dd;best=x;}}return r+o*12+best;}
const inKey=n=>{const T=TON();if(!T.on)return true;const sc=(TONAL[T.sc]||TONAL[0]).i,pc=((n-(T.root|0))%12+12)%12;return sc.includes(pc);};
// hauteur de base d'une piste de batterie (note MIDI, avec décimales)
function drumNote(i){const kv=S.kit.v[i];if(kv.type!='drum')return 60;const A=ALG[kv.algo],[lo,hi]=A.rg||[200,2000],f=lo*Math.pow(hi/lo,kv.p.tune);return 69+12*Math.log2(f/440);}
// accorde les batteries : leur hauteur de base passe sur la note de la gamme la plus proche (à la demande, annulable)
function tuneDrums(){if(!TON().on)return;for(let i=0;i<NV;i++){const kv=S.kit.v[i];if(kv.type!='drum'||ALG[kv.algo].mul)continue;
 const A=ALG[kv.algo],[lo,hi]=A.rg||[200,2000],m=snapAbs(Math.round(drumNote(i)),kv.mr),f=440*Math.pow(2,(m-69)/12);kv.p.tune=clamp(Math.log(f/lo)/Math.log(hi/lo));}applyParams();}
function setTonal(o){const T=TON();Object.assign(T,o||{});T.root=((T.root|0)%12+12)%12;T.sc=clamp(T.sc|0,0,TONAL.length-1);if(T.on&&T.drums&&o&&('root' in o||'sc' in o||'on' in o||'drums' in o))tuneDrums();emit({type:'ton'});return T;}
// note jouée par un pas : piste mélodique → gamme ; batterie → décalage ramené sur la gamme à partir de sa hauteur de base
// transposition de toute la séquence (pistes 5 à 8), en demi-tons ; avec la tonalité, la note racine suit
const TR=()=>S.pat.tr|0;
// [TRANSPOSE MOTIF] transposition propre à la piste (motif), cumulée avec la transposition globale
const TRKTR=i=>{const T=S.pat.t[i];return (T&&T.tr|0)||0;};
function transpose(d){d=Math.round(d)|0;const v=clamp(TR()+d,-48,48),dd=v-TR();if(!dd)return v;S.pat.tr=v;const T=TON();if(T.on&&dd%12)setTonal({root:T.root+dd});emit({type:'ton'});return v;}
function motifTranspose(i,d){const T=S.pat.t[i];if(!T)return 0;d=Math.round(d)|0;T.tr=clamp((T.tr|0)+d,-48,48);emit({type:'ton'});return T.tr|0;}
function motifTransposeReset(i){const T=S.pat.t[i];if(T)T.tr=0;emit({type:'ton'});return 0;}
// [PADS] piste qui joue une banque de pads au clavier (chaque note = un pad) : ses notes ne bougent ni avec la gamme ni avec la transposition
function noteFixe(kv){const md=MODS[kv.type];return !!(md&&md.fixe&&md.fixe(kv));}
function stepNote(i,kv,nt){if(KIND[i]!='drum'&&noteFixe(kv))return kv.root+nt;const mt=KIND[i]=='drum'?0:TRKTR(i);
 if(!TON().on)return KIND[i]=='drum'?nt:kv.root+nt+TR()+mt;
 if(KIND[i]=='drum'){if(!nt)return 0;const b=Math.round(drumNote(i));return snapAbs(b+nt,kv.mr)-b;}return snapAbs(kv.root+nt+TR()+mt,kv.mr);}
/* TAMBOUR·5 — moteur · Aléatoire : sons et séquences au hasard.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ ALÉATOIRE ============================ */
const SCALES=[[0,3,5,7,10],[0,2,3,5,7,8,10],[0,2,4,7,9],[0,2,3,7,8]];
function applyRanges(i,r,keepBase,w){const kv=S.kit.v[i];const p=keepBase?kv.p:Object.assign(DEFS[kv.type](),{});
 for(const k in r){const x=STY.wval(r[k],k,w);if(k=='root'){kv.root=x;continue;}setByPath(p,k,x);}kv.p=p;}
function styles(i){const md=modOf(S.kit.v[i].type);if(md)return{styles:Object.keys(md.styles||{}).map(k=>({id:k,n:md.styles[k].n}))};const t=KIND[i];const m=t=='drum'?STY.DRUM:t=='voix'?STY.VSTY:t=='animal'?STY.ASTY:t=='nappe'?STY.NSTY:STY.FSTY;
 const o=Object.keys(m).map(k=>({id:k,n:m[k].n}));return t=='drum'?{styles:o,caracteres:Object.keys(STY.CHAR).map(k=>({id:k,n:STY.CHAR[k].n}))}:{styles:o};}
// [modules] réglages neufs avant un tirage : on garde ce qui n'est pas un son (banque et échantillon de
// l'ÉCHANTILLONS, texte dit par le TTS). Sans cela, un filtre ou un LFO laissé par un tirage précédent resterait.
// [R1–R4] tout tirage de son passe par le schéma partagé : validation, ancres
// héritées dans le même style, repli nominal journalisé. Les styles restent la
// source des plages ; le schéma borne la sécurité et la continuité.
function signalerTirage(zone, ...details) { if (typeof journal !== 'undefined' && journal.grave) journal.grave(zone, ...details); }
function srTirage() { return (ctx && ctx.sampleRate) || 48000; }
function frequenceDrum(kv) {
  const A = ALG[kv.algo] || ALG[0] || {}, rg = A.rg || [200, 2000];
  const t = clamp(kv.p.tune == null ? .5 : kv.p.tune, 0, 1);
  return rg[0] * Math.pow(rg[1] / rg[0], t);
}
function synchroniserTirage(i) { pushParams(i); applyParams(); emit({ type: 'kit', v: i }); }
function nominaliser(kv) {
  const t = kv.type;
  if (t === 'drum') {
    const a = AI.fold != null ? AI.fold : 0, d = drumDef(ALG[a].id, 0, 0, {});
    kv.type = 'drum'; kv.algo = a; kv.mode = 0; kv.filt = 0; kv.style = ''; kv.char = '';
    kv.choke = 0; kv.poly = 1; kv.p = d.p;
    return;
  }
  kv.p = DEFS[t] ? DEFS[t]() : DEFS.fm();
  const md = modOf(t), r = md && md.root != null ? md.root : ROOTS[t];
  if (r != null) kv.root = r;
  kv.preset = ''; kv.style = '';
}
function familleRandomConnue(t) {
  return t === 'drum' || t === 'voix' || t === 'animal' || t === 'nappe' || t === 'fm' || !!modOf(t);
}
function tirerAvecControle(i, style, ch, brut, sansMemoire) {
  const kv = S.kit.v[i], t = kv.type;
  if (!familleRandomConnue(t)) {
    signalerTirage('aleatoire', 'famille inconnue, repli sur FM', t);
    kv.type = 'fm'; nominaliser(kv); syncKinds(); synchroniserTirage(i);
    return kv;
  }
  let st = style == null ? '' : String(style), ca = ch == null ? '' : String(ch);
  if (st && !((styles(i).styles || []).some((x) => x.id === st))) {
    signalerTirage('aleatoire', 'style inconnu, repli au hasard', st); st = '';
  }
  if (ca && !((styles(i).caracteres || []).some((x) => x.id === ca))) {
    signalerTirage('aleatoire', 'caractère inconnu, ignoré', ca); ca = '';
  }
  if (typeof TB_SOUND === 'undefined') { brut(st, ca); return kv; }
  const opts = { sr: srTirage(), harmoniques: TB_SOUND.HARMONIQUES || 4, contexte: sansMemoire ? null : i };
  if (t === 'drum') opts.frequence = (k) => frequenceDrum(k);
  const r = TB_SOUND.tenter(t, kv, opts, () => brut(st, ca));
  if (!r.ok) {
    signalerTirage('aleatoire', 'tirage invalide, repli nominal ' + t, r.raisons.slice(0, 3).join(' ; '));
    nominaliser(kv); TB_SOUND.oublier(kv); synchroniserTirage(i);
  } else synchroniserTirage(i);
  return kv;
}
function randStyleControle(i, style, ch, w, sansMemoire) { return tirerAvecControle(i, style, ch, (st, ca) => randStyle(i, st, ca, w), sansMemoire); }
function randFullControle(i, sansMemoire) { return tirerAvecControle(i, null, null, () => randFull(i), sansMemoire); }
function moduleFresh(kv){const t=kv.type,old=kv.p,d=DEFS[t]();
 if(t=='sample'){d.bank=old.bank||'';d.smp=old.smp|0;d.map=old.map|0;}
 if(old.text!==undefined)d.text=old.text;
 if(t=='tts'&&old.text)d.phrase=0;   // un texte tapé reste dit après un tirage
 return d;}
// style : clé du style (vide = un style au hasard) · w : élargissement des plages (1 = le style tel quel, 2+ = très varié mais reconnaissable)
function randStyle(i,style,ch,w){const kv=S.kit.v[i],t=kv.type;w=w||1.35;
 const md=modOf(t);if(md){if(md.random){const ks=Object.keys(md.styles||{});
   // sans style explicitement choisi, on reprend celui du preset (sinon n'importe lequel)
   let st=(style&&md.styles&&md.styles[style])?style:((kv.style&&md.styles&&md.styles[kv.style])?kv.style:(ks.length?pick(ks):''));
   kv.p=moduleFresh(kv);md.random(kv,st,w,R);kv.preset='';if(st)kv.style=st;}
  pushParams(i);emit({type:'kit',v:i});return kv;}
 if(t=='drum'){STY.genDrum(kv,style,ch,ALG,w);kv.preset='';applyParams();emit({type:'kit',v:i});return kv;}
 const M=t=='voix'?STY.VSTY:t=='animal'?STY.ASTY:t=='nappe'?STY.NSTY:STY.FSTY;
 // même règle pour les moteurs intégrés : le style du preset choisi sert de famille au tirage
 if(!style||!M[style])style=(kv.style&&M[kv.style])?kv.style:pick(Object.keys(M));
 if(t=='voix'){const s=STY.VSTY[style];applyRanges(i,s.r,false,w);kv.preset='';
  if(kv.p.lang>0&&kv.p.lyric==0){const W=STY.WORDS[kv.p.lang];kv.p.text=Array.from({length:2+R()*3|0},()=>pick(W)).join(' ');}}
 else if(t=='animal'){const s=STY.ASTY[style];
  // variation autour du preset choisi s'il appartient à ce style (sinon un preset du style)
  const name=(kv.preset&&s.pre.includes(kv.preset)&&R()<.65)?kv.preset:pick(s.pre);presetAnimal(i,name,true);
  const p=kv.p,j=(s.j||.25)*w;for(const k of['press','chaos','sweep','cap','touch','couple','q','detune','buzz','drift','dopplr','mouth','rough','air'])if(typeof p[k]=='number')p[k]=k=='sweep'||k=='hyst'?clamp(p[k]+(R()*2-1)*j*.4,-1,1):clamp(p[k]+(R()*2-1)*j*.3);
  p.rate*=Math.pow(2,(R()*2-1)*j);p.size=Math.round(p.size+(R()*2-1)*j*8);if(p.mode==0)p.fm=clamp(p.fm+(R()*2-1)*j*10,0,100);kv.style=style;kv.preset='';}
 else if(t=='nappe'){const s=STY.NSTY[style];
  // [SON DANS LE STYLE · NAPPES] un preset de la famille sert souvent de point de départ (ex. style
  // « Sombre » → les nappes sombres), puis on varie autour avec les plages du style — des nappes
  // sombres différentes à chaque tirage, sans jamais sortir du style.
  const pn=(kv.preset&&STY.NPRE[kv.preset]&&STY.NPRE[kv.preset].style==style&&R()<.65)?kv.preset
    :pick(Object.keys(STY.NPRE).filter(n=>STY.NPRE[n].style==style));
  if(pn){const q=clone(STY.NPRE[pn].p);for(const k in q)kv.p[k]=q[k];if(q.ops)kv.p.ops=q.ops.map(o=>STY.op(o));}
  applyRanges(i,s.r,true,w);kv.preset='';if(w>1.6){kv.p.chord=R()*15|0;kv.p.inv=R()*3|0;if(R()<.4)kv.p.spread=R();}}
 else{const s=STY.FSTY[style];let o;
  // même idée en FM : on part d'un preset de la famille du style (ex. pluck → guitares), puis on varie
  const fn=(kv.preset&&STY.FPRE_STYLE[kv.preset]==style&&R()<.65)?kv.preset:pick(Object.keys(STY.FPRE).filter(n=>STY.FPRE_STYLE[n]==style));
  if(fn)o=clone(STY.FPRE[fn].p);else{o=s.f();o.ops=o.ops.map(x=>x);}
  kv.p=Object.assign(DEFS.fm(),o);kv.p.ops=(o.ops||[]).map(x=>STY.op(x));if(o.root!=null)kv.root=o.root;else if(s.root)kv.root=s.root;kv.preset='';
  if(w>1.1){const f=w-1;for(const q of kv.p.ops){q.lvl=clamp(q.lvl*rr(1-.45*f,1+.45*f));q.d=Math.max(.01,q.d*Math.pow(2,(R()*2-1)*f*1.2));q.r=Math.max(.01,q.r*Math.pow(2,(R()*2-1)*f));q.det=clamp((q.det||0)+(R()*2-1)*6*f,-20,20);
   if(R()<.25*f)q.ratio=pick([.5,1,2,3,4,5,7,1.41,2.76,3.5]);if(R()<.2*f)q.fb=clamp((q.fb||0)+R()*.5);}kv.p.ops[0].lvl=Math.max(.6,kv.p.ops[0].lvl);kv.p.bright=clamp(rr(.7,1.4),.5,1.5);}}
 kv.style=style||'';pushParams(i);emit({type:'kit',v:i});return kv;}
// [TOUT ALÉATOIRE] réglages communs tirés large : filtre et sa forme, enveloppe de filtre, LFO, jeu,
// unisson, panoramique, accord. C'est ce qui rend le tirage « exotique » au lieu d'un simple écart autour du style.
function exoticCommon(p,keepVoice){
 p.ftype=R()<.55?0:(R()<.5?pick([1,2,5,6]):pick([3,4]));
 p.cut=120*Math.pow(133,R());p.res=R()<.4?rr(.55,.95):rr(0,.45);
 if(p.cut<400&&p.res<.35)p.cut=400;   // un filtre très fermé sans résonance étoufferait le son
 p.envDest=R()*3|0;p.envAmt=rr(-.75,.9);
 p.lfoDest=R()<.14?0:1+(R()*6|0);p.lfoDepth=rr(.05,.85);p.lfoRate=.05*Math.pow(600,R());
 p.lfoWave=R()*6|0;p.lfoMode=R()<.4?1:0;p.lfoFade=R()<.55?0:rr(.2,3);
 p.atk=R()<.7?rr(.001,.12):rr(.15,1.6);p.dec=rr(.05,3.2);p.sus=R()<.5?rr(0,1):1;p.rel=rr(.04,3.2);
 p.a2=rr(.001,2);p.d2=rr(.02,3);p.s2=R()<.5?rr(0,1):1;p.r2=rr(.02,3);
 p.pan=R()<.45?rr(-.7,.7):0;p.tune=R()<.2?rr(-12,12):0;p.gain=rr(.8,1.05);p.img=R()<.4?rr(.2,1):1;
 if(!keepVoice){p.vmode=R()<.62?0:(R()<.5?1:3);p.poly=1+(R()*8|0);p.glide=R()<.35?rr(.02,.45):0;
  p.uniN=2+(R()*7|0);p.uniDet=rr(0,45);}
 return p;}
function randExoticDrum(kv){STY.genDrum(kv,null,R()<.55?pick(Object.keys(STY.CHAR)):'',ALG,2.6);
 const p=kv.p;kv.filt=R()<.85?R()*3|0:0;
 p.cutoff=rr(.35,1);p.drive=R()<.6?rr(0,.6):rr(.05,.18);p.send=R()<.5?rr(0,.45):rr(0,.12);
 if(R()<.5)p.sat=Math.max(p.sat,rr(.2,.7));if(R()<.35)p.crush=Math.max(p.crush,rr(.15,.6));if(R()<.4)p.var=Math.max(p.var,rr(.15,.5));
 kv.poly=R()<.7?1:1+(R()*3|0);if(R()<.25)kv.choke=R()*5|0;
 kv.preset='';kv.style='';return kv;}
// [TOUT ALÉATOIRE] un son complet tiré au hasard, sans être retenu par le style courant : ratios FM
// inharmoniques, accords larges, formants déplacés, vitesses d'animal extrêmes, filtres à peigne.
function randExotic(i){const kv=S.kit.v[i],t=kv.type,p=DEFS[t](),u=rr,P=pick;exoticCommon(p,false);
 if(t=='voix')Object.assign(p,{vowel:R(),vowel2:R(),talk:R(),shift:u(-1,1),buzz:R(),breath:R()*.9,reso:R(),rand:R(),
  lang:R()<.55?[1,2,3,4][R()*4|0]:0,lyric:R()<.3?1+(R()*8|0):0,artic:R(),cons:R(),pos:R()<.2?R()*127|0:0,loop:0,
  atk:u(.004,.6),rel:u(.08,2.5)});
 else if(t=='animal')Object.assign(p,{mode:R()*5|0,press:u(.35,1),chaos:R()*.8,size:Math.round(u(-18,18)),sweep:u(-1,1),
  rate:.05*Math.pow(800,R()),group:R()*14|0,temp:u(5,40),touch:R()*.7,couple:R()*.8,cap:R(),hyst:u(-1,1),fm:u(0,80),
  cgroup:R()<.5?R():0,click:R(),q:R(),detune:R()*.8,buzz:R(),drift:R(),dopplr:R(),mouth:R(),rough:R(),air:R()*.8});
 else if(t=='nappe')Object.assign(p,{eng:R()*4|0,chord:R()*15|0,inv:R()*4|0,spread:R()<.5?R():0,uni:1+(R()*8|0),det:u(0,45),
  width:R(),sub:R()<.5?R()*.7:0,mid:R()*.6,tex:R(),evo:R(),evoAmt:R(),fbreath:R()*.8,chorus:R()*.8,
  atk:u(.01,2.5),rel:u(.2,4),cut:120*Math.pow(133,R()),res:R()*.85,envAmt:u(-.5,.8)});
 else{Object.assign(p,{alg:R()*8|0,bright:u(.4,1.7),ks:R()*.8});
  p.ops=p.ops.map(o=>STY.op({ratio:P([.5,1,1.41,2,2.76,3,3.5,4,5,7,9,11.7]),fix:R()<.12?1:0,fhz:u(80,4000),det:u(-25,25),lvl:u(.1,.95),
   a:R()<.8?.001:u(.01,.6),d:u(.05,2.5),s:R()*.9,r:u(.05,1.4),fb:R()<.5?R()*.8:0,vel:R()*.9,wave:R()<.65?0:R()*4|0}));
  p.ops[0].lvl=u(.7,1);}
 // le filtre et le LFO exotiques ne doivent pas noyer le son : cutoff un peu plus ouvert sur les graves
 if(t=='nappe'||t=='fm')p.cut=Math.max(p.cut,180);
 kv.p=p;kv.preset='';kv.style='';pushParams(i);emit({type:'kit',v:i});return kv;}
function randFull(i,style,ch){const kv=S.kit.v[i],t=kv.type;
 if(modOf(t)){const md=modOf(t);kv.p=moduleFresh(kv);if(md.random)md.random(kv,'',2.7,R);
  // les modules gardent leur jeu de voix, mais gagnent le filtre, le LFO et l'enveloppe exotiques
  exoticCommon(kv.p,1);kv.preset='';kv.style='';pushParams(i);emit({type:'kit',v:i});return kv;}
 if(t=='drum'){randExoticDrum(kv);applyParams();emit({type:'kit',v:i});return kv;}
 return randExotic(i);}
// [interface] son tiré au hasard dans le style, rendu sans toucher la piste ni l'historique (son B du morphing)
function randClone(i,style,ch){const keep=clone(S.kit.v[i]);randStyleControle(i,style||S.kit.v[i].style||null,ch,1.7);const out=clone(S.kit.v[i]);S.kit.v[i]=keep;pushParams(i);applyParams();return out;}
function randKit(group,style,ch){const lo=group==1?4:0,hi=group==1?8:group==0?4:8;for(let i=lo;i<hi;i++)style?randStyleControle(i,style,ch):randFullControle(i);}
// motif aléatoire : chaque tirage choisit un caractère (grille, euclidien, épars, dense, cassé) et une densité très variable,
// pour que deux tirages ne se ressemblent pas ; les notes viennent de la gamme choisie (ou d'une gamme au hasard)
const FEEL=['grille','grille','euclide','epars','dense','casse'];
function euclid(k,n,rot){const a=[];for(let j=0;j<n;j++)a.push((Math.floor((j+1)*k/n)-Math.floor(j*k/n))?1:0);return a.map((_,j)=>a[((j+rot)%n+n)%n]);}
function tonalScale(){const T=TON();return T.on?(TONAL[T.sc]||TONAL[0]).i.slice():null;}
function genTrack(v,sc,dens,feel,genre){const T=S.pat.t[v];sc=sc||tonalScale()||pick(SCALES);dens=dens==null?rr(.4,1.6):dens;feel=feel||pick(FEEL);genre=genre||pick(GENRES);
 T.s=Array.from({length:64},newStep);const len=T.len,nt=k=>sc[((k%sc.length)+sc.length)%sc.length]+12*Math.floor(k/sc.length);
 const E=feel=='euclide'?euclid(Math.max(1,Math.round(len*rr(.12,v==3?.75:.5))),len,R()*len|0):null;
 const mot=Array.from({length:4},()=>R()*sc.length*1.6|0);// petite cellule mélodique répétée et variée
 const D=feel=='epars'?dens*.45:feel=='dense'?dens*1.7:feel=='casse'?dens*1.1:dens;
 for(let j=0;j<len;j++){const q=j%16,beat=q%4==0,e8=q%2==0,st=T.s[j];let p=0;
  if(E)p=E[j]?1:0;
  else switch(v){
   case 0:p=genre=='quatre'?(beat?1:q==14?.25:.06):genre=='casse'?([0,10].includes(q)?1:[3,6,11,14].includes(q)?.35:.06):genre=='lent'?(q==0?1:q==11?.6:.05):(q==0?1:beat?.5:e8?.2:.12);break;
   case 1:p=beat?.12:e8?.22:.18;break;
   case 2:p=genre=='lent'?(q==8?1:.05):(q==4||q==12)?.95:(q==14||q==7||q==9||q==15)?.25:.06;break;
   case 3:p=genre=='lent'?(e8?.6:.25):e8?.85:.5;break;
   case 4:p=beat?.25:.12;break;case 5:p=beat?.55:e8?.38:.28;break;case 6:p=beat?.1:.06;break;
   case 7:p=q==0?(j%32==0?1:.6):q==8?.18:0;break;}
  if(feel=='casse'&&R()<.25)p=1-p;
  if(R()>=Math.min(1,p*(E?1:D)))continue;st.on=1;
  if(v==0)st.acc=q==0&&R()<.6?1:0;
  else if(v==2){st.acc=(q==4||q==12)?1:0;st.pr=(q==4||q==12)?0:(R()<.5?2:0);st.rat=R()<.1?2:1;}
  else if(v==3){st.acc=q%4==2&&R()<.6?1:0;st.rat=R()<.12?pick([2,3,4]):1;st.pr=!e8&&R()<.35?pick([1,2]):0;}
  else if(v==1){st.nt=pick([0,0,3,5,7,-5,12]);st.rat=R()<.08?2:1;}
  else if(v==4){st.nt=nt(R()<.6?mot[j%4]:R()*sc.length*1.5|0);st.pr=R()<.3?2:0;st.gt=pick([1,1,2,3]);}
  else if(v==5){st.nt=nt(R()<.55?mot[(j>>1)%4]:R()*sc.length*1.3|0)+(R()<.15?-12:R()<.12?12:0);st.acc=beat&&R()<.5?1:0;st.gt=pick([.5,.8,1,2]);}
  else if(v==6){st.pr=R()<.5?2:0;st.gt=pick([1,2,4]);st.nt=R()<.4?nt(R()*sc.length|0):0;}
  else if(v==7){st.nt=pick([0,0,sc[2]||5,sc[3]||7,-(12-(sc[sc.length-1]||10))]);st.gt=q==0?pick([7.5,15.5]):3.5;}}
 if(!T.s.slice(0,len).some(x=>x.on)){const j=v==2&&len>4?4:v==6||v==4?(len>8?8:0):0;T.s[j].on=1;}}
const GENRES=['droit','quatre','casse','lent'];
const POLY=[16,16,16,12,8,6,5,7,10,32,24];
function genAll(poly,grp){const sc=tonalScale()||pick(SCALES),d=rr(.45,1.5),ge=pick(GENRES),fe=R()<.3?'euclide':null;for(let v=0;v<NV;v++){if(grp!=null&&Math.floor(v/4)!=grp)continue;const T=S.pat.t[v];if(poly)T.len=v==0?16:pick(POLY);genTrack(v,sc,d*rr(.65,1.4),fe||(R()<.6?'grille':pick(FEEL)),ge);T.mute=0;}if(poly)for(let i=0;i<NV;i++)resyncTrack(i);}
function doubleSeq(){for(let v=0;v<NV;v++){const T=S.pat.t[v],L=T.len;if(L>=64)continue;const nl=Math.min(64,L*2);for(let j=L;j<nl;j++)T.s[j]=clone(T.s[j-L]);
 if(T.au)for(const id in T.au){const a=T.au[id],q=a.length/64;for(let j=L*q;j<nl*q;j++)a[j]=a[j-L*q];}T.len=nl;}for(let i=0;i<NV;i++)resyncTrack(i);}
function clearAll(){for(let v=0;v<NV;v++)S.pat.t[v].s=Array.from({length:64},newStep);}
/* TAMBOUR·5 — moteur · Presets : animaux, voix, modules.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ PRESETS ============================ */
// [ANTI-RÉPÉTITION] un preset choisi à la main entre dans la mémoire glissante :
// un tirage aléatoire ultérieur ne doit pas rejouer exactement ce son.
function memoirePreset(i, kv) {
  if (typeof TB_REPETITION === 'undefined') return;
  try { TB_REPETITION.retenir(kv.type, i, TB_REPETITION.empreinte(kv.type, kv)); }
  catch (e) { if (globalThis.journal && globalThis.journal.avertir) globalThis.journal.avertir('aleatoire', e); }
}
function presetAnimal(i,name,noPush){const kv=S.kit.v[i],pr=STY.APRE[name];if(!pr||kv.type!='animal')return false;
 const p=DEFS.animal(),st=(STY.APRE_STYLE&&STY.APRE_STYLE[name])||pr.style||'';
 for(const k in pr){if(k=='root')kv.root=pr.root;else if(k!='style')p[k]=pr[k];}
 kv.p=p;kv.preset=name;kv.style=st;if(!noPush){pushParams(i);memoirePreset(i,kv);}return true;}
function presetVoix(i,name){const kv=S.kit.v[i],pr=STY.VPRE[name];if(!pr||kv.type!='voix')return false;
 const q={};for(const k in pr)if(k!='style')q[k]=pr[k];
 kv.p=Object.assign(DEFS.voix(),q);kv.preset=name;
 const st=(STY.VPRE_STYLE&&STY.VPRE_STYLE[name])||pr.style||'';kv.style=st;pushParams(i);memoirePreset(i,kv);return true;}
function presets(kind){const m=modOf(kind);if(m)return Object.keys(m.presets||{});
 if(kind=='animal')return Object.keys(STY.APRE);if(kind=='voix')return Object.keys(STY.VPRE);
 if(kind=='fm')return Object.keys(STY.FPRE||{});if(kind=='nappe')return Object.keys(STY.NPRE||{});return[];}
// style d'un preset : c'est lui que « SON DANS LE STYLE » reprend quand le bouton STYLE est sur TOUS
function presetStyleOf(kind,name){const m=modOf(kind);if(m)return (m.presetStyles&&m.presetStyles[name])||'';
 if(kind=='animal')return (STY.APRE_STYLE&&STY.APRE_STYLE[name])||((STY.APRE[name]||{}).style)||'';
 if(kind=='voix')return (STY.VPRE_STYLE&&STY.VPRE_STYLE[name])||((STY.VPRE[name]||{}).style)||'';
 if(kind=='fm'||kind=='nappe'){const T=kind=='fm'?STY.FPRE:STY.NPRE,E=T&&T[name];return (E&&E.style)||'';}return '';}
function presetModule(i,name){const kv=S.kit.v[i],m=modOf(kv.type),pr=m&&m.presets&&m.presets[name];
 if(pr){const d=DEFS[kv.type](),q=clone(pr);
  // [DNB] un preset de module peut porter sa note racine (root) hors des réglages p
  if(q.root!=null){kv.root=q.root;delete q.root;}
  Object.assign(d,q);
  // un preset remet le son à neuf (filtre, LFO, enveloppe compris) ; l'ÉCHANTILLONS garde sa banque et son
  // échantillon, le TTS le texte que l'utilisateur a tapé (TEXTE LIBRE)
  if(kv.type=='sample'){d.bank=kv.p.bank||'';d.smp=kv.p.smp|0;d.map=kv.p.map|0;}
  if(kv.type=='tts')d.text=kv.p.text||'';
  kv.p=d;kv.preset=name;kv.style=presetStyleOf(kv.type,name);pushParams(i);memoirePreset(i,kv);emit({type:'kit',v:i});return true;}
 // moteurs intégrés FM et NAPPES : leurs presets sont des photos complètes (voir STY.FPRE / STY.NPRE)
 const T=kv.type=='fm'?STY.FPRE:kv.type=='nappe'?STY.NPRE:null,E=T&&T[name];
 if(E){const d=DEFS[kv.type](),q=clone(E.p||{});
  for(const k in q)d[k]=q[k];
  if(kv.type=='fm'&&Array.isArray(q.ops))d.ops=q.ops.map(o=>STY.op(o));
  if(E.root!=null)kv.root=E.root;
  kv.p=d;kv.preset=name;kv.style=E.style||'';pushParams(i);memoirePreset(i,kv);emit({type:'kit',v:i});return true;}
 return false;}
/* TAMBOUR·5 — moteur · MIDI du moteur : entrées, apprentissage, horloge.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ MIDI ============================ */
const midi={acc:null,status:'MIDI inactif',inputs:[],log:null,learn:null,
 async enable(){if(!navigator.requestMIDIAccess){midi.status='Web MIDI indisponible ici (Chrome, Edge, Opera : oui · Safari, iPad, iPhone : non)';return false;}
  try{midi.acc=await navigator.requestMIDIAccess({sysex:false});}catch(e){midi.status='Accès MIDI refusé ('+(e&&e.name||e)+')';return false;}
  midi.acc.onstatechange=midi.bind;midi.bind();midi.status='MIDI actif';return true;},
 bind(){if(!midi.acc)return;midi.inputs=[];midi.acc.inputs.forEach(inp=>{inp.onmidimessage=e=>midi.on(e.data,inp.name);midi.inputs.push(inp.name);});if(midi.log)midi.log('Entrées : '+(midi.inputs.join(', ')||'aucune'));},
 // routage : canal 10 = batterie GM ; mode 0 (Omni) → piste cible ; mode 1 → canal n = piste n
 route(ch,note){const M=S.midi;if(ch==M.drumCh&&NOTEMAP[note]!=null)return{i:NOTEMAP[note],gm:1};if(M.mode==1&&ch>=1&&ch<=NV)return{i:ch-1};return{i:M.target};},
 on(d,src){const st=d[0]&0xF0,ch=(d[0]&15)+1;if(midi.log)midi.log(`${src} · ch${ch} · ${[...d].map(x=>x.toString(16).padStart(2,'0')).join(' ')}`);
  if(!ctx)return;if(ctx.state!='running')ctx.resume();
  if(st==0x90&&d[2]>0){const r=midi.route(ch,d[1]),vel=Math.pow(d[2]/127,S.midi.vcurve);
   if(r.gm){if(KIND[r.i]=='drum')drumHit(r.i,ctx.currentTime,vel,null,0);else noteOn(r.i,S.kit.v[r.i].root,vel);}else noteOn(r.i,d[1],vel);return;}
  if(st==0x80||(st==0x90&&d[2]==0)){const r=midi.route(ch,d[1]);if(!r.gm)noteOff(r.i,d[1]);else if(KIND[r.i]!='drum')noteOff(r.i,S.kit.v[r.i].root);return;}
  const r=midi.route(ch,-1),i=r.i,kv=S.kit.v[i];
  if(st==0xE0){const v=((d[2]<<7)|d[1])/8192-1;post(i,{y:'pb',v:v*S.midi.pbr});return;}
  if(st==0xB0){const c=d[1],x=d[2]/127;
   if(midi.learn){midi.learn(c,x);return;}
   if(c==1)post(i,{y:'mw',v:x});else if(c==64)post(i,{y:'sus',v:x>=.5?1:0});
   else if(c==7){if(kv.type=='drum')setParam(i,'level',x);else setParam(i,'mix.level',x);}
   else if(c==74){if(kv.type=='drum')setParam(i,'cutoff',x);else setParam(i,'cut',20*Math.pow(1000,x));}
   else if(c==71){if(kv.type!='drum')setParam(i,'res',x*.95);}
   else if(c==120||c==123)allOff();}}};
/* TAMBOUR·5 — moteur · Métronome.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ [interface] MÉTRONOME ============================ */
// mode 0 = arrêt, 1 = toujours, 2 = pendant l'enregistrement ; clic direct vers la sortie (ni effets ni export WAV), accent sur le 1er temps
const METRO={mode:0,vol:.6};let recFlag=0,CLK=null;
function clickBufs(){const mk=(f,len)=>{const n=Math.round(SR*len),b=ctx.createBuffer(1,n,SR),d=b.getChannelData(0);for(let i=0;i<n;i++){const t=i/SR;d[i]=Math.sin(2*Math.PI*f*t)*Math.exp(-t*90)*(i<24?i/24:1);}return b;};CLK=[mk(1200,.05),mk(2100,.06)];}
function click(t,acc){if(!ctx||!ctx.destination)return;if(!CLK)clickBufs();const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=CLK[acc?1:0];g.gain.value=METRO.vol*(acc?1:.7)*.8;s.connect(g);g.connect(ctx.destination);s.start(t);s.onended=()=>{s.disconnect();g.disconnect();};}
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
/* TAMBOUR·5 — moteur · Aperçu d’un son (portrait de l’écran d’édition).
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ [interface] APERÇU D'UN SON (portrait pour l'écran d'édition) ============================ */
// batterie : rendu direct du coup ; synthés : une note de 0,7 s rendue hors ligne (n'interrompt pas la lecture)
async function preview(i,o={}){const pl=playerOf(i);if(pl&&pl.preview)return pl.preview(i,{sr:o.sr||22050,sec:o.sec||.7},API);return previewOld(i,o);}
async function previewOld(i,o={}){const kv=S.kit.v[i],sr=o.sr||22050,sec=o.sec||.7;
 if(kv.type=='drum'){const P={algo:kv.algo,mode:kv.mode,nt:0,q:S.quant};for(const k of RK)P[k]=clamp(kv.p[k]);return{d:DSP.render(P,sr),sr};}
 const c=new OfflineAudioContext(1,Math.ceil(sec*sr),sr);await loadWorklet(c);const nt=o.note||kv.root;
 const nd=new AudioWorkletNode(c,'tb-synth',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{kind:kv.type,params:clone(kv.p),events:[{y:'on',n:nt,v:.85,t:0},{y:'off',n:nt,t:sec*.62}]}});
 nd.connect(c.destination);const b=await c.startRendering();return{d:b.getChannelData(0),sr};}
// morphing : réglages appliqués sans entrée d'historique (le geste se valide à la fin)
function morphSet(i,o){const kv=S.kit.v[i];if(!o||o.type!==kv.type)return;
 if(kv.type=='drum'){for(const k of['algo','mode','filt'])if(o[k]!=null)kv[k]=o[k];Object.assign(kv.p,o.p);}
 else{kv.p=o.p;if(o.mix)Object.assign(kv.mix,o.mix);if(o.root!=null)kv.root=o.root;pushParams(i);}
 if(o.fx)kv.fx=Object.assign(kv.fx||fxDef(),o.fx);applyParamsSoon();}
function hasNotes(i){const T=S.pat.t[i];for(let k=0;k<T.len;k++)if(T.s[k].on)return true;return false;}
/* TAMBOUR·5 — moteur · Rendu hors ligne, WAV, mesures.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ RENDU HORS LIGNE + WAV ============================ */
// TB.render(secondes, {pattern:true|false, fn:(api)=>{...}, sr}) → AudioBuffer. Aucun besoin d'interface.
async function render(sec,opt={}){const sr=opt.sr||48000,c=new OfflineAudioContext(2,Math.ceil(sec*sr),sr);await loadWorklet(c);
 const prevG=G,prevPlaying=playing,saveT=trk.map(r=>({...r})),saveM={...master},saveL={...lfoSt};
 const g=buildGraph(c);use(g);dmqRendu(g);O={ev:Array.from({length:NV},()=>[])};lfoSt.t=0;lfoSt.ph=0;
 try{applyParams();
  if(opt.pattern){begin(.05);playing=1;sched(sec);playing=prevPlaying;}
  if(opt.fn)opt.fn({noteOn:(i,n,v,t)=>noteOn(i,n,v,t),noteOff:(i,n,t)=>noteOff(i,n,t),hit:(i,t,v=1,nt=0)=>drumHit(i,t,v,null,nt),setParam:(i,k,v,t)=>setParam(i,k,v,t),post:(i,m)=>post(i,m)});
  for(let i=0;i<NV;i++)if(KIND[i]!='drum'&&!playerOf(i)){const ev=O.ev[i].slice().sort((a,b)=>a.t-b.t);mkNode(i,ev);}
  O=null;const buf=await c.startRendering();return buf;}
 finally{O=null;if(G===g){if(prevG)use(prevG);else{G=null;ctx=null;}}trk.forEach((r,i)=>Object.assign(r,saveT[i]));Object.assign(master,saveM);Object.assign(lfoSt,saveL);}}
function wav(buf){const ch=buf.numberOfChannels,n=buf.length,sr=buf.sampleRate,b=new ArrayBuffer(44+n*ch*2),v=new DataView(b);let o=0;
 const w=s=>{for(let i=0;i<s.length;i++)v.setUint8(o++,s.charCodeAt(i));},u32=x=>{v.setUint32(o,x,true);o+=4;},u16=x=>{v.setUint16(o,x,true);o+=2;};
 w('RIFF');u32(36+n*ch*2);w('WAVE');w('fmt ');u32(16);u16(1);u16(ch);u32(sr);u32(sr*ch*2);u16(ch*2);u16(16);w('data');u32(n*ch*2);
 const D=[...Array(ch)].map((_,k)=>buf.getChannelData(k));for(let i=0;i<n;i++)for(let k=0;k<ch;k++){const x=Math.max(-1,Math.min(1,D[k][i]));v.setInt16(o,x<0?x*32768:x*32767,true);o+=2;}
 return new Blob([b],{type:'audio/wav'});}
function meter(){if(!G)return-120;const a=new Float32Array(G.an.fftSize);G.an.getFloatTimeDomainData(a);let s=0;for(const x of a)s+=x*x;return 10*Math.log10(s/a.length+1e-12);}
// [interface] analyse par piste : forme d'onde et niveau (dB) de la piste i
const SCB=new Float32Array(2048);
function scope(i,arr){if(!G||!G.V[i].scp)return null;const a=arr||SCB;G.V[i].scp.getFloatTimeDomainData(a);return a;}
function level(i){const a=scope(i);if(!a)return-120;let s=0;for(let k=0;k<a.length;k++)s+=a[k]*a[k];return 10*Math.log10(s/a.length+1e-12);}
// [interface] commande directe d'une piste synthé : 'pb' (demi-tons), 'mw' (0..1), 'sus' (0/1), 'all'
function ctl(i,y,v){if(KIND[i]=='drum')return;post(i,{y,v});}
function stats(buf){let pk=0,s2=0,nan=0,n=0;for(let k=0;k<buf.numberOfChannels;k++){const d=buf.getChannelData(k);for(let i=0;i<d.length;i++){const x=d[i];if(x!==x){nan++;continue;}const a=Math.abs(x);if(a>pk)pk=a;s2+=x*x;n++;}}
 return{peak:+pk.toFixed(3),rmsDb:+(10*Math.log10(s2/Math.max(1,n)+1e-12)).toFixed(1),nan};}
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
/* TAMBOUR·5 — moteur · Arpégiateur des pistes synthé (toutes les pistes non batterie, 1 à 8).
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ [ARPÈGE] ARPÉGIATEUR ============================ */
// Réglages : S.kit.arp[i] = { on, mode, rate, oct, gate, latch, dest, lo, hi } (défauts : arpDef, 02-defauts.js).
// Quand l'arpège d'une piste est allumé, les notes jouées en direct (clavier de l'écran, clavier MIDI, SMC) ne sonnent plus :
// elles forment l'accord que l'arpège égrène. Le séquenceur, lui, joue toujours ses pas normalement.
// [ARPÈGE → RÉGLAGE] avec dest non vide, l'arpège n'écrit plus de notes : à chaque pas il envoie au réglage visé
// (filtre, morphing, n'importe quel réglage de la piste) une valeur entre lo et hi, la hauteur du pas donnant la
// position dans l'accord et le mode la forme (montée, descente, triangle, hasard…). L'interface applique la valeur
// (CTRL.mod) au temps du pas, donc le réglage suit le tempo comme les notes.
// Horloge : pendant la lecture, la grille du séquenceur (premier pas sur la division suivante, shuffle compris) ;
// à l'arrêt, une minuterie à part qui démarre à la première touche et s'arrête quand plus rien n'est tenu.
// MAINTIEN (latch) : l'accord reste après qu'on a lâché les touches ; la main suivante le remplace.
// Chaque note de l'arpège a son note-off (durée = vitesse × GATE).
const ARP_MODES=['HAUT','BAS','HAUT-BAS','BAS-HAUT','HASARD','CONVERGE','ORDRE JOUÉ','ACCORD'];
const ARP_RATES=[{n:'1/4',m:4},{n:'1/8',m:2},{n:'1/8T',m:4/3},{n:'1/16',m:1},{n:'1/16T',m:2/3},{n:'1/32',m:.5}];
const ARPS=Array.from({length:NV},()=>({held:[],vel:new Map(),keys:0,run:0,next:0,k:0}));
let arpTimer=null;
function arpCfg(i){if(!Array.isArray(S.kit.arp)||S.kit.arp.length!==NV)fixKit(S.kit);return S.kit.arp[i];}
function arpOn(i){return !O&&KIND[i]!=='drum'&&!!arpCfg(i).on;}
function arpDur(i){const C=arpCfg(i);return base16()*ARP_RATES[clamp(C.rate|0,0,ARP_RATES.length-1)].m;}
function arpClear(i){const A=ARPS[i];A.held=[];A.vel.clear();A.keys=0;A.run=0;}
// note jouée en direct : true si l'arpège la prend (elle ne sonne pas directement)
function arpNoteOn(i,n,vel){if(!arpOn(i))return false;const A=ARPS[i],C=arpCfg(i);
 // [ARPÈGE → RÉGLAGE] la cible est un réglage : l'accord tenu SONNE (l'arpège ne joue pas de notes, il ne fait
 // que faire monter et descendre le réglage), sinon on n'entendrait rien en tenant un accord.
 // Exception : la cible MORPHING joue aussi les notes de l'arpège (arpSched), le maintien de l'accord n'est pas doublé.
 if(C.dest&&!/^morph:/.test(String(C.dest)))post(i,{y:'on',n,v:clamp(vel)});
 if(C.latch&&A.keys===0){A.held=[];A.vel.clear();}
 A.keys++;if(!A.held.includes(n))A.held.push(n);A.vel.set(n,vel);
 if(!A.run)arpStart(i);return true;}
function arpNoteOff(i,n){if(!arpOn(i))return false;const A=ARPS[i];
 if(arpCfg(i).dest&&!/^morph:/.test(String(arpCfg(i).dest)))post(i,{y:'off',n});
 A.keys=Math.max(0,A.keys-1);
 if(!arpCfg(i).latch){const k=A.held.indexOf(n);if(k>=0)A.held.splice(k,1);A.vel.delete(n);}
 return true;}
function arpStart(i){if(!ctx)return;const A=ARPS[i],d=arpDur(i),now=ctx.currentTime+.01;A.run=1;
 if(playing){const g0=master.next-master.tick*base16(),k=Math.max(0,Math.ceil((now-g0)/d-1e-6));A.k=k;A.next=g0+k*d;}
 // à l'arrêt : premier pas 30 ms plus tard, pour qu'un accord plaqué (touches à quelques ms d'écart) soit pris en entier
 else{A.k=0;A.next=now+.03;}
 arpEnsure();}
// au départ de la lecture : les arpèges en cours se recalent sur la grille
function arpResync(){for(let i=0;i<NV;i++)if(ARPS[i].run)arpStart(i);}
// à l'arrêt, une minuterie fait tourner les arpèges qui ont des notes ; pendant la lecture, c'est sched() (11-transport.js)
function arpEnsure(){if(playing||arpTimer||!ARPS.some(A=>A.run))return;
 arpTimer=setInterval(()=>{if(!ctx||playing||!ARPS.some(A=>A.run)){clearInterval(arpTimer);arpTimer=null;return;}arpSched(ctx.currentTime+.1);},25);}
// notes du pas k : l'accord tenu (trié, ou dans l'ordre joué), étendu sur les octaves ; chaque note garde la vélocité de sa touche
function arpNotes(C,A){const ord=C.mode==6?A.held.slice():A.held.slice().sort((a,b)=>a-b),oc=clamp(C.oct|0,1,4),k=A.k;
 const base=ord.map(n=>({n,v:A.vel.get(n)||.8}));
 if(C.mode==7){const o=(k%oc)*12;return base.map(x=>({n:x.n+o,v:x.v}));}
 const L=[];for(let o=0;o<oc;o++)for(const x of base)L.push({n:x.n+12*o,v:x.v});
 const len=L.length;if(len<2)return L;let j;
 switch(C.mode|0){
  case 1:j=len-1-k%len;break;                                    // BAS
  case 2:{const c=2*len-2,p=k%c;j=p<len?p:c-p;break;}            // HAUT-BAS (sans répéter les extrêmes)
  case 3:{const c=2*len-2,p=k%c;j=p<len?len-1-p:p-len+1;break;}  // BAS-HAUT
  case 4:j=R()*len|0;break;                                      // HASARD
  case 5:{const p=k%len;j=p%2?len-1-(p>>1):p>>1;break;}          // CONVERGE (extérieur → intérieur)
  default:j=k%len;}                                              // HAUT, ORDRE JOUÉ
 return[L[j]];}
// [ARPÈGE → RÉGLAGE] position du pas dans l'accord : 0 = hauteur la plus basse, 1 = la plus haute (octaves
// comprises). Le mode donne donc la forme du balayage (montée, descente, triangle, hasard…) et DE/À l'étendue.
function arpPos(C,A,ns){const oc=clamp(C.oct|0,1,4),ord=C.mode==6?A.held.slice():A.held.slice().sort((a,b)=>a-b);
 let lo=1e9,hi=-1e9;for(let o=0;o<oc;o++)for(const n of ord){const p=n+12*o;if(p<lo)lo=p;if(p>hi)hi=p;}
 if(hi<=lo||lo>1e8)return .5;return clamp((ns[0].n-lo)/(hi-lo),0,1);}
function arpSched(hz){for(let i=0;i<NV;i++){const A=ARPS[i];if(!A.run)continue;const C=arpCfg(i);
  if(!C.on||KIND[i]==='drum'||!A.held.length){A.run=0;continue;}
  let g=0;while(A.next<hz&&g++<64){const d=arpDur(i),r=C.rate|0;let t=Math.max(A.next,ctx.currentTime);
   // shuffle du séquenceur sur les pas impairs, pour les vitesses binaires (1/8, 1/16, 1/32)
   if(playing&&A.k%2===1&&(r===1||r===3||r===5))t+=(S.pat.shuf||0)*.5*d;
   const gd=Math.max(.015,d*clamp(C.gate,.05,1.5)*gateMul());   // [GATE] l'arpège suit le même raccourcissement
   const ns=arpNotes(C,A);
   // [ARPÈGE → RÉGLAGE] cible = un réglage (filtre, morphing…) : pas de note, une valeur par pas ; l'interface
   // l'applique au temps du pas (CTRL.mod). Sinon on joue les notes comme avant.
    const dest=C.dest?String(C.dest):'',morphCible=/^morph:/.test(dest);
    if(dest){const lo=clamp(C.lo==null?0:+C.lo,0,1),hi=clamp(C.hi==null?1:+C.hi,0,1);
     // [ARPÈGE → MORPHING] alternance A / B à chaque pas (et non un balayage selon la hauteur de la note)
     emit({t,type:'arpv',v:i,id:dest,x:morphCible?((A.k&1)?hi:lo):lo+(hi-lo)*arpPos(C,A,ns)});}
    // [ARPÈGE → MORPHING] la cible morphing laisse l'arpège JOUER ses notes en plus de faire varier A/B ;
    // les autres cibles de réglage (filtre, etc.) gardent l'ancien comportement : pas de notes, seulement la modulation.
    // arp:1 : l'interface écrit ces notes dans les pas quand l'enregistrement tourne (vélocité et durée comprises)
    if((!dest||morphCible)&&!((SEQ_FREEZE_MUTE>>i)&1))for(const x of ns){post(i,{y:'on',n:x.n,v:clamp(x.v),t});post(i,{y:'off',n:x.n,t:t+gd});emit({t,type:'on',v:i,n:x.n,arp:1,vel:clamp(x.v),g:gd});}
   A.k++;A.next+=d;}}}
// réglages : TB.arp.set(i, { on, mode, rate, oct, gate, latch })
function arpSet(i,o){const C=arpCfg(i);if(!o)return clone(C);
 if(o.on!=null)C.on=o.on?1:0;if(o.mode!=null)C.mode=clamp(o.mode|0,0,ARP_MODES.length-1);if(o.rate!=null)C.rate=clamp(o.rate|0,0,ARP_RATES.length-1);
 if(o.oct!=null)C.oct=clamp(o.oct|0,1,4);if(o.gate!=null)C.gate=clamp(+o.gate,.05,1.5);if(o.latch!=null)C.latch=o.latch?1:0;
 // [ARPÈGE → RÉGLAGE] dest vide = notes ; sinon identifiant de réglage, avec l'étendue lo → hi (0..1)
 if(o.dest!=null&&String(o.dest||'')!==C.dest){C.dest=String(o.dest||'');if(!O)post(i,{y:'all'});}
 if(o.lo!=null)C.lo=clamp(+o.lo,0,1);if(o.hi!=null)C.hi=clamp(+o.hi,0,1);
 const A=ARPS[i];
 if(!C.on){if(A.run&&ctx)post(i,{y:'all'});arpClear(i);}
 else if(o.latch!=null&&!C.latch&&A.keys===0){A.held=[];A.vel.clear();}
 emit({type:'arp',v:i});return clone(C);}
/* TAMBOUR·5 — moteur · Ambiances (presets intelligents) : tempo, shuffle et sons de tout le kit d'un coup.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ [AMBIANCES] PRESETS INTELLIGENTS ============================ */
// Une ambiance règle le tempo et le shuffle, tire les 4 batteries dans un style avec un caractère commun, et donne un son
// aux pistes 6 (FM), 7 (texture : animal ou voix) et 8 (nappe). La piste 5 garde son son, la séquence n'est pas touchée
// (GÉNÉRER s'en charge). L'arpège de la piste FM est préparé (mode, vitesse, octaves) mais reste éteint.
// Batteries, dans l'ordre des pistes : KICK, TOM (perc), SNARE, HATS — noms des styles de aleatoire.js (DRUM, CHAR, FSTY, NSTY, APRE, VPRE).
// g : section de MÉMOIRE › AMBIANCES (l'interface range les boutons par famille, dans cet ordre).
// [GENRES] les sections HIP-HOP, CLUB / ÉLECTRO, ROCK emploient les styles de genre de aleatoire.js : technokick,
// housekick, trapkick (Trap 808), boombapkick, dnbkick, rockkick, technoclap, houseclap, dnbsnare, boombapsnare,
// trapsnare, rocksnare, et les caractères club et sub. Chaque style reste choisissable à la main (STYLE).
const AMB=[
 // ---- HIP-HOP ----
 {id:'lofi',n:'Lo-fi hip hop',bpm:85,shuf:.36,char:'lofi',drums:['kick','perc','snare','hat'],fm:'epiano',tex:{type:'animal',style:'machine',preset:'CMOS BUG'},pad:'sombre',arp:{mode:2,rate:1,oct:1},g:'HIP-HOP'},
 {id:'boombap',n:'Boombap',bpm:90,shuf:.28,char:'vintage',drums:['boombapkick','snap','boombapsnare','hat'],fm:'epiano',tex:{type:'voix',style:'scat',preset:'SCAT EN'},pad:'cordes',arp:{mode:1,rate:1,oct:1},g:'HIP-HOP'},
 {id:'trap',n:'Trap',bpm:140,shuf:0,char:'sub',drums:['trapkick','snap','trapsnare','hat'],fm:'basse',tex:{type:'voix',style:'parle',preset:'NIGHT EN'},pad:'sombre',arp:{mode:2,rate:1,oct:1},g:'HIP-HOP'},
 // ---- CLUB / ÉLECTRO ----
 {id:'cyberpunk',n:'Cyberpunk / synthwave',bpm:110,shuf:0,char:'electro',drums:['kick','synth','clap','hat'],fm:'basse',tex:{type:'voix',style:'robot',preset:'ROBOT EN'},pad:'supersaw',arp:{mode:0,rate:3,oct:2},g:'CLUB / ÉLECTRO'},
 {id:'techno',n:'Techno',bpm:132,shuf:0,char:'club',drums:['technokick','synth','technoclap','hat'],fm:'basse',tex:{type:'voix',style:'robot',preset:'ROBOT EN'},pad:'sombre',arp:{mode:0,rate:3,oct:2},g:'CLUB / ÉLECTRO'},
 {id:'house',n:'House',bpm:124,shuf:.04,char:'rond',drums:['housekick','perc','houseclap','hat'],fm:'pluck',tex:{type:'voix',style:'choeur',preset:'CHŒUR FR'},pad:'brillante',arp:{mode:0,rate:1,oct:2},g:'CLUB / ÉLECTRO'},
 {id:'dnb',n:'Drum & bass',bpm:174,shuf:0,char:'club',drums:['dnbkick','rim','dnbsnare','hat'],fm:'basse',tex:{type:'animal',style:'machine',preset:'SONAR'},pad:'drone',arp:{mode:1,rate:5,oct:2},g:'CLUB / ÉLECTRO'},
 // ---- ROCK ----
 {id:'rock',n:'Rock',bpm:120,shuf:.02,char:'acoustique',drums:['rockkick','tom','rocksnare','hat'],fm:'orgue',tex:{type:'voix',style:'chant',preset:'HOMME FR'},pad:'cordes',arp:{mode:3,rate:1,oct:1},g:'ROCK'},
 // ---- ATMOSPHÈRE ----
 {id:'organique',n:'Ambiance organique',bpm:95,shuf:.12,char:'acoustique',drums:['tom','foley','rim','snap'],fm:'drone',tex:{type:'animal',style:'oiseau',preset:'DOVE'},pad:'evolutive',arp:{mode:4,rate:3,oct:2},g:'ATMOSPHÈRE'},
 {id:'cinematique',n:'Cinématique sombre',bpm:70,shuf:0,char:'rond',drums:['kick','foley','tom','metal'],fm:'cloche',tex:{type:'voix',style:'choeur',preset:'WORD CHOIR'},pad:'drone',arp:{mode:5,rate:1,oct:3},g:'ATMOSPHÈRE'},
 {id:'retro8bit',n:'Rétro 8-bit',bpm:130,shuf:0,char:'sec',drums:['kick','metal','snare','hat'],fm:'orgue',tex:{type:'animal',style:'insecte',preset:'CRICKET'},pad:'cristal',arp:{mode:0,rate:5,oct:2},g:'ATMOSPHÈRE'}];
// id d'une ambiance, ou '' / 'hasard' pour en tirer une ; renvoie l'id appliqué
function ambiance(id){const A=AMB.find(x=>x.id===id)||(!id||id==='hasard'?pick(AMB):null);if(!A)return null;
 setBpm(A.bpm);S.pat.shuf=A.shuf;
 A.drums.forEach((st,i)=>{if(S.kit.v[i].type!=='drum')setType(i,'drum');randStyleControle(i,st,A.char);});
 if(S.kit.v[5].type!=='fm')setType(5,'fm');randStyleControle(5,A.fm);
 const tt=A.tex.type;if(S.kit.v[6].type!==tt)setType(6,tt);
 const ok=tt==='animal'?presetAnimal(6,A.tex.preset):presetVoix(6,A.tex.preset);if(!ok)randStyleControle(6,A.tex.style);
 if(S.kit.v[7].type!=='nappe')setType(7,'nappe');randStyleControle(7,A.pad);
 Object.assign(arpCfg(5),A.arp);
 S.kit.amb=A.id;   // [MOTIF DU STYLE] le genre de l'ambiance : c'est lui que reprend le motif du style
 applyParams();emit({type:'ambiance',id:A.id});emit({type:'arp',v:5});return A.id;}
/* TAMBOUR·5 — moteur · Motif du style : les 8 pistes dans le genre de l'ambiance (four-on-the-floor, breakbeat, rolls trap…).
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ [AMBIANCES] MOTIF DU STYLE ============================ */
// MOTIF DU STYLE écrit la séquence du genre de l'ambiance en cours (S.kit.amb) : les 4 batteries, la basse (T6),
// la texture (T7), la nappe (T8) et un bourdon (T5). Les sons ne changent pas : c'est l'autre moitié du preset.
// Une figure par ambiance, en chaînes de 16 pas (32 pour le drum & bass, deux mesures de breakbeat) :
//   « 9 » coup plein · « 8 » coup accentué · « 7 » 90 % · « 6 »/« 5 » 50 % · « 4 »/« 3 » 25 % · « 2 »/« 1 » 10 %
// Le chiffre 0 laisse le pas vide. Les rôles suivent les pistes : k kick, p percussion, s caisse claire, h hats ;
// b basse, bd degrés de la gamme pour la basse, d nappe, pd degrés de la nappe, v texture, vd degrés de la texture.
// La T5 (bourdon) et ses notes ne sont pas dans la table : une seule note tenue, la fondamentale, pour toutes les ambiances.
// Après le tirage, chaque pas reçoit un peu de hasard (accents, rahats, notes) : deux appuis ne donnent pas le même motif.
// « rolls » (trap, drum & bass) : rahats sur la seconde moitié de la mesure, la signature des hats de trap.
const AMBP={
 // ---- HIP-HOP ----
 lofi:       {k:'9000 0060 0090 0000',p:'0004 0000 0004 0000',s:'0000 9000 0000 9000',h:'8909 8909 8909 0909',
              b:'9000 0000 9000 0000',bd:[0,0,4,0],d:'9000 0000 9000 0000',pd:[0,4],v:'0000 0000 0009 0000',vd:[0,3]},
 boombap:    {k:'9000 0060 0090 0000',p:'0060 0060 0060 0060',s:'0000 9000 0000 9006',h:'8909 0909 8909 0909',
              b:'9000 0060 0090 0000',bd:[0,0,4,0],d:'9000 0000 9000 0000',pd:[0,5],v:'0000 0009 0000 0000',vd:[0,3]},
 trap:       {k:'9000 0009 0090 0000',p:'0006 0000 0006 0000',s:'0000 0000 9000 0000',h:'9999 9999 9999 9999',rolls:1,
              b:'9000 0000 9000 0000',bd:[0,0,5,3],bg:7.5,d:'9000 0000 0000 0000',pd:[0,0],v:'0000 0009 0000 0000',vd:[0,0]},
 // ---- CLUB / ÉLECTRO ----
 cyberpunk:  {k:'9000 9000 9000 9000',p:'0000 0009 0000 0009',s:'0000 9000 0000 9000',h:'9999 9999 9999 9999',
              b:'9090 9090 9090 9090',bd:[0,0,4,0],d:'9000 0000 9000 0000',pd:[0,4],v:'0000 9000 0000 0000',vd:[0,2]},
 techno:     {k:'9000 9000 9000 9000',p:'0006 0000 0006 0000',s:'0000 9000 0000 9000',h:'0090 0090 0090 0090',
              b:'0090 0090 0090 0090',bd:[0,0,0,0],d:'9000 0000 9000 0000',pd:[0,4],v:'0000 0060 0000 0000',vd:[0,3]},
 house:      {k:'9000 9000 9000 9000',p:'0006 0000 0006 0000',s:'0000 9000 0000 9000',h:'0090 0090 0090 0090',
              b:'0090 0090 0090 0090',bd:[0,0,4,0],d:'9000 0000 9000 0000',pd:[0,3],v:'0000 0000 0009 0000',vd:[0,4]},
 dnb:        {len:32,rolls:1,
              k:'9000 0000 0090 0000 9000 0060 0090 0000',p:'0000 0009 0000 0009 0000 0009 0000 0009',
              s:'0000 9000 0000 9000 0000 9000 0000 9060',h:'0909 0909 0909 0909 0909 0909 0909 0909',
              b:'9000 0000 0090 0000 9000 0060 0090 0000',bd:[0,0,0,0],bg:7.5,d:'9000 0000 0000 0000 0000 0000 0000 0000',pd:[0,0],
              v:'0000 0000 0000 9000 0000 0000 0000 0000',vd:[0,5]},
 // ---- ROCK ----
 rock:       {k:'9000 0090 9000 0000',p:'0000 0000 0000 0090',s:'0000 9000 0000 9000',h:'8909 8909 8909 8909',
              b:'9000 0000 9000 0000',bd:[0,0,4,0],d:'9000 0000 9000 0000',pd:[0,5],v:'0000 0000 0009 0000',vd:[0,2]},
 // ---- ATMOSPHÈRE ----
 organique:  {k:'9000 0090 0000 0000',p:'0009 0000 0900 0000',s:'0000 0009 0000 0000',h:'0009 0000 0009 0000',
              b:'9000 0000 0000 0000',bd:[0],bg:15,d:'9000 0000 0000 0000',pd:[0],v:'0000 0000 0009 0000',vd:[0,4]},
 cinematique:{k:'9000 0000 0000 0000',p:'0000 0000 9000 0000',s:'0000 0000 0000 9000',h:'0000 0000 0009 0000',
              b:'9000 0000 0000 0000',bd:[0],bg:15,d:'9000 0000 0000 0000',pd:[0],v:'0000 0000 9000 0000',vd:[0]},
 retro8bit:  {k:'9000 9000 9000 9000',p:'0000 0009 0000 0009',s:'0000 9000 0000 9000',h:'9999 9999 9999 9999',
              b:'9090 9090 9090 9090',bd:[0,4,7,4],d:'9000 0000 9000 0000',pd:[0,4],v:'0000 0060 0000 0000',vd:[0,4]}};
// chiffre (0..9) → probabilité du pas (PROBS : 0 = 100 %, 1 = 90 %, 2 = 50 %, 3 = 25 %, 4 = 10 %)
const AMBPR=[4,4,4,3,3,2,2,1,0,0];
// écrit une figure sur une piste : o.mel = piste de notes (deg, gt), sinon batterie (rolls = rahats)
function ambPut(v,str,o){
 const T=S.pat.t[v],src=String(str||'0').replace(/[^0-9]/g,''),L=o.len;
 T.s=Array.from({length:64},newStep);T.len=L;T.div=0;T.mul=0;T.mode=0;
 const nt=k=>{const sc=o.sc;return sc[((k%sc.length)+sc.length)%sc.length]+12*Math.floor(k/sc.length);};
 let n=0;
 for(let j=0;j<L;j++){
  const d=+(src[j%src.length]||0);if(!d)continue;
  const st=T.s[j];st.on=1;st.pr=AMBPR[d]||0;
  st.acc=d===8||(j%4===0&&R()<.25)?1:0;
  if(o.mel){
   st.nt=nt(o.deg[n++%o.deg.length]);
   st.gt=R()<.18?Math.max(.25,o.gt*1.5):o.gt;   // une note sur cinq est tenue plus longtemps
  }else if(v===3){                                // hats : rahats (2 à 4 coups dans le pas)
   if(o.rolls&&j>=L/2&&R()<.38)st.rat=pick([2,3,4]);else if(o.rolls&&R()<.2)st.rat=pick([2,3]);
   else if(R()<.1)st.rat=2;
  }else if(R()<.08)st.acc=1;
 }
}
// MOTIF DU STYLE : id = une ambiance (vide = celle du kit, sinon une au hasard). Renvoie le genre écrit.
function ambientMotif(id){
 let gid=AMBP[id]?id:(AMBP[S.kit.amb]?S.kit.amb:'');
 if(!gid)gid=pick(Object.keys(AMBP));
 const G=AMBP[gid],len=G.len|0||16,sc=tonalScale()||SCALES[1];
 ambPut(0,G.k,{len});
 ambPut(1,G.p,{len});
 ambPut(2,G.s,{len});
 ambPut(3,G.h,{len,rolls:G.rolls});
 ambPut(4,'9000 0000 0000 0000',{len,mel:1,sc,deg:[0],gt:15});                       // T5 : bourdon tenu
 ambPut(5,G.b,{len,mel:1,sc,deg:G.bd,gt:G.bg==null?.55:G.bg});                        // T6 : basse (courte, ou 808 tenu)
 ambPut(6,G.v,{len,mel:1,sc,deg:G.vd,gt:1.2});                                       // T7 : texture
 ambPut(7,G.d,{len,mel:1,sc,deg:G.pd,gt:7.5});                                       // T8 : nappe
 S.kit.amb=gid;                      // le genre retenu : le tempo, le shuffle et le groove global restent ceux de l'ambiance
 for(let i=0;i<NV;i++)resyncTrack(i);
 emit({type:'motif',v:-1});return gid;}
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
/* TAMBOUR·5 — moteur · Boucles audio : enregistrer 1 à 4 mesures du live, banque de boucles (IndexedDB), chargement dans une platine DJ.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ [BOUCLES] ENREGISTREMENT À LA MESURE ============================ */
// Les mesures sont comptées par phrases de 4 depuis le départ de la lecture. L'enregistrement démarre UNE MESURE AVANT la fin de la phrase
// en cours (pré-roll) ; la boucle commence pile au début de la phrase suivante et dure 1 à 4 mesures. On enregistre aussi 1/8 de mesure
// après la fin : ces queues de son sont fondues sur le début de la boucle, qui se referme ainsi sans coupure.
// La boucle (WAV 16 bits + tempo, mesures, date) est rangée dans la banque (IndexedDB « tambour5 », magasin « boucles »).
const LOOP={node:null,st:0,meta:null,t0:0,t1:0,last:null,n:0};
function loopNode(){if(LOOP.node)return LOOP.node;if(!LIVE)return null;const c=LIVE.c,nd=new AudioWorkletNode(c,'tb-rec',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:2,channelCountMode:'explicit'});
 const z=c.createGain();z.gain.value=0;LIVE.an.connect(nd);nd.connect(z);z.connect(c.destination);
 nd.port.onmessage=e=>{if(e.data.y==='done')loopDone(e.data.L,e.data.R).catch(x=>{LOOP.st=0;emit({type:'loop',st:0,err:String(x)});});};
 LOOP.node=nd;return nd;}
function loopRec(bars){if(!ctx||!playing)return{ok:false,err:'LANCEZ LA LECTURE'};if(LOOP.st)return{ok:false,err:'ENREGISTREMENT DÉJÀ EN COURS'};
 bars=clamp(bars|0,1,4);const sr=ctx.sampleRate,bar=16*base16(),g0=master.next-master.tick*base16(),now=ctx.currentTime;
 let k=Math.max(0,Math.ceil((now+.05-g0)/bar));while(k%4!==3)k++;          // k = 4e mesure de la phrase : le pré-roll
 const tPre=g0+k*bar,len=bars*bar,xf=bar/8;
 LOOP.meta={bars,bpm:S.bpm,sr,pre:Math.round(bar*sr),len:Math.round(len*sr),xf:Math.round(xf*sr)};
 const nd=loopNode();if(!nd)return{ok:false,err:'MOTEUR AUDIO ABSENT'};
 nd.port.postMessage({y:'go',t0:tPre,n:LOOP.meta.pre+LOOP.meta.len+LOOP.meta.xf+128});
 LOOP.st=1;LOOP.t0=tPre;LOOP.t1=tPre+bar+len+xf;emit({type:'loop',st:1});return{ok:true,start:tPre+bar,end:tPre+bar+len};}
function loopCancel(){if(LOOP.node)LOOP.node.port.postMessage({y:'stop'});LOOP.st=0;emit({type:'loop',st:0});}
// état : 0 libre · 1 en attente (pré-roll pas commencé) · 2 enregistre · 3 sauvegarde ; reste = secondes avant la fin
function loopState(){const now=ctx?ctx.currentTime:0;if(LOOP.st===1&&now>=LOOP.t0)LOOP.st=2;return{st:LOOP.st,wait:Math.max(0,LOOP.t0-now),left:Math.max(0,LOOP.t1-now),meta:LOOP.meta,last:LOOP.last};}
async function loopDone(Lr,Rr){LOOP.st=3;const M=LOOP.meta,n=M.len,b=ctx.createBuffer(2,n,M.sr);
 for(const[src,ch]of[[Lr,0],[Rr,1]]){const o=b.getChannelData(ch);for(let i=0;i<n;i++)o[i]=src[M.pre+i]||0;
  for(let i=0;i<M.xf;i++){const w=i/M.xf;o[i]=o[i]*w+(src[M.pre+n+i]||0)*(1-w);}}     // fondu des queues sur le début
 const ab=await wav(b).arrayBuffer(),d=new Date(),hh=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
 LOOP.n=(await loopCount())+1;
 const rec={name:'REC '+LOOP.n+' · '+M.bars+' MES · '+Math.round(M.bpm*10)/10+' BPM · '+hh,bars:M.bars,bpm:M.bpm,dur:n/M.sr,date:d.getTime(),wav:ab};
 const id=await idbPut(rec);LOOP.last={id,name:rec.name};LOOP.st=0;emit({type:'loop',st:0,id,name:rec.name});return id;}
// ---- banque (IndexedDB) ----
let IDB=null;
function idb(){if(IDB)return IDB;IDB=new Promise((ok,ko)=>{if(typeof indexedDB==='undefined'){ko(new Error('Stockage indisponible'));return;}
 const r=indexedDB.open('tambour5',3);r.onupgradeneeded=()=>{const db=r.result;if(!db.objectStoreNames.contains('boucles'))db.createObjectStore('boucles',{keyPath:'id',autoIncrement:true});if(!db.objectStoreNames.contains('lib'))db.createObjectStore('lib',{keyPath:'id'});if(!db.objectStoreNames.contains('projet'))db.createObjectStore('projet',{keyPath:'id'});};
 r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error);});return IDB;}
function idbTx(mode,fn,store){const sn=store||'boucles';return idb().then(db=>new Promise((ok,ko)=>{const t=db.transaction(sn,mode),st=t.objectStore(sn),q=fn(st);t.oncomplete=()=>ok(q&&q.result);t.onerror=()=>ko(t.error);}));}
const idbPut=rec=>idbTx('readwrite',st=>st.add(rec));
const loopCount=()=>idbTx('readonly',st=>st.count()).catch(()=>0);
async function loopList(){const all=await idbTx('readonly',st=>st.getAll());return(all||[]).map(r=>({id:r.id,name:r.name,bars:r.bars,bpm:r.bpm,dur:r.dur,date:r.date})).sort((a,b)=>b.date-a.date);}
const loopGet=id=>idbTx('readonly',st=>st.get(id));
const loopDel=id=>idbTx('readwrite',st=>st.delete(id));
// charge une boucle de la banque dans une platine : tempo exact, premier temps au début, boucle sur toute la durée
async function loopToDeck(k,id){const r=await loopGet(id);if(!r)return null;return djLoad(k,r.wav.slice(0),r.name,{bpm:r.bpm,b0:0,loop:1});}
/* TAMBOUR·5 — moteur · Module DJ : 2 platines (morceau, forme d'onde, BPM), crossfader, pads (hot cue, boucle, roll), SYNC, vinyle timecode.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ [DJ] PLATINES ============================ */
// Platine A = 0, B = 1. Le son : nœud tb-deck (synthe-worklet.js) → volume → crossfader → master (avec les pistes de TAMBOUR).
// Source INTERNE (▶ et pitch) ou VINYLE (timecode sur l'entrée audio : la platine USB donne la vitesse et le sens, donc le scratch).
// Au chargement : forme d'onde en 3 bandes (graves, médiums, aigus : couleurs à la Serato), BPM et premier temps (grille des temps).
// SYNC (par platine) : la platine suit le tempo et les temps de TAMBOUR, aussi au vinyle (correction de vitesse, le scratch reste libre).
// TAMBOUR SUIT A ou B : le séquenceur prend le tempo de la platine (vitesse du vinyle comprise) et se cale sur ses temps.
const DJ_BPS=150;                                        // colonnes de forme d'onde (et d'analyse) par seconde
const DJ_LOOPS=[1/8,1/4,1/2,1,2,4,8,16],DJ_ROLLS=[1/32,1/16,1/8,1/4,1/2,1,2,4];   // longueurs des pads BOUCLE et ROLL, en temps
const DJ_QUANTS=[0,1,4,8,16];                             // quantisation (en temps) : NON, 1 temps, 1 mesure, 2 mesures, 4 mesures
const DJ_QN=['NON','1 TEMPS','1 MESURE','2 MESURES','4 MESURES'];
const djNew=()=>({node:null,vg:null,xg:null,name:'',sr:48000,n:0,dur:0,bpm:0,b0:0,b0a:0,bpa:0,bara:0,confa:0,bar:0,barConf:0,
 conf:0,alt:null,wf:null,pos:0,sp:0,tc:0,hz:0,lev:0,ref:0,t:0,tcLock:0,
 // [TAMBOUR VINYLE · GRAPHE] position/vitesse du disque A et crêtes des disques A/B.
 vr:0,vlong:0,vsp:0,vver:-1,vmain:0,v2:0,vgraph:null,vlen:0,
 src:0,thru:null,fx:0,dry:null,fxs:null,play:0,pitch:0,vl:1,sync:0,syncM:1,quant:1,cue:0,cueP:0,cues:Array(8).fill(null),pm:0,loop:null,roll:null,corr:1,ss:0,rate:1,dq:null,phc:0,arm:0,
 stretch:0,scratch:0,scratchV:0,scratchPlay:0,fxHold:Array(16).fill(null),
 // [FREEZE] graveur des motifs TAMBOUR VINYLE : sel = pistes à graver, arm = FREEZE armé, rec = capture en cours,
 // clips[j] = copie WAV du motif de la piste j, pick = clips envoyés au vinyle (et masqués dans le séquenceur).
 fz:{sel:0,arm:0,rec:0,clips:Array(8).fill(null),pick:0,players:Array(8).fill(null),recs:Array(8).fill(null),steps:[],ns:[],pending:0,t0:0,mask:0}});
// follow : LE MAÎTRE (−1 = TAMBOUR, 0 = platine A, 1 = platine B) ; run : état du maître au dernier tour ; arm : platine
// esclave qui attend le départ du maître ; clkT : dernier envoi d'horloge quand le maître est une platine.
const DJ={d:[djNew(),djNew()],xf:.5,curve:1,cut:1,ham:0,kbT:5,range:.08,follow:-1,inp:null,stream:null,ch:0,f0:1000,dir:1,timer:null,cal:null,lastBpm:0,clk:null,dirLock:0,run:0,clkT:0,
 // [DVS] tlagMs = avance du direct sur la tête de lecture (marge pour pousser le disque en avant), réglable.
 // tcNat = le module natif est l'unique autorité de session audio (catégorie) pendant le vinyle : la page n'y touche plus.
 // [DISQUE MAGIQUE · SLIP] slip global : après un scratch, la tête revient au temps du séquenceur (1) ou garde son décalage (0).
 // [RESTAURATION VINYLE] preset 0 NON / 1 DOUX / 2 STANDARD / 3 FORT · riaa = inverse RIAA pour une prise phono brute.
 // [TIMECODE PAR MIDI] netExt = le timecode décodé sur une autre instance arrive par MIDI (voir DJ.netExt) :
 // aucune entrée audio locale n'est ouverte, les platines VINYLE / TAMBOUR VINYLE reçoivent les événements ext.
 // [VINYLE · PRISE EN MAIN A/B] une seule platine suit le timecode (0 = A, 1 = B) ; l'autre tourne libre.
 tlagMs:120,tcNat:0,slip:0,vinylPreset:1,vinylRiaa:0,netExt:0,vinyleActif:0,latQ:null,latId:0};
const SYN={link:0,midi:0};                               // qui commande le tempo : Ableton Link, horloge MIDI externe, ou TAMBOUR
const synOwner=()=>SYN.link?'link':SYN.midi?'midi':'';
function synSet(nom,on){if(nom!=='link'&&nom!=='midi')return;const v=on?1:0;if(SYN[nom]===v)return;SYN[nom]=v;emit({type:'sync'});}
const djBeat=D=>D.bpm>0?60/D.bpm:.5;                    // durée d'un temps, en secondes du morceau
const djNow=D=>D.n?clamp(D.pos/D.sr+(ctx?ctx.currentTime-D.t:0)*D.sp*(D.t?1:0),0,D.dur):0;   // position estimée maintenant (s)
const djMult=D=>D.syncM||1;                             // interprétation en cours : 1, 2 (double temps) ou ½ (demi-temps)
// ---- [MAÎTRE / ESCLAVE] ----
// Un seul maître à la fois : TAMBOUR (DJ.follow = −1) ou une platine (0 = A, 1 = B). Le maître donne le TEMPO (les esclaves
// prennent son tempo, à l'interprétation près) et commande le DÉPART et l'ARRÊT :
//   · une platine esclave (SYNC) ne joue JAMAIS tant que le maître ne tourne pas : elle s'arme et part à son départ ;
//   · quand le maître s'arrête, les esclaves s'arrêtent (leur position est gardée) ;
//   · une fois la lecture lancée, chaque platine garde son ▶ / ⏸, mais chaque départ est CALÉ (phase posée sur le maître).
// Une platine en source TAMBOUR est le maître par nature (elle ne porte aucun son, elle n'affiche que sa forme d'onde).
const djIsMaster=k=>DJ.follow===k;
const djSlave=k=>{const D=DJ.d[k];return !!(D&&D.sync)&&!djIsMaster(k)&&D.src<3;};
function djMasterRun(){if(DJ.follow<0)return playing?1:0;const M=DJ.d[DJ.follow];if(!M||!M.n)return 0;
 return M.src===1?(Math.abs(M.tc||0)>.2?1:0):(M.play?1:0);}
// tempo du maître : celui de TAMBOUR, ou le tempo réellement entendu de la platine maître (à l'arrêt, on garde le tempo de
// TAMBOUR : un esclave ne doit pas voir sa vitesse sauter quand le maître est en pause)
const djMasterTempo=()=>{if(DJ.follow<0)return S.bpm;const M=DJ.d[DJ.follow],t=M?djTempo(M):0;return t>0?t:S.bpm;};
// phase du maître en temps (0..1) à l'instant présent : elle sert à POSER l'esclave en phase au lieu de le laisser rattraper
function djMasterPhase(){if(!djMasterRun()||!ctx)return null;
 if(DJ.follow<0){const g0=master.next-master.tick*base16();return (ctx.currentTime-g0)/(4*base16());}
 const M=DJ.d[DJ.follow];return M.bpm>0?(djNow(M)-M.b0)/djBeat(M):null;}
// position du morceau de la platine k dont le temps tombe EN PHASE avec le maître, au plus près de « vers » :
// c'est le départ automatique du SYNC (et le saut des hot cues). Le temps de grille calculé est ramené DANS le morceau en
// avançant ou reculant d'un temps entier : on ne perd jamais la phase au bord du morceau (au pire un temps d'écart, inaudible).
function djAlign(k,vers){const D=DJ.d[k];if(!(D.bpm>0)||!D.n)return clamp(vers,0,D.dur);
 const ph=djMasterPhase();if(ph==null)return clamp(vers,0,D.dur);
 const bt=djBeat(D),f=((ph/djMult(D))%1+1)%1;let n=Math.round((vers-D.b0)/bt-f),t=D.b0+(n+f)*bt;
 if(t<0){n+=Math.ceil(-t/bt);t=D.b0+(n+f)*bt;}else if(t>D.dur){n-=Math.ceil((t-D.dur)/bt);t=D.b0+(n+f)*bt;}
 return clamp(t,0,D.dur);}
const djMatch=D=>TB_SYNC.tempoMatch(djMasterTempo(),D.bpm,DJ.range);   // interprétation qui demande le moins de changement de vitesse
const djTempo=D=>D.src>=3?0:D.bpm?D.bpm*Math.abs(D.src===1?D.ss*(D.corr||1):D.sp)*djMult(D):0;   // tempo réellement entendu (BPM)
const djAimant=(k,t)=>{const D=DJ.d[k];return D.bpm>0?TB_SYNC.aimant(t,D.bpm,D.b0,D.bar,D.quant):t;};
const djDebut=D=>TB_SYNC.debut(D.bpm,D.b0,D.bar);       // temps du début de mesure de la grille
function djSend(k,o){const D=DJ.d[k];if(D.node)D.node.port.postMessage({y:'set',o});}
function djRate(k){const D=DJ.d[k];const b=D.sync&&D.bpm?djMatch(D).ratio:1+D.pitch;return b*(1+(D.bend||0));}
// la PLL de phase (dans le fil audio, tb-deck) n'est active que si la platine doit suivre TAMBOUR : pas pendant un bend
// manuel, et pas sur une boucle plus courte qu'un temps (la position y saute à chaque tour)
function djPll(D){if(!D.sync||!(D.bpm>0)||!D.n||D.bendS)return 0;
 if(D.loop){const lb=(D.loop.b-D.loop.a)/djBeat(D);if(!(Math.abs(lb-Math.round(lb))<.01))return 0;}return 1;}
function djGridSend(k){const D=DJ.d[k];if(D.node)D.node.port.postMessage({y:'grid',bpm:D.bpm,b0:D.b0,mult:djMult(D)});}
function djSyncSend(k){const D=DJ.d[k];if(D.node)D.node.port.postMessage({y:'sync',on:djPll(D)});}
// horloge de la PLL de phase des platines (fil audio, tb-deck) : temps de grille = (currentTime − t0) × bpm/60.
// Maître TAMBOUR : l'horloge du transport. Maître = platine : SA grille (tempo réellement entendu, origine sur son premier
// temps fort) — sans quoi un esclave de A n'aurait aucune horloge dès que TAMBOUR est à l'arrêt.
// (DJ.clk garde la dernière horloge POSTÉE : diagnostic lisible par l'interface et les essais)
function postClkDj(){if(!ctx)return;let run,bpm,t0;
 if(DJ.follow<0||!DJ.d[DJ.follow].n){run=playing?1:0;bpm=S.bpm;t0=run?master.next-master.tick*base16():ctx.currentTime;}
 else{const M=DJ.d[DJ.follow],bt=djBeat(M),tm=djTempo(M);
  if(djMasterRun()&&bt>0&&tm>0){run=1;bpm=tm;t0=ctx.currentTime-(djNow(M)-M.b0)/bt*(60/tm);}
  else{run=0;bpm=tm>0?tm:S.bpm;t0=ctx.currentTime;}}
 DJ.clk={bpm,t0,run,at:ctx.currentTime};
 for(let k=0;k<2;k++){const D=DJ.d[k];if(D.node)D.node.port.postMessage({y:'clk',run,bpm,t0});}}
function djNode(k){if(!DJ_ON)return null;const D=DJ.d[k];if(D.node)return D.node;if(!ctx||!LIVE)return null;const c=LIVE.c;
 // [TAMBOUR VINYLE] entrée 0 = entrée audio (timecode), entrée 1 = le mix TAMBOUR en direct (djTamIn)
 const nd=new AudioWorkletNode(c,'tb-deck',{numberOfInputs:2,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit',channelInterpretation:'discrete'});
 const vg=c.createGain(),xg=c.createGain(),th=c.createGain();th.gain.value=0;nd.connect(vg);th.connect(vg);vg.connect(xg);const dry=c.createGain(),fxs=c.createGain();fxs.gain.value=0;xg.connect(dry);dry.connect(LIVE.djb||LIVE.sum);xg.connect(fxs);if(LIVE.djfxIn)fxs.connect(LIVE.djfxIn);D.thru=th;D.dry=dry;D.fxs=fxs;
  nd.port.onmessage=e=>{const m=e.data;if(m.y==='st'){D.pos=m.pos;D.sp=m.sp;D.tc=m.tc;D.hz=m.hz;D.lev=m.lev;D.ref=m.ref;D.q=m.q|0;D.t=m.t;
   // [DVS] premier timecode valide reçu en source 4 : le direct est alors coupé (le vinyle pilote le son) ;
   // tant qu'aucun q > 0 n'est arrivé, le direct reste audible (évite le silence total sans timecode).
   if(D.src===4&&D.q>0&&!D.tcLock){D.tcLock=1;djXf();}
   if(m.dq!=null)D.dq=m.dq;if(m.phc!=null)D.phc=m.phc;if(m.toff!=null)D.toff=m.toff;if(m.tam!=null)D.tamOn=!!m.tam;if(m.gele!=null)D.gele=!!m.gele;D.tclip=!!m.tclip;
   if(m.v2){D.v2=1;D.vr=+m.vr||0;D.vlong=+m.vl||0;D.vsp=+m.vsp||0;D.vver=m.vv|0;D.vmain=m.vmain?1:0;D.vt=+m.t||0;}}
  else if(m.y==='vcr'){const g={ver:m.v|0,len:+m.len||0,bps:+m.bps||DJ_BPS,cols:m.cols|0,lo:m.lo,mi:m.mi,hi:m.hi,plein:m.plein?1:0,maj:1,pk:1e-6};
   let pk=0;for(let i=0;i<g.cols;i++){const a=g.lo[i],b=g.mi[i],c=g.hi[i];if(a>pk)pk=a;if(b>pk)pk=b;if(c>pk)pk=c;}g.pk=pk||1e-6;D.vgraph=g;}
  else if(m.y==='vcu'){const g=D.vgraph;if(g&&g.ver===(m.v|0)){const ix=m.idx,lo=m.lo,mi=m.mi,hi=m.hi;for(let j=0;j<ix.length;j++){const c=ix[j];if(c>=0&&c<g.cols){g.lo[c]=lo[j];g.mi[c]=mi[j];g.hi[c]=hi[j];}}
    let pk=0;for(let i=0;i<g.cols;i++){const a=g.lo[i],b=g.mi[i],c=g.hi[i];if(a>pk)pk=a;if(b>pk)pk=b;if(c>pk)pk=c;}g.pk=pk||1e-6;g.maj++;}}
   else if(m.y==='lat'){const q=DJ.latQ&&DJ.latQ[m.id];if(q)q(m);}
   else if(m.y==='end'){D.play=0;emit({type:'dj',k,end:1});}};
 D.node=nd;D.vg=vg;D.xg=xg;vg.gain.value=D.vl;
   nd.port.postMessage({y:'set',o:{f0:DJ.f0,dir:DJ.dir,src:(D.src===1||D.src===4)?1:0,tam:D.src===4?1:0,tam2:1,rate:djRate(k),corr:D.corr,play:D.play,ist:DJ.inst==null?1:DJ.inst,istp:DJ.istp==null?1:DJ.istp,stretch:D.stretch?1:0,tlagMs:DJ.tlagMs,slip:DJ.slip?1:0}});
   nd.port.postMessage({y:'vactif',on:k===DJ.vinyleActif?1:0});
  djGridSend(k);djSyncSend(k);postClkDj();djVinylSend(k);
  if(DJ.inp)djWire(k);if(D.src===4)djTamIn(k);djXf();
 if(!DJ.timer)DJ.timer=setInterval(djTick,25);
 return nd;}
// ---- chargement et analyse d'un morceau ----
async function djLoad(k,ab,name,opt){if(!DJ_ON)return null;await init();const D=DJ.d[k];opt=opt||{};
 const tok=D.an=(D.an||0)+1;                            // un chargement plus récent sur CETTE platine annule l'analyse du précédent
 const buf=await ctx.decodeAudioData(ab);
 if(tok!==D.an)return null;
 const A=await djAnalyse(buf,!!opt.bpm);
 if(tok!==D.an)return null;
 if(opt.bpm){A.bpm=Math.round(opt.bpm*100)/100;A.b0=opt.b0||0;A.conf=1;A.bar=0;A.barConf=0;A.alt=null;}   // boucle de TAMBOUR : tempo connu exactement
 const L=new Float32Array(buf.getChannelData(0)),R=buf.numberOfChannels>1?new Float32Array(buf.getChannelData(1)):null;
 djNode(k);if(D.node)D.node.port.postMessage({y:'load',L,R,sr:buf.sampleRate},R?[L.buffer,R.buffer]:[L.buffer]);
 Object.assign(D,{name:name||'',sr:buf.sampleRate,n:buf.length,dur:buf.duration,bpm:A.bpm,b0:A.b0,b0a:A.b0,bpa:A.bpm,bara:A.bar||0,confa:A.conf||0,
  bar:A.bar||0,barConf:A.barConf||0,conf:A.conf||0,alt:A.alt||null,wf:A.wf,pos:0,t:0,play:0,cue:A.b0,cueP:0,cues:Array(8).fill(null),loop:null,roll:null,ss:0,corr:1,rate:djRate(k),syncM:1,dq:null,arm:0,stretch:D.stretch||0,scratch:0,fxHold:Array(16).fill(null)});
 djGridSend(k);djSyncSend(k);
 djSend(k,{play:0,rate:djRate(k)});
 if(opt.loop){D.loop={i:-1,a:0,b:buf.duration};D.node.port.postMessage({y:'loop',a:0,b:buf.length});}
 emit({type:'dj',k,load:1});
 return{bpm:A.bpm,b0:A.b0,dur:buf.duration,conf:A.conf,bar:A.bar,alt:A.alt};}
// forme d'onde (RMS par bande, 150 colonnes/s) ; BPM : courbe d'attaques → TB_SYNC.tempo (www/moteur/dj-sync.js).
// sauter : le tempo est déjà connu (boucle de TAMBOUR) — on ne fait alors que la forme d'onde, bien plus vite.
async function djAnalyse(buf,sauteur){const sr=buf.sampleRate,L=buf.getChannelData(0),R=buf.numberOfChannels>1?buf.getChannelData(1):L,n=L.length,hop=Math.max(1,Math.round(sr/DJ_BPS)),nb=Math.ceil(n/hop);
 const lo=new Float32Array(nb),mi=new Float32Array(nb),hi=new Float32Array(nb);
 const a1=1-Math.exp(-2*Math.PI*200/sr),a2=1-Math.exp(-2*Math.PI*2500/sr);let z1=0,z2=0;
 for(let b=0;b<nb;b++){let sl=0,sm=0,sh=0;const i0=b*hop,e=Math.min(n,i0+hop);
  for(let i=i0;i<e;i++){const x=(L[i]+R[i])*.5;z1+=a1*(x-z1);z2+=a2*(x-z2);const m=z2-z1,hh=x-z2;sl+=z1*z1;sm+=m*m;sh+=hh*hh;}
  const c=Math.max(1,e-i0);lo[b]=Math.sqrt(sl/c);mi[b]=Math.sqrt(sm/c);hi[b]=Math.sqrt(sh/c);
  if((b&8191)===8191)await new Promise(r=>setTimeout(r,0));}
 // couleurs : chaque bande ramenée à son 99e centile, sur 0..255
 const q99=a=>{const s=Float32Array.from(a.filter((_,i)=>i%7===0)).sort();return s[Math.floor(s.length*.99)]||1e-9;};
 const u8=(a,m)=>{const o=new Uint8Array(a.length);for(let i=0;i<a.length;i++)o[i]=Math.min(255,a[i]/m*255);return o;};
 const tot=new Float32Array(nb);for(let b=0;b<nb;b++)tot[b]=lo[b]+mi[b]+hi[b];
 const wf={n:nb,lo:u8(lo,q99(lo)),mi:u8(mi,q99(mi)),hi:u8(hi,q99(hi)),a:u8(tot,q99(tot))};
 // attaques : montée du log de l'énergie, graves comptés davantage (grosse caisse), moyenne locale retirée
 const on=new Float32Array(nb);let pl=0,pm=0;
 for(let b=0;b<nb;b++){const el=Math.log(1e-5+lo[b]),em=Math.log(1e-5+mi[b]+hi[b]);on[b]=Math.max(0,el-pl)*1.6+Math.max(0,em-pm);pl=el;pm=em;}
 {const W=Math.round(DJ_BPS*.5),c=new Float32Array(nb+1);for(let b=0;b<nb;b++)c[b+1]=c[b]+on[b];for(let b=0;b<nb;b++){const a=Math.max(0,b-W),z=Math.min(nb,b+W);on[b]=Math.max(0,on[b]-(c[z]-c[a])/(z-a));}}
 // tempo, premier temps, confiance, temps fort et alternative ½/×2 : calcul pur (www/moteur/dj-sync.js), testé à part
 const T=sauteur?{bpm:0,b0:0,conf:0,bar:0,barConf:0,alt:null}:await TB_SYNC.tempo(on,DJ_BPS);
 return{wf,bpm:T.bpm,b0:T.b0,conf:T.conf,bar:T.bar,barConf:T.barConf,alt:T.alt};}
// ---- crossfader et volumes ----
// courbe 0 = DOUCE (puissance constante) · 1 = SCRATCH (coupure franche dans les 3 derniers % de chaque côté)
// sources : 0 MORCEAU (lecture interne), 1 VINYLE (timecode), 2 THRU (le son de l'entrée tel quel : un vrai disque), 3 TAMBOUR (le live)
// HAMSTER : le crossfader est inversé.
// [TAMBOUR] une platine en source TAMBOUR ne porte AUCUN son : le live de TAMBOUR sort par son propre chemin (mixage master),
// son niveau ne dépend ni du crossfader ni du volume de la platine ; la platine n'affiche que sa forme d'onde. Ses deux gains
// (vg = volume, xg = crossfader) sont donc fermés pour cette source : rien n'est réacheminé, rien n'est atténué.
const djW=()=>.03+.97*(1-DJ.cut)*(1-DJ.cut);   // largeur de la coupure : 0,03 (SCRATCH, cut 1) à 1 (cut proche de 0)
// gain du crossfader pour la platine k (0 = à fond à gauche, 1 = à fond à droite) : sert aussi à expliquer un silence (UI).
function djXfGain(k){const x=clamp(DJ.ham?1-DJ.xf:DJ.xf);return DJ.curve?clamp((k===0?(1-x):x)/djW()):(k===0?Math.cos(x*Math.PI/2):Math.sin(x*Math.PI/2));}
// [DVS · AIGUILLE] gain du DIRECT TAMBOUR (master) selon les sources :
//  · source 3 (TAMBOUR EN DIRECT) : le crossfader coupe/mixe le direct du côté de cette platine ;
//  · source 4 (TAMBOUR VINYLE) : le direct est TOUJOURS coupé (0). Le son ne vient que du disque virtuel lu par le
//    timecode : aiguille levée / hors sillon (q = 0) = muet, sans repli sur le direct — ni avant le premier timecode
//    valide, ni après une perte d'entrée (sinon TAMBOUR continuerait à jouer sans aiguille sur le vinyle) ;
//  · sinon TAMBOUR reste à plein (1).
function djTamGain(){const g=[djXfGain(0),djXfGain(1)];for(let k=0;k<2;k++){const D=DJ.d[k],s=D.src;if(s===3)return g[k];if(s===4)return 0;}return 1;}
function djXf(){const x=clamp(DJ.ham?1-DJ.xf:DJ.xf),g=DJ.curve?[clamp((1-x)/djW()),clamp(x/djW())]:[Math.cos(x*Math.PI/2),Math.sin(x*Math.PI/2)],tc=DJ.curve?.0015:.01;
 // [TAMBOUR] source 3 = direct : le crossfader coupe/mixe le TAMBOUR du côté de cette platine ; sinon TAMBOUR reste à plein.
 // Source 4 = TAMBOUR VINYLE : le direct est toujours coupé (dj.tam = 0) ; le son ne vient que du disque lu par le
 // timecode (aiguille sur le vinyle). C'est la sortie de la platine (xg) que le crossfader coupe/mixe, comme pour un morceau chargé.
 const tg=djTamGain();
 if(G&&G.tam&&G.tam.regler)G.tam.regler('gain',tg,ctx?ctx.currentTime:undefined);
 // [FREEZE] en source TAMBOUR (3), les clips sélectionnés arrivent sur la platine A par le bus FREEZE → vg puis xg.
 // La sortie du tb-deck d'une platine en source 3 est muette : ouvrir son xg dans ce seul cas ne change pas le TAMBOUR direct.
 DJ.d.forEach((D,k)=>{if(D.xg)sp(D.xg.gain,D.src===3?(k===0&&D.fz&&D.fz.pick?g[k]:0):g[k],tc);if(D.vg)sp(D.vg.gain,D.vl*D.vl,.01);if(D.thru)sp(D.thru.gain,D.src===2?1:0,.01);});
 DJ.d.forEach(D=>{if(D.dry){sp(D.dry.gain,D.fx?0:1,.01);sp(D.fxs.gain,D.fx?1:0,.01);}});}
// bouton FX d'une platine : le son de la platine (morceau, vinyle, THRU) passe par les effets STRAWBERRY / VANILLA.
// Une platine en source TAMBOUR (direct ou vinyle) n'a pas de son à traiter : le FX ne fait rien (le routage du live ne doit
// pas changer, et le retour FX de la platine TAMBOUR VINYLE recréerait une boucle dans le tampon qui capture master.mk).
function djFx(k,on){const D=DJ.d[k];if(D.src>=3)return;D.fx=on==null?(D.fx?0:1):(on?1:0);if(!D.node)djNode(k);djXf();emit({type:'dj',k});}
// ---- transport de chaque platine ----
// q = 1 : le point d'arrivée est aimanté sur la grille (quantisation) ; q = 0 : au doigt, exactement (glissé sur la forme d'onde)
function djSeek(k,sec,q){const D=DJ.d[k];if(!D.n)return;sec=clamp(sec,0,D.dur);if(q)sec=djAimant(k,sec);D.pos=sec*D.sr;D.t=ctx?ctx.currentTime:0;if(D.node)D.node.port.postMessage({y:'seek',p:sec*D.sr});}
// départ CALÉ d'un esclave : la tête se pose en phase (djAlign) ET la platine part à sa vitesse tout de suite — sans la
// montée en régime de 120 ms, le premier temps tomberait en retard d'un dixième de temps et le calage serait faux.
function djStartSync(k){const D=DJ.d[k];if(!D.n)return;
 djSeek(k,djAlign(k,D.pos/D.sr),0);D.play=1;D.arm=0;
 djSend(k,{play:1,rate:djRate(k),jump:1});djSyncSend(k);emit({type:'dj',k});}
// ▶ DÉPART / PAUSE. Esclave d'un maître à l'arrêt : la platine s'ARMÉ (elle ne joue pas) et partira au départ du maître.
// Esclave d'un maître qui tourne : le départ est CALÉ sur le temps du maître (position posée en phase), sans rien à rattraper.
function djPlay(k,on){const D=DJ.d[k];
 // [TAMBOUR] une platine en direct (ou TAMBOUR VINYLE) pilote le transport du séquenceur avec ▶ / CUE / ⟲
 if(D.src>=3){if(on==null)on=playing?0:1;if(on){if(!playing)play();}else if(playing)stop();emit({type:'dj',k});return;}
 if(!D.n||D.src>=2)return;
 // [SYNC] le départ et l'arrêt d'une platine esclave sont commandés par le maître : son ▶ ne lance rien à la main
 if(djSlave(k)){emit({type:'dj',k});return;}
 if(on==null&&D.arm){D.arm=0;emit({type:'dj',k});return;}   // ▶ sur une platine ARMÉE : on annule l'attente du maître
 on=on==null?(D.play?0:1):(on?1:0);
 if(on){
  if(djSlave(k)&&!djMasterRun()){D.arm=1;D.play=0;djSend(k,{play:0});emit({type:'dj',k});return;}
  if(djSlave(k)){djStartSync(k);return;}               // départ sync : posé en phase, à pleine vitesse
  D.arm=0;
 }else D.arm=0;
 D.play=on;djSend(k,{play:D.play,rate:djRate(k)});djSyncSend(k);emit({type:'dj',k});}
// CUE (POINT) : RAMÈNE le morceau au point sélectionné et met en pause — c'est un retour, pas une pose.
// Le point se pose par un APPUI LONG (djCueSet) ; HOT CUE, lui, démarre la lecture.
// Au vinyle, le disque ne se déplace pas par logiciel : CUE pose le point à la position de l'aiguille.
function djCue(k){const D=DJ.d[k];
 if(D.src>=3){if(playing)stop();emit({type:'dj',k});return;}
 if(!D.n||D.src>=2)return;
 if(D.src===1){D.cue=clamp(djNow(D),0,D.dur);D.cueP=1;emit({type:'dj',k});return;}
 // lecture : retour au point de cue et pause ; pause : le point de cue se pose librement à la position courante
 if(D.play){djSeek(k,djSlave(k)?djAlign(k,D.cue):D.cue,0);if(D.src===0)djPlay(k,0);}
 else{D.cue=djNow(D);D.cueP=1;}
 emit({type:'dj',k});}
// pose du point de cue à la position courante (aimantée sur la grille) : APPUI LONG sur CUE, ou action djsetpoint
function djCueSet(k){const D=DJ.d[k];if(!D.n||D.src>=2)return;D.cue=clamp(djNow(D),0,D.dur);D.cueP=1;emit({type:'dj',k});}
// RETOUR AU DÉBUT : la tête repart du premier échantillon (posée en phase si la platine est esclave) ; la lecture continue
// si elle tournait — c'est le geste qui relance un morceau sans perdre la synchro.
function djHome(k){const D=DJ.d[k];if(D.src>=3){play();emit({type:'dj',k});return;}if(!D.n||D.src>=2)return;djSeek(k,djSlave(k)&&djMasterRun()?djAlign(k,0):0,0);emit({type:'dj',k});}
function djSrc(k,s){const D=DJ.d[k];s=clamp(s|0,0,4);const was=D.src;
 // [VINYLE · PRISE EN MAIN A/B] deux platines TAMBOUR VINYLE peuvent coexister : une seule suit le timecode,
 // l'autre tourne libre (la règle « une seule platine live » reste pour TAMBOUR EN DIRECT, source 3).
 if(s>=3)DJ.d.forEach((E,j)=>{if(j!==k&&E.src>=3&&!(s===4&&E.src===4)){if(E.src>=3)djFzStop(j,true);E.src=0;E.arm=0;E.play=0;E.fx=0;if(E.node)djSend(j,{src:0,tam:0,play:0,rate:1,corr:1});}});if(was>=3&&s!==was)djFzStop(k,true);D.src=s;D.arm=0;if(D.src)D.play=0;
 // [DVS] changement de source : le verrou de timecode est oublié (nouvelle source 4 : le direct reste audible tant que q = 0)
 if(s!==was)D.tcLock=0;
 // [TAMBOUR] source 3 (EN DIRECT) ou 4 (SUR LE VINYLE) : la platine n'est jamais le maître de platine ; c'est TAMBOUR qui
 // commande le départ et l'arrêt par son transport, et elle ne peut pas être esclave.
 // En source 3, le live reste sur son chemin master (djXf) ; en source 4, le même mix est capturé par master.mk dans
 // l'anneau du worklet, le direct dj.tam est coupé et c'est la sortie de la platine (xg) que le crossfader pilote.
 if(s>=3){if(D.sync)djSync(k,0);if(djIsMaster(k))djFollow(-1);if(D.pm<3)D.pm=3;D.fx=0;}
 else if(was>=3&&djIsMaster(k))djFollow(-1);      // on quitte le live : le maître repasse à TAMBOUR
 if(!D.node)djNode(k);
 if(s===4)djTamIn(k);
 if(D.sync&&D.bpm){const M=djMatch(D);D.syncM=M.mult;if(s===1)D.corr=M.ratio;else D.corr=1;}else D.corr=1;
 djSend(k,{src:(D.src===1||D.src===4)?1:0,tam:D.src===4?1:0,play:D.play,rate:djRate(k),corr:D.corr});djGridSend(k);djSyncSend(k);djXf();djFzMute();
 if(s===1||s===4)djVinyleDeck(k);      // [VINYLE · PRISE EN MAIN A/B] choisir VINYLE / TAMBOUR VINYLE sur une platine la prend en main
 emit({type:'dj',k});djAuto();}
function djHam(on){DJ.ham=on==null?(DJ.ham?0:1):(on?1:0);djXf();emit({type:'dj'});}
function djPitch(k,p){const D=DJ.d[k];D.pitch=clamp(p,-DJ.range,DJ.range);djSend(k,{rate:djRate(k)});}
// [TIME STRETCH] 0 = PITCH (vitesse = hauteur, comportement d'origine) · 1 = HAUTEUR CONSERVÉE (granulaire dans tb-deck)
function djStretch(k,m){const D=DJ.d[k];m=m?1:0;if(D.stretch===m)return;D.stretch=m;djSend(k,{stretch:m});emit({type:'dj',k});}
// [SCRATCH] pad de platine : toucher retient le disque (vitesse 0), glisser fait avancer/reculer la lecture, relâcher repart.
// La boucle éventuelle en cours est respectée : le scratch reste DANS la boucle (ou dans le morceau entier sans boucle).
function djScratch(k,on,v){const D=DJ.d[k];if(!D.n||D.src!==0||!D.node)return;
 if(on){if(!D.scratch){D.scratch=1;D.scratchPlay=D.play?1:0;D.play=1;D.rate=0;djSend(k,{play:1,rate:0});emit({type:'dj',k});}
  if(v!=null&&isFinite(v)){D.scratchV=clamp(v,-4,4);D.rate=D.scratchV;djSend(k,{rate:D.scratchV});}}
 else if(D.scratch){D.scratch=0;D.play=D.scratchPlay?1:0;D.rate=djRate(k);djSend(k,{play:D.play,rate:D.rate});emit({type:'dj',k});}}
// SYNC = SUIVRE LE MAÎTRE (une platine ne suit pas TAMBOUR en particulier : elle suit le maître, quel qu'il soit).
// Une platine qui était le maître redevient un simple esclave : le maître repasse à TAMBOUR (une seule autorité).
function djSync(k,on){const D=DJ.d[k];
 on=on==null?(D.sync?0:1):(on?1:0);
 if(on&&(D.src>=2||!(D.bpm>0)))on=0;   // pas de morceau ou BPM inconnu : pas de SYNC
  if(on&&djIsMaster(k))djFollow(-1);
 D.sync=on;D.arm=0;
 if(D.sync&&D.bpm){const M=djMatch(D);D.syncM=M.mult;if(D.src===1)D.corr=M.ratio;}
 if(!D.sync){D.corr=1;D.syncM=1;djSend(k,{corr:1});}
  djSend(k,{rate:djRate(k)});djGridSend(k);djSyncSend(k);
  // [SYNC] une platine qui entre en esclave suit le maître : si le maître tourne elle part calée, sinon elle attend son départ
  if(D.sync&&djSlave(k)&&D.n){if(djMasterRun()){djStartSync(k);return;}D.arm=1;D.play=0;djSend(k,{play:0});}
  emit({type:'dj',k});}
// MAÎTRE (ancien « TAMBOUR SUIT ») : −1 = TAMBOUR, 0 = platine A, 1 = platine B. Le maître donne le tempo et commande le
// départ et l'arrêt des esclaves. Un maître ne peut pas être son propre esclave : sa platine est dégagée du SYNC.
// Une platine en source TAMBOUR n'est pas un maître : elle ne fait que MONTRER le live, le maître reste TAMBOUR.
function djFollow(k){k=(k==null||k<0)?-1:clamp(k|0,0,1);if(k>=0&&DJ.d[k].src>=3)k=-1;
 if(k===DJ.follow)return;
 DJ.follow=k;if(k>=0&&DJ.d[k].sync)djSync(k,0);
 emit({type:'dj',k:DJ.follow});}   // DJ.run n'est PAS touché : le prochain tour voit le changement de maître et agit
// ---- grille et quantisation ----
// quantisation (DJ_QUANTS) : 0 NON · 1 UN TEMPS · 2 UNE MESURE · 3 DEUX MESURES · 4 QUATRE MESURES
function djQuant(k,i){const D=DJ.d[k];i=clamp(i|0,0,4);D.quant=DJ_QUANTS[i];emit({type:'dj',k});}
// temps fort de la mesure : on le décale d'un temps (dir = +1 ou −1) sans toucher au son
function djSetBar(k,dir){const D=DJ.d[k];if(!D.n||!(D.bpm>0))return;D.bar=(((D.bar||0)+(dir||1))%4+4)%4;djGridSend(k);emit({type:'dj',k});}
// marqueur de début : le point de lecture devient le premier temps fort d'une mesure (la grille repart de là).
// On l'aimante sur le TEMPS le plus proche (pas sur la quantisation, qui décale de plusieurs mesures).
function djStart(k){const D=DJ.d[k];if(!D.n)return;const t=D.bpm>0?TB_SYNC.aimant(djNow(D),D.bpm,D.b0,D.bar,1):djNow(D);D.b0=Math.max(0,t);D.bar=0;D.conf=1;djGridSend(k);emit({type:'dj',k,grid:1});}
// [GRILLE] pose libre du premier point (mode grille sur la forme d'onde) : aucune aimantation, on garde exactement l'endroit touché
function djGridAnchor(k,t){const D=DJ.d[k];if(!D.n)return;D.b0=clamp(+t||0,0,D.dur);D.bar=0;D.conf=1;djGridSend(k);emit({type:'dj',k,grid:1});}
// retour à la grille trouvée à l'analyse (le marqueur manuel est perdu)
function djGridReset(k){const D=DJ.d[k];if(!D.n)return;D.bpm=D.bpa;D.b0=D.b0a;D.bar=D.bara;D.conf=D.confa;djGridSend(k);emit({type:'dj',k,grid:1});}
// changer l'interprétation du tempo (×½ ou ×2) en gardant le temps fort à la même place
function djTempoX(k,sens){const D=DJ.d[k];if(!D.n||!(D.bpm>0))return;const o=TB_SYNC.octave(D.bpm,D.b0,D.bar,sens);
 if(!(o.bpm>=40&&o.bpm<=250))return;D.bpm=o.bpm;D.b0=o.b0;D.bar=o.bar;D.conf=1;
 if(D.sync){const M=djMatch(D);D.syncM=M.mult;if(D.src===1)D.corr=M.ratio;}
 djSend(k,{rate:djRate(k),corr:D.corr});djGridSend(k);djSyncSend(k);emit({type:'dj',k,grid:1});}
// ce que l'interface montre de la grille (position courante, numéro de mesure, confiance, alternative)
function djGrid(k){const D=DJ.d[k];if(!D.n)return null;const bt=djBeat(D),d0=djDebut(D),n=bt>0?Math.floor((djNow(D)-d0)/bt+1e-9):0;
 return{bpm:D.bpm,b0:D.b0,bar:D.bar||0,debut:d0,beat:bt,conf:D.conf||0,barConf:D.barConf||0,alt:D.alt||null,quant:D.quant||0,mult:djMult(D),n,mesure:bt>0?Math.floor(n/4)+1:0,dans:bt>0?((n%4)+4)%4:0,auto:{bpm:D.bpa,b0:D.b0a,bar:D.bara||0}};}
// ---- pads (8 par platine) : mode 0 = HOT CUE, 1 = BOUCLE, 2 = ROLL ----
// pads 3 PATTERNS (16 = les 16 patterns du song, lancés selon LANCEMENT), 4 CLAVIER (16 notes de la gamme sur la piste DJ.kbT ; tenues, elles nourrissent l'arpège),
// 5 FX (16 = les 16 effets de jeu de TAMBOUR, toucher = allumer / éteindre)
function djPadT(k,i,on){const D=DJ.d[k];if(i<0||i>15)return;
 if(D.pm===3){if(on!==false)loadSlot(i,false);}
 else if(D.pm===4){const T=TON(),sc=(T.on?TONAL[T.sc]||TONAL[0]:TONAL[0]).i,d=(3-(i>>2))*4+(i&3),tr=DJ.kbT|0,kv=S.kit.v[tr];
  const nt=((kv&&kv.root)||48)+12*Math.floor(d/sc.length)+sc[d%sc.length];
  if(KIND[tr]==='drum'){if(on!==false&&ctx)drumHit(tr,ctx.currentTime,1,null,nt-48);}else if(on===false)noteOff(tr,nt);else noteOn(tr,nt,1);}
 else if(D.pm===5){if(on===false){if(D.fxHold[i]!=null)djFxDrag(k,i,null);}else if(D.fxHold[i]==null)djFxDrag(k,i,0);else djFxDrag(k,i,null);}
 else if(D.pm===7){if(D.src===3||D.src===4){if(on!==false)djFzPad(k,i);}else djScratch(k,on===false?0:1,0);}
 emit({type:'dj',k});}
function djPad(k,i,on){const D=DJ.d[k];if(D.pm===6)return;if(D.pm>=3){djPadT(k,i,on);return;}if(!D.n||i<0||i>7)return;const now=djNow(D),bt=djBeat(D);
 if(!D.node)return;
 if(D.pm===0){if(on===false)return;
   // HOT CUE : un pad VIDE pose le point ici ; un pad PLEIN saute à son point. Le hot cue NE DÉMARRE PAS la lecture :
   // si la platine ou le TAMBOUR joue déjà, le saut garde la lecture en cours ; sinon on reste à l'arrêt.
   if(D.cues[i]==null){D.cues[i]=djAimant(k,now);}
   else{const t=djSlave(k)?djAlign(k,D.cues[i]):D.cues[i];
    djSeek(k,t);if(D.src===0)djSyncSend(k);}
   emit({type:'dj',k});}
 else if(D.pm===1){if(on===false)return;
  if(D.loop&&D.loop.i===i){D.loop=null;D.node.port.postMessage({y:'loop'});}
  else{const L=DJ_LOOPS[i]*bt,q=Math.min(L,bt),a=Math.max(0,D.b0+Math.floor((now-D.b0)/q+1e-6)*q);D.loop={i,a,b:a+L};D.node.port.postMessage({y:'loop',a:a*D.sr,b:(a+L)*D.sr});}
  djSyncSend(k);}
 else{// ROLL : boucle tant que le pad est tenu, puis la lecture reprend là où elle serait arrivée (glissement)
  if(on!==false){const L=DJ_ROLLS[i]*bt,q=Math.min(L,bt/4),a=Math.max(0,D.b0+Math.floor((now-D.b0)/q+1e-6)*q);
   D.roll={i,t0:ctx.currentTime,p0:now,v:D.src===1?(D.ss||1):D.play?djRate(k):0};D.loop={i,a,b:a+L,roll:1};D.node.port.postMessage({y:'loop',a:a*D.sr,b:(a+L)*D.sr});}
  else if(D.roll&&D.roll.i===i){const r=D.roll;D.roll=null;D.loop=null;D.node.port.postMessage({y:'loop'});djSeek(k,r.p0+(ctx.currentTime-r.t0)*r.v);}
  djSyncSend(k);}
 emit({type:'dj',k});}
function djPadMode(k,m){const D=DJ.d[k];if(D.roll)djPad(k,D.roll.i,false);if(D.scratch)djScratch(k,0);const was=D.pm;D.pm=clamp(m|0,0,7);if(was===7&&D.pm!==7)djFzStop(k,true);emit({type:'dj',k});}
function djCueClear(k,i){const D=DJ.d[k];if(i==null)D.cues.fill(null);else D.cues[i]=null;emit({type:'dj',k});}
function djLoopOff(k){const D=DJ.d[k];D.loop=null;D.roll=null;if(D.node)D.node.port.postMessage({y:'loop'});djSyncSend(k);emit({type:'dj',k});}
// BPM à la main : saisie (centièmes), TAP (moyenne des 8 derniers appuis, la grille est recalée sur l'instant), et flèches pour caler au toucher
const DJTAP=[[],[]];
function djSetBpm(k,b){const D=DJ.d[k];if(!D.n)return;b=Math.round(clamp(b,40,250)*100)/100;if(!D.bpm)D.b0=djNow(D);D.bpm=b;D.conf=1;
 if(D.sync){const M=djMatch(D);D.syncM=M.mult;if(D.src===1)D.corr=M.ratio;}
 djSend(k,{rate:djRate(k),corr:D.corr});djGridSend(k);djSyncSend(k);emit({type:'dj',k});}
function djTap(k){const D=DJ.d[k];if(!D.n)return;const t=performance.now()/1000,L=DJTAP[k];if(L.length&&t-L[L.length-1]>2)L.length=0;L.push(t);if(L.length>8)L.shift();if(L.length<2)return;
 const b=clamp(Math.round(60/((L[L.length-1]-L[0])/(L.length-1))*100)/100,40,250),now=djNow(D),bt=60/b;
 D.b0=D.bpm?now-Math.round((now-D.b0)/bt)*bt:now;D.bpm=b;D.conf=1;if(D.b0<0)D.b0=((D.b0%bt)+bt)%bt;
 if(D.sync){const M=djMatch(D);D.syncM=M.mult;if(D.src===1)D.corr=M.ratio;}
 djSend(k,{rate:djRate(k),corr:D.corr});djGridSend(k);djSyncSend(k);emit({type:'dj',k});}
// flèches ◀ ▶ : retenir ou pousser le disque, comme la main sur le plateau. Tant qu'on appuie, la platine ralentit ou accélère
// (2 % tout de suite, jusqu'à 8 % en gardant appuyé) ; au relâché, elle reprend sa vitesse. La PLL de phase est suspendue pendant
// le geste (elle ne doit pas annuler le calage à la main) ; au relâché, le calage obtenu devient la référence de la grille.
function djBend(k,s){const D=DJ.d[k];if(!D)return;s=s<0?-1:s>0?1:0;if(s===(D.bendS||0))return;
 if(s){D.bendT=ctx?ctx.currentTime:0;D.bend=s*.02;}
 else D.bend=0;   // [GRILLE] les flèches ◀ ▶ ne touchent plus b0 : la grille ne bouge que par le mode GRILLE
 D.bendS=s;if(D.node){D.rate=djRate(k);djSend(k,{rate:D.rate});if(D.src===1)djSend(k,{corr:(D.corr||1)*(1+D.bend)});}djSyncSend(k);emit({type:'dj',k});}
function djNudge(k,s){const D=DJ.d[k];if(!D.n)return;const d=s*.005;if(D.node)D.node.port.postMessage({y:'shift',d:d*D.sr});emit({type:'dj',k});}
// ---- SYNC dans les deux sens (toutes les 25 ms) ----
// décale tout le transport de TAMBOUR de dt secondes (positif = plus tard) : séquenceur, arpèges, horloge des effets.
// postClk() est indispensable après un décalage : sans lui, les effets DJ (STUTTER, DUB, DELAY, CUTTER) et les platines
// restaient calés sur l'ancienne grille et dérivaient à chaque correction.
function djShiftTransport(dt){if(!playing||!dt)return;master.next+=dt;for(const r of trk)r.next+=dt;for(const A of ARPS)if(A.run)A.next+=dt;postClk();}
function djTickStop(){if(DJ.timer){clearInterval(DJ.timer);DJ.timer=null;}}
// [TAMBOUR VINYLE · GRAPHE] longueur du disque = cycle complet du motif au BPM courant
// (16 pas = une mesure ; 64 pas = 4 mesures ; 16 s maximum à 48 kHz).
function djTam2Len(){let m=16;for(const T of S.pat.t){const l=(T.len|0)||16;if(l>m)m=l;}const cyc=16*Math.ceil(m/16),sec=cyc*base16(),sr=ctx?ctx.sampleRate:48000;return clamp(Math.round(sec*sr),512,Math.round(sr*16));}
// Toutes les 25 ms : longueur du motif et phase (début du cycle) horodatée à l'heure audio.
// La phase est celle de master.tick - master.c0 : le disque et le fantôme partagent le même zéro.
function djTam2Tick(){if(!ctx)return;const sr=ctx.sampleRate,n=djTam2Len(),loop=n/sr,run=playing?1:0;let p=0;
 if(playing){p=(master.tick-master.c0)*base16()-(master.next-ctx.currentTime);p%=loop;if(p<0)p+=loop;}
 const at=ctx.currentTime;
 for(let k=0;k<2;k++){const D=DJ.d[k];if(D.src!==4||!D.node)continue;
  if(D.vlen!==n){D.vlen=n;D.node.port.postMessage({y:'tlen',n});}
  D.node.port.postMessage({y:'tamph',p,at,run});}}
// [TAMBOUR VINYLE · CHANGEMENT DE SONG] Quand le motif en attente devient le motif courant (lancement à tb, heure
// audio), la platine est prévenue : elle reprend le direct sur le nouveau song au lieu d'attendre que le disque B
// soit plein et que A reboucle. Appelé par sched() (transport) au moment exact du lancement et par play().
function djTam2Go(t,n){const N=n==null?djTam2Len():n;for(let k=0;k<2;k++){const D=DJ.d[k];if(D.src===4&&D.node)D.node.port.postMessage({y:'tamgo',t:+t||0,n:N});}}
function djTick(){if(!ctx)return;if(!DJ.d.some(D=>D.node)){djTickStop();return;}const now=ctx.currentTime;djFzMute();djTam2Tick();
 // calibrage du timecode : fréquence de la porteuse mesurée pendant ~1,6 s de lecture normale (33 tours, pitch à 0).
 // On refuse une mesure instable (plat scratchée, aiguille qui saute) et on ne force le sens QUE si le décodage est
 // vraiment stéréo (en mono, la fréquence est toujours positive) et que le sens n'a pas été posé à la main.
 if(DJ.cal){const C=DJ.cal,D=DJ.d[C.k];C.s+=D.hz;C.m++;
   if(C.m===1){C.lo=D.hz;C.hi=D.hz;}else{if(D.hz<C.lo)C.lo=D.hz;if(D.hz>C.hi)C.hi=D.hz;}
   if(D.q===2)C.st=(C.st||0)+1;
   if(now-C.t0>1.6){const f=C.s/Math.max(1,C.m),ecart=C.hi-C.lo,bon=Math.abs(f)>250&&Math.abs(f)<6000&&ecart<Math.max(2,Math.abs(f)*.02);DJ.cal=null;
     if(bon){DJ.f0=Math.abs(f);if(!DJ.dirLock&&C.st>4)DJ.dir=f<0?-1:1;
       for(let j=0;j<2;j++)djSend(j,{f0:DJ.f0,dir:DJ.dir});djNatSet();emit({type:'dj',cal:1,f0:DJ.f0,dir:DJ.dir});}
     else emit({type:'dj',cal:0,f:f,ecart:ecart});}}
 // [MAÎTRE / ESCLAVE] le maître commande le DÉPART et l'ARRÊT : un esclave armé part calé dès que le maître lance, et un
 // esclave qui joue s'arrête avec lui (sa position est gardée : ▶ le relance calé). Le maître est TAMBOUR (son transport) ou
 // une platine (sa lecture), voir djMasterRun.
 {const run=djMasterRun();
  if(run!==DJ.run){DJ.run=run;
   for(let k=0;k<2;k++){const D=DJ.d[k];if(!djSlave(k)||!D.n||!D.node)continue;
    if(run){djStartSync(k);}                                              // le départ du maître lance l'esclave, calé
    else if(!run&&(D.play||D.arm)){D.arm=0;D.play=0;djSend(k,{play:0});emit({type:'dj',k});}}}}
 const g0=master.next-master.tick*base16(),tb=4*base16(),phT=(now-g0)/tb;
 for(let k=0;k<2;k++){const D=DJ.d[k];if(!D.node||(!D.n&&D.src!==4))continue;   // TAMBOUR VINYLE vit sans morceau chargé
  // vitesse « à la main » (sans la correction du SYNC), lissée ~0,3 s ; stable = pas de scratch en cours
  // BEND au vinyle : on ne peut pas ralentir le disque, mais on peut moduler la vitesse de lecture (c'est le geste du DJ).
  if(D.bendS){const b=D.bendS*Math.min(.08,.02+(now-D.bendT)*.06);if(Math.abs(b-D.bend)>.001){D.bend=b;
    if(D.src===1)djSend(k,{corr:(D.corr||1)*(1+b)});else{D.rate=djRate(k);djSend(k,{rate:D.rate});}}}
  // vitesse de base (sans la correction de phase de la PLL, qui fait ±8 % pendant un recalage) : c'est elle qui dit
  // si la platine tourne régulièrement ; la vitesse effective (D.sp, PLL comprise) reste celle qu'on entend.
  const base=(D.src===1||D.src===4)?D.tc:D.sp/((D.corr||1)*(1+(D.phc||0)));D.ss+=(base-D.ss)*.08;
  const stable=Math.abs(base-D.ss)<.02+.02*Math.abs(D.ss)&&Math.abs(D.ss)>.4;
  // tempo : la platine prend le tempo le plus proche (demi ou double temps si c'est plus juste), la phase est tenue
  // par la PLL du fil audio (tb-deck) : plus aucun saut de position, le scratch n'est pas combattu.
  if(D.sync&&D.bpm){const M=djMatch(D);
   if(M.mult!==D.syncM){D.syncM=M.mult;djGridSend(k);}
    if(D.src===0&&!D.scratch){const r=M.ratio*(1+(D.bend||0));if(Math.abs(r-D.rate)>1e-6){D.rate=r;djSend(k,{rate:r});}}
   else if(stable){const want=clamp(M.ratio/(D.ss||1),.25,4);if(Math.abs(want-D.corr)>1e-5){D.corr+=(want-D.corr)*.25;djSend(k,{corr:D.corr*(1+(D.bend||0))});}}}
  else if(D.syncM!==1)D.syncM=1;
  // TAMBOUR SUIT la platine (sauf si Ableton Link ou l'horloge MIDI commande déjà le tempo : une seule autorité)
  if(DJ.follow===k&&D.bpm&&stable&&D.ss>.4&&!D.bendS&&!synOwner()){
   const T=clamp(TB_SYNC.tempoDeck(D.bpm,D.ss,djMult(D)),20,420);
   if(Math.abs(T-S.bpm)>.02&&now-DJ.lastBpm>.2){DJ.lastBpm=now;setBpm(S.bpm+(T-S.bpm)*(Math.abs(T-S.bpm)>3?1:.5));}
   if(playing){const lb=D.loop?(D.loop.b-D.loop.a)/djBeat(D):1,entier=Math.abs(lb-Math.round(lb))<.01;
    if(entier){const d=TB_SYNC.wrap(phT-djMult(D)*((djNow(D)-D.b0)/djBeat(D)));
     if(Math.abs(d)>.004)djShiftTransport(clamp(d*tb*.25,-.0015,.0015));}}}}
 // [MAÎTRE / ESCLAVE] maître = platine : c'est SA grille qui sert d'horloge aux esclaves (le fil audio extrapole entre deux
 // envois, 10 par seconde suffisent ; postClk() envoie déjà l'horloge à chaque changement de tempo ou de transport).
 if(DJ.follow>=0&&now-(DJ.clkT||0)>.1){DJ.clkT=now;postClkDj();}
 // [TAMBOUR] forme d'onde du live : lecture de l'analyseur déjà posé sur la sortie master (aucun réacheminement)
 djLiveTick();
}
// écart avec le maître, pour aider à caler la platine à l'oreille : tempo réel (interprétation comprise) et phase (temps, + = la platine avance)
function djInfo(k){const D=DJ.d[k];
 // [TAMBOUR VINYLE] pas de morceau chargé : seule la vitesse du vinyle (lissée dans D.ss) est utile à l'interface
 if(D.src===4)return{bpm:0,tempo:0,pos:0,dur:0,speed:D.ss||0,ss:D.ss||0,corr:1,pitch:D.pitch,dBpm:0,dPh:null,mult:1,quant:D.quant,conf:0,bar:0,barConf:0,alt:null,debut:0,pll:0,cue:0,arm:0};
 if(!D.n)return null;const bt=djBeat(D);
 const tempo=djTempo(D),phM=djMasterPhase();
 const dPh=D.bpm?(D.sync&&D.dq!=null&&!D.bendS?D.dq:(phM==null?null:TB_SYNC.wrap((djNow(D)-D.b0)/bt-phM/djMult(D)))):null;
 return{bpm:D.bpm,tempo,pos:djNow(D),dur:D.dur,speed:D.src===1?(D.ss||0)*(D.corr||1):D.sp,ss:D.ss,corr:D.corr,pitch:D.pitch,
  dBpm:tempo-djMasterTempo(),dPh,mult:djMult(D),quant:D.quant,conf:D.conf,bar:D.bar,barConf:D.barConf,alt:D.alt,debut:djDebut(D),pll:djPll(D),cue:D.cue,arm:D.arm||0};}
// ---- [TAMBOUR] forme d'onde du live, SANS TOUCHER AU ROUTAGE ----
// Le son de TAMBOUR ne passe pas par les platines : il sort par son propre chemin (mixage master). Pour l'afficher, on ne
// fait que LIRE l'analyseur déjà posé sur cette sortie (G.an = master.vu, un passe-plat traversé par le signal) : aucun
// nœud n'est ajouté au chemin du son, aucun gain n'est touché, le son sort exactement comme avant.
// Un anneau de colonnes (DJ_BPS par seconde, 32 s) reçoit graves / médiums / aigus comme les formes d'onde des morceaux ;
// l'interface le fait défiler sous la tête de lecture, calé sur la grille du séquenceur.
const DJL={n:DJ_BPS*32,lo:null,mi:null,hi:null,a:null,buf:null,z1:0,z2:0,pk:.05,k:-1e9,t:0,
 bl:new Float32Array(64),bm:new Float32Array(64),bh:new Float32Array(64),bn:new Float32Array(64)};
function djLiveBuf(){if(DJL.lo)return DJL;const n=DJL.n,m=()=>new Uint8Array(n);DJL.lo=m();DJL.mi=m();DJL.hi=m();DJL.a=m();if(!DJL.buf)DJL.buf=new Float32Array(2048);return DJL;}
// ce que l'interface lit pour dessiner la platine TAMBOUR (k = dernière colonne écrite, t = instant de capture).
// La lecture pousse la capture au besoin (toutes les 25 ms au plus) : le graphe vit même si aucun moteur de platine
// n'est encore créé (écran DJ ouvert, son lancé après coup).
function djLive(){const L=djLiveBuf();if(ctx&&G&&G.an&&(!L.t||ctx.currentTime-L.t>.024))djLiveTick();
 return{n:L.n,lo:L.lo,mi:L.mi,hi:L.hi,a:L.a,k:L.k,t:L.t,bps:DJ_BPS};}
function djLiveTick(){if(!ctx||!G||!G.an)return;const an=G.an,L=djLiveBuf();
 // l'analyseur ne renvoie que sa dernière fenêtre : on l'élargit à 2048 échantillons (43 ms) pour couvrir les 25 ms du tour
 if(an.fftSize<2048)try{an.fftSize=2048;}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-26-module-dj', e); }
 if(L.buf.length!==an.fftSize)L.buf=new Float32Array(an.fftSize);
 const x=L.buf;an.getFloatTimeDomainData(x);
 const n=x.length,sr=SR||48000,t1=ctx.currentTime,t0=t1-n/sr,c0=Math.floor(t0*DJ_BPS),c1=Math.floor(t1*DJ_BPS);
 let nc=c1-c0;if(!(nc>0))return;if(nc>64)nc=64;
 const a1=1-Math.exp(-2*Math.PI*200/sr),a2=1-Math.exp(-2*Math.PI*2500/sr);
 const bl=L.bl,bm=L.bm,bh=L.bh,bn=L.bn;bl.fill(0,0,nc);bm.fill(0,0,nc);bh.fill(0,0,nc);bn.fill(0,0,nc);let pk=0;
 for(let i=0;i<n;i++){const v=x[i];L.z1+=a1*(v-L.z1);L.z2+=a2*(v-L.z2);const md=L.z2-L.z1,hi=v-L.z2;
  const j=Math.floor((t0+i/sr)*DJ_BPS)-c0;if(j>=0&&j<nc){bl[j]+=L.z1*L.z1;bm[j]+=md*md;bh[j]+=hi*hi;bn[j]++;}
  const av=v<0?-v:v;if(av>pk)pk=av;}
 L.pk=Math.max(pk,L.pk*.9995);const g=255/Math.max(1e-4,L.pk);
 for(let j=0;j<nc;j++){const ix=((c0+j)%L.n+L.n)%L.n,r=Math.sqrt(1/Math.max(1,bn[j]))*g,u=(s)=>Math.min(255,Math.round(Math.sqrt(s)*r));
  L.lo[ix]=u(bl[j]);L.mi[ix]=u(bm[j]);L.hi[ix]=u(bh[j]);L.a[ix]=u(bl[j]+bm[j]+bh[j]);}
 L.k=c1;L.t=t1;}
// ---- entrée audio (platine USB, carte son) et calibrage du timecode ----
async function djDevices(){try{const L=await navigator.mediaDevices.enumerateDevices();return L.filter(d=>d.kind==='audioinput').map(d=>({id:d.deviceId,label:d.label||'Entrée audio'}));}catch(e){return[];}}
// [VINYLE] iOS : la page tourne en session « playback » (son gardé en mode silencieux), qui interdit l'enregistrement.
// Le temps que l'entrée sert, on passe en « play-and-record », puis on revient en « playback ».
// [DVS · ENTRÉE USB] Le type de session suit UNIQUEMENT l'entrée réellement ouverte (rec). « usbOut » servait avant le
// OUI/NON à passer en play-and-record dès qu'une platine était branchée : il restait à 1 après un échec d'ouverture
// (ou un retour en MORCEAU) et le micro de l'iPad restait actif, voyant orange compris. La page ouvre déjà
// « play-and-record » dans djOpen (djSess(1)) juste avant tcStart : l'ordre qui marchait est conservé.
function djSessType(rec){return rec?'play-and-record':'playback';}
function djSess(rec){if(!DJ_ON)return;
 // [DVS · SESSION] la bascule initiale en « play-and-record » est faite par djOpen AVANT tcNat (état qui marchait : c'est
 // WebKit qui garde le contexte audio vivant). Ensuite tcNat gèle la catégorie : les événements usb ne la reposent plus.
 if(DJ.tcNat)return;
 try{if(typeof FREDONNE!=='undefined'&&FREDONNE.actif)return;}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-26-module-dj', e); }try{if(navigator.audioSession&&'type' in navigator.audioSession)navigator.audioSession.type=djSessType(rec);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-26-module-dj', e); }}
function djUsbOut(on){if(!DJ_ON)return;on=on?1:0;if(DJ.usbOut===on)return;DJ.usbOut=on;djSess(!!(DJ.natOn||DJ.stream||DJ.opening));}
// [VINYLE] choix automatique : la platine USB (ou la carte son) plutôt que le micro de l'iPad
const DJMIC=/micro|built-in|intégr|ipad|iphone|headset|casque/i;
async function djPick(){const L=await djDevices();const u=L.find(d=>/usb|codec|turntable|platine/i.test(d.label))||L.find(d=>d.label&&d.label!=='Entrée audio'&&!DJMIC.test(d.label)&&d.id!=='default'&&d.id!=='communications');return u?u.id:'';}
// décodeurs timecode remis à zéro quand l'entrée change : sans cela, le morceau chargé saute au rebranchement
// [DVS] et le verrou de timecode est oublié : le direct redevient audible tant qu'aucun q > 0 n'est revenu.
function djTcReset(){DJ.d.forEach(D=>{D.tcLock=0;if(D.node)D.node.port.postMessage({y:'tcreset'});});djXf();}
// [VINYLE] app iPad : le module natif lit la platine USB lui-même (getUserMedia de WebKit : traitement de la voix, mono, micro gardé).
// Fournisseur : {start({f0,dir}) → Promise<{ok,label,ch,err,fallback}>, stop(), set({f0,dir})} ; la vitesse arrive par djExt (~100 Hz).
// démarrage instantané du vinyle (voir istep, tb-deck) : allumé par défaut
function djInstant(on){DJ.inst=on?1:0;for(let k=0;k<2;k++)djSend(k,{ist:DJ.inst});emit({type:'dj'});}
// arrêt instantané du vinyle (voir istep, tb-deck) : allumé par défaut
function djInstantStop(on){DJ.istp=on?1:0;for(let k=0;k<2;k++)djSend(k,{istp:DJ.istp});emit({type:'dj'});}
function djNative(pv){DJ.nat=pv||null;}
// [VINYLE · PRISE EN MAIN A/B] une seule platine suit le timecode ; l'autre continue à sa vitesse stable.
function djVinyleDeck(k){k=k|0;if(k!==0&&k!==1)return DJ.vinyleActif;const av=DJ.vinyleActif;DJ.vinyleActif=k;
 for(let i=0;i<2;i++){const D=DJ.d[i];if(D.node)D.node.port.postMessage({y:'vactif',on:i===k?1:0});}
 if(av!==k)emit({type:'dj'});return k;}
function djExtSend(m){DJ.d.forEach(D=>{if(D.node)D.node.port.postMessage(m);});}
/* ===================== [LATENCE DVS] MESURER LE TRAJET TIMECODE → AUDIO =====================
 * Mesure seule, aucun effet sur le son. Quatre points sont horodatés :
 *   capture native    : hostTime (mach_absolute_time en ms), déjà joint à chaque message 'tc' ;
 *   réception JS      : performance.now() au début de djExt -> âge JS (dvLatTick) ;
 *   réception worklet : currentTime à l'arrivée du message 'ext' (tb-deck, latRecoit) ;
 *   bloc rendu        : currentTime au début du process qui consomme le message (latBloc).
 * Les horloges mach, performance.now et currentTime n'ont pas la même origine : chaque âge est ramené au
 * meilleur trajet observé (minimum depuis le reset côté JS, offset xoff du worklet). C'est un excédent de
 * latence, pas une latence absolue : celle-ci se mesure en boucle physique (entrée + sortie sur la même carte).
 * Les anneaux du worklet reviennent sur demande : {y:'lat', get:id} -> {y:'lat', id, n, tot, rx, blk, att}.
 */
const DVLAT={cap:2048,n:0,i:0,ages:new Float32Array(2048),dts:new Float32Array(2048),off:null,lastP:0,maxAge:0};
function dvLatReset(){
 const L=DVLAT;L.n=0;L.i=0;L.off=null;L.lastP=0;L.maxAge=0;
 for(let k=0;k<2;k++){const D=DJ.d[k];if(D.node&&D.node.port)D.node.port.postMessage({y:'lat',reset:1});}
}
function dvLatTick(e,now){
 const hs=+e.hostTime||0;if(!(hs>0))return;
 const d=now-hs;if(DVLAT.off==null||d<DVLAT.off)DVLAT.off=d;   // meilleur trajet observé depuis le reset
 let a=d-DVLAT.off;if(a<0)a=0;if(a>DVLAT.maxAge)DVLAT.maxAge=a;
 const i=DVLAT.i;DVLAT.ages[i]=a;DVLAT.dts[i]=DVLAT.lastP>0?now-DVLAT.lastP:0;
 DVLAT.i=i+1>=DVLAT.cap?0:i+1;if(DVLAT.n<DVLAT.cap)DVLAT.n++;DVLAT.lastP=now;
}
function dvLatQ(s,p){if(!s.length)return null;const i=(s.length-1)*p,f=Math.floor(i),c=Math.ceil(i);return s[f]+(s[c]-s[f])*(i-f);}
// n · min · médiane · p95 · p99 · max (ms), percentile interpolé ; null si aucune mesure.
function dvLatResume(a){
 if(!a||!a.length)return null;
 const s=Array.prototype.slice.call(a).sort((x,y)=>x-y),n=s.length;
 return {n,min:+s[0].toFixed(2),med:+dvLatQ(s,.5).toFixed(2),p95:+dvLatQ(s,.95).toFixed(2),p99:+dvLatQ(s,.99).toFixed(2),max:+s[n-1].toFixed(2)};
}
function dvLatJsResume(){
 const n=DVLAT.n;if(!n)return null;let maxDt=0;
 for(let j=0;j<n;j++)if(DVLAT.dts[j]>maxDt)maxDt=DVLAT.dts[j];
 const r=dvLatResume(DVLAT.ages.subarray(0,n));r.maxIntervalle=+maxDt.toFixed(2);return r;
}
// Demande aux tb-deck leurs anneaux (réception worklet, bloc rendu, attente) ; fuseau de sécurité 600 ms.
function djLatStats(){
 const js=dvLatJsResume(),nodes=[];for(let k=0;k<2;k++){const D=DJ.d[k];if(D.node&&D.node.port)nodes.push(D.node);}
 if(!nodes.length)return Promise.resolve({js,worklet:null});
 return new Promise((resolve)=>{
  const id=++DJ.latId;if(!DJ.latQ)DJ.latQ={};
  let reste=nodes.length,fini=0,tot=0,tm=0;const rx=[],blk=[],att=[];
  const terminer=()=>{if(fini)return;fini=1;clearTimeout(tm);delete DJ.latQ[id];
   resolve({js,worklet:tot||rx.length?{n:rx.length,recus:tot,rx:dvLatResume(rx),blk:dvLatResume(blk),att:dvLatResume(att)}:null});};
  DJ.latQ[id]=(m)=>{tot+=m.tot|0;const lim=Math.min(m.n|0,(m.rx&&m.rx.length)||0);
   for(let j=0;j<lim;j++){rx.push(+m.rx[j]);if(m.blk[j]>=0)blk.push(+m.blk[j]);if(m.att[j]>=0)att.push(+m.att[j]);}
   if(--reste<=0)terminer();};
  tm=setTimeout(terminer,600);
  nodes.forEach(nd=>nd.port.postMessage({y:'lat',get:id}));
 });
}
// [TIMECODE PAR MIDI] la réception réseau remplace l'entrée audio locale : on referme l'entrée native en cours si besoin.
function djSetNetExt(on){on=on?1:0;if(DJ.netExt===on)return;DJ.netExt=on;
 if(on&&(DJ.natOn||DJ.opening||DJ.stream)){const p=djInput(false);if(p&&p.catch)p.catch(()=>{});}
 emit({type:'dj'});}
function djExt(e){if(!e||(!DJ.natOn&&!DJ.netExt))return;
 const now=performance.now();dvLatTick(e,now);   // [LATENCE DVS] âge du message à la réception JS
 // [DVS] en plus de la vitesse : position cumulée du sillon (s), horodatage (ms), fréquence du décodeur et époque.
 const m={y:'ext',on:1,v:+e.v||0,q:e.q|0,hz:+e.hz||0,lev:+e.lev||0};
 if(e.position!=null){m.position=+e.position||0;m.hostTime=+e.hostTime||0;m.sr=+e.sr||48000;m.epoch=e.epoch|0;}
 DJ.d.forEach(D=>{if(D.node&&(D.src===1||D.src===4))D.node.port.postMessage(m);});}
// [DVS] tlag : avance du direct sur la tête de lecture, en ms (120 par défaut). C'est la marge pour pousser le disque en avant.
function djTlag(ms){ms=Math.round(clamp(+ms||120,40,1000));DJ.tlagMs=ms;for(let k=0;k<2;k++)if(DJ.d[k].node)DJ.d[k].node.port.postMessage({y:'set',o:{tlagMs:ms}});emit({type:'dj'});return ms;}
// [DISQUE MAGIQUE · SLIP] on/off global : à la libération d'un scratch, la tête revient au direct (temps du séquenceur).
// Sans SLIP, le décalage physique du sillon est conservé (voir le worklet 13a-disque-magique.js / tb-deck).
function djSlip(on){const v=on==null?!DJ.slip:(on?1:0);if(v===!!DJ.slip)return !!v;DJ.slip=v;for(let k=0;k<2;k++){const D=DJ.d[k];if(D.node)D.node.port.postMessage({y:'slip',on:v});}emit({type:'dj'});return !!v;}
// [RESTAURATION VINYLE] réglage global appliqué aux deux platines (source VINYLE uniquement ; le worklet l'ignore en TAMBOUR VINYLE).
function djVinylSend(k){const D=DJ.d[k];if(!D.node)return;D.node.port.postMessage({y:'vinyl',o:{preset:DJ.vinylPreset|0,riaa:DJ.vinylRiaa?1:0}});}
function djVinylRestore(preset,riaa){if(preset!=null)DJ.vinylPreset=clamp(preset|0,0,3);if(riaa!=null)DJ.vinylRiaa=riaa?1:0;for(let k=0;k<2;k++)djVinylSend(k);emit({type:'dj'});return {preset:DJ.vinylPreset,riaa:!!DJ.vinylRiaa};}
// [DVS · SORTIE] état de routage natif : l'interface affiche « SORTIE SUR LA PLATINE » quand iOS y laisse le son.
function djExtErr(e){if(!DJ.natOn)return;DJ.natOn=false;DJ.tcNat=0;DJ.label='';DJ.ch=0;djExtSend({y:'ext',on:0});DJ.d.forEach(D=>{D.tcLock=0;});djSess(0);djXf();emit({type:'dj',err:(e&&e.err)||'ENTRÉE PERDUE'});djPlug();}
function djNatSet(){if(DJ.natOn&&DJ.nat&&DJ.nat.set)try{DJ.nat.set({f0:DJ.f0,dir:DJ.dir});}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-26-module-dj', e); }}
function djNeed(){return DJ.d.some(E=>E.src===1||E.src===2||E.src===4);}
// une platine passe en VINYLE ou THRU : l'entrée s'ouvre seule ; plus aucune n'en a besoin : elle se ferme (le son revient en « playback »)
function djAuto(){if(!DJ_ON)return;
 // [TIMECODE PAR MIDI] le timecode vient de l'autre instance : ne pas ouvrir l'entrée audio locale.
 if(DJ.netExt)return Promise.resolve({ok:true,ch:DJ.ch||2,label:DJ.label||'TIMECODE PAR MIDI'});
 if(djNeed()){if(!DJ.inp&&!DJ.natOn)return DJ.opening||djInput(DJ.dev||'auto');return Promise.resolve({ok:true,ch:DJ.ch,label:DJ.label||''});}
 if(DJ.stream||DJ.natOn)djInput(false);return Promise.resolve({ok:true,off:1});}
function djInput(dev){if(!DJ_ON)return Promise.resolve({ok:false,err:'MODULE DJ COUPÉ'});const tok=DJ.inTok=(DJ.inTok||0)+1;const pr=djOpen(dev,tok);if(dev!==false&&dev!=null){DJ.opening=pr;pr.then(()=>{if(DJ.opening===pr)DJ.opening=null;});}return pr;}
async function djOpen(dev,tok){if(DJ.natOn){DJ.natOn=false;DJ.tcNat=0;try{DJ.nat.stop();}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-26-module-dj', e); }djExtSend({y:'ext',on:0});}if(DJ.stream){DJ.stream.getTracks().forEach(t=>{t.onended=null;t.stop();});DJ.stream=null;}if(DJ.inp){try{DJ.inp.disconnect();}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-26-module-dj', e); }DJ.inp=null;}DJ.ch=0;DJ.label='';djTcReset();DJ.tcNat=0;
 if(dev===false||dev==null){DJ.dev='';DJ.tcNat=0;djSess(0);emit({type:'dj'});return{ok:true,off:1};}
 await init();if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)return{ok:false,err:'Entrée audio indisponible ici'};
 if(!DJ.dcOn){DJ.dcOn=1;try{navigator.mediaDevices.addEventListener('devicechange',djPlug);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-26-module-dj', e); }}
 // [DVS · SESSION] RETOUR À L'ÉTAT QUI MARCHAIT (archive « TAMBOUR vinyle natif », 5 déc.) : la page met d'abord
 // WebKit en « play-and-record » (navigator.audioSession.type), PUIS appelle tcStart. Ce passage par WebKit garde le
 // contexte Web Audio vivant ; quand le natif posait seul .measurement (#49), le timecode arrivait mais le son se coupait.
 // tcNat empêche ensuite les événements de route (usb, sessionLecture) de reposer la catégorie en boucle.
 const voieNative=!!(DJ.nat&&(dev==='auto'||dev===''));
 djSess(1);if(voieNative)DJ.tcNat=1;
 // [VINYLE · REPRISE] iOS coupe/réveille le moteur WebKit quand la session passe en playAndRecord ou change de route.
 // Ce guetteur était installé APRÈS le retour de la voie native : le timecode USB arrivait, le morceau « jouait »,
 // mais le contexte Web Audio restait suspended/interrupted et aucun son ne sortait. Il vaut pour les deux voies.
 if(!ctx._tbRes){ctx._tbRes=1;ctx.addEventListener('statechange',()=>{if(ctx.state==='suspended'||ctx.state==='interrupted')ctx.resume().catch(()=>{});});}
 // app iPad : lecture native en automatique ; si le module natif n'a pas cette fonction (ancienne app), on passe par getUserMedia
 if(DJ.nat&&(dev==='auto'||dev==='')){await new Promise(r=>setTimeout(r,150));let r;try{r=await DJ.nat.start({f0:DJ.f0,dir:DJ.dir});}catch(e){r={ok:false,err:(e&&e.message)||String(e)};}
  if(tok!==DJ.inTok){if(r&&r.ok)try{DJ.nat.stop();}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-26-module-dj', e); }return{ok:false,err:'remplacée'};}
  if(r&&r.ok){DJ.natOn=true;DJ.label=(r.label||'PLATINE USB')+' · NATIF';DJ.ch=r.ch|0;
   // tcOpen a posé la session playAndRecord/measurement : le contexte Web Audio peut être suspendu à cet instant.
   // On le relance tout de suite, puis une fois après la fin des notifications de route d'iOS.
   try{if(ctx.state!=='running')ctx.resume().catch(()=>{});}catch (e) { /* rien */ }
   setTimeout(()=>{try{if(ctx.state!=='running')ctx.resume().catch(()=>{});}catch (e) { /* rien */ }},400);
   emit({type:'dj'});return{ok:true,ch:DJ.ch,label:DJ.label,natif:1};}
  // [VOIX] l'entrée n'a pas pu s'ouvrir : la session repart TOUJOURS en lecture seule, même si une platine attend encore
  // (sinon « play-and-record » + micro intégré + haut-parleur = traitement de voix sur la sortie, son dégradé) ; djPlug retentera.
  if(!(r&&r.fallback)){DJ.tcNat=0;djSess(0);return{ok:false,err:(r&&r.err)||'PLATINE USB NON TROUVÉE'};}}
 // [DVS · SESSION] repli sur l'entrée de la page (ancienne app) : la page redevient maîtresse de la session.
 if(voieNative){DJ.tcNat=0;djSess(1);}
 const base={channelCount:{ideal:2},echoCancellation:false,noiseSuppression:false,autoGainControl:false};
 const get=async(id)=>navigator.mediaDevices.getUserMedia({audio:id?Object.assign({deviceId:{exact:id}},base):base});
 let st=null,err=null,auto=dev==='auto'||dev==='';
 // un appareil retenu qui n'est plus là (identifiant périmé, platine débranchée) : on retombe sur le choix automatique
 if(!auto&&dev){try{st=await get(dev);}catch(e){err=e;auto=true;}}
 if(auto){const id=await djPick();try{st=await get(id||'');}catch(e){err=e;if(id)try{st=await get('');}catch(e2){err=e2;}}
  // première ouverture : les noms des appareils n'apparaissent qu'après l'autorisation ; on refait le choix et on bascule sur la platine si besoin
  if(st&&!id){const id2=await djPick(),t0=st.getAudioTracks()[0],cur=t0&&t0.getSettings?t0.getSettings().deviceId:'';if(id2&&id2!==cur){try{const s2=await get(id2);st.getTracks().forEach(t=>t.stop());st=s2;}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-26-module-dj', e); }}}}
 // automatique : jamais le micro de l'iPad (ou de l'ordinateur) : il ne porte pas de timecode, et il reprend le son des enceintes (larsen)
 if(st&&auto){const lab=(st.getAudioTracks()[0]||{}).label||'';
  if(DJMIC.test(lab)&&!/usb|codec|turntable|platine/i.test(lab)){const L=await djDevices(),o=L.find(d=>d.label&&d.label!=='Entrée audio'&&!DJMIC.test(d.label)&&d.id!=='default'&&d.id!=='communications');
   if(o)try{const s2=await get(o.id);st.getTracks().forEach(t=>t.stop());st=s2;}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-26-module-dj', e); }
   if(DJMIC.test((st.getAudioTracks()[0]||{}).label||'')){st.getTracks().forEach(t=>t.stop());st=null;err={name:'PLATINE USB NON TROUVÉE : SEUL LE MICRO RÉPOND'};}}}
 if(tok!==DJ.inTok){if(st)st.getTracks().forEach(t=>t.stop());return{ok:false,err:'remplacée'};}
 // [VOIX] entrée impossible : retour systématique en lecture seule (le micro intégré ne doit jamais rester ouvert)
 if(!st){djSess(0);return{ok:false,err:(err&&err.name)||String(err)};}
 DJ.stream=st;if(!auto&&dev)DJ.dev=dev;
 // branchement d'une platine USB : iOS change la session audio (enregistrement) et peut suspendre le moteur ; on le relance dès qu'il s'arrête
 if(!ctx._tbRes){ctx._tbRes=1;ctx.addEventListener('statechange',()=>{if(ctx.state==='suspended'||ctx.state==='interrupted')ctx.resume().catch(()=>{});});}
 if(ctx.state!=='running')ctx.resume().catch(()=>{});
 djTcReset();DJ.inp=ctx.createMediaStreamSource(st);for(let k=0;k<2;k++){if(!DJ.d[k].node)djNode(k);else djWire(k);}
 const tr=st.getAudioTracks()[0],se=tr&&tr.getSettings?tr.getSettings():{};DJ.ch=se.channelCount||DJ.inp.channelCount||0;DJ.label=tr?tr.label:'';
 // platine débranchée : l'entrée se ferme ; elle se rouvrira seule quand un appareil revient (djPlug)
 if(tr)tr.onended=()=>{if(DJ.stream!==st)return;try{DJ.inp.disconnect();}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-26-module-dj', e); }DJ.inp=null;DJ.stream=null;DJ.ch=0;DJ.label='';djTcReset();emit({type:'dj'});djPlug();};
 emit({type:'dj'});return{ok:true,ch:DJ.ch,label:DJ.label};}
// un appareil audio arrive ou part : si une platine attend l'entrée, on rouvre sur le meilleur appareil (sans rien refaire s'il est déjà pris)
function djPlug(){if(!DJ_ON)return;clearTimeout(DJ.plT);DJ.plT=setTimeout(async()=>{if(!djNeed()||DJ.opening||DJ.natOn||DJ.netExt)return;const id=await djPick(),t=DJ.stream&&DJ.stream.getAudioTracks()[0];
 if(t&&t.readyState==='live'&&(!id||(t.getSettings&&t.getSettings().deviceId===id)))return;djInput(DJ.dev||'auto');},600);}
function djCalibrate(k){if(!ctx)return false;DJ.cal={k:k|0,t0:ctx.currentTime,s:0,m:0,lo:1e9,hi:-1e9,st:0};return true;}
function djCarrier(f0,dir){if(f0)DJ.f0=f0;if(dir){DJ.dir=dir<0?-1:1;DJ.dirLock=1;}for(let k=0;k<2;k++)djSend(k,{f0:DJ.f0,dir:DJ.dir});djNatSet();emit({type:'dj'});}
// branchement de l'entrée sur une platine : une seule fois par (platine, entrée) — sans ça, l'entrée se sommait deux fois en THRU
function djWire(k){const D=DJ.d[k];if(!D.node)return;if(D.wired===DJ.inp)return;
 if(D.wired){try{D.wired.disconnect(D.node);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-26-module-dj', e); }try{D.wired.disconnect(D.thru);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-26-module-dj', e); }}
 D.wired=DJ.inp;if(DJ.inp){DJ.inp.connect(D.node);DJ.inp.connect(D.thru);}}
// pour les tests et les sources internes : brancher un nœud audio à la place de l'entrée
function djInputNode(nd){if(!DJ_ON)return;if(DJ.inp){try{DJ.inp.disconnect();}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-26-module-dj', e); }}DJ.inp=nd;DJ.ch=2;for(let k=0;k<2;k++){if(!DJ.d[k].node)djNode(k);else djWire(k);}}
// [TAMBOUR VINYLE] le mix TAMBOUR (master.mk, avant le gain du crossfader dj.tam) est branché sur l'entrée 1 de la platine.
// Le crossfader peut donc couper le direct (dj.tam à 0) tout en gardant le son à capturer : la platine en rejoue sa copie.
function djTamIn(k){const D=DJ.d[k];if(!D.node||!G||!G.moteur||!G.moteur.noeud)return;let src=null;try{const mk=G.moteur.noeud('master.mk');src=mk&&mk.sorties&&mk.sorties.out;}catch(e){return;}if(!src||D.tap===src)return;if(D.tap){try{D.tap.disconnect(D.node,0,1);}catch(e){/* rien */}}
 try{src.connect(D.node,0,1);D.tap=src;}catch(e){/* rien */}}

/* ============================ [FREEZE] TAMBOUR VINYLE · PADS SCRATCH ============================ */
// Les 16 pads du mode SCRATCH d'une platine en source TAMBOUR VINYLE :
//   · pads 0–7  (haut) : cochent les pistes T1–T8 dont on veut graver LE MOTIF ;
//   · pads 8–15 (bas)  : copies WAV des motifs (T1 → pad 8, …, T8 → pad 15), toucher = choisir les clips à scratcher.
// FREEZE (via SHIFT + SCRATCH) arme le graveur ; appuyer sur FREEZE enregistre au début du song (cycle du pattern).
// Le signal est pris à l'ENTRÉE de la tranche (WAV brut) et chaque clip est réinjecté dans G.V[j].inp : il repasse
// donc par tout le routage de la piste (drive, filtre, effets, pan…). Pendant qu'un clip est choisi, la piste du
// séquenceur est ignorée (SEQ_FREEZE_MUTE) mais son curseur r.tick et l'horloge continuent : le moteur tourne.
function djFzMute(){let m=0,b=0;for(let k=0;k<2;k++){const D=DJ.d[k];if(!D||!D.fz)continue;if((D.src!==3&&D.src!==4)||D.pm!==7)continue;let p=D.fz.pick&255;for(let j=0;j<8;j++)if((p>>j&1)&&!D.fz.clips[j])p&=~(1<<j);D.fz.pick=p;m|=p;if(D.src===3)b|=p;}SEQ_FREEZE_MUTE=m;djFzBusApply(b);}
// [FREEZE · TAMBOUR → PLATINE A] En source TAMBOUR (3), les clips choisis ne doivent sortir que par le routage de la platine A :
// on débranche du mix principal les sorties SÈCHES/MOUETTES (out/fx) des tranches concernées, on les branche sur un bus
// FREEZE, et ce bus entre dans vg (volume) puis xg (crossfader) de la platine A. Les liens d'origine sont mémorisés et
// rétablis dès qu'un clip est désélectionné / que l'on quitte TAMBOUR. En TAMBOUR VINYLE (4), rien n'est coupé : le
// mix master continue d'alimenter l'anneau et le scratch du vinyle (§60).
let DJFZ_BUS=null,DJFZ_BUS_CIBLE=null,DJFZ_BUSMASK=-1,DJFZ_CUT=Array(8).fill(null);
function djFzBusApply(mask){mask=mask&255;if(mask===DJFZ_BUSMASK)return;if(!G||!ctx)return;
 if(mask){if(!DJ.d[0].node)djNode(0);if(!DJFZ_BUS){DJFZ_BUS=ctx.createGain();DJFZ_BUS.gain.value=1;}
  const vg=DJ.d[0].vg;if(vg&&DJFZ_BUS_CIBLE!==vg){try{if(DJFZ_BUS_CIBLE)DJFZ_BUS.disconnect(DJFZ_BUS_CIBLE);}catch(e){/* rien */}try{DJFZ_BUS.connect(vg);DJFZ_BUS_CIBLE=vg;}catch(e){return;}}}
 const liens=(G.moteur&&G.moteur.liens)||[];
 for(let j=0;j<8;j++){const want=!!((mask>>j)&1),has=!!DJFZ_CUT[j];
  if(want&&!has&&DJFZ_BUS){const L=liens.filter(l=>l&&l.de&&l.de.id==='t'+(j+1)&&(l.de.port==='out'||l.de.port==='fx'));
   for(const l of L){try{l.audioDe.disconnect(l.audioVers);}catch(e){/* rien */}}
   try{G.V[j].dry.connect(DJFZ_BUS);G.V[j].wet.connect(DJFZ_BUS);}catch(e){/* rien */}
   DJFZ_CUT[j]=L;
  }else if(!want&&has){try{G.V[j].dry.disconnect(DJFZ_BUS);G.V[j].wet.disconnect(DJFZ_BUS);}catch(e){/* rien */}
   for(const l of DJFZ_CUT[j]){try{l.audioDe.connect(l.audioVers);}catch(e){/* rien */}}
   DJFZ_CUT[j]=null;}}
 DJFZ_BUSMASK=mask;try{djXf();}catch(e){/* rien */}}
// coupe les voix déjà lancées de la piste j (le reste du mix continue) ; les nouveaux pas sont filtrés par SEQ_FREEZE_MUTE.
function djFzCut(k,j){if(!ctx||!G||!G.V)return;const now=ctx.currentTime;
 if(KIND[j]==='drum'&&G.V[j]&&G.V[j].cur){const L=G.V[j].cur.splice(0);for(const c of L){try{c.g.gain.setTargetAtTime(0,now,.003);c.src.stop(now+.03);}catch(e){/* déjà arrêté */}}}
 else try{post(j,{y:'all',hard:1});}catch(e){/* rien */}}
function djFzStopPlayers(k){const F=DJ.d[k].fz;if(!F||!ctx)return;const now=ctx.currentTime;for(let j=0;j<8;j++){const p=F.players[j];if(!p)continue;F.players[j]=null;try{p.s.onended=()=>{try{p.s.disconnect();p.g.disconnect();}catch(e){/* rien */}};p.g.gain.cancelScheduledValues(now);p.g.gain.setTargetAtTime(0,now,.006);p.s.stop(now+.04);}catch(e){/* rien */}}}
function djFzRestart(k){const D=DJ.d[k],F=D.fz;djFzStopPlayers(k);if(!ctx||!G||(D.src!==3&&D.src!==4)||D.pm!==7)return;const now=ctx.currentTime;
 for(let j=0;j<8;j++){if(!((F.pick>>j)&1))continue;const c=F.clips[j];if(!c)continue;
  const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=c.buf;s.loop=true;g.gain.value=1;s.connect(g);g.connect(G.V[j].inp);s.start(now,0);F.players[j]={s,g};}
 djFzMute();}
function djFzStop(k,clear){const D=DJ.d[k];if(!D||!D.fz)return;djFzStopPlayers(k);if(clear){D.fz.pick=0;D.fz.arm=0;}djFzMute();}
// motif de la piste : même longueur que stepTrack (T.len borné au nombre de pas du motif), pas une mesure fixe.
function djFzMotif(i){const T=S.pat.t[i],steps=Math.max(1,Math.min((T.len|0)||16,(T.s&&T.s.length)||16)),dv=DIVS[T.div]||DIVS[0],mu=MULS[T.mul]||MULS[0];return{steps,sec:base16()*dv/mu*steps};}
function djFzCycle(){let m=16;for(const T of S.pat.t){const l=(T.len|0)||16;if(l>m)m=l;}return 16*Math.ceil(m/16);}
// un graveur tb-rec par piste (réutilisé d'une capture à l'autre), branché sur l'entrée de la tranche (signal brut).
function djFzRec(k,i){const F=DJ.d[k].fz;if(F.recs[i])return F.recs[i];if(!ctx||!LIVE||!G||!G.V||!G.V[i])return null;
 const c=LIVE.c,nd=new AudioWorkletNode(c,'tb-rec',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:2,channelCountMode:'explicit'}),z=c.createGain();z.gain.value=0;nd.connect(z);z.connect(c.destination);G.V[i].inp.connect(nd);
 nd.port.onmessage=e=>{const d=e.data;if(!d||d.y!=='done')return;const DD=DJ.d[k],FF=DD.fz;if(!FF.rec)return;
  const n=d.L.length,b=ctx.createBuffer(2,n,ctx.sampleRate||SR);b.copyToChannel(d.L,0);b.copyToChannel(d.R,1);
  let wb=null;try{wb=wav(b);}catch(err){/* le buffer reste utilisable */}
  FF.clips[i]={buf:b,sr:b.sampleRate,dur:b.duration,steps:FF.steps[i]||0,ns:n,wav:wb};FF.pending=Math.max(0,(FF.pending||0)-1);
  if(FF.pending<=0){FF.rec=0;FF.arm=0;FF.ended=ctx.currentTime;emit({type:'dj',k,freeze:1});}else emit({type:'dj',k});};
 F.recs[i]={nd,z};return F.recs[i];}
// toucher un pad de SCRATCH en TAMBOUR VINYLE : haut = choisir les pistes à graver, bas = choisir les clips à scratcher.
function djFzPad(k,i){const D=DJ.d[k],F=D.fz;if(!D||!F||(D.src!==3&&D.src!==4)||D.pm!==7||i<0||i>15)return;
 if(i<8){if(F.rec)return;F.sel^=1<<i;emit({type:'dj',k});return;}
 const j=i-8;if(!F.clips[j])return;F.pick^=1<<j;if(F.pick&(1<<j))djFzCut(k,j);djFzRestart(k);emit({type:'dj',k});}
// SHIFT + SCRATCH : arme / désarme FREEZE (le libellé clignotant est dessiné par ui-dj.js).
function djFzArm(k){const D=DJ.d[k],F=D.fz;if((D.src!==3&&D.src!==4)||D.pm!==7||F.rec)return false;F.arm=F.arm?0:1;emit({type:'dj',k});return !!F.arm;}
// FREEZE : la capture de chaque piste sélectionnée démarre au prochain DÉBUT DU SONG (cycle du pattern, ancré sur master.c0).
function djFzStart(k){const D=DJ.d[k],F=D.fz;if((D.src!==3&&D.src!==4)||D.pm!==7||!F.arm||F.rec||!F.sel||!playing||!ctx)return false;
 djFzStopPlayers(k);F.pick=0;djFzMute();
 const step=base16(),P=djFzCycle(),g0=master.next-master.tick*step,base=g0+master.c0*step,per=P*step,now=ctx.currentTime;
 let n=Math.ceil((now+.08-base)/per);if(!isFinite(n)||n<0)n=0;let t0=base+n*per;if(!(t0>now+.02))t0=base+(Math.max(0,n)+1)*per;
 const sr=ctx.sampleRate||SR;F.mask=F.sel&255;F.t0=t0;F.steps=[];F.ns=[];F.pending=0;F.rec=1;
 for(let i=0;i<8;i++){if(!((F.mask>>i)&1))continue;const R=djFzMotif(i),ns=Math.max(256,Math.round(R.sec*sr)),rec=djFzRec(k,i);if(!rec)continue;F.steps[i]=R.steps;F.ns[i]=ns;rec.nd.port.postMessage({y:'go',t0,n:ns});F.pending++;}
 if(!F.pending){F.rec=0;return false;}emit({type:'dj',k});return true;}
function djFzClear(k){const D=DJ.d[k];if(!D||!D.fz)return;djFzStopPlayers(k);D.fz.sel=0;D.fz.arm=0;D.fz.pick=0;D.fz.rec=0;D.fz.clips=Array(8).fill(null);djFzMute();emit({type:'dj',k});}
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
/* TAMBOUR·5 — moteur · Effets DJ modulaires STRAWBERRY / VANILLA.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 * Deux blocs de 8 cases (0–7 STRAWBERRY, 8–15 VANILLA). Chaque case reçoit un des effets de jeu (PFXN, 17 dont ROLL), chacun au plus une fois ;
 * une case vide = -1. Seuls les effets allumés calculent. Le son vient des platines dont le bouton FX est allumé (djFx).
 * Allumer / éteindre garde l'intensité ; la barre règle l'intensité (l'interface éteint au lâcher, sauf HOLD).
 */
/* ============================ [DJ] EFFETS STRAWBERRY / VANILLA ============================ */
const DJFX={slot:[0,4,2,3,14,13,5,10, 1,6,7,8,9,15,11,12],on:Array(16).fill(0),x:Array(16).fill(.5),hold:0};
// [FX PAD] clic = activer l'effet de la case, glisser = moduler son réglage principal (dy en unités 0..1, cumulable) ;
// dy === null relâche l'effet. L'état est gardé par platine et par case (D.fxHold).
function djFxDrag(k,slot,dy){k=k|0;slot=slot|0;const D=DJ.d[k];if(!D||slot<0||slot>15)return;
 if(dy===null){if(D.fxHold[slot]!=null){D.fxHold[slot]=null;pfxSet(slot,0);}return;}
 if(D.fxHold[slot]==null){D.fxHold[slot]=clamp(PFX.x[slot]||0);pfxSet(slot,1,null);}
 if(dy!=null&&isFinite(dy)){const x=clamp((D.fxHold[slot]==null?PFX.x[slot]:D.fxHold[slot])+dy);D.fxHold[slot]=x;pfxSet(slot,null,x);}
 emit({type:'dj',k});}
/* TAMBOUR·5 — moteur · Couches : 8 couches par piste, rangées dans le projet (elles restent quand on change de pattern).
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 * Couche 0 = la BASE (les pas de la piste) : ON / OFF seulement. Couches 1–7 = des pas en plus (roulement, fill, variation),
 * lus à la même position que la piste. Chaque couche : ON / OFF (appliqué selon LANCEMENT) et QUAND :
 * 0 TOUJOURS · 1/2/3/4 = toutes les 2/4/8/16 mesures (sur la dernière du cycle) · 5 = 1 tour sur N · 6 = AU HASARD (%) · 7 = quand on tient FILL.
 */
/* ============================ [COUCHES] ============================ */
const LAY_W=['TOUJOURS','/2 MES','/4 MES','/8 MES','/16 MES','1 SUR N','HASARD','FILL'];
const LAYS={fill:0};
const layNew=b=>({on:b?1:0,want:b?1:0,at:0,w:0,n:2,p:50,s:Array.from({length:64},()=>({on:0,acc:0,nt:0}))});
// une couche rappelée repart de son état demandé (want), sans un « at » de programmation resté d'une ancienne lecture
function layRowFix(row){if(Array.isArray(row))for(const L of row)if(L){L.at=0;L.on=L.want?1:0;}return row;}
function layFix(){if(!Array.isArray(S.lay)||S.lay.length!==NV)S.lay=Array.from({length:NV},()=>null);
 for(let i=0;i<NV;i++){let L=S.lay[i];if(!Array.isArray(L)||L.length!==8)L=S.lay[i]=Array.from({length:8},(_,k)=>layNew(k===0));
  L.forEach((x,k)=>{if(!x||!Array.isArray(x.s))L[k]=layNew(k===0);});}return S.lay;}
const layHas=(i,k)=>{const L=S.lay&&S.lay[i]&&S.lay[i][k];return!!(L&&(L.s.some(x=>x&&x.on)||(L.au&&Object.keys(L.au).length)));};
// état ON / OFF à l'instant t (le changement demandé part au moment fixé par LANCEMENT)
function layOn(L,t){if(L.at&&t>=L.at){L.on=L.want;L.at=0;}return L.at?L.on:L.want;}
function layToggle(i,k,on){layFix();
  // [COUCHES] la case BASE n'est plus une sourdine de la piste : elle active/coupe l'automation du motif de base.
  if(k===0){const T=S.pat.t[i];T.auOn=on==null?(T.auOn===0?1:0):(on?1:0);emit({type:'pattern',i});return T.auOn;}
  const L=S.lay[i][k];L.want=on==null?(L.want?0:1):(on?1:0);L.at=playing?launchAt():0;if(!playing)L.on=L.want;emit({type:'lay',i,k});return L.want;}
function laySet(i,k,o){layFix();const L=S.lay[i][k];if(o.w!=null)L.w=clamp(o.w|0,0,7);if(o.n!=null)L.n=clamp(o.n|0,2,16);if(o.p!=null)L.p=clamp(o.p|0,0,100);emit({type:'lay',i,k});}
function layStep(i,k,p,on,acc){layFix();if(k<1||p<0||p>63)return;const x=S.lay[i][k].s[p];x.on=on==null?(x.on?0:1):(on?1:0);if(acc!=null)x.acc=acc?1:0;emit({type:'lay',i,k,p});}
function layClear(i,k){layFix();if(k<1)return;S.lay[i][k].s.forEach(x=>{x.on=0;x.acc=0;x.nt=0;});emit({type:'lay',i,k});}
// la couche joue-t-elle sur ce pas ? (mesure absolue, tour de la piste)
function layWhen(L,t,pass){const g0=master.next-master.tick*base16(),bar=Math.floor((t-g0)/(16*base16())+1e-6);
 switch(L.w){case 0:return true;case 1:case 2:case 3:case 4:{const N=[0,2,4,8,16][L.w];return((bar%N)+N)%N===N-1;}
  case 5:return pass%Math.max(2,L.n)===Math.max(2,L.n)-1;
  case 6:if(L._b!==bar){L._b=bar;L._ok=R()*100<L.p;}return L._ok;
  case 7:return!!LAYS.fill;}return true;}
function layHits(i,pos,t,dur,pass,muted){const L=S.lay&&S.lay[i];if(!L||muted)return;
 for(let k=1;k<8;k++){const C=L[k];if(!C||!layOn(C,t))continue;const st=C.s[pos];if(!st||!st.on||!layWhen(C,t,pass))continue;const vel=st.acc?1:.72;
   if(KIND[i]=='drum')drumHit(i,t,vel,null,stepNote(i,S.kit.v[i],(st.nt||0)+(st.tr||0)),dur*.92);
  else{const n=stepNote(i,S.kit.v[i],(st.nt||0)+(st.tr||0));post(i,{y:'on',n,v:vel,t});post(i,{y:'off',n,t:t+dur*.85*gateMul()});emit({t,type:'on',v:i,n});}}}
/* TAMBOUR·5 — moteur · DÉMASQUAGE (complète le mastering) : EQ intelligente entre les pistes.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 * Licence : GPL-3.0 (voir CREDITS.md).
 *
 * Le mastering (05-mastering.js, DSP tb-mst) règle l'équilibre du mélange ENTIER. Le démasquage règle les pistes ENTRE ELLES :
 * quand deux pistes remplissent la même bande de fréquences (grosse caisse et basse dans le grave, caisse claire et voix dans le
 * bas-médium…), la piste de moindre priorité est creusée dans cette bande, d'autant plus que les deux y sont fortes.
 *   - 6 bandes d'une octave (63 Hz à 2,5 kHz) ; une cloche par bande et par piste : des filtres natifs (BiquadFilterNode), posés
 *     entre le panoramique de la piste et ses sorties (directe et effets de jeu) ; aucun calcul JS dans le fil audio ;
 *   - une cloche MANUELLE par piste, réglée par deux paramètres de la tranche : FREQ. DÉMASQUAGE (kv.fx.dmqf, 20–20 000 Hz)
 *     et GAIN DÉMASQUAGE (kv.fx.dmqg, ±18 dB). Un gain non nul (atténuation ou boost) prend la main sur le creusement
 *     automatique de la bande la plus proche (à moins d'une octave) : cette bande est neutralisée et la cloche manuelle la
 *     remplace ; les autres bandes gardent le démasquage automatique. DÉMASQUAGE QTÉ à 0 ne laisse que les cloches manuelles ;
 *   - l'analyse lit l'analyseur de chaque piste (déjà là, AVANT la correction : pas de boucle), toutes les 100 ms, sur le fil
 *     principal, sans rien allouer après le premier passage ;
 *   - les corrections AUTOMATIQUES glissent (setTargetAtTime, 0,12 s) et ne dépassent jamais 6 dB × la quantité choisie ;
 *   - priorités par piste (1 à 5) : par défaut T1 grosse caisse 5, T3 caisse claire 4, T5 et T6 3, les autres 2 ;
 *   - éteint, les filtres sont retirés du chemin (rien ne tourne) ; à l'export (rendu hors temps réel), les corrections du
 *     moment sont figées dans le rendu.
 * Réglages rangés avec le kit (S.kit.dmq = { on, q, prio[8] }) et avec chaque piste (kv.fx.dmqf, kv.fx.dmqg) : ils suivent
 * le projet et passent par annuler / rétablir.
 * Hypothèses à mesurer à l'oreille et sur iPad : seuil −50 dB, plafond 6 dB, lissage 0,8, période 100 ms, Q 1,4.
 */
/* ============================ [DÉMASQUAGE] ============================ */
const DMQ_F=[63,125,250,500,1000,2500],DMQ_NB=6,DMQ_THR=-50,DMQ_MAX=6,DMQ_GMAN=18;
const DMQ={g:Array.from({length:NV},()=>new Float32Array(DMQ_NB)),e:Array.from({length:NV},()=>new Float32Array(DMQ_NB).fill(-120)),
 t:Array.from({length:NV},()=>new Float32Array(DMQ_NB)),mg:new Float32Array(NV),fft:null,coll:[],on:false,timer:null};
function dmqDef(){return{on:0,q:.6,prio:[5,2,4,2,3,3,2,2]};}
function dmqCfg(){const k=S.kit;if(!k.dmq||typeof k.dmq!=='object')k.dmq=dmqDef();const d=k.dmq;if(!Array.isArray(d.prio)||d.prio.length!==NV)d.prio=dmqDef().prio;return d;}
// [FREQ. / GAIN PAR PISTE] réglages rangés dans la tranche (kv.fx.dmqf, kv.fx.dmqg) : ils suivent la piste, le projet,
// l'annuler / rétablir, le MIDI learn et l'automation, comme les autres réglages d'insert.
function dmqMan(i){const fx=S.kit.v[i]&&S.kit.v[i].fx,f=fx?+fx.dmqf:NaN,g=fx?+fx.dmqg:NaN;
 return {f:isFinite(f)?clamp(f,20,20000):1000,g:isFinite(g)?clamp(g,-DMQ_GMAN,DMQ_GMAN):0};}
// pose les cloches d'une piste entre pan et dry/wet (fige = gains de départ, pour un rendu hors temps réel)
function dmqPose(g,fige){const c=g.c;
 for(let i=0;i<NV;i++){const V=g.V[i];
  // une piste sans panoramique accessible (moteur qui ne l'expose pas) est laissée telle quelle :
  // le démarrage ne doit JAMAIS échouer à cause du démasquage.
  if(!V||V.dmq||!V.pan||!V.dry||!V.wet)continue;
  const bq=DMQ_F.map((f,k)=>{const b=c.createBiquadFilter();b.type='peaking';b.frequency.value=f;b.Q.value=1.4;b.gain.value=fige?DMQ.g[i][k]:0;return b;});
  // cloche manuelle de la piste (FREQ. / GAIN), après les 6 bandes automatiques
  const M=dmqMan(i),man=c.createBiquadFilter();man.type='peaking';man.frequency.value=M.f;man.Q.value=1.4;man.gain.value=M.g;
  bq.push(man);DMQ.mg[i]=M.g;
  for(let k=0;k<bq.length-1;k++)bq[k].connect(bq[k+1]);
  try{V.pan.disconnect(V.dry);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-30-demarquage', e); }try{V.pan.disconnect(V.wet);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-30-demarquage', e); }
  V.pan.connect(bq[0]);bq[bq.length-1].connect(V.dry);bq[bq.length-1].connect(V.wet);V.dmq=bq;}}
// retire les cloches : pan reprend son chemin direct
function dmqRetire(g){for(let i=0;i<NV;i++){const V=g.V[i];if(!V||!V.dmq)continue;
 try{V.pan.disconnect(V.dmq[0]);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-30-demarquage', e); }for(const b of V.dmq){try{b.disconnect();}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-30-demarquage', e); }}
 if(V.pan&&V.dry&&V.wet){try{V.pan.connect(V.dry);V.pan.connect(V.wet);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-30-demarquage', e); }}
 V.dmq=null;}
 for(const a of DMQ.g)a.fill(0);DMQ.mg.fill(0);DMQ.coll=[];}
// rendu hors temps réel : mêmes corrections qu'à l'écoute, figées
function dmqRendu(g){if(dmqCfg().on)dmqPose(g,true);}
// analyse : énergie moyenne par bande (dB), lissée ; puis collisions et corrections
function dmqTick(){
 const C=dmqCfg(),L=LIVE;if(!L||G!==L||!ctx)return;
 if(!!C.on!==DMQ.on){DMQ.on=!!C.on;if(DMQ.on)dmqPose(L,false);else dmqRetire(L);emit({type:'dmq'});}
 if(!DMQ.on||ctx.state!=='running')return;
  // [FREQ. / GAIN] la cloche manuelle de chaque piste suit ses deux réglages (fréquence lissée 50 ms, gain 120 ms)
 const now=ctx.currentTime;
 for(let i=0;i<NV;i++){const V=L.V[i];if(!V||!V.dmq)continue;const M=dmqMan(i),b=V.dmq[DMQ_NB];
  if(Math.abs(b.frequency.value-M.f)>.5)try{b.frequency.setTargetAtTime(M.f,now,.05);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-30-demarquage', e); }
  if(Math.abs(DMQ.mg[i]-M.g)>.01){DMQ.mg[i]=M.g;try{b.gain.setTargetAtTime(M.g,now,.12);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-30-demarquage', e); }}}
 if(!L.V||!L.V[0]||!L.V[0].scp)return;
 const n=L.V[0].scp.frequencyBinCount,hz=SR/(2*n);if(!DMQ.fft||DMQ.fft.length!==n)DMQ.fft=new Float32Array(n);
 for(let i=0;i<NV;i++){const E=DMQ.e[i];
  if(!actOK(i)||(S.pat.t[i]&&S.pat.t[i].mute)){E.fill(-120);continue;}
  L.V[i].scp.getFloatFrequencyData(DMQ.fft);
  for(let k=0;k<DMQ_NB;k++){const a=Math.max(1,Math.floor(DMQ_F[k]/1.414/hz)),b=Math.min(n-1,Math.ceil(DMQ_F[k]*1.414/hz));let p=0;
   for(let j=a;j<=b;j++){const x=DMQ.fft[j];if(x>-200)p+=Math.pow(10,x/10);}
   // énergie de la bande : somme des cases (pas la moyenne)
   const v=p>0?10*Math.log10(p):-120;E[k]=E[k]*.8+Math.max(-120,v)*.2;}}
 // collisions : deux pistes au-dessus du seuil dans la même bande → la moins prioritaire est creusée
 const T=DMQ.t,q=clamp(+C.q||0,0,1),P=C.prio;for(const a of T)a.fill(0);
 let nc=0;DMQ.coll.length=0;
 for(let k=0;k<DMQ_NB;k++)for(let a=0;a<NV;a++){const ea=DMQ.e[a][k];if(ea<DMQ_THR)continue;
  for(let b=a+1;b<NV;b++){const eb=DMQ.e[b][k];if(eb<DMQ_THR)continue;
   let dom=a,sub=b;if((P[b]|0)>(P[a]|0)||((P[b]|0)===(P[a]|0)&&eb>ea)){dom=b;sub=a;}
   const ed=DMQ.e[dom][k],es=DMQ.e[sub][k],ov=clamp((es-DMQ_THR)/24,0,1)*clamp((ed-DMQ_THR)/24,0,1);
   const att=DMQ_MAX*q*ov*((P[dom]|0)===(P[sub]|0)?.5:1);
   if(att>T[sub][k])T[sub][k]=att;
   if(att>.5&&nc<24){DMQ.coll.push({dom,sub,f:DMQ_F[k],db:-att});nc++;}}}
 // [FREQ. / GAIN] une piste qui règle son GAIN sur une fréquence prend la main sur le creusement automatique de la
 // bande la plus proche (à moins d'une octave) : cette bande est neutralisée, la cloche manuelle la remplace.
 for(let i=0;i<NV;i++){const M=dmqMan(i);if(!M.g)continue;let kb=-1,bd=9;
  for(let k=0;k<DMQ_NB;k++){const d=Math.abs(Math.log2(M.f/DMQ_F[k]));if(d<bd){bd=d;kb=k;}}
  if(kb>=0&&bd<1)T[i][kb]=0;}
 // corrections : seulement quand elles bougent de plus de 0,25 dB
 for(let i=0;i<NV;i++){const V=L.V[i];if(!V||!V.dmq)continue;
  for(let k=0;k<DMQ_NB;k++){const want=-T[i][k];if(Math.abs(want-DMQ.g[i][k])<.25)continue;DMQ.g[i][k]=want;try{V.dmq[k].gain.setTargetAtTime(want,now,.12);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-30-demarquage', e); }}}}
function dmqDemarre(){if(DMQ.timer)return;DMQ.timer=setInterval(dmqTick,100);
 // le premier relevé ne doit jamais empêcher le moteur de démarrer (il est appelé depuis TB.init)
 try{dmqTick();}catch(e){console.warn('démasquage : '+(e&&e.message||e));}}
// réglages : TB.dmq.set({ on, q, prio, pistes })
// [PRESETS] pistes = 8 entrées { f, g } : la FREQ. et le GAIN de la cloche manuelle de chaque piste.
// Une seule écriture (donc un seul pas d'historique) pose le démasquage global et les 8 cloches.
function dmqSet(o){const C=dmqCfg();if(!o)return clone(C);
 if(o.on!=null)C.on=o.on?1:0;if(o.q!=null)C.q=clamp(+o.q,0,1);
 if(Array.isArray(o.prio)&&o.prio.length===NV)C.prio=o.prio.map(x=>clamp(x|0,1,5));
 if(Array.isArray(o.pistes))for(let i=0;i<NV;i++){const p=o.pistes[i];if(!p)continue;const kv=S.kit.v[i];if(!kv)continue;
  if(!kv.fx)kv.fx=fxDef();
  if(p.f!=null)kv.fx.dmqf=clamp(+p.f,20,20000);
  if(p.g!=null)kv.fx.dmqg=clamp(+p.g,-DMQ_GMAN,DMQ_GMAN);}
 dmqTick();emit({type:'dmq'});return clone(C);}
/* TAMBOUR·5 — moteur · Enregistreur d'échantillons (pour les PADS) : le live (rééchantillonnage) ou l'entrée audio (vinyle THRU).
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 * smpRec(src, maxSec) démarre tout de suite et rend une promesse { ch:[L,R], sr } ; smpRecStop() arrête avant la fin.
 */
/* ============================ [PADS] ENREGISTREUR ============================ */
const SREC={node:null,st:0,t0:0,max:0,src:''};
function smpRec(src,maxSec){if(!LIVE||!ctx)return Promise.reject(new Error('Lancez le son d’abord'));if(SREC.st)return Promise.reject(new Error('Déjà en cours'));
 const from=src==='in'?DJ.inp:LIVE.an;if(!from)return Promise.reject(new Error('Branchez l’entrée (DJ › ENTRÉE)'));
 const c=LIVE.c,nd=new AudioWorkletNode(c,'tb-rec',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:2,channelCountMode:'explicit'}),z=c.createGain();z.gain.value=0;
 from.connect(nd);nd.connect(z);z.connect(c.destination);SREC.node=nd;SREC.st=1;SREC.src=src;SREC.t0=c.currentTime;SREC.max=clamp(maxSec||8,.2,30);
 return new Promise(res=>{nd.port.onmessage=e=>{if(e.data.y!=='done')return;try{from.disconnect(nd);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-31-enregistreur-echantillons', e); }try{nd.disconnect();z.disconnect();}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-31-enregistreur-echantillons', e); }
   SREC.node=null;SREC.st=0;emit({type:'srec',st:0});res({ch:[e.data.L,e.data.R],sr:c.sampleRate});};
  nd.port.postMessage({y:'go',t0:c.currentTime+.01,n:Math.round(SREC.max*c.sampleRate)});emit({type:'srec',st:1});});}
function smpRecStop(){if(SREC.node)SREC.node.port.postMessage({y:'end'});}
const smpRecState=()=>({st:SREC.st,src:SREC.src,sec:SREC.st&&ctx?ctx.currentTime-SREC.t0:0,max:SREC.max});
/* TAMBOUR·5 — moteur · Mode 4 PISTES (pour les iPad les plus faibles) : seules les pistes choisies tournent.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 * S.act = 8 booléens (null = toutes). Une piste inactive ne joue rien (comme en sourdine, son motif avance quand même) et ses
 * processeurs audio dorment (synthé et insert de piste) : ils ne calculent plus rien. Chaque piste active garde son moteur au choix
 * (batterie, synthé, échantillons…) : RÉGLAGES › AUDIO › PISTES ACTIVES.
 */
/* ============================ [4 PISTES] ============================ */
const actOK=i=>!S.act||!!S.act[i];
function actApply(){if(!LIVE)return;for(let i=0;i<NV;i++){const on=actOK(i);if(nodes[i]){if(nodes[i]._nouveau)nodes[i].sommeil(!on);else nodes[i].port.postMessage({y:'sleep',v:!on});}const V=LIVE.V[i];if(V&&V.ins)V.ins.port.postMessage({y:'sleep',v:!on});}}
function actSet(a){S.act=Array.isArray(a)&&a.length===NV&&!a.every(Boolean)?a.map(x=>x?1:0):null;actApply();save();emit({type:'act'});}
/* TAMBOUR·5 — moteur · API publique : TB.… (ce fichier finit par « return { … } » : il ne se lit qu’assemblé).
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
// [modules] ce que voit un module « player » : contexte et graphe en cours (direct ou rendu hors ligne), état, signal des notes
const API={get ctx(){return ctx},get G(){return G},get S(){return S},get O(){return !!O},emit,clamp,get playing(){return playing}};
syncKinds();commit();
return{get S(){return S},get ctx(){return ctx},get playing(){return playing},NAMES,KIND,ALGOS:ALG,FTYPES,GROUPS,AMODES,CHORDS_N:['Unisson','Octave','Quinte','Majeur','Mineur','Sus2','Sus4','7','Maj7','m7','9','m9','add9','Quartes','Quinte+oct'],
 init,sessionLecture,play,stop,setBpm,noteOn,noteOff,allOff,panicAll,hit:(i,vel=1,nt=0,t)=>{if(ctx)drumHit(i,t==null?ctx.currentTime:t,vel,null,nt);},
 setParam,getParam,setFx,labels,styles,on:f=>listeners.push(f),
 random:{seed:TB_RNG.graine,get etat(){return TB_RNG.etat;},clone:randClone,style:(i,s,c)=>act(()=>randStyleControle(i,s,c)),full:(i,s,c)=>act(()=>randFullControle(i,s,c)),essai:(i,s,c,plein,sansMemoire)=>plein?randFullControle(i,sansMemoire):randStyleControle(i,s,c,undefined,sansMemoire),kit:(g,s,c)=>act(()=>randKit(g,s,c)),pattern:(i)=>act(()=>genTrack(i)),all:(poly,g)=>act(()=>genAll(poly,g))},
 preset:{animal:(i,n)=>act(()=>presetAnimal(i,n)),voix:(i,n)=>act(()=>presetVoix(i,n)),module:(i,n)=>act(()=>presetModule(i,n)),list:presets},
 arp:{MODES:ARP_MODES,RATES:ARP_RATES.map(r=>r.n),get:i=>clone(arpCfg(i)),set:(i,o)=>act(()=>arpSet(i,o)),held:i=>ARPS[i].held.slice(),running:i=>!!ARPS[i].run},
  // g : section de l'interface (MÉMOIRE › AMBIANCES) ; char : le caractère tiré par l'ambiance
  ambiance:{list:AMB.map(a=>({id:a.id,n:a.n,bpm:a.bpm,g:a.g,char:a.char})),apply:id=>act(()=>ambiance(id)),
   genre:()=>AMB.some(a=>a.id===S.kit.amb)?S.kit.amb:'',motif:id=>act(()=>ambientMotif(id))},
  devst:DEVST,precharger,dj:{on:DJ_ON,setOn:setDjOn,fx:djFx,setBpm:djSetBpm,tap:djTap,nudge:djNudge,bend:djBend,FX:{get slot(){return PFX.slot},get on(){return PFX.on},get x(){return PFX.x},get hold(){return DJFX.hold},setHold:b=>{DJFX.hold=b?1:0;emit({type:'djfx'});},set:pfxSet,place:pfxPlace,kill:pfxKill},LAUNCH:LAUNCH_N,get launch(){return S.launch==null?2:S.launch},setLaunch:m=>{S.launch=clamp(m|0,0,5);save();emit({type:'dj'});},get hamster(){return DJ.ham},ham:djHam,get kbTrack(){return DJ.kbT},setKbTrack:i=>{DJ.kbT=clamp(i|0,0,7);},LOOPS:DJ_LOOPS,ROLLS:DJ_ROLLS,BPS:DJ_BPS,deck:k=>DJ.d[k],info:djInfo,load:djLoad,play:djPlay,cue:djCue,seek:djSeek,src:djSrc,pitch:djPitch,sync:djSync,follow:djFollow,
  pad:djPad,padMode:djPadMode,cueClear:djCueClear,loopOff:djLoopOff,vol:(k,v)=>{DJ.d[k].vl=clamp(v);djXf();},fxDrag:djFxDrag,scratch:djScratch,stretch:djStretch,
  // [GRILLE] quantisation, marqueur de début, temps fort, interprétation ½/×2 : la grille de chaque platine, éditable
  QUANTS:DJ_QUANTS,QN:DJ_QN,quant:k=>DJ.d[k].quant,setQuant:djQuant,grid:djGrid,startMarker:djStart,gridAnchor:djGridAnchor,bar:djSetBar,gridReset:djGridReset,tempoX:djTempoX,
  seekQ:(k,t)=>djSeek(k,t,1),mult:k=>djMult(DJ.d[k]),get tmps(){return DJ.d.map(djTempo)},get owner(){return synOwner()},
  // [MAÎTRE / ESCLAVE] le maître (−1 TAMBOUR, 0 A, 1 B) commande tempo, départ et arrêt ; chaque platine suit ou ne suit pas
  master:djFollow,get masterAt(){return DJ.follow},slave:djSlave,masterRun:djMasterRun,masterTempo:djMasterTempo,
  armed:k=>!!DJ.d[k].arm,align:djAlign,home:djHome,cueSet:djCueSet,live:djLive,
  get xf(){return DJ.xf},setXf:x=>{DJ.xf=clamp(x);djXf();},get curve(){return DJ.curve},setCurve:c=>{DJ.curve=c?1:0;DJ.cut=c?(DJ.cut||1):0;djXf();},get cut(){return DJ.cut},setCut:k=>{DJ.cut=Math.max(0,Math.min(1,+k||0));DJ.curve=DJ.cut>0?1:0;djXf();},get range(){return DJ.range},setRange:r=>{DJ.range=r;},
  get followed(){return DJ.follow},input:djInput,autoInput:djAuto,inputNode:djInputNode,devices:djDevices,get inputOn(){return !!DJ.inp||!!DJ.natOn||!!DJ.netExt},get inputNative(){return !!DJ.natOn},get instant(){return DJ.inst==null?1:DJ.inst},setInstant:djInstant,get instantStop(){return DJ.istp==null?1:DJ.istp},setInstantStop:djInstantStop,setUsbOut:djUsbOut,sessionType:()=>djSessType(!!(DJ.natOn||DJ.stream)),useNative:djNative,ext:djExt,extErr:djExtErr,get inputLabel(){return DJ.label||(DJ.netExt?'TIMECODE PAR MIDI':"")},get inputOpening(){return !!DJ.opening},get inputCh(){return DJ.ch||(DJ.netExt?2:0)},
  // [TIMECODE PAR MIDI] recevoir le timecode d'une autre instance (iPad mini via passerelle) au lieu de l'entrée audio locale
  setNetExt:djSetNetExt,get netExt(){return !!DJ.netExt},
  // [VINYLE · PRISE EN MAIN A/B] platine qui suit le timecode (0 = A, 1 = B) ; l'autre continue seule
  get vinyleDeck(){return DJ.vinyleActif|0},setVinyleDeck:djVinyleDeck,
  // [DVS] tlag réglable (ms) · gain de crossfader par platine (explications du silence dans l'interface) · session native (autorité)
  get tlag(){return DJ.tlagMs||120},setTlag:djTlag,get slip(){return !!DJ.slip},setSlip:djSlip,get vinylPreset(){return DJ.vinylPreset|0},get vinylRiaa(){return !!DJ.vinylRiaa},setVinylRestore:djVinylRestore,xfGain:djXfGain,tamGain:djTamGain,get nativeSession(){return !!DJ.tcNat},
  freeze:{arm:djFzArm,start:djFzStart,pad:djFzPad,stop:djFzStop,clear:djFzClear,state:k=>DJ.d[k].fz,get mute(){return SEQ_FREEZE_MUTE},get ticks(){return trk.map(r=>r.tick)},get bus(){return DJFZ_BUSMASK},get cuts(){return DJFZ_CUT.map(x=>!!x)}},
  calibrate:djCalibrate,get calibrating(){return !!DJ.cal},carrier:djCarrier,get f0(){return DJ.f0},get dir(){return DJ.dir},
  // [LATENCE DVS] Lot 0 du brief : horodatage capture native → JS → worklet → bloc, statistiques à la demande
  latence:{reset:dvLatReset,stats:djLatStats}},
 couches:{W:LAY_W,all:()=>layFix(),get:(i,k)=>layFix()[i][k],has:layHas,toggle:layToggle,set:laySet,step:layStep,clear:layClear,fill:on=>{LAYS.fill=on?1:0;emit({type:'lay'});},get filling(){return LAYS.fill}},
 // [CACHE] état du cache batterie : les octets sont le plafond réel (le nombre de tampons n'est qu'un garde-fou)
 cache:{get tampons(){return CACHE.size},get octets(){return cacheOctets},get maxOctets(){return CACHE_MAX_OCTETS},get maxTampons(){return CACHE_MAX}},
 // [LINK] position du transport (en temps, à l'heure de rendu) et décalage du transport (secondes, positif = plus tard)
 transport:{beat:()=>playing&&ctx?(ctx.currentTime-(master.next-master.tick*base16()))/(4*base16()):null,shift:djShiftTransport,clock:()=>DJ.clk?Object.assign({},DJ.clk):null},
 // [SYNCHRO] qui commande le tempo : Ableton Link, horloge MIDI externe, ou TAMBOUR (TAMBOUR SUIT ne force alors pas le tempo)
 sync:{set:synSet,get owner(){return synOwner()}},
ext:{follow:extFollow,pulse:extPulse,start:extStart,cont:extCont,stop:extStop,spp:extSpp},
 pistes:{get actives(){return S.act?S.act.slice():Array(NV).fill(1)},set:actSet,ok:actOK},
 srec:{start:smpRec,stop:smpRecStop,state:smpRecState},
 lib:{KINDS:LIB_KINDS,list:libList,save:libSave,load:libLoad,del:libDel,get:libGet,export:libExport,import:libImport,doc:{get:docGet,put:docPut}},
 boucles:{rec:loopRec,cancel:loopCancel,state:loopState,list:loopList,get:loopGet,del:loopDel,toDeck:loopToDeck},
 motif:{store:(i,k)=>act(()=>motifStore(i,k)),load:(i,k)=>act(()=>motifLoad(i,k)),clear:(i,k)=>act(()=>motifClear(i,k)),
  chain:(i,a)=>act(()=>chainSet(i,a)),chainOn:(i,on)=>act(()=>chainOnSet(i,on)),dump:motifDump,restore:(i,a)=>act(()=>motifRestore(i,a)),get:motifGet},
 seq:{double:()=>act(doubleSeq),clear:()=>act(clearAll),resync:resyncTrack,newStep,demo:()=>act(()=>{S.pat=demoPat();})},
 tonal:{SCALES:TONAL,NOTES:NOTES_FR,get:()=>TON(),set:o=>act(()=>setTonal(o)),snap:snapAbs,
  setMR:(i,v)=>act(()=>{const kv=S.kit.v[i];if(v==null)delete kv.mr;else kv.mr=((v|0)%12+12)%12;if(kv.type=='drum'&&TON().on)tuneDrums();emit({type:'ton'});}),inKey,tuneDrums:()=>act(tuneDrums),stepNote:(i,nt)=>stepNote(i,S.kit.v[i],nt),fixe:i=>noteFixe(S.kit.v[i])},
 latency:{get:latPref,set:setLatPref},qualite:{get:()=>QN[QUAL],idx:()=>QUAL,set:(n)=>setQual(typeof n==='number'?n:QN.indexOf(n))},eco:{get on(){return ECO},set:setEco,get load(){return LOAD.v},get src(){return LOAD.src},get gov(){return GOV.niv},get govOn(){return GOV.on},setGov,get look(){return lookAhead()},get gaps(){return (typeof TB_AUDIO!=='undefined'&&TB_AUDIO.surveillance)?TB_AUDIO.surveillance.gaps:0}},
 // [POLYPHONIE MAX] plafond de voix par piste réglé dans RÉGLAGES › DÉVELOPPEUR : get(i) = 0 AUTO ou 1..8, cap(i) = plafond appliqué
 maxPoly:{get:i=>polyChoisi(i),set:setPolyMax,cap:i=>polyPlafond(i)},
 transpose:{get:TR,by:d=>act(()=>transpose(d)),reset:()=>act(()=>transpose(-TR())),
  motif:i=>TRKTR(i),motifBy:(i,d)=>act(()=>motifTranspose(i,d)),motifReset:i=>act(()=>motifTransposeReset(i))},
 bank:{get list(){bankFix();return S.bank},get slot(){return S.slot},get pending(){return pend},store:k=>{storeSlot(k);save();},load:(k,go)=>{loadSlot(k,go);save();},clear:k=>{clearSlot(k);save();},get withKit(){return S.bankKit!==0},setWithKit:b=>{S.bankKit=b?1:0;save();},nextBar:()=>playing?nextBar():null},
 voice:{get:i=>clone(S.kit.v[i]),validate:voiceOK,set:(i,o,after)=>act(()=>{const kv=S.kit.v[i];
   if(!voiceOK(o)||(o.type!==kv.type&&!typesOf(i).some(x=>x.id===o.type)))return false;
   let nk;try{nk=clone(o);}catch(e){return false;}
   S.kit.v[i]=nk;S.kit.v[i].fx=Object.assign(fxDef(),nk.fx||{});syncKinds();pushParams(i);applyParams();
   // [MÉMOIRE] rappel atomique : le motif et le preset sont appliqués dans le même commit que le son
   if(typeof after==='function')try{after();}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-33-api-publique', e); }
   emit({type:'kit',v:i});return true;})},
 types:typesOf,setType:(i,t)=>act(()=>setType(i,t)),modules:MODS,
 perimetre:{get:()=>SONS_ROLE?SONS_ROLE.slice():null,set:perimetreSons,normaliser:normaliserSonsRole,get routage(){return ROUTAGE_ROLE;}},sonPermis,
 setAutoHook:f=>{auHook=f;},setMuteHook:f=>{muHook=f;},
 metro:{set:o=>{if(o.mode!=null)METRO.mode=o.mode|0;if(o.vol!=null)METRO.vol=clamp(o.vol);},get:()=>({mode:METRO.mode,vol:METRO.vol}),rec:b=>{recFlag=b?1:0;},test:()=>click(ctx?ctx.currentTime+.02:0,true)},RK,FXDEF,
 pfx:{names:PFXN,set:pfxSet,kill:pfxKill,place:pfxPlace,effect:pfxEffect,name:pfxName,get slot(){return PFX.slot},get on(){return PFX.on},get x(){return PFX.x},get sends(){return S.kit.pfxs},send:(i,on)=>{S.kit.pfxs[i]=on?1:0;applyParams();emit({type:'pfxs',k:i});}},preview,morphSet,hasNotes,base16:()=>base16(),
  dmq:{F:DMQ_F,get:()=>clone(dmqCfg()),set:o=>act(()=>dmqSet(o)),get coll(){return DMQ.coll.slice()},get gains(){return DMQ.g.map(a=>Array.from(a))},get niveaux(){return DMQ.e.map(a=>Array.from(a))},get manuels(){return Array.from(DMQ.mg,x=>+x.toFixed(2))},get piste(){return S.kit.v.map((_,i)=>dmqMan(i))},get actif(){return DMQ.on},get inseres(){return LIVE&&LIVE.V?LIVE.V.filter(v=>!!(v&&v.dmq)).length:0}},
 mastering:{presets:MPRE.map(p=>({n:p.n,m:p.m})),get state(){return MSTR.st},params:mstrParams,reset:()=>{if(G&&G.mst)G.mst.port.postMessage({y:'reset'});}},
 mixeur:{get:()=>clone(S.kit.mixeur),set:o=>act(()=>{S.kit.mixeur=fixMixeur(Object.assign({},S.kit.mixeur,o));applyParams();emit({type:'kit',v:-1});return true;})},
 // [COURBE FADER] courbe commune aux huit faders de niveau (0 = DOUCE, 1 = SCRATCH), gardée avec le projet
 get fcurve(){return S.fcurve==null?0:S.fcurve},setFaderCurve:c=>{S.fcurve=clamp(+c||0,0,1);applyParams();emit({type:'fcurve'});},
 undo,redo,commit,save,load,toJSON,restoreLocal,projetVide,midi,render,wav,stats,meter,scope,level,ctl,defaults:{kit:defKit,pat:demoPat},DSP};
})();
if(typeof self!=='undefined')self.TB=TB;
