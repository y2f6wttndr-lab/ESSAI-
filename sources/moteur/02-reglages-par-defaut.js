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
