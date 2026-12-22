class TBDeck extends AudioWorkletProcessor{
 constructor(){super();this.L=null;this.R=null;this.n=0;this.sr=SR;this.pos=0;this.mot=0;this.rate=1;this.play=0;this.src=0;this.corr=1;this.lp=null;this.vol=1;
  this.f0=1000;this.dir=1;this.k=0;this.end=0;this.ist=1;this.istp=1;this.lr=1;this.tcReset();
  // [SYNC] grille du morceau (bpm, temps du premier temps de la grille en secondes du morceau, interprétation demi/double temps) et
  // horloge du transport TAMBOUR : temps de grille = (currentTime − refT0) × refBpm/60. phC : correction de phase courante (fraction de
  // vitesse). tcs : vitesse vinyle lissée (test de stabilité, une main sur le disque ne doit pas être combattue).
  this.bpm=0;this.b0=0;this.mult=1;this.syncOn=0;this.refBpm=0;this.refT0=0;this.refRun=0;this.phC=0;this.tcs=0;this.dq=0;
  // [TIME STRETCH] grains lus à vitesse 1 (hauteur conservée) pendant que le transport avance à la vitesse demandée
  this.stretch=0;this.gN=1024;this.g0={c:0,r:0};this.g1={c:0,r:0};
  // [TAMBOUR VINYLE] anneau stéréo du mix TAMBOUR (entrée 1) relu à la vitesse du vinyle
  this.tam=0;this.tL=null;this.tR=null;this.tN=0;this.tw=0;this.trp=0;this.tlag=512;this.tlock=0;this.tfade=0;this.tfade0=0;this.tstill=0;this.twait=0;this.tclip=0;
  // [DVS·POSITION] tlagMs = avance du direct sur la tête de lecture (ms, réglable : 120 par défaut).
  // pw = position cumulée du sillon (échantillons du contexte), tpa = ancre (point de lecture − position) posée à chaque raccrochage
  // au direct ; xpos/xv/hostTime viennent du décodeur natif (vitesse ET position, horodatées).
  this.tlagMs=120;this.pw=0;this.tpa=null;this.xpos=0;this.xoff=null;this.xhs=0;this.xarr=0;this.xsr=48000;this.xepoch=0;this.xlock=0;this.xhead=0;this.tcorr=0;
  this.port.onmessage=(e)=>{const m=e.data;
   if(m.y==='load'){this.L=m.L;this.R=m.R||m.L;this.n=this.L.length;this.sr=m.sr;this.pos=0;this.lp=null;this.end=0;this.gReset(0);}
   // o.jump : départ à la vitesse de jeu tout de suite (départ calé du SYNC) au lieu de la montée en régime de 120 ms
   else if(m.y==='set'){const st=this.stretch,wt=this.tam,ot=this.tlagMs;Object.assign(this,m.o);if(m.o&&m.o.tlagMs!=null&&this.tlagMs!==ot){this.tlagMs=clamp(+this.tlagMs||120,40,1000);this.tlag=Math.max(64,Math.round(SR*this.tlagMs/1000));}if(st!==this.stretch)this.gReset(this.pos);if(this.tam&&!wt)this.tInit();if(this.jump&&this.play)this.mot=this.rate;this.jump=0;}
   // [SYNC] grille du morceau et horloge du transport TAMBOUR (mult : 2 = deux temps de platine par temps de TAMBOUR, 0.5 = l'inverse)
   else if(m.y==='grid'){this.bpm=+m.bpm||0;this.b0=Math.max(0,+m.b0||0);const mu=+m.mult;this.mult=mu===.5||mu===2?mu:1;}
   else if(m.y==='clk'){this.refRun=m.run?1:0;this.refBpm=+m.bpm||0;this.refT0=+m.t0||0;}
   else if(m.y==='sync')this.syncOn=m.on?1:0;                                  // pas de remise à zéro brutale : la correction glisse vers 0
   else if(m.y==='seek'){this.pos=clamp(m.p,0,Math.max(0,this.n-2));this.end=0;this.phC=0;this.gReset(this.pos);}
   else if(m.y==='shift'){this.pos=clamp(this.pos+m.d,0,Math.max(0,this.n-2));this.phC=0;this.gReset(this.pos);}
   else if(m.y==='loop'){this.lp=m.a==null?null:{a:m.a,b:m.b};this.gReset(this.pos);}
   else if(m.y==='tcreset'){this.tcReset();this.phC=0;}                        // tête de lecture réinitialisée : la PLL repart de zéro
   // [DVS] timecode lu ailleurs (module natif de l'iPad) : ~100 fois par seconde arrivent la VITESSE et la POSITION cumulée
   // du sillon (m.position en secondes, m.hostTime en ms, m.sr, m.epoch). On ne se contente plus de la vitesse : chaque
   // message retardé ou perdu ferait dériver la lecture par rapport au disque.
   else if(m.y==='ext'){this.ext=m.on?1:0;
    if(m.on){this.xv=+m.v||0;this.xhz=+m.hz||0;this.xlev=+m.lev||0;this.xq=m.q|0;this.xt=currentTime;
     if(m.position!=null){const p=+m.position||0,ep=m.epoch==null?this.xepoch:(m.epoch|0);
      if(ep!==this.xepoch){this.xepoch=ep;this.tpa=null;}                    // moteur natif relancé : nouvelle époque, on réancre
      if(this.xhead&&Math.abs(p-(this.xpos+this.xv*Math.max(0,currentTime-this.xarr)))>.08)this.tpa=null;   // saut de position (décrochage), en secondes
      this.xpos=p;this.xsr=+m.sr||SR;this.xlock=this.xq>0?1:0;this.xhead=1;
      // horloge : hostTime (ms, mach_absolute_time) → temps du contexte audio. Le décalage suit le minimum observé
      // (message le moins retardé) et dérive lentement ; il sert à extrapoler la position entre deux messages.
      const hs=(+m.hostTime||0)*.001,dt=Math.max(0,currentTime-this.xarr);
      if(hs>0){const o=currentTime-hs;if(this.xoff==null||o<this.xoff)this.xoff=o;else this.xoff=Math.min(o,this.xoff+dt*1e-4);this.xhs=hs;}else{this.xoff=null;this.xhs=0;}
     }else{this.xlock=0;this.xhead=0;}
     this.xarr=currentTime;
    }else{this.tc=0;this.xlock=0;this.xhead=0;this.xoff=null;this.tpa=null;}
   }};}
 // décodeur remis à zéro (entrée branchée, débranchée ou changée) ; ~40 ms sans décoder, le temps que le signal se pose
 tcReset(){this.ph=0;this.tc=0;this.hz=0;this.hl=0;this.hr=0;this.el=1e-6;this.er=1e-6;this.xc=0;this.qs=.5;this.ref=1e-6;this.lev=0;this.q=0;
  this.ix=0;this.zs=0;this.zt=0;this.zp=0;this.arm=0;this.mv=0;this.hold=Math.round(SR*.04);this.ext=0;this.xv=0;this.xt=0;
  this.xpos=0;this.xoff=null;this.xhs=0;this.xarr=0;this.xsr=SR;this.xepoch=0;this.xlock=0;this.xhead=0;this.pw=0;this.tpa=null;this.tcorr=0;
  this.bo=0;this.obs=0;this.bm=0;this.bc=0;this.still=SR;this.sbo=0;this.sf=0;this.sf0=1;this.pm=0;}
  // [TIME STRETCH] remet les grains sur la position de lecture (saut, boucle, changement de mode)
  gReset(p){const G=this.gN;this.g0.c=0;this.g0.r=p||0;this.g1.c=G>>1;this.g1.r=p||0;}
  // lecture interpolée d'un échantillon à une position flottante, en respectant la boucle
  gRead(X,q,lp,n){if(lp){const lb=Math.min(lp.b,n-2),len=lb-lp.a;if(len>2){if(q>=lb)q-=len*Math.ceil((q-lb+1e-9)/len);else if(q<lp.a)q+=len*Math.ceil((lp.a-q)/len);}}
   if(q<0||q>n-2)return 0;const i0=q|0,f=q-i0;return X[i0]+(X[i0+1<n?i0+1:i0]-X[i0])*f;}
  // aligne le départ d'un grain sur la phase du grain sortant (WSOLA simplifié, ±128 échantillons)
  gAlign(X,q,ref,lp,n){let best=q,bv=-1e30;for(let d=-128;d<=128;d++){const c=q+d;let s=0;for(let k=0;k<64;k++)s+=this.gRead(X,c+k,lp,n)*this.gRead(X,ref+k,lp,n);if(s>bv){bv=s;best=c;}}return best;}
  // [TAMBOUR VINYLE] anneau stéréo (2 × 2^19 échantillons ≈ 11 s à 48 kHz) écrit avec le mix TAMBOUR, relu par la tête du vinyle.
  // tlag = avance du direct sur la tête de lecture : c'est la marge pour pousser le disque vers l'avant sans dépasser le présent.
  tInit(){if(!this.tL){this.tN=1<<19;this.tL=new Float32Array(this.tN);this.tR=new Float32Array(this.tN);}this.tw=0;this.trp=0;this.tlock=0;this.tfade=0;this.tfade0=0;this.tstill=0;this.twait=0;this.tclip=0;this.tlag=Math.max(64,Math.round(SR*(this.tlagMs||120)/1000));this.tpa=null;this.pw=0;}
  tRead(X,p){const i=Math.floor(p),f=p-i,M=this.tN-1,a=X[i&M],b=X[(i+1)&M];return a+(b-a)*f;}
 // [VINYLE] démarrage instantané (ist) : un plateau à courroie met jusqu'à une seconde à prendre sa vitesse. Le disque part de l'arrêt
 // (arrêté depuis 150 ms) : on observe 15 ms ; s'il accélère comme un moteur (moins de 6 fois sa vitesse par seconde), le morceau part
 // tout de suite à la vitesse de jeu habituelle (lr), puis suit le disque dès qu'il l'a rattrapée. Une main va bien plus vite qu'un moteur,
 // recule ou relâche : elle garde le disque, le scratch n'est pas touché.
 // [VINYLE] arrêt instantané (istp) : quand le moteur est coupé, un plateau à courroie met une seconde à s'arrêter et le morceau
 // ralentirait avec lui. Dès que la vitesse retombe sous 82 % de la vitesse de jeu (lr) — au-delà d'un réglage de pitch ±16 % —
 // c'est un arrêt : le son se coupe en 4 ms (fondu, aucun clic) et reste muet jusqu'à l'arrêt complet du plateau. Une main qui
 // reprend le disque (marche arrière) ou le remet à sa vitesse relâche l'arrêt tout de suite.
 istep(m){
  if(this.sbo){// arrêt tenu : muet jusqu'à l'arrêt complet du plateau (ou une main qui le reprend)
   if(Math.abs(m)<1e-4||m<0||m>.82*this.lr)this.sbo=0;
   else{this.still=0;this.pm=m;if(this.sf>0){this.sf--;return m*(this.sf/this.sf0);}return 0;}}
  const r=this.istep0(m);
  // vitesse tombée sous 82 % de la vitesse de jeu : arrêt du moteur (pas un pitch), fondu de 4 ms puis silence
  if(this.istp&&m>0&&r>0&&this.pm>=.82*this.lr&&m<.82*this.lr){this.sbo=1;this.sf0=this.sf=Math.max(1,Math.round(SR*.004));this.still=0;this.pm=m;return m*(this.sf--/this.sf0);}
  this.pm=m;return r;}
 istep0(m){
  if(this.bo){this.bc++;if(m<.02||m>=.97*this.lr||m>1.12*this.lr||m<this.bm-.04||m>.15+6*this.lr*this.bc/SR||this.bc>SR*2)this.bo=0;else{if(m>this.bm)this.bm=m;return this.lr;}}
  if(this.obs){if(m<=0){this.obs=0;return m;}if(--this.obs===0&&m>.02&&m<.15*this.lr){this.bo=1;this.bm=m;this.bc=Math.round(SR*.015);return this.lr;}return m;}
  const a=Math.abs(m);if(a<.03){this.still++;return m;}
  if(this.ist&&this.still>SR*.15&&m>0)this.obs=Math.round(SR*.015);
  this.still=0;if(a>.85&&a<1.2)this.lr+=2e-5*(a-this.lr);return m;}
 process(ins,outs){const O=outs[0],oL=O[0],oR=O[1]||O[0],I=ins[0],N=oL.length,L=this.L,R=this.R,n=this.n;
  // [TAMBOUR VINYLE] entrée 1 = mix TAMBOUR en direct : on l'écrit dans l'anneau AVANT de relire (le direct reste la référence).
  const IT=ins[1],at=IT&&IT[0],bt=IT&&(IT[1]||IT[0]);let TW=0;
  if(this.tam){if(!this.tL)this.tInit();TW=this.tw;if(TW===0)this.trp=-this.tlag;const TM=this.tN-1;for(let j=0;j<N;j++){const q=(TW+j)&TM;this.tL[q]=at?at[j]:0;this.tR[q]=bt?bt[j]:0;}this.tw=TW+N;}
  const iL=I&&I[0],iR=I&&(I[1]||I[0]),vext=this.src===1&&!!this.ext,vin=this.src===1&&!vext&&!!iL,kx=1-Math.exp(-1/(SR*.012));
  // [DVS] avec la position horodatée, on sait extrapoler le disque bien plus longtemps qu'avant (0,5 s au lieu de 0,2 s) :
  // un fil principal occupé (analyse, interface) ne fait plus « arrêter » le vinyle au bout de 200 ms.
  const xg=(currentTime-this.xt)<(this.xoff!=null?.5:.2)?this.xv:0;
  const ka=1-Math.exp(-1/(SR*(this.play?.12:.22))),kt=1-Math.exp(-1/(SR*.003)),kh=1-Math.exp(-2*Math.PI*40/SR),ke=1-Math.exp(-1/(SR*.01)),kr=1-Math.exp(-1/(SR*4)),rs=this.sr/SR,w=2*Math.PI*this.f0/SR;
  // [PLL] recalage de phase sans sauter la position : la vitesse est assouplie (±8 %). Tout est calculé UNE fois par bloc (aucun exp
  // par échantillon) ; this.phC > 0 accélère, < 0 ralentit. dq = écart de phase du bloc (en temps), 0 quand la correction est gelée.
  const dtb=N/SR,kp=1-Math.exp(-dtb/.08);let gel=1;                                  // lissage 80 ms de la correction
  if(!(this.phC>=-.1&&this.phC<=.1))this.phC=this.phC===this.phC?clamp(this.phC,-.1,.1):0;   // garde-fou : |phC| ≤ 10 %, NaN → 0
  if(this.syncOn&&this.bpm>0&&this.refBpm>0&&this.refRun&&this.n>0){
   const beat=60/this.bpm;gel=0;                                                    // durée d'un temps de la grille, en secondes du morceau
   if(this.src===1){// vinyle : corriger seulement une vitesse stable (une main sur le disque, un freinage, une aiguille levée : gel)
    this.tcs+=(this.tc-this.tcs)*(1-Math.exp(-dtb/.25));                            // vitesse vinyle lissée sur ~250 ms
    if(!(Math.abs(this.tc-this.tcs)<.03+.02*Math.abs(this.tc)&&Math.abs(this.tc)>.4))gel=1;}
   else if(!this.play)gel=1;                                                        // source interne : seulement quand la platine tourne
   const lp=this.lp;
   // boucle : sa longueur doit être un nombre entier de temps, sinon la phase saute à chaque tour (boucles courtes : gel)
   if(!gel&&lp){const lb=lp.b>lp.a?(lp.b-lp.a)/(this.sr*beat):0;if(Math.abs(lb-Math.round(lb))>.01*Math.max(1,lb))gel=1;}
   if(gel)this.phC-=this.phC*kp;
   else{const phT=(currentTime-this.refT0)*(this.refBpm/60)/this.mult;let err=(this.pos/this.sr-this.b0)/beat-phT;err-=Math.round(err);
    this.phC+=(clamp(-err*1.2,-.08,.08)-this.phC)*kp;this.dq=err;}                  // écart ramené dans [−½, +½ temps], cible ±8 %
  }
  else this.phC-=this.phC*kp;                                                       // arrêt, SYNC coupé, grille inconnue : retombée douce
  if(gel)this.dq=0;
  const pMul=1+this.phC;
  // [DVS·POSITION] position du sillon à l'instant courant (échantillons du contexte audio) et son pas par échantillon.
  // Ext : position cumulée du décodeur natif (secondes) extrapolée à l'heure du contexte avec hostTime ; sinon pws = v (décodeur interne).
  let xpStep=0,xpOk=false;
  if(vext){const xx=this.xoff==null?1:currentTime-(this.xhs+this.xoff);if(this.xoff!=null&&xx>=0&&xx<.5){this.pw=(this.xpos+this.xv*xx)*SR;xpStep=this.xv*SR/this.xsr;xpOk=this.xlock===1;}else{this.pw=this.xpos*SR;xpOk=false;}}
  else if(vin)xpOk=true;
  for(let j=0;j<N;j++){let sp,pws=0;
   // vitesse externe lissée sur ~12 ms (les valeurs arrivent toutes les 10 ms) ; plus rien depuis 200 ms : arrêt
   // (le fil principal peut être occupé 80-150 ms par une analyse de morceau : on ne coupe plus le disque pour autant)
   if(vext){this.tc+=kx*(xg-this.tc);this.hz=this.xhz;this.lev=this.xlev;this.q=this.xq;sp=this.istep(this.tc)*this.corr;pws=xpStep;}
   else if(vin){// timecode : passe-haut, niveau de chaque canal, phase, vitesse instantanée lissée ; en dessous du seuil (aiguille levée, platine arrêtée) : vitesse 0
    let l=iL[j],r=iR[j];this.hl+=kh*(l-this.hl);this.hr+=kh*(r-this.hr);l-=this.hl;r-=this.hr;
    this.el+=ke*(l*l-this.el);this.er+=ke*(r*r-this.er);this.xc+=ke*(l*r-this.xc);const e=this.el+this.er;this.ref=Math.max(e,this.ref+(e-this.ref)*kr);
    const ph=Math.atan2(l/Math.sqrt(this.el+1e-12),r/Math.sqrt(this.er+1e-12));let d=ph-this.ph;if(d>Math.PI)d-=2*Math.PI;else if(d<-Math.PI)d+=2*Math.PI;this.ph=ph;
    // vraie stéréo : canaux décorrélés (quadrature) et de niveaux voisins
    const cr=Math.abs(this.xc)/Math.sqrt(this.el*this.er+1e-24),bl=Math.min(this.el,this.er)/(Math.max(this.el,this.er)+1e-24);
    this.qs+=ke*((cr<.5&&bl>.1?1:0)-this.qs);const st=this.qs>.5;
    // mono : passages par zéro montants (hystérésis à 25 % du niveau) sur le canal le plus fort ; deux périodes voisines exigées
    const x=this.el>=this.er?l:r,a=.25*Math.sqrt(Math.max(this.el,this.er));this.ix++;if(x<-a)this.arm=1;
    if(this.arm&&this.zs<=0&&x>0){const t=this.ix-1+this.zs/(this.zs-x),per=t-this.zt;this.zt=t;this.arm=0;
     if(per>1.5){const ok=this.zp>0&&Math.abs(per-this.zp)<.2*this.zp,f=SR/per;this.zp=per;if(ok)this.mv=f<3*this.f0&&f>.05*this.f0?f/this.f0:0;}}
    if(this.ix-this.zt>SR/(.05*this.f0)){this.mv=0;this.zp=0;}this.zs=x;
    if(this.hold>0)this.hold--;
    const on=!this.hold&&e>this.ref*3e-4&&e>2e-6,v=st?d/w*this.dir:this.mv,f=st?d*SR/(2*Math.PI):this.mv*this.f0;
    if(on)pws=v;
    this.tc+=kt*((on?v:0)-this.tc);this.hz+=ke*((on?f:0)-this.hz);this.lev=e;this.q=on?(st?2:this.mv?1:0):0;sp=this.istep(this.tc)*this.corr;}
   // VINYLE sans entrée (débranchée) : la platine est à l'arrêt, sans glisser
   else if(this.src===1){this.mot=0;this.tc=0;sp=0;}
   else{this.mot+=ka*((this.play?this.rate:0)-this.mot);sp=this.mot*this.corr;}
   // [TAMBOUR VINYLE] vitesse brute du sillon (sans lissage « démarrage/arrêt instantané » des morceaux) : un ralenti à 50 %
   // reste audible, et le plateau qui s'arrête ralentit naturellement jusqu'au silence.
   if(this.tam)sp=this.tc*this.corr;
   // [PLL] la correction de phase multiplie la vitesse (valeur du bloc, constante sur les 128 échantillons) : la tête ne saute pas
   sp*=pMul;
    // [TAMBOUR VINYLE] lecture de l'anneau à la vitesse sp du vinyle ; ref = « direct » décalé de tlag, cible de verrouillage.
    if(this.tam&&this.tL){const N0=this.tN,Lg=this.tlag,ref=TW+j-Lg,cap=TW+N-2,oldest=TW-N0+2;
     // plateau arrêté : silence ; après un arrêt un peu long, le prochain mouvement repart directement sur le direct
     if(Math.abs(sp)<.02){this.tstill++;this.tlock=0;}else this.tstill=0;
     if(this.tstill>SR*.12)this.twait=1;
     if(this.twait&&Math.abs(sp)>.05){this.twait=0;this.tlock=0;this.tfade=0;this.tclip=0;this.trp=ref;this.tpa=null;}
     // le disque ralentit après une poussée à fond : on quitte le verrou du direct
     if(this.tclip&&sp<1.01){this.tclip=0;this.tlock=0;this.tfade=0;this.trp=ref;this.tpa=null;}   // le disque est relâché : le verrou du direct se libère (+ réancre la position)
     // vitesse normale et stable : on raccroche le direct par un fondu court (après un scratch, un freinage, une poussée)
     if(Math.abs(sp-1)<.045)this.tlock++;else{this.tlock=0;if(Math.abs(sp-1)>.09)this.tfade=0;}
     // [DVS·POSITION] petite boucle de correction : la cible vient de la POSITION cumulée du décodeur (et non de la seule
     // vitesse, qui dérive dès qu'un message est retardé ou perdu). Ancre = point de lecture − position, posée à chaque
     // raccrochage au direct ; l'écart (échantillons) est corrigé par une légère modulation de vitesse (±8 %, lissage 80 ms).
     if(this.tpa==null&&xpOk)this.tpa=this.trp-this.pw;
     const pval=vext?this.xq>0:this.q>0;
     if(this.tpa!=null&&xpOk&&pval&&!this.tclip&&this.tfade<=0)this.tcorr+=(clamp((this.tpa+this.pw-this.trp)/(SR*.25),-.08,.08)-this.tcorr)*Math.min(1,dtb/.08);
     else this.tcorr-=this.tcorr*Math.min(1,dtb/.08);
     sp*=1+this.tcorr;
     let old=this.trp;if(old>cap)old=cap;if(old<oldest)old=oldest;
     // poussée vers l'avant : on ne peut pas dépasser le direct -> dès que la tête l'atteint, on la verrouille sur le direct
     if(!this.tclip&&sp>1&&old>=cap-1){this.tclip=1;if(this.tfade<=0)this.tfade0=this.tfade=Math.max(32,Math.round(SR*.012));old=cap;}
     let y0,y1;
     if(this.tclip){const w=this.tfade>0?this.tfade/this.tfade0:0;y0=this.tRead(this.tL,old)*w+this.tRead(this.tL,ref)*(1-w);y1=this.tRead(this.tR,old)*w+this.tRead(this.tR,ref)*(1-w);if(this.tfade>0)this.tfade--;this.trp=ref;}
     else if(this.tfade>0||(this.tlock>SR*.10&&Math.abs(old-ref)>24)){
      if(this.tfade<=0){this.tfade0=this.tfade=Math.max(32,Math.round(SR*.012));this.tlock=0;}
      const w=this.tfade/this.tfade0;y0=this.tRead(this.tL,old)*w+this.tRead(this.tL,ref)*(1-w);y1=this.tRead(this.tR,old)*w+this.tRead(this.tR,ref)*(1-w);
      this.tfade--;if(this.tfade<=0){this.trp=ref+1;this.tpa=null;}else this.trp=old+sp;}
     else{y0=this.tRead(this.tL,old);y1=this.tRead(this.tR,old);this.trp=old+sp;}
     const ag=Math.min(1,Math.abs(sp)*40);   // vitesse nulle (plateau arrêté) : silence, fondu rapide autour de zéro (aucun maintien continu)
     this.pw+=pws;
     this.sp=sp;oL[j]=y0*this.vol*ag;oR[j]=y1*this.vol*ag;continue;}
    let y0=0,y1=0;
    if(L&&n>3){let p=this.pos;
     // boucle : la tête revient au début (en avant) ou à la fin (en arrière)
     const lp=this.lp;if(lp){const lb=Math.min(lp.b,n-2),len=lb-lp.a;if(len>2){if(sp>0&&p>=lb)p-=len*Math.ceil((p-lb+1e-9)/len);else if(sp<0&&p<lp.a&&p>lp.a-len)p+=len;}}
     if(p<0)p=0;if(p>n-2){p=n-2;if(!vin&&this.play&&!this.end){this.end=1;this.play=0;this.port.postMessage({y:'end'});}}
     // [TIME STRETCH] deux grains Hann entrelacés, lus à vitesse 1 : la vitesse du transport change, pas la hauteur
     if(this.stretch&&!vin&&this.play&&sp>.02){const G=this.gN,g0=this.g0,g1=this.g1,tp=6.283185307179586;
      let c0=g0.c,r0=g0.r,c1=g1.c,r1=g1.r;
      if(c0>=G){c0=0;r0=this.gAlign(L,p,r1,lp,n);}
      if(c1>=G){c1=0;r1=this.gAlign(L,p,r0,lp,n);}
      const w0=.5-.5*Math.cos(tp*c0/G),w1=.5-.5*Math.cos(tp*c1/G);
      y0=(this.gRead(L,r0,lp,n)*w0+this.gRead(L,r1,lp,n)*w1)*this.vol;
      y1=(this.gRead(R,r0,lp,n)*w0+this.gRead(R,r1,lp,n)*w1)*this.vol;
      g0.c=c0+1;g0.r=r0+1;g1.c=c1+1;g1.r=r1+1;
      this.pos=p+sp*rs;oL[j]=y0;oR[j]=y1;this.sp=sp;continue;}
     const i=p|0,f=p-i,g=Math.min(1,Math.abs(sp)*40);
     if(g>0){const a0=i>0?i-1:0,a2=i+1<n?i+1:i,a3=i+2<n?i+2:a2;
      let xm=L[a0],x0=L[i],x1=L[a2],x2=L[a3],c=(x1-xm)*.5,v=x0-x1,ww=c+v,a=ww+v+(x2-x0)*.5,b=ww+a;y0=(((a*f-b)*f+c)*f+x0)*g;
      xm=R[a0];x0=R[i];x1=R[a2];x2=R[a3];c=(x1-xm)*.5;v=x0-x1;ww=c+v;a=ww+v+(x2-x0)*.5;b=ww+a;y1=(((a*f-b)*f+c)*f+x0)*g;}
     this.pos=p+sp*rs;}
   oL[j]=y0*this.vol;oR[j]=y1*this.vol;this.sp=sp;}
   if(++this.k>=8){this.k=0;this.port.postMessage({y:'st',pos:this.pos,sp:this.sp,tc:this.tc,hz:this.hz,lev:this.lev,ref:this.ref,q:this.q,t:currentTime,dq:this.dq,phc:this.phC,tam:this.tam,tclip:this.tclip?1:0,toff:this.tam?this.trp-(this.tw-1-this.tlag):0});}
  return true;}}
registerProcessor('tb-deck',TBDeck);

// ============ [BOUCLES] ENREGISTREUR : copie la sortie de TAMBOUR à partir d'un instant précis (t0, horloge audio), sur n échantillons ============
