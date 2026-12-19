/* ================ MASTERING INTELLIGENT (fin de chaîne, avant le volume général) ================
 * Analyse le mix (4 bandes, sonie pondérée K ≈ LUFS court terme) et le rapproche du préréglage choisi :
 *  1. EQ adaptative 4 bandes (plateau 100 Hz, cloches 300 Hz et 2,5 kHz, plateau 8 kHz), lente (≈2 s), figée dans le silence ;
 *  2. compresseur de colle (détection RMS filtrée par un passe-haut, genou doux, mélange parallèle) ;
 *  3. saturation douce (tanh sans repliement) ; 4. image stéréo (graves en mono sous une fréquence, largeur au-dessus) ;
 *  5. gain automatique vers la sonie visée (≈2,5 s, ±12 dB) ; 6. limiteur à anticipation de 1,5 ms (plafond en dBFS, sans clic).
 * Le moteur calcule les réglages à partir du préréglage et de ses 4 macros ; les mesures repartent 10 fois par seconde.
 * Économe : la colle est calculée tous les 8 échantillons (gain interpolé), la saturation est polynomiale (pas d'exp/log).
 * Latence fixe de 1,5 ms, que le mastering soit en marche ou non (aucun saut quand on l'allume). */
class Bq{constructor(){this.b0=1;this.b1=0;this.b2=0;this.a1=0;this.a2=0;this.z1=0;this.z2=0;}
 set(c){this.b0=c[0];this.b1=c[1];this.b2=c[2];this.a1=c[3];this.a2=c[4];}
 run(x){const y=this.b0*x+this.z1;this.z1=this.b1*x-this.a1*y+this.z2;this.z2=this.b2*x-this.a2*y;return y;}}
// passe-haut / passe-bas RBJ → [b0, b1, b2, a1, a2]
function bqhl(hp,f,q){const w=2*Math.PI*f/SR,cs=Math.cos(w),al=Math.sin(w)/(2*q),a0=1+al;
 return hp?[(1+cs)/2/a0,-(1+cs)/a0,(1+cs)/2/a0,-2*cs/a0,(1-al)/a0]:[(1-cs)/2/a0,(1-cs)/a0,(1-cs)/2/a0,-2*cs/a0,(1-al)/a0];}
