/* =================================== PROCESSEUR =================================== */
class TBSynth extends AudioWorkletProcessor{
 constructor(o){super();const op=o.processorOptions||{};this.tr=new Track(op.kind,op.params);if(op.eco)this.tr.maxPoly=4;if(op.maxPoly)this.tr.maxPoly=op.maxPoly;this.pw=Math.pow(10,-1.8);this.lg=1;this.tr.img=op.params.img==null?1:op.params.img;this.ev=[];
  (op.events||[]).forEach(e=>this.ev.push(e));this.ev.sort((a,b)=>a.t-b.t);this.cnt=0;
  this.port.onmessage=e=>{const d=e.data,arr=Array.isArray(d)?d:[d];for(const m of arr){if(m.t!=null)this.ev.push(m);else this.apply(m);}this.ev.sort((a,b)=>a.t-b.t);};}
 apply(m){const T=this.tr;switch(m.y){
  case 'on':T.noteOn(m.n,m.v==null?1:m.v,m.t||currentTime);break;
  case 'off':T.noteOff(m.n,m.t||currentTime);break;
  case 'p':T.setP(m.k,m.v);if(m.k=='img')T.img=m.v;break;
  case 'P':T.p=m.p;T.img=m.p.img==null?1:m.p.img;break;
  case 'pb':T.pb=m.v;break;case 'mw':T.mw=m.v;break;
  case 'sus':if(m.v)T.sus=1;else T.susOff();break;
  case 'all':T.allOff(m.hard?0:undefined);break;
  case 'mp':T.maxPoly=m.v>0?Math.min(8,m.v|0):0;break;   // [RÉGULATEUR] plafond de voix réglable ; 0 = plafond d'origine (éco 4, moyenne 8)
  case 'syl':T.sylI=(m.i|0)-1;T.sylT=-1;break;
  case 'sleep':this.sleep=!!m.v;if(this.sleep)T.allOff(0);break;}}
 process(ins,outs){if(this.sleep){this.ev.length=0;const O=outs[0];if(O){O[0].fill(0);if(O[1])O[1].fill(0);}return true;}const out=outs[0],L=out[0],R=out[1]||out[0],n=L.length,t0=currentTime,dtb=n/SR;
  let i0=0;while(this.ev.length&&this.ev[0].t<t0+dtb){const e=this.ev.shift();const i=Math.max(0,Math.min(n,Math.round((e.t-t0)*SR)));if(i>i0){this.tr.render(L,R,i0,i,t0);i0=i;}this.apply(e);}
  if(i0<n)this.tr.render(L,R,i0,n,t0);
  // niveleur toujours actif (comme sur JIANT) : chaque son reste à un volume régulier
  const lev=this.tr.p.lev==null?1:this.tr.p.lev;
  if(lev>0){let s2=0;for(let i=0;i<n;i++)s2+=L[i]*L[i]+R[i]*R[i];const pw=s2/(2*n),tg=Math.pow(10,-1.8);
   if(pw>1e-7)this.pw+=(pw-this.pw)*(pw>this.pw*this.lg*this.lg?.06:.004);
   let g=Math.sqrt(tg/Math.max(this.pw,1e-9));g=g<.5?.5:g>3?3:g;g=1+(g-1)*lev;const g0=this.lg;this.lg+=(g-this.lg)*(g<this.lg?.08:.01);
   for(let i=0;i<n;i++){const k=g0+(this.lg-g0)*i/n;L[i]*=k;R[i]*=k;}}
  for(let i=0;i<n;i++){const a=L[i],b=R[i];L[i]=a>1.5?1.5:a<-1.5?-1.5:a;R[i]=b>1.5?1.5:b<-1.5?-1.5:b;if(a!==a){L[i]=0;R[i]=0;}}
  return true;}}
registerProcessor('tb-synth',TBSynth);
