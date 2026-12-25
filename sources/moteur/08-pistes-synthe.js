/* TAMBOUR·5 — moteur · Pistes synthé : notes, réglages, moteur de chaque piste (setType).
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ PISTES SYNTHÉ ============================ */
function noteOn(i,note,vel=1,t){if(!ctx)return;const live=t==null;t=live?ctx.currentTime:t;
 if(KIND[i]=='drum'){drumHit(i,t,vel,null,note-60);return;}
 if(live&&arpNoteOn(i,note,clamp(vel)))return;   // [ARPÈGE] la note tenue nourrit l'arpège au lieu de sonner
 post(i,{y:'on',n:note,v:clamp(vel),t});emit({t,type:'on',v:i,n:note});}
function noteOff(i,note,t){if(!ctx||KIND[i]=='drum')return;if(t==null&&arpNoteOff(i,note))return;post(i,{y:'off',n:note,t:t==null?ctx.currentTime:t});}
function allOff(hard){const h=hard?1:0;for(let i=0;i<NV;i++){if(KIND[i]!=='drum')post(i,{y:'all',hard:h}); if(typeof arpCfg==='function'&&arpCfg(i).latch)arpClear(i);}for(const id in MODS){const pl=MODS[id].player;if(pl&&pl.allOff&&ctx)pl.allOff(API);}}
// [PANIQUE] coupe TOUT, y compris un arpège MAIN-TENU (MAINTIEN) qui continuerait à l'arrêt : le STOP ordinaire
// laisse l'arpège d'un accord réellement tenu, mais le bouton PANIQUE doit toujours rendre le silence.
function panicAll(){for(let i=0;i<NV;i++)arpClear(i);allOff(1);}
function setByPath(o,k,v){const ks=k.split('.');if(ks.length==2){const m=ks[0].match(/^op(\d)$/);if(m){o.ops[+m[1]-1][ks[1]]=v;return;}o[ks[0]][ks[1]]=v;return;}o[k]=v;}
function getByPath(o,k){const ks=k.split('.');if(ks.length==2){const m=ks[0].match(/^op(\d)$/);if(m)return o.ops[+m[1]-1][ks[1]];return o[ks[0]][ks[1]];}return o[k];}
function setParam(i,k,v,t){const kv=S.kit.v[i];
 if(k.startsWith('fx.')){if(!kv.fx)kv.fx=fxDef();const f=k.slice(3);kv.fx[f]=v;const V=G&&G.V[i];if(V&&V.ins&&!O){V.ins.port.postMessage({y:'p',k:f,v});V.fxs=JSON.stringify(kv.fx);}return;}
 if(kv.type=='drum'){if(['algo','mode','filt','choke','poly'].includes(k))kv[k]=v;else kv.p[k]=v;applyParamsSoon();return;}
 if(k.startsWith('mix.')){kv.mix[k.slice(4)]=v;applyParamsSoon();return;}
 if(k=='root'){kv.root=v;return;}
 setByPath(kv.p,k,v);if(k=='mods')post(i,{y:'P',p:clone(kv.p)});else post(i,t!=null?{y:'p',k,v,t}:{y:'p',k,v});}
