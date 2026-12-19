/* TAMBOUR·5 — moteur · Constantes : nombre de pistes, familles, divisions, probabilités, groove, noms des réglages.
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
const DSP=TB_DRUM_DSP(),ALG=DSP.ALGOS,AI=DSP.AI,STY=TB_STYLES;
const clamp=TBX.clamp,clone=TBX.clone,R=TB_RNG.random,rr=(a,b)=>a+R()*(b-a),pick=a=>a[R()*a.length|0];
const NV=8,KIND=['fm','voix','acid','bassline','nappe','animal','tts','fm'],NAMES=['FM','VOIX','303','BASSLINE','NAPPES','ANIMAUX','TTS','FM'];
const DIVS=[1,2,4,4/3,3/2],MULS=[1,2,3,4,8],PROBS=[100,90,50,25,10],ODDS=[[1,1],[1,2],[1,3],[1,4],[3,4],[7,8],[1,8]];
const GROOVE=[[1,.55,.75,.55,.9,.55,.75,.6,1,.55,.75,.55,.9,.6,.8,.65],[.6,.8,1,.75,.6,.85,1,.75,.6,.8,1,.75,.6,.85,1,.8],[1,.6,.7,1,.6,.7,1,.6,.8,.6,1,.6,.7,1,.6,.85]];
const LFOS=[8,4,2,1,.5,.25,.125];
const DPN=['tune','decay','p1','p2','cutoff','drive','send','level'];
const NOTEMAP={35:0,36:0,41:1,43:1,45:1,47:1,48:1,50:1,37:2,38:2,39:2,40:2,42:3,44:3,46:3,49:3,51:3,52:4,53:5,54:6,55:7};
const FTYPES=['LP','HP','BP','COMB','COMB-','MS20','LP24'];
const GROUPS=['HOLD','TRILL','1+1','1+2','1+3','2+2','2+4','3+3','3+9','4+4','6+6','8+8','16+16','32+32'];
const AMODES=['CMOS','PULSE','WHSTL','WING','GLOTT'];
// noms des boutons ANIMAL selon le mode (pages CREATURE / HABITS de JIANT)
const ALABELS={CMOS:[['mode','touch','couple','cap'],['hyst','rate','cgroup','fm']],PULSE:[['mode','click','q','size'],['detune','rate','group','temp']],
 WHSTL:[['mode','press','chaos','size'],['sweep','rate','group','temp']],WING:[['mode','buzz','drift','size'],['dopplr','rate','group','temp']],GLOTT:[['mode','mouth','rough','size'],['sweep','rate','group','air']]};
const VLABELS={off:[['vowel','vowel2','talk','shift'],['buzz','breath','reso','rand']],words:[['pos','theme','artic','shift'],['buzz','breath','reso','loop']]};
