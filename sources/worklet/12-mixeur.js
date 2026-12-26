/* ===================== MIXEUR CONSOLE : TILT BASS/AIGU + FILTRE BIPOLAIRE (STRAWBERRY) =====================
 * Étages en série sur le bus master TAMBOUR, stéréo à gain lié :
 *   EQ tilt passif (plateaux 220 Hz et 3,2 kHz) → filtre passe-bas / passe-haut 24 dB/oct.
 *
 * Générateur réglable : p.tone = 0..1 (0,5 = réponse plate) ; p.flt = 0..1 : 0,5 = NEUTRE,
 * à gauche (0..0,5) = passe-bas 20 kHz → 400 Hz, à droite (0,5..1) = passe-haut 30 Hz → 18 kHz.
 * C'est la loi exacte du FILTER STRAWBERRY : zone morte ±0,04 autour du centre, 30·600^x en
 * passe-haut, 20000·(400/20000)^x en passe-bas, Q 0,6 puis 0,9 → 3,0, sortie filtrée par sc().
 * Loi de tilt adoucie : on utilise tanh(k.x)/tanh(k) avec k=0,5, qui respecte la table cible
 * (±6 dB à mi-course, ±12 dB aux bouts). Tilt PASSIF : vers AIGU on ne fait que baisser le grave
 * (low shelf −g), vers BASS on ne fait que baisser l'aigu (high shelf g) ; aucune bande n'est
 * amplifiée, le niveau ne monte donc jamais au-dessus du neutre.
 *
 * Le tilt et la position du filtre sont lissés avant recalcul des filtres (~18 ms), comme le
 * lissage du FILTER STRAWBERRY. Aucun retard d'anticipation, aucun FFT, aucun solve par échantillon.
 */
const MX_GMAX=12,MX_BASS_HZ=220,MX_TREBLE_HZ=3200;
class TBMix extends AudioWorkletProcessor{
 constructor(o){
  super();
  const op=(o&&o.processorOptions)||{};
  this.p=Object.assign({tone:.5,flt:.5},op.p||{});
  this.g=0;                         // gain de tilt courant (dB), lissé
  this.flv=Math.max(0,Math.min(1,this.p.flt==null?.5:+this.p.flt));   // position du filtre (0,5 = neutre), lissée
  this.alpha=1-Math.exp(-1/(.018*SR));
  this.z=new Float64Array(8);       // 2 plateaux × 2 canaux × 2 états
  this.f1=[new SVF(),new SVF()];     // 1re section du filtre
  this.f2=[new SVF(),new SVF()];     // 2e section → 24 dB/oct au total
  for(const f of this.f1) f.set(20000,.6);
  for(const f of this.f2) f.set(20000,.9);
  this.port.onmessage=(e)=>{const m=e.data;if(!m)return;if(m.y==='P')this.p=Object.assign(this.p,m.p||m);else if(m.y==='p')this.p[m.k]=m.v;};
 }
 process(ins,outs){
  const I=ins[0],O=outs[0];if(!O||!O[0])return true;
  const oL=O[0],oR=O[1]||O[0],n=oL.length,iL=I&&I[0],iR=(I&&I[1])||iL;
  if(!iL){oL.fill(0);oR.fill(0);return true;}
  const x=Math.max(-1,Math.min(1,2*(+this.p.tone||0)-1));
  const gT=MX_GMAX*Math.tanh(.5*x)/Math.tanh(.5);
  const flCible=Math.max(0,Math.min(1,this.p.flt==null?.5:+this.p.flt));
  let ok=true;
  for(let i0=0;i0<n;i0+=16){
   const e=Math.min(n,i0+16);
   const k=1-Math.pow(1-this.alpha,e-i0);
   this.g+=(gT-this.g)*k;
   this.flv+=(flCible-this.flv)*k;
   const g=this.g,fv=Math.max(0,Math.min(1,this.flv));
   let cL=null,cH=null;
   // EQ tilt passif : aucune bande n'est amplifiée. Vers AIGU (g>0) on baisse le grave ; vers BASS (g<0) on baisse l'aigu.
   if(g>1e-4)cL=bqc(0,MX_BASS_HZ,.7,-g);else if(g<-1e-4)cH=bqc(2,MX_TREBLE_HZ,.7,g);
   // FILTER STRAWBERRY : milieu = NEUTRE ; d<0 = passe-bas (grave à gauche), d>0 = passe-haut (aigu à droite).
   const d=(fv-.5)*2,m=Math.abs(d)<.04?0:(Math.abs(d)-.04)/.96,hp=d>0,w=Math.min(1,m*25);
   if(m>0){
    const fc=hp?Math.min(18000,30*Math.pow(600,m)):20000*Math.pow(400/20000,m),q=Math.min(3,.9+m*2.6);
    this.f1[0].set(fc,.6);this.f1[1].set(fc,.6);
    this.f2[0].set(fc,q);this.f2[1].set(fc,q);
   }
   for(let i=i0;i<e;i++){
    let L=iL[i],R=iR[i];
    if(cL){
     let z1=this.z[0],z2=this.z[1];
     let y=cL[0]*L+z1;z1=cL[1]*L-cL[3]*y+z2;z2=cL[2]*L-cL[4]*y;this.z[0]=z1;this.z[1]=z2;L=y;
     z1=this.z[2];z2=this.z[3];
     y=cL[0]*R+z1;z1=cL[1]*R-cL[3]*y+z2;z2=cL[2]*R-cL[4]*y;this.z[2]=z1;this.z[3]=z2;R=y;
    }
    if(cH){
     let z1=this.z[4],z2=this.z[5],y;
     y=cH[0]*L+z1;z1=cH[1]*L-cH[3]*y+z2;z2=cH[2]*L-cH[4]*y;this.z[4]=z1;this.z[5]=z2;L=y;
     z1=this.z[6];z2=this.z[7];
     y=cH[0]*R+z1;z1=cH[1]*R-cH[3]*y+z2;z2=cH[2]*R-cH[4]*y;this.z[6]=z1;this.z[7]=z2;R=y;
    }
    if(m>0){
     this.f1[0].run(L);this.f2[0].run(hp?this.f1[0].hp:this.f1[0].lp);const hL=sc(hp?this.f2[0].hp:this.f2[0].lp);
     this.f1[1].run(R);this.f2[1].run(hp?this.f1[1].hp:this.f1[1].lp);const hR=sc(hp?this.f2[1].hp:this.f2[1].lp);
     L+=(hL-L)*w;R+=(hR-R)*w;
    }
    oL[i]=L;oR[i]=R;
    if(!Number.isFinite(L)||!Number.isFinite(R)){ok=false;break;}
   }
   if(!ok)break;
  }
  if(!ok){oL.fill(0);oR.fill(0);this.z.fill(0);this.g=gT;this.flv=flCible;for(const f of this.f1.concat(this.f2))f.a=f.b=0;}
  return true;
 }
}
registerProcessor('tb-mix',TBMix);
