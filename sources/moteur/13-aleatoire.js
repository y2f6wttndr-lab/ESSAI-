/* TAMBOUR·5 — moteur · Aléatoire : sons et séquences au hasard.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ ALÉATOIRE ============================ */
const SCALES=[[0,3,5,7,10],[0,2,3,5,7,8,10],[0,2,4,7,9],[0,2,3,7,8]];
function applyRanges(i,r,keepBase,w){const kv=S.kit.v[i];const p=keepBase?kv.p:Object.assign(DEFS[kv.type](),{});
 for(const k in r){const x=STY.wval(r[k],k,w);if(k=='root'){kv.root=x;continue;}setByPath(p,k,x);}kv.p=p;}
function styles(i){const md=modOf(S.kit.v[i].type);if(md)return{styles:Object.keys(md.styles||{}).map(k=>({id:k,n:md.styles[k].n}))};const t=KIND[i];const m=t=='drum'?STY.DRUM:t=='voix'?STY.VSTY:t=='animal'?STY.ASTY:t=='nappe'?STY.NSTY:STY.FSTY;
 const o=Object.keys(m).map(k=>({id:k,n:m[k].n}));return t=='drum'?{styles:o,caracteres:Object.keys(STY.CHAR).map(k=>({id:k,n:STY.CHAR[k].n}))}:{styles:o};}
// [modules] réglages neufs avant un tirage : on garde ce qui n'est pas un son (banque et échantillon de
// l'ÉCHANTILLONS, texte dit par le TTS). Sans cela, un filtre ou un LFO laissé par un tirage précédent resterait.
// [R1–R4] tout tirage de son passe par le schéma partagé : validation, ancres
// héritées dans le même style, repli nominal journalisé. Les styles restent la
// source des plages ; le schéma borne la sécurité et la continuité.
function signalerTirage(zone, ...details) { if (typeof journal !== 'undefined' && journal.grave) journal.grave(zone, ...details); }
function srTirage() { return (ctx && ctx.sampleRate) || 48000; }
function frequenceDrum(kv) {
  const A = ALG[kv.algo] || ALG[0] || {}, rg = A.rg || [200, 2000];
  const t = clamp(kv.p.tune == null ? .5 : kv.p.tune, 0, 1);
  return rg[0] * Math.pow(rg[1] / rg[0], t);
}
function synchroniserTirage(i) { pushParams(i); applyParams(); emit({ type: 'kit', v: i }); }
function nominaliser(kv) {
  const t = kv.type;
  if (t === 'drum') {
    const a = AI.fold != null ? AI.fold : 0, d = drumDef(ALG[a].id, 0, 0, {});
    kv.type = 'drum'; kv.algo = a; kv.mode = 0; kv.filt = 0; kv.style = ''; kv.char = '';
    kv.choke = 0; kv.poly = 1; kv.p = d.p;
    return;
  }
  kv.p = DEFS[t] ? DEFS[t]() : DEFS.fm();
  const md = modOf(t), r = md && md.root != null ? md.root : ROOTS[t];
  if (r != null) kv.root = r;
  kv.preset = ''; kv.style = '';
}
function familleRandomConnue(t) {
  return t === 'drum' || t === 'voix' || t === 'animal' || t === 'nappe' || t === 'fm' || !!modOf(t);
}
function tirerAvecControle(i, style, ch, brut, sansMemoire) {
  const kv = S.kit.v[i], t = kv.type;
  if (!familleRandomConnue(t)) {
    signalerTirage('aleatoire', 'famille inconnue, repli sur FM', t);
    kv.type = 'fm'; nominaliser(kv); syncKinds(); synchroniserTirage(i);
    return kv;
  }
  let st = style == null ? '' : String(style), ca = ch == null ? '' : String(ch);
  if (st && !((styles(i).styles || []).some((x) => x.id === st))) {
    signalerTirage('aleatoire', 'style inconnu, repli au hasard', st); st = '';
  }
  if (ca && !((styles(i).caracteres || []).some((x) => x.id === ca))) {
    signalerTirage('aleatoire', 'caractère inconnu, ignoré', ca); ca = '';
  }
  if (typeof TB_SOUND === 'undefined') { brut(st, ca); return kv; }
  const opts = { sr: srTirage(), harmoniques: TB_SOUND.HARMONIQUES || 4, contexte: sansMemoire ? null : i };
  if (t === 'drum') opts.frequence = (k) => frequenceDrum(k);
  const r = TB_SOUND.tenter(t, kv, opts, () => brut(st, ca));
  if (!r.ok) {
    signalerTirage('aleatoire', 'tirage invalide, repli nominal ' + t, r.raisons.slice(0, 3).join(' ; '));
    nominaliser(kv); TB_SOUND.oublier(kv); synchroniserTirage(i);
  } else synchroniserTirage(i);
  return kv;
}
function randStyleControle(i, style, ch, w, sansMemoire) { return tirerAvecControle(i, style, ch, (st, ca) => randStyle(i, st, ca, w), sansMemoire); }
function randFullControle(i, sansMemoire) { return tirerAvecControle(i, null, null, () => randFull(i), sansMemoire); }
function moduleFresh(kv){const t=kv.type,old=kv.p,d=DEFS[t]();
 if(t=='sample'){d.bank=old.bank||'';d.smp=old.smp|0;d.map=old.map|0;}
 if(old.text!==undefined)d.text=old.text;
 if(t=='tts'&&old.text)d.phrase=0;   // un texte tapé reste dit après un tirage
 return d;}
