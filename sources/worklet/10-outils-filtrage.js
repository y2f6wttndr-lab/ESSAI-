/* =========================== OUTILS DE FILTRAGE (insert de piste et effets de jeu) =========================== */
// biquad RBJ : 0 = plateau grave, 1 = cloche, 2 = plateau aigu → [b0, b1, b2, a1, a2]
function bqc(t,f,q,g){const w=2*Math.PI*Math.min(Math.max(f,10),SR*.45)/SR,cs=Math.cos(w),sn=Math.sin(w),A=Math.pow(10,g/40);let b0,b1,b2,a0,a1,a2;
 if(t==1){const al=sn/(2*q);b0=1+al*A;b1=-2*cs;b2=1-al*A;a0=1+al/A;a1=-2*cs;a2=1-al/A;}
 else{const al=sn/2*Math.SQRT2,sq=2*Math.sqrt(A)*al;
  if(t==0){b0=A*((A+1)-(A-1)*cs+sq);b1=2*A*((A-1)-(A+1)*cs);b2=A*((A+1)-(A-1)*cs-sq);a0=(A+1)+(A-1)*cs+sq;a1=-2*((A-1)+(A+1)*cs);a2=(A+1)+(A-1)*cs-sq;}
  else{b0=A*((A+1)+(A-1)*cs+sq);b1=-2*A*((A-1)+(A+1)*cs);b2=A*((A+1)+(A-1)*cs-sq);a0=(A+1)-(A-1)*cs+sq;a1=2*((A-1)-(A+1)*cs);a2=(A+1)-(A-1)*cs-sq;}}
 return[b0/a0,b1/a0,b2/a0,a1/a0,a2/a0];}
// filtre à variables d'état (TPT) : modulable sans craquement ; s = [ic1, ic2]
class SVF{constructor(){this.a=0;this.b=0;this.g=.1;this.k=1;this.a1=0;this.a2=0;this.a3=0;}
 set(f,q){const g=Math.tan(Math.PI*Math.min(Math.max(f,15),SR*.46)/SR),k=1/Math.max(.5,q);this.g=g;this.k=k;this.a1=1/(1+g*(g+k));this.a2=g*this.a1;this.a3=g*this.a2;}
 run(x){const v3=x-this.b,v1=this.a1*this.a+this.a2*v3,v2=this.b+this.a2*this.a+this.a3*v3;this.a=2*v1-this.a;this.b=2*v2-this.b;this.lp=v2;this.bp=v1;this.hp=x-this.k*v1-v2;return v2;}}
// ligne à retard circulaire avec lecture interpolée
class Dly{constructor(n){this.n=1;while(this.n<n)this.n<<=1;this.m=this.n-1;this.b=new Float32Array(this.n);this.w=0;}
 put(x){this.b[this.w]=x;this.w=(this.w+1)&this.m;}
 get(d){const p=this.w-1-d,i=Math.floor(p),f=p-i,a=this.b[i&this.m],c=this.b[(i+1)&this.m];return a+(c-a)*f;}
 // C6 : lecture cubique (Hermite) pour les relectures à vitesse variable (PITCH).
 getCubic(d){const p=this.w-1-d,i=Math.floor(p),f=p-i,b=this.b,m=this.m;
  const y0=b[(i-1)&m],y1=b[i&m],y2=b[(i+1)&m],y3=b[(i+2)&m];
  const c0=y1,c1=.5*(y2-y0),c2=y0-2.5*y1+2*y2-.5*y3,c3=-.5*y0+1.5*y1-1.5*y2+.5*y3;
  return ((c3*f+c2)*f+c1)*f+c0;}
 clear(){this.b.fill(0);}}
const sdb=(x)=>x>1e-6?20*Math.log10(x):-120;
// écrêtage doux au-dessus de 0,9
const sc=(y)=>{const a=y<0?-y:y;return a<.9?y:(y<0?-1:1)*(.9+.1*Math.tanh((a-.9)/.1));};

