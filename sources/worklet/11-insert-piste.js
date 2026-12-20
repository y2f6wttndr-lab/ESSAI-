/* ================ INSERT DE PISTE : EQ 3 bandes → filtre + LFO → grain (échantillonnage, bits) → drive → compresseur → sortie ================
 * Réglages 0..1 (ou −1..1) envoyés par le moteur : lo mid mf hi · flt res lfr lfd · sr bits · drv · cmp crel · out.
 * Tout réglage au neutre est contourné (aucun calcul). Aucune anticipation : latence nulle. */
const LFDIV=[1,2,4,8,16,32,64];
class TBIns extends AudioWorkletProcessor{
 constructor(o){super();const op=o.processorOptions||{};this.p=Object.assign({lo:0,mid:0,mf:.5,hi:0,flt:0,res:.25,lfr:.5,lfd:0,bits:0,sr:0,drv:0,cmp:0,crel:.35,out:.5},op.p||{});
  this.bpm=op.bpm||120;this.t0=op.t0||0;this.eq=null;this.sig='';this.z=new Float64Array(12);this.f=[new SVF(),new SVF()];this.hp=0;this.hv=[0,0];this.e=0;this.og=1;
  this.eqd=true;this.port.onmessage=(e)=>{const m=e.data;if(m.y=='p'){this.p[m.k]=m.v;this.eqd=true;}else if(m.y=='P'){Object.assign(this.p,m.p);this.eqd=true;}else if(m.y=='clk'){this.bpm=m.bpm;if(m.t0!=null)this.t0=m.t0;}else if(m.y=='sleep'){this.sleep=!!m.v;}};}
 process(ins,outs){if(this.sleep){const O=outs[0];if(O){O[0].fill(0);if(O[1])O[1].fill(0);}return true;}const I=ins[0],O=outs[0],oL=O[0],oR=O[1]||O[0],n=oL.length,p=this.p;
  const iL=I&&I[0]?I[0]:null,iR=I&&I[1]?I[1]:iL;
  if(!iL){oL.fill(0);if(O[1])oR.fill(0);return true;}
  for(let i=0;i<n;i++){oL[i]=iL[i];oR[i]=iR[i];}
  // EQ
  if(this.eqd){this.eqd=false;this.eqOn=Math.abs(p.lo)>.004||Math.abs(p.mid)>.004||Math.abs(p.hi)>.004;this.eq=[bqc(0,150,.7,p.lo*18),bqc(1,200*Math.pow(25,p.mf),.9,p.mid*18),bqc(2,5000,.7,p.hi*18)];}
  if(this.eqOn){const z=this.z;for(let b=0;b<3;b++){const c=this.eq[b],b0=c[0],b1=c[1],b2=c[2],a1=c[3],a2=c[4];
   for(let ch=0;ch<2;ch++){const X=ch?oR:oL,o=b*4+ch*2;let z1=z[o],z2=z[o+1];for(let i=0;i<n;i++){const x=X[i],y=b0*x+z1;z1=b1*x-a1*y+z2;z2=b2*x-a2*y;X[i]=y;}z[o]=z1;z[o+1]=z2;}}}
  // filtre (négatif = passe-bas, positif = passe-haut) + LFO calé sur le tempo
  if(Math.abs(p.flt)>.01){const d=p.flt,base=d<0?20000*Math.pow(60/20000,-d):20*Math.pow(8000/20,d),hp=d>0,q=.7+p.res*11;
   const per=LFDIV[Math.max(0,Math.min(6,Math.round(p.lfr*6)))]*15/this.bpm;
   for(let i0=0;i0<n;i0+=16){let f=base;
    if(Math.abs(p.lfd)>.01){const t=currentTime+i0/SR-this.t0,ph=t/per;f*=Math.pow(2,p.lfd*3*Math.sin(2*Math.PI*(ph-Math.floor(ph))));}
    this.f[0].set(f,q);this.f[1].set(f,q);const e=Math.min(n,i0+16);
    for(let ch=0;ch<2;ch++){const X=ch?oR:oL,F=this.f[ch];for(let i=i0;i<e;i++){F.run(X[i]);X[i]=hp?F.hp:F.lp;}}}}
  // grain : échantillonnage (sr) puis bits
  if(p.sr>.01||p.bits>.01){const R=p.sr>.01?SR*Math.pow(800/SR,p.sr):SR,st=R/SR,q=p.bits>.01?Math.pow(2,23-21*p.bits):0;
   for(let i=0;i<n;i++){this.hp+=st;if(this.hp>=1){this.hp-=Math.floor(this.hp);this.hv[0]=oL[i];this.hv[1]=oR[i];}
    let a=this.hv[0],b=this.hv[1];if(q){a=Math.round(a*q)/q;b=Math.round(b*q)/q;}oL[i]=a;oR[i]=b;}}
  // drive
  if(p.drv>.01){const g=Math.pow(10,p.drv*36/20),k=1/Math.sqrt(g);for(let i=0;i<n;i++){oL[i]=Math.tanh(oL[i]*g)*k;oR[i]=Math.tanh(oR[i]*g)*k;}}
  // compresseur (attaque 3 ms, relâche 20–800 ms, rattrapage automatique)
  if(p.cmp>.01){const th=-p.cmp*36,ra=1+p.cmp*7,at=Math.exp(-1/(.003*SR)),rl=Math.exp(-1/((.02+p.crel*.78)*SR)),mk=Math.pow(10,-th*(1-1/ra)*.5/20);let e=this.e;
   for(let i=0;i<n;i++){const x=Math.max(Math.abs(oL[i]),Math.abs(oR[i])),xd=sdb(x),t=xd>th?(xd-th)*(1-1/ra):0;e=t>e?at*e+(1-at)*t:rl*e+(1-rl)*t;const g=Math.pow(10,-e/20)*mk;oL[i]=sc(oL[i]*g);oR[i]=sc(oR[i]*g);}this.e=e;}
  // sortie
  const tg=Math.pow(10,(p.out-.5)*36/20);if(Math.abs(tg-1)>1e-4||Math.abs(this.og-1)>1e-4){const g0=this.og;for(let i=0;i<n;i++){const g=g0+(tg-g0)*i/n;oL[i]*=g;oR[i]*=g;}this.og=tg;}
  for(let i=0;i<n;i++){if(oL[i]!==oL[i]||oR[i]!==oR[i]){oL.fill(0);oR.fill(0);this.z.fill(0);this.f[0].a=this.f[0].b=this.f[1].a=this.f[1].b=0;this.hp=0;this.hv[0]=this.hv[1]=0;this.e=0;break;}}
  return true;}}
registerProcessor('tb-ins',TBIns);
