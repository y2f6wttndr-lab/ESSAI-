/* TAMBOUR·5 — INSTRUMENT : VOIX (architecture VOICE de JIANT)
 * Module intégré au registre TB_INSTRUMENT. Le DSP est copié mot pour mot du
 * worklet d'origine ; seuls SR, TP, clamp et rnd viennent de E.
 * Licence : GPL-3.0. Crédits : JIANT, klattsch (MIT), formants Klatt 1980 /
 * Hillenbrand et al. 1995. Voir CREDITS.md.
 */
TB_INSTRUMENT({
 id:'voix', n:'VOIX', court:'VOIX', pistes:'synthe', root:57, mix:{send:.3,level:.65},
 dsp: function (E) {
  const SR=E.SR,TP=E.TP,clamp=E.clamp,rnd=E.rnd;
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
 // français : nasales, eu, u, r uvulaire, j de « je », glides
 an:{t:'V',f:[650,1100,2550]},on:{t:'V',f:[500,900,2450]},in:{t:'V',f:[400,1600,2550]},un:{t:'V',f:[500,1400,2400]},
 oe:{t:'V',f:[500,1400,2400]},Y:{t:'V',f:[300,1800,2400]},
 R:{t:'F',v:1,f:[450,1500,1900],fr:[1300,1.2],a:.28},Z:{t:'F',v:1,f:[350,1700,2600],fr:[2600,1.6],a:.7},
 p:{t:'S',v:0,f:[400,900,2300],b:[1100,1],asp:1},b:{t:'S',v:1,f:[400,900,2300],b:[1100,1]},
 t:{t:'S',v:0,f:[400,1700,2700],b:[3800,1.5],asp:1},d:{t:'S',v:1,f:[400,1700,2700],b:[3800,1.5]},
 k:{t:'S',v:0,f:[300,2100,2500],b:[2100,2],asp:1},g:{t:'S',v:1,f:[300,2100,2500],b:[2100,2]},
 ch:{t:'A',v:0,f:[350,2000,2700],fr:[3100,1.6],a:1},ts:{t:'A',v:0,f:[350,1800,2700],fr:[6200,2.2],a:1},j:{t:'A',v:1,f:[350,2000,2700],fr:[2900,1.6],a:.7},
 s:{t:'F',v:0,f:[350,1700,2700],fr:[6000,2.5],a:1},sh:{t:'F',v:0,f:[350,1900,2600],fr:[3000,1.8],a:1},f:{t:'F',v:0,f:[350,1000,2300],fr:[5200,.5],a:.35},
 z:{t:'F',v:1,f:[350,1700,2700],fr:[5800,2.3],a:.7},th:{t:'F',v:0,f:[350,1400,2600],fr:[5000,.5],a:.25},x:{t:'F',v:0,f:[350,1300,2400],fr:[1500,1],a:.55},
 h:{t:'H',v:0,f:null},m:{t:'N',f:[250,1000,2200]},n:{t:'N',f:[250,1700,2600]},ny:{t:'N',f:[250,2000,2800]},ng:{t:'N',f:[250,2200,2600]},
 l:{t:'L',f:[360,1300,2800]},r:{t:'T',f:[450,1500,1900]},rr:{t:'R',f:[450,1500,1900]},y:{t:'G',f:[280,2250,3000]},w:{t:'G',f:[300,700,2200]},
 '-':{t:'HOLD'}};
const isV=p=>PH[p]&&PH[p].t=='V';
// --- texte → phonèmes, par langue ---
function g2pES(w){const o=[];w=w.replace(/ny/g,'ñ');for(let i=0;i<w.length;i++){const c=w[i],n=w[i+1]||'',n2=w[i+2]||'';
 if('aeiouáéíóú'.includes(c)){o.push({á:'a',é:'e',í:'i',ó:'o',ú:'u'}[c]||c);continue;}
 if(c=='ü'){o.push('u');continue;}
 if(c=='c'&&n=='h'){o.push('ch');i++;continue;}
 if(c=='l'&&n=='l'){o.push('y');i++;continue;}
 if(c=='r'&&n=='r'){o.push('rr');i++;continue;}
 if(c=='r'){o.push(i==0||'lns'.includes(w[i-1]||'')?'rr':'r');continue;}
 if(c=='q'&&n=='u'){o.push('k');i++;continue;}
 if(c=='g'&&n=='u'&&'ei'.includes(n2)){o.push('g');i++;continue;}
 if(c=='g'&&'ei'.includes(n)){o.push('x');continue;}
 if(c=='c'&&'ei'.includes(n)){o.push('s');continue;}
 if(c=='c'){o.push('k');continue;}
 if(c=='z'){o.push('s');continue;}if(c=='j'){o.push('x');continue;}if(c=='h')continue;if(c=='v'){o.push('b');continue;}
 if(c=='ñ'){o.push('ny');continue;}if(c=='x'){o.push('k','s');continue;}
 if(c=='y'){o.push(i==w.length-1?'i':'y');continue;}
 if(PH[c])o.push(c);}
 // voyelles faibles (i, u) collées à une voyelle forte → semi-voyelles (diphtongues)
 for(let i=0;i<o.length;i++){const p=o[i];if(p!='i'&&p!='u')continue;const pr=o[i-1],nx=o[i+1];
  if((nx=='a'||nx=='e'||nx=='o')||(pr=='a'||pr=='e'||pr=='o'))o[i]=p=='i'?'y':'w';}
 return o;}
function g2pJA(w){const o=[];let i=0;const V='aeiou';
 while(i<w.length){const c=w[i],n=w[i+1]||'';
  if(V.includes(c)){o.push(c=='u'?'U':c);i++;continue;}
  if(c==n&&c!='n'){o.push('-c');i++;continue;}
  const tri=w.substr(i,3),bi=w.substr(i,2);
  if(tri=='shi'){o.push('sh','i');i+=3;continue;}if(tri=='chi'){o.push('ch','i');i+=3;continue;}if(tri=='tsu'){o.push('ts','U');i+=3;continue;}
  if(bi=='fu'){o.push('f','U');i+=2;continue;}if(bi=='sh'||bi=='ch'){o.push(bi);i+=2;continue;}
  if(c=='n'&&!V.includes(n)&&n!='y'){o.push('n','#');i++;continue;}
  if(n=='y'){o.push(c=='r'?'r':c,'y');i+=2;continue;}
  if(c=='r'){o.push('r');i++;continue;}if(c=='j'){o.push('j');i++;continue;}
  if(PH[c])o.push(c);i++;}return o;}
function g2pFR(w){let s=String(w||'').toLowerCase().replace(/[’']/g,'').replace(/œ/g,'oe').replace(/æ/g,'e');
 // exceptions utiles (mots très fréquents ou irréguliers)
 const EX={et:['e'],est:['eh'],cest:['s','eh'],sept:['s','eh','t'],six:['s','i','s'],dix:['d','i','s'],huit:['w','i','t'],deux:['d','oe'],
  trois:['t','R','w','a'],un:['un'],une:['Y','n'],homme:['o','m'],femme:['f','a','m'],monsieur:['m','Y','s','y','oe'],oui:['w','i'],
  non:['n','on'],cinq:['s','in','k'],les:['l','e'],des:['d','e'],ces:['s','e'],mes:['m','e'],tes:['t','e'],ses:['s','e'],
  ville:['v','i','l'],mille:['m','i','l'],tranquille:['t','R','an','k','i','l']};
 if(EX[s])return EX[s].slice();
 // fin muette AVANT les accents : « synthé » garde son é, « porte » perd son e (et fait sonner le t)
 let garde=0;
 if(s.length>2&&/[^éèêë]es$/.test(s)){s=s.slice(0,-1);garde=1;}
 if(s.length>2&&/e$/.test(s)){s=s.slice(0,-1);garde=1;}
 if(!garde&&s.length>1){
  for(let k=0;k<3;k++){const d=s[s.length-1],av=s[s.length-2]||'';
   if('stdxz'.includes(d)||d==='p'){s=s.slice(0,-1);continue;}
   if(d==='c'&&'nmr'.includes(av)){s=s.slice(0,-1);continue;}
   if(d==='g'&&'nm'.includes(av)){s=s.slice(0,-1);continue;}break;}
  // infinitif en -er : « chanter » → « chanté » (mer, hier, hiver, fer, cher gardent leur r)
  if(/er$/.test(s)&&s.length>=5&&!/(eur|ier|ver|mer|fer|cher)$/.test(s)){s=s.slice(0,-2)+'e';garde=2;}}
 s=s.replace(/[àâä]/g,'a').replace(/[é]/g,'1').replace(/[èêë]/g,'E').replace(/[îï]/g,'i').replace(/[ôö]/g,'o')
  .replace(/[ùûü]/g,'u').replace(/ç/g,'s').replace(/ÿ/g,'i');
 const o=[],V='aeiouyE1',voy=(k)=>k>=0&&k<s.length&&V.includes(s[k]),n=s.length;
 for(let i=0;i<n;i++){const c=s[i],n1=s[i+1]||'',n2=s[i+2]||'',n3=s[i+3]||'';
  if(c==='c'&&n1==='h'){o.push('sh');i++;continue;}
  if(c==='p'&&n1==='h'){o.push('f');i++;continue;}
  if(c==='t'&&n1==='h'){o.push('t');i++;continue;}
  if(c==='g'&&n1==='n'){o.push('ny');i++;continue;}
  if(c==='q'&&n1==='u'){o.push('k');i++;continue;}
  if(c==='g'&&n1==='u'&&'eiyE'.includes(n2)){o.push('g');i++;continue;}
  if((c==='a'||c==='e'||c==='o')&&n1==='i'&&n2==='l'){o.push(c==='a'?'a':c==='e'?'eh':'w','y');i+=2;continue;}
  if(c==='e'&&n1==='u'&&n2==='i'&&n3==='l'){o.push('oe','y');i+=3;continue;}
  if(c==='i'&&n1==='l'&&n2==='l'){o.push('i','y');i+=2;continue;}
  if(c==='t'&&n1==='i'&&n2==='o'&&n3==='n'){o.push('s','y','on');i+=3;continue;}
  if(s.startsWith('eau',i)){o.push('o');i+=2;continue;}
  if(c==='i'&&n1==='e'&&n2==='n'){o.push('y','in');i+=2;continue;}
  if(c==='o'&&n1==='i'&&n2==='n'){o.push('w','in');i+=2;continue;}
  if((c==='a'||c==='e')&&n1==='i'&&n2==='n'){o.push('in');i+=2;continue;}
  if('ae'.includes(c)&&(n1==='n'||n1==='m')&&(i+2>=n||!V.includes(n2)&&n2!==n1)){o.push('an');i++;continue;}
  if(c==='o'&&(n1==='n'||n1==='m')&&(i+2>=n||!V.includes(n2)&&n2!==n1)){o.push('on');i++;continue;}
  if((c==='i'||c==='y')&&(n1==='n'||n1==='m')&&(i+2>=n||!V.includes(n2)&&n2!==n1)){o.push('in');i++;continue;}
  if(c==='u'&&(n1==='n'||n1==='m')&&(i+2>=n||!V.includes(n2)&&n2!==n1)){o.push('un');i++;continue;}
  if(c==='o'&&n1==='i'){o.push('w','a');i++;continue;}
  if(c==='a'&&n1==='u'){o.push('o');i++;continue;}
  if(c==='e'&&n1==='u'){o.push('oe');i++;continue;}
  if((c==='a'||c==='e')&&n1==='i'){o.push('eh');i++;continue;}
  if(c==='o'&&n1==='u'){o.push('u');i++;continue;}
  if(c==='a'&&n1==='y'){o.push('eh','i');i++;continue;}
  if(c==='o'&&n1==='y'){o.push('w','a','i');i++;continue;}
  if(c==='u'&&n1==='i'){o.push('Y','i');i++;continue;}
  if(c==='y'&&i===0&&voy(1)){o.push('y');continue;}
  if(c==='y'){o.push('i');continue;}
  if(c==='a'){o.push('a');continue;}
  if(c==='E'){o.push('eh');continue;}
  if(c==='1'){o.push('e');continue;}
  if(c==='e'){o.push(i===n-1?(garde===2?'e':'ax'):'e');continue;}
  if(c==='i'){o.push('i');continue;}
  if(c==='o'){o.push('o');continue;}
  if(c==='u'){o.push('Y');continue;}
  if(c==='c'){o.push(n1&&'eiyE1'.includes(n1)?'s':'k');continue;}
  if(c==='g'){o.push(n1&&'eiyE1'.includes(n1)?'Z':'g');continue;}
  if(c==='j'){o.push('Z');continue;}
  if(c==='s'){o.push(voy(i-1)&&voy(i+1)?'z':'s');continue;}
  if(c==='r'){o.push('R');continue;}
  if(c==='x'){o.push('k','s');continue;}
  if(c==='h')continue;
  if(c==='w'){o.push('w');continue;}
  if(c===n1)continue;
  if('bdfklmnptvz'.includes(c))o.push(c);}
 return o;}
function g2pEN(w){const o=[];const R=[['tion',['sh','ax','n']],['igh',['aa','i']],['ough',['ao']],['th',['th']],['sh',['sh']],['ch',['ch']],['ph',['f']],['ck',['k']],['ng',['ng']],['qu',['k','w']],['wh',['w']],
 ['ee',['i']],['ea',['i']],['oo',['u']],['ou',['ah','u']],['ow',['o','u']],['ai',['e','i']],['ay',['e','i']],['oy',['o','i']],['oi',['o','i']],['er',['er']],['ir',['er']],['ur',['er']],['ar',['aa','r']],['or',['ao','r']]];
 const magic=/^[aeiou][bcdfgklmnprstvz]e$/;
 for(let i=0;i<w.length;){let hit=0;for(const[s,p]of R)if(w.startsWith(s,i)){o.push(...p);i+=s.length;hit=1;break;}if(hit)continue;
  const c=w[i],m3=w.substr(i,3);
  if('aeiou'.includes(c)){if(magic.test(m3)&&i+3==w.length){o.push({a:'e',e:'i',i:'aa',o:'o',u:'u'}[c]);if(c=='i')o.push('i');o.push(m3[1]=='c'?'s':m3[1]=='g'?'j':m3[1]);i+=3;continue;}
   o.push({a:'ae',e:'eh',i:'ih',o:'aa',u:'ah'}[c]);i++;continue;}
  if(c=='y'){o.push(i==0?'y':'i');i++;continue;}if(c=='c'){o.push('eiy'.includes(w[i+1]||'')?'s':'k');i++;continue;}
  if(c=='x'){o.push('k','s');i++;continue;}if(c=='e'&&i==w.length-1){i++;continue;}
  if(c=='r'){o.push('r');i++;continue;}if(c=='j'){o.push('j');i++;continue;}if(PH[c])o.push(c);i++;}
 return o;}
function syllabify(ph){const out=[];let cur={on:[],v:null,co:[]},pend=[];
 const push=()=>{if(cur.v)out.push(cur);cur={on:[],v:null,co:[]};};
 for(let i=0;i<ph.length;i++){const p=ph[i];
  if(p=='|'){if(cur.v){cur.co.push(...pend);pend=[];push();}continue;}
  if(p=='-'){push();out.push({on:[],v:'-',co:[]});continue;}
  if(p=='#'){if(cur.v){cur.co.push(...pend);pend=[];push();}continue;}
  if(p=='-c'){if(cur.v){cur.co.push('t');}continue;}
  if(isV(p)){if(cur.v){// consonnes entre deux voyelles : la dernière (ou un groupe valide) va à la syllabe suivante
    let k=pend.length;if(k>=2){const cl=pend[k-2]+pend[k-1];k=/^(p|b|t|d|k|g|f)(l|r)$/.test(cl)?k-2:k-1;}else k=k?k-1:0;
    cur.co.push(...pend.slice(0,k));const on=pend.slice(k);push();cur.on=on;}else cur.on=pend.slice();
   pend=[];cur.v=p;continue;}
  pend.push(p);}
 if(cur.v){cur.co.push(...pend);push();}return out;}
function lyricToSyl(text,lang){const fr=lang==4;if(fr)text=String(text||'').replace(/[’']/g,'_');text=(text||'').toLowerCase().replace((fr?/[^a-zàâäéèêëîïôöùûüÿçœñ_\- ]/g:/[^a-zñáéíóúü_\- ]/g),' ');const ph=[];
 for(const word of text.split(/\s+/).filter(Boolean)){const parts=word.split('_');parts.forEach((w,j)=>{
  const chunks=w.split(/(-)/);for(const c of chunks){if(c=='-'){ph.push('-');continue;}if(!c)continue;ph.push(...(lang==4?g2pFR(c):lang==3?g2pJA(c):lang==2?g2pEN(c):g2pES(c)));}});ph.push('|');}
 return syllabify(ph);}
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
  VOIX.syl=lyricToSyl;
  return VOIX;
 }
});
