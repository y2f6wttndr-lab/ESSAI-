class TBSonde extends AudioWorkletProcessor{
 constructor(){super();const P=typeof performance!=='undefined'&&performance&&typeof performance.now==='function';this.hr=P?1:0;
  this.clk=P?()=>performance.now():()=>Date.now();this.prev=-1;this.b0=0;this.q=0;this.t1=0;this.z();}
 z(){this.n=0;this.nl=0;this.qs=0;this.ls=0;this.lm=0;this.l90=0;this.l100=0;this.gp=0;this.gm=0;}
 process(){const t=this.clk(),Q=128000/sampleRate;
  if(this.prev<0){this.prev=t;this.b0=t;this.q=1;this.t1=t;return true;}
  if(t-this.prev>Q*.5){const q=this.q,bud=q*Q,g=(t-this.b0)/bud;this.n++;this.qs+=q;
   if(q>1){const l=(this.prev-this.b0)*q/(q-1)/bud;this.nl++;this.ls+=l;if(l>this.lm)this.lm=l;if(l>.9)this.l90++;if(l>1)this.l100++;}
   if(g>this.gm)this.gm=g;if(g>2)this.gp++;this.b0=t;this.q=1;}
  else this.q++;
  this.prev=t;
  if(t-this.t1>=1000){this.port.postMessage({y:'st',hr:this.hr,n:this.n,q:this.n?this.qs/this.n:0,l:this.nl?this.ls/this.nl:-1,lm:this.lm,l90:this.l90,l100:this.l100,gp:this.gp,gm:this.gm,dt:t-this.t1});this.t1=t;this.z();}
  return true;}}
registerProcessor('tb-sonde',TBSonde);
}
TB_AUDIO_WORKLET(MODS);
if (typeof self !== 'undefined') self.TB_AUDIO_WORKLET = TB_AUDIO_WORKLET;
})();
