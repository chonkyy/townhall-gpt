#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;uniform float uT,uHue,uOff,uMode,uClear;
uniform float uGlow,uSwirl,uSize,uThick,uWobble,uBloom,uFilm,uFres,uCore,uSpec,uHalo,uSat,uDetail,uVig,uRefl,uAccent,uSpread,uCflow;
uniform vec3 uA,uB,uC,uHL,uCoreC,uBg;
uniform float uPure;
// blend two colours; with Pure on, each fades to white instead of into the other (no purple in between)
vec3 blend2(vec3 a,vec3 b,float k){
  if(uPure>.5){float wa=1.-smoothstep(0.,.5,k),wb=smoothstep(.5,1.,k);return vec3(.975,.975,.985)*(1.-wa-wb)+a*wa+b*wb;}
  return mix(a,b,k);
}

float h(vec3 p){p=fract(p*0.3183099+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float s=0.,a=.5;mat3 m=mat3(0.,.8,.6,-.8,.36,-.48,-.6,-.48,.64);
  for(int i=0;i<5;i++){s+=a*vn(p);p=m*p*2.03;a*=.5;}return s;}
vec3 hueRot(vec3 c,float a){const vec3 k=vec3(.57735);float ca=cos(a);return c*ca+cross(k,c)*sin(a)+k*dot(k,c)*(1.-ca);}

// flat moving gradient inside the unit disc: soft colour blobs drifting on slow paths
vec3 gradDisc(vec2 q,float t){
  float ct=t*uCflow;
  vec3 wq=vec3(q*1.2*uDetail,ct*.1);
  q+=uSwirl*.35*vec2(vn(wq)-.5,vn(wq+vec3(5.3,1.7,0.))-.5);
  vec3 plum=uB*.42+vec3(.06,0.,.04);
  vec3 acc=vec3(0.);float ws=0.,w;vec2 dv;float k=1.3+.7*uFres;
  dv=q-vec2(-.55+.25*sin(ct*.21),-.45+.25*cos(ct*.17));w=exp(-dot(dv,dv)*k);acc+=uC*w;ws+=w;
  dv=q-vec2(-.05+.35*sin(ct*.13+1.),.1+.3*cos(ct*.19+2.));w=exp(-dot(dv,dv)*k);acc+=uA*w;ws+=w;
  dv=q-vec2(.3+.3*cos(ct*.16+4.),.35+.25*sin(ct*.12));w=exp(-dot(dv,dv)*k);acc+=uA*.68*w;ws+=w;
  dv=q-vec2(.65+.2*sin(ct*.18+3.),-.05+.4*cos(ct*.14+1.));w=exp(-dot(dv,dv)*k);acc+=uB*w;ws+=w;
  dv=q-vec2(.35+.3*sin(ct*.11+5.),-.5+.25*cos(ct*.2+3.));w=exp(-dot(dv,dv)*k);acc+=plum*w;ws+=w;
  vec3 c=acc/max(ws,1e-4);
  c=mix(c,uCoreC,exp(-dot(q,q)*3.)*.1*max(uCore-1.,0.));
  c=mix(c,uHL,smoothstep(.75,1.,vn(vec3(q*2.,ct*.2)))*.12*uSpec);
  return c*uGlow;
}

void main(){
  vec2 p=(gl_FragCoord.xy-.5*uRes-vec2(uOff,0.))/min(uRes.x,uRes.y);
  float t=uT;
  vec3 q=vec3(p*2.2*uDetail,t*.12);
  vec2 w1=vec2(fbm(q+vec3(0,0,t*.05)),fbm(q+vec3(5.2,1.3,-t*.04)));
  vec2 w2=vec2(fbm(q+vec3(4.*w1,0.)+vec3(1.7,9.2,t*.09)),fbm(q+vec3(4.*w1,0.)+vec3(8.3,2.8,-t*.07)));
  vec2 wp=p+uSwirl*.06*(w2-.5);
  float r=length(wp);
  vec2 dir=p/max(length(p),1e-4);

  if(uMode>2.5){
    // ---------- Glow orb: soft, lit gradient sphere ----------
    float rp=length(p);
    float Rs=uSize*.7*(1.+.012*sin(t*.7)+uWobble*.02*(fbm(vec3(dir*1.3,t*.15))-.5));
    float soft=.012+.03*uThick;
    float mask=smoothstep(Rs+soft,Rs-soft*.8,rp);
    vec2 sp=p/Rs;float z=sqrt(max(1.-dot(sp,sp),0.));vec3 n=vec3(sp,z);
    // warm light drifts slowly around the lower-left
    float la=2.82+.3*sin(t*.12*uCflow);
    vec3 Ld=normalize(vec3(cos(la)*.85,sin(la)*.85,.38));
    float sw=(fbm(vec3(sp*1.3*uDetail+w1*.8,t*.1))-.5)*uSwirl*.5;
    float sh=clamp(dot(n,Ld)*.72+.4+sw,0.,1.);
    vec3 c=mix(uC,uB,smoothstep(.08,.5,sh));
    c=mix(c,uA,smoothstep(.5,.92,sh));
    c=mix(c,mix(uA,vec3(1.,.95,.8),.35),smoothstep(.9,1.,sh)*.6*uSpec);
    // violet rim, strongest on the upper-right
    float rim=pow(1.-z,2.)*uFres;
    float side=.55+.45*dot(normalize(sp+1e-4),normalize(vec2(.8,.2)));
    c=mix(c,uHL,clamp(rim*side*1.1,0.,1.));
    // purple pocket drifting along the left edge
    vec2 pk=(sp-vec2(-.86,.05+.08*sin(t*.2)))*vec2(2.6,1.3);
    float pocket=exp(-dot(pk,pk)*2.2)*uRefl;
    c=mix(c,mix(uC,uHL,.55),clamp(pocket,0.,1.)*.85);
    c=mix(c,uCoreC,exp(-dot(sp,sp)*2.5)*.1*max(uCore-1.,0.));
    c*=uGlow*.15+.85;
    // halo: violet above, warm cream below
    vec3 bg=uBg*(1.-.05*uVig*length(p));
    float hd=max(rp-Rs,0.);
    float halo=exp(-hd*hd*(40./max(uHalo*uHalo,.05)))*.45+exp(-hd*(7./max(uHalo,.1)))*.18;
    float up=smoothstep(-.6,.7,p.y/max(rp,1e-3));
    vec3 hc=mix(uCoreC,uHL,up);
    bg=mix(bg,mix(hc,uBg,.4),clamp(halo*uBloom*.8,0.,1.));
    vec3 col=mix(bg,c,mask);
    col=hueRot(col,uHue);
    float Lm=dot(col,vec3(.299,.587,.114));
    col=mix(vec3(Lm),col,uSat);
    // paper grain
    col+=(h(vec3(gl_FragCoord.xy*.97,floor(t*24.)))-.5)*.028*uFilm;
    gl_FragColor=vec4(clamp(col,0.,1.),1.);
    return;
  }
  if(uMode>1.5){
    // ---------- Gradient disc: a flat round plane of moving colour ----------
    float rp=length(p);
    float Rs=uSize*.68*(1.+uWobble*.02*(fbm(vec3(dir*1.3,t*.18))-.5));
    float blur=.004+.03*uThick;
    float mask=smoothstep(Rs+blur,Rs-blur,rp);
    vec3 col=gradDisc(p/Rs,t);
    vec3 edgeC=gradDisc(dir*.95,t);
    vec3 bg=uBg*(1.02-.08*uVig*length(p));
    float hd=max(rp-Rs,0.);
    float halo=exp(-hd*hd/(.012*uHalo*uHalo+1e-4))*.75+exp(-hd*7./max(uHalo,.2))*.25;
    bg=mix(bg,mix(edgeC,vec3(1.),.4),clamp(halo*.7*uBloom,0.,1.));
    col=mix(bg,col,mask);
    col=hueRot(col,uHue);
    float Lm=dot(col,vec3(.299,.587,.114));
    col=mix(vec3(Lm),col,uSat);
    col+=(h(vec3(gl_FragCoord.xy,floor(t*24.)))-.5)*.02;
    gl_FragColor=vec4(clamp(col,0.,1.),1.);
    return;
  }
  if(uMode>.5){
    // ---------- Frosted sphere ----------
    float rp=length(p);
    float Rs=uSize*.75*(1.+uWobble*.025*(fbm(vec3(dir*1.4,t*.2))-.5));
    float aa=1.5/min(uRes.x,uRes.y);
    float mask=smoothstep(Rs+aa,Rs-aa,rp);
    vec2 sp=p/Rs;float z=sqrt(max(1.-dot(sp,sp),0.));vec3 n=vec3(sp,z);
    float ra=sin(t*.18)*.35;
    vec3 m=vec3(n.x*cos(ra)+n.z*sin(ra),n.y,-n.x*sin(ra)+n.z*cos(ra));
    vec3 wq=m*1.6*uDetail+vec3(0.,0.,t*.1);
    float warp=vn(m*1.1+vec3(0.,0.,t*.08))+.5*vn(m*2.2+vec3(3.,1.,t*.1))-.75;
    // S-shaped boundary between the two colours
    float s=m.x+.34*sin(m.y*3.1+t*.4)*uSwirl+warp*.6*uSwirl;
    float wdt=.16/max(uRefl,.15);
    float k=smoothstep(-wdt,wdt,s);
    vec3 c=blend2(uA,uB,k);
    c=mix(c,uC,smoothstep(.55,.8,fbm(wq*1.5+3.))*.55*min(uAccent,2.)*(1.-uPure));
    vec3 white=vec3(.975,.975,.985);
    // colour is richest away from the fold and the rim
    float away=smoothstep(.0,.55,abs(s));
    float rim=pow(1.-z,1.6);
    float amt=clamp(uGlow*.95*(.35+.65*away)*(1.-rim*.85*uFres),0.,1.);
    vec3 col=mix(white,c,amt);
    // milky fold ribbon and soft inner streaks
    float fold=exp(-s*s/.009)*.7*uFilm;
    float streak=smoothstep(.62,.9,fbm(wq*1.2+vec3(w2*.5,t*.05)))*.22*uFilm*(1.-rim);
    col=mix(col,white,clamp(fold+streak,0.,1.));
    // soft lighting
    vec3 Ld=normalize(vec3(-.45,.6,.7));
    col*=.88+.12*(dot(n,Ld)*.5+.5);
    float spc=pow(max(dot(reflect(-Ld,n),vec3(0.,0.,1.)),0.),10.);
    col=mix(col,uHL,clamp(spc*.45*uSpec,0.,1.));
    col=mix(col,white,clamp(pow(1.-z,4.)*.55*uFres,0.,1.));
    col=mix(col,uCoreC,exp(-dot(sp,sp)*3.)*.12*max(uCore-1.,0.));
    // background: soft studio gradient, contact shadow, faint glow
    vec3 bg=uBg*(1.04-.14*mix(0.,length(p),uVig));
    vec2 sd=(p-vec2(0.,-Rs*1.32))*vec2(1.,5.)/Rs;
    bg*=1.-exp(-dot(sd,sd)*2.2)*.2*uHalo;
    bg=mix(bg,white,exp(-max(rp-Rs,0.)*28.)*.18*uBloom);
    col=mix(bg,col,mask);
    col=hueRot(col,uHue);
    float Lm=dot(col,vec3(.299,.587,.114));
    col=mix(vec3(Lm),col,uSat);
    col+=(h(vec3(gl_FragCoord.xy,t))-.5)/255.;
    gl_FragColor=vec4(clamp(col,0.,1.),1.);
    return;
  }
  float wave=fbm(vec3(dir*1.6*uDetail,t*.22))-.5;
  float wave2=fbm(vec3(dir*3.4*uDetail+w1,t*.35))-.5;
  float R=uSize+uWobble*(.016*wave+.007*wave2)+.004*sin(t*.9);
  float d=abs(r-R);
  float th=(.006+.005*fbm(vec3(dir*2.5,t*.3+3.)))*uThick;
  float ring=exp(-d*d/(th*th))*1.15+uBloom*.004/(d+.008)*.5;
  float R2=R-.022*uThick-.01*uWobble*wave2;
  float rib2=exp(-(r-R2)*(r-R2)/(.00025*uThick*uThick))*.22*uRefl*fbm(vec3(dir*2.,t*.4+7.));
  float inside=smoothstep(R+.004,R-.02,r);
  float rn=clamp(r/R,0.,1.);
  float fres=pow(rn,3.5)*inside;
  float f=fbm(vec3(wp*3.*uDetail+w2*2.*uSwirl,t*.18));
  float ribbons=pow(1.-abs(sin(f*7.+t*.5)),5.)*inside*(.12+.4*fres)*uFilm;
  float core=exp(-r*r*16.)*.10*uCore+exp(-r*r*60.)*.06*max(uCore-1.,0.);
  float flare=fres*.35*uFres;
  vec2 sp=wp*(.39/R);
  vec2 hl=sp-vec2(-.16,.18);
  vec2 hs=hl*vec2(1.,2.2);
  float spec=exp(-dot(hl,hl)*90.)*.35+exp(-dot(hs,hs)*420.)*.55;
  vec2 hl2=sp-vec2(.19,-.2);
  spec+=exp(-dot(hl2,hl2)*700.)*.25;
  spec*=inside*uSpec;
  float ang=atan(dir.y,dir.x);
  float ct=t*uCflow;
  float m1=.5+.5*sin(ang*uSpread+ct*.25+wave*6.);
  float m2=fbm(vec3(wp*2.+3.,ct*.15));
  vec3 base=blend2(uA,uB,smoothstep(.15,.85,m1));
  base=mix(base,uC,smoothstep(.45,.8,m2)*.6*uAccent*(1.-uPure));
  vec3 innerC=blend2(uB,uA,smoothstep(.3,.7,f));
  vec3 film=mix(innerC,uC,(.5+.5*sin(f*10.+ang*2.+ct*.3))*min(uAccent,1.)*(1.-uPure));
  vec3 col=base*(ring+rib2)+film*(ribbons+flare)+mix(innerC,uCoreC,.6)*core+uHL*spec;
  col+=base*exp(-max(r-R,0.)*22./max(uHalo,.2))*.08*uHalo*step(R,r);
  col*=uGlow;
  col=hueRot(col,uHue);
  float L=dot(col,vec3(.299,.587,.114));
  col=mix(vec3(L),col,uSat);
  col=1.-exp(-max(col,0.)*1.6);
  col+=pow(max(L-.9,0.),2.)*.4;
  col*=mix(1.,smoothstep(1.3,.3,length(p)),uVig);
  col=clamp(col,0.,1.);
  // dark backgrounds: light adds on top (screen). light backgrounds: light becomes coloured ink.
  vec3 onDark=1.-(1.-uBg)*(1.-col);
  float al=max(col.r,max(col.g,col.b));
  vec3 ink=col/max(al,1e-3);
  ink=mix(ink,ink*ink,.45)*.92;
  float chroma=(al-min(col.r,min(col.g,col.b)))/max(al,1e-3);
  float inkA=smoothstep(0.,.85,al)*mix(.15,1.,smoothstep(.08,.4,chroma));
  vec3 onLight=mix(uBg,ink,inkA);
  float bgL=dot(uBg,vec3(.299,.587,.114));
  // Clear (no background): the same two looks as premultiplied colour + alpha, so the page shows through.
  // Dark: the light itself, alpha = its brightest channel (close to the screen blend). Light: ink at inkA (exactly onLight).
  if(uClear>.5){
    vec4 o=mix(vec4(col,al),vec4(ink*inkA,inkA),smoothstep(.3,.7,bgL));
    o.rgb=clamp(o.rgb+(h(vec3(gl_FragCoord.xy,t))-.5)/255.,0.,o.a);
    gl_FragColor=o;
    return;
  }
  col=mix(onDark,onLight,smoothstep(.3,.7,bgL));
  col+=(h(vec3(gl_FragCoord.xy,t))-.5)/255.;
  gl_FragColor=vec4(max(col,0.),1.);
}
