/* TAMBOUR·5 — moteur · Batterie : rendu des sons, cache, Web Worker, déclenchement (drumHit).
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ BATTERIE : rendu et cache ============================ */
const CACHE=new Map(),LAST=new Map(),PEND=new Set(),ATTENTE=new Map();
// [CACHE] deux plafonds : le nombre de tampons (compatibilité) et surtout les OCTETS. Un rendu peut durer
// jusqu'à 4 s (soit ~768 Ko à 48 kHz en mono) : 160 tampons pouvaient approcher 120 Mo. 40 Mio est une
// valeur de départ prudente, à calibrer sur l'iPad le plus modeste (le processus web peut être tué pour mémoire).
const CACHE_MAX=160,CACHE_MAX_OCTETS=40*1024*1024,GESTE_MS=180;
let cacheOctets=0;
let batDernierReglage=0,WK=null;
// marque le début d'un geste de réglage : pendant GESTE_MS, le rendu du worker attend le relâchement
function batToucher(){batDernierReglage=typeof performance!=='undefined'?performance.now():0;}
try{if(typeof Worker!='undefined'&&typeof Blob!='undefined'){const src='const D=('+TB_DRUM_DSP.toString()+')();onmessage=e=>{const d=e.data;let o;try{o=D.render(d.P,d.sr);}catch(err){o=new Float32Array(1);}postMessage({key:d.key,v:d.v,nt:d.P.nt||0,sr:d.sr,o},[o.buffer]);};';
 WK=new Worker(URL.createObjectURL(new Blob([src],{type:'application/javascript'})));
 WK.onmessage=e=>{const d=e.data;PEND.delete(d.key);putBuf(d.key,d.v,d.nt,d.o,d.sr);};WK.onerror=()=>{WK=null;PEND.clear();};}}catch(e){WK=null;}
function mkBuf(d,sr){const b=new AudioBuffer({numberOfChannels:1,length:Math.max(1,d.length),sampleRate:sr});b.copyToChannel(d,0);return b;}
const octetsBuf=b=>b.length*b.numberOfChannels*4;
function putBuf(key,v,nt,d,sr){const b=mkBuf(d,sr),n=octetsBuf(b);
 if(CACHE.has(key)){cacheOctets-=octetsBuf(CACHE.get(key));CACHE.delete(key);}
 CACHE.set(key,b);cacheOctets+=n;
 while(CACHE.size>1&&(CACHE.size>CACHE_MAX||cacheOctets>CACHE_MAX_OCTETS)){
  const k=CACHE.keys().next().value;cacheOctets-=octetsBuf(CACHE.get(k));CACHE.delete(k);}
 if(CACHE.size===1&&cacheOctets>CACHE_MAX_OCTETS){CACHE.delete(key);cacheOctets-=n;}   // un seul tampon trop gros : ne pas le garder
 if(cacheOctets<0)cacheOctets=0;
 if(v!=null&&!O)LAST.set(v,{b,nt});return b;}
const RK=['tune','decay','p1','p2','click','punch','pcurve','sat','noise','ndec','ncol','crush'];
const estBruite=P=>!['fold','wt','simple','complex','zap','bbox'].includes(ALG[P.algo].id)||P.noise>0;
const cleBuf=(P,bruit,q)=>{q=q||400;return [q,SR,P.algo,P.mode,P.q,...RK.map(k=>Math.round((P[k]||0)*q)),P.nt||0,bruit].join(',');};
// pendant un geste, un seul rendu par piste est envoyé, GESTE_MS après le dernier mouvement, avec la clé exacte
function batProgrammer(v,P,bruit){const a=ATTENTE.get(v);if(a&&a.timer)clearTimeout(a.timer);
 const key=cleBuf(P,bruit,400);
 ATTENTE.set(v,{key,P:Object.assign({},P),timer:setTimeout(()=>{ATTENTE.delete(v);if(!WK||O||CACHE.has(key)||PEND.has(key))return;PEND.add(key);WK.postMessage({key,v,P,sr:SR});},GESTE_MS)});}
function batAnnuler(v){const a=ATTENTE.get(v);if(a){clearTimeout(a.timer);ATTENTE.delete(v);}}
function getBuf(v,P,async){const noisy=estBruite(P),bruit=noisy?(R()*2|0):0;
 const geste=!!(async&&!O&&batDernierReglage&&(typeof performance==='undefined'?0:performance.now())-batDernierReglage<GESTE_MS);
 const key=cleBuf(P,bruit,geste?100:400);
 let b=CACHE.get(key);if(b){CACHE.delete(key);CACHE.set(key,b);if(!O)LAST.set(v,{b,nt:P.nt||0});return{b,r:1};}
 if(async&&WK&&!O){const L=LAST.get(v);
  if(geste){batProgrammer(v,P,bruit);if(L)return{b:L.b,r:Math.pow(2,((P.nt||0)-L.nt)/12)};}
  else if(L){if(!PEND.has(key)){PEND.add(key);WK.postMessage({key,v,P,sr:SR});}return{b:L.b,r:Math.pow(2,((P.nt||0)-L.nt)/12)};}}
 if(!geste)batAnnuler(v);
 const tf=(typeof performance!=='undefined'?performance.now():0),d=DSP.render(P,SR);
 if(typeof DEVST!=='undefined'){DEVST.froid++;DEVST.froidMs+=(typeof performance!=='undefined'?performance.now():0)-tf;}
 return{b:putBuf(key,v,P.nt||0,d,SR),r:1};}
