/* TAMBOUR·5 — moteur · DÉMASQUAGE (complète le mastering) : EQ intelligente entre les pistes.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 * Licence : GPL-3.0 (voir CREDITS.md).
 *
 * Le mastering (05-mastering.js, DSP tb-mst) règle l'équilibre du mélange ENTIER. Le démasquage règle les pistes ENTRE ELLES :
 * quand deux pistes remplissent la même bande de fréquences (grosse caisse et basse dans le grave, caisse claire et voix dans le
 * bas-médium…), la piste de moindre priorité est creusée dans cette bande, d'autant plus que les deux y sont fortes.
 *   - 6 bandes d'une octave (63 Hz à 2,5 kHz) ; une cloche par bande et par piste : des filtres natifs (BiquadFilterNode), posés
 *     entre le panoramique de la piste et ses sorties (directe et effets de jeu) ; aucun calcul JS dans le fil audio ;
 *   - une cloche MANUELLE par piste, réglée par deux paramètres de la tranche : FREQ. DÉMASQUAGE (kv.fx.dmqf, 20–20 000 Hz)
 *     et GAIN DÉMASQUAGE (kv.fx.dmqg, ±18 dB). Un gain non nul (atténuation ou boost) prend la main sur le creusement
 *     automatique de la bande la plus proche (à moins d'une octave) : cette bande est neutralisée et la cloche manuelle la
 *     remplace ; les autres bandes gardent le démasquage automatique. DÉMASQUAGE QTÉ à 0 ne laisse que les cloches manuelles ;
 *   - l'analyse lit l'analyseur de chaque piste (déjà là, AVANT la correction : pas de boucle), toutes les 100 ms, sur le fil
 *     principal, sans rien allouer après le premier passage ;
 *   - les corrections AUTOMATIQUES glissent (setTargetAtTime, 0,12 s) et ne dépassent jamais 6 dB × la quantité choisie ;
 *   - priorités par piste (1 à 5) : par défaut T1 grosse caisse 5, T3 caisse claire 4, T5 et T6 3, les autres 2 ;
 *   - éteint, les filtres sont retirés du chemin (rien ne tourne) ; à l'export (rendu hors temps réel), les corrections du
 *     moment sont figées dans le rendu.
 * Réglages rangés avec le kit (S.kit.dmq = { on, q, prio[8] }) et avec chaque piste (kv.fx.dmqf, kv.fx.dmqg) : ils suivent
 * le projet et passent par annuler / rétablir.
 * Hypothèses à mesurer à l'oreille et sur iPad : seuil −50 dB, plafond 6 dB, lissage 0,8, période 100 ms, Q 1,4.
 */
/* ============================ [DÉMASQUAGE] ============================ */
const DMQ_F=[63,125,250,500,1000,2500],DMQ_NB=6,DMQ_THR=-50,DMQ_MAX=6,DMQ_GMAN=18;
const DMQ={g:Array.from({length:NV},()=>new Float32Array(DMQ_NB)),e:Array.from({length:NV},()=>new Float32Array(DMQ_NB).fill(-120)),
 t:Array.from({length:NV},()=>new Float32Array(DMQ_NB)),mg:new Float32Array(NV),fft:null,coll:[],on:false,timer:null};
function dmqDef(){return{on:0,q:.6,prio:[5,2,4,2,3,3,2,2]};}
function dmqCfg(){const k=S.kit;if(!k.dmq||typeof k.dmq!=='object')k.dmq=dmqDef();const d=k.dmq;if(!Array.isArray(d.prio)||d.prio.length!==NV)d.prio=dmqDef().prio;return d;}
// [FREQ. / GAIN PAR PISTE] réglages rangés dans la tranche (kv.fx.dmqf, kv.fx.dmqg) : ils suivent la piste, le projet,
// l'annuler / rétablir, le MIDI learn et l'automation, comme les autres réglages d'insert.
function dmqMan(i){const fx=S.kit.v[i]&&S.kit.v[i].fx,f=fx?+fx.dmqf:NaN,g=fx?+fx.dmqg:NaN;
 return {f:isFinite(f)?clamp(f,20,20000):1000,g:isFinite(g)?clamp(g,-DMQ_GMAN,DMQ_GMAN):0};}