// style : clé du style (vide = un style au hasard) · w : élargissement des plages (1 = le style tel quel, 2+ = très varié mais reconnaissable)
function randStyle(i,style,ch,w){const kv=S.kit.v[i],t=kv.type;w=w||1.35;
 const md=modOf(t);if(md){if(md.random){const ks=Object.keys(md.styles||{});
   // sans style explicitement choisi, on reprend celui du preset (sinon n'importe lequel)
   let st=(style&&md.styles&&md.styles[style])?style:((kv.style&&md.styles&&md.styles[kv.style])?kv.style:(ks.length?pick(ks):''));
   kv.p=moduleFresh(kv);md.random(kv,st,w,R);kv.preset='';if(st)kv.style=st;}
  pushParams(i);emit({type:'kit',v:i});return kv;}
 if(t=='drum'){STY.genDrum(kv,style,ch,ALG,w);kv.preset='';applyParams();emit({type:'kit',v:i});return kv;}
 const M=t=='voix'?STY.VSTY:t=='animal'?STY.ASTY:t=='nappe'?STY.NSTY:STY.FSTY;
 // même règle pour les moteurs intégrés : le style du preset choisi sert de famille au tirage
 if(!style||!M[style])style=(kv.style&&M[kv.style])?kv.style:pick(Object.keys(M));
 if(t=='voix'){const s=STY.VSTY[style];applyRanges(i,s.r,false,w);kv.preset='';
  if(kv.p.lang>0&&kv.p.lyric==0){const W=STY.WORDS[kv.p.lang];kv.p.text=Array.from({length:2+R()*3|0},()=>pick(W)).join(' ');}}
 else if(t=='animal'){const s=STY.ASTY[style];
  // variation autour du preset choisi s'il appartient à ce style (sinon un preset du style)
  const name=(kv.preset&&s.pre.includes(kv.preset)&&R()<.65)?kv.preset:pick(s.pre);presetAnimal(i,name,true);
  const p=kv.p,j=(s.j||.25)*w;for(const k of['press','chaos','sweep','cap','touch','couple','q','detune','buzz','drift','dopplr','mouth','rough','air'])if(typeof p[k]=='number')p[k]=k=='sweep'||k=='hyst'?clamp(p[k]+(R()*2-1)*j*.4,-1,1):clamp(p[k]+(R()*2-1)*j*.3);
  p.rate*=Math.pow(2,(R()*2-1)*j);p.size=Math.round(p.size+(R()*2-1)*j*8);if(p.mode==0)p.fm=clamp(p.fm+(R()*2-1)*j*10,0,100);kv.style=style;kv.preset='';}
 else if(t=='nappe'){const s=STY.NSTY[style];
  // [SON DANS LE STYLE · NAPPES] un preset de la famille sert souvent de point de départ (ex. style
  // « Sombre » → les nappes sombres), puis on varie autour avec les plages du style — des nappes
  // sombres différentes à chaque tirage, sans jamais sortir du style.
  const pn=(kv.preset&&STY.NPRE[kv.preset]&&STY.NPRE[kv.preset].style==style&&R()<.65)?kv.preset
    :pick(Object.keys(STY.NPRE).filter(n=>STY.NPRE[n].style==style));
  if(pn){const q=clone(STY.NPRE[pn].p);for(const k in q)kv.p[k]=q[k];if(q.ops)kv.p.ops=q.ops.map(o=>STY.op(o));}
  applyRanges(i,s.r,true,w);kv.preset='';if(w>1.6){kv.p.chord=R()*15|0;kv.p.inv=R()*3|0;if(R()<.4)kv.p.spread=R();}}
 else{const s=STY.FSTY[style];let o;
  // même idée en FM : on part d'un preset de la famille du style (ex. pluck → guitares), puis on varie
  const fn=(kv.preset&&STY.FPRE_STYLE[kv.preset]==style&&R()<.65)?kv.preset:pick(Object.keys(STY.FPRE).filter(n=>STY.FPRE_STYLE[n]==style));
  if(fn)o=clone(STY.FPRE[fn].p);else{o=s.f();o.ops=o.ops.map(x=>x);}
  kv.p=Object.assign(DEFS.fm(),o);kv.p.ops=(o.ops||[]).map(x=>STY.op(x));if(o.root!=null)kv.root=o.root;else if(s.root)kv.root=s.root;kv.preset='';
  if(w>1.1){const f=w-1;for(const q of kv.p.ops){q.lvl=clamp(q.lvl*rr(1-.45*f,1+.45*f));q.d=Math.max(.01,q.d*Math.pow(2,(R()*2-1)*f*1.2));q.r=Math.max(.01,q.r*Math.pow(2,(R()*2-1)*f));q.det=clamp((q.det||0)+(R()*2-1)*6*f,-20,20);
   if(R()<.25*f)q.ratio=pick([.5,1,2,3,4,5,7,1.41,2.76,3.5]);if(R()<.2*f)q.fb=clamp((q.fb||0)+R()*.5);}kv.p.ops[0].lvl=Math.max(.6,kv.p.ops[0].lvl);kv.p.bright=clamp(rr(.7,1.4),.5,1.5);}}
 kv.style=style||'';pushParams(i);emit({type:'kit',v:i});return kv;}
