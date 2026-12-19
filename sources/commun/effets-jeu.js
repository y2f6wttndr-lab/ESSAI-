/* ================ EFFETS DE JEU : 16 effets en série sur le bus des effets de jeu (pistes envoyées, voir le moteur) ================
 * Page STRAWBERRY : 0 CRUSH · 1 PITCH · 2 REVERB · 3 STUTTER · 4 FILTER · 5 REVERSE · 6 DIRTY · 7 COMPRESSOR
 * Page VANILLA    : 8 COMB · 9 RING · 10 CUTTER · 11 TALKBOX · 12 VIBROFLANGE · 13 DUB · 14 TEMPO DELAY · 15 GATE
 * Chaque effet a un réglage x (0..1, position du doigt) et une quantité qui monte ou descend en 8 ms (pas de clic).
 * Les réglages continus sont lissés (≈20 ms) : glisser le doigt ne fait plus craquer (filtre, pitch, ring, talkbox…).
 * STUTTER, CUTTER, TEMPO DELAY et DUB suivent le tempo (et la grille du séquenceur pendant la lecture).
 * REVERB (réseau de 8 lignes à rétroaction, diffusion d'entrée, amortissement), DUB et TEMPO DELAY gardent leur queue.
 * GATE : vrai gate à seuil (x = seuil de −54 à −8 dB, hystérésis 6 dB, attaque 0,3 ms, maintien 25 ms, relâche 160 → 40 ms).
 * Un effet arrêté ne calcule rien (sauf l'historique de STUTTER/REVERSE et les queues). L'ordre de traitement va de 0 à 15.
 * Jeu « humain » (réglages communs, message cfg) : MIX = dosage sec/mouillé de tous les effets ; DOUCEUR = durée d'entrée (8 → 260 ms)
 * et de sortie (×1,6), en courbe douce ; HUMAIN = glissé du doigt plus long, légère dérive des effets continus, bords adoucis,
 * répétitions du STUTTER qui s'estompent, CUTTER qui respire (durée et profondeur variables) ; GROOVE = la grille suit le shuffle du séquenceur. */
const VOW=[[730,1090,2440],[530,1840,2480],[270,2290,3010],[570,840,2410],[300,870,2240]];
// V4 : équilibrage des cinq voyelles (facteurs mesurés par l'audit effets, à valider à l'écoute)
const TKNORM=[1.785,1.461,.391,1.427,.544];
const PFXCONT=[1,1,1,0,1,0,1,1,1,1,0,1,1,0,0,1,1,1],PFXTAIL=[0,0,1,0,0,0,0,0,0,0,0,0,0,1,1,0,0,0];
const LN2=Math.log(2),lch=(u)=>{const a=u<0?-u:u;return a+Math.log1p(Math.exp(-2*a))-LN2;};   // primitive de tanh (anti-repliement)
// réverb : réseau de 8 lignes (matrice de Householder), 4 passe-tout de diffusion, amortissement par ligne
class FDN{constructor(){const s=SR/44100,L=[1031,1327,1523,1801,2069,2297,2503,2777],AP=[142,107,379,277];
  this.d=L.map((l)=>new Float32Array(Math.round(l*s)));this.i=new Int32Array(8);this.lp=new Float32Array(8);this.g=new Float32Array(8);this.y=new Float32Array(8);
  this.ap=AP.map((l)=>({b:new Float32Array(Math.round(l*s)),i:0}));this.rt=-1;this.dc=.5;this.ol=0;this.or=0;}
 set(rt,dc){if(Math.abs(rt-this.rt)>1e-3){this.rt=rt;for(let j=0;j<8;j++)this.g[j]=Math.pow(10,-3*this.d[j].length/(rt*SR));}this.dc=dc;}
 run(x){for(let k=0;k<4;k++){const a=this.ap[k],b=a.b[a.i],y=b-.7*x;a.b[a.i]=x+.7*y;a.i=a.i+1>=a.b.length?0:a.i+1;x=y;}
  const y=this.y,dc=this.dc;let s=0;
  for(let j=0;j<8;j++){const D=this.d[j],v=D[this.i[j]];this.lp[j]+=(v-this.lp[j])*dc;const w=this.lp[j]*this.g[j];y[j]=w;s+=w;}
  s*=.25;
  for(let j=0;j<8;j++){const D=this.d[j];D[this.i[j]]=y[j]-s+x*(j&1?-.35:.35);this.i[j]=this.i[j]+1>=D.length?0:this.i[j]+1;}
  this.ol=(y[0]+y[1]-y[2]-y[3]+y[4]+y[5]-y[6]-y[7])*.42;this.or=(y[0]-y[1]+y[2]-y[3]-y[4]+y[5]-y[6]+y[7])*.42;}
  // [stabilité] réinitialisation SANS allocation (un incident dans le fil audio ne doit rien construire)
  clear(){for(const d of this.d)d.fill(0);this.i.fill(0);this.lp.fill(0);this.g.fill(0);this.y.fill(0);for(const a of this.ap){a.b.fill(0);a.i=0;}this.ol=0;this.or=0;}}
