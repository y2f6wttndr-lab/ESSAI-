/* [DISQUE MAGIQUE] Disque virtuel d'une mesure pour TAMBOUR VINYLE.
 *
 * L'ancien mode TAMBOUR VINYLE relisait l'anneau du direct avec une avance de
 * tlag (120 ms) : dès que la main retenait le disque, la cible « direct »
 * continuait d'avancer et la tête sautait au présent. Ici, le mix TAMBOUR est
 * recopié dans une boucle d'une mesure (2 s à 120 BPM, 96 000 éch. à 48 kHz).
 * La tête de lecture n'est plus une position relative au direct : elle avance
 * à la vitesse LISSÉE du décodeur (tc), intégrée dans la boucle. Le pas brut
 * de phase (v) est trop bruité sur un vrai PCM2900 pour être intégré tel quel
 * (σ≈0,32 éch./éch. : la lecture sautait). Reculer, tenir, pousser plusieurs
 * fois est possible sans jamais « rattraper » le direct.
 *
 *   r      position de lecture dans le disque (échantillons, non modulo)
 *   cur    curseur de capture (écriture) dans la boucle
 *   ancre  r - position du timecode (pw), pour le diagnostic
 *   avance r - position du direct (tw) : 0 = collé au direct, < 0 = en retard
 *
 * La capture s'arrête pendant qu'une main tient le disque (main = 1) et
 * lorsqu'il n'y a plus de signal TAMBOUR à copier : le disque conserve alors
 * sa dernière mesure, ce qui permet de continuer à scratcher séquenceur
 * arrêté. Après un scratch SANS SLIP, la capture reste aussi arrêtée (gele = 1) :
 * le sillon virtuel est alors une boucle figée, la tête peut la parcourir
 * indéfiniment sans rencontrer une frontière écrite avant/après le scratch.
 * SLIP OUI (ou un retour naturel de la tête au direct à ±2 échantillons) rend
 * la capture au direct. En lecture normale, on écrit le bloc courant avant de le relire :
 * le disque colle au direct sans les 120 ms de l'ancien tampon.
 */
class TBDisqueMagique{
 constructor(sr){
  this.sr=sr;
  this.L=Math.max(2048,Math.round(sr*2));           // une mesure de 4 temps à 120 BPM
  this.dL=new Float32Array(this.L);
  this.dR=new Float32Array(this.L);
  this.cur=0;                                       // curseur de capture (mod L)
  this.r=null;                                      // tête de lecture, en échantillons
  this.rVieux=0;                                    // tête sortante pendant un retour au temps
  this.ancre=0;                                     // r - pw
  this.avance=0;                                    // r - tw (négatif = en retard sur le direct)
  this.main=0;                                      // main détectée sur le disque
  this.vlent=1;                                     // vitesse lissée lentement (référence de main)
  this.repos=0;                                     // échantillons consécutifs à vitesse normale (anti-rebond de main)
  this.pret=0;                                      // on a déjà vu le disque tourner normalement
  this.verrou=1;                                    // 1 = aiguille relâchée, calée sur le timecode
  this.gw=1;                                        // gain de sortie (fondu quand la vitesse tombe à 0)
  this.fondu=0;                                     // échantillons restants du retour au temps
  this.fondu0=0;
   this.actif=0;                                     // une source TAMBOUR audible est présente
   this.ecrit=0;                                     // on recopie le bloc courant dans le disque
   this.gele=0;                                      // 1 = boucle figée après un scratch SANS SLIP (la tête lit sans réécriture)
 }
}

/* ===================== [TAMBOUR VINYLE · DEUX DISQUES A/B] =====================
 * Le disque que la tête lit (A) n'est JAMAIS réécrit pendant qu'il tourne. Le
 * séquenceur s'enregistre dans l'autre disque (B), en arrière-plan, indexé sur
 * la phase du motif : l'index 0 d'un disque est le début du cycle du pattern.
 *
 *   A.r       tête de lecture (échantillons, non modulo)
 *   A.rempli  échantillons écrits dans le tour courant (diagnostic)
 *   A.vus     nombre de colonnes de crêtes reçues (A est « plein » quand vus === cols)
 *   phase     p (secondes dans le cycle du motif) et at (heure audio de la mesure)
 *
 * Échange : quand A est plein, que B a reçu un tour complet, que la main est
 * levée et que la tête de A repasse au début en avançant, A et B changent de
 * rôle sans copie. Un fondu de 12 ms mélange l'ancienne et la nouvelle tête ;
 * l'ancien disque n'est vidé qu'à la fin du fondu. Aucun SLIP, aucune avance
 * tlag : le décalage de la tête est conservé.
 *
 * Les crêtes (graves / médiums / aigus) sont calculées pendant l'écriture, à
 * 150 colonnes par seconde, dans des Float32Array préalloués. Aucune allocation
 * n'a lieu pendant le fonctionnement audio : les deux disques et leurs crêtes
 * sont réservés à la création (16 s au maximum, soit 4 mesures à 60 BPM).
 */