const precharger=()=>{if(!WK||!ctx||O||playing)return 0;let n=0;
 const demander=(v,P)=>{for(const b of (estBruite(P)?[0,1]:[0])){const key=cleBuf(P,b);if(CACHE.has(key)||PEND.has(key))continue;PEND.add(key);WK.postMessage({key,v,P,sr:SR});n++;}};
 for(let v=0;v<NV;v++){const kv=S.kit.v[v];if(!kv||kv.type!=='drum')continue;
  const P0={algo:kv.algo,mode:kv.mode,nt:0,q:S.quant};for(const k of RK)P0[k]=clamp(kv.p[k]);
  demander(v,P0);   // pad : note de base (nt 0), comme l'audition et le déclenchement à l'écran
  const T=S.pat.t[v],st=T.s.slice(0,T.len).find(x=>x.on);if(!st)continue;
  demander(v,Object.assign({},P0,{nt:(st.nt||0)+(st.tr||0)}));}
 return n;};
const VAR=[[0,0,0],[.6,.4,-.08],[-.5,-.3,.05],[.25,-.5,-.12]];
function drumHit(v,t,vel,lk,nt=0,gate=0){devLate(t);const kv=S.kit.v[v];
 if(kv.type!='drum'){const pl=playerOf(v);t=Math.max(t,ctx.currentTime);if(pl)pl.hit(v,t,vel,nt,API);emit({t,type:'hit',v});return;}
 const L=S.kit.lfo,P={algo:kv.algo,mode:kv.mode,nt,q:S.quant};
 for(const k of RK){let x=(lk&&lk[k]!=null)?lk[k]:kv.p[k];const di=DPN.indexOf(k);if(di>=0&&L.dest[v]==di+1)x+=lfoVal(t)*L.depth[v]*.5;P[k]=clamp(x);}
 if(lk&&lk.algo!=null){P.algo=lk.algo;P.mode=lk.mode||0;}
 if(kv.p.var>0){const o=VAR[R()*4|0],w=kv.p.var;P.tune=clamp(P.tune+o[0]*w*.03);P.decay=clamp(P.decay+o[1]*w*.08);vel*=1+o[2]*w*1.5;}
 const gb=getBuf(v,P,!!(playing&&!O)),src=ctx.createBufferSource(),g=ctx.createGain();t=Math.max(t,ctx.currentTime);
 src.buffer=gb.b;if(gb.r!==1)src.playbackRate.value=gb.r;g.gain.value=clamp(vel,0,1.5);src.connect(g);
 let out=g;const noeuds=[g];if(kv.p.velb>0){const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=800*Math.pow(24,1-kv.p.velb*(1-clamp(vel)));g.connect(f);out=f;noeuds.push(f);}
 if(kv.p.pan){const pn=ctx.createStereoPanner();pn.pan.value=kv.p.pan;out.connect(pn);out=pn;noeuds.push(pn);}
 out.connect(G.V[v].inp);src.start(t);
  // [GATE] tenu : le coup s'arrête au bout de la longueur demandée (fondu de 3 ms, aucun clic). La batterie n'a pas de
  // note-off : c'est ici, à la source, qu'on coupe — sinon le GATE ne faisait rien sur les quatre pistes de batterie.
  // gate (secondes) = DURÉE du pas (st.gt) transmise par le séquenceur, comme pour les synthés ; 0 = coup libre
  // (pad, pré-écoute) : seul l'effet GATE global (gateMul) le raccourcit alors.
  const gm=gateMul();
  let len=0;
  if(gate>0)len=Math.max(.02,gate*gm);
  else if(gm<.995){const Tv=S.pat.t[v],sd=base16()*((DIVS[Tv.div]||DIVS[0])/(MULS[Tv.mul]||MULS[0]));len=Math.max(.025,sd*gm);}
  if(len>0){
   try{g.gain.setTargetAtTime(0,t+len,.003);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-06-batterie', e); }try{src.stop(t+len+.02);}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-06-batterie', e); }}
 const cur=G.V[v].cur,poly=Math.max(1,kv.poly|0),cut=(c,rl)=>{c.g.gain.setTargetAtTime(0,t,rl);try{c.src.stop(t+rl*8)}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-06-batterie', e); }};
 while(cur.length>=poly)cut(cur.shift(),.004);
 if(kv.choke)for(let j=0;j<NV;j++)if(j!=v&&S.kit.v[j].choke==kv.choke){const cj=G.V[j].cur;while(cj.length)cut(cj.shift(),.006);}
 cur.push({src,g});src.onended=()=>{const k=cur.findIndex(x=>x.src===src);if(k>=0)cur.splice(k,1);try{src.disconnect();}catch(e){/* source déjà arrêtée */}for(const n of noeuds){try{n.disconnect();}catch(e){/* nœud déjà déconnecté */}}};
 emit({t,type:'hit',v});}