// pose les cloches d'une piste entre pan et dry/wet (fige = gains de départ, pour un rendu hors temps réel)
function dmqPose(g,fige){const c=g.c;
 for(let i=0;i<NV;i++){const V=g.V[i];
  // une piste sans panoramique accessible (moteur qui ne l'expose pas) est laissée telle quelle :
  // le démarrage ne doit JAMAIS échouer à cause du démasquage.
  if(!V||V.dmq||!V.pan||!V.dry||!V.wet)continue;
  const bq=DMQ_F.map((f,k)=>{const b=c.createBiquadFilter();b.type='peaking';b.frequency.value=f;b.Q.value=1.4;b.gain.value=fige?DMQ.g[i][k]:0;return b;});
  // cloche manuelle de la piste (FREQ. / GAIN), après les 6 bandes automatiques
  const M=dmqMan(i),man=c.createBiquadFilter();man.type='peaking';man.frequency.value=M.f;man.Q.value=1.4;man.gain.value=M.g;
  bq.push(man);DMQ.mg[i]=M.g;
  for(let k=0;k<bq.length-1;k++)bq[k].connect(bq[k+1]);
  try{V.pan.disconnect(V.dry);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-30-demarquage', e); }try{V.pan.disconnect(V.wet);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-30-demarquage', e); }
  V.pan.connect(bq[0]);bq[bq.length-1].connect(V.dry);bq[bq.length-1].connect(V.wet);V.dmq=bq;}}
// retire les cloches : pan reprend son chemin direct
function dmqRetire(g){for(let i=0;i<NV;i++){const V=g.V[i];if(!V||!V.dmq)continue;
 try{V.pan.disconnect(V.dmq[0]);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-30-demarquage', e); }for(const b of V.dmq){try{b.disconnect();}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-30-demarquage', e); }}
 if(V.pan&&V.dry&&V.wet){try{V.pan.connect(V.dry);V.pan.connect(V.wet);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-30-demarquage', e); }}
 V.dmq=null;}
 for(const a of DMQ.g)a.fill(0);DMQ.mg.fill(0);DMQ.coll=[];}
