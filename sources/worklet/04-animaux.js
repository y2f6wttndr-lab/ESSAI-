/* =================================== ANIMAUX (JIANT ANIMAL) =================================== */
const GROUPS=['HOLD','TRILL','1+1','1+2','1+3','2+2','2+4','3+3','3+9','4+4','6+6','8+8','16+16','32+32'];
const GN=GROUPS.map(g=>{const m=g.match(/^(\d+)\+(\d+)$/);return m?[+m[1],+m[2]]:null;});
const tempK=T=>Math.max(.05,(T-2.57)/(22-2.57));  // loi de Dolbear : ≈2,4× plus rapide à 30 °C qu'à 14 °C
function BPn(){return{b0:0,b2:0,a1:0,a2:0,x1:0,x2:0,y1:0,y2:0};}
function bpset(r,f,Q){f=Math.min(Math.max(f,20),SR*.45);const w=TP*f/SR,al=Math.sin(w)/(2*Q),a0=1+al;r.b0=al/a0;r.b2=-al/a0;r.a1=-2*Math.cos(w)/a0;r.a2=(1-al)/a0;}
function bprun(r,x){const y=r.b0*x+r.b2*r.x2-r.a1*r.y1-r.a2*r.y2;r.x2=r.x1;r.x1=x;r.y2=r.y1;r.y1=y;return y;}
function rcOsc(){return{v:.4,o:1,lo:NaN,hi:NaN,Lc:0,Ld:0,kF:NaN,kC:NaN,kc:0,kd:0};}
// oscillateur RC à trigger de Schmitt (40106/4093) : charge et décharge exponentielles entre deux seuils
// [stabilité] mêmes formules ; chaque résultat est gardé tant que ses entrées restent identiques
function rcStep(r,F,cap,lo,hi,extra){if(r.lo!==lo||r.hi!==hi){r.lo=lo;r.hi=hi;r.Lc=Math.log((1-lo)/(1-hi));r.Ld=Math.log(hi/lo);r.kF=NaN;}
 if(r.kF!==F||r.kC!==cap){r.kF=F;r.kC=cap;const d=.08+.84*cap;r.kc=1-Math.exp(-r.Lc*F/(d*SR));r.kd=1-Math.exp(-r.Ld*F/((1-d)*SR));}const kc=r.kc,kd=r.kd;
 if(r.o){r.v+=(1-r.v)*kc+(extra||0);if(r.v>=hi)r.o=0;}else{r.v+=(0-r.v)*kd+(extra||0);if(r.v<=lo)r.o=1;}return r.o;}
