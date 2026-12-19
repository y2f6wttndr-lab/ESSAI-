/* TAMBOUR·5 — moteur · Presets : animaux, voix, modules.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ PRESETS ============================ */
// [ANTI-RÉPÉTITION] un preset choisi à la main entre dans la mémoire glissante :
// un tirage aléatoire ultérieur ne doit pas rejouer exactement ce son.
function memoirePreset(i, kv) {
  if (typeof TB_REPETITION === 'undefined') return;
  try { TB_REPETITION.retenir(kv.type, i, TB_REPETITION.empreinte(kv.type, kv)); }
  catch (e) { if (globalThis.journal && globalThis.journal.avertir) globalThis.journal.avertir('aleatoire', e); }
}
function presetAnimal(i,name,noPush){const kv=S.kit.v[i],pr=STY.APRE[name];if(!pr||kv.type!='animal')return false;
 const p=DEFS.animal(),st=(STY.APRE_STYLE&&STY.APRE_STYLE[name])||pr.style||'';
 for(const k in pr){if(k=='root')kv.root=pr.root;else if(k!='style')p[k]=pr[k];}
 kv.p=p;kv.preset=name;kv.style=st;if(!noPush){pushParams(i);memoirePreset(i,kv);}return true;}
function presetVoix(i,name){const kv=S.kit.v[i],pr=STY.VPRE[name];if(!pr||kv.type!='voix')return false;
 const q={};for(const k in pr)if(k!='style')q[k]=pr[k];
 kv.p=Object.assign(DEFS.voix(),q);kv.preset=name;
 const st=(STY.VPRE_STYLE&&STY.VPRE_STYLE[name])||pr.style||'';kv.style=st;pushParams(i);memoirePreset(i,kv);return true;}
function presets(kind){const m=modOf(kind);if(m)return Object.keys(m.presets||{});
 if(kind=='animal')return Object.keys(STY.APRE);if(kind=='voix')return Object.keys(STY.VPRE);
 if(kind=='fm')return Object.keys(STY.FPRE||{});if(kind=='nappe')return Object.keys(STY.NPRE||{});return[];}
// style d'un preset : c'est lui que « SON DANS LE STYLE » reprend quand le bouton STYLE est sur TOUS
function presetStyleOf(kind,name){const m=modOf(kind);if(m)return (m.presetStyles&&m.presetStyles[name])||'';
 if(kind=='animal')return (STY.APRE_STYLE&&STY.APRE_STYLE[name])||((STY.APRE[name]||{}).style)||'';
 if(kind=='voix')return (STY.VPRE_STYLE&&STY.VPRE_STYLE[name])||((STY.VPRE[name]||{}).style)||'';
 if(kind=='fm'||kind=='nappe'){const T=kind=='fm'?STY.FPRE:STY.NPRE,E=T&&T[name];return (E&&E.style)||'';}return '';}
function presetModule(i,name){const kv=S.kit.v[i],m=modOf(kv.type),pr=m&&m.presets&&m.presets[name];
 if(pr){const d=DEFS[kv.type](),q=clone(pr);
  // [DNB] un preset de module peut porter sa note racine (root) hors des réglages p
  if(q.root!=null){kv.root=q.root;delete q.root;}
  Object.assign(d,q);
  // un preset remet le son à neuf (filtre, LFO, enveloppe compris) ; l'ÉCHANTILLONS garde sa banque et son
  // échantillon, le TTS le texte que l'utilisateur a tapé (TEXTE LIBRE)
  if(kv.type=='sample'){d.bank=kv.p.bank||'';d.smp=kv.p.smp|0;d.map=kv.p.map|0;}
  if(kv.type=='tts')d.text=kv.p.text||'';
  kv.p=d;kv.preset=name;kv.style=presetStyleOf(kv.type,name);pushParams(i);memoirePreset(i,kv);emit({type:'kit',v:i});return true;}
 // moteurs intégrés FM et NAPPES : leurs presets sont des photos complètes (voir STY.FPRE / STY.NPRE)
 const T=kv.type=='fm'?STY.FPRE:kv.type=='nappe'?STY.NPRE:null,E=T&&T[name];
 if(E){const d=DEFS[kv.type](),q=clone(E.p||{});
  for(const k in q)d[k]=q[k];
  if(kv.type=='fm'&&Array.isArray(q.ops))d.ops=q.ops.map(o=>STY.op(o));
  if(E.root!=null)kv.root=E.root;
  kv.p=d;kv.preset=name;kv.style=E.style||'';pushParams(i);memoirePreset(i,kv);emit({type:'kit',v:i});return true;}
 return false;}