// [TOUT ALÉATOIRE] réglages communs tirés large : filtre et sa forme, enveloppe de filtre, LFO, jeu,
// unisson, panoramique, accord. C'est ce qui rend le tirage « exotique » au lieu d'un simple écart autour du style.
function exoticCommon(p,keepVoice){
 p.ftype=R()<.55?0:(R()<.5?pick([1,2,5,6]):pick([3,4]));
 p.cut=120*Math.pow(133,R());p.res=R()<.4?rr(.55,.95):rr(0,.45);
 if(p.cut<400&&p.res<.35)p.cut=400;   // un filtre très fermé sans résonance étoufferait le son
 p.envDest=R()*3|0;p.envAmt=rr(-.75,.9);
 p.lfoDest=R()<.14?0:1+(R()*6|0);p.lfoDepth=rr(.05,.85);p.lfoRate=.05*Math.pow(600,R());
 p.lfoWave=R()*6|0;p.lfoMode=R()<.4?1:0;p.lfoFade=R()<.55?0:rr(.2,3);
 p.atk=R()<.7?rr(.001,.12):rr(.15,1.6);p.dec=rr(.05,3.2);p.sus=R()<.5?rr(0,1):1;p.rel=rr(.04,3.2);
 p.a2=rr(.001,2);p.d2=rr(.02,3);p.s2=R()<.5?rr(0,1):1;p.r2=rr(.02,3);
 p.pan=R()<.45?rr(-.7,.7):0;p.tune=R()<.2?rr(-12,12):0;p.gain=rr(.8,1.05);p.img=R()<.4?rr(.2,1):1;
 if(!keepVoice){p.vmode=R()<.62?0:(R()<.5?1:3);p.poly=1+(R()*8|0);p.glide=R()<.35?rr(.02,.45):0;
  p.uniN=2+(R()*7|0);p.uniDet=rr(0,45);}
 return p;}
