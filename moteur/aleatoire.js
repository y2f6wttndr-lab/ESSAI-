/* TAMBOUR·5 — génération aléatoire : « aléatoire complet » ou « aléatoire dans un style »
 * Chaque style est une plage de valeurs par paramètre (données, pas de code en dur).
 * Batterie : 14 styles de son + 6 caractères (sec, rond, électro, vintage, lo-fi, acoustique).
 * Voix, animaux, nappes, FM : styles propres à chaque module, et presets complets (APRE, VPRE, NPRE, FPRE).
 * Chaque preset porte son style (APRE_STYLE, VPRE_STYLE, ou le champ style) : le bouton STYLE le reprend.
 * Les noms de presets ANIMAL reprennent ceux de JIANT ; les valeurs sont les nôtres (réglées à l'oreille).
 */
const TB_STYLES=(()=>{
const R=TB_RNG.random,rr=(a,b)=>a+R()*(b-a),pick=a=>a[R()*a.length|0],ri=(a,b)=>Math.floor(rr(a,b+1));
// valeur d'une plage : [a,b] = tirage entre a et b ; liste de plus de 2 éléments = choix ; {p:[...]} = choix
const INTK=new Set(['uni','uniN','eng','chord','inv','lang','lyric','vmode','alg','group','mode','poly']);
// tirage élargi (w > 1) : la plage du style est agrandie de part et d'autre de son milieu, dans les bornes naturelles du réglage
const wval=(v,k,w)=>{if(!(w>1)||!Array.isArray(v)||v.length!==2||typeof v[0]!='number')return val(v,k);const[a,b]=v,m=(a+b)/2,unit=a>=-1&&b<=1;
 const hw=Math.max((b-a)/2*w,(unit?.07:Math.abs(m)*.12)*(w-1));let x=rr(m-hw,m+hw);
 if(a>=0)x=Math.max(unit?0:a*.35,x);if(unit)x=Math.max(-1,Math.min(1,x));if(a>=0&&b<=1)x=Math.min(1,x);if(b>1&&a>=0)x=Math.min(x,b*1.8);return INTK.has(k)?Math.round(x):x;};
const val=(v,k)=>{if(v&&v.p)return pick(v.p);if(!Array.isArray(v))return v;if(typeof v[0]=='string'||v.length>2||typeof v[0]=='object')return pick(v);const x=rr(v[0],v[1]);return INTK.has(k)?Math.round(x):x;};
/* ---------------- BATTERIE ---------------- */
// a : [algorithme, modes possibles] ; r : plages des paramètres (0..1)
const DRUM={
 kick:   {n:'Kick',a:[['fold',[0,1,2]],['simple',[0,1,2]],['wt',[0,1,2]],['reso',[1]]],r:{tune:[.08,.3],decay:[.3,.6],p1:[0,.6],p2:[.3,.8],click:[0,.5],punch:[.1,.6],pcurve:[.3,.8],sat:[0,.35],noise:0,crush:0,filt:0,cutoff:[.8,1]}},
 snare:  {n:'Snare',a:[['reso',[0,2]],['slap',[0,1]],['karplus',[2]]],r:{tune:[.3,.6],decay:[.25,.5],p1:[.3,.8],p2:[.25,.6],noise:[0,.6],ndec:[.2,.45],ncol:[.55,.8],click:[0,.3],punch:[0,.5],sat:[0,.3]}},
 clap:   {n:'Clap',a:[['clap',[0,1,2]],['slap',[1,2]]],r:{tune:[.25,.6],decay:[.25,.5],p1:[.3,.9],p2:[.1,.5],noise:0,click:0,punch:[0,.3]}},
 hit:    {n:'Hit',a:[['ntone',[0,2]],['metal',[0,1]],['fold',[2]],['zap',[1]]],r:{tune:[.3,.8],decay:[.1,.35],p1:[.2,.8],p2:[.2,.8],click:[.2,.7],punch:[.3,.8],sat:[0,.4]}},
 tom:    {n:'Tom',a:[['complex',[0,1]],['fold',[0,1]],['simple',[0,1]],['wt',[3,4,5]]],r:{tune:[.25,.55],decay:[.35,.6],p1:[.1,.5],p2:[.2,.5],pcurve:[.2,.6],click:[0,.3]}},
 hat:    {n:'Hat',a:[['nhat',[0,1,2]],['achat',[0,1]],['ntone',[1]]],r:{tune:[.35,.75],decay:[.05,.35],p1:[.3,.9],p2:[0,.2],filt:2,cutoff:[.4,.7]}},
 ahat:   {n:'Hi-hat acoustique',a:[['achat',[0,1,2]]],r:{tune:[.45,.85],decay:[.08,.55],p1:[.45,.95],p2:[.15,.75],click:[.1,.45],noise:[0,.2],sat:[0,.12],var:[.05,.25],filt:2,cutoff:[.5,.9]}},
 snap:   {n:'Snap (doigts)',a:[['snap',[0]]],r:{tune:[.35,.7],decay:[.1,.35],p1:[.3,.9],p2:[.1,.6]}},
 beatbox:{n:'Beatbox',a:[['bbox',[0,1,2,3,4,5,6,7]]],r:{tune:[.1,.6],decay:[.2,.5],p1:[0,1],p2:[.2,.8],sat:[0,.2]}},
 metal:  {n:'Métal',a:[['metal',[0,1,2,3]],['ntone',[1,2]]],r:{tune:[.2,.8],decay:[.35,.75],p1:[.1,.9],p2:[.3,.9],send:[.1,.4]}},
 bois:   {n:'Bois',a:[['bois',[0,1,2,3]]],r:{tune:[.2,.7],decay:[.2,.55],p1:[.3,1],p2:[.2,.8]}},
 rim:    {n:'Rim',a:[['snap',[2]],['bois',[1]],['karplus',[1]]],r:{tune:[.4,.75],decay:[.05,.25],p1:[.3,.9],p2:[.2,.7],click:[.1,.5]}},
 perc:   {n:'Perc',a:[['karplus',[0,1,2]],['bois',[0,3]],['complex',[2]],['snap',[1]]],r:{tune:[.3,.8],decay:[.15,.45],p1:[.2,.8],p2:[.2,.8]}},
 foley:  {n:'Foley',a:[['foley',[0,1,2,3]]],r:{tune:[.2,.8],decay:[.2,.6],p1:[.1,.9],p2:[.1,.9]}},
 synth:  {n:'Perc synth',a:[['zap',[0,1,2,3]],['complex',[2]],['fold',[2]]],r:{tune:[.15,.7],decay:[.15,.5],p1:[.1,.9],p2:[0,1],sat:[0,.5],crush:[0,.25]}},
 /* ---- [AMBIANCES] styles de genre, un par rôle ----
  * Les sections TECHNO, DRUM & BASS, BOOMBAP, TRAP, HOUSE et ROCK de MÉMOIRE › AMBIANCES tirent leurs quatre batteries
  * ici (moteur.js, table AMB) : le kick en T1, la percussion en T2, la caisse claire en T3, les charleston en T4.
  * Ce sont des styles ordinaires : ils restent choisissables à la main (STYLE de l'écran d'édition) et le bouton
  * SON DANS LE STYLE les reprend, élargis (w) comme les autres. Plages réglées à l'oreille, par genre. */
 // KICKS — tune : plus bas = plus de sub ; decay : .3 ≈ 66 ms, .5 ≈ 205 ms, .7 ≈ 640 ms ; pcurve bas = chute de hauteur lente (le « boom »)
 // (decay donné ici en constante de temps : la durée du coup vaut environ 7 fois cette valeur, plafonnée à 4 s par le moteur)
 technokick:  {n:'Techno kick',  a:[['fold',[0,1]],['simple',[0]],['wt',[1]]],
  r:{tune:[.09,.2],decay:[.3,.46],p1:[.05,.3],p2:[.35,.7],click:[.12,.4],punch:[.6,.9],pcurve:[.2,.5],sat:[.15,.45],noise:[0,.08],cutoff:[.85,1]}},
 housekick:   {n:'House kick',   a:[['simple',[0]],['fold',[0]],['wt',[0]]],
  r:{tune:[.07,.18],decay:[.32,.48],p1:[.05,.25],p2:[.45,.8],click:[.08,.28],punch:[.45,.8],pcurve:[.2,.45],sat:[.08,.3],noise:0,cutoff:[.8,1]}},
 trapkick:    {n:'Trap 808',     a:[['simple',[0,1]],['wt',[3]],['fold',[0]]],
  r:{tune:[.03,.12],decay:[.46,.62],p1:[0,.18],p2:[.15,.45],click:[0,.12],punch:[.15,.45],pcurve:[.1,.35],sat:[.12,.45],noise:0,cutoff:[.9,1]}},
 boombapkick: {n:'Boombap kick', a:[['fold',[1,2]],['simple',[1]],['wt',[2,5]]],
  r:{tune:[.08,.2],decay:[.34,.5],p1:[.2,.5],p2:[.35,.65],click:[.02,.2],punch:[.35,.7],pcurve:[.3,.6],sat:[.15,.45],noise:[0,.12],ndec:[.05,.2],ncol:[.3,.6],crush:[0,.2],cutoff:[.7,.95]}},
 dnbkick:     {n:'DnB kick',     a:[['fold',[0,2]],['simple',[0]],['wt',[0]]],
  r:{tune:[.08,.19],decay:[.26,.4],p1:[.05,.3],p2:[.4,.75],click:[.1,.35],punch:[.5,.85],pcurve:[.35,.7],sat:[.1,.35],noise:0,cutoff:[.85,1]}},
 rockkick:    {n:'Rock kick',    a:[['fold',[1]],['simple',[1]],['wt',[4]]],
  r:{tune:[.1,.24],decay:[.28,.44],p1:[.15,.45],p2:[.35,.7],click:[.15,.4],punch:[.3,.65],pcurve:[.45,.75],sat:[0,.2],noise:[.05,.25],ndec:[.05,.2],ncol:[.4,.7],send:[.05,.2],cutoff:[.75,1]}},
 // CAISSES CLAIRES — reso 0 : timbre + filet de bruit (p1 = couleur du bruit, p2 = tenue du bruit) ; slap : frottement
 // (slap allonge le coup de p1 × 1,5 s : on le garde au boombap, où le grain 12 bits fait le disque, pas au DnB ni au rock)
 dnbsnare:    {n:'DnB snare',    a:[['reso',[0]]],
  r:{tune:[.3,.5],decay:[.18,.32],p1:[.45,.8],p2:[.18,.4],click:[.1,.32],punch:[.4,.75],pcurve:[.4,.7],sat:[.15,.4],noise:[.2,.45],ndec:[.08,.2],ncol:[.5,.8],cutoff:[.7,.95]}},
 boombapsnare:{n:'Boombap snare',a:[['reso',[0]],['slap',[2]]],
  r:{tune:[.22,.42],decay:[.22,.4],p1:[.15,.4],p2:[.3,.55],click:[.02,.18],punch:[.25,.55],pcurve:[.45,.75],sat:[.12,.35],noise:[.2,.5],ndec:[.12,.3],ncol:[.35,.65],crush:[0,.18],cutoff:[.6,.9]}},
 trapsnare:   {n:'Trap snare',   a:[['snap',[0]],['clap',[0,2]],['ntone',[1]]],
  r:{tune:[.3,.6],decay:[.12,.28],p1:[.4,.85],p2:[.1,.4],click:[.05,.25],punch:[.3,.65],sat:[.1,.35],noise:[.1,.35],ndec:[.06,.18],ncol:[.55,.9],cutoff:[.8,1]}},
 rocksnare:   {n:'Rock snare',   a:[['reso',[0]]],
  r:{tune:[.26,.45],decay:[.22,.4],p1:[.3,.65],p2:[.25,.5],click:[.05,.25],punch:[.2,.5],pcurve:[.5,.8],sat:[0,.18],noise:[.25,.55],ndec:[.15,.35],ncol:[.45,.8],send:[.1,.3],cutoff:[.75,1]}},
 // CLAPS
 technoclap:  {n:'Techno clap',  a:[['clap',[0,1]]],
  r:{tune:[.45,.75],decay:[.14,.3],p1:[.55,.95],p2:[.05,.3],click:[.05,.2],punch:[.2,.5],sat:[.05,.3],cutoff:[.8,1]}},
 houseclap:   {n:'House clap',   a:[['clap',[0,2]]],
  r:{tune:[.3,.55],decay:[.25,.42],p1:[.2,.65],p2:[.15,.45],punch:[.1,.35],sat:[.05,.25],send:[.08,.25],cutoff:[.7,.95]}}};
const CHAR={
 sec:       {n:'Sec',f:p=>{p.decay*=.6;p.punch=Math.max(p.punch,.4);p.send=0;}},
 rond:      {n:'Rond',f:p=>{p.click=0;p.pcurve=Math.min(p.pcurve,.35);p.sat*=.3;p.punch*=.5;}},
 electro:   {n:'Électro',f:p=>{p.sat=Math.max(p.sat,rr(.2,.5));p.click=Math.max(p.click,.25);p.noise*=.5;}},
 vintage:   {n:'Vintage',f:p=>{p.crush=rr(.12,.3);p.cutoff=Math.min(p.cutoff,rr(.6,.8));p.sat=Math.max(p.sat,.15);}},
 lofi:      {n:'Lo-fi',f:p=>{p.crush=rr(.35,.7);p.cutoff=Math.min(p.cutoff,rr(.45,.7));p.var=Math.max(p.var,.3);}},
 acoustique:{n:'Acoustique',f:p=>{p.sat*=.2;p.crush=0;p.noise=Math.max(p.noise,rr(.1,.35));p.var=Math.max(p.var,rr(.2,.45));p.send=Math.max(p.send,rr(.05,.25));}},
 // [AMBIANCES] deux caractères de plus, pour les sections de genre : CLUB (techno, house, drum & bass) et SUB (trap).
 club:      {n:'Club',f:p=>{p.click=Math.max(p.click,rr(.2,.45));p.punch=Math.max(p.punch,rr(.5,.8));p.sat=Math.max(p.sat,rr(.2,.45));p.noise*=.4;p.decay=Math.min(1,p.decay*.9);}},
 sub:       {n:'Sub',f:p=>{p.click*=.3;p.pcurve=Math.min(p.pcurve,.3);p.sat=Math.max(p.sat,rr(.15,.35));p.punch*=.65;p.decay=Math.min(1,p.decay*1.12);}}};
function genDrum(kv,style,ch,ALG,w){const AI={};ALG.forEach((a,i)=>AI[a.id]=i);const p=kv.p;
 const base={tune:.5,decay:.4,p1:.5,p2:.5,click:0,punch:0,pcurve:.5,sat:0,noise:0,ndec:.3,ncol:.6,crush:0,var:0,cutoff:1,drive:p.drive,send:p.send};
 if(!style||!DRUM[style]){// aléatoire complet
  kv.algo=R()*ALG.length|0;kv.mode=R()*ALG[kv.algo].modes.length|0;
  Object.assign(p,{tune:R(),decay:rr(.1,.75),p1:R(),p2:R(),click:R()<.4?rr(0,.6):0,punch:R()<.5?rr(0,.7):0,pcurve:R(),sat:R()<.4?rr(0,.5):0,
   noise:R()<.35?rr(0,.6):0,ndec:rr(.1,.5),ncol:rr(.3,.95),crush:R()<.2?rr(0,.6):0,var:R()<.4?rr(0,.4):0,cutoff:rr(.55,1),drive:R()<.6?rr(0,.35):rr(.35,.7)});
  kv.filt=R()<.8?0:R()<.5?1:2;}
 else{const S=DRUM[style],[id,ms]=pick(S.a);kv.algo=AI[id];kv.mode=pick(ms);Object.assign(p,base);
  for(const k in S.r){if(k=='filt'){kv.filt=S.r.filt;continue;}p[k]=wval(S.r[k],k,w);}
  if(w>1.6){if(R()<.35)p.sat=Math.max(p.sat,rr(.1,.5));if(R()<.25)p.crush=rr(.05,.4);if(R()<.3)p.noise=Math.max(p.noise,rr(.05,.4));if(R()<.4)p.pcurve=R();if(R()<.3)p.var=rr(.1,.5);}
  if(S.r.filt==null)kv.filt=0;}
 if(ch&&CHAR[ch])CHAR[ch].f(p);
 for(const k in p)if(typeof p[k]=='number')p[k]=Math.max(0,Math.min(1,p[k]));
 kv.style=style||'';kv.char=ch||'';return kv;}

/* ---------------- TB-303 : styles de preset (plages de réglages) ---------------- */
// Mêmes clés que les réglages du module TB-303 (acut/ares) ; cut/res sont les alias historiques
// utilisés par les générateurs de sons intelligents. wave est un choix (scie/carré), pas une plage.
const STY_303={
 acid:    {n:'Acid 303', cut:[.3,.7], res:[.5,.85], envm:[.4,.8], adec:[.2,.5], acc:[.4,.8], dist:[.1,.35], glide:[.03,.12], wave:[0,1]},
 squelch: {n:'Squelch',  cut:[.4,.8], res:[.6,.9],  envm:[.5,.9], adec:[.15,.4],acc:[.5,.9], dist:[.15,.4], glide:[.05,.15], wave:[0]},
 deep:    {n:'Deep 303', cut:[.2,.5], res:[.4,.7],  envm:[.3,.6], adec:[.3,.6], acc:[.3,.6], dist:[.05,.2], glide:[.04,.1],  wave:[0]}};

/* ---------------- ANIMAUX : presets (noms JIANT, valeurs TAMBOUR·5) ---------------- */
// MODE 0 CMOS · 1 PULSE · 2 WHSTL · 3 WING · 4 GLOTT ; GROUP : 0 HOLD, 1 TRILL, 2 1+1, 3 1+2, 4 1+3, 5 2+2, 6 2+4, 7 3+3, 8 3+9, 9 4+4, 10 6+6, 11 8+8 ...
const APRE={
 'CMOS BIRD':  {mode:0,fm:20,rate:4,cap:.25,hyst:.35,touch:0,couple:0,cgroup:0,root:72},
 'CMOS TRILL': {mode:0,fm:12,rate:18,cap:.5,hyst:.25,touch:.05,couple:.1,cgroup:0,root:74},
 'CMOS MONKEY':{mode:0,fm:26,rate:3,cap:.6,hyst:-.4,touch:.15,couple:.4,cgroup:.8,root:67},
 'CMOS BUG':   {mode:0,fm:6,rate:22,cap:.2,hyst:.1,touch:.3,couple:.6,cgroup:.3,root:79},
 'CRICKET':    {mode:1,click:1,q:.92,detune:.05,rate:24,group:8,temp:22,size:0,sweep:0,root:96},
 'TREE CRICKT':{mode:1,click:1,q:.95,detune:.03,rate:40,group:1,temp:22,size:0,sweep:0,root:91},
 'KATYDID':    {mode:1,click:.5,q:.3,detune:.4,rate:12,group:7,temp:22,size:0,sweep:0,root:98},
 'CICADA':     {mode:1,click:.83,q:.5,detune:.6,rate:30,group:0,temp:28,size:0,sweep:.05,root:88},
 'TREEFROG':   {mode:1,click:.83,q:.55,detune:.15,rate:10,group:4,temp:22,size:0,sweep:0,root:74},
 'TOAD':       {mode:1,click:.66,q:.35,detune:.25,rate:14,group:1,temp:18,size:0,sweep:0,root:55},
 'BULLFROG':   {mode:1,click:.5,q:.4,detune:.3,rate:5,group:3,temp:20,size:-5,sweep:-.1,root:60},
 'CANARY':     {mode:2,press:.85,chaos:.08,size:0,sweep:.25,rate:14,group:1,temp:22,root:88},
 'CARDINAL':   {mode:2,press:.8,chaos:.05,size:0,sweep:-.5,rate:5,group:6,temp:22,root:84},
 'DOVE':       {mode:2,press:.55,chaos:.03,size:0,sweep:-.12,rate:1.6,group:3,temp:22,root:60},
 'OWL':        {mode:2,press:.6,chaos:.06,size:0,sweep:-.1,rate:1.3,group:5,temp:22,root:60},
 'PEEPER':     {mode:2,press:.75,chaos:.04,size:0,sweep:.35,rate:2.5,group:4,temp:20,root:86},
 'BAT':        {mode:2,press:.9,chaos:.1,size:12,sweep:-.6,rate:9,group:9,temp:22,root:96},
 'MOSQUITO':   {mode:3,buzz:.7,drift:.4,dopplr:.4,rate:.25,group:0,temp:22,size:0,root:90},
 'BEE':        {mode:3,buzz:.5,drift:.3,dopplr:.6,rate:.4,group:0,temp:22,size:0,root:69},
 'FLY':        {mode:3,buzz:.6,drift:.7,dopplr:.8,rate:.6,group:2,temp:22,size:0,root:79},
 'WOLF':       {mode:4,mouth:.45,rough:.05,air:.2,sweep:.25,rate:.35,group:0,size:-6,root:67},
 'DOG BARK':   {mode:4,mouth:.8,rough:.6,air:.35,sweep:.15,rate:3.5,group:5,size:-2,root:57},
 'ROAR':       {mode:4,mouth:.9,rough:.85,air:.5,sweep:-.1,rate:.6,group:0,size:-14,root:48},
 'PURR':       {mode:4,mouth:.2,rough:.5,air:.45,sweep:0,rate:24,group:1,size:-8,root:36},
 'BIRD GLASS':{mode:2,press:.95,chaos:.04,size:2,sweep:.6,rate:20,group:1,temp:22,root:98},
 'FROG METAL':{mode:1,click:.9,q:.65,detune:.2,rate:9,group:6,temp:20,size:-2,sweep:.1,root:50},
 'INSECT 2':{mode:1,click:.7,q:.4,detune:.5,rate:34,group:2,temp:22,size:0,sweep:.15,root:92},
 'BEAST 2':{mode:4,mouth:.75,rough:.9,air:.3,sweep:-.3,rate:.45,group:3,size:-10,root:43},
 'SONAR':{mode:2,press:.92,chaos:.02,size:18,sweep:.55,rate:3,group:0,temp:22,root:84},
 'NIGHT BIRD':{mode:2,press:.5,chaos:.02,size:0,sweep:.05,rate:1.1,group:6,temp:18,root:64},
 'GLASS FROG':{mode:1,click:.9,q:.8,detune:.1,rate:6,group:2,temp:22,size:3,sweep:.05,root:79},
 'IRON BEAST':{mode:4,mouth:.8,rough:.95,air:.25,sweep:-.2,rate:.3,group:4,size:-18,root:40},
 'DEEP WHALE':{mode:4,mouth:.3,rough:.2,air:.6,sweep:.4,rate:.18,group:0,size:-24,root:33}};
// style de chaque preset ANIMAL (le bouton STYLE le reprend) : même famille que les listes pre d'ASTY
const APRE_STYLE={
 'CMOS BIRD':'oiseau','CMOS TRILL':'oiseau','CMOS MONKEY':'machine','CMOS BUG':'machine',
 'CRICKET':'insecte','TREE CRICKT':'insecte','KATYDID':'insecte','CICADA':'insecte','INSECT 2':'insecte',
 'TREEFROG':'grenouille','TOAD':'grenouille','BULLFROG':'grenouille','PEEPER':'grenouille','FROG METAL':'grenouille','GLASS FROG':'grenouille',
 'CANARY':'oiseau','CARDINAL':'oiseau','DOVE':'oiseau','OWL':'oiseau','BIRD GLASS':'oiseau','NIGHT BIRD':'oiseau',
 'BAT':'vol','MOSQUITO':'vol','BEE':'vol','FLY':'vol',
 'WOLF':'mammifere','DOG BARK':'mammifere','ROAR':'mammifere','PURR':'mammifere','BEAST 2':'mammifere','DEEP WHALE':'mammifere',
 'IRON BEAST':'machine','SONAR':'machine'};
const ASTY={
 oiseau:{n:'Oiseau',pre:['CMOS BIRD','CMOS TRILL','CANARY','CARDINAL','DOVE','OWL','PEEPER','NIGHT BIRD']},
 insecte:{n:'Insecte',pre:['CRICKET','TREE CRICKT','KATYDID','CICADA','CMOS BUG','INSECT 2']},
 grenouille:{n:'Grenouille',pre:['TREEFROG','TOAD','BULLFROG','PEEPER','GLASS FROG','FROG METAL']},
 mammifere:{n:'Mammifère',pre:['WOLF','DOG BARK','ROAR','PURR','CMOS MONKEY','DEEP WHALE']},
 vol:{n:'En vol',pre:['MOSQUITO','BEE','FLY','BAT']},
 machine:{n:'Machine CMOS',pre:['CMOS BIRD','CMOS TRILL','CMOS MONKEY','CMOS BUG','SONAR','IRON BEAST'],j:.5}};
/* ---------------- VOIX ---------------- */
const WORDS={1:['sol','luna','mar','cielo','amor','noche','fuego','camino','sueño','viento','agua','flor','canto','alma'],2:['love','night','sea','sky','road','dream','fire','light','home','rain','gold','time'],3:['sora','umi','yume','hikari','kaze','hana','tsuki','kokoro','ame','yoru'],4:['vie','nuit','mer','ciel','route','rêve','feu','lumière','maison','pluie','or','temps','amour','voix']};
const VSTY={
 fr:     {n:'Voix FR',r:{lang:4,lyric:0,buzz:[.4,.75],breath:[.08,.25],reso:[.45,.75],artic:[.55,.9],cons:[.35,.7],shift:[-.25,.3],vmode:2,glide:[.03,.1]}},
 voyelle:{n:'Voyelle',r:{lang:0,vowel:[0,1],vowel2:[0,1],talk:[0,.3],buzz:[.3,.7],breath:[0,.25],reso:[.3,.8],rand:[0,.3],shift:[-.3,.3],vmode:0}},
 parle:  {n:'Parlé',r:{lang:0,vowel:[0,1],vowel2:[0,1],talk:[.55,.95],buzz:[.3,.6],breath:[.1,.3],reso:[.4,.7],rand:[.2,.5],shift:[-.3,.3],vmode:0}},
 choeur: {n:'Chœur',r:{lang:0,vowel:[.3,.9],vowel2:[.3,.9],talk:[0,.25],buzz:[.25,.5],breath:[.1,.3],reso:[.4,.8],rand:[.3,.6],vmode:3,uniN:[3,6],uniDet:[6,18],img:[.7,1],atk:[.1,.4],rel:[.4,1]}},
 chuchote:{n:'Chuchoté',r:{lang:0,vowel:[0,1],vowel2:[0,1],talk:[0,.6],buzz:[0,.2],breath:[.8,1],reso:[.5,.9],rand:[0,.3]}},
 robot:  {n:'Robot',r:{lang:2,lyric:0,buzz:[.9,1],breath:[0,.1],reso:[.6,.9],rand:0,artic:[.8,1],shift:[-.2,.2],vmode:1,glide:0}},
 chant:  {n:'Chant (mots)',r:{lang:[1,2,3,4],lyric:0,buzz:[.35,.65],breath:[.05,.2],reso:[.4,.7],artic:[.5,.9],cons:[.3,.7],shift:[-.3,.3],vmode:2,glide:[.03,.12]}},
 scat:   {n:'Scat',r:{lang:2,lyric:[1,2,3,4,5,6,7,8],buzz:[.4,.7],breath:[.05,.2],artic:[.6,1],cons:[.2,.5],vmode:0}},
 enfant: {n:'Enfant',r:{lang:0,shift:[.4,.85],vowel:[0,1],vowel2:[0,1],talk:[.2,.7],buzz:[.4,.7],breath:[.1,.3]}},
 geant:  {n:'Géant',r:{lang:0,shift:[-.9,-.45],vowel:[.4,1],vowel2:[.4,1],talk:[0,.4],buzz:[.5,.85],breath:[.05,.2],reso:[.5,.9]}}};
const VPRE={// presets de mots (noms JIANT, valeurs TAMBOUR·5)
 'CANTOR ES':{lang:1,text:'canto la noche y el mar',shift:-.15,buzz:.5,breath:.08,reso:.55,artic:.7,vmode:2,glide:.06},
 'CANTORA ES':{lang:1,text:'luna luna sol de amor',shift:.3,buzz:.45,breath:.12,reso:.55,artic:.7,vmode:2,glide:.06},
 'SINGER EN':{lang:2,text:'love is in the night',shift:0,buzz:.5,breath:.1,reso:.5,artic:.7,vmode:2,glide:.05},
 'UTA JA':{lang:3,text:'sora no hikari',shift:.15,buzz:.45,breath:.1,reso:.55,artic:.75,vmode:2,glide:.05},
 'WORD CHOIR':{lang:1,text:'a-mor e-ter-no',buzz:.35,breath:.18,reso:.6,vmode:3,uniN:5,uniDet:12,atk:.15,rel:.6},
 'SCAT EN':{lang:2,lyric:1,buzz:.55,breath:.1,artic:.85,cons:.35,vmode:0},
 'ROBOT EN':{lang:2,text:'i am a robot',buzz:1,breath:0,rand:0,reso:.8,artic:1,vmode:1},
 'WHISPER JA':{lang:3,text:'kaze no koe',buzz:.05,breath:.95,reso:.7,artic:.8},
 'AME ES':{lang:1,text:'alma de mar',shift:-.1,buzz:.42,breath:.14,reso:.6,artic:.75,vmode:2,glide:.05},
 'NIGHT EN':{lang:2,text:'night in the city',shift:-.25,buzz:.55,breath:.08,reso:.65,artic:.85,vmode:1,glide:.02},
 'KAGE JA':{lang:3,text:'kage no naka',shift:.2,buzz:.35,breath:.2,reso:.7,artic:.8,vmode:2,glide:.04},
 'CHORALE':{lang:1,text:'o-ra-cio-nem',buzz:.3,breath:.2,reso:.55,vmode:3,uniN:6,uniDet:14,atk:.2,rel:.7},
 'LAMENTO ES':{lang:1,text:'ay que pena de amor',shift:-.2,buzz:.5,breath:.12,reso:.6,artic:.7,vmode:2,glide:.08},
 'HALO':{lang:1,text:'o-ra-cio',buzz:.3,breath:.2,reso:.6,vmode:3,uniN:6,uniDet:10,atk:.2,rel:.8},
 'MURMURE':{lang:3,text:'shizuka na yoru',buzz:.05,breath:.95,reso:.7,artic:.85,vmode:0},
 'ECHO EN':{lang:2,text:'echo in the dark',shift:-.1,buzz:.45,breath:.2,reso:.65,artic:.9,vmode:1},
 'CHANT FR':{lang:4,text:'la vie est belle',buzz:.48,breath:.1,reso:.55,artic:.72,vmode:2,glide:.05},
 'CHANSON FR':{lang:4,text:'quand la nuit tombe',shift:.28,buzz:.42,breath:.14,reso:.58,artic:.7,vmode:2,glide:.06},
 'VOIX FR':{lang:4,text:'bonjour je suis la voix',shift:-.05,buzz:.6,breath:.15,reso:.5,artic:.8,cons:.55,vmode:1},
 'HOMME FR':{lang:4,text:'le temps s en va',shift:-.35,buzz:.65,breath:.1,reso:.5,artic:.75,vmode:2,glide:.04},
 'FEMME FR':{lang:4,text:'l amour est la',shift:.3,buzz:.45,breath:.16,reso:.6,artic:.8,vmode:2,glide:.05},
 'ENFANT FR':{lang:4,text:'petit tambour',shift:.55,buzz:.5,breath:.18,reso:.6,artic:.85,vmode:2,glide:.04},
 'CHŒUR FR':{lang:4,text:'o-ra-ci-o',buzz:.35,breath:.18,reso:.6,vmode:3,uniN:5,uniDet:12,atk:.15,rel:.6},
 'NARRATEUR US':{lang:2,text:'the night is young',shift:-.2,buzz:.55,breath:.1,reso:.6,artic:.85,vmode:2,glide:.03},
 'SOUFFLE FR':{lang:4,text:'souffle doux',buzz:.08,breath:.9,reso:.55,artic:.8}};
// style de chaque preset VOIX (le bouton STYLE le reprend) : même famille que les tables VSTY
const VPRE_STYLE={
 'CANTOR ES':'chant','CANTORA ES':'chant','SINGER EN':'chant','UTA JA':'chant','WORD CHOIR':'choeur','SCAT EN':'scat',
 'ROBOT EN':'robot','WHISPER JA':'chuchote','AME ES':'chant','NIGHT EN':'parle','KAGE JA':'parle','CHORALE':'choeur',
 'LAMENTO ES':'chant','HALO':'choeur','MURMURE':'chuchote','ECHO EN':'parle','CHANT FR':'chant','CHANSON FR':'chant','VOIX FR':'parle','HOMME FR':'chant','FEMME FR':'chant',
 'ENFANT FR':'chant','CHŒUR FR':'choeur','NARRATEUR US':'parle','SOUFFLE FR':'chuchote'};
const op=(o)=>Object.assign({ratio:1,fix:0,fhz:440,det:0,lvl:.8,a:.002,d:.5,s:.5,r:.3,fb:0,vel:.3,wave:0},o);
/* ---------------- PRESETS : FM ET NAPPES ---------------- */
// Un preset est une photo complète du son (pas une plage) : il sert de point de départ au tirage
// « dans le style » et donne son style au bouton STYLE. Le style est celui des tables FSTY / NSTY.
const FPRE={
 'CLOCHE':{style:'cloche',root:72,p:{alg:0,bright:1,ks:.2,cut:12000,res:.04,ftype:0,atk:.001,dec:2.4,sus:0,rel:1.4,
  ops:[op({ratio:1,lvl:.9,a:.001,d:2.4,s:0,r:1.4}),op({ratio:3.5,lvl:.42,a:.001,d:1.2,s:0,r:1}),
    op({ratio:2,lvl:.3,a:.001,d:1,s:0,r:.8}),op({ratio:1.41,lvl:.26,fb:.15,a:.001,d:.9,s:0,r:.8})]}},
 'PIANO ÉLEC':{style:'epiano',root:60,p:{alg:4,bright:1.05,ks:.35,cut:9000,res:.05,atk:.001,dec:1.8,sus:.12,rel:.45,
  ops:[op({ratio:1,lvl:.9,a:.001,d:1.9,s:.12,r:.45}),op({ratio:14,lvl:.32,vel:.85,a:.001,d:.35,s:0,r:.2}),
    op({ratio:1,lvl:.5,a:.001,d:1.4,s:.08,r:.4}),op({ratio:1,lvl:.22,fb:.25,a:.001,d:.6,s:0,r:.3})]}},
 'BASSE FM':{style:'basse',root:36,p:{alg:1,bright:.9,ks:.3,cut:2200,res:.08,atk:.002,dec:.35,sus:.55,rel:.1,
  ops:[op({ratio:1,lvl:.95,a:.002,d:.4,s:.55,r:.1}),op({ratio:1,lvl:.5,a:.001,d:.25,s:.3,r:.08}),
    op({ratio:2,lvl:.35,a:.001,d:.2,s:.2,r:.08}),op({ratio:.5,lvl:.25,fb:.2,a:.001,d:.3,s:.2,r:.08})]}},
 'CUIVRE':{style:'cuivre',root:55,p:{alg:0,bright:1.15,ks:.15,cut:4200,res:.1,atk:.035,dec:.5,sus:.8,rel:.18,
  ops:[op({ratio:1,lvl:.95,a:.035,d:.5,s:.8,r:.18}),op({ratio:1,lvl:.55,a:.05,d:.4,s:.7,r:.18,vel:.6}),
    op({ratio:2,lvl:.3,a:.06,d:.3,s:.6,r:.18}),op({ratio:3,lvl:.18,fb:.2,a:.05,d:.35,s:.55,r:.18})]}},
 'ORGUE':{style:'orgue',root:60,p:{alg:7,bright:1,ks:0,cut:8000,res:.03,atk:.005,dec:1,sus:1,rel:.08,
  ops:[op({ratio:.5,lvl:.55,a:.005,d:1,s:1,r:.08}),op({ratio:1,lvl:.7,a:.005,d:1,s:1,r:.08}),
    op({ratio:2,lvl:.4,a:.005,d:1,s:1,r:.08}),op({ratio:3,lvl:.22,fb:.1,a:.005,d:1,s:1,r:.08})]}},
 'MARIMBA':{style:'pluck',root:60,p:{alg:4,bright:1.2,ks:.5,cut:9000,res:.05,atk:.001,dec:.5,sus:0,rel:.25,
  ops:[op({ratio:1,lvl:.9,a:.001,d:.5,s:0,r:.25}),op({ratio:4,lvl:.45,vel:.8,a:.001,d:.16,s:0,r:.1}),
    op({ratio:1,lvl:.45,a:.001,d:.35,s:0,r:.2}),op({ratio:7,lvl:.25,a:.001,d:.08,s:0,r:.06})]}},
 'MÉTAL':{style:'metal',root:60,p:{alg:3,bright:1.3,ks:.2,cut:11000,res:.12,atk:.001,dec:.9,sus:0,rel:.6,
  ops:[op({ratio:1,lvl:.85,a:.001,d:.9,s:0,r:.6}),op({ratio:2.76,lvl:.55,fb:.35,a:.001,d:.7,s:.1,r:.4}),
    op({ratio:5.1,lvl:.4,a:.001,d:.5,s:.05,r:.4}),op({ratio:7.03,lvl:.35,fb:.3,a:.001,d:.35,s:0,r:.3})]}},
 'DRONE FM':{style:'drone',root:48,p:{alg:3,bright:.95,ks:0,cut:1600,res:.2,atk:1.2,dec:2,sus:.8,rel:2,
  lfoDest:2,lfoDepth:.35,lfoRate:.12,lfoWave:1,
  ops:[op({ratio:1,lvl:.8,a:1.2,d:2,s:.85,r:2}),op({ratio:1.01,lvl:.45,a:1.5,d:2,s:.7,r:2}),
    op({ratio:2.003,lvl:.3,a:1,d:2,s:.6,r:2}),op({ratio:.5,lvl:.35,fb:.25,a:1.4,d:2,s:.7,r:2})]}},
 'PERC FM':{style:'percfm',root:48,p:{alg:0,bright:1.35,ks:.1,cut:10000,res:.1,atk:.001,dec:.22,sus:0,rel:.08,
  ops:[op({ratio:1,lvl:.9,a:.001,d:.22,s:0,r:.08}),op({ratio:1,lvl:.6,a:.001,d:.05,s:0,r:.03}),
    op({ratio:3,lvl:.35,a:.001,d:.12,s:0,r:.05}),op({ratio:9,lvl:.3,fb:.4,a:.001,d:.03,s:0,r:.02})]}},
 'GLASS':{style:'cloche',root:84,p:{alg:0,bright:1.4,ks:.4,cut:15000,res:.02,atk:.001,dec:2.6,sus:0,rel:1.8,
  ops:[op({ratio:1,lvl:.85,a:.001,d:2.6,s:0,r:1.8}),op({ratio:5,lvl:.5,a:.001,d:2,s:0,r:1.2}),
    op({ratio:9,lvl:.3,a:.001,d:1.2,s:0,r:.8}),op({ratio:13,lvl:.22,a:.001,d:.8,s:0,r:.6})]}},
 'CLAVINET':{style:'pluck',root:60,p:{alg:0,bright:1.1,ks:.4,cut:7000,res:.08,atk:.001,dec:.7,sus:.15,rel:.12,
  ops:[op({ratio:1,lvl:.9,a:.001,d:.7,s:.15,r:.12}),op({ratio:3,lvl:.55,vel:.7,a:.001,d:.3,s:.1,r:.1}),
    op({ratio:5,lvl:.3,a:.001,d:.2,s:.05,r:.08}),op({ratio:1,lvl:.2,fb:.2,a:.001,d:.25,s:.0,r:.08})]}},
 'PAD FM':{style:'drone',root:60,p:{alg:6,bright:.9,ks:.1,cut:3600,res:.15,atk:.8,dec:1.8,sus:.9,rel:2.2,
  lfoDest:2,lfoDepth:.25,lfoRate:.09,lfoWave:0,
  ops:[op({ratio:1,lvl:.75,a:.8,d:1.8,s:.9,r:2.2}),op({ratio:1.5,lvl:.35,a:1,d:2,s:.8,r:2}),
    op({ratio:2,lvl:.32,a:.9,d:2,s:.85,r:2}),op({ratio:3,lvl:.22,fb:.15,a:1.2,d:2,s:.8,r:2})]}},
 // GUITARES FM : cordes pincées (attaque douce, partiels quasi harmoniques, sustain court) — nylon et clairetée.
 // Sans elles, le style « pluck » ne produisait que des marimbas / clavinets, jamais de guitare.
 'GUITARE NYLON':{style:'pluck',root:52,p:{alg:4,bright:.8,ks:.55,cut:5200,res:.04,atk:.001,dec:1.4,sus:.06,rel:.5,
  ops:[op({ratio:1,lvl:.9,a:.001,d:1.5,s:.06,r:.5}),op({ratio:2,lvl:.45,a:.001,d:.9,s:.04,r:.35}),
    op({ratio:3,lvl:.28,a:.001,d:.6,s:0,r:.25}),op({ratio:1,lvl:.2,fb:.18,a:.001,d:.4,s:.05,r:.2})]}},
 'GUITARE ÉLEC':{style:'pluck',root:55,p:{alg:1,bright:1.05,ks:.45,cut:6800,res:.08,atk:.001,dec:1.1,sus:.12,rel:.4,
  ops:[op({ratio:1,lvl:.9,a:.001,d:1.2,s:.12,r:.4}),op({ratio:2.01,lvl:.5,a:.001,d:.7,s:.06,r:.3}),
    op({ratio:3.99,lvl:.3,a:.001,d:.4,s:0,r:.2}),op({ratio:1,lvl:.28,fb:.35,a:.001,d:.5,s:.05,r:.25})]}}
};
// [SON DANS LE STYLE · FM] famille de chaque preset FM : un tirage dans un style reprend volontiers
// un preset de sa famille comme point de départ (même idée que ASTY.pre pour les animaux).
const FPRE_STYLE={'CLOCHE':'cloche','GLASS':'cloche','PIANO ÉLEC':'epiano','BASSE FM':'basse','CUIVRE':'cuivre',
 'ORGUE':'orgue','MARIMBA':'pluck','CLAVINET':'pluck','GUITARE NYLON':'pluck','GUITARE ÉLEC':'pluck',
 'MÉTAL':'metal','DRONE FM':'drone','PAD FM':'drone','PERC FM':'percfm'};
const NPRE={
 'SUPERSAW':{style:'supersaw',p:{eng:0,chord:3,inv:0,spread:.35,uni:7,det:18,width:.9,sub:.2,mid:.2,tex:.35,evo:.25,evoAmt:.4,fbreath:.2,chorus:.35,atk:.05,dec:.6,sus:.9,rel:.6,cut:6500,res:.12,envAmt:.2}},
 'CORDES':{style:'cordes',p:{eng:1,chord:8,inv:1,spread:.5,uni:3,det:10,width:.75,sub:.1,mid:.3,tex:.55,evo:.2,evoAmt:.3,fbreath:.2,chorus:.55,atk:.4,dec:.8,sus:.9,rel:.9,cut:3200,res:.1,envAmt:.15}},
 'CRISTAL':{style:'cristal',p:{eng:2,chord:12,inv:2,spread:.6,uni:2,det:6,width:.9,sub:0,mid:.15,tex:.7,evo:.3,evoAmt:.35,fbreath:.15,chorus:.4,atk:.15,dec:1.2,sus:.8,rel:1.4,cut:11000,res:.05,envAmt:.1}},
 'DRONE':{style:'drone',p:{eng:3,chord:1,inv:0,spread:.4,uni:4,det:14,width:.8,sub:.45,mid:.2,tex:.6,evo:.5,evoAmt:.8,fbreath:.55,chorus:.25,atk:1.2,dec:2,sus:.9,rel:2.4,cut:1200,res:.35,ftype:3,envAmt:.3}},
 'SOMBRE':{style:'sombre',p:{eng:1,chord:9,inv:1,spread:.3,uni:4,det:12,width:.7,sub:.4,mid:.25,tex:.45,evo:.25,evoAmt:.4,fbreath:.2,chorus:.2,atk:.6,dec:1.4,sus:.85,rel:1.2,cut:800,res:.3,envAmt:.2}},
 'BRILLANTE':{style:'brillante',p:{eng:0,chord:4,inv:0,spread:.55,uni:7,det:22,width:.95,sub:0,mid:.2,tex:.3,evo:.2,evoAmt:.3,fbreath:.1,chorus:.4,atk:.04,dec:.5,sus:.85,rel:.5,cut:12000,res:.05,envAmt:.15}},
 'ÉVOLUTIVE':{style:'evolutive',p:{eng:0,chord:13,inv:1,spread:.45,uni:5,det:16,width:.85,sub:.15,mid:.25,tex:.5,evo:.6,evoAmt:.9,fbreath:.6,chorus:.35,atk:.8,dec:1.6,sus:.9,rel:1.8,cut:2500,res:.2,envAmt:.25}},
 'HORIZON':{style:'supersaw',p:{eng:2,chord:14,inv:2,spread:.8,uni:2,det:8,width:1,sub:.2,mid:.1,tex:.35,evo:.4,evoAmt:.6,fbreath:.3,chorus:.7,atk:1.5,dec:2,sus:.9,rel:3,cut:4000,res:.15,envAmt:.2}},
 'VERRE':{style:'cristal',p:{eng:2,chord:5,inv:2,spread:.5,uni:3,det:4,width:.85,sub:0,mid:.1,tex:.8,evo:.15,evoAmt:.25,fbreath:.1,chorus:.3,atk:.2,dec:1,sus:.7,rel:1.6,cut:14000,res:.1,envAmt:.1}},
 'MARÉE':{style:'drone',p:{eng:3,chord:10,inv:0,spread:.35,uni:5,det:16,width:.8,sub:.3,mid:.2,tex:.55,evo:.4,evoAmt:.7,fbreath:.7,chorus:.5,atk:1.8,dec:2,sus:.9,rel:2.8,cut:1600,res:.25,ftype:0,envAmt:.25}}
};
/* ---------------- NAPPES ---------------- */
const NSTY={
 supersaw:{n:'Supersaw',r:{eng:0,uni:[5,9],det:[12,28],width:[.7,1],mid:[.1,.4],sub:[0,.3],chord:[0,1,3,4,7,9],cut:[2500,9000],res:[.05,.3],atk:[.03,.2],rel:[.3,.7],chorus:[0,.3]}},
 cordes:{n:'Cordes',r:{eng:1,uni:[2,4],det:[6,14],width:[.6,.9],tex:[.3,.7],chord:[3,4,8,9,12],cut:[1500,5000],res:[.05,.25],atk:[.25,.8],rel:[.5,1.2],chorus:[.3,.7]}},
 cristal:{n:'Cristal',r:{eng:2,uni:[1,3],det:[3,10],width:[.6,1],tex:[.4,.9],chord:[0,1,2,5,12,14],cut:[5000,14000],res:[0,.2],atk:[.05,.4],rel:[.8,2],chorus:[.2,.5]}},
 drone:{n:'Drone évolutif',r:{eng:3,uni:[3,6],det:[8,22],tex:[.3,.8],evo:[.1,.4],evoAmt:[.5,1],fbreath:[.3,.7],chord:[0,1,2,14],cut:[600,2500],res:[.2,.5],atk:[.8,2],rel:[1.5,3],sub:[.2,.6]}},
 sombre:{n:'Sombre',r:{eng:[0,1,3],uni:[3,6],det:[8,18],chord:[4,9,11],cut:[400,1400],res:[.15,.4],atk:[.3,1],rel:[.8,1.6],sub:[.2,.5],fbreath:[.1,.3]}},
 brillante:{n:'Brillante',r:{eng:{p:[0,2]},uni:[5,8],det:[15,25],chord:[3,8,12,13],cut:[7000,15000],res:[0,.15],atk:[.02,.15],rel:[.4,.9],chorus:[.3,.6]}},
 evolutive:{n:'Évolutive',r:{eng:[0,1,2,3],uni:[3,7],evo:[.3,.7],evoAmt:[.5,1],fbreath:[.4,.8],cut:[1000,4000],res:[.2,.45],atk:[.4,1.2],rel:[1,2.5]}}};
/* ---------------- FM ---------------- */
const FSTY={
 cloche:{n:'Cloche',f:()=>({alg:pick([0,4]),ops:[op({ratio:1,a:.001,d:rr(1.5,3),s:0,r:rr(1,2.5)}),op({ratio:pick([3.5,4,5,7]),lvl:rr(.3,.6),a:.001,d:rr(.8,2),s:0,r:1}),op({ratio:1,lvl:.6,a:.001,d:rr(1,2.5),s:0,r:1.5}),op({ratio:pick([1.41,2.76,3.5]),lvl:rr(.3,.55),a:.001,d:rr(.5,1.5),s:0,r:1})],rel:2,sus:1}),root:72},
 basse:{n:'Basse',f:()=>({alg:pick([0,1,2]),ops:[op({ratio:1,a:.001,d:rr(.3,.8),s:rr(.4,.8),r:.12}),op({ratio:pick([1,.5,2]),lvl:rr(.4,.75),a:.001,d:rr(.08,.3),s:rr(.1,.35),r:.1,vel:.6}),op({ratio:1,lvl:rr(.2,.5),a:.001,d:.2,s:.2,r:.1}),op({ratio:pick([1,2]),lvl:rr(.1,.4),fb:rr(0,.4),a:.001,d:.15,s:.1,r:.1})],rel:.12,vmode:pick([0,1]),glide:pick([0,.04])}),root:36},
 metal:{n:'Métal',f:()=>({alg:pick([0,3]),ops:[op({ratio:1,a:.001,d:rr(.4,1.2),s:0,r:.6}),op({ratio:rr(1.3,3.7),lvl:rr(.5,.8),a:.001,d:rr(.3,.9),s:.1,r:.4}),op({ratio:rr(2.1,6.3),lvl:rr(.4,.7),a:.001,d:.5,s:.1,r:.4}),op({ratio:rr(.6,9.1),lvl:rr(.4,.8),fb:rr(.3,.8),a:.001,d:.4,s:.1,r:.4})],rel:.6}),root:60},
 orgue:{n:'Orgue',f:()=>({alg:7,ops:[op({ratio:.5,lvl:rr(.5,.8),a:.005,d:1,s:1,r:.08}),op({ratio:1,lvl:rr(.5,.8),a:.005,d:1,s:1,r:.08}),op({ratio:2,lvl:rr(.3,.6),a:.005,d:1,s:1,r:.08}),op({ratio:pick([3,4,6]),lvl:rr(.2,.45),fb:rr(0,.25),a:.005,d:1,s:1,r:.08})],rel:.08,lfoDest:1,lfoDepth:rr(0,.01),lfoRate:6}),root:60},
 cuivre:{n:'Cuivre',f:()=>({alg:pick([0,1]),ops:[op({ratio:1,a:rr(.03,.08),d:.4,s:.8,r:.15}),op({ratio:1,lvl:rr(.5,.75),a:rr(.04,.12),d:.3,s:rr(.4,.7),r:.15,vel:.7}),op({ratio:1,lvl:rr(.2,.4),a:.06,d:.3,s:.5,r:.15}),op({ratio:1,lvl:rr(.1,.3),fb:rr(.2,.6),a:.05,d:.3,s:.5,r:.15})],rel:.15}),root:55},
 pluck:{n:'Pluck',f:()=>({alg:pick([0,2,4]),ops:[op({ratio:1,a:.001,d:rr(.2,.6),s:0,r:.2}),op({ratio:pick([1,2,3]),lvl:rr(.5,.8),a:.001,d:rr(.05,.2),s:0,r:.1,vel:.7}),op({ratio:pick([1,2]),lvl:rr(.3,.6),a:.001,d:.3,s:0,r:.2}),op({ratio:pick([3,5,7]),lvl:rr(.2,.5),a:.001,d:.08,s:0,r:.1})],rel:.25}),root:60},
 epiano:{n:'Piano électrique',f:()=>({alg:4,ops:[op({ratio:1,a:.001,d:rr(1.2,2.5),s:.15,r:.4}),op({ratio:pick([1,14]),lvl:rr(.35,.6),a:.001,d:rr(.3,.8),s:0,r:.3,vel:.8}),op({ratio:1,lvl:.55,a:.001,d:rr(1,2),s:.1,r:.4}),op({ratio:1,lvl:rr(.2,.4),fb:rr(.1,.3),a:.001,d:.6,s:0,r:.3,vel:.7})],rel:.4}),root:60},
 drone:{n:'Drone FM',f:()=>({alg:pick([1,3,5]),ops:[op({ratio:1,a:rr(.5,1.5),d:2,s:1,r:2}),op({ratio:pick([1.01,2.003,.499]),lvl:rr(.3,.6),a:rr(1,3),d:3,s:.7,r:2}),op({ratio:pick([1.5,2,3]),lvl:rr(.3,.6),a:rr(.5,2),d:2,s:.8,r:2}),op({ratio:pick([.5,1,7]),lvl:rr(.2,.5),fb:rr(.2,.5),a:2,d:2,s:.6,r:2})],rel:2,lfoDest:4,lfoDepth:rr(.2,.5),lfoRate:rr(.05,.3)}),root:48},
 percfm:{n:'Percussion FM',f:()=>({alg:pick([0,4]),ops:[op({ratio:1,a:.001,d:rr(.08,.3),s:0,r:.1}),op({fix:1,fhz:rr(200,3000),lvl:rr(.5,.9),a:.001,d:rr(.02,.1),s:0,r:.05}),op({ratio:1,lvl:.5,a:.001,d:.15,s:0,r:.1}),op({ratio:rr(1,9),lvl:rr(.3,.7),fb:rr(.3,.9),a:.001,d:.05,s:0,r:.05})],rel:.1}),root:48},
 /* ---- DRUM & BASS — générateur de presets de basse (cahier des charges DnB, adapté au moteur FM du dépôt) ----
  * Quatre familles : dnbreese ≈ liquid/reese, dnbneuro ≈ neurofunk, dnbjump ≈ jump-up, dnbsubhyb ≈ sub hybride.
  * Chaque f() renvoie une photo complète du son FM (règle du dépôt : alg + ops + filtre + enveloppe + LFO),
  * tirée au hasard dans des ranges valides via rr/pick. Le sub reste propre (rapport .5, feedback 0, onde sine) ;
  * le mid est filtré et animé. Contraintes « qualité » : cutoff ≥ 120 Hz, jamais de profondeur nulle quand la
  * cible est choisie, enveloppe de filtre toujours positive sur les basses (jamais de fermeture à l'attaque). */
 dnbreese:{n:'DnB Reese (liquid)',f:()=>({alg:pick([4,6,7]),bright:rr(.75,1.1),ks:rr(.1,.4),cut:rr(600,2600),res:rr(.06,.28),ftype:0,
  atk:rr(.002,.02),dec:rr(.2,.6),sus:rr(.5,.85),rel:rr(.05,.2),envDest:0,envAmt:rr(.1,.45),
  lfoDest:2,lfoRate:rr(.1,.8),lfoWave:pick([0,1,2]),lfoDepth:rr(.06,.22),
  vmode:pick([1,2]),poly:1,glide:rr(.01,.06),uniN:2+(R()*3|0),uniDet:rr(7,15),
  ops:[op({ratio:1,det:-rr(5,20),lvl:rr(.75,.95),a:.002,d:rr(.3,.7),s:rr(.6,.85),r:.15,wave:0,fb:0,vel:rr(.2,.5)}),
       op({ratio:1,det:rr(5,20),lvl:rr(.6,.85),a:.002,d:rr(.3,.7),s:rr(.6,.85),r:.15,wave:0,fb:0,vel:rr(.2,.5)}),
       op({ratio:pick([2,3]),lvl:rr(.15,.4),a:.002,d:rr(.15,.4),s:rr(.2,.5),r:.12,wave:0,fb:0,vel:rr(.3,.7)}),
       op({ratio:1,lvl:rr(.1,.3),fb:rr(.1,.35),a:.002,d:rr(.2,.5),s:rr(.3,.6),r:.12,wave:0,vel:.4})]}),root:36},
 dnbneuro:{n:'Neurofunk',f:()=>({alg:pick([0,1,3]),bright:rr(1.05,1.5),ks:rr(.2,.6),cut:rr(300,1500),res:rr(.25,.6),ftype:pick([0,5]),
  atk:rr(.001,.01),dec:rr(.15,.45),sus:rr(.35,.65),rel:rr(.04,.15),envDest:0,envAmt:rr(.5,.9),
  lfoDest:2,lfoRate:rr(.15,1.2),lfoWave:pick([0,1,3]),lfoDepth:rr(.05,.18),
  vmode:pick([1,2]),poly:1,glide:rr(.02,.08),
  ops:[op({ratio:1,lvl:rr(.8,.95),a:.002,d:rr(.2,.5),s:rr(.4,.7),r:.12,wave:0,fb:rr(.1,.4),vel:rr(.3,.6)}),
       op({ratio:pick([1,2,3,5]),lvl:rr(.5,.85),a:.001,d:rr(.08,.3),s:rr(.15,.45),r:.1,wave:pick([0,1,2,3]),vel:rr(.5,.9)}),
       op({ratio:pick([1,2,3,5,7]),lvl:rr(.35,.7),a:.001,d:rr(.06,.25),s:rr(.1,.4),r:.1,wave:pick([0,1,2,3])}),
       op({ratio:pick([1,2,3,5,7,9]),lvl:rr(.25,.55),fb:rr(.3,.8),a:.001,d:rr(.05,.2),s:rr(.05,.3),r:.08,wave:pick([0,2,3])})]}),root:36},
 dnbjump:{n:'Jump-up',f:()=>({alg:pick([0,1,2]),bright:rr(.9,1.25),ks:rr(.1,.35),cut:rr(400,1800),res:rr(.35,.7),ftype:0,
  atk:rr(.001,.008),dec:rr(.12,.35),sus:rr(.4,.7),rel:rr(.04,.12),envDest:0,envAmt:rr(.35,.7),
  lfoDest:2,lfoRate:rr(.5,3),lfoWave:pick([1,2,3]),lfoDepth:rr(.25,.6),
  vmode:pick([1,2]),poly:1,glide:rr(.03,.1),
  ops:[op({ratio:1,lvl:rr(.85,1),a:.002,d:rr(.2,.45),s:rr(.5,.8),r:.1,wave:0,fb:0,vel:rr(.2,.5)}),
       op({ratio:pick([1,2]),lvl:rr(.4,.7),a:.001,d:rr(.1,.3),s:rr(.2,.5),r:.1,wave:pick([0,3]),vel:rr(.4,.8)}),
       op({ratio:pick([.5,1]),lvl:rr(.2,.45),a:.001,d:rr(.15,.4),s:rr(.2,.5),r:.12,wave:0,fb:0}),
       op({ratio:pick([3,5,7]),lvl:rr(.15,.35),fb:rr(.2,.5),a:.001,d:rr(.05,.2),s:rr(.1,.3),r:.08,wave:0})]}),root:36},
 dnbsubhyb:{n:'Sub hybride',f:()=>({alg:pick([2,3,4]),bright:rr(.85,1.15),ks:rr(.1,.3),cut:rr(180,700),res:rr(.1,.35),ftype:0,
  atk:rr(.002,.015),dec:rr(.25,.6),sus:rr(.55,.85),rel:rr(.06,.2),envDest:0,envAmt:rr(.15,.4),
  lfoDest:2,lfoRate:rr(.08,.5),lfoWave:pick([0,1]),lfoDepth:rr(.08,.3),
  vmode:pick([1,2]),poly:1,glide:rr(.02,.07),
  ops:[op({ratio:1,lvl:rr(.8,.95),a:.002,d:rr(.3,.6),s:rr(.6,.9),r:.15,wave:0,fb:0,vel:rr(.2,.5)}),
       op({ratio:.5,lvl:rr(.5,.8),a:.002,d:rr(.4,.8),s:rr(.7,.95),r:.2,wave:0,fb:0,vel:.2}),
       op({ratio:pick([1,2]),lvl:rr(.2,.45),a:.001,d:rr(.15,.4),s:rr(.2,.5),r:.12,wave:pick([0,1,2]),vel:rr(.4,.8)}),
       op({ratio:pick([1,2,3]),lvl:rr(.1,.3),fb:rr(.1,.4),a:.001,d:rr(.1,.3),s:rr(.1,.35),r:.1,wave:0})]}),root:36}};
/* ---- DRUM & BASS : presets manuels FM prêts à l'emploi (mêmes tables que FPRE ci-dessus) ----
 * Photos complètes tirées des ranges des styles dnb* ; chaque nom porte son style, comme FPRE. */
Object.assign(FPRE,{
 'NEUROSUB VORTEX':{style:'dnbneuro',root:33,p:{alg:1,bright:1.25,ks:.4,cut:780,res:.45,ftype:0,atk:.002,dec:.3,sus:.5,rel:.1,
  envDest:0,envAmt:.75,lfoDest:2,lfoRate:.6,lfoWave:1,lfoDepth:.12,vmode:1,poly:1,glide:.05,
  ops:[op({ratio:1,lvl:.9,a:.002,d:.35,s:.55,r:.12,fb:.25}),op({ratio:2,lvl:.7,a:.001,d:.2,s:.3,r:.1,wave:1,vel:.7}),
    op({ratio:5,lvl:.5,a:.001,d:.15,s:.2,r:.1,wave:2}),op({ratio:7,lvl:.4,fb:.55,a:.001,d:.12,s:.15,r:.08,wave:3})]}},
 'LIQUID REESE BLOOM':{style:'dnbreese',root:31,p:{alg:4,bright:.9,ks:.2,cut:1400,res:.15,ftype:0,atk:.01,dec:.45,sus:.7,rel:.12,
  envDest:0,envAmt:.25,lfoDest:2,lfoRate:.35,lfoWave:0,lfoDepth:.14,vmode:2,poly:1,glide:.04,uniN:3,uniDet:11,
  ops:[op({ratio:1,det:-12,lvl:.85,a:.002,d:.5,s:.75,r:.15}),op({ratio:1,det:12,lvl:.75,a:.002,d:.5,s:.75,r:.15}),
    op({ratio:2,lvl:.28,a:.002,d:.3,s:.35,r:.12}),op({ratio:1,lvl:.2,fb:.22,a:.002,d:.35,s:.45,r:.12})]}},
 'JUMP WOBBLE ENGINE':{style:'dnbjump',root:30,p:{alg:0,bright:1.1,ks:.2,cut:1100,res:.55,ftype:0,atk:.002,dec:.22,sus:.55,rel:.08,
  envDest:0,envAmt:.5,lfoDest:2,lfoRate:2,lfoWave:1,lfoDepth:.42,vmode:1,poly:1,glide:.07,
  ops:[op({ratio:1,lvl:.95,a:.002,d:.3,s:.65,r:.1}),op({ratio:1,lvl:.55,a:.001,d:.2,s:.35,r:.1,wave:3,vel:.6}),
    op({ratio:.5,lvl:.3,a:.001,d:.28,s:.35,r:.12}),op({ratio:3,lvl:.25,fb:.35,a:.001,d:.12,s:.2,r:.08})]}},
 'DEEP SUB HYBRIDE':{style:'dnbsubhyb',root:29,p:{alg:4,bright:1,ks:.15,cut:420,res:.22,ftype:0,atk:.006,dec:.4,sus:.75,rel:.14,
  envDest:0,envAmt:.28,lfoDest:2,lfoRate:.25,lfoWave:0,lfoDepth:.18,vmode:1,poly:1,glide:.05,
  ops:[op({ratio:1,lvl:.9,a:.002,d:.45,s:.75,r:.15}),op({ratio:.5,lvl:.65,a:.002,d:.6,s:.85,r:.2}),
    op({ratio:2,lvl:.32,a:.001,d:.25,s:.35,r:.12,wave:1,vel:.6}),op({ratio:3,lvl:.18,fb:.28,a:.001,d:.2,s:.22,r:.1})]}}});
Object.assign(FPRE_STYLE,{'NEUROSUB VORTEX':'dnbneuro','LIQUID REESE BLOOM':'dnbreese','JUMP WOBBLE ENGINE':'dnbjump','DEEP SUB HYBRIDE':'dnbsubhyb'});
return{INTK,DRUM,CHAR,genDrum,STY_303,wval,APRE,APRE_STYLE,ASTY,VSTY,VPRE,VPRE_STYLE,WORDS,NSTY,NPRE,FSTY,FPRE,FPRE_STYLE,op,rr,pick,ri,val};})();
if(typeof self!=='undefined')self.TB_STYLES=TB_STYLES;
