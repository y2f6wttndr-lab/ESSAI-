/* =================================== VOIX (JIANT VOICE) =================================== */
function kres(){return{a:0,b:0,c:0,y1:0,y2:0};}
function kset(r,f,bw){f=Math.min(f,SR*.45);const e=Math.exp(-Math.PI*bw/SR);r.c=-e*e;r.b=2*e*Math.cos(TP*f/SR);r.a=1-r.b-r.c;}
function krun(r,x){const y=r.a*x+r.b*r.y1+r.c*r.y2;r.y2=r.y1;r.y1=y;return y;}
function kanti(){return{a:1,b:0,c:0,x1:0,x2:0};}
function kaset(r,f,bw){const e=Math.exp(-Math.PI*bw/SR),c=-e*e,b=2*e*Math.cos(TP*f/SR),a=1-b-c;r.a=1/a;r.b=-b/a;r.c=-c/a;}
function karun(r,x){const y=r.a*x+r.b*r.x1+r.c*r.x2;r.x2=r.x1;r.x1=x;return y;}
// diagramme des voyelles du bouton VOWEL : i, e, è, a, o ouvert, o, ou (F1 F2 F3, voix d'homme)
const VCHART=[[270,2290,3010],[400,2100,2650],[580,1800,2600],[750,1250,2550],[600,950,2550],[450,850,2450],[320,850,2300]];
// [stabilité] même calcul, écrit dans un tampon réutilisé (aucune allocation dans le fil audio)
function chartInto(x,o){x=clamp(x)*(VCHART.length-1);const i=Math.min(VCHART.length-2,Math.floor(x)),u=x-i,A=VCHART[i],B=VCHART[i+1];for(let k=0;k<3;k++)o[k]=A[k]+(B[k]-A[k])*u;return o;}
const NOPH=Object.freeze({}),VBW=[60,90,150,200,260];
// phonèmes (46 dans JIANT ; ici le même jeu, valeurs d'après les tables publiées de Klatt 1980 / Hillenbrand 1995)
const PH={
 a:{t:'V',f:[750,1250,2550]},e:{t:'V',f:[450,1900,2550]},i:{t:'V',f:[280,2250,2950]},o:{t:'V',f:[460,850,2450]},u:{t:'V',f:[310,800,2300]},
 U:{t:'V',f:[330,1300,2400]},ih:{t:'V',f:[400,1900,2550]},eh:{t:'V',f:[580,1800,2600]},ae:{t:'V',f:[660,1700,2400]},aa:{t:'V',f:[750,1100,2450]},
 ao:{t:'V',f:[600,900,2450]},uh:{t:'V',f:[450,1050,2300]},ah:{t:'V',f:[620,1200,2550]},er:{t:'V',f:[480,1350,1650]},ax:{t:'V',f:[500,1450,2500]},
 p:{t:'S',v:0,f:[400,900,2300],b:[1100,1],asp:1},b:{t:'S',v:1,f:[400,900,2300],b:[1100,1]},
 t:{t:'S',v:0,f:[400,1700,2700],b:[3800,1.5],asp:1},d:{t:'S',v:1,f:[400,1700,2700],b:[3800,1.5]},
 k:{t:'S',v:0,f:[300,2100,2500],b:[2100,2],asp:1},g:{t:'S',v:1,f:[300,2100,2500],b:[2100,2]},
 ch:{t:'A',v:0,f:[350,2000,2700],fr:[3100,1.6],a:1},ts:{t:'A',v:0,f:[350,1800,2700],fr:[6200,2.2],a:1},j:{t:'A',v:1,f:[350,2000,2700],fr:[2900,1.6],a:.7},
 s:{t:'F',v:0,f:[350,1700,2700],fr:[6000,2.5],a:1},sh:{t:'F',v:0,f:[350,1900,2600],fr:[3000,1.8],a:1},f:{t:'F',v:0,f:[350,1000,2300],fr:[5200,.5],a:.35},
 z:{t:'F',v:1,f:[350,1700,2700],fr:[5800,2.3],a:.7},th:{t:'F',v:0,f:[350,1400,2600],fr:[5000,.5],a:.25},x:{t:'F',v:0,f:[350,1300,2400],fr:[1500,1],a:.55},
 h:{t:'H',v:0,f:null},m:{t:'N',f:[250,1000,2200]},n:{t:'N',f:[250,1700,2600]},ny:{t:'N',f:[250,2000,2800]},ng:{t:'N',f:[250,2200,2600]},
 l:{t:'L',f:[360,1300,2800]},r:{t:'T',f:[450,1500,1900]},rr:{t:'R',f:[450,1500,1900]},y:{t:'G',f:[280,2250,3000]},w:{t:'G',f:[300,700,2200]},
 '-':{t:'HOLD'}};