const ANIMAL={
 init(V){V.m={cm:{f:rcOsc(),s:rcOsc(),g:rcOsc(),c:rcOsc(),dc:0,lp:0,tn:0},pu:{pc:0,cyc:0,bp:BPn(),dc:0},wh:{x:.001,y:0,cn:0,pn:0},
  wi:{ph:0,dr:0,drt:0,dt2:0,lp:0,lp2:0,dc:0},cc:0,gl:{ph:0,k:0,lx:.4,F1:BPn(),F2:BPn(),amp:1,per:1,lp:0,lsK:NaN,ls:1},ar:{t:0,k:0,tt:0,u:0},nz:0,szK:NaN,szR:1};return V.m;},
 noteOn(V,tr,leg){if(!V.m)ANIMAL.init(V);const a=V.m.ar;if(!leg){a.t=0;a.k=0;a.tt=0;}},
 noteOff(){},
 ctrl(){},
 // rythme d'appel commun (tous les modes sauf CMOS)
 // [stabilité] rend l'enveloppe ; la position dans l'appel est rangée dans a.u (avant : un tableau neuf à chaque échantillon)
 rhythm(V,p,re){const a=V.m.ar,g=p.group|0;a.tt+=1/SR;
  if(g==0){a.u=Math.min(1,a.tt*3);return 1;}
  a.t+=re/SR;if(a.t>=1){a.t-=1;a.k++;}const u=a.t;a.u=u;
  if(g==1)return Math.pow(Math.sin(Math.PI*u),.6);
  const G=GN[g],n=G[0],m=G[1],slot=a.k%(n+m);if(slot>=n)return 0;return u<.8?Math.pow(Math.sin(Math.PI*u/.8),.5):0;},
 hook(p,u,re){const nar=Math.min(1,16/Math.max(.01,re));return st2r(p.sweep*24*Math.exp(-u*5)*nar);},
 one(md,V,tr,f,pr){const p=tr.p,M=V.m;
  switch(md){
  case 0:{// CMOS : oscillateur RC une octave au-dessus de la note, déclenché et balayé par des oscillateurs lents
   const c=M.cm,h=p.hyst,w=.14+.3*Math.abs(h),ce=.5+h*.12,lo=Math.max(.04,ce-w/2),hi=Math.min(.96,ce+w/2);
   const rate=p.rate,gs=rcStep(c.s,rate,p.cap,.33,.66);
   let g3=1;if(p.cgroup>0){const o3=rcStep(c.g,Math.max(.03,rate*.06),.5,.33,.66);g3=o3?1:1-p.cgroup;}
   const fm=p.fm,span=fm/100*5,dir=h<0?-1:1,sw=(c.s.v-.5)/.33;
   c.tn+=.002*(rnd()-c.tn);const touch=1+p.touch*(c.tn*2.5+.05*Math.sin(TP*50*V.vt));
   const F=2*f*Math.pow(2,dir*span*sw*.5)*touch;
   const oc=p.couple>0?rcStep(c.c,F*1.5,.5,.33,.66):0;
   const of=rcStep(c.f,F,.5,lo,hi,p.couple>0?(oc?1:-1)*p.couple*.03:0);
   const gate=fm<30?1:Math.max(0,1-(fm-30)/10),gg=gate*(gs?1:0)+(1-gate);
   let s=(of?1:-1)*gg*g3*pr;c.dc+=.002*(s-c.dc);s-=c.dc;c.lp+=.45*(s-c.lp);return c.lp*.45;}
  case 1:{// PULSE : impulsions dans un résonateur accordé sur la note
   const q=M.pu,re=p.rate*tempK(p.temp),e=ANIMAL.rhythm(V,p,re),u=M.ar.u,fz=f*ANIMAL.hook(p,u,re),k=Math.max(1,Math.round(Math.pow(2,(1-p.click)*6)));
   q.pc+=fz*(1+p.detune*.04*rnd())/SR;let x=0;if(q.pc>=1){q.pc-=1;q.cyc++;if(q.cyc%k==0)x=1+p.detune*rnd()*.6;}
   const Q=1.2+p.q*p.q*60;if((M.cc&15)==0)bpset(q.bp,fz*(1+p.detune*.03),Q);
   const y=bprun(q.bp,x*e*pr),G=(SR/fz)*k*1.3/(1+40/Q);return Math.tanh(y*G);}
  case 2:{// WHSTL : syrinx à oscillateur de Hopf, le son naît au-dessus d'un seuil de pression
   const w=M.wh,re=p.rate*tempK(p.temp),e=ANIMAL.rhythm(V,p,re),u=M.ar.u;w.cn+=.003*(rnd()-w.cn);
   const press=pr*e*(p.press*1.2)+p.chaos*.35*w.cn,mu=(press-.3)*3,fz=f*ANIMAL.hook(p,u,re)*(1+p.chaos*.02*w.cn);
   const r2=w.x*w.x+w.y*w.y,kk=1+(900/SR)*(mu-r2);let x=w.x*kk,y=w.y*kk;const om=TP*fz/SR,co=Math.cos(om),si=Math.sin(om);
   w.x=x*co-y*si;w.y=x*si+y*co;if(r2<1e-8){w.x+=1e-4;}
   const amp=Math.sqrt(w.x*w.x+w.y*w.y)+1e-9;return(w.x+p.chaos*.4*(w.x*w.x-w.y*w.y)/amp)*.45;}
  case 3:{// WING : impulsion à bande limitée au battement d'ailes, dérive lente et effet Doppler
   const q=M.wi,re=p.rate*tempK(p.temp),e=ANIMAL.rhythm(V,p,re),u=M.ar.u;q.drt+=1/SR;if(q.drt>.25){q.drt=0;q.dt2=rnd();}q.dr+=.00008*((q.dt2||0)-q.dr);
   const dop=(p.group|0)==0?1:1+p.dopplr*.06*-Math.tanh((u-.5)*6),fz=f*st2r(q.dr*p.drift*2)*dop;
   const dt=Math.min(.45,fz/SR);q.ph+=dt;if(q.ph>=1)q.ph-=1;let pw=.28,s=(q.ph<pw?1:-1)-(blep(q.ph,dt))+blep((q.ph-pw+1)%1,dt);
   const c=1-Math.exp(-TP*Math.min(SR*.4,fz*(2+p.buzz*40))/SR);q.lp+=c*(s-q.lp);q.lp2+=c*(q.lp-q.lp2);q.dc+=.0015*(q.lp2-q.dc);return(q.lp2-q.dc)*e*pr*.8;}
  case 4:{// GLOTT : impulsion glottique dans deux formants (doublement de période puis chaos)
   const g=M.gl,re=p.rate,e=ANIMAL.rhythm(V,p,re),u=M.ar.u,fz=f*ANIMAL.hook(p,u,re),r=p.rough;
   g.ph+=fz/(SR*g.per);if(g.ph>=1){g.ph-=1;g.k++;
    if(r<=.5){g.amp=g.k%2?1-r*2:1;g.per=g.k%2?1+r*.3:1-r*.3;}
    else{const L=3.57+(r-.5)*.86;g.lx=L*g.lx*(1-g.lx);g.amp=.6+g.lx*.6;g.per=1+(g.lx-.5)*.5*(r-.5)*2;}}
   const x=g.ph<.55?Math.sin(Math.PI*g.ph/.55)**2:0,src=(x-.3)*g.amp;g.lp+=.5*(src-g.lp);
   if(g.lsK!==p.size){g.lsK=p.size;g.ls=Math.pow(2,p.size/24);}const ls=g.ls,m=p.mouth,F1=(300+m*500)*ls,F2=(700+m*550)*ls;
   if((M.cc&15)==0){bpset(g.F1,F1,6);bpset(g.F2,F2,8);}
   const nz=rnd()*p.air*.6,ex=g.lp+nz;return(bprun(g.F1,ex)*2.2+bprun(g.F2,ex)*1.4)*e*pr*.8;}}
  return 0;},
 tick(V,tr,f){V.m.cc=(V.m.cc+1)|0;const p=tr.p,pr=clamp(.35+.65*V.vel)*clamp(p.press*1.15+(V.mA||0)*.5,0,1.4)/1.15;
  const M=V.m;if(M.szK!==p.size){M.szK=p.size;M.szR=st2r(p.size);}const fz=p.mode==4?f:f*M.szR;
  if(tr.mx<1&&tr.pmode!=null&&tr.pmode!=p.mode){const a=tr.mx;const f0=tr.pmode==4?f:f*M.szR;return ANIMAL.one(tr.pmode,V,tr,f0,p.mode==0?1:pr)*(1-a)*AGAIN[tr.pmode|0]+ANIMAL.one(p.mode,V,tr,fz,p.mode==0?1:pr)*a*AGAIN[p.mode|0];}
  return ANIMAL.one(p.mode,V,tr,fz,p.mode==0?(.5+.5*V.vel):pr)*AGAIN[p.mode|0];}};
const AGAIN=[.6,1.8,1.4,.7,3];

