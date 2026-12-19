/* TAMBOUR·5 — moteur · Ambiances (presets intelligents) : tempo, shuffle et sons de tout le kit d'un coup.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ [AMBIANCES] PRESETS INTELLIGENTS ============================ */
// Une ambiance règle le tempo et le shuffle, tire les 4 batteries dans un style avec un caractère commun, et donne un son
// aux pistes 6 (FM), 7 (texture : animal ou voix) et 8 (nappe). La piste 5 garde son son, la séquence n'est pas touchée
// (GÉNÉRER s'en charge). L'arpège de la piste FM est préparé (mode, vitesse, octaves) mais reste éteint.
// Batteries, dans l'ordre des pistes : KICK, TOM (perc), SNARE, HATS — noms des styles de aleatoire.js (DRUM, CHAR, FSTY, NSTY, APRE, VPRE).
// g : section de MÉMOIRE › AMBIANCES (l'interface range les boutons par famille, dans cet ordre).
// [GENRES] les sections HIP-HOP, CLUB / ÉLECTRO, ROCK emploient les styles de genre de aleatoire.js : technokick,
// housekick, trapkick (Trap 808), boombapkick, dnbkick, rockkick, technoclap, houseclap, dnbsnare, boombapsnare,
// trapsnare, rocksnare, et les caractères club et sub. Chaque style reste choisissable à la main (STYLE).
const AMB=[
 // ---- HIP-HOP ----
 {id:'lofi',n:'Lo-fi hip hop',bpm:85,shuf:.36,char:'lofi',drums:['kick','perc','snare','hat'],fm:'epiano',tex:{type:'animal',style:'machine',preset:'CMOS BUG'},pad:'sombre',arp:{mode:2,rate:1,oct:1},g:'HIP-HOP'},
 {id:'boombap',n:'Boombap',bpm:90,shuf:.28,char:'vintage',drums:['boombapkick','snap','boombapsnare','hat'],fm:'epiano',tex:{type:'voix',style:'scat',preset:'SCAT EN'},pad:'cordes',arp:{mode:1,rate:1,oct:1},g:'HIP-HOP'},
 {id:'trap',n:'Trap',bpm:140,shuf:0,char:'sub',drums:['trapkick','snap','trapsnare','hat'],fm:'basse',tex:{type:'voix',style:'parle',preset:'NIGHT EN'},pad:'sombre',arp:{mode:2,rate:1,oct:1},g:'HIP-HOP'},
 // ---- CLUB / ÉLECTRO ----
 {id:'cyberpunk',n:'Cyberpunk / synthwave',bpm:110,shuf:0,char:'electro',drums:['kick','synth','clap','hat'],fm:'basse',tex:{type:'voix',style:'robot',preset:'ROBOT EN'},pad:'supersaw',arp:{mode:0,rate:3,oct:2},g:'CLUB / ÉLECTRO'},
 {id:'techno',n:'Techno',bpm:132,shuf:0,char:'club',drums:['technokick','synth','technoclap','hat'],fm:'basse',tex:{type:'voix',style:'robot',preset:'ROBOT EN'},pad:'sombre',arp:{mode:0,rate:3,oct:2},g:'CLUB / ÉLECTRO'},
 {id:'house',n:'House',bpm:124,shuf:.04,char:'rond',drums:['housekick','perc','houseclap','hat'],fm:'pluck',tex:{type:'voix',style:'choeur',preset:'CHŒUR FR'},pad:'brillante',arp:{mode:0,rate:1,oct:2},g:'CLUB / ÉLECTRO'},
 {id:'dnb',n:'Drum & bass',bpm:174,shuf:0,char:'club',drums:['dnbkick','rim','dnbsnare','hat'],fm:'basse',tex:{type:'animal',style:'machine',preset:'SONAR'},pad:'drone',arp:{mode:1,rate:5,oct:2},g:'CLUB / ÉLECTRO'},
 // ---- ROCK ----
 {id:'rock',n:'Rock',bpm:120,shuf:.02,char:'acoustique',drums:['rockkick','tom','rocksnare','hat'],fm:'orgue',tex:{type:'voix',style:'chant',preset:'HOMME FR'},pad:'cordes',arp:{mode:3,rate:1,oct:1},g:'ROCK'},
 // ---- ATMOSPHÈRE ----
 {id:'organique',n:'Ambiance organique',bpm:95,shuf:.12,char:'acoustique',drums:['tom','foley','rim','snap'],fm:'drone',tex:{type:'animal',style:'oiseau',preset:'DOVE'},pad:'evolutive',arp:{mode:4,rate:3,oct:2},g:'ATMOSPHÈRE'},
 {id:'cinematique',n:'Cinématique sombre',bpm:70,shuf:0,char:'rond',drums:['kick','foley','tom','metal'],fm:'cloche',tex:{type:'voix',style:'choeur',preset:'WORD CHOIR'},pad:'drone',arp:{mode:5,rate:1,oct:3},g:'ATMOSPHÈRE'},
 {id:'retro8bit',n:'Rétro 8-bit',bpm:130,shuf:0,char:'sec',drums:['kick','metal','snare','hat'],fm:'orgue',tex:{type:'animal',style:'insecte',preset:'CRICKET'},pad:'cristal',arp:{mode:0,rate:5,oct:2},g:'ATMOSPHÈRE'}];
// id d'une ambiance, ou '' / 'hasard' pour en tirer une ; renvoie l'id appliqué
function ambiance(id){const A=AMB.find(x=>x.id===id)||(!id||id==='hasard'?pick(AMB):null);if(!A)return null;
 setBpm(A.bpm);S.pat.shuf=A.shuf;
 A.drums.forEach((st,i)=>{if(S.kit.v[i].type!=='drum')setType(i,'drum');randStyleControle(i,st,A.char);});
 if(S.kit.v[5].type!=='fm')setType(5,'fm');randStyleControle(5,A.fm);
 const tt=A.tex.type;if(S.kit.v[6].type!==tt)setType(6,tt);
 const ok=tt==='animal'?presetAnimal(6,A.tex.preset):presetVoix(6,A.tex.preset);if(!ok)randStyleControle(6,A.tex.style);
 if(S.kit.v[7].type!=='nappe')setType(7,'nappe');randStyleControle(7,A.pad);
 Object.assign(arpCfg(5),A.arp);
 S.kit.amb=A.id;   // [MOTIF DU STYLE] le genre de l'ambiance : c'est lui que reprend le motif du style
 applyParams();emit({type:'ambiance',id:A.id});emit({type:'arp',v:5});return A.id;}