// durées de base (s) de chaque phase de consonne
function consPhases(p,lang,sc){const P=PH[p];if(!P)return[];const d=x=>x*sc;
 switch(P.t){
  case 'S':return[{k:'clo',p,dur:d(.045),v:P.v},{k:'bur',p,dur:d(.008)},...(P.asp?[{k:'asp',p,dur:d(lang==2?.04:.012)}]:[])];
  case 'A':return[{k:'clo',p,dur:d(.035),v:P.v},{k:'fri',p,dur:d(.07)}];
  case 'F':return[{k:'fri',p,dur:d(.085)}];
  case 'H':return[{k:'asp',p,dur:d(.06)}];
  case 'N':return[{k:'nas',p,dur:d(.06)}];
  case 'L':return[{k:'liq',p,dur:d(.05)}];
  case 'G':return[{k:'liq',p,dur:d(.04)}];
  case 'T':return[{k:'tap',p,dur:d(.025)}];
  case 'R':return[{k:'tap',p,dur:d(.022)},{k:'liq',p,dur:d(.02)},{k:'tap',p,dur:d(.022)},{k:'liq',p,dur:d(.02)},{k:'tap',p,dur:d(.022)}];}
 return[];}
const VOIX={
 init(V){const s=V.m={R:[kres(),kres(),kres(),kres(),kres()],NP:kres(),NZ:kanti(),F1:kres(),F2:kres(),gp:Math.random(),lu:0,tl:0,jit:1,shim:1,
  F:[500,1500,2500,3500,4500],AV:0,AF:0,AH:0,AN:0,burst:0,fr:[5000,2],seg:[],si:0,st:0,tg:null,rv:rnd(),rf:rnd(),rp:rnd(),prevV:null,vib:0,T3:new Float64Array(3)};return s;},
 noteOn(V,tr,leg){const s=V.m||VOIX.init(V),p=tr.p;s.rv=rnd();s.rf=rnd();s.rp=rnd();
  if(!leg){s.gp=Math.random();V.vt=0;}
  if(p.lang>0){const syl=tr.curSyl(V.t0);s.seg.length=0;s.si=0;s.st=0;
   const sc=(.45+p.cons*1.5)*(leg?.6:1);
   if(syl){if(syl.v!='-')for(const c of syl.on){const ph=consPhases(c,p.lang,sc);for(let q=0;q<ph.length;q++)s.seg.push(ph[q]);}s.vow=syl.v=='-'?(s.vow||'a'):syl.v;s.coda=syl.co;}
   else{s.vow='a';s.coda=[];}
   s.seg.push({k:'vow',p:s.vow,dur:1e9});}
  else{s.seg.length=0;}},
 noteOff(V,tr){const s=V.m;if(tr.p.lang>0&&s){const sc=.45+tr.p.cons*1.5;const rest=[];for(const c of(s.coda||[])){const ph=consPhases(c,tr.p.lang,sc);for(let q=0;q<ph.length;q++)rest.push(ph[q]);}
   if(rest.length){s.seg=s.seg.slice(0,s.si+1);s.seg[s.si].dur=s.st;for(let q=0;q<rest.length;q++)s.seg.push(rest[q]);s.seg.push({k:'end',dur:1e9});V.relDelay=rest.reduce((a,b)=>a+b.dur,0);}}},
 // calcul des cibles (toutes les 16 échantillons)
 ctrl(V,tr,dt){const s=V.m,p=tr.p,shift=clamp(p.shift+(V.mB||0)*.5,-1,1),sc=Math.pow(2,shift*.42)*(1+s.rf*p.rand*.06),
  bwk=1.75-1.35*p.reso,artic=p.artic,T3=s.T3;let F,AV=1-p.breath*.55,AF=0,AH=p.breath*.9,AN=0,fr=s.fr;
  if(p.lang>0&&s.seg.length){let g=s.seg[s.si];s.st+=dt;while(g&&s.st>=g.dur&&s.si<s.seg.length-1){s.st-=g.dur;s.si++;g=s.seg[s.si];if(g.k=='bur')s.burst=1;}
   const P=PH[g.p]||NOPH;if(P.f)F=P.f;else{F=T3;for(let k=0;k<3;k++)T3[k]=s.F[k]/sc;}
   switch(g.k){
    case 'vow':F=PH[g.p].f;break;
    case 'clo':AV=g.v?.18:0;AH=0;T3[0]=200;T3[1]=P.f[1];T3[2]=P.f[2];F=T3;break;
    case 'bur':AV=g.v?.5:0;AF=.9;fr=P.b;break;
    case 'asp':AV=0;AH=.7+p.breath*.3;F=(PH[s.vow]||PH.a).f;break;
    case 'fri':AV=P.v?.55:0;AF=P.a;fr=P.fr;AH=P.v?0:.08;break;
    case 'nas':AV=.85;AN=1;break;
    case 'liq':AV=.9;break;
    case 'tap':AV=.35;break;
    case 'end':AV=0;AH=0;for(let k=0;k<3;k++)T3[k]=s.F[k]/sc;F=T3;break;}
   if(V.machine)AH*=.5;}
  else{// LANG OFF : VOWEL → VOWEL2 selon TALK
   const t=V.vt,tk=p.talk;let m=0;
   if(tk>0&&tk<=.5)m=1-Math.exp(-t*tk*14);
   else if(tk>.5){const r=1+(tk-.5)*14;s.tph=(s.tph||0)+dt*r*(1+.25*Math.sin(t*1.7+s.rv*3));m=.5-.5*Math.cos(TP*s.tph);}
   const x=clamp(p.vowel+(V.mA||0)*.5+s.rv*p.rand*.25),x2=clamp(p.vowel2+s.rv*p.rand*.25);F=chartInto(x+(x2-x)*m,T3);}
  const tf=.006+(1-artic)*.05,ta=.003+(1-artic)*.02,kf=1-Math.exp(-dt/tf),ka=1-Math.exp(-dt/ta);
  for(let k=0;k<5;k++){const tg=(k<3?F[k]:k==3?3500:4500)*sc;s.F[k]+=(tg-s.F[k])*kf;}
  s.AV+=(AV-s.AV)*ka;s.AF+=(AF-s.AF)*ka*1.6;s.AH+=(AH-s.AH)*ka;s.AN+=(AN-s.AN)*ka;s.fr=fr;
  for(let k=0;k<5;k++)kset(s.R[k],s.F[k],VBW[k]*bwk);
  kset(s.NP,270,100);kaset(s.NZ,450,100);kset(s.F1,fr[0],fr[0]/(fr[1]*2.2));kset(s.F2,fr[0]*1.45,fr[0]/(fr[1]*2.6));
  s.OQ=.68-p.buzz*.3;s.tc=.22+p.buzz*.7;},
 tick(V,tr,f){const s=V.m,p=tr.p;
  // vibrato ≈5,5 Hz ±20 ct après ≈0,3 s, aucun pendant un glissé ; BUZZ en haut : ni vibrato ni jitter (son machine)
  const mach=p.buzz>.88;if(!mach&&!V.gliding){const a=clamp((V.vt-.3)/.3);f*=1+.0116*a*Math.sin(TP*5.5*V.vt+s.rp);}
  f*=1+s.rp*p.rand*.015;
  const dt=f*s.jit/SR;s.gp+=dt;if(s.gp>=1){s.gp-=1;s.jit=mach?1:1+rnd()*.006*(1+p.rand*2);s.shim=mach?1:1+rnd()*.06;}
  const ph=s.gp,OQ=s.OQ,tpk=OQ*.62;let u=ph<tpk?.5*(1-Math.cos(Math.PI*ph/tpk)):ph<OQ?Math.cos(.5*Math.PI*(ph-tpk)/(OQ-tpk)):0;
  let du=(u-s.lu)/(dt*6+1e-9);s.lu=u;du=du>2?2:du<-2?-2:du;s.tl+=s.tc*(du-s.tl);
  const nz=rnd();let x=s.tl*s.AV*s.shim*.6+nz*s.AH*(.25+.75*u)*.35;
  if(s.AN>.01){const nx=karun(s.NZ,krun(s.NP,x));x=x+(nx-x)*s.AN;}
  let y=x;for(let k=0;k<5;k++)y=krun(s.R[k],y);
  let fz=0;if(s.AF>.002||s.burst>.002){const n2=rnd();fz=(krun(s.F1,n2)*.8+krun(s.F2,n2)*.45)*s.AF*.9+n2*s.burst*.6;s.burst*=.993;}
  return(y*1.6+fz)*.42;}};
  return VOIX;
 })}));