// rendu hors temps réel : mêmes corrections qu'à l'écoute, figées
function dmqRendu(g){if(dmqCfg().on)dmqPose(g,true);}
// analyse : énergie moyenne par bande (dB), lissée ; puis collisions et corrections
function dmqTick(){
 const C=dmqCfg(),L=LIVE;if(!L||G!==L||!ctx)return;
 if(!!C.on!==DMQ.on){DMQ.on=!!C.on;if(DMQ.on)dmqPose(L,false);else dmqRetire(L);emit({type:'dmq'});}
 if(!DMQ.on||ctx.state!=='running')return;
  // [FREQ. / GAIN] la cloche manuelle de chaque piste suit ses deux réglages (fréquence lissée 50 ms, gain 120 ms)
 const now=ctx.currentTime;
 for(let i=0;i<NV;i++){const V=L.V[i];if(!V||!V.dmq)continue;const M=dmqMan(i),b=V.dmq[DMQ_NB];
  if(Math.abs(b.frequency.value-M.f)>.5)try{b.frequency.setTargetAtTime(M.f,now,.05);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-30-demarquage', e); }
  if(Math.abs(DMQ.mg[i]-M.g)>.01){DMQ.mg[i]=M.g;try{b.gain.setTargetAtTime(M.g,now,.12);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-30-demarquage', e); }}}
 if(!L.V||!L.V[0]||!L.V[0].scp)return;
 const n=L.V[0].scp.frequencyBinCount,hz=SR/(2*n);if(!DMQ.fft||DMQ.fft.length!==n)DMQ.fft=new Float32Array(n);
 for(let i=0;i<NV;i++){const E=DMQ.e[i];
  if(!actOK(i)||(S.pat.t[i]&&S.pat.t[i].mute)){E.fill(-120);continue;}
  L.V[i].scp.getFloatFrequencyData(DMQ.fft);
  for(let k=0;k<DMQ_NB;k++){const a=Math.max(1,Math.floor(DMQ_F[k]/1.414/hz)),b=Math.min(n-1,Math.ceil(DMQ_F[k]*1.414/hz));let p=0;
   for(let j=a;j<=b;j++){const x=DMQ.fft[j];if(x>-200)p+=Math.pow(10,x/10);}
   // énergie de la bande : somme des cases (pas la moyenne)
   const v=p>0?10*Math.log10(p):-120;E[k]=E[k]*.8+Math.max(-120,v)*.2;}}
 // collisions : deux pistes au-dessus du seuil dans la même bande → la moins prioritaire est creusée
 const T=DMQ.t,q=clamp(+C.q||0,0,1),P=C.prio;for(const a of T)a.fill(0);
 let nc=0;DMQ.coll.length=0;
 for(let k=0;k<DMQ_NB;k++)for(let a=0;a<NV;a++){const ea=DMQ.e[a][k];if(ea<DMQ_THR)continue;
  for(let b=a+1;b<NV;b++){const eb=DMQ.e[b][k];if(eb<DMQ_THR)continue;
   let dom=a,sub=b;if((P[b]|0)>(P[a]|0)||((P[b]|0)===(P[a]|0)&&eb>ea)){dom=b;sub=a;}
   const ed=DMQ.e[dom][k],es=DMQ.e[sub][k],ov=clamp((es-DMQ_THR)/24,0,1)*clamp((ed-DMQ_THR)/24,0,1);
   const att=DMQ_MAX*q*ov*((P[dom]|0)===(P[sub]|0)?.5:1);
   if(att>T[sub][k])T[sub][k]=att;
   if(att>.5&&nc<24){DMQ.coll.push({dom,sub,f:DMQ_F[k],db:-att});nc++;}}}
 // [FREQ. / GAIN] une piste qui règle son GAIN sur une fréquence prend la main sur le creusement automatique de la
 // bande la plus proche (à moins d'une octave) : cette bande est neutralisée, la cloche manuelle la remplace.
 for(let i=0;i<NV;i++){const M=dmqMan(i);if(!M.g)continue;let kb=-1,bd=9;
  for(let k=0;k<DMQ_NB;k++){const d=Math.abs(Math.log2(M.f/DMQ_F[k]));if(d<bd){bd=d;kb=k;}}
  if(kb>=0&&bd<1)T[i][kb]=0;}
 // corrections : seulement quand elles bougent de plus de 0,25 dB
 for(let i=0;i<NV;i++){const V=L.V[i];if(!V||!V.dmq)continue;
  for(let k=0;k<DMQ_NB;k++){const want=-T[i][k];if(Math.abs(want-DMQ.g[i][k])<.25)continue;DMQ.g[i][k]=want;try{V.dmq[k].gain.setTargetAtTime(want,now,.12);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-30-demarquage', e); }}}}
function dmqDemarre(){if(DMQ.timer)return;DMQ.timer=setInterval(dmqTick,100);
 // le premier relevé ne doit jamais empêcher le moteur de démarrer (il est appelé depuis TB.init)
 try{dmqTick();}catch(e){console.warn('démasquage : '+(e&&e.message||e));}}
// réglages : TB.dmq.set({ on, q, prio, pistes })
// [PRESETS] pistes = 8 entrées { f, g } : la FREQ. et le GAIN de la cloche manuelle de chaque piste.
// Une seule écriture (donc un seul pas d'historique) pose le démasquage global et les 8 cloches.
function dmqSet(o){const C=dmqCfg();if(!o)return clone(C);
 if(o.on!=null)C.on=o.on?1:0;if(o.q!=null)C.q=clamp(+o.q,0,1);
 if(Array.isArray(o.prio)&&o.prio.length===NV)C.prio=o.prio.map(x=>clamp(x|0,1,5));
 if(Array.isArray(o.pistes))for(let i=0;i<NV;i++){const p=o.pistes[i];if(!p)continue;const kv=S.kit.v[i];if(!kv)continue;
  if(!kv.fx)kv.fx=fxDef();
  if(p.f!=null)kv.fx.dmqf=clamp(+p.f,20,20000);
  if(p.g!=null)kv.fx.dmqg=clamp(+p.g,-DMQ_GMAN,DMQ_GMAN);}
 dmqTick();emit({type:'dmq'});return clone(C);}
