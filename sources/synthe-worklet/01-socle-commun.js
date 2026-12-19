function TB_SYNTH_WORKLET(MODS){
'use strict';
const SR=sampleRate,TP=2*Math.PI,CR=16;
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x;
const rnd=()=>Math.random()*2-1;
const st2r=s=>Math.pow(2,s/12);
function blep(t,dt){if(t<dt){t/=dt;return t+t-t*t-1;}if(t>1-dt){t=(t-1)/dt;return t*t+t+t+1;}return 0;}
const coef=t=>1-Math.exp(-4.6/(Math.max(.0005,t)*SR));
// ---- enveloppe ADSR ----
class ADSR{constructor(){this.v=0;this.s=0;}
 on(leg){if(!leg||this.s==0||this.s==4)this.s=1;}
 off(){if(this.s)this.s=4;}
 tick(a,d,s,r){switch(this.s){
  case 1:this.v+=1/(Math.max(.0005,a)*SR);if(this.v>=1){this.v=1;this.s=2;}break;
  case 2:if(d!==this.dk){this.dk=d;this.dc=coef(d);}this.v+=(s-this.v)*this.dc;if(Math.abs(this.v-s)<1e-4){this.v=s;this.s=3;}break;
  case 3:this.v=s;break;
  case 4:if(r!==this.rk){this.rk=r;this.rc=coef(r);}this.v+=(0-this.v)*this.rc;if(this.v<1e-4){this.v=0;this.s=0;}break;}
  return this.v;}}
// ---- filtre d'état variable (TPT) + modes de JIANT ----
class Filt{constructor(){this.i1=0;this.i2=0;this.j1=0;this.j2=0;this.g=.5;this.k=1.4;this.a1=0;this.a2=0;this.a3=0;this.buf=null;this.w=0;this.cl=0;this.N=100;this.fb=0;this.d=.5;}
 set(type,fc,res,f0){this.type=type;fc=Math.min(Math.max(fc,16),SR*.45);
  if(type==3||type==4){this.N=Math.min(SR/20,Math.max(2,SR/f0));this.fb=(type==3?1:-1)*Math.min(.985,res*.99);this.d=Math.min(.99,fc/(SR*.25));if(!this.buf){this.buf=new Float32Array(Math.ceil(SR/20)+4);}return;}
  this.g=Math.tan(Math.PI*fc/SR);this.k=type==5?2-1.97*res:2-1.96*res;
  this.a1=1/(1+this.g*(this.g+this.k));this.a2=this.g*this.a1;this.a3=this.g*this.a2;
  if(type==6){const k2=1.414,a1=1/(1+this.g*(this.g+k2));this.b1=a1;this.b2=this.g*a1;this.b3=this.g*this.b2;this.k=2-1.6*res;this.a1=1/(1+this.g*(this.g+this.k));this.a2=this.g*this.a1;this.a3=this.g*this.a2;}}
 run(x){const t=this.type;
  if(t==3||t==4){const L=this.buf.length,N=this.N,rp=this.w-N;let r=rp;while(r<0)r+=L;const i0=r|0,u=r-i0,y0=this.buf[i0%L],y1=this.buf[(i0+1)%L],dl=y0+(y1-y0)*u;
   this.cl+=this.d*(dl-this.cl);const y=x+this.fb*this.cl;this.buf[this.w]=y;this.w=(this.w+1)%L;return y*.6;}
  if(t==5)x=Math.tanh(x*1.4);
  let v3=x-this.i2,v1=this.a1*this.i1+this.a2*v3,v2=this.i2+this.a2*this.i1+this.a3*v3;this.i1=2*v1-this.i1;this.i2=2*v2-this.i2;
  if(t==5){this.i1=Math.tanh(this.i1);return v2;}
  if(t==1)return x-this.k*v1-v2;if(t==2)return v1*this.k*.8;
  if(t==6){let w3=v2-this.j2,w1=this.b1*this.j1+this.b2*w3,w2=this.j2+this.b2*this.j1+this.b3*w3;this.j1=2*w1-this.j1;this.j2=2*w2-this.j2;return w2;}
  return v2;}}
// ---- LFO ----
function lfoWave(w,ph,st){const f=ph-Math.floor(ph);
 switch(w){case 0:return Math.sin(TP*f);case 1:return 1-4*Math.abs(f-.5);case 2:return 2*f-1;case 3:return f<.5?1:-1;
  case 4:{const k=Math.floor(ph);if(st.k!==k){st.k=k;st.sh=rnd();}return st.sh;}
  default:{const k=Math.floor(ph);if(st.k!==k){st.k=k;st.a=st.b==null?rnd():st.b;st.b=rnd();}const u=f*f*(3-2*f);return st.a+(st.b-st.a)*u;}}}

/* VOIX est maintenant dans www/moteur/modules/module-voix.js (TB_INSTRUMENT). */
