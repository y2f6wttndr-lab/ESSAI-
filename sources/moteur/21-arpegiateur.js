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
