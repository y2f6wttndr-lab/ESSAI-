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
