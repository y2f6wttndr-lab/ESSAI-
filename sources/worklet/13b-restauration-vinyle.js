/* [RESTAURATION VINYLE] Chaîne de restitution pour la source VINYLE (morceau chargé), dans le AudioWorklet.
 *
 * Traitement temps réel, sans allocation dans process(), en float32, à latence nulle (filtres causaux) :
 *   1. filtre infrasonique 12 Hz (passe-haut Butterworth 2e ordre, -0,5 dB à 20 Hz) : retire DC et rumble sans toucher au grave audible ;
 *   2. RIAA inverse optionnelle (norme IEC 60098 : 3180 / 318 / 75 µs) pour une numérisation PRISE AVANT le préampli
 *      phono (signal « phono brut »). Elle n'est JAMAIS appliquée automatiquement à un vinyle déjà égalisé : le coffret
 *      à bascule « RIAA INVERSE (PHONO BRUT) » est à ON seulement dans ce cas. Elle coupe le grave sous 500 Hz et
 *      remonte les aigus (≈ +19,3 dB à 20 kHz) : headroom de -6 dB avant, normalisation à 0 dB à 1 kHz ;
 *   3. déclicheur à médiane 3 points (à confirmation par les voisins) : n'agit que sur les impulsions isolées,
 *      ne touche pas les attaques musicales ; dose 0..1, mélange progressif vers l'échantillon médian ;
 *   4. restaurateur de dynamique : expandeur doux sous -26 dBFS + accent de transitoire par écart enveloppe
 *      rapide/lente (stéréo lié pour garder l'image) ; les passages forts restent intacts, le souffle et les
 *      micro-détails sonores sont atténués, les attaques gagnent du punch ;
 *   5. sécurité : écrêtage doux asymptotique au-dessus de 0,97, plafond 0,995 (jamais de hard clip), pas de dither en temps réel.
 *
 * Presets (DJ.vinylRestore) : 0 NON · 1 DOUX · 2 STANDARD · 3 FORT. Le DSP ne tourne que pour src === 1 et tam === 0.
 * À régler d'abord sur un extrait musical avant de l'appliquer à tout un disque.
 */
class TBVBiq{constructor(){this.b0=1;this.b1=0;this.b2=0;this.a1=0;this.a2=0;this.z1=0;this.z2=0;}
 set(c){this.b0=c[0];this.b1=c[1];this.b2=c[2];this.a1=c[3];this.a2=c[4];}
 run(x){const y=this.b0*x+this.z1;this.z1=this.b1*x-this.a1*y+this.z2;this.z2=this.b2*x-this.a2*y;return y;}
 reset(){this.z1=0;this.z2=0;}}

