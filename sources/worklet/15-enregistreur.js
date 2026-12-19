class TBRec extends AudioWorkletProcessor{
 constructor(){super();this.on=0;this.f0=0;this.n=0;this.i=0;this.L=null;this.R=null;
  this.port.onmessage=(e)=>{const m=e.data;if(m.y==='go'){this.f0=Math.round(m.t0*SR);this.n=m.n|0;this.L=new Float32Array(this.n);this.R=new Float32Array(this.n);this.i=0;this.on=1;}
   else if(m.y==='end'&&this.on){this.on=0;const L=this.L.slice(0,this.i),R=this.R.slice(0,this.i);this.port.postMessage({y:'done',L,R},[L.buffer,R.buffer]);this.L=this.R=null;}
   else if(m.y==='stop'){this.on=0;this.L=this.R=null;}};}
 process(ins){if(this.on){const I=ins[0],a=I&&I[0],b=I&&(I[1]||I[0]),N=a?a.length:128;
   for(let j=0;j<N&&this.i<this.n;j++){if(currentFrame+j<this.f0)continue;this.L[this.i]=a?a[j]:0;this.R[this.i]=b?b[j]:0;this.i++;}
   if(this.i>=this.n){this.on=0;this.port.postMessage({y:'done',L:this.L,R:this.R},[this.L.buffer,this.R.buffer]);this.L=this.R=null;}}
  return true;}}
registerProcessor('tb-rec',TBRec);

// ============ [DÉVELOPPEUR] SONDE : charge du fil audio et paquets en retard (outil de mesure, ne touche pas au son) ============
// Le fil audio calcule les blocs de 128 échantillons par paquets (un paquet = un tampon de la sortie). La sonde note l'heure de
// chaque bloc : écart court = même paquet, écart long = paquet suivant. Charge d'un paquet = temps passé à le calculer / durée
// qu'il représente (au-delà de 100 %, le son arrive en retard : craquement probable). Écart entre deux paquets plus de deux fois
// leur durée : le fil audio a été réveillé en retard. Bilan envoyé à la page une fois par seconde.
