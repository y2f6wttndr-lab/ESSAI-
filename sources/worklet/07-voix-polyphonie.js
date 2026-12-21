/* =================================== VOIX DE POLYPHONIE =================================== */
// [interface] chaque note est comptée : un note-off du séquenceur ne coupe plus une note tenue au clavier (même numéro).
// [stabilité] constantes des calculs de contrôle (avant : recréées toutes les 16 échantillons)
const LFOD=[-1,0,1,3,4,5,6],KTRK=[0,.5,1,1],MDI=Object.assign(Object.create(null),{pitch:0,cut:1,res:2,amp:3,A:4,B:5,pan:6});
function chRd(B,N,w,d){let r=w-d;while(r<0)r+=N;const i0=r|0,u=r-i0;return B[i0%N]+(B[(i0+1)%N]-B[i0%N])*u;}
class Voice{constructor(tr,i){this.tr=tr;this.i=i;this.act=0;this.gate=0;this.note=60;this.vel=1;this.age=0;this.env=new ADSR();this.env2=new ADSR();
 this.fl=new Filt();this.fr=new Filt();this.lfo={ph:0,st:{}};this.cs=0;this.pan=0;this.det=0;this.vt=0;this.semi=60;this.from=60;this.gt=0;this.gd=0;this.gliding=0;this.m=null;this.rnd=0;this.oL=0;this.oR=0;this.mA=0;this.mB=0;this.cutMod=0;this.fade=0;this.pend=null;this.relDelay=0;this.relCourt=0;}}
