/* =================================== FM (4 opérateurs) =================================== */
// MOD[a][i] = opérateurs qui modulent l'opérateur i ; CAR[a] = porteuses
const FMALG=[
 {n:'4→3→2→1',mod:[[1],[2],[3],[]],car:[0]},
 {n:'(3+4)→2→1',mod:[[1],[2,3],[],[]],car:[0]},
 {n:'4→3→1 + 2→1',mod:[[1,2],[],[3],[]],car:[0]},
 {n:'4→(2,3)→1',mod:[[1,2],[3],[3],[]],car:[0]},
 {n:'2→1 + 4→3',mod:[[1],[],[3],[]],car:[0,2]},
 {n:'4→(1,2,3)',mod:[[3],[3],[3],[]],car:[0,1,2]},
 {n:'4→3 + 1 + 2',mod:[[],[],[3],[]],car:[0,1,2]},
 {n:'1+2+3+4 (orgue)',mod:[[],[],[],[]],car:[0,1,2,3]}];
const FMW=[x=>Math.sin(x),x=>{const s=Math.sin(x);return s>0?s:0;},x=>Math.abs(Math.sin(x)),x=>{const s=Math.sin(x);return Math.cos(x)>0?s:0;}];
const FM={
 init(V){V.m={ph:new Float64Array(4),o:new Float64Array(4),fb:[[0,0],[0,0],[0,0],[0,0]],env:[new ADSR(),new ADSR(),new ADSR(),new ADSR()],isC:new Uint8Array(4),dr:new Float64Array(4),drOk:0};return V.m;},
 noteOn(V,tr,leg){if(!V.m)FM.init(V);const s=V.m;if(!leg)for(let i=0;i<4;i++){s.env[i].v=0;}for(let i=0;i<4;i++)s.env[i].on(leg);},
 noteOff(V){const s=V.m;if(s)for(let i=0;i<4;i++)s.env[i].off();},
 ctrl(V,tr){const s=V.m,p=tr.p,A=FMALG[p.alg|0],C=A.car;s.ks=Math.pow(2,-(p.ks||0)*(V.note-60)/24);
  for(let i=0;i<4;i++){let c=0;for(let j=0;j<C.length;j++)if(C[j]===i){c=1;break;}s.isC[i]=c;const o=p.ops[i];s.dr[i]=Math.pow(2,o.det/1200)*o.ratio;}s.drOk=1;},
 tick(V,tr,f){const s=V.m,p=tr.p,A=FMALG[p.alg|0],ops=p.ops,bA=1+(V.mA||0),bB=clamp((V.mB||0)+1,0,2);if(!s.drOk)FM.ctrl(V,tr);const ks=s.ks;
  for(let i=3;i>=0;i--){const op=ops[i],e=s.env[i].tick(op.a*ks,op.d*ks,op.s,op.r*ks),fr=op.fix?op.fhz:f*s.dr[i];
   s.ph[i]+=TP*fr/SR;if(s.ph[i]>TP*1e3)s.ph[i]-=TP*1e3;
   let m=0;const MI=A.mod[i];for(let q=0;q<MI.length;q++)m+=s.o[MI[q]]*7;
   const fbv=op.fb*bB*(s.fb[i][0]+s.fb[i][1])*.5*3.2;
   const lv=op.lvl*(1-op.vel+op.vel*V.vel)*(s.isC[i]?1:bA*p.bright);
   const y=FMW[op.wave|0](s.ph[i]+m+fbv)*e*lv;s.fb[i][1]=s.fb[i][0];s.fb[i][0]=y;s.o[i]=y;}
  let out=0;const C=A.car;for(let q=0;q<C.length;q++)out+=s.o[C[q]];return out/Math.sqrt(C.length);},
 done(V){const s=V.m;if(!s)return true;const C=FMALG[V.tr.p.alg|0].car;for(let q=0;q<C.length;q++)if(s.env[C[q]].s!=0)return false;return true;}};

VOIX.syl=lyricToSyl;
const KINDS={voix:VOIX,animal:ANIMAL,nappe:NAPPE,fm:FM};
// [modules] moteurs de son ajoutés (moteur/module-*.js) : chacun reçoit les outils communs et rend { init, noteOn, noteOff, ctrl?, tick }
if(MODS)for(const k in MODS){try{KINDS[k]=MODS[k]({SR,TP,CR,clamp,rnd,st2r,blep,coef,ADSR,Filt});}catch (e) { if (typeof console !== 'undefined' && console.error) console.error('[TAMBOUR:worklet]', e); }}

