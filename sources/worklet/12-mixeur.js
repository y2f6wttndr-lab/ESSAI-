/* ===================== MIXEUR CONSOLE : TILT BASS/AIGU + FILTRE BYPASS =====================
 * Étages en série sur le bus master TAMBOUR, stéréo à gain lié :
 *   EQ tilt (plateaux 220 Hz et 3,2 kHz, ±12 dB max) → filtre passe-haut 150 Hz.
 *
 * Générateur réglable : p.tone = 0..1 (0,5 = réponse plate), p.hp = 1 filtre passe-haut actif,
 * 0 = bypass. Loi de tilt adoucie : on utilise tanh(k.x)/tanh(k) avec k=0,5, qui respecte
 * la table cible (±6 dB à mi-course, ±12 dB aux bouts). Le k=2,5 de la note donnerait
 * ±10,3 dB à mi-course et contredirait cette table.
 *
 * Le tilt est lissé avant recalcul des biquads (~18 ms) ; le filtre monte en 2 ms à
 * l'enclenchement, redescend instantanément au bypass et gèle son état interne.
 * Aucun retard d'anticipation, aucun FFT, aucun solve par échantillon.
 */
const MX_GMAX=12,MX_BASS_HZ=220,MX_TREBLE_HZ=3200,MX_HP_HZ=150,MX_Q=1/Math.SQRT2;
class TBMix extends AudioWorkletProcessor{
 constructor(o){
  super();
  const op=(o&&o.processorOptions)||{};
  this.p=Object.assign({tone:.5,hp:0},op.p||{});
  this.g=0;                         // gain de tilt courant (dB), lissé
  this.alpha=1-Math.exp(-1/(.018*SR));
  this.z=new Float64Array(8);       // 2 plateaux × 2 canaux × 2 états
  this.f1=[new SVF(),new SVF()];     // 1re section passe-haut 12 dB/oct
  this.f2=[new SVF(),new SVF()];     // 2e section → 24 dB/oct au total
  for(const f of this.f1) f.set(MX_HP_HZ,MX_Q);
  for(const f of this.f2) f.set(MX_HP_HZ,MX_Q);
  this.mix=0;                       // 0 = sec (bypass), 1 = filtré
  this.mixPas=1/(.002*SR);          // micro-fondu 2 ms à l'enclenchement
  this.port.onmessage=(e)=>{const m=e.data;if(!m)return;if(m.y==='P')this.p=Object.assign(this.p,m.p||m);else if(m.y==='p')this.p[m.k]=m.v;};
 }
 process(ins,outs){
  const I=ins[0],O=outs[0];if(!O||!O[0])return true;
  const oL=O[0],oR=O[1]||O[0],n=oL.length,iL=I&&I[0],iR=(I&&I[1])||iL;
  if(!iL){oL.fill(0);oR.fill(0);return true;}
  const x=Math.max(-1,Math.min(1,2*(+this.p.tone||0)-1));
  const gT=MX_GMAX*Math.tanh(.5*x)/Math.tanh(.5);
  const actif=(+this.p.hp||0)>.5;
  if(!actif)this.mix=0;              // bypass franc : on ne touche plus aux états du filtre
  let ok=true;
  for(let i0=0;i0<n;i0+=16){
   const e=Math.min(n,i0+16);
   this.g+=(gT-this.g)*(1-Math.pow(1-this.alpha,e-i0));
   const g=this.g;
   let cL=null,cH=null;
   if(Math.abs(g)>1e-4){cL=bqc(0,MX_BASS_HZ,.7,-g);cH=bqc(2,MX_TREBLE_HZ,.7,g);}
   for(let i=i0;i<e;i++){
    let L=iL[i],R=iR[i];
    if(cL){
     let z1=this.z[0],z2=this.z[1];
     let y=cL[0]*L+z1;z1=cL[1]*L-cL[3]*y+z2;z2=cL[2]*L-cL[4]*y;this.z[0]=z1;this.z[1]=z2;L=y;
     z1=this.z[2];z2=this.z[3];
     y=cL[0]*R+z1;z1=cL[1]*R-cL[3]*y+z2;z2=cL[2]*R-cL[4]*y;this.z[2]=z1;this.z[3]=z2;R=y;
     z1=this.z[4];z2=this.z[5];
     y=cH[0]*L+z1;z1=cH[1]*L-cH[3]*y+z2;z2=cH[2]*L-cH[4]*y;this.z[4]=z1;this.z[5]=z2;L=y;
     z1=this.z[6];z2=this.z[7];
     y=cH[0]*R+z1;z1=cH[1]*R-cH[3]*y+z2;z2=cH[2]*R-cH[4]*y;this.z[6]=z1;this.z[7]=z2;R=y;
    }
    if(this.mix>0||actif){
     if(actif&&this.mix<1)this.mix=Math.min(1,this.mix+this.mixPas);
     if(this.mix>0){
      this.f1[0].run(L);this.f2[0].run(this.f1[0].hp);const hL=this.f2[0].hp;
      this.f1[1].run(R);this.f2[1].run(this.f1[1].hp);const hR=this.f2[1].hp;
      if(this.mix<1){L+=(hL-L)*this.mix;R+=(hR-R)*this.mix;}else{L=hL;R=hR;}
     }
    }
    oL[i]=L;oR[i]=R;
    if(!Number.isFinite(L)||!Number.isFinite(R)){ok=false;break;}
   }
   if(!ok)break;
  }
  if(!ok){oL.fill(0);oR.fill(0);this.z.fill(0);this.g=gT;this.mix=actif?1:0;for(const f of this.f1.concat(this.f2))f.a=f.b=0;}
  return true;
 }
}
registerProcessor('tb-mix',TBMix);
