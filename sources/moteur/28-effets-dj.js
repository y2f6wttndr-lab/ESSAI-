/* TAMBOUR·5 — moteur · Effets DJ modulaires STRAWBERRY / VANILLA.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 * Deux blocs de 8 cases (0–7 STRAWBERRY, 8–15 VANILLA). Chaque case reçoit un des effets de jeu (PFXN, 17 dont ROLL), chacun au plus une fois ;
 * une case vide = -1. Seuls les effets allumés calculent. Le son vient des platines dont le bouton FX est allumé (djFx).
 * Allumer / éteindre garde l'intensité ; la barre règle l'intensité (l'interface éteint au lâcher, sauf HOLD).
 */
/* ============================ [DJ] EFFETS STRAWBERRY / VANILLA ============================ */
const DJFX={slot:[0,4,2,3,14,13,5,10, 1,6,7,8,9,15,11,12],on:Array(16).fill(0),x:Array(16).fill(.5),hold:0};
// [FX PAD] clic = activer l'effet de la case, glisser = moduler son réglage principal (dy en unités 0..1, cumulable) ;
// dy === null relâche l'effet. L'état est gardé par platine et par case (D.fxHold).
function djFxDrag(k,slot,dy){k=k|0;slot=slot|0;const D=DJ.d[k];if(!D||slot<0||slot>15)return;
 if(dy===null){if(D.fxHold[slot]!=null){D.fxHold[slot]=null;pfxSet(slot,0);}return;}
 if(D.fxHold[slot]==null){D.fxHold[slot]=clamp(PFX.x[slot]||0);pfxSet(slot,1,null);}
 if(dy!=null&&isFinite(dy)){const x=clamp((D.fxHold[slot]==null?PFX.x[slot]:D.fxHold[slot])+dy);D.fxHold[slot]=x;pfxSet(slot,null,x);}
 emit({type:'dj',k});}
