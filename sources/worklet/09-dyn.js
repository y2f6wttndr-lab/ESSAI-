/* ============ COMPRESSEUR / LIMITEUR SANS ANTICIPATION (latence nulle) ============
 * Remplace DynamicsCompressorNode, qui retarde tout le signal de 6 ms (anticipation fixe) : trois en série = 18 ms.
 * Mêmes réglages (threshold, knee, ratio, attack, release). Le gain de rattrapage automatique (0,5 × réduction à 0 dB,
 * proche du niveau d’avant) est optionnel : autoMakeup=1 reproduit les kits DSP v1, autoMakeup=0 laisse au seul étage
 * « makeup » du graphe le soin de compenser (règle des kits v2, limiteur compris).
 * Option clip : écrêtage doux au-dessus de −1 dB (sécurité du limiteur, puisqu'il n'anticipe pas les crêtes). */
class TBDyn extends AudioWorkletProcessor{
 static get parameterDescriptors(){const k='k-rate';return[{name:'threshold',defaultValue:-24,minValue:-100,maxValue:0,automationRate:k},{name:'knee',defaultValue:30,minValue:0,maxValue:40,automationRate:k},
  {name:'ratio',defaultValue:12,minValue:1,maxValue:20,automationRate:k},{name:'attack',defaultValue:.003,minValue:0,maxValue:1,automationRate:k},{name:'release',defaultValue:.25,minValue:0,maxValue:1,automationRate:k},
  {name:'autoMakeup',defaultValue:1,minValue:0,maxValue:1,automationRate:k}];}
 constructor(o){super();const op=o.processorOptions||{};this.clip=!!op.clip;this.e=0;this.red=0;this.port.onmessage=()=>this.port.postMessage(this.red);}
 static gr(x,th,kn,ra){const d=x-th;if(kn>0&&2*Math.abs(d)<=kn)return(1-1/ra)*(d+kn/2)*(d+kn/2)/(2*kn);return 2*d<-kn?0:(1-1/ra)*d;}
 process(ins,outs,P){const I=ins[0],O=outs[0],oL=O[0],oR=O[1]||O[0],n=oL.length;
  if(!I||!I.length){if(this.e<.01){oL.fill(0);if(O[1])oR.fill(0);return true;}}
  const L=I&&I[0]?I[0]:null,R=I&&I[1]?I[1]:L,th=P.threshold[0],kn=P.knee[0],ra=Math.max(1,P.ratio[0]);
  const at=Math.exp(-1/(Math.max(5e-5,P.attack[0])*sampleRate)),rl=Math.exp(-1/(Math.max(1e-3,P.release[0])*sampleRate));
  // détection par blocs de 8 échantillons (crête du bloc), gain interpolé : 8 fois moins de log/pow, même comportement
  const auto=P.autoMakeup?P.autoMakeup[0]:1,mk=auto>0?Math.pow(10,.5*TBDyn.gr(0,th,kn,ra)/20):1,at8=Math.pow(at,8),rl8=Math.pow(rl,8);let e=this.e,mx=0,g0=this.g0==null?Math.pow(10,-e/20)*mk:this.g0,g1=g0;
  for(let i=0;i<n;i++){let a=L?L[i]:0,b=R?R[i]:0;if(a!==a)a=0;if(b!==b)b=0;
   if((i&7)===0){let x=0;for(let j=i;j<i+8&&j<n;j++){let u=L?(L[j]<0?-L[j]:L[j]):0,v=R?(R[j]<0?-R[j]:R[j]):0;if(u!==u)u=0;if(v!==v)v=0;if(u>x)x=u;if(v>x)x=v;}
    const xd=x>1e-6?20*Math.log10(x):-120,t=TBDyn.gr(xd,th,kn,ra);e=t>e?at8*e+(1-at8)*t:rl8*e+(1-rl8)*t;if(e>mx)mx=e;g0=g1;g1=Math.pow(10,-e/20)*mk;}
   const g=g0+(g1-g0)*((i&7)+1)/8;let y=a*g,z=b*g;
   if(this.clip){const c=.89,w=1-c;if(y>c)y=c+w*Math.tanh((y-c)/w);else if(y<-c)y=-c-w*Math.tanh((-y-c)/w);if(z>c)z=c+w*Math.tanh((z-c)/w);else if(z<-c)z=-c-w*Math.tanh((-z-c)/w);}
   oL[i]=y;if(O[1])oR[i]=z;}
  this.e=e;this.g0=g1;this.red=mx;return true;}}
registerProcessor('tb-dyn',TBDyn);