function getParam(i,k){const kv=S.kit.v[i];if(k.startsWith('fx.'))return(kv.fx||FXDEF)[k.slice(3)];if(kv.type=='drum')return k in kv?kv[k]:kv.p[k];if(k.startsWith('mix.'))return kv.mix[k.slice(4)];if(k=='root')return kv.root;return getByPath(kv.p,k);}
function pushParams(i){if(KIND[i]!='drum')post(i,{y:'P',p:clone(S.kit.v[i].p)});}
function pushAllParams(){syncKinds();for(let i=0;i<NV;i++)pushParams(i);}
// [modules] moteur de chaque piste : KIND (famille), NAMES (nom des pistes 5–8) et nœud du worklet suivent le son de la piste
function syncKinds(){for(let i=0;i<NV;i++){const kv=S.kit.v[i];KIND[i]=kv.type;NAMES[i]=TNAMES[kv.type]||(modOf(kv.type)&&(modOf(kv.type).court||modOf(kv.type).n))||kv.type.toUpperCase();syncNode(i);}}
function syncNode(i){if(!ctx||O||!LIVE||G!==LIVE)return;const kv=S.kit.v[i],wk=!playerOf(i)&&kv.type!='drum',n=nodes[i];
 if(n&&(!wk||n._kind!==kv.type)){try{if(n._nouveau){n.toutesNotesOff();n.sorties.out.disconnect();}else{n.port.postMessage({y:'all'});n.disconnect();}}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-08-pistes-synthe', e); }nodes[i]=null;}
 if(wk&&!nodes[i])mkNode(i);}
// [BUNDLE] périmètre sonore du rôle : null = tous (rôles historiques), sinon liste blanche de types de son.
// RYTHME : drum + acoustique. SYNTHÉ : acid + bassline + fm + nappe + acoustique. Tout le reste est verrouillé ici.
let SONS_ROLE = null, KIT_ROLE = null, ROUTAGE_ROLE = null;
function perimetreSons(sons, kitRole, routage) {
  ROUTAGE_ROLE = routage === 'rythme' || routage === 'synthe' ? routage : null;
  if (typeof TB_AUDIO !== 'undefined' && TB_AUDIO.plan) TB_AUDIO.plan.role = ROUTAGE_ROLE || 'tout';
  if (!Array.isArray(sons) || !sons.length) { SONS_ROLE = null; KIT_ROLE = null; return null; }
  SONS_ROLE = sons.filter((x, i, a) => typeof x === 'string' && a.indexOf(x) === i);
  KIT_ROLE = Array.isArray(kitRole) ? kitRole.slice() : null;
  return SONS_ROLE.slice();
}
function sonPermis(id) { return !SONS_ROLE || SONS_ROLE.indexOf(id) >= 0; }
// moteurs possibles : rôles historiques = tous les modules sur les 8 pistes, BATTERIE sur les pistes 1–4 ;
// rôles du bundle = uniquement la liste blanche du rôle (BATTERIE sur les 8 pistes de RYTHME).
// (le moteur affiche quand même BATTERIE sur une piste où ce son est déjà chargé, pour ne pas laisser un choix vide)
function typesOf(i){
 const L=[],vu={};
 const ajoute=(id,n)=>{if(vu[id]||!sonPermis(id))return;vu[id]=1;L.push({id,n});};
 const drumPossible=SONS_ROLE?sonPermis('drum'):(i<4||S.kit.v[i].type==='drum');
 if(drumPossible)ajoute('drum',TNAMES.drum);
 ['voix','fm','animal','nappe'].forEach(id=>ajoute(id,TNAMES[id]));
 for(const id in MODS)if(!MODS[id].masque||S.kit.v[i].type===id)ajoute(id,MODS[id].n);
 return L;
}
// [MÉMOIRE] un son candidat est validé en entier avant toute affectation : `voice.set` ne laisse jamais la piste à moitié changée
function voiceOK(o,type){if(!o||typeof o!=='object'||Array.isArray(o))return false;if(typeof o.type!=='string'||!o.type)return false;
 if(type&&o.type!==type)return false;if(!o.p||typeof o.p!=='object'||Array.isArray(o.p))return false;
 if(o.fx!=null&&(typeof o.fx!=='object'||Array.isArray(o.fx)))return false;if(o.mix!=null&&(typeof o.mix!=='object'||Array.isArray(o.mix)))return false;return true;}
function setType(i,type){const kv=S.kit.v[i];if(kv.type===type||!typesOf(i).some(x=>x.id===type))return false;
 let nk;const lvl=kv.type=='drum'?{drive:kv.p.drive||0,send:kv.p.send||0,level:kv.p.level==null?.7:kv.p.level}:clone(kv.mix||{drive:0,send:0,level:.7});
 if(type=='drum'){nk=drumDef(['fold','complex','reso','nhat'][i%4],0,0);Object.assign(nk.p,{drive:lvl.drive,send:lvl.send,level:lvl.level});}
 else{const m=modOf(type),mix=kv.type=='drum'?Object.assign({drive:0},m&&m.mix||{},{level:lvl.level,send:lvl.send}):lvl;nk=synthDef(type,m&&m.root!=null?m.root:ROOTS[type]||60,mix);}
 nk.fx=Object.assign(fxDef(),kv.fx||{});const pl=playerOf(i);if(pl&&pl.allOff&&ctx)pl.allOff(API,i);
 S.kit.v[i]=nk;syncKinds();pushParams(i);applyParams();emit({type:'kit',v:i});return true;}
// [BUNDLE] un son chargé hors rôle (état historique, projet, pattern, kit) est remplacé par le son de départ du rôle
// pour cette piste. Les autres pistes ne bougent pas. Retourne le nombre de pistes remplacées.
function voixDeDepartRole(i,t){
 if(t==='drum')return drumDef(['fold','complex','reso','nhat'][i%4],0,0);
 const m=modOf(t);return synthDef(t,m&&m.root!=null?m.root:ROOTS[t]||60,Object.assign({drive:0},m&&m.mix||{}));
}
function normaliserSonsRole(){if(!SONS_ROLE)return 0;let n=0;
 for(let i=0;i<NV;i++){const kv=S.kit.v[i];if(kv&&sonPermis(kv.type))continue;
  const t=Array.isArray(KIT_ROLE)&&sonPermis(KIT_ROLE[i])?KIT_ROLE[i]:SONS_ROLE[0];if(setType(i,t))n++;}
 if(n){commit();emit({type:'kit',v:-1});}return n;}
function setFx(path,v){const[a,b]=path.split('.');S.kit[a][b]=v;applyParamsSoon();}
// noms des boutons selon le mode (pour la future interface et les contrôleurs)
function labels(i){const kv=S.kit.v[i],m=modOf(kv.type);if(m&&m.labels)return typeof m.labels=='function'?m.labels(kv):m.labels;if(kv.type=='animal')return ALABELS[AMODES[kv.p.mode|0]];if(kv.type=='voix')return kv.p.lang>0?VLABELS.words:VLABELS.off;
 if(kv.type=='drum')return[['algo','mode','tune','decay'],['p1','p2','click','noise']];if(kv.type=='fm')return[['alg','op1.ratio','op2.ratio','op2.lvl'],['op3.lvl','op4.lvl','op4.fb','bright']];return[['eng','chord','det','uni'],['cut','res','evo','chorus']];}