class TBVinyleFx{
 constructor(sr){
  this.sr=sr;
  this.preset=0;this.on=0;this.rumble=0;this.clicks=0;this.dyn=0;this.riaa=0;
  this.hp=[new TBVBiq(),new TBVBiq()];
  this.ri=[new TBVBiq(),new TBVBiq()];
  this.dcEnv=[0,0];
  this.dys={ef:0,es:0};
  this.debug={clics:0,gainMin:1,gainMax:1,crete:0};
  // Filtres infrasoniques du même modèle que les biquads ci-dessus (formule RBJ, Q = 1/√2).
  const w=2*Math.PI*12/sr,cs=Math.cos(w),al=Math.sin(w)/(2*0.70710678),a0=1+al;
  this.hpc=[(1+cs)/2/a0,-(1+cs)/a0,(1+cs)/2/a0,-2*cs/a0,(1-al)/a0];
  this.ric=this._riaaInvCoef();
  this.hp.forEach(q=>q.set(this.hpc));this.ri.forEach(q=>q.set(this.ric));
  this.hpcSet=0;this.ricSet=0;
  this.set({preset:0});
 }
 // Coefficients de RIAA PLAYBACK (pôles/zéros de SoX/torchaudio) puis inversion : H_inv = D_playback / N_playback,
 // normalisée à 0 dB à 1 kHz. 44,1 / 48 / 88,2 / 96 kHz ; autre taux : on retombe sur les coeffs 48 kHz.
 _riaaInvCoef(){
  const T={44100:[[-0.2014898,0.9233820],[0.7083149,0.9924091]],48000:[[-0.1766069,0.9321590],[0.7396325,0.9931330]],
    88200:[[-0.1168735,0.9648312],[0.8590646,0.9964002]],96000:[[-0.1141486,0.9676817],[0.8699137,0.9966946]]};
  const sr=T[this.sr]?this.sr:48000,z=T[sr][0],p=T[sr][1];
  const b1=-(z[0]+z[1]),b2=z[0]*z[1],a1=-(p[0]+p[1]),a2=p[0]*p[1];
  const w=2*Math.PI*1000/sr,zr=Math.cos(w),zi=Math.sin(w),z2r=Math.cos(2*w),z2i=Math.sin(2*w);
  // |1 + a1 z^-1 + a2 z^-2| et |1 + b1 z^-1 + b2 z^-2| à 1 kHz
  const nr=1+a1*zr+a2*z2r,ni=-(a1*zi+a2*z2i),dr=1+b1*zr+b2*z2r,di=-(b1*zi+b2*z2i);
  const g=Math.sqrt((nr*nr+ni*ni)/(dr*dr+di*di));
  return [1/g,a1/g,a2/g,b1,b2];
 }
 set(o){
  if(!o)return;
  if(o.preset!=null){
   const p=Math.max(0,Math.min(3,o.preset|0));this.preset=p;this.on=p?1:0;
   const CL=[0,.35,.55,.80],DY=[0,.30,.45,.65];this.clicks=CL[p];this.dyn=DY[p];this.rumble=p?1:0;
  }
  if(o.on!=null)this.on=o.on?1:0;
  if(o.rumble!=null)this.rumble=o.rumble?1:0;
  if(o.clicks!=null)this.clicks=Math.max(0,Math.min(1,+o.clicks||0));
  if(o.dyn!=null)this.dyn=Math.max(0,Math.min(1,+o.dyn||0));
  if(o.riaa!=null)this.riaa=o.riaa?1:0;
  if(this.hp&&!this.hpcSet){this.hp.forEach(q=>q.set(this.hpc));this.hpcSet=1;}
  if(this.ri&&!this.ricSet){this.ri.forEach(q=>q.set(this.ric));this.ricSet=1;}
 }
 reset(){
  this.hp.forEach(q=>q.reset());this.ri.forEach(q=>q.reset());
  this.dcEnv[0]=this.dcEnv[1]=0;this.dys.ef=this.dys.es=0;this.debug.clics=0;this.debug.gainMin=1;this.debug.gainMax=1;this.debug.crete=0;
 }
 // Appelée une fois par bloc, après le calcul des échantillons de cette platine. Modifie oL/oR sur place.
 process(oL,oR,n){
  if(!this.on)return;
  const sr=this.sr;
  // 1. infrason / DC
  if(this.rumble){for(let i=0;i<n;i++){oL[i]=this.hp[0].run(oL[i]);oR[i]=this.hp[1].run(oR[i]);}}
  // 2. RIAA inverse (option phono brut), avec 6 dB de marge
  if(this.riaa){const h=Math.pow(10,-6/20);for(let i=0;i<n;i++){oL[i]=this.ri[0].run(oL[i])*h;oR[i]=this.ri[1].run(oR[i])*h;}}
  // 3. déclicheur : médiane de 3 avec confirmation par les deux voisins, échantillons de bord non modifiés
  if(this.clicks>0){
   const amt=this.clicks,ek=1-Math.exp(-1/(sr*.02));
   for(let c=0;c<2;c++){
    const A=c?oR:oL;let e=this.dcEnv[c];
    for(let i=1;i<n-1;i++){
     const pr=A[i-1],cu=A[i],ne=A[i+1];
     const md=Math.max(Math.min(pr,cu),Math.min(Math.max(pr,cu),ne));   // médiane de pr, cu, ne
     const dev=cu-md,span=ne-pr;
     const thr=Math.max(.02,5*e);
     if(Math.abs(dev)>thr&&Math.abs(span)<Math.abs(dev)*.8){A[i]=cu+amt*(md-cu);e+=(Math.abs(A[i]-(pr+ne)*.5)-e)*ek;if(c===0||c===1)this.debug.clics++;}
     else e+=(Math.abs(cu-(pr+ne)*.5)-e)*ek;
    }
    this.dcEnv[c]=e;
   }
  }
  // 4. dynamique : expandeur doux (sous -26 dBFS) + accent de transitoire (enveloppes rapide/lente liées)
  if(this.dyn>0){
   const amt=this.dyn,af=Math.exp(-1/(sr*.0008)),rf=Math.exp(-1/(sr*.03)),as=Math.exp(-1/(sr*.02)),rs=Math.exp(-1/(sr*.25));
   const T=.05, gmin=Math.min(1.6,1+.45*amt);let ef=this.dys.ef,es=this.dys.es;
   for(let i=0;i<n;i++){
    const l=oL[i],r=oR[i],pk=Math.max(Math.abs(l),Math.abs(r));
    ef=pk>ef?af*ef+(1-af)*pk:rf*ef+(1-rf)*pk;
    es=pk>es?as*es+(1-as)*pk:rs*es+(1-rs)*pk;
    let g=1;
    if(es<T){g=Math.pow(Math.max(0,es)/T,amt*.8);if(g<.2)g=.2;}
    if(amt>0&&es>1e-7){const ratio=ef/(es+1e-9);if(ratio>1.02)g*=Math.min(gmin,Math.pow(Math.min(4,ratio),amt*.35));}
    oL[i]=l*g;oR[i]=r*g;
    if(g<this.debug.gainMin)this.debug.gainMin=g;if(g>this.debug.gainMax)this.debug.gainMax=g;
   }
   this.dys.ef=ef;this.dys.es=es;
  }
  // 5. sécurité anti-crément : écrêtage doux asymptotique au-delà de 0,98 (jamais de hard clip)
  const c=.97,w=.025;
  for(let i=0;i<n;i++){let a=oL[i],b=oR[i];if(a!==a)a=0;if(b!==b)b=0;if(a>c)a=c+w*Math.tanh((a-c)/w);else if(a<-c)a=-c-w*Math.tanh((-a-c)/w);if(b>c)b=c+w*Math.tanh((b-c)/w);else if(b<-c)b=-c-w*Math.tanh((-b-c)/w);oL[i]=a;oR[i]=b;if(Math.abs(a)>this.debug.crete)this.debug.crete=Math.abs(a);if(Math.abs(b)>this.debug.crete)this.debug.crete=Math.abs(b);}
 }
}
