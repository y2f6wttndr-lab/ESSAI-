/* TAMBOUR·5 — moteur · Aperçu d’un son (portrait de l’écran d’édition).
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ [interface] APERÇU D'UN SON (portrait pour l'écran d'édition) ============================ */
// batterie : rendu direct du coup ; synthés : une note de 0,7 s rendue hors ligne (n'interrompt pas la lecture)
async function preview(i,o={}){const pl=playerOf(i);if(pl&&pl.preview)return pl.preview(i,{sr:o.sr||22050,sec:o.sec||.7},API);return previewOld(i,o);}
async function previewOld(i,o={}){const kv=S.kit.v[i],sr=o.sr||22050,sec=o.sec||.7;
 if(kv.type=='drum'){const P={algo:kv.algo,mode:kv.mode,nt:0,q:S.quant};for(const k of RK)P[k]=clamp(kv.p[k]);return{d:DSP.render(P,sr),sr};}
 const c=new OfflineAudioContext(1,Math.ceil(sec*sr),sr);await loadWorklet(c);const nt=o.note||kv.root;
 const nd=new AudioWorkletNode(c,'tb-synth',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{kind:kv.type,params:clone(kv.p),events:[{y:'on',n:nt,v:.85,t:0},{y:'off',n:nt,t:sec*.62}]}});
 nd.connect(c.destination);const b=await c.startRendering();return{d:b.getChannelData(0),sr};}
// morphing : réglages appliqués sans entrée d'historique (le geste se valide à la fin)
function morphSet(i,o){const kv=S.kit.v[i];if(!o||o.type!==kv.type)return;
 if(kv.type=='drum'){for(const k of['algo','mode','filt'])if(o[k]!=null)kv[k]=o[k];Object.assign(kv.p,o.p);}
 else{kv.p=o.p;if(o.mix)Object.assign(kv.mix,o.mix);if(o.root!=null)kv.root=o.root;pushParams(i);}
 if(o.fx)kv.fx=Object.assign(kv.fx||fxDef(),o.fx);applyParamsSoon();}
function hasNotes(i){const T=S.pat.t[i];for(let k=0;k<T.len;k++)if(T.s[k].on)return true;return false;}