const MBAND=[[60,.7],[280,.8],[1500,.6],[7500,.7]],MEQ=[[0,100,.7],[1,300,.9],[1,2500,.8],[2,8000,.7]];
class TBMst extends AudioWorkletProcessor{
 constructor(o){super();
  this.p={on:0,tB:[1,-1,0,-5],auto:.5,rng:4,st:[0,0,0,0],thr:-18,ra:2,at:.02,rl:.2,kn:6,cmix:.7,schp:90,drv:.1,smix:.5,wid:1,mono:120,monoA:.8,lu:-13,ag:1,ceil:-1,lrl:.08};
  this.w=0;this.an=MBAND.map(([f,q])=>{const s=new SVF();s.set(f,q);return s;});this.ms=new Float64Array(4).fill(1e-7);this.acc=new Float64Array(4);
  this.eqL=MEQ.map(()=>new Bq());this.eqR=MEQ.map(()=>new Bq());this.G=new Float32Array(4);this.Gs=new Float32Array(4).fill(99);
  const k1=bqc(2,1681,.707,4),k2=bqhl(1,38,.5);this.kf=[0,1].map(()=>{const a=new Bq(),b=new Bq();a.set(k1);b.set(k2);return[a,b];});
  this.kms=1e-9;this.kacc=0;this.inacc=0;this.lufs=-70;this.e=0;this.rms=0;this.hpz=0;this.su=[0,0];this.slp=new SVF();this.slpf=0;this.ag=0;this.agl=1;
  const LA=Math.max(8,Math.round(.0015*SR));this.LA=LA;this.dl=[new Float32Array(LA),new Float32Array(LA)];this.dd=[new Float32Array(LA),new Float32Array(LA)];this.di=0;
  const Q=LA+2;this.Q=Q;this.qv=new Float32Array(Q);this.qx=new Float64Array(Q);this.qh=0;this.qt=0;this.cnt=0;
  this.env=1;this.box=new Float32Array(LA).fill(1);this.bi=0;this.bs=LA;this.rep=0;this.grm=0;this.lrm=0;
  const op=(o&&o.processorOptions)||{};if(op.p){Object.assign(this.p,op.p);this.w=this.p.on?1:0;}
  this.port.onmessage=(e)=>{const m=e.data;if(m.y=='P')Object.assign(this.p,m.p);else if(m.y=='reset'){this.ag=0;this.agl=1;this.G.fill(0);this.ms.fill(1e-7);}};}
 // minimum glissant (file monotone) des gains demandés par le limiteur, sur LA échantillons
 qpush(v){if(v!==v)v=1;const Q=this.Q;let t=this.qt;while(t!==this.qh){const b=(t-1+Q)%Q;if(this.qv[b]>=v)t=b;else break;}this.qv[t]=v;this.qx[t]=this.cnt;this.qt=(t+1)%Q;
  while(this.qx[this.qh]<=this.cnt-this.LA)this.qh=(this.qh+1)%Q;return this.qv[this.qh];}
 process(ins,outs){const I=ins[0],O=outs[0],oL=O[0],oR=O[1]||O[0],n=oL.length,p=this.p,LA=this.LA;
  const iL=I&&I[0]?I[0]:null,iR=I&&I[1]?I[1]:iL;
  const tw=p.on?1:0,dw=1/(.02*SR);
  // ---- réglages du bloc ----
  if(this.w>0||tw>0){
   const gc=1-Math.exp(-n/(1.6*SR)),silent=this.lufs<-55;
   const ref=this.ms[2];
   for(let b=0;b<4;b++){let t=p.st[b]||0;if(b!==2&&!silent){const rel=10*Math.log10(this.ms[b]/ref);t+=Math.max(-p.rng,Math.min(p.rng,(p.tB[b]-rel)*p.auto));}else if(b!==2)t=this.G[b]-(this.G[b]-t)*0;
    if(!silent||b===2)this.G[b]+=(t-this.G[b])*gc;
    if(Math.abs(this.G[b]-this.Gs[b])>.04){this.Gs[b]=this.G[b];const[ty,f,q]=MEQ[b],c=bqc(ty,f,q,this.G[b]);this.eqL[b].set(c);this.eqR[b].set(c);}}
   if(this.slpf!==p.mono){this.slpf=p.mono;this.slp.set(Math.max(20,p.mono),.6);}
  }
  const hpc=1-Math.exp(-2*Math.PI*Math.max(20,p.schp)/SR),rc=1-Math.exp(-1/(.006*SR)),th=p.thr,kn=p.kn,ra=Math.max(1,p.ra);
  const at=Math.exp(-1/(Math.max(1e-4,p.at)*SR)),rl=Math.exp(-1/(Math.max(.01,p.rl)*SR)),at8=Math.pow(at,8),rl8=Math.pow(rl,8),dg=1+p.drv*6;let cg0=this.cg1==null?1:this.cg1,cg1=cg0;
  const ceil=Math.pow(10,p.ceil/20),lrc=1-Math.exp(-1/(Math.max(.01,p.lrl)*SR)),mA=p.monoA,wd=p.wid;
  const ag0=this.agl,ag1=Math.pow(10,this.ag/20);this.agl=ag1;
  let w=this.w,e=this.e,rms=this.rms,env=this.env,bs=this.bs,bi=this.bi,di=this.di,grm=this.grm,lrm=this.lrm;
  const acc=this.acc,an=this.an,eqL=this.eqL,eqR=this.eqR,kf=this.kf,box=this.box,dL=this.dl[0],dR=this.dl[1],xL=this.dd[0],xR=this.dd[1];
  let kacc=0,inacc=0;
  for(let i=0;i<n;i++){
   let il=iL?iL[i]:0,ir=iR?iR[i]:0;if(il!==il)il=0;if(ir!==ir)ir=0;w+=w<tw?Math.min(dw,tw-w):-Math.min(dw,w-tw);
   const xl=xL[di],xr=xR[di];xL[di]=il;xR[di]=ir;   // signal d'origine retardé (pour le contournement)
   if(w<=0&&tw===0){dL[di]=il;dR[di]=ir;oL[i]=xl;if(O[1])oR[i]=xr;di=di+1>=LA?0:di+1;continue;}
   let l=il,r=ir;const m=(l+r)*.5;inacc+=m*m;
   for(let b=0;b<4;b++){const s=an[b];s.run(m);const y=s.bp*s.k;acc[b]+=y*y;}
   for(let b=0;b<4;b++){l=eqL[b].run(l);r=eqR[b].run(r);}
   // colle : détection RMS (5 ms) sur le mono filtré, genou doux, attaque/relâche en dB, mélange parallèle
   const sm=(l+r)*.5;this.hpz+=(sm-this.hpz)*hpc;const sh=sm-this.hpz;rms+=(sh*sh-rms)*rc;
   if((i&7)===0){const xd=rms>1e-12?10*Math.log10(rms)+3:-120,t=TBDyn.gr(xd,th,kn,ra);e=t>e?at8*e+(1-at8)*t:rl8*e+(1-rl8)*t;if(e>grm)grm=e;cg0=cg1;cg1=1-p.cmix+p.cmix*Math.pow(10,-e/20);}
   const cg=cg0+(cg1-cg0)*((i&7)+1)/8;l*=cg;r*=cg;
   // saturation douce (courbe cubique, gain unité pour les petits signaux)
   if(p.smix>0&&p.drv>0){const ul=l*dg,ur=r*dg,yl=ul>1.5?1:ul<-1.5?-1:ul-.1481481*ul*ul*ul,yr=ur>1.5?1:ur<-1.5?-1:ur-.1481481*ur*ur*ur;l+=(yl/dg-l)*p.smix;r+=(yr/dg-r)*p.smix;}
   // image : graves en mono, largeur au-dessus
   const M=(l+r)*.5,S=(l-r)*.5;this.slp.run(S);const Sl=this.slp.lp,S2=Sl*(1-mA)+(S-Sl)*wd;l=M+S2;r=M-S2;
   // sonie (pondération K) mesurée avant le gain automatique
   const kl=kf[0][1].run(kf[0][0].run(l)),kr=kf[1][1].run(kf[1][0].run(r));kacc+=kl*kl+kr*kr;
   const g=ag0+(ag1-ag0)*i/n;l*=g;r*=g;
   // limiteur à anticipation : minimum glissant des gains demandés, relâche, moyenne glissante (rampe linéaire, sans clic)
   const pk=Math.max(l<0?-l:l,r<0?-r:r),req=pk>ceil?ceil/pk:1;this.cnt++;const mn=this.qpush(req);
   env=mn<env?mn:env+(mn-env)*lrc;bs+=env-box[bi];box[bi]=env;bi=bi+1>=LA?0:bi+1;const lg=bs/LA;if(1-lg>lrm)lrm=1-lg;
   const yl=dL[di],yr=dR[di];dL[di]=l;dR[di]=r;di=di+1>=LA?0:di+1;
   let ol=yl*lg,or=yr*lg;if(ol!==ol||or!==or){ol=0;or=0;this.env=1;this.bs=this.LA;this.box.fill(1);}const cc=ceil*1.012;if(ol>cc)ol=cc;else if(ol<-cc)ol=-cc;if(or>cc)or=cc;else if(or<-cc)or=-cc;
   oL[i]=xl+(ol-xl)*w;if(O[1])oR[i]=xr+(or-xr)*w;
  }
  if((bi===0)){let s=0;for(let k=0;k<LA;k++)s+=box[k];bs=s;}
  this.w=w;this.e=e;this.cg1=cg1;this.rms=rms;this.env=env;this.bs=bs;this.bi=bi;this.di=di;this.grm=grm;this.lrm=lrm;
  if(w>0||tw>0){
   // énergies lentes des bandes, sonie (≈1,5 s), gain automatique (≈2,5 s, ±12 dB, figé dans le silence)
   const bc=1-Math.exp(-n/(2*SR)),inms=inacc/n;
   if(inms>1e-8)for(let b=0;b<4;b++){this.ms[b]+=(acc[b]/n-this.ms[b])*bc;}
   acc.fill(0);
   const kc=1-Math.exp(-n/(1.5*SR));this.kms+=(kacc/n-this.kms)*kc;this.lufs=-.691+10*Math.log10(this.kms+1e-12);
   if(p.ag&&this.lufs>-50){const tgt=Math.max(-12,Math.min(12,p.lu-this.lufs));this.ag+=(tgt-this.ag)*(1-Math.exp(-n/(2.5*SR)));}
   else if(!p.ag)this.ag+=(0-this.ag)*(1-Math.exp(-n/(.3*SR)));
  }
  this.rep+=n;
  if(this.rep>=SR*.1){this.rep=0;const ref=this.ms[2];
   // [stabilité] objet de message réutilisé : postMessage sérialise à l'envoi, le fil principal reçoit une copie
   const stm=this.stm||(this.stm={b:[0,0,0,0],g:[0,0,0,0],lu:0,ag:0,out:0,gr:0,lr:0,on:0});
   for(let b=0;b<4;b++)stm.b[b]=10*Math.log10(this.ms[b]/ref);
   for(let b=0;b<4;b++)stm.g[b]=this.G[b];
   stm.lu=this.lufs;stm.ag=this.ag;stm.out=this.lufs+this.ag;stm.gr=this.grm;stm.lr=-20*Math.log10(Math.max(1e-4,1-this.lrm));stm.on=w;
   this.port.postMessage(stm);
   this.grm=0;this.lrm=0;}
  return true;}}