function randExoticDrum(kv){STY.genDrum(kv,null,R()<.55?pick(Object.keys(STY.CHAR)):'',ALG,2.6);
 const p=kv.p;kv.filt=R()<.85?R()*3|0:0;
 p.cutoff=rr(.35,1);p.drive=R()<.6?rr(0,.6):rr(.05,.18);p.send=R()<.5?rr(0,.45):rr(0,.12);
 if(R()<.5)p.sat=Math.max(p.sat,rr(.2,.7));if(R()<.35)p.crush=Math.max(p.crush,rr(.15,.6));if(R()<.4)p.var=Math.max(p.var,rr(.15,.5));
 kv.poly=R()<.7?1:1+(R()*3|0);if(R()<.25)kv.choke=R()*5|0;
 kv.preset='';kv.style='';return kv;}
// [TOUT ALÉATOIRE] un son complet tiré au hasard, sans être retenu par le style courant : ratios FM
// inharmoniques, accords larges, formants déplacés, vitesses d'animal extrêmes, filtres à peigne.
function randExotic(i){const kv=S.kit.v[i],t=kv.type,p=DEFS[t](),u=rr,P=pick;exoticCommon(p,false);
 if(t=='voix')Object.assign(p,{vowel:R(),vowel2:R(),talk:R(),shift:u(-1,1),buzz:R(),breath:R()*.9,reso:R(),rand:R(),
  lang:R()<.55?[1,2,3,4][R()*4|0]:0,lyric:R()<.3?1+(R()*8|0):0,artic:R(),cons:R(),pos:R()<.2?R()*127|0:0,loop:0,
  atk:u(.004,.6),rel:u(.08,2.5)});
 else if(t=='animal')Object.assign(p,{mode:R()*5|0,press:u(.35,1),chaos:R()*.8,size:Math.round(u(-18,18)),sweep:u(-1,1),
  rate:.05*Math.pow(800,R()),group:R()*14|0,temp:u(5,40),touch:R()*.7,couple:R()*.8,cap:R(),hyst:u(-1,1),fm:u(0,80),
  cgroup:R()<.5?R():0,click:R(),q:R(),detune:R()*.8,buzz:R(),drift:R(),dopplr:R(),mouth:R(),rough:R(),air:R()*.8});
 else if(t=='nappe')Object.assign(p,{eng:R()*4|0,chord:R()*15|0,inv:R()*4|0,spread:R()<.5?R():0,uni:1+(R()*8|0),det:u(0,45),
  width:R(),sub:R()<.5?R()*.7:0,mid:R()*.6,tex:R(),evo:R(),evoAmt:R(),fbreath:R()*.8,chorus:R()*.8,
  atk:u(.01,2.5),rel:u(.2,4),cut:120*Math.pow(133,R()),res:R()*.85,envAmt:u(-.5,.8)});
 else{Object.assign(p,{alg:R()*8|0,bright:u(.4,1.7),ks:R()*.8});
  p.ops=p.ops.map(o=>STY.op({ratio:P([.5,1,1.41,2,2.76,3,3.5,4,5,7,9,11.7]),fix:R()<.12?1:0,fhz:u(80,4000),det:u(-25,25),lvl:u(.1,.95),
   a:R()<.8?.001:u(.01,.6),d:u(.05,2.5),s:R()*.9,r:u(.05,1.4),fb:R()<.5?R()*.8:0,vel:R()*.9,wave:R()<.65?0:R()*4|0}));
  p.ops[0].lvl=u(.7,1);}
 // le filtre et le LFO exotiques ne doivent pas noyer le son : cutoff un peu plus ouvert sur les graves
 if(t=='nappe'||t=='fm')p.cut=Math.max(p.cut,180);
 kv.p=p;kv.preset='';kv.style='';pushParams(i);emit({type:'kit',v:i});return kv;}