const PX_ST=[8,4,2,1,.5,.25],PX_RL=[4,2,1,.5,.25],PX_CUT=[16,8,4,2,1,.5,.25],PX_TKG=[1,.65,.4],PX_DUB=[.5,.75,1,1.5,2],PX_TD=[.25,.5,.75,1,1.5,2],PX_SL=[.25,.125,.0625,.03125,.015625],PX_REV=[16,8,4,2,1];
// T2 : temps de lissage du réglage par effet (PITCH, GATE, CUTTER, COMPRESSEUR plus réactifs ; REVERB, DUB plus lents)
const PFXTAU=[20,20,60,20,20,20,20,4,20,20,4,20,20,60,20,4,20,20];
// T3 : trims provisoires (dB) par effet — exemples du plan + valeurs calibrées par l'audit.
const T3TRIM=[2,0,-2,.2,0,2,1.5,2,3,1,2,0,1,.3,-1,-.5,2,0];
const T3LIN=T3TRIM.map((v)=>Math.pow(10,v/20));
class TBPfx extends AudioWorkletProcessor{
  constructor(o){super();const op=(o&&o.processorOptions)||{};this.on=new Float32Array(18);this.x=new Float32Array(18).fill(.5);this.xs=new Float32Array(18).fill(.5);this.a=new Float32Array(18);this.live=new Float32Array(18);this.qz=new Float32Array(18);this.tg=new Float32Array(18).fill(1);
  this.bpm=op.bpm||120;this.t0=op.t0||0;this.run=op.run|0;this.n=0;this.da=1/(.008*SR);
   this.cf={mix:.8,att:.35,hum:.5,sw:1,shuf:0};if(op.cf)Object.assign(this.cf,op.cf);this.dr=new Float32Array(18);this.drv=new Float32Array(18);this.ct=0;
   if(op.on)for(let k=0;k<18;k++){this.on[k]=op.on[k]?1:0;this.a[k]=this.on[k];}if(op.x)for(let k=0;k<18;k++)if(op.x[k]!=null)this.x[k]=this.xs[k]=op.x[k];
  const H=1<<18;this.H=H;this.sh=[new Float32Array(H),new Float32Array(H)];this.sh2=[new Float32Array(H),new Float32Array(H)];this.rh=[new Float32Array(H),new Float32Array(H)];
  this.cr={ph:0,l:0,r:0,lpL:0,lpR:0,d:0x1234567};this.ps=[new Dly(8192),new Dly(8192)];this.pp=0;
  this.fdn=new FDN();this.pre=new Dly(4096);
  this.st={s0:0,L:1,k:-1,a:0,fr:Math.max(64,Math.round(.008*SR)),f:new Float32Array(256),p:new Float64Array(256),fa:0,fn:0,fi:0,filled:0,ck:-1};this.rl={s0:0,L:1,k:-1,a:0};this.rs={s0:0,L:1};this.fl=[new SVF(),new SVF()];this.fl2=[new SVF(),new SVF()];this.dy={e:0,t:1};this.cb=[new Dly(2048),new Dly(2048)];this.rg=0;this.cg=1;
  this.dir={u:[0,0],t:[0,0]};this.gt={env:0,o:0,h:0,g:1};this.sl={k:-1,on:0,L:0,s0:0,a:0};this.cu={k:-1,t:0};this.dq=[{x1:0,x2:0,y1:0,y2:0},{x1:0,x2:0,y1:0,y2:0}];
  this.tk=[[new SVF(),new SVF(),new SVF()],[new SVF(),new SVF(),new SVF()]];this.tkb=new SVF();this.tkn=0x2468ace1;this.vf=[new Dly(2048),new Dly(2048)];this.vph=0;this.vfb=[0,0];
  this.db=[new Dly(1<<17),new Dly(1<<17)];this.dt=0;this.dlp=[0,0];this.dhp=[0,0];this.tdl=[new Dly(1<<17),new Dly(1<<17)];this.tdt=0;this.wt=0;this.tlp=[0,0];this.thp=[0,0];
  this._gapLast=-1;this._gapCount=0;this._gapBlocks=0;
  this.port.onmessage=(e)=>{const m=e.data;
   if(m.y=='fx'){if(m.x!=null)this.x[m.k]=m.x;if(m.on!=null){const was=this.on[m.k];this.on[m.k]=m.on?1:0;if(m.on&&!was)this.engage(m.k);}}
   else if(m.y=='clk'){this.bpm=m.bpm;this.t0=m.t0;this.run=m.run|0;if(m.shuf!=null)this.cf.shuf=m.shuf;}
   else if(m.y=='cfg')Object.assign(this.cf,m.cf);
   else if(m.y=='kill')this.on.fill(0);};}
 // position sur la grille (en doubles croches) d'un échantillon absolu ; avec GROOVE, la grille suit le shuffle du séquenceur
 // (les doubles croches impaires arrivent en retard de shuffle × ½ pas, comme les notes)
 g16(s){const p=(currentTime+(s-this.n)/SR-this.t0)*this.bpm/15,w=this.cf.sw?this.cf.shuf*.5:0;if(w<=0)return p;
  const m=Math.floor(p/2)*2,f=p-m,c=1+w;return m+(f<c?f/c:1+(f-c)/(1-w));}
 // hasard reproductible pour un numéro (cycle, répétition) : −1..1
 hz(k){const x=Math.sin(k*12.9898+78.233)*43758.5453;return(x-Math.floor(x))*2-1;}
 // une queue s'arrête après un silence plus long que son plus grand retard (sinon on la couperait entre deux échos)
 quiet(k,tg,a,q,n,lim){if(tg===0&&a===0&&q){this.qz[k]+=n;if(this.qz[k]>lim)this.live[k]=0;}else this.qz[k]=0;}
 // un effet qui démarre part de la position du doigt (pas de balayage depuis l'ancienne valeur)
  engage(k){if(!this.run)this.t0=currentTime;if(this.a[k]===0){this.xs[k]=this.x[k];
   if(k==3){this.st.k=-1;this.st.ck=-1;this.st.a=0;}if(k==16){this.rl.k=-1;this.rl.a=0;}if(k==17){this.sl.on=0;this.sl.a=0;}if(k==5)this.rs.s0=-1;if(k==10)this.cu.k=-1;if(k==15){this.gt.o=0;this.gt.g=1;this.gt.env=0;}}}
 process(ins,outs){const I=ins[0],O=outs[0],L=O[0],R=O[1]||O[0],n=L.length,H=this.H,M=H-1;
  if(this._gapLast>=0){const dt=currentTime-this._gapLast;if(dt>n/SR*1.5)this._gapCount++;}
  this._gapLast=currentTime;this._gapBlocks++;
  if((this._gapBlocks&127)===0)this.port.postMessage({y:'gap',gaps:this._gapCount,blocks:this._gapBlocks});
  const iL=I&&I[0]?I[0]:null,iR=I&&I[1]?I[1]:iL;
  if(iL)for(let i=0;i<n;i++){L[i]=iL[i];R[i]=iR[i];}else{L.fill(0);if(O[1])R.fill(0);}
  // V8 : enveloppe pré-effets pour le GATE (la réverbération ou le souffle ajoutés en amont ne le déclenchent plus)
  if(!this.gdry||this.gdry.length<n)this.gdry=new Float32Array(n);
  for(let i=0;i<n;i++){const l=iL?(iL[i]<0?-iL[i]:iL[i]):0,r=iR?(iR[i]<0?-iR[i]:iR[i]):0;this.gdry[i]=l>r?l:r;}
  if(!this.A||this.A.length<n)this.A=new Float32Array(n);const A=this.A,s0=this.n,cf=this.cf,hum=cf.hum,mix=cf.mix;let any=false;
  const ktr=1-Math.exp(-n/(.1*SR));
  for(let kk=0;kk<18;kk++){const c=this.on[kk]?1+(T3LIN[kk]-1)*mix:1;this.tg[kk]+=(c-this.tg[kk])*ktr;}
  const ta=.008+cf.att*.25,du=1/(ta*SR),dd=1/(ta*1.6*SR);
  // dérive lente des réglages continus (HUMAIN) : marche au hasard filtrée, ±1,5 % au plus
  this.ct+=n;const dc=1-Math.exp(-n/(.6*SR));
  for(let k=0;k<18;k++){
   const aAvant=this.a[k];let a=aAvant;const tg=this.on[k],tail=PFXTAIL[k];
   // arrêté et sans queue : aucun calcul (STUTTER et REVERSE gardent leur historique)
   if(a===0&&tg===0&&k!=3&&k!=5&&!(tail&&this.live[k]>0))continue;
   for(let i=0;i<n;i++){a+=a<tg?Math.min(du,tg-a):-Math.min(dd,a-tg);const sm=a*a*(3-2*a);A[i]=(sm>=1?1:Math.pow(sm,.6))*mix;}this.a[k]=a;
   if(tail){if(tg>0||a>0){this.live[k]=SR*12;this.qz[k]=0;}else this.live[k]-=n;}
   const x=this.x[k];let xs=x;if(PFXCONT[k]){xs=this.xs[k]+(x-this.xs[k])*(1-Math.exp(-n/(((PFXTAU[k]||20)/1000+hum*.05)*SR)));this.xs[k]=xs;
    if(hum>0&&k!==7&&k!==15){this.drv[k]+=(Math.random()*2-1-this.drv[k])*dc;this.dr[k]+=(this.drv[k]-this.dr[k])*dc;xs=Math.max(0,Math.min(1,xs+this.dr[k]*.015*hum));}}else this.xs[k]=x;
   any=true;const tr3=this.tg[k];
   switch(k){
    case 0:{// CRUSH : glisser vers le haut = moins d'échantillons et de bits
     const rate=16000*Math.pow(500/16000,xs),st=rate/SR,q=Math.pow(2,11-8*Math.pow(xs,1.4)),c=this.cr;
     const fc=Math.min(rate*.225,16000),aa=1-Math.exp(-2*Math.PI*fc/SR);
     for(let i=0;i<n;i++){const w=A[i];c.lpL+=(L[i]-c.lpL)*aa;c.lpR+=(R[i]-c.lpR)*aa;c.ph+=st;
      if(c.ph>=1){c.ph-=Math.floor(c.ph);c.d=(Math.imul(c.d,1664525)+1013904223)>>>0;const d1=c.d/4294967296;c.d=(Math.imul(c.d,1664525)+1013904223)>>>0;const d2=c.d/4294967296;c.l=Math.round(c.lpL*q+(d1+d2-1))/q;
       c.d=(Math.imul(c.d,1664525)+1013904223)>>>0;const d3=c.d/4294967296;c.d=(Math.imul(c.d,1664525)+1013904223)>>>0;const d4=c.d/4294967296;c.r=Math.round(c.lpR*q+(d3+d4-1))/q;}
      L[i]+=(c.l*tr3-L[i])*w;R[i]+=(c.r*tr3-R[i])*w;}break;}
    case 1:{// PITCH : milieu = 0, haut = jusqu'à +12, bas = jusqu'à −12 demi-tons (deux têtes de lecture fondues)
     const d=(xs-.5)*2,st2=Math.abs(d)<.04?0:Math.sign(d)*(Math.abs(d)-.04)/.96*12,r=Math.pow(2,st2/12),W=Math.max(.03,Math.min(.12,(.03+.09/Math.max(.25,Math.abs(st2)))))*SR,sp=(1-r)/W;
     for(let i=0;i<n;i++){const w=A[i];for(let ch=0;ch<2;ch++){const X=ch?R:L,D=this.ps[ch];D.put(X[i]);}
      this.pp+=sp;this.pp-=Math.floor(this.pp);const p1=this.pp,p2=(p1+.5)%1,g1=Math.sin(Math.PI*p1),g2=Math.sin(Math.PI*p2),G1=g1*g1,G2=g2*g2;
      for(let ch=0;ch<2;ch++){const X=ch?R:L,D=this.ps[ch],y=D.getCubic(p1*W+1)*G1+D.getCubic(p2*W+1)*G2;X[i]+=(y*tr3-X[i])*w;}}break;}
    case 2:{// REVERB : glisser vers le haut = plus grande et plus longue (0,7 → 8 s), plus sombre ; la queue continue après le relâché
     const F=this.fdn,P=this.pre,pd=Math.round((.010+.02*xs)*SR);F.set(.7*Math.pow(12,xs),.62-.3*xs);let e=0;
     for(let i=0;i<n;i++){P.put((L[i]+R[i])*.5*A[i]);F.run(P.b[(P.w-1-pd)&P.m]);L[i]+=F.ol*tr3;R[i]+=F.or*tr3;e+=(F.ol<0?-F.ol:F.ol)+(F.or<0?-F.or:F.or);}
     this.quiet(k,tg,a,e<2e-5*n,n,.35*SR);break;}
    case 3:{// STUTTER : répète la dernière tranche calée sur la grille (½ mesure → 1/64)
     const T=this.sh,S=this.st;
     for(let i=0;i<n;i++){const l=L[i],r=R[i],ix=(s0+i)&M;T[0][ix]=l;T[1][ix]=r;S.fa+=(l*l+r*r)*.5;S.fn++;
      if(S.fn>=S.fr){S.fi=(S.fi+1)&255;S.f[S.fi]=Math.sqrt(S.fa/S.fn);S.p[S.fi]=s0+i+1;if(S.filled<256)S.filled++;S.fa=0;S.fn=0;}}
     if(a===0&&tg===0)break;
     const LEN=PX_ST,idx=Math.min(5,Math.floor(x*6)),len=LEN[idx],Ls=Math.max(32,Math.min(H>>1,Math.round(len*15/this.bpm*SR)));
     // nouvelle longueur : prise au début (ou à la fin de la répétition en cours), pas au milieu d'une tranche → pas de saccade
     const fresh=S.k<0||!(tg>0&&a>0);
     if((S.k!==idx||S.L!==Ls)&&(fresh||((s0-S.s0)%S.L)<n||(s0-S.s0)<S.L)){const g=this.g16(s0),start=Math.floor(g/len)*len,ss=s0-Math.round((g-start)*15/this.bpm*SR);S.s0=Math.max(s0-H+Ls+n,ss);S.L=Ls;S.k=idx;S.a=0;}
     // S4 : quand la tranche serait répétée, si son RMS est >6 dB sous le dernier pic, on la recale
     // sur la fin de ce pic (enveloppe glissante de 8 ms tenue par la boucle d'enregistrement).
     if(tg>0&&a>0){const b=S.s0+S.L;if(b>=s0&&b<s0+n&&S.ck!==S.s0){S.ck=S.s0;let cand=0,cn=0,mx=0;
       for(let q=0;q<S.filled;q++){const j=(S.fi-q)&255,pos=S.p[j],rr=S.f[j];if(pos<=b){if(pos>S.s0){cand+=rr*rr;cn++;}if(rr>mx)mx=rr;}}
       if(cn&&mx>1e-4&&Math.sqrt(cand/cn)<mx*.5){let found=0;for(let q=0;q<S.filled;q++){const j=(S.fi-q)&255,pos=S.p[j],rr=S.f[j];if(pos<=b&&rr>=mx*.5){found=pos;break;}}
        if(found>0){S.s0=Math.max(s0-H+Ls+n,found-Ls);S.a=0;}}}}
     const F=Math.min(240+Math.round(hum*600),S.L>>2),dk=1-hum*.1,da5=1/(.005*SR);
     for(let i=0;i<n;i++){const s=s0+i,wa=A[i];if(s<S.s0+S.L)continue;if(S.a<1){S.a+=da5;if(S.a>1)S.a=1;}const w=wa*S.a;const d=s-S.s0,rep=Math.floor(d/S.L),off=d-rep*S.L,src=S.s0+off;let g=1;if(off<F)g=off/F;else if(off>S.L-F)g=(S.L-off)/F;
      g*=Math.max(.45,Math.pow(dk,rep));const y0=T[0][src&M]*g,y1=T[1][src&M]*g;L[i]+=(y0*tr3-L[i])*w;R[i]+=(y1*tr3-R[i])*w;}break;}
    case 4:{// FILTER : milieu = neutre, haut = passe-haut, bas = passe-bas (4 pôles, résonance sur le 2e étage)
     const d=(xs-.5)*2,m=Math.abs(d)<.04?0:(Math.abs(d)-.04)/.96,hp=d>0,f=hp?Math.min(18000,30*Math.pow(600,m)):20000*Math.pow(400/20000,m),q=Math.min(3,.9+m*2.6),mm=Math.min(1,m*25);
     for(let ch=0;ch<2;ch++){this.fl[ch].set(f,.6);this.fl2[ch].set(f,q);}
     for(let i=0;i<n;i++){const w=A[i]*mm;for(let ch=0;ch<2;ch++){const X=ch?R:L,F1=this.fl[ch],F2=this.fl2[ch];F1.run(X[i]);F2.run(hp?F1.hp:F1.lp);const y=sc(hp?F2.hp:F2.lp);X[i]+=(y*tr3-X[i])*w;}}break;}
    case 5:{// REVERSE : tranche inversée calée sur la grille, de 1 mesure (x=0) à 1/16 (x=1)
     const T=this.rh;for(let i=0;i<n;i++){T[0][(s0+i)&M]=L[i];T[1][(s0+i)&M]=R[i];}
     if(a===0&&tg===0)break;
     const idx=Math.min(4,Math.floor(x*5)),len=PX_REV[idx],Ls=Math.max(64,Math.min(H>>1,Math.round(len*15/this.bpm*SR))),S=this.rs;
     if(S.s0<0||S.L!==Ls){const g=this.g16(s0),al=Math.floor(g/len)*len,ss=s0-Math.round((g-al)*15/this.bpm*SR);S.s0=Math.max(s0-H+Ls+n,ss);S.L=Ls;}
     for(let i=0;i<n;i++){const s=s0+i;if(s>=S.s0+S.L){S.s0=s;S.L=Ls;}const off=s-S.s0,src=S.s0-1-off,F=Math.min(240+Math.round(hum*900),S.L>>2);let g=1;if(off<F)g=off/F;else if(off>S.L-F)g=(S.L-off)/F;
      const w=A[i];L[i]+=(T[0][src&M]*g*tr3-L[i])*w;R[i]+=(T[1][src&M]*g*tr3-R[i])*w;}break;}
    case 6:{// DIRTY : saturation tanh sans repliement (ADAA), passe-bas puis cloche post-saturation
     const g=1+xs*39,k2=.2+.4/Math.sqrt(g),tc=1-Math.exp(-2*Math.PI*(14000-xs*8000)/SR),D=this.dir,pe=bqc(1,3500,.7,-3*xs);
     for(let i=0;i<n;i++){const w=A[i];for(let ch=0;ch<2;ch++){const X=ch?R:L,u=X[i]*g,u1=D.u[ch],du=u-u1,y=(du<1e-4&&du>-1e-4)?Math.tanh((u+u1)*.5):(lch(u)-lch(u1))/du;
       D.u[ch]=u;D.t[ch]+=(y*k2-D.t[ch])*tc;const Q=this.dq[ch],xin=D.t[ch],yo=pe[0]*xin+pe[1]*Q.x1+pe[2]*Q.x2-pe[3]*Q.y1-pe[4]*Q.y2;
       Q.x2=Q.x1;Q.x1=xin;Q.y2=Q.y1;Q.y1=yo;X[i]+=(yo*tr3-X[i])*w;}}break;}
    case 7:{// COMPRESSOR : écrasé, effet de pompe
     const th=-12-xs*28,ratio=3+xs*9,mk=Math.pow(10,-th*.25/20),at=Math.exp(-1/(.001*SR)),rl=Math.exp(-1/(.12*SR)),trim=this.dy.t,tr=1-Math.exp(-n/(.3*SR));let e=this.dy.e,si=0,so=0;
     for(let i=0;i<n;i++){const v=Math.max(Math.abs(L[i]),Math.abs(R[i])),xd=sdb(v),over=xd-th;let red=0;if(over>=3)red=over;else if(over>-3)red=(over+3)*(over+3)/12;
      const t=red*(1-1/ratio);e=t>e?at*e+(1-at)*t:rl*e+(1-rl)*t;const g=Math.pow(10,-e/20)*mk*trim,w=A[i],a=sc(v*g);si+=v*v;so+=a*a;L[i]+=(sc(L[i]*g)*tr3-L[i])*w;R[i]+=(sc(R[i]*g)*tr3-R[i])*w;}this.dy.e=e;
     const cible=Math.max(.794,Math.min(1.259,Math.sqrt(si/(so+1e-18))));this.dy.t=trim+(cible-trim)*tr;break;}
    case 8:{// COMB : filtre en peigne (glisser vers le haut = retard plus long)
     const D=(.001+xs*.019)*SR,fb=.55+.30*Math.max(0,Math.min(1,(D/SR-.002)/.018)),norm=1/(1+fb*.8);
     for(let i=0;i<n;i++){const w=A[i];for(let ch=0;ch<2;ch++){const X=ch?R:L,B=this.cb[ch],y=X[i]+B.get(D-1)*fb;B.put(y);X[i]+=(y*norm*.7*tr3-X[i])*w;}}break;}
    case 9:{// RING : modulation en anneau (glisser vers le haut = plus rapide)
     const f=30*Math.pow(2000/30,xs),dp=2*Math.PI*f/SR;for(let i=0;i<n;i++){this.rg+=dp;if(this.rg>6.283185307)this.rg-=6.283185307;const m=.65+.35*Math.sin(this.rg),m2=.65+.35*Math.cos(this.rg),w=A[i];L[i]+=(L[i]*m*tr3-L[i])*w;R[i]+=(R[i]*m2*tr3-R[i])*w;}break;}
    case 10:{// CUTTER : coupe en rythme (1 mesure → 1/64)
     const LEN=PX_CUT,k0=Math.min(6,Math.floor(x*7));let cu=this.cu.k;if(cu<0){cu=k0;this.cu.k=cu;this.cu.t=0;}else if(k0!==cu&&this.cu.t>=.03*SR){cu=k0;this.cu.k=cu;this.cu.t=0;}this.cu.t+=n;
     const len=LEN[cu],c=1-Math.exp(-1/((.0015+hum*.012)*SR)),fl=.06+hum*.14;
     for(let i=0;i<n;i++){const g=this.g16(s0+i)/len,cy=Math.floor(g),du=.5+hum*.12*this.hz(cy),o=(g-cy)<du?1:fl*(.5+.5*this.hz(cy+.5));this.cg+=(o-this.cg)*c;const m=1-A[i]+A[i]*this.cg*tr3;L[i]*=m;R[i]*=m;}break;}
    case 11:{// TALKBOX : voyelles a → e → i → o → u, niveaux égalisés, souffle
     const v=xs*4,i0=Math.min(3,Math.floor(v)),fr=v-i0,F=this.tkF||(this.tkF=new Float64Array(3)),G=PX_TKG;for(let j=0;j<3;j++)F[j]=VOW[i0][j]+(VOW[i0+1][j]-VOW[i0][j])*fr;
     const norm=TKNORM[i0]+(TKNORM[i0+1]-TKNORM[i0])*fr,nb=this.tkb;nb.set(1800,.7);let seed=this.tkn;
     for(let ch=0;ch<2;ch++){const T=this.tk[ch];for(let j=0;j<T.length;j++)T[j].set(F[j],7+j*3);}
     for(let i=0;i<n;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const nz=seed/2147483648-1;nb.run(nz);const air=nb.bp*(.06+.08*xs),w=A[i];for(let ch=0;ch<2;ch++){const X=ch?R:L,u=X[i]*1.6;let y=0;for(let j=0;j<3;j++){const f=this.tk[ch][j];f.run(u);y+=f.bp*f.k*G[j];}X[i]+=(((y*5*norm+air)*tr3)-X[i])*w;}}this.tkn=seed;break;}
    case 12:{// VIBROFLANGE : haut = flanger, bas = wobble (vibrato)
     const d=(xs-.5)*2,m=Math.abs(d),fl=d>=0,rate=fl?.12+m*2.2:2+m*7,dp=2*Math.PI*rate/SR,wobD=(.003+m*.012)/(2*Math.PI*rate)*SR,wob0=.003*SR;
     for(let i=0;i<n;i++){this.vph+=dp;if(this.vph>6.283185307)this.vph-=6.283185307;const s=Math.sin(this.vph),w=A[i];
      for(let ch=0;ch<2;ch++){const X=ch?R:L,B=this.vf[ch],sc=ch?Math.cos(this.vph):s;
       if(fl){const dl=(.003+.0025*sc*(.4+m*.6))*SR,y=B.get(dl);B.put(X[i]+y*(.35+m*.4));X[i]+=(((X[i]+y)*.6*tr3)-X[i])*w;}
       else{B.put(X[i]);const dl=wob0+wobD*sc,y=B.get(dl);X[i]+=(y*tr3-X[i])*w;}}}break;}
    case 13:{// DUB : écho à bande calé sur le tempo (glisser vers le haut = plus lent, plus long) ; la queue continue
     const CAP=1<<17,TT=PX_DUB,tgt=Math.min(CAP/1.02-1,TT[Math.min(4,Math.floor(x*5))]*60/this.bpm*SR),fb=.40+.42*Math.pow(xs,1.6),cl=1-Math.exp(-1/(.08*SR)),lpc=1-Math.exp(-2*Math.PI*2600/SR),hpc=1-Math.exp(-2*Math.PI*140/SR);
     if(!this.dt)this.dt=tgt;let e=0;
     const t0=this.wt,t1=t0+n/SR,m0=1+.004*Math.sin(2*Math.PI*.6*t0)+.002*this.hz(Math.floor(t0*20)),m1=1+.004*Math.sin(2*Math.PI*.6*t1)+.002*this.hz(Math.floor(t1*20));
     for(let i=0;i<n;i++){this.dt+=(tgt-this.dt)*cl;const w=A[i],mod=m0+(m1-m0)*(i/n);
      for(let ch=0;ch<2;ch++){const X=ch?R:L,B=this.db[ch],y=B.get(this.dt*mod*(ch?1.013:1));this.dlp[ch]+=(y-this.dlp[ch])*lpc;this.dhp[ch]+=(this.dlp[ch]-this.dhp[ch])*hpc;const z=this.dlp[ch]-this.dhp[ch];
       B.put(Math.tanh((X[i]*w+z*fb)*1.1)/1.1);X[i]+=z*.8*tr3;e+=z<0?-z:z;}}
     this.wt=t1;if(this.wt>1000)this.wt-=1000;
     this.quiet(k,tg,a,e<1e-5*n,n,this.dt*1.05+.1*SR);break;}
    case 14:{// TEMPO DELAY : écho stéréo en ping-pong (glisser vers le haut = écart plus long) ; la queue continue
     const TT=PX_TD,tgt=Math.min(130000,TT[Math.min(5,Math.floor(x*6))]*60/this.bpm*SR),cl=1-Math.exp(-1/(.03*SR)),hpc=1-Math.exp(-2*Math.PI*120/SR),lpc=1-Math.exp(-2*Math.PI*8000/SR);if(!this.tdt)this.tdt=tgt;let e=0;
     for(let i=0;i<n;i++){this.tdt+=(tgt-this.tdt)*cl;const w=A[i],yl=this.tdl[0].get(this.tdt),yr=this.tdl[1].get(this.tdt*1.008);
      this.tlp[0]+=(yl-this.tlp[0])*lpc;this.thp[0]+=(this.tlp[0]-this.thp[0])*hpc;this.tlp[1]+=(yr-this.tlp[1])*lpc;this.thp[1]+=(this.tlp[1]-this.thp[1])*hpc;
      this.tdl[0].put((L[i]+R[i])*.5*w+(this.tlp[1]-this.thp[1])*.35);this.tdl[1].put((this.tlp[0]-this.thp[0])*.35);L[i]+=yl*.75*tr3;R[i]+=yr*.75*tr3;e+=Math.abs(yl)+Math.abs(yr);}
     this.quiet(k,tg,a,e<1e-5*n,n,this.tdt*1.05+.1*SR);break;}
    case 15:{// GATE : seuil de −54 à −6 dB ; ce qui passe dessous est coupé net (queues de réverb, souffle, notes faibles).
     // [GATE] fermeture franche : maintien 12 ms, relâche 18 ms (avant 60 ms, le son traînait et l'effet ne s'entendait pas)
     const thO=Math.pow(10,(-54+xs*48)/20),thC=thO*.5,hold=Math.round(.012*SR),ca=1-Math.exp(-1/(.0003*SR)),cr=1-Math.exp(-1/(.018*SR)),ce=Math.exp(-1/(.003*SR)),Gt=this.gt;
     for(let i=0;i<n;i++){const v=this.gdry[i];Gt.env=v>Gt.env?v:Gt.env*ce;
      if(Gt.env>=thO){Gt.o=1;Gt.h=hold;}else if(Gt.o&&Gt.env<thC){if(--Gt.h<=0)Gt.o=0;}
      const t=Gt.o?1:0;Gt.g+=(t-Gt.g)*(t>Gt.g?ca:cr);
      const m=1-A[i]+A[i]*Gt.g*tr3;L[i]*=m;R[i]*=m;}break;}
    case 16:{// ROLL : répète la dernière tranche (1/4 → 1/64), chaque répétition s'estompe ; relâcher rend le son
     const T=this.sh2;for(let i=0;i<n;i++){T[0][(s0+i)&M]=L[i];T[1][(s0+i)&M]=R[i];}
     if(a===0&&tg===0)break;
     const idx=Math.min(4,Math.floor(x*5)),Ls=Math.max(32,Math.min(H>>1,Math.round(PX_RL[idx]*15/this.bpm*SR))),S=this.rl;
     const fresh=S.k<0||!(tg>0&&a>0);
     if(fresh||S.L!==Ls){S.s0=s0;S.L=Ls;S.k=idx;S.a=0;}
     const F=Math.min(240,S.L>>3),dk=.86,da5=1/(.005*SR);
     for(let i=0;i<n;i++){const s=s0+i,wa=A[i];if(s<S.s0+S.L)continue;if(S.a<1){S.a+=da5;if(S.a>1)S.a=1;}const w=wa*S.a;const d=s-S.s0,rep=Math.floor(d/S.L),off=d-rep*S.L,src=S.s0+off;let g=Math.max(.2,Math.pow(dk,rep));if(off<F)g*=off/F;else if(off>S.L-F)g*=(S.L-off)/F;
       const y0=T[0][src&M]*g,y1=T[1][src&M]*g;L[i]+=(y0*tr3-L[i])*w;R[i]+=(y1*tr3-R[i])*w;}break;}
    case 17:{// SLICE : Beat Slicer — boucle fixe de 8 tranches calées sur la grille (1/4 → 1/64 de temps)
     const T=this.sh;for(let i=0;i<n;i++){T[0][(s0+i)&M]=L[i];T[1][(s0+i)&M]=R[i];}
     if(a===0&&tg===0)break;
     const idx=Math.min(4,Math.floor(x*5)),maxL=Math.floor((H-256)/8),Ls=Math.max(64,Math.min(maxL,Math.round(PX_SL[idx]*60/this.bpm*SR))),cyc=Ls*8,S=this.sl;
     const fresh=tg>0&&!S.on&&aAvant===0;S.on=tg;
     if(fresh||S.L!==Ls){const u=PX_SL[idx]*4,g=this.g16(s0),al=Math.round(g/u)*u,delta=(al-g)*15/this.bpm*SR;
      S.s0=Math.round(s0+delta);S.L=Ls;S.k=idx;S.a=0;}
     const F=Math.min(240,Ls>>4),da5=1/(.005*SR);
     for(let i=0;i<n;i++){const s=s0+i,el=s-S.s0;if(el<0)continue;if(S.a<1){S.a+=da5;if(S.a>1)S.a=1;}const off=((el%cyc)+cyc)%cyc,src=S.s0-cyc+off,inS=off%Ls;let g=1;if(inS<F)g=inS/F;else if(inS>Ls-F)g=(Ls-inS)/F;
      const y0=T[0][src&M]*g,y1=T[1][src&M]*g,w=A[i]*S.a;L[i]+=(y0*tr3-L[i])*w;R[i]+=(y1*tr3-R[i])*w;}break;}
   }
  }
  this.n+=n;
  if(any)for(let i=0;i<n;i++){if(L[i]!==L[i]||R[i]!==R[i]){L.fill(0);R.fill(0);this.fdn.clear();this.pre.clear();this.dlp[0]=this.dlp[1]=0;this.dhp[0]=this.dhp[1]=0;this.gt.env=0;this.cg=1;this.rg=0;break;}
   L[i]=sc(L[i]);R[i]=sc(R[i]);}
  return true;}}
registerProcessor('tb-pfx',TBPfx);