const TV_BPS=150, TV_SECONDES=16;
class TBVinyleDeuxDisques{
 constructor(sr,len){
  this.sr=sr;
  this.max=Math.max(2048,Math.round(sr*TV_SECONDES));
  this.maxCols=Math.ceil(this.max*TV_BPS/sr)+1;
  this.bps=TV_BPS;
  this.a1=1-Math.exp(-2*Math.PI*200/sr);
  this.a2=1-Math.exp(-2*Math.PI*2500/sr);
  this.z1=0;this.z2=0;
  this.acCol=-1;this.acN=0;this.acLo=0;this.acMi=0;this.acHi=0;
  this.a=this._disque();
  this.b=this._disque();
  this.lenDemande=0;
  this.fade=null;
  this.ver=0;
  this.snap=0;
  this.dirty=[];
  this.phSec=0;this.phAt=0;this.phOk=0;
  this.reinitialiser(len==null?Math.round(sr*2):len);
 }
 _disque(){return {dL:new Float32Array(this.max),dR:new Float32Array(this.max),
  cLo:new Float32Array(this.maxCols),cMi:new Float32Array(this.maxCols),cHi:new Float32Array(this.maxCols),
  vu:new Uint8Array(this.maxCols),cols:0,vus:0,len:0,rempli:0,r:null,main:0,pret:0,vlent:1,repos:0,gw:1,ancre:0,avance:0,cur:-1};}
 _flux(){this.z1=0;this.z2=0;this.acCol=-1;this.acN=0;this.acLo=0;this.acMi=0;this.acHi=0;}
 _vider(d){d.cLo.fill(0,0,this.maxCols);d.cMi.fill(0,0,this.maxCols);d.cHi.fill(0,0,this.maxCols);d.vu.fill(0,0,this.maxCols);d.cols=0;d.vus=0;}
 _reset(d,len,garderTete){
  const r=d.r,m=d.main,p=d.pret,v=d.vlent,re=d.repos,g=d.gw;
  len=Math.max(128,Math.min(this.max,Math.round(len)));
  d.len=len;d.rempli=0;d.r=null;d.ancre=0;d.avance=0;d.cur=-1;
  d.main=0;d.pret=0;d.vlent=1;d.repos=0;d.gw=1;
  this._vider(d);d.cols=Math.max(1,Math.ceil(len*this.bps/this.sr));
  if(garderTete&&r!=null){d.r=r;d.main=m;d.pret=p;d.vlent=v;d.repos=re;d.gw=g;}
 }
 reinitialiser(len){
  len=Math.max(128,Math.min(this.max,Math.round(len)));
  this.lenDemande=len;
  this._reset(this.a,len,false);this._reset(this.b,len,false);
  this.fade=null;this._flux();this.dirty.length=0;this.phOk=0;
  this.ver++;this.snap=1;
 }
 plein(d){return !!d&&d.vus>=d.cols&&d.cols>0;}
 loopSec(){return this.lenDemande/this.sr;}
 setPhase(p,at){p=+p;at=+at;if(!isFinite(p)||!isFinite(at))return;this.phSec=p;this.phAt=at;this.phOk=1;}
 phaseAt(t){const L=this.loopSec();if(!(L>0))return 0;let p=(this.phSec+(t-this.phAt))%L;if(p<0)p+=L;return p;}
 // Changement de tempo / de longueur de motif : A termine son ancienne boucle ;
 // seul le disque cible (B) est remis à la nouvelle longueur. S'il n'est pas
 // encore plein, A est encore en train de se remplir : on le réinitialise à la
 // nouvelle longueur en reportant sa position en proportion.
 setLen(len){
  len=Math.max(128,Math.min(this.max,Math.round(len)));
  if(len===this.lenDemande)return;
  this.lenDemande=len;this.phOk=0;
  if(this.fade)return;                      // l'échange en cours finira avec la nouvelle longueur
  const A=this.a;
  if(!this.plein(A)){
   const fr=A.r==null?null:(((A.r%A.len)+A.len)%A.len)/A.len;
   this._reset(A,len,true);
   if(fr!=null)A.r=fr*len;
   this.ver++;this.snap=1;
  }else this._reset(this.b,len,false);
  this._flux();this.dirty.length=0;
 }
 _finCol(d){if(this.acCol<0||this.acCol>=d.cols||this.acN<1)return;
  const n=this.acN;d.cLo[this.acCol]=Math.sqrt(this.acLo/n);d.cMi[this.acCol]=Math.sqrt(this.acMi/n);d.cHi[this.acCol]=Math.sqrt(this.acHi/n);
  if(!d.vu[this.acCol]){d.vu[this.acCol]=1;d.vus++;}
  if(d===this.a)this.dirty.push(this.acCol);
  this.acN=0;this.acLo=0;this.acMi=0;this.acHi=0;
 }
 // Écrit un bloc dans d et met à jour les crêtes de la colonne courante.
 // Le curseur d'écriture est SÉQUENTIEL : la phase ne sert qu'à l'ancrer au
 // début d'une prise, puis il avance échantillon par échantillon. Les mises à
 // jour de phase du fil principal (toutes les 25 ms) ont une gigue de quelques
 // échantillons sur un vrai PC : les suivre à chaque bloc sautait des colonnes
 // et le disque A ne devenait jamais « plein ». On ne recale le curseur que si
 // la phase a réellement changé (nouveau pattern, saut > 100 ms).
 ecrire(d,at,bt,N,start){
  const len=d.len,st=((start%len)+len)%len;
  if(d.cur<0)d.cur=st;
  else{let dd=(st-d.cur+len)%len;if(dd>len/2)dd=len-dd;if(dd>this.sr*.1)d.cur=st;}
  let pos=d.cur,reste=d.rempli<len;
  for(let j=0;j<N;j++){
   const a=at?at[j]:0,b=bt?bt[j]:0;d.dL[pos]=a;d.dR[pos]=b;
   const col=(pos*this.bps/this.sr)|0;
   if(col!==this.acCol){this._finCol(d);this.acCol=col;}
   const v=.5*(a+b);this.z1+=this.a1*(v-this.z1);this.z2+=this.a2*(v-this.z2);
   const lo=this.z1,mi=this.z2-this.z1,hi=v-this.z2;
   this.acLo+=lo*lo;this.acMi+=mi*mi;this.acHi+=hi*hi;this.acN++;
   d.rempli++;reste=1;
   if(++pos>=len)pos=0;
  }
  // Le dernier tour est complet : la dernière colonne n'a pas encore vu de
  // changement de colonne, on la ferme ici pour qu'elle apparaisse au graphe.
  d.cur=pos;
  if(reste&&d.rempli>=len)this._finCol(d);
 }
 // Capture d'un bloc. `start` est l'index du motif au début du bloc (horloge
 // de phase venue du fil principal) ; sans phase valide, on n'écrit rien.
 capture(at,bt,N,start,run,main){
  if(this.fade)return;
  const A=this.a,B=this.b;
  if(!run){
   if(!this.plein(A)&&(A.rempli||A.vus)){this._reset(A,A.len,true);this._flux();this.dirty.length=0;this.ver++;this.snap=1;}
   else if(B.rempli||B.vus)this._reset(B,B.len,false);
   return;
  }
  if(!this.plein(A)){
   // Sous la main, on ne réécrit pas ce que la tête lit : on repartira d'un
   // tour propre au relâchement.
   if(main){if(A.rempli||A.vus){this._reset(A,A.len,true);this._flux();this.dirty.length=0;this.ver++;this.snap=1;}return;}
   this.ecrire(A,at,bt,N,start);
  }else{
   // B s'enregistre en arrière-plan, y compris pendant qu'une main retient A.
   this.ecrire(B,at,bt,N,start);
  }
 }
 // Début de l'échange : B devient A immédiatement (la tête de B est posée à
 // la même fraction de boucle), A reste lu pendant le fondu de 12 ms.
 echange(frac){
  const A=this.a,B=this.b;
  B.r=frac*B.len;B.ancre=B.r;B.avance=0;
  B.main=A.main;B.pret=A.pret;B.vlent=A.vlent;B.repos=A.repos;B.gw=A.gw;
  this.fade={vieux:A,r:A.r,t:0,n:Math.max(1,Math.round(this.sr*.012))};
  this.a=B;this.b=A;this.ver++;this.snap=1;this.dirty.length=0;this._flux();
 }
 // Fin du fondu : l'ancien disque devient le disque d'enregistrement.
 finEchange(){
  if(!this.fade)return;
  const V=this.fade.vieux;this.fade=null;
  this._reset(V,this.lenDemande,false);this._flux();this.dirty.length=0;
 }
}