function randFull(i,style,ch){const kv=S.kit.v[i],t=kv.type;
 if(modOf(t)){const md=modOf(t);kv.p=moduleFresh(kv);if(md.random)md.random(kv,'',2.7,R);
  // les modules gardent leur jeu de voix, mais gagnent le filtre, le LFO et l'enveloppe exotiques
  exoticCommon(kv.p,1);kv.preset='';kv.style='';pushParams(i);emit({type:'kit',v:i});return kv;}
 if(t=='drum'){randExoticDrum(kv);applyParams();emit({type:'kit',v:i});return kv;}
 return randExotic(i);}
// [interface] son tiré au hasard dans le style, rendu sans toucher la piste ni l'historique (son B du morphing)
function randClone(i,style,ch){const keep=clone(S.kit.v[i]);randStyleControle(i,style||S.kit.v[i].style||null,ch,1.7);const out=clone(S.kit.v[i]);S.kit.v[i]=keep;pushParams(i);applyParams();return out;}
function randKit(group,style,ch){const lo=group==1?4:0,hi=group==1?8:group==0?4:8;for(let i=lo;i<hi;i++)style?randStyleControle(i,style,ch):randFullControle(i);}
// motif aléatoire : chaque tirage choisit un caractère (grille, euclidien, épars, dense, cassé) et une densité très variable,
// pour que deux tirages ne se ressemblent pas ; les notes viennent de la gamme choisie (ou d'une gamme au hasard)
const FEEL=['grille','grille','euclide','epars','dense','casse'];
function euclid(k,n,rot){const a=[];for(let j=0;j<n;j++)a.push((Math.floor((j+1)*k/n)-Math.floor(j*k/n))?1:0);return a.map((_,j)=>a[((j+rot)%n+n)%n]);}
function tonalScale(){const T=TON();return T.on?(TONAL[T.sc]||TONAL[0]).i.slice():null;}
function genTrack(v,sc,dens,feel,genre){const T=S.pat.t[v];sc=sc||tonalScale()||pick(SCALES);dens=dens==null?rr(.4,1.6):dens;feel=feel||pick(FEEL);genre=genre||pick(GENRES);
 T.s=Array.from({length:64},newStep);const len=T.len,nt=k=>sc[((k%sc.length)+sc.length)%sc.length]+12*Math.floor(k/sc.length);
 const E=feel=='euclide'?euclid(Math.max(1,Math.round(len*rr(.12,v==3?.75:.5))),len,R()*len|0):null;
 const mot=Array.from({length:4},()=>R()*sc.length*1.6|0);// petite cellule mélodique répétée et variée
 const D=feel=='epars'?dens*.45:feel=='dense'?dens*1.7:feel=='casse'?dens*1.1:dens;
 for(let j=0;j<len;j++){const q=j%16,beat=q%4==0,e8=q%2==0,st=T.s[j];let p=0;
  if(E)p=E[j]?1:0;
  else switch(v){
   case 0:p=genre=='quatre'?(beat?1:q==14?.25:.06):genre=='casse'?([0,10].includes(q)?1:[3,6,11,14].includes(q)?.35:.06):genre=='lent'?(q==0?1:q==11?.6:.05):(q==0?1:beat?.5:e8?.2:.12);break;
   case 1:p=beat?.12:e8?.22:.18;break;
   case 2:p=genre=='lent'?(q==8?1:.05):(q==4||q==12)?.95:(q==14||q==7||q==9||q==15)?.25:.06;break;
   case 3:p=genre=='lent'?(e8?.6:.25):e8?.85:.5;break;
   case 4:p=beat?.25:.12;break;case 5:p=beat?.55:e8?.38:.28;break;case 6:p=beat?.1:.06;break;
   case 7:p=q==0?(j%32==0?1:.6):q==8?.18:0;break;}
  if(feel=='casse'&&R()<.25)p=1-p;
  if(R()>=Math.min(1,p*(E?1:D)))continue;st.on=1;
  if(v==0)st.acc=q==0&&R()<.6?1:0;
  else if(v==2){st.acc=(q==4||q==12)?1:0;st.pr=(q==4||q==12)?0:(R()<.5?2:0);st.rat=R()<.1?2:1;}
  else if(v==3){st.acc=q%4==2&&R()<.6?1:0;st.rat=R()<.12?pick([2,3,4]):1;st.pr=!e8&&R()<.35?pick([1,2]):0;}
  else if(v==1){st.nt=pick([0,0,3,5,7,-5,12]);st.rat=R()<.08?2:1;}
  else if(v==4){st.nt=nt(R()<.6?mot[j%4]:R()*sc.length*1.5|0);st.pr=R()<.3?2:0;st.gt=pick([1,1,2,3]);}
  else if(v==5){st.nt=nt(R()<.55?mot[(j>>1)%4]:R()*sc.length*1.3|0)+(R()<.15?-12:R()<.12?12:0);st.acc=beat&&R()<.5?1:0;st.gt=pick([.5,.8,1,2]);}
  else if(v==6){st.pr=R()<.5?2:0;st.gt=pick([1,2,4]);st.nt=R()<.4?nt(R()*sc.length|0):0;}
  else if(v==7){st.nt=pick([0,0,sc[2]||5,sc[3]||7,-(12-(sc[sc.length-1]||10))]);st.gt=q==0?pick([7.5,15.5]):3.5;}}
 if(!T.s.slice(0,len).some(x=>x.on)){const j=v==2&&len>4?4:v==6||v==4?(len>8?8:0):0;T.s[j].on=1;}}