class Track{
 constructor(kind,p){this.kind=kind;this.K=KINDS[kind]||KINDS.fm;this.p=p;this.v=Array.from({length:8},(_,i)=>new Voice(this,i));this.stack=[];this.sus=0;this.held=new Set();this.cnt=new Map();this.pb=0;this.mw=0;
  this.lfo={ph:0,st:{}};this.img=1;this.mx=1;this.pmode=p.mode;this.syl=null;this.sylKey='';this.sylI=-1;this.sylT=-1;this.age=0;
  this.ch={b:new Float32Array(Math.ceil(SR*.05)),w:0,ph:0};this.src=new Float64Array(7);this.md=new Float64Array(7);}
 setP(k,v){const ks=k.split('.');if(ks.length==2){const m=ks[0].match(/^op(\d)$/);if(m){this.p.ops[+m[1]-1][ks[1]]=v;return;}}
  if(k=='mode'&&this.kind=='animal'&&v!==this.p.mode){this.pmode=this.p.mode;this.mx=0;}
  this.p[k]=v;}
 // syllabe courante (même syllabe pour toutes les notes d'un accord → chœur)
 curSyl(t){const p=this.p,key=p.lang+'|'+p.lyric+'|'+p.text;
  if(key!==this.sylKey){this.sylKey=key;const txt=p.lyric>0&&typeof SCAT!=='undefined'?SCAT[(p.lyric-1)%8]:(p.text||'');
   const f=this.K&&this.K.syl?this.K.syl:(typeof lyricToSyl=='function'?lyricToSyl:null);
   this.syl=f?f(txt||'la la la',p.lang):null;
   if(!this.syl||!this.syl.length){this.syl=[];for(const w of (txt||'la la la').split(/\s+/))if(w)this.syl.push({on:[],v:'a',co:[]});}
   this.sylI=-1;}
  if(!this.syl.length)return null;
  if(p.pos>0)return this.syl[(p.pos-1)%this.syl.length];
  if(Math.abs(t-this.sylT)>.004){this.sylI=(this.sylI+1)%this.syl.length;this.sylT=t;}return this.syl[this.sylI];}
 alloc(){const n=Math.max(1,Math.min(this.maxPoly||8,this.p.poly|0));let best=null;
  for(let i=0;i<n;i++){const v=this.v[i];if(!v.act)return v;}
  for(let i=0;i<n;i++){const v=this.v[i];if(!v.gate&&(!best||v.age<best.age||best.gate))best=v;}
  if(best)return best;for(let i=0;i<n;i++){const v=this.v[i];if(!best||v.age<best.age)best=v;}return best;}
 start(v,note,vel,t,leg,det=0,pan=0){const p=this.p;this.age++;
  v.age=this.age;v.note=note;v.vel=vel;v.gate=1;v.det=det;v.pan=pan;v.t0=t;v.relDelay=0;v.relCourt=0;
  const gl=p.glide>0&&v.act&&(leg||p.vmode==1),voxLeg=this.kind=='voix'&&p.lang>0&&leg&&v.act;
  if(gl||voxLeg){v.from=v.semi;v.gt=0;v.gd=Math.max(gl?p.glide:0,voxLeg?.06:0);v.gliding=1;}else{v.semi=note;v.from=note;v.gd=0;v.gliding=0;}
  if(!v.act||!leg){v.vt=0;v.env.on(false);v.env2.on(false);if(p.lfoMode==0){v.lfo.ph=p.lfoPhase||0;}v.lt=0;}
  else{v.env.on(true);v.env2.on(true);}
  v.act=1;v.rnd=Math.random();this.K.noteOn(v,this,leg&&v.act);}
 noteOn(note,vel,t){const p=this.p;this.cnt.set(note,(this.cnt.get(note)||0)+1);this.held.add(note);const k=this.stack.indexOf(note);if(k>=0)this.stack.splice(k,1);this.stack.push(note);
  const vm=p.vmode|0;
  if(vm==0){const v=this.alloc();if(v.act&&v.gate){v.pn=note;v.pv=vel;v.pt=t;v.pend=1;v.fade=1;return;}this.start(v,note,vel,t,false);return;}
  const tgt=this.pick(),leg=vm==2&&this.stack.length>1;
  if(vm==3){const U=Math.max(2,Math.min(8,this.maxPoly||8,p.uniN|0)),sp=USPR(U);for(let j=0;j<U;j++)this.start(this.v[j],tgt,vel,t,leg&&this.v[j].act,sp[j]*p.uniDet,sp[j]*this.img);for(let j=U;j<8;j++)if(this.v[j].act){this.v[j].gate=0;this.v[j].env.off();}return;}
  this.start(this.v[0],tgt,vel,t,(vm==2&&this.v[0].gate)||false);}
 pick(){const s=this.stack,pr=this.p.prio|0;if(!s.length)return 60;if(pr==1)return Math.min(...s);if(pr==2)return Math.max(...s);return s[s.length-1];}
 noteOff(note,t){const nc=(this.cnt.get(note)||0)-1;if(nc>0){this.cnt.set(note,nc);return;}this.cnt.delete(note);this.held.delete(note);if(this.sus)return;const k=this.stack.indexOf(note);if(k>=0)this.stack.splice(k,1);const vm=this.p.vmode|0;
  if(vm==0){for(const v of this.v)if(v.act&&v.gate&&v.note==note)this.rel(v);return;}
  if(this.stack.length){const n=this.pick();for(let vi=0;vi<8;vi++){if(vm!=3&&vi>0)break;const v=this.v[vi];if(v.act&&v.note!==n){const vel=v.vel;this.start(v,n,vel,t,true,v.det,v.pan);}}return;}
  for(const v of this.v)if(v.act&&v.gate)this.rel(v);}
 rel(v){v.gate=0;this.K.noteOff(v,this);if(v.relDelay>0){v.relT=v.relDelay;}else{v.env.off();v.env2.off();}}
 susOff(){this.sus=0;for(const v of this.v)if(v.act&&v.gate&&!this.held.has(v.note)){const k=this.stack.indexOf(v.note);if(k>=0)this.stack.splice(k,1);this.rel(v);}}
 allOff(rel){this.held.clear();this.cnt.clear();this.stack=[];const dur=rel==null?.015:rel;
  for(const v of this.v){if(dur===0){v.act=0;v.gate=0;v.env.s=0;v.env.v=0;v.env2.s=0;v.env2.v=0;v.pend=0;v.relDelay=0;v.relT=0;v.relCourt=0;}
   else if(v.act){v.gate=0;v.pend=0;v.fade=0;v.relDelay=0;v.relT=0;v.relCourt=dur;v.env.off();v.env2.off();if(this.K.noteOff)this.K.noteOff(v,this);v.relDelay=0;}}}
 render(L,R,i0,i1,T){const p=this.p,K=this.K,kind=this.kind;
  if(this.mx<1)this.mx=Math.min(1,this.mx+(i1-i0)/(SR*.6));
  // LFO de piste (FREE)
  const lr=p.lfoRate,lfoFree=p.lfoMode==1;
  const VV=this.v;for(let vi=0;vi<VV.length;vi++){const v=VV[vi];if(!v.act)continue;
   for(let i=i0;i<i1;i++){
    if(v.cs<=0){v.cs=CR;const dt=CR/SR;
     // fondu de vol de voix
     if(v.fade>0&&v.pend){v.fade-=.25;if(v.fade<=0){this.start(v,v.pn,v.pv,v.pt,false);v.pend=0;v.fade=0;}}
     if(v.relT>0){v.relT-=dt;if(v.relT<=0){v.relT=0;v.env.off();v.env2.off();}}
     // glissé (en S pour la voix, linéaire ailleurs)
     if(v.gd>0){v.gt+=dt;let u=Math.min(1,v.gt/v.gd);if(kind=='voix')u=u*u*(3-2*u);v.semi=v.from+(v.note-v.from)*u;if(u>=1){v.gd=0;v.gliding=0;}}else v.semi=v.note;
     // LFO
     let lph;if(lfoFree){lph=this.lfo.ph;}else{v.lfo.ph+=lr*dt;lph=v.lfo.ph;}
     const fade=p.lfoFade>0?clamp(v.vt/p.lfoFade):1,lv=lfoWave(p.lfoWave|0,lph,lfoFree?this.lfo.st:v.lfo.st)*fade;
     const e2=v.env2.v;
     // matrice : sources → destinations
     // [stabilité] sources et destinations dans deux tampons de la piste (avant : un tableau et un objet neufs toutes les 16 échantillons)
     const SRC=this.src,MD=this.md;SRC[0]=0;SRC[1]=lv;SRC[2]=e2;SRC[3]=v.vel;SRC[4]=(v.note-60)/24;SRC[5]=v.rnd*2-1;SRC[6]=this.mw;MD.fill(0);
     const lfoD=LFOD[p.lfoDest|0];if(lfoD>=0)MD[lfoD]+=lv*p.lfoDepth;
     const mods=p.mods;if(mods)for(let q=0;q<mods.length;q++){const s=mods[q];if(!s||!s.src||!s.dst)continue;const di=MDI[s.dst];if(di===undefined)continue;MD[di]+=SRC[s.src]*s.amt;}
     const edi=p.envDest|0;
     v.mA=MD[4]+(edi===2?v.env.v*p.envAmt:0);v.mB=MD[5];
     // hauteur : profondeur 1 = ±12 demi-tons (LFO, matrice), ±24 pour l'enveloppe
     v.pMod=MD[0]*12+(edi===1?v.env.v*p.envAmt*24:0);
     v.aMod=MD[3];v.panM=MD[6];v.mCut=MD[1];v.mRes=MD[2];
     if(K.ctrl)K.ctrl(v,this,dt);
     const ft=p.ftype|0,kt=KTRK[p.keytrk|0]*(v.semi-60)/12,oct=kt+MD[1]*4+(edi===0?v.env.v*p.envAmt*6:0)+(v.cutMod||0),
      fc=p.cut*Math.pow(2,oct),res=clamp(p.res+MD[2]*.5,0,.99),f0=440*st2r(v.semi-69+this.pb);
     v.fl.set(ft,fc,res,f0);if(kind=='nappe')v.fr.set(ft,fc,res,f0);
     const pn=clamp(v.pan+p.pan+(v.panM||0),-1,1);v.gl=Math.cos((pn+1)*Math.PI/4);v.gr=Math.sin((pn+1)*Math.PI/4);
     v.vg=(1-p.vel+p.vel*v.vel);}
    v.cs--;v.vt+=1/SR;
    // [stabilité] Math.pow seulement quand la hauteur change (avant : à chaque échantillon, un cinquième du temps des synthés)
    const fx=v.semi-69+this.pb+(v.pMod||0)+p.tune+v.det/100;if(fx!==v.fx){v.fx=fx;v.fq=440*st2r(fx);}const f=v.fq;
    const e=v.env.tick(p.atk,p.dec,p.sus,v.relCourt||p.rel);v.env2.tick(p.a2,p.d2,p.s2,v.relCourt||p.r2);
    let fadeG=v.pend?Math.max(0,v.fade):1;
    const g=e*v.vg*(1+(v.aMod||0))*fadeG*p.gain;
    let sl,sr;
    if(kind=='nappe'){K.tick(v,this,f);sl=v.fl.run(v.oL)*g;sr=v.fr.run(v.oR)*g;}
    else{const s=v.fl.run(K.tick(v,this,f))*g;sl=s*v.gl;sr=s*v.gr;}
    // garde-fou : une valeur invalide tue la voix au lieu de la bloquer (les modules réinitialisent V.m au prochain noteOn)
    if(sl!==sl||sr!==sr||Math.abs(sl)>1e4){v.fl=new Filt();v.fr=new Filt();v.m=null;v.act=0;v.gate=0;v.env.s=0;v.env.v=0;v.pend=0;break;}
    L[i]+=sl;R[i]+=sr;
    if(v.env.s==0&&!v.pend&&!(v.relT>0)){if(kind!='fm'||K.done(v)){v.act=0;v.gate=0;break;}}
    if(kind=='fm'&&!v.gate&&v.env.s==0&&K.done(v)){v.act=0;break;}}}
  if(lfoFree)this.lfo.ph+=lr*(i1-i0)/SR;
  // chorus intégré des nappes
  if(kind=='nappe'&&p.chorus>0){const c=this.ch,B=c.b,N=B.length,mx=p.chorus;
   for(let i=i0;i<i1;i++){c.ph+=.35/SR;const m=(L[i]+R[i])*.5;B[c.w]=m;
    const d1=SR*(.009+.004*Math.sin(TP*c.ph)),d2=SR*(.011+.004*Math.sin(TP*c.ph+2.1));
    L[i]+=chRd(B,N,c.w,d1)*mx*.7;R[i]+=chRd(B,N,c.w,d2)*mx*.7;c.w=(c.w+1)%N;}}}}
