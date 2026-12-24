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
  // [DISQUE MAGIQUE] disque virtuel d'une mesure, slip (retour au temps), recalage demandé par le décodeur natif.
  this.disque=null;this.slip=0;this.dRecal=0;
  // [VINYLE · PRISE EN MAIN A/B] une seule platine suit le timecode ; l'autre tourne seule à
  // la dernière vitesse de jeu stable (this.lr), avec un fondu de vitesse de 10 ms.
  this.vinyleActif=1;this.vlibre=1;this.vlibreCur=1;this.vbase=1;
  // [TAMBOUR VINYLE · GRAPHE] paire A/B indexée sur le temps du motif (tam2=1) ; tamLen2 est la longueur demandée par le fil principal.
  this.tam2=0;this.v2=null;this.tamLen2=0;this.tamRun2=0;
  // [TAMBOUR VINYLE · CHANGEMENT DE SONG] instant (heure audio) du prochain lancement et longueur du motif.
  this.tamGoT=null;this.tamGoN=0;
  // [RESTAURATION VINYLE] chaîne qualité pour la source VINYLE (morceau chargé), sans effet sur TAMBOUR VINYLE.
  this.vf=new TBVinyleFx(SR);this._vsrc=-1;
  // [LATENCE DVS] horodatage de la chaîne timecode → audio (mesure seule, aucun effet sur le son).
  // Pour chaque message 'ext' horodaté : rx = âge à la réception dans le worklet, blk = âge au début du premier
  // bloc de rendu qui le consomme, att = attente réception → bloc (ms). L'âge est ramené au meilleur trajet
  // observé (xoff) : c'est un excédent ; la latence absolue se mesure en boucle physique (entrée + sortie).
  this.lat={cap:2048,n:0,i:0,rx:new Float32Array(2048),blk:new Float32Array(2048),att:new Float32Array(2048),tot:0,hs:0,rxT:0,pend:0,pi:-1};
  this.port.onmessage=(e)=>{const m=e.data;
   if(m.y==='load'){this.L=m.L;this.R=m.R||m.L;this.n=this.L.length;this.sr=m.sr;this.pos=0;this.lp=null;this.end=0;this.gReset(0);this.vf.reset();}
   // o.jump : départ à la vitesse de jeu tout de suite (départ calé du SYNC) au lieu de la montée en régime de 120 ms
   else if(m.y==='set'){const st=this.stretch,wt=this.tam,ot=this.tlagMs;Object.assign(this,m.o);if(m.o&&m.o.tlagMs!=null&&this.tlagMs!==ot){this.tlagMs=clamp(+this.tlagMs||120,40,1000);this.tlag=Math.max(64,Math.round(SR*this.tlagMs/1000));}if(st!==this.stretch)this.gReset(this.pos);
    if(this.tam&&!wt){this.tamGoT=null;this.tamGoN=0;if(this.tam2){if(!this.v2)this.tInit2();else this.v2.reinitialiser(this.tamLen2||Math.round(SR*2));}else this.tInit();}
    if(this.jump&&this.play)this.mot=this.rate;this.jump=0;}
   // [SYNC] grille du morceau et horloge du transport TAMBOUR (mult : 2 = deux temps de platine par temps de TAMBOUR, 0.5 = l'inverse)
   else if(m.y==='grid'){this.bpm=+m.bpm||0;this.b0=Math.max(0,+m.b0||0);const mu=+m.mult;this.mult=mu===.5||mu===2?mu:1;}
   else if(m.y==='clk'){this.refRun=m.run?1:0;this.refBpm=+m.bpm||0;this.refT0=+m.t0||0;}
   // [TAMBOUR VINYLE · GRAPHE] longueur du motif en échantillons et phase du motif (horodatée à l'heure audio).
   else if(m.y==='tlen'){this.tamLen2=Math.max(128,Math.min(Math.round(SR*16),Math.round(+m.n||0)));if(this.v2)this.v2.setLen(this.tamLen2);}
   else if(m.y==='tamph'){this.tamRun2=m.run?1:0;if(this.v2)this.v2.setPhase(m.p,m.at);}
   // [TAMBOUR VINYLE · CHANGEMENT DE SONG] le fil principal annonce l'instant (heure audio) du nouveau motif.
   else if(m.y==='tamgo'){this.tamGoT=+m.t||0;this.tamGoN=Math.max(128,Math.min(Math.round(SR*16),Math.round(+m.n||0)));}
   // [VINYLE · PRISE EN MAIN A/B] active = suit le timecode ; libre = tourne seule, décodeur toujours allumé.
   else if(m.y==='vactif'){const av=this.vinyleActif;this.vinyleActif=m.on?1:0;
    if(av&&!this.vinyleActif){this.vlibre=clamp(this.lr||1,.1,4);this.vlibreCur=this.vbase;}
    if(!av&&this.vinyleActif&&this.v2){const A=this.v2.a;A.main=0;A.pret=0;A.vlent=this.lr||1;}
   }
   else if(m.y==='sync')this.syncOn=m.on?1:0;                                  // pas de remise à zéro brutale : la correction glisse vers 0
   else if(m.y==='slip'){                                                      // retour au temps après un scratch (SLIP)
    const av=this.slip;this.slip=m.on?1:0;
    // [DISQUE FIGÉ] passé à SLIP OUI après un scratch SANS SLIP, on revient immédiatement au direct avec le fondu de 12 ms.
    if(this.slip&&!av&&this.disque&&this.disque.gele&&!this.disque.main&&this.tam){const D=this.disque;D.rVieux=D.r;D.r=this.tw;D.fondu0=Math.max(1,Math.round(SR*.012));D.fondu=D.fondu0;D.verrou=0;D.gele=0;}
   }
   else if(m.y==='vinyl'){if(this.vf)this.vf.set(m.o||m);}                    // [RESTAURATION VINYLE] preset + RIAA inverse
   else if(m.y==='seek'){this.pos=clamp(m.p,0,Math.max(0,this.n-2));this.end=0;this.phC=0;this.gReset(this.pos);}
   else if(m.y==='shift'){this.pos=clamp(this.pos+m.d,0,Math.max(0,this.n-2));this.phC=0;this.gReset(this.pos);}
   else if(m.y==='loop'){this.lp=m.a==null?null:{a:m.a,b:m.b};this.gReset(this.pos);}
   else if(m.y==='tcreset'){this.tcReset();this.phC=0;}                        // tête de lecture réinitialisée : la PLL repart de zéro
   // [LATENCE DVS] lecture / remise à zéro des anneaux d'horodatage (réponse à la demande du fil principal).
   else if(m.y==='lat'){if(m.reset)this.latVide();if(m.get!=null){const L=this.lat;this.port.postMessage({y:'lat',id:m.get,n:L.n,tot:L.tot,rx:L.rx.slice(0,L.cap),blk:L.blk.slice(0,L.cap),att:L.att.slice(0,L.cap)});}}
   // [DVS] timecode lu ailleurs (module natif de l'iPad) : ~100 fois par seconde arrivent la VITESSE et la POSITION cumulée
   // du sillon (m.position en secondes, m.hostTime en ms, m.sr, m.epoch). On ne se contente plus de la vitesse : chaque
   // message retardé ou perdu ferait dériver la lecture par rapport au disque.
   else if(m.y==='ext'){this.ext=m.on?1:0;
    if(m.on){this.xv=+m.v||0;this.xhz=+m.hz||0;this.xlev=+m.lev||0;this.xq=m.q|0;this.xt=currentTime;
     if(m.position!=null){const p=+m.position||0,ep=m.epoch==null?this.xepoch:(m.epoch|0);
      if(ep!==this.xepoch){this.xepoch=ep;this.tpa=null;this.dRecal=1;}     // moteur natif relancé : nouvelle époque, on réancre
      if(this.xhead&&Math.abs(p-(this.xpos+this.xv*Math.max(0,currentTime-this.xarr)))>.08){this.tpa=null;this.dRecal=1;}   // saut de position (décrochage), en secondes
      this.xpos=p;this.xsr=+m.sr||SR;this.xlock=this.xq>0?1:0;this.xhead=1;
      // horloge : hostTime (ms, mach_absolute_time) → temps du contexte audio. Le décalage suit le minimum observé
      // (message le moins retardé) et dérive lentement ; il sert à extrapoler la position entre deux messages.
      const hs=(+m.hostTime||0)*.001,dt=Math.max(0,currentTime-this.xarr);
      if(hs>0){const o=currentTime-hs;if(this.xoff==null||o<this.xoff)this.xoff=o;else this.xoff=Math.min(o,this.xoff+dt*1e-4);this.xhs=hs;}else{this.xoff=null;this.xhs=0;}
      if(hs>0)this.latRecoit(hs);
     }else{this.xlock=0;this.xhead=0;}
     this.xarr=currentTime;
    }else{this.tc=0;this.xlock=0;this.xhead=0;this.xoff=null;this.tpa=null;if(this.disque){this.disque.r=null;this.disque.rVieux=null;this.disque.fondu=0;}}
   }};}
 // [LATENCE DVS] anneau des âges (fil audio : aucune allocation, quelques écritures par message).
 latVide(){const L=this.lat;L.n=0;L.i=0;L.tot=0;L.pend=0;L.pi=-1;}
 latRecoit(hs){const L=this.lat;if(!(hs>0)||this.xoff==null)return;let a=(currentTime-hs-this.xoff)*1000;if(a<0)a=0;const i=L.i;L.rx[i]=a;L.blk[i]=-1;L.att[i]=-1;L.pi=i;L.i=i+1>=L.cap?0:i+1;if(L.n<L.cap)L.n++;L.tot++;L.hs=hs;L.rxT=currentTime;L.pend=1;}
 latBloc(){const L=this.lat;if(!L.pend)return;L.pend=0;let a=(currentTime-L.hs-this.xoff)*1000;if(a<0)a=0;let w=(currentTime-L.rxT)*1000;if(w<0)w=0;const i=L.pi;if(i>=0&&i<L.cap){L.blk[i]=a;L.att[i]=w;}}
 // décodeur remis à zéro (entrée branchée, débranchée ou changée) ; ~40 ms sans décoder, le temps que le signal se pose
 tcReset(){this.ph=0;this.tc=0;this.hz=0;this.hl=0;this.hr=0;this.el=1e-6;this.er=1e-6;this.xc=0;this.qs=.5;this.ref=1e-6;this.lev=0;this.q=0;
  this.ix=0;this.zs=0;this.zt=0;this.zp=0;this.arm=0;this.mv=0;this.hold=Math.round(SR*.04);this.ext=0;this.xv=0;this.xt=0;
  this.xpos=0;this.xoff=null;this.xhs=0;this.xarr=0;this.xsr=SR;this.xepoch=0;this.xlock=0;this.xhead=0;this.pw=0;this.tpa=null;this.tcorr=0;
   if(this.disque){this.disque.r=null;this.disque.rVieux=null;this.disque.fondu=0;this.disque.verrou=1;this.disque.main=0;this.disque.pret=0;this.disque.gele=0;}
  this.bo=0;this.obs=0;this.bm=0;this.bc=0;this.still=SR;this.sbo=0;this.sf=0;this.sf0=1;this.pm=0;}
  // [TIME STRETCH] remet les grains sur la position de lecture (saut, boucle, changement de mode)
  gReset(p){const G=this.gN;this.g0.c=0;this.g0.r=p||0;this.g1.c=G>>1;this.g1.r=p||0;}
  // lecture interpolée d'un échantillon à une position flottante, en respectant la boucle
  gRead(X,q,lp,n){if(lp){const lb=Math.min(lp.b,n-2),len=lb-lp.a;if(len>2){if(q>=lb)q-=len*Math.ceil((q-lb+1e-9)/len);else if(q<lp.a)q+=len*Math.ceil((lp.a-q)/len);}}
   if(q<0||q>n-2)return 0;const i0=q|0,f=q-i0;return X[i0]+(X[i0+1<n?i0+1:i0]-X[i0])*f;}
  // aligne le départ d'un grain sur la phase du grain sortant (WSOLA simplifié, ±128 échantillons)
  gAlign(X,q,ref,lp,n){let best=q,bv=-1e30;for(let d=-128;d<=128;d++){const c=q+d;let s=0;for(let k=0;k<64;k++)s+=this.gRead(X,c+k,lp,n)*this.gRead(X,ref+k,lp,n);if(s>bv){bv=s;best=c;}}return best;}
  // [DISQUE MAGIQUE] (13a-disque-magique.js) le disque virtuel d'une mesure remplace l'ancien anneau du direct.
  // tlag/trp/tN restent des diagnostics de compatibilité ; l'anneau de 2^19 échantillons n'est plus alloué.
  tInit(){this.tN=1<<19;this.tw=0;this.trp=0;this.tlock=0;this.tfade=0;this.tfade0=0;this.tstill=0;this.twait=0;this.tclip=0;this.tlag=Math.max(64,Math.round(SR*(this.tlagMs||120)/1000));this.tpa=null;this.pw=0;
   this.disque=new TBDisqueMagique(SR);this.dRecal=0;}
  // [TAMBOUR VINYLE · GRAPHE] deux disques A/B préalloués (16 s max), crêtes et phase du motif.
  tInit2(){this.v2=new TBVinyleDeuxDisques(SR,this.tamLen2||Math.round(SR*2));this.tw=0;this.tpa=null;this.pw=0;this.tamRun2=0;this.tamGoT=null;this.tamGoN=0;}
  // vitesse libre : fondu de 10 ms vers la dernière vitesse de jeu stable (sans suivre une main sur le vinyle)
  vLibreTick(){this.vlibreCur+=(this.vlibre-this.vlibreCur)*(1-Math.exp(-1/(SR*.010)));return this.vlibreCur;}
 // [VINYLE] démarrage instantané (ist) : un plateau à courroie met jusqu'à une seconde à prendre sa vitesse. Le disque part de l'arrêt
 // (arrêté depuis 150 ms) : on observe 15 ms ; s'il accélère comme un moteur (moins de 6 fois sa vitesse par seconde), le morceau part
 // tout de suite à la vitesse de jeu habituelle (lr), puis suit le disque dès qu'il l'a rattrapée. Une main va bien plus vite qu'un moteur,
 // recule ou relâche : elle garde le disque, le scratch n'est pas touché.
 // [VINYLE] arrêt instantané (istp) : quand le moteur est coupé, un plateau à courroie met une seconde à s'arrêter et le morceau
 // ralentirait avec lui. Dès que la vitesse retombe sous 82 % de la vitesse de jeu (lr) — au-delà d'un réglage de pitch ±16 % —
 // c'est un arrêt : le son se coupe en 4 ms (fondu, aucun clic) et reste muet jusqu'à l'arrêt complet du plateau. Une main qui
 // reprend le disque (marche arrière) ou le remet à sa vitesse relâche l'arrêt tout de suite.
  istep(m){
  if(!this.vinyleActif)return m;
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
 // ================= [TAMBOUR VINYLE · GRAPHE] nouveau moteur A/B =================
 // Uniquement quand le fil principal a posé tam2=1. L'ancien moteur (tam2=0) reste
 // intact pour la compatibilité des essais ; l'application utilise toujours tam2.
 // Le disque A est lu et dessiné, B enregistre le séquenceur en arrière-plan.
 // La position d'écriture est indexée sur la phase du motif : l'index 0 d'un
 // disque est le début du cycle, ce qui permet au fantôme du graphe de s'y
 // superposer exactement. Aucun SLIP, aucun tlag : la tête garde son décalage.
 processTam2(ins,outs,N){
  this.latBloc();
  const O=outs[0],oL=O[0],oR=O[1]||O[0],I=ins[0],IT=ins[1],at=IT&&IT[0],bt=IT&&(IT[1]||IT[0]),P=this.v2;
  if(!P)return;
  const iL=I&&I[0],iR=I&&(I[1]||I[0]),vext=this.src===1&&!!this.ext,vin=this.src===1&&!vext&&!!iL;
  const kx=1-Math.exp(-1/(SR*.002)),kt=1-Math.exp(-1/(SR*.003)),kh=1-Math.exp(-2*Math.PI*40/SR),ke=1-Math.exp(-1/(SR*.01)),kr=1-Math.exp(-1/(SR*4)),kv=1-Math.exp(-1/(SR*.25)),w=2*Math.PI*this.f0/SR;
  const xg=(currentTime-this.xt)<(this.xoff!=null?.5:.2)?this.xv:0;
  // [TAMBOUR VINYLE · CHANGEMENT DE SONG] Au lancement annoncé (tamgo), le séquenceur écrit déjà le nouveau
  // motif. On vide le disque cible à la nouvelle longueur, ancré sur la phase courante, puis on échange avec
  // fondu : le nouveau motif est lu immédiatement au lieu d'attendre que B soit plein et que A reboucle.
  if(this.tamGoT!=null&&P.phOk&&this.tamRun2&&currentTime+N/SR>this.tamGoT){
   this.tamGoT=null;
   const NL=clamp(Math.round(this.tamGoN||P.lenDemande),128,P.max);this.tamGoN=0;
   if(P.fade)P.finEchange();
   P.lenDemande=NL;
   P._reset(P.b,NL,false);
   const ls=P.loopSec();
   P.echange(ls>0?P.phaseAt(currentTime)/ls:0);
  }
  // Phase du motif au début de ce bloc → index d'écriture dans le disque cible.
  let ph=P.phOk?P.phaseAt(currentTime):null,A=P.a,tg=P.plein(A)?P.b:A;
  let idx=ph==null?0:Math.round(ph*SR)%tg.len;if(idx<0)idx+=tg.len;
  if(A.r==null&&ph!=null)A.r=idx;
  P.capture(at,bt,N,idx,!!this.tamRun2&&ph!=null,!!A.main);
  this.tw+=N;
  // [DVS·POSITION] position cumulée du décodeur (pour le diagnostic d'ancrage).
  let xpStep=0,xpOk=false;
  if(vext){const xx=this.xoff==null?1:currentTime-(this.xhs+this.xoff);if(this.xoff!=null&&xx>=-1e-4&&xx<.5){this.pw=(this.xpos+this.xv*xx)*SR;xpStep=this.xv*SR/this.xsr;xpOk=this.xlock===1;}else{this.pw=this.xpos*SR;xpOk=false;}}
  else if(vin)xpOk=true;
  // Échange A/B : B est plein, la main est levée, la tête de A vient de repasser
  // au début de sa boucle en avançant. Le fondu de 12 ms est géré plus bas.
  {const A0=P.a,B0=P.b;if(!P.fade&&A0.r!=null&&A0.r>=A0.len&&P.plein(A0)&&P.plein(B0)&&!A0.main){const over=((A0.r%A0.len)+A0.len)%A0.len;if(over<N*2)P.echange(over/A0.len);}}
  let vspOut=0;
  for(let j=0;j<N;j++){
   let pws=0;
   if(vext){this.tc+=kx*(xg-this.tc);this.hz=this.xhz;this.lev=this.xlev;this.q=this.xq;pws=xpStep;}
   else if(vin){let l=iL[j],r=iR[j];this.hl+=kh*(l-this.hl);this.hr+=kh*(r-this.hr);l-=this.hl;r-=this.hr;
    this.el+=ke*(l*l-this.el);this.er+=ke*(r*r-this.er);this.xc+=ke*(l*r-this.xc);const e=this.el+this.er;this.ref=Math.max(e,this.ref+(e-this.ref)*kr);
    const phv=Math.atan2(l/Math.sqrt(this.el+1e-12),r/Math.sqrt(this.er+1e-12));let dd=phv-this.ph;if(dd>Math.PI)dd-=2*Math.PI;else if(dd<-Math.PI)dd+=2*Math.PI;this.ph=phv;
    const cr=Math.abs(this.xc)/Math.sqrt(this.el*this.er+1e-24),bl=Math.min(this.el,this.er)/(Math.max(this.el,this.er)+1e-24);
    this.qs+=ke*((cr<.5&&bl>.1?1:0)-this.qs);const stereo=this.qs>.5;
    const x=this.el>=this.er?l:r,a=.25*Math.sqrt(Math.max(this.el,this.er));this.ix++;if(x<-a)this.arm=1;
    if(this.arm&&this.zs<=0&&x>0){const t=this.ix-1+this.zs/(this.zs-x),per=t-this.zt;this.zt=t;this.arm=0;
     if(per>1.5){const ok=this.zp>0&&Math.abs(per-this.zp)<.2*this.zp,f=SR/per;this.zp=per;if(ok)this.mv=f<3*this.f0&&f>.05*this.f0?f/this.f0:0;}}
    if(this.ix-this.zt>SR/(.05*this.f0)){this.mv=0;this.zp=0;}this.zs=x;
    if(this.hold>0)this.hold--;
    const on=!this.hold&&e>this.ref*3e-4&&e>2e-6,v=stereo?dd/w*this.dir:this.mv,f=stereo?dd*SR/(2*Math.PI):this.mv*this.f0;
    if(on)pws=v;
    this.tc+=kt*((on?v:0)-this.tc);this.hz+=ke*((on?f:0)-this.hz);this.lev=e;this.q=on?(stereo?2:this.mv?1:0):0;
   }else{this.mot=0;this.tc=0;this.q=0;this.hz=0;this.lev=0;}
   const okVit=this.vinyleActif?(vext?xpOk:(vin&&this.q>0)):true;
   A=P.a;
   if(A.r==null||(this.vinyleActif&&!okVit)){A.gw=0;if(A.r!=null)A.avance=A.r-this.tw;this.sp=0;this.pw+=pws;oL[j]=0;oR[j]=0;continue;}
   // [VINYLE · PRISE EN MAIN A/B] la platine libre avance à sa vitesse stable, pas au timecode
   // de la platine active ; son décodeur continue de recevoir ext pour reprendre la main sans délai.
   let vits;
   if(this.vinyleActif){
    vits=this.tc;if(Math.abs(vits)>.85&&Math.abs(vits)<1.2)this.lr+=2e-5*(Math.abs(vits)-this.lr);this.vbase=vits;
    // Main sur le disque : même détection que l'ancien moteur (lent ou repos) ;
    // sans SLIP, le relâchement ne fait que rendre la main à la tête, au point exact.
    A.vlent+=(this.tc-A.vlent)*kv;if(!A.pret&&Math.abs(this.tc-1)<.06)A.pret=1;
    let mnt=A.main;
    if(!mnt){if(A.pret&&(Math.abs(this.tc-1)>.16||(Math.abs(this.tc-1)>.045&&Math.abs(this.tc-A.vlent)>.08))){mnt=1;A.repos=0;}}
    else if(Math.abs(this.tc-1)<.06){if(++A.repos>=Math.round(SR*.010)){mnt=0;A.repos=0;}}else A.repos=0;
    if(mnt!==A.main)A.main=mnt;
   }else{vits=this.vLibreTick();A.main=0;A.repos=0;}
   vspOut=vits;
   A.gw=Math.min(1,Math.abs(vits)*40);
   const L=A.len;let x=A.r,i=Math.floor(x),f=x-i,a=((i%L)+L)%L,b=a+1;if(b>=L)b=0;
   let y0=A.dL[a]+(A.dL[b]-A.dL[a])*f,y1=A.dR[a]+(A.dR[b]-A.dR[a])*f;
   if(P.fade){const F=P.fade,V=F.vieux,VL=V.len,xo=F.r,io=Math.floor(xo),fo=xo-io,ao=((io%VL)+VL)%VL;let bo=ao+1;if(bo>=VL)bo=0;
    const z0=V.dL[ao]+(V.dL[bo]-V.dL[ao])*fo,z1=V.dR[ao]+(V.dR[bo]-V.dR[ao])*fo;
    const u=F.t/F.n,wo=u*u*(3-2*u);y0=z0+(y0-z0)*wo;y1=z1+(y1-z1)*wo;
    F.r+=vits;if(++F.t>=F.n)P.finEchange();
   }
   const gw=A.gw;oL[j]=y0*gw*this.vol;oR[j]=y1*gw*this.vol;
   A.r+=vits;A.avance=A.r-this.pw;A.ancre=A.r-this.pw;this.pw+=pws;this.sp=vits*this.corr;
  }
  // Message de position à l'écran, toutes les 8 tranches (≈21 ms à 48 kHz), avec
  // les crêtes modifiées depuis le message précédent ou un instantané après échange.
  if(++this.k>=8){this.k=0;A=P.a;
   const vr=A.r==null?0:(((A.r%A.len)+A.len)%A.len)/A.len;
   this.port.postMessage({y:'st',pos:this.pos,sp:this.sp,tc:this.tc,hz:this.hz,lev:this.lev,ref:this.ref,q:this.q,t:currentTime,dq:this.dq,phc:this.phC,tam:1,tclip:0,v2:1,vl:A.len,vr,vsp:vspOut,vv:P.ver,vmain:A.main?1:0});
   if(P.snap){P.snap=0;this.port.postMessage({y:'vcr',v:P.ver,len:A.len,bps:P.bps,cols:A.cols,plein:P.plein(A)?1:0,lo:A.cLo.slice(0,A.cols),mi:A.cMi.slice(0,A.cols),hi:A.cHi.slice(0,A.cols)});P.dirty.length=0;}
   else if(P.dirty.length){const d=P.dirty.slice(),n=d.length,lo=new Float32Array(n),mi=new Float32Array(n),hi=new Float32Array(n),ix=new Int32Array(n);
    for(let q=0;q<n;q++){const c=d[q];ix[q]=c;lo[q]=A.cLo[c];mi[q]=A.cMi[c];hi[q]=A.cHi[c];}
    P.dirty.length=0;this.port.postMessage({y:'vcu',v:P.ver,idx:ix,lo,mi,hi});}
  }
 }
 process(ins,outs){if(this.tam&&this.tam2){this.processTam2(ins,outs,outs[0][0].length);return true;}this.latBloc();const O=outs[0],oL=O[0],oR=O[1]||O[0],I=ins[0],N=oL.length,L=this.L,R=this.R,n=this.n;
  // [TAMBOUR VINYLE] entrée 1 = mix TAMBOUR en direct. [DISQUE MAGIQUE] il est recopié dans une boucle d'une mesure ;
  // on n'écrit que si le mix TAMBOUR est audible et qu'aucune main ne retient le disque (la dernière mesure est gardée).
  const IT=ins[1],at=IT&&IT[0],bt=IT&&(IT[1]||IT[0]);let TW=0;
  if(this.tam){if(!this.disque)this.tInit();const D=this.disque,Lg=D.L;TW=this.tw;
   let pk=0;for(let j=0;j<N;j++){const a=at?at[j]:0,b=bt?bt[j]:0,aa=a<0?-a:a,bb=b<0?-b:b;if(aa>pk)pk=aa;if(bb>pk)pk=bb;}
   if(pk>1e-4)D.actif=1;else if(pk<2.5e-5)D.actif=0;        // hystérésis : le silence ne remplace pas la mesure
   // [DISQUE FIGÉ] après un scratch SANS SLIP, on ne réécrit plus le sillon : la tête peut boucler indéfiniment sans
   // traverser une frontière entre échantillons capturés avant et après le scratch (c'était le saut ~1 s après la reprise).
   D.ecrit=D.actif&&!D.main&&!D.gele;
   if(D.ecrit){let c=TW%Lg;if(c<0)c+=Lg;for(let j=0;j<N;j++){D.dL[c]=at?at[j]:0;D.dR[c]=bt?bt[j]:0;if(++c===Lg)c=0;}}
   D.cur=(TW+N)%Lg;this.tw=TW+N;}
  const iL=I&&I[0],iR=I&&(I[1]||I[0]),vext=this.src===1&&!!this.ext,vin=this.src===1&&!vext&&!!iL,kx=1-Math.exp(-1/(SR*(this.tam?.002:.012)));
  // [DVS] avec la position horodatée, on sait extrapoler le disque bien plus longtemps qu'avant (0,5 s au lieu de 0,2 s) :
  // un fil principal occupé (analyse, interface) ne fait plus « arrêter » le vinyle au bout de 200 ms.
  const xg=(currentTime-this.xt)<(this.xoff!=null?.5:.2)?this.xv:0;
  const ka=1-Math.exp(-1/(SR*(this.play?.12:.22))),kt=1-Math.exp(-1/(SR*.003)),kh=1-Math.exp(-2*Math.PI*40/SR),ke=1-Math.exp(-1/(SR*.01)),kr=1-Math.exp(-1/(SR*4)),kv=1-Math.exp(-1/(SR*.25)),rs=this.sr/SR,w=2*Math.PI*this.f0/SR;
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
  if(vext){const xx=this.xoff==null?1:currentTime-(this.xhs+this.xoff);if(this.xoff!=null&&xx>=-1e-4&&xx<.5){this.pw=(this.xpos+this.xv*xx)*SR;xpStep=this.xv*SR/this.xsr;xpOk=this.xlock===1;}else{this.pw=this.xpos*SR;xpOk=false;}}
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
   // [VINYLE · PRISE EN MAIN A/B] source VINYLE (morceau chargé) libre : elle continue seule à sa vitesse stable.
   if(this.src===1&&!this.tam){if(this.vinyleActif)this.vbase=sp/(this.corr||1);else sp=this.vLibreTick()*this.corr;}
   // [PLL] la correction de phase multiplie la vitesse (valeur du bloc, constante sur les 128 échantillons) : la tête ne saute pas
   sp*=pMul;
    // [DISQUE MAGIQUE] la tête avance à la vitesse LISSÉE du décodeur (tc), pas au pas brut du timecode : la position
    // cumulée pw du décodeur interne est le produit d'une différence de phase échantillon par échantillon, très bruitée
    // (σ≈0,32 sur le PCM2900 réel : ±0,88 à +4×). L'intégrer telle quelle faisait sauter la lecture. tc est la même
    // information de vitesse, filtrée sur 3 ms ; on l'intègre pour déplacer la tête sans à-coups.
    if(this.tam&&this.disque){
     const D=this.disque,DL=D.L;
     if(this.dRecal){this.dRecal=0;D.r=null;D.rVieux=null;D.fondu=0;D.verrou=1;D.main=0;D.gele=0;}
     const okVit=vext?xpOk:(vin&&this.q>0);
     if(D.r==null&&okVit){D.r=TW+j;D.ancre=D.r-this.pw;D.rVieux=null;D.fondu=0;D.verrou=1;this.tc=pws;}   // amorce le lissage à la vitesse réelle
     if(D.r==null||!okVit){D.gw=0;if(D.r!=null)D.avance=D.r-this.tw;this.sp=0;this.pw+=pws;oL[j]=0;oR[j]=0;continue;}
     // main sur le disque : écart de vitesse à la référence (lent) ou au repos ; le seuil bas évite de réagir au bruit du décodeur.
     D.vlent+=(this.tc-D.vlent)*kv;
     if(!D.pret&&Math.abs(this.tc-1)<.06)D.pret=1;
     let mnt=D.main;
     if(!mnt){if(D.pret&&(Math.abs(this.tc-1)>.16||(Math.abs(this.tc-1)>.045&&Math.abs(this.tc-D.vlent)>.08))){mnt=1;D.repos=0;}}
     else if(Math.abs(this.tc-1)<.06){if(++D.repos>=Math.round(SR*.010)){mnt=0;D.repos=0;}}   // 10 ms à vitesse normale avant de relâcher la main
     else D.repos=0;
     if(mnt!==D.main){const avant=D.main;D.main=mnt;
      if(mnt){D.verrou=0;D.fondu=0;D.rVieux=null;D.gele=1;}   // la main gèle la capture : le disque garde le sillon d'avant le scratch
      else if(avant){
       // [SLIP] la main libère : on revient au temps du séquenceur (direct), avec un fondu de 12 ms entre l'ancienne et la nouvelle tête.
        if(this.slip){D.rVieux=D.r;D.r=TW+j;D.fondu0=Math.max(1,Math.round(SR*.012));D.fondu=D.fondu0;D.verrou=0;D.gele=0;}
       else D.verrou=1;
      }
     }
     let x=D.r,i=Math.floor(x),f=x-i,a=i%DL;if(a<0)a+=DL;let b=a+1;if(b>=DL)b=0;
     let y0=D.dL[a]+(D.dL[b]-D.dL[a])*f,y1=D.dR[a]+(D.dR[b]-D.dR[a])*f;
     if(D.fondu>0){
      let u=D.fondu/D.fondu0;const wo=u*u*(3-2*u),x2=D.rVieux,iv=Math.floor(x2),fv=x2-iv,av=iv%DL;let bv=av+1;if(bv>=DL)bv=0;
      const z0=D.dL[av]+(D.dL[bv]-D.dL[av])*fv,z1=D.dR[av]+(D.dR[bv]-D.dR[av])*fv;
      y0=y0*(1-wo)+z0*wo;y1=y1*(1-wo)+z1*wo;
      D.rVieux+=this.tc;if(--D.fondu<=0){D.fondu=0;D.rVieux=null;D.verrou=1;}
     }
     const gw=Math.min(1,Math.abs(this.tc)*40);D.gw=gw;y0*=gw;y1*=gw;
     this.pw+=pws;D.r+=this.tc;D.avance=D.r-this.tw;D.ancre=D.r-this.pw;
     // champs de compatibilité (statut/anciens tests) : trp est la tête relative au même repère que l'ancien anneau.
     this.trp=D.r-this.tlag;this.tclip=0;this.sp=sp;
     oL[j]=y0*this.vol;oR[j]=y1*this.vol;
     continue;
    }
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
   // [RESTAURATION VINYLE] post-traitement du bloc lu par la source VINYLE (jamais TAMBOUR VINYLE ni les fichiers internes).
   // Les seuils de dynamique sont exprimés au niveau du morceau : on les rend indépendants du volume de la platine.
   if(this.vf){
    if(this._vsrc!==this.src){this._vsrc=this.src;this.vf.reset();}
    if(this.src===1&&!this.tam){
     const vg=this.vol,iv=vg>1e-3?1/vg:1;
     if(iv!==1)for(let i=0;i<N;i++){oL[i]*=iv;oR[i]*=iv;}
     this.vf.process(oL,oR,N);
     if(iv!==1)for(let i=0;i<N;i++){oL[i]*=vg;oR[i]*=vg;}
    }
   }
   if(this.tam&&this.disque&&this.disque.r!=null){const D=this.disque;D.ancre=D.r-this.pw;D.avance=D.r-this.tw;this.trp=D.r-this.tlag;
    if(D.gele&&!D.main&&Math.abs(D.avance)<=2)D.gele=0;}   // revenu pile au direct : on regrave le direct
   if(++this.k>=8){this.k=0;this.port.postMessage({y:'st',pos:this.pos,sp:this.sp,tc:this.tc,hz:this.hz,lev:this.lev,ref:this.ref,q:this.q,t:currentTime,dq:this.dq,phc:this.phC,tam:this.tam,tclip:this.tclip?1:0,gele:this.tam&&this.disque?this.disque.gele:0,toff:this.tam?this.trp-(this.tw-1-this.tlag):0});}
  return true;}}
registerProcessor('tb-deck',TBDeck);

// ============ [BOUCLES] ENREGISTREUR : copie la sortie de TAMBOUR à partir d'un instant précis (t0, horloge audio), sur n échantillons ============
