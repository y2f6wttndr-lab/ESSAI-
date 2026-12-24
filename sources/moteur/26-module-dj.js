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