const GENRES=['droit','quatre','casse','lent'];
const POLY=[16,16,16,12,8,6,5,7,10,32,24];
function genAll(poly,grp){const sc=tonalScale()||pick(SCALES),d=rr(.45,1.5),ge=pick(GENRES),fe=R()<.3?'euclide':null;for(let v=0;v<NV;v++){if(grp!=null&&Math.floor(v/4)!=grp)continue;const T=S.pat.t[v];if(poly)T.len=v==0?16:pick(POLY);genTrack(v,sc,d*rr(.65,1.4),fe||(R()<.6?'grille':pick(FEEL)),ge);T.mute=0;}if(poly)for(let i=0;i<NV;i++)resyncTrack(i);}
function doubleSeq(){for(let v=0;v<NV;v++){const T=S.pat.t[v],L=T.len;if(L>=64)continue;const nl=Math.min(64,L*2);for(let j=L;j<nl;j++)T.s[j]=clone(T.s[j-L]);
 if(T.au)for(const id in T.au){const a=T.au[id],q=a.length/64;for(let j=L*q;j<nl*q;j++)a[j]=a[j-L*q];}T.len=nl;}for(let i=0;i<NV;i++)resyncTrack(i);}
function clearAll(){for(let v=0;v<NV;v++)S.pat.t[v].s=Array.from({length:64},newStep);}