registerProcessor('tb-mst',TBMst);

// ============ [DJ] PLATINE : un morceau lu à vitesse variable (avant, arrière, scratch), boucles, moteur interne ou vinyle timecode ============
// src 0 = moteur interne (PLAY : démarrage et freinage progressifs comme une platine, vitesse = rate) ;
// src 1 = vinyle timecode sur l'entrée (mode relatif : seules la vitesse et le sens comptent, quel que soit le format du timecode).
//   Décodage : les deux canaux du timecode sont deux sinus en quadrature ; la phase atan2(G, D) tourne à f0 × vitesse.
//   f0 (fréquence de la porteuse à 33 tours, pitch à 0) et dir (sens) viennent du calibrage (1000 Hz Serato, 2000 Hz Traktor).
//   iOS (WebKit) ne garantit pas la stéréo : canal gauche seul, ou le même signal sur les deux. Les deux canaux sont comparés
//   (corrélation, équilibre) ; sans vraie quadrature, la vitesse vient de la période de la porteuse (passages par zéro) : mode MONO,
//   vitesse et arrêt seulement, pas de marche arrière. Le bruit (micro, aiguille levée) ne fait pas bouger le morceau : niveau minimal
//   et périodes régulières exigés. q : 0 pas de timecode, 1 mono, 2 stéréo.
// corr multiplie la vitesse (SYNC : la platine suit le tempo de TAMBOUR, même au vinyle) ; shift recale la position (phase).
// [PLL] le calage de phase du SYNC se fait DANS le fil audio, sans sauter la tête de lecture : la vitesse est assouplie (this.phC,
// ±8 % au plus) tant que la source est stable (platine qui tourne, vinyle à main levée) et que la boucle est un nombre entier de temps.
// Messages : grid {bpm, b0, mult} (grille du morceau), clk {run, bpm, t0} (horloge du transport TAMBOUR), sync {on} ; seek, shift et
// tcreset remettent la correction à zéro. st renvoie dq (écart de phase, en temps) et phc (correction courante) pour l'affichage.
