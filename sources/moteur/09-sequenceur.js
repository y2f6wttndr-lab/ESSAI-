/* TAMBOUR·5 — moteur · Séquenceur : lecture des pas de chaque piste (stepTrack).
 * Morceau du moteur : assemblé avec les autres dans www/moteur/moteur.js par « node outils/assembler.js » (voir sources/moteur/LISEZMOI.md).
 */
/* ============================ SÉQUENCEUR ============================ */
const trk=Array.from({length:NV},()=>({tick:0,next:0,lk:null,cp:0,cs:0,cyc:0,con:0})),master={tick:0,next:0,c0:0,cyc:0};let timer=null,playing=0,auHook=null,muHook=null;
// [FREEZE · TAMBOUR VINYLE] masque des pistes dont le clip est sélectionné sur les pads du bas. La piste est MUETTE
// dans le séquenceur mais r.tick / master.next continuent d'avancer (le moteur ne s'arrête pas).
let SEQ_FREEZE_MUTE=0;
const base16=()=>60/S.bpm/4;
const listeners=[];function emit(e){for(const f of listeners)try{f(e)}catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('moteur-09-sequenceur', e); }}
// [MOTIFS] longueur de la chaîne active (cases jusqu'au premier 0), 0 si la chaîne est coupée ou vide
function chainLen(T){if(!T.chainOn||!Array.isArray(T.chain)||!Array.isArray(T.slots))return 0;const z=T.chain.findIndex(x=>!x);return z<0?T.chain.length:z;}
function stepTrack(i,T,r){
 // [MOTIFS] chaîne active : la piste lit le motif de la case en cours (pas + longueur) ; motif vide → grille de la piste
 const cn=chainLen(T);let steps=T.s,L=T.len,sl=-1;
 if(cn){if(!r.con||r.cp>=cn||r.cs>r.tick){r.cp=0;r.cs=r.tick;r.cyc=0;}const id=T.chain[r.cp]|0,m=T.slots[id-1],q=m&&(m.trk||m);if(q&&Array.isArray(q.s)&&q.s.length){steps=q.s;L=q.len||T.len;sl=id-1;}}
 r.con=cn?1:0;
 const lt=cn?r.tick-r.cs:r.tick;
 // [SÉQUENCEUR] une résolution absente ou hors bornes (projet ancien, motif importé) donnait DIVS[undefined]
 // → dur = NaN → r.next = NaN → la piste ne planifiait plus JAMAIS (JOUER continuait, lui). On retombe sur 1/16.
 const dv=DIVS[T.div]||DIVS[0], mu=MULS[T.mul]||MULS[0];
 const dur=base16()*dv/mu;
 let Lf=L; if(!isFinite(Lf)||Lf<1)Lf=16;   // longueur absente/corrompue : 16 pas au lieu de NaN
 const len=Math.max(1,Math.min(Lf,steps.length)),k=lt%len;let pos;
 if(T.mode==0)pos=k;else if(T.mode==1)pos=len-1-k;else if(T.mode==2){const per=Math.max(1,2*len-2),q=lt%per;pos=q<len?q:per-q;}else pos=Math.floor(R()*len);
 const pass=cn?r.cyc:Math.floor(r.tick/len);let t=r.next;if(r.tick%2==1)t+=S.pat.shuf*.5*dur;
 const st=steps[pos];emit({t,type:'pos',v:i,pos,d:dur,slot:sl,chain:cn?r.cp:-1});
 // [interface] courbes d'automation : le crochet programme les réglages des synthés dans le pas et rend les verrous des batteries
 const al=auHook?auHook(i,pos,t,dur):null,mh=muHook?muHook(i,pos):null,muted=(mh==null?T.mute:mh)||!actOK(i)||!!((SEQ_FREEZE_MUTE>>i)&1);
 if(S.lay)layHits(i,pos,t,dur,pass,muted);
  if(st.on&&!muted){const tr=st.tr|0,[N,Dd]=ODDS[st.odds]||ODDS[0];const pr=PROBS[st.pr]==null?100:PROBS[st.pr];
  if(pass%Dd<N&&R()*100<pr){let vel=st.acc?1:.72;
   if(T.grv&&S.pat.grv>0){const g=S.pat.galgo==3?R():GROOVE[S.pat.galgo][pos%16];vel*=1-S.pat.grv*(1-g)*.8;}
   const rat=Math.max(1,st.rat|0||1);
    // [SMART] un pas « figure intelligente » rejoue les événements enregistrés (accords, roulements, flams…)
    const sm=Array.isArray(st.sm)&&st.sm.length?st.sm:null;
     if(KIND[i]=='drum'){const kv=S.kit.v[i],lk=al?Object.assign(al,st.lk||{}):st.lk;curLock[i]=lk;
      // [GATE] la DURÉE du pas (st.gt) vaut aussi pour la batterie : même calcul que les synthés (pas × 0,92) ;
      // un ratchet garde un coup par sous-pas. Sans durée écrite (st.gt absent), le pas dure un pas entier.
      if(sm){for(const e of sm){if(!e)continue;const dn=stepNote(i,kv,(e.nt||0)+tr);drumHit(i,t+Math.max(0,+e.o||0)*dur,vel*Math.max(0,Math.min(1,e.v==null?1:+e.v)),lk,dn,(e.g==null?(st.gt||1):e.g)*dur*.92);}}
      else{const dn=stepNote(i,kv,(st.nt||0)+tr);for(let j=0;j<rat;j++)drumHit(i,t+j*dur/rat,vel*(j?.85:1),lk,dn,rat>1?dur/rat*.8:(st.gt||1)*dur*.92);}}
    else{const kv=S.kit.v[i];
     // locks : valeurs envoyées au début du pas, puis rétablies au pas suivant
     if(r.lk){for(const x in r.lk)post(i,{y:'p',k:x,v:getByPath(kv.p,x),t:t-.0005});r.lk=null;}
     if(st.lk){for(const x in st.lk)post(i,{y:'p',k:x,v:st.lk[x],t:t-.0004});r.lk=st.lk;}
     if(sm){for(const e of sm){if(!e)continue;const n=stepNote(i,kv,(e.nt||0)+tr),tj=t+Math.max(0,+e.o||0)*dur;const gd=Math.max(.02,(e.g==null?(st.gt||1):e.g)*dur*.92*gateMul());post(i,{y:'on',n,v:vel*Math.max(0,Math.min(1,e.v==null?1:+e.v)),t:tj});post(i,{y:'off',n,t:tj+gd});emit({t:tj,type:'on',v:i,n});}}
     else{const n=stepNote(i,kv,(st.nt||0)+tr);
      // [GATE] gd = durée du pas × longueur écrite du pas ; tenu, le GATE raccourcit la note (voir gateMul)
      const gd=Math.max(.02,(st.gt||1)*dur*.92*gateMul());
      for(let j=0;j<rat;j++){const tj=t+j*dur/rat;post(i,{y:'on',n,v:vel*(j?.85:1),t:tj});post(i,{y:'off',n,t:tj+(rat>1?dur/rat*.8:gd)});}
      emit({t,type:'on',v:i,n});}}}}
 r.tick++;r.next+=dur;
 // [MOTIFS] fin du motif (aller-retour compris) : case suivante ; au bout de la chaîne, on repart de la première (r.cyc compte les tours, pour les odds)
 if(cn){const span=T.mode==2?Math.max(1,2*len-2):len;if(r.tick-r.cs>=span){r.cs=r.tick;r.cp++;if(r.cp>=cn){r.cp=0;r.cyc++;}}}}
