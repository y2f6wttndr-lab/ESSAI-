/* =================================== NAPPES =================================== */
const CHORDS=[[0],[0,12],[0,7],[0,4,7],[0,3,7],[0,2,7],[0,5,7],[0,4,7,10],[0,4,7,11],[0,3,7,10],[0,4,7,10,14],[0,3,7,10,14],[0,4,7,14],[0,5,10,15],[0,7,12,19]];
const USPR=n=>n==1?[0]:Array.from({length:n},(_,i)=>-1+2*i/(n-1));
function chordNotes(p){let c=CHORDS[p.chord|0].slice();for(let k=0;k<(p.inv|0)&&c.length>1;k++){c.push(c.shift()+12);}
 if(p.spread>0)c=c.map((s,i)=>s+(i%2?Math.round(p.spread*2)*12:0));return c;}
const CRH=[1,2,3,4.07,5.1,6.3];
const NAPPE={
 init(V){V.m={ph:[],ev:Math.random()*TP,sub:0,lp:[0,0]};return V.m;},
 noteOn(V,tr,leg){if(!V.m)NAPPE.init(V);const s=V.m,p=tr.p;if(leg&&s.ph.length)return;s.dm=null;s.mul=null;
  s.cn=chordNotes(p);const U=Math.max(1,p.uni|0);s.U=U;
  // [stabilité] les tableaux de phases ne sont reconstruits que si l'accord (taille) ou l'unisson change : avant, trois cartographies par accord
  const nb=s.cn.length;
  if(s.ph.length!=nb||s.pp.length!=nb||s.ad.length!=nb||s.ph[0].length!=U+1||s.pp[0].length!=U*2){
   s.ph=Array.from({length:nb},()=>Array.from({length:U+1},()=>Math.random()));s.pp=Array.from({length:nb},()=>Array.from({length:U*2},()=>Math.random()));
   s.ad=Array.from({length:nb},()=>new Float32Array(8).map(()=>Math.random()*TP));}},
 noteOff(){},
 ctrl(V,tr,dt){const s=V.m,p=tr.p;s.ev+=dt*TP*(.02+p.evo*p.evo*2);const e=Math.sin(s.ev);V.cutMod=e*p.fbreath*2.2;s.e=e;
  // valeurs précalculées pour le bloc de contrôle (évite pow et allocations à chaque échantillon)
  const U=s.U,sp=s.sp&&s.sp.length==U?s.sp:(s.sp=USPR(U)),det=p.det*(1+.5*e*p.evoAmt)*(1+(V.mA||0)),wd=p.width*tr.img;
  if(!s.mul||s.mul.length!=s.cn.length)s.mul=new Float64Array(s.cn.length);for(let k=0;k<s.cn.length;k++)s.mul[k]=st2r(s.cn[k]);
  if(!s.dm||s.dm.length!=U){s.dm=new Float64Array(U);s.pl=new Float64Array(U);s.pr=new Float64Array(U);}
  for(let j=0;j<U;j++){s.dm[j]=1+sp[j]*det/1200*.693;const pn=sp[j]*wd;s.pl[j]=(1-pn)*.5;s.pr[j]=(1+pn)*.5;}
  s.cr=det;s.wd=wd;s.pw=s.pw||0;},
 tick(V,tr,f){const s=V.m,p=tr.p,U=s.U,eng=p.eng|0,t=V.vt,dm=s.dm;if(!dm)NAPPE.ctrl(V,tr,0);let L=0,R=0;
  for(let k=0;k<s.cn.length;k++){const fk=f*s.mul[k],ph=s.ph[k];
   if(eng==0||eng==3){for(let j=0;j<U;j++){const fr=fk*s.dm[j],dt=fr<SR*.45?fr/SR:.45;let q=ph[j]+dt;if(q>=1)q-=1;ph[j]=q;
     let v=2*q-1-blep(q,dt);if(eng==3){const sq=q<.5?1:-1;const m=.5+.5*Math.sin(s.ev*.7+j+k);v=v*(1-m*p.tex)+sq*m*p.tex*.7;v*=.7+.3*Math.sin(s.ad[k][j%8]+t*(.3+j*.11));}
     L+=v*s.pl[j];R+=v*s.pr[j];}
    if(p.mid>0){const dt=Math.min(.45,fk/SR);let q=ph[U]+dt;if(q>=1)q-=1;ph[U]=q;const v=(2*q-1-blep(q,dt))*p.mid*U*.4;L+=v*.5;R+=v*.5;}}
   else if(eng==1){const pp=s.pp[k],pwm=.4*p.tex;for(let j=0;j<U;j++){const pw=.5+pwm*Math.sin(TP*.6*t+j*1.3+k),fr=fk*s.dm[j],dt=fr<SR*.45?fr/SR:.45;
     let q=pp[j]+dt;if(q>=1)q-=1;pp[j]=q;let r=q+pw;if(r>=1)r-=1;const v=(2*q-1-blep(q,dt))-(2*r-1-blep(r,dt));L+=v*s.pl[j]*.8;R+=v*s.pr[j]*.8;}}
   else{const H=CRH,a=s.ad[k],dd=s.cr/1200*.3,wd=s.wd*.8;for(let h=0;h<6;h++){const fr=fk*H[h]*(1+(h%2?dd:-dd));if(fr>SR*.45)continue;
     a[h]+=TP*fr/SR;if(a[h]>TP)a[h]-=TP;const g=(1-p.tex*.85*(.5+.5*Math.sin(TP*(.15+h*.13)*t+h+k+s.ev)))/(h+1.5);const v=Math.sin(a[h])*g*2.2,pn=(h%2?1:-1)*wd;L+=v*(1-pn)*.5;R+=v*(1+pn)*.5;}}}
  if(p.sub>0){s.sub+=f*.5/SR;if(s.sub>=1)s.sub-=1;const v=Math.sin(TP*s.sub)*p.sub*1.4;L+=v;R+=v;}
  const nn=1/Math.sqrt(s.cn.length*Math.max(1,U*.6));V.oL=L*nn;V.oR=R*nn;return 0;}};
