'use strict';
/* ═════════ 大氣：Rayleigh + Mie + 臭氧，單次散射積分 + 多重散射查表（Hillaire 2020 作法） ═════════ */
GLSL.atmoP = `
uniform float uRg,uHt,uBM,uBMe,uHR,uHM,uAtmOn,uAlt,uMieG;uniform vec3 uBR,uBO,uSun,uMieT;
void medium(float h,out vec3 sR,out vec3 sM,out vec3 ext){
  float r=exp(-max(h,0.)/uHR),m=exp(-max(h,0.)/uHM),o=max(0.,1.-abs(h/uHt-.25)/.15);
  sR=uBR*r;sM=uBM*m*uMieT;ext=sR+uBMe*m*mix(vec3(1),uMieT,.3)+uBO*o;}
float phR(float c){return .0596831*(1.+c*c);}
float phM(float c,float g){float k=1.5/12.566371*(1.-g*g)/(2.+g*g);return k*(1.+c*c)/pow(max(1.+g*g-2.*g*c,1e-4),1.5);}
`;
GLSL.atmo = `
#include atmoP
uniform sampler2D uTr,uMs,uIr;
vec3 trLut(float h,float mu){
  h=clamp(h,0.,uHt);float r=uRg+h,b=r*mu,Rt=uRg+uHt,H=sqrt(uHt*(uRg+Rt)),rho=sqrt(h*(2.*uRg+h));
  float d=-b+sqrt(max(b*b-(h-uHt)*(r+Rt),0.)),d0=uHt-h,d1=rho+H;
  vec2 uv=vec2((d-d0)/max(d1-d0,1e-4),rho/H);return texture(uTr,(uv*vec2(255.,63.)+.5)/vec2(256.,64.)).rgb;}
vec3 sunTrans(float h,float mu){
  if(uAtmOn<.5)return vec3(smoothstep(-.004,.006,mu));
  float r=uRg+max(h,0.),mh=-sqrt(max(h,0.)*(2.*uRg+max(h,0.)))/r;return trLut(h,max(mu,mh))*smoothstep(mh-.007,mh+.007,mu);}
vec3 msLut(float h,float mu){return texture(uMs,(vec2(mu*.5+.5,clamp(h/uHt,0.,1.))*31.+.5)/32.).rgb;}
vec3 skyIrr(float h,float mu){return uAtmOn<.5?vec3(0):texture(uIr,vec2(mu*.5+.5,(clamp(h/uHt,0.,1.)*15.+.5)/16.)).rgb;}
`;
/* 沿視線積分散射光。up: 相機天頂；回傳 in-scatter 與透射率，並於 tc 處記錄雲層所需的中途值 */
GLSL.march = `
#include shell
struct Sc{vec3 S,T,Sc,Tc;};
Sc integrate(vec3 up,float alt,vec3 rd,float t0,float t1,int N,float dith,float tc){
  Sc o;o.S=vec3(0);o.T=vec3(1);o.Sc=vec3(0);o.Tc=vec3(1);float r=uRg+alt,b=r*dot(up,rd),c=dot(rd,uSun),pr=phR(c),pm=phM(c,uMieG),tp=t0;bool done=false;
  for(int i=0;i<N;i++){float s=(float(i)+1.)/float(N);float te=t0+(t1-t0)*s*s,dt=te-tp,t=tp+dt*(.35+.3*dith);
    if(!done&&tc<te){o.Sc=o.S;o.Tc=o.T;done=true;}
    float h=altAt(r,b,alt,t);vec3 n=normalize(up*r+rd*t);float mu=dot(n,uSun);vec3 sR,sM,e;medium(h,sR,sM,e);
    vec3 L=sunTrans(h,mu)*(sR*pr+sM*pm)+msLut(h,mu)*(sR+sM);
    vec3 q=exp(-e*dt);o.S+=o.T*(L-L*q)/max(e,1e-7);o.T*=q;tp=te;}
  if(!done){o.Sc=o.S;o.Tc=o.T;}return o;}
`;
const P_trans = FULL('trans', `
#include atmoP
#include shell
out vec4 o;void main(){vec2 u=(gl_FragCoord.xy-.5)/vec2(255.,63.);float Rt=uRg+uHt,H=sqrt(uHt*(uRg+Rt)),rho=H*u.y,h=rho*rho/(sqrt(rho*rho+uRg*uRg)+uRg),r=uRg+h;
  float d0=uHt-h,d1=rho+H,d=d0+u.x*(d1-d0);float mu=d<=0.?1.:clamp((H*H-rho*rho-d*d)/(2.*r*d),-1.,1.);
  vec3 od=vec3(0);float dt=d/48.;for(int i=0;i<48;i++){float t=(float(i)+.5)*dt;vec3 a,b,e;medium(altAt(r,r*mu,h,t),a,b,e);od+=e*dt;}o=vec4(exp(-od),1.);}`);
const P_ms = FULL('ms', `
#define NOMS
#include atmoP
#include shell
uniform sampler2D uTr;
vec3 trLut(float h,float mu){h=clamp(h,0.,uHt);float r=uRg+h,b=r*mu,Rt=uRg+uHt,H=sqrt(uHt*(uRg+Rt)),rho=sqrt(h*(2.*uRg+h));float d=-b+sqrt(max(b*b-(h-uHt)*(r+Rt),0.)),d0=uHt-h,d1=rho+H;return texture(uTr,(vec2((d-d0)/max(d1-d0,1e-4),rho/H)*vec2(255.,63.)+.5)/vec2(256.,64.)).rgb;}
out vec4 o;void main(){vec2 u=(gl_FragCoord.xy-.5)/31.;float mu=u.x*2.-1.,h=max(u.y*uHt,.01),r=uRg+h;vec3 sun=vec3(sqrt(max(1.-mu*mu,0.)),mu,0.),L2=vec3(0),fm=vec3(0);
  for(int i=0;i<64;i++){float z=1.-(float(i)+.5)/32.,a=float(i)*2.3999632,q=sqrt(1.-z*z);vec3 d=vec3(cos(a)*q,z,sin(a)*q);float b=r*z;
    vec2 g=shellHit(r,b,h,0.,uRg),tp=shellHit(r,b,h,uHt,uRg);bool gr=g.x>0.&&g.x<1e29;float t1=gr?g.x:tp.y,dt=t1/16.;vec3 T=vec3(1);
    for(int k=0;k<16;k++){float t=(float(k)+.5)*dt,hh=altAt(r,b,h,t);vec3 n=normalize(vec3(0,r,0)+d*t);float m=dot(n,sun);vec3 sR,sM,e;medium(hh,sR,sM,e);
      float mh=-sqrt(max(hh,0.)*(2.*uRg+max(hh,0.)))/(uRg+max(hh,0.));vec3 s=(sR+sM),q2=exp(-e*dt),st=trLut(hh,max(m,mh))*smoothstep(mh-.01,mh+.01,m);
      L2+=T*(st*s*.0795775)*(1.-q2)/max(e,1e-7);fm+=T*s*(1.-q2)/max(e,1e-7);T*=q2;}
    if(gr){vec3 n=normalize(vec3(0,r,0)+d*t1);float m=dot(n,sun);L2+=T*trLut(0.,max(m,0.))*max(m,0.)*.15*.3183;}}
  L2/=64.;fm/=64.;o=vec4(L2/(1.-min(fm,.95)),1.);}`);
const P_irr = FULL('irr', `
#include atmo
#include march
out vec4 o;void main(){vec2 u=vec2(vUv.x,(gl_FragCoord.y-.5)/15.);float mu=u.x*2.-1.,h=max(u.y*uHt,.02),r=uRg+h;vec3 E=vec3(0);
  // 以 y 為天頂、uSun 由外部設為 (√(1-μ²),μ,0) 無法逐像素變動，故此處自行積分
  vec3 sun=vec3(sqrt(max(1.-mu*mu,0.)),mu,0.);
  for(int i=0;i<48;i++){float z=sqrt((float(i)+.5)/48.),a=float(i)*2.3999632,q=sqrt(1.-z*z);vec3 d=vec3(cos(a)*q,z,sin(a)*q);float b=r*z;
    float t1=shellHit(r,b,h,uHt,uRg).y,dt=t1/12.,c=dot(d,sun);vec3 T=vec3(1);
    for(int k=0;k<12;k++){float t=(float(k)+.5)*dt,hh=altAt(r,b,h,t);vec3 n=normalize(vec3(0,r,0)+d*t);float m=dot(n,sun);vec3 sR,sM,e;medium(hh,sR,sM,e);
      vec3 L=sunTrans(hh,m)*(sR*phR(c)+sM*phM(c,.6))+msLut(hh,m)*(sR+sM),q2=exp(-e*dt);E+=T*(L-L*q2)/max(e,1e-7);T*=q2;}}
  o=vec4(E*3.14159/48.,1.);}`);
/* 相機所在位置的全天空貼圖：供水面反射 */
GLSL.skyview = `
uniform sampler2D uSv;uniform vec3 uUp,uSx,uSz;
vec3 skyView(vec3 d){float s=clamp(dot(d,uUp),-1.,1.),el=asin(s)/1.5707963,az=atan(dot(d,uSz),dot(d,uSx))/6.2831853+.5;return texture(uSv,vec2(az,.5+.5*sign(el)*sqrt(abs(el)))).rgb;}
`;
const P_skyview = FULL('skyv', `
#include atmo
#include march
uniform vec3 uUp,uSx,uSz;
out vec4 o;void main(){float v=vUv.y*2.-1.,el=v*abs(v)*1.5707963,az=(vUv.x-.5)*6.2831853;vec3 d=uUp*sin(el)+cos(el)*(uSx*cos(az)+uSz*sin(az));
  float a=clamp(uAlt,.02,uHt*.98),r=uRg+a,b=r*dot(uUp,d);vec2 g=shellHit(r,b,a,0.,uRg);float t1=g.x>0.&&g.x<1e29?g.x:shellHit(r,b,a,uHt,uRg).y;
  o=vec4(min(integrate(uUp,a,d,0.,t1,20,.5,1e30).S,vec3(100)),1.);}`);

/* ═════════ 體積雲 ═════════ */
const P_noise3 = FULL('noise3', `
#include hash
uniform float uZ;uniform int uN;out vec4 o;
float wor(vec3 p,int per){vec3 i=floor(p),f=p-i;float m=1.;for(int c=-1;c<=1;c++)for(int b=-1;b<=1;b++)for(int a=-1;a<=1;a++){ivec3 q=ivec3(i)+ivec3(a,b,c);q=(q+per*4)%per;vec3 r=vec3(a,b,c)+h33(q+per*131)-f;m=min(m,dot(r,r));}return 1.-sqrt(m);}
float per(vec3 p,int P){vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);float s=0.;
  float v[8];for(int k=0;k<8;k++){ivec3 o=ivec3(k&1,(k>>1)&1,k>>2);v[k]=dot(h33((ivec3(i)+o)%P+P*57)*2.-1.,f-vec3(o));}
  return mix(mix(mix(v[0],v[1],u.x),mix(v[2],v[3],u.x),u.y),mix(mix(v[4],v[5],u.x),mix(v[6],v[7],u.x),u.y),u.z);}
void main(){vec3 p=vec3(vUv,uZ);float pf=0.,a=.5;int P=4;for(int i=0;i<4;i++){pf+=a*per(p*float(P),P);P*=2;a*=.5;}pf=clamp(pf*1.1+.5,0.,1.);
  float w=wor(p*4.,4)*.6+wor(p*8.,8)*.27+wor(p*16.,16)*.13;float w2=wor(p*8.,8)*.6+wor(p*16.,16)*.28+wor(p*32.,32)*.12;
  float pw=clamp((pf-(1.-w)*.55)/(1.-(1.-w)*.55)*1.15,0.,1.);o=vec4(pw,w2,pf,w);}`);
const P_cover = FULL('cover', `
#include noise
uniform mat3 uFace;uniform float uSeedF,uCovA;out vec4 o;
void main(){vec3 n=normalize(uFace*vec3(vUv*2.-1.,1.));vec3 p=n*1.6+uSeedF;
  n=normalize(n+vec3(fbm(p*5.,4),fbm(p*5.+7.7,4),fbm(p*5.+3.1,4))*.045);
  // 氣旋：在數個中心附近旋扭取樣座標
  float eye=0.;for(int i=0;i<9;i++){vec3 c=normalize(h33(ivec3(i,int(uSeedF*97.),3))*2.-1.);c.y*=.75;c=normalize(c);float R=.13+.16*h33(ivec3(i,7,int(uSeedF*31.))).x;float d=length(n-c)/R;if(d<2.5){float a=(c.y>0.?1.:-1.)*3.6*exp(-d*d*1.3)/(d*.8+.4);float s=sin(a),k=cos(a);vec3 q=n-c;q=q*k+cross(c,q)*s+c*dot(c,q)*(1.-k);n=mix(n,normalize(c+q),smoothstep(2.5,1.,d));eye+=exp(-d*d*2.2)*.34-exp(-d*d*260.)*.7;}}
  p=n*1.6+uSeedF;vec3 w=vec3(fbm(p*1.3,4),fbm(p*1.3+9.2,4),fbm(p*1.3+4.7,4));
  vec3 q=p*vec3(1.,1.9,1.)+w*1.5;float a=fbm(q*1.1,7)*1.7;float f=fbm(p*vec3(9.,14.,9.)+w*5.,4);float band=.12*cos(n.y*9.4)+.05*cos(n.y*22.);
  float c=a+f*.55+band+eye*.9+uCovA;float ty=clamp(.5+fbm(p*3.+3.3,3)*1.6+eye,0.,1.);
  float street=fbm(p*vec3(25.,33.,25.)+w*7.,3);c+=street*.55*smoothstep(-.35,.3,c);
  o=vec4(smoothstep(-.2,.5,c),ty,0.,1.);}`);

GLSL.cloud = `
uniform samplerCube uCov;uniform sampler3D uN3;uniform mat3 uCovM;uniform vec3 uCo,uCd;uniform vec2 uCh;uniform float uCs,uCe,uDens;
// p: 相對相機位置(km)  n: 該點天頂  h: 高度  lod: 紋素足跡
float cloudD(vec3 p,vec3 n,float h,float fp,bool fine,out float cv){
  float lod=max(log2(fp*uCs*128.+1e-3),0.);
  float y=(h-uCh.x)/(uCh.y-uCh.x);cv=0.;if(y<0.||y>1.)return 0.;
  vec2 c=textureLod(uCov,uCovM*n,max(log2(fp/(uRg*.00204)+1e-3)+.75,0.)).rg;cv=c.r;if(c.r<.015)return 0.;
  float top=mix(.32,1.,c.g*c.r);float pr=smoothstep(0.,.09,y)*smoothstep(top,top*.45,y);
  vec4 b=textureLod(uN3,uCo+p*uCs,lod);float base=mix(b.r,.5,smoothstep(1.6,4.6,lod));
  float d=clamp((base*pr-(1.-c.r*.93))/(c.r*.93+.02),0.,1.);if(d<=0.)return 0.;
  if(fine){float l2=max(log2(fp*uCe*128.+1e-3),0.);float e=textureLod(uN3,uCd+p*uCe,l2).g;
    if(l2<2.2){float e2=textureLod(uN3,uCd*5.+p*uCe*5.,max(log2(fp*uCe*640.+1e-3),0.)).g;e=mix(e,e2,.34*(1.-l2/2.2));}
    e=mix(e,1.-e,clamp(y*7.-.3,0.,1.));float k=.62*(1.-.6*smoothstep(3.,6.,l2));d=clamp((d-e*k*(1.-d*.8))/(1.-e*k),0.,1.);}
  return d*mix(.55,1.35,y)*uDens*mix(1.,.075,smoothstep(.8,5.,lod));}
`;
const P_cloud = FULL('cloud', `
#include hash
#include atmo
#include shell
#include cloud
uniform mat3 uCam;uniform vec2 uTan,uJit;uniform vec3 uUp,uSunC;uniform sampler2D uDist;uniform float uFrame,uPix;uniform int uSteps;
layout(location=0) out vec4 o;layout(location=1) out float oT;
float hg(float c,float g){return .0795775*(1.-g*g)/pow(1.+g*g-2.*g*c,1.5);}
void main(){
  vec3 rd=normalize(uCam*vec3((vUv*2.-1.)*uTan,-1.));float D=texture(uDist,vUv).r;o=vec4(0,0,0,1);oT=1e9;
  float r=uRg+uAlt,b=r*dot(uUp,rd);vec2 T=shellHit(r,b,uAlt,uCh.y,uRg),B=shellHit(r,b,uAlt,uCh.x,uRg);if(T.y<0.||T.x>1e29)return;
  float t0=max(T.x,0.),t1=T.y;bool hB=B.x<1e29;
  if(uAlt<uCh.x){t0=B.y;}else if(hB&&B.x>0.)t1=B.x;                       // 只走雲殼內的線段
  t1=min(t1,D);if(t0>=t1)return;t1=min(t1,t0+(uAlt<uCh.y+8.?130.:240.));
  float len=t1-t0;
  float di=fract(ign(gl_FragCoord.xy)+uFrame*.61803399);float tr=1.,ta=0.,tw=0.;vec3 L=vec3(0);
  float c=dot(rd,uSun),ph=mix(hg(c,.78),hg(c,-.18),.42)+.02*0.;float ph2=mix(hg(c,.4),hg(c,-.1),.5);
  float mid=t0+min(len*.3,20.);vec3 nm=normalize(uUp*r+rd*mid);float hm=mix(uCh.x,uCh.y,.6),mu=dot(nm,uSun);
  vec3 sunL=sunTrans(hm,mu)*uSunC,amb=skyIrr(hm,mu)*uSunC*.3183;
  // 空處大步跨越，碰到雲再退回細步
  float cap=max(len/9.,.3),t=t0+di*min(.045*t0+.25,cap),fineN=0.;
  for(int i=0;i<uSteps;i++){if(t>=t1)break;float big=min(.045*t+.25,cap);bool fn=fineN>0.;float dt=fn?big*.24:big;
    float h=altAt(r,b,uAlt,t);vec3 p=rd*t,n=normalize(uUp*r+p);float lod=max(t*uPix*1.6,dt*.09);float cv;
    float d=cloudD(p,n,h,lod,fn,cv);
    if(!fn){if(d>.0){t=max(t-big*(.76+.2*di),t0);fineN=7.;continue;}t+=big;continue;}
    fineN=d>.0?7.:fineN-1.;t+=dt;
    if(d>.001){
      float od=0.,ls=max(.14,lod*.4);vec3 q=p;for(int k=0;k<5;k++){q+=uSun*ls;float cc;float hh=h+dot(q-p,n);if(hh>uCh.y)break;od+=cloudD(q,normalize(uUp*r+q),hh,lod+ls*.1,k<2,cc)*ls;ls*=1.75;}
      float y=(h-uCh.x)/(uCh.y-uCh.x),ex=d*18.;
      // 多重散射近似：能量依次衰減的三個八度
      float E=exp(-od*18.)*ph+exp(-od*6.)*.5*ph2+exp(-od*1.7)*.17*ph2;
      float pd=1.-exp(-ex*.35-.12);
      vec3 li=sunL*E*mix(1.,pd*1.6,.55)*2.3+amb*mix(.5,1.25,y);
      float q2=exp(-ex*dt);L+=tr*li*(1.-q2);ta+=t*tr*(1.-q2);tw+=tr*(1.-q2);tr*=q2;if(tr<.012){tr=0.;break;}}
  }
  o=vec4(L,tr);oT=tw>1e-4?ta/tw:1e9;}`);

/* ═════════ 合成：雲、空氣透視、行星環 ═════════ */
GLSL.ring = `
uniform vec4 uRing;uniform vec3 uRingN,uRingC;uniform float uRingS;
float rn1(float x){float i=floor(x),f=x-i;f=f*f*(3.-2.*f);return mix(fract(sin(i*127.1+uRingS)*43758.55),fract(sin((i+1.)*127.1+uRingS)*43758.55),f);}
vec4 ringAt(float q,float w){float u=(q-uRing.x)/(uRing.y-uRing.x);if(u<0.||u>1.)return vec4(0);
  float k=smoothstep(.9,.1,w*180.),k2=smoothstep(.9,.1,w*40.);float a=.35+.65*rn1(u*9.);a*=mix(.6,.35+.9*rn1(u*47.+3.),k2);a*=mix(.65,.45+.75*rn1(u*230.),k);
  a*=smoothstep(0.,.05,u)*smoothstep(1.,.96,u);a*=1.-.92*smoothstep(.012,.004,abs(u-.62))-.0;a*=mix(1.,.25,smoothstep(.2,.0,u));a=clamp(a*1.15,0.,1.);
  return vec4(uRingC*mix(vec3(.5,.42,.36),vec3(1.2),rn1(u*13.+9.))*mix(.75,1.15,rn1(u*61.)),a);}
`;
const P_comp = FULL('comp', `
#include hash
#include color
#include atmo
#include march
#include ring
uniform sampler2D uCol,uDist,uClT;uniform sampler2D uClC;uniform mat3 uCam;uniform vec2 uTan;uniform vec3 uUp,uSunC;uniform float uFrame,uClOn,uPix,uGas;uniform int uSteps;
layout(location=0) out vec4 o;layout(location=1) out float oD;
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy);vec3 rd=normalize(uCam*vec3((vUv*2.-1.)*uTan,-1.));vec3 col=texelFetch(uCol,px,0).rgb;float D=texelFetch(uDist,px,0).r;oD=D;
  float r=uRg+uAlt,b=r*dot(uUp,rd);
  if(uRing.x>0.){float dn=dot(rd,uRingN),t=-dot(uUp,uRingN)*r/dn;
    if(t>0.&&t<D){vec3 p=uUp*r+rd*t;float q=length(p)/uRg;vec4 R=ringAt(q,t*uPix/max(abs(dn),.05)/uRg);
      if(R.a>0.){float bs=dot(p,uSun),sh=1.;if(bs<0.){float dd=sqrt(max(dot(p,p)-bs*bs,0.))/uRg;sh=smoothstep(.975,1.015,dd);}
        float ss=dot(uSun,uRingN)*sign(-dn);float c=dot(rd,uSun);float ph=ss>0.?.95+.6*pow(max(-c,0.),3.):.16+1.1*pow(max(c,0.),8.);
        float mu0=.35+.65*sqrt(abs(dot(uSun,uRingN)));vec3 rc=R.rgb*uSunC*.3183*ph*sh*mu0;col=mix(col,rc,R.a);if(R.a>.5)oD=t;}}}
  if(uAtmOn>.5){
    vec2 S=shellHit(r,b,uAlt,uHt,uRg);
    if(S.y>0.&&S.x<1e29){float t0=max(S.x,0.),t1=min(S.y,D);
      vec4 cl=vec4(0,0,0,1);float tc=1e30;
      if(uClOn>.5){cl=texture(uClC,vUv);tc=texture(uClT,vUv).r;}
      if(t1>t0){Sc s=integrate(uUp,uAlt,rd,t0,t1,uSteps,ign(gl_FragCoord.xy+uFrame*5.588),tc);
        vec3 bg=col*s.T+s.S*uSunC;
        col=cl.a<.999?cl.a*bg+cl.rgb*s.Tc+(1.-cl.a)*s.Sc*uSunC:bg;
        if(cl.a<.35&&tc<D)oD=tc;}}}
  o=vec4(min(col,vec3(6e4)),1.);}`);

/* 氣態巨行星：在球面上以多次扭曲平流產生帶狀渦流 */
const P_giant = FULL('giant', `
#include noise
#include color
#include logz
#include shell
#include ring
uniform mat3 uCam;uniform vec2 uTan;uniform vec3 uUp,uSun,uSunC,uPalA,uPalB,uPalC;uniform float uRg,uAlt,uTime,uSeedF,uPix;
layout(location=0) out vec4 o;layout(location=1) out float oD;
vec3 rotY(vec3 p,float a){float s=sin(a),c=cos(a);return vec3(c*p.x+s*p.z,p.y,c*p.z-s*p.x);}
void main(){vec3 rd=normalize(uCam*vec3((vUv*2.-1.)*uTan,-1.));float r=uRg+uAlt,b=r*dot(uUp,rd);vec2 h=shellHit(r,b,uAlt,0.,uRg);if(h.x<=0.||h.x>1e29)discard;
  float t=h.x;gl_FragDepth=logz(t*dot(rd,-uCam[2]));vec3 n=normalize(uUp*r+rd*t);float lat=n.y,foot=t*uPix/uRg;
  float zone=sin(lat*15.+uSeedF)*.6+sin(lat*31.+uSeedF*2.3)*.4;
  vec3 p=rotY(n,uTime*.0012*zone)+uSeedF;
  vec3 q=p*vec3(3.,9.,3.);vec4 a=gnp(q);vec3 curl=cross(n,a.yzw);
  q=p*vec3(7.,17.,7.)+curl*.5;vec4 a2=gnp(q);vec3 cu2=cross(n,a2.yzw);float det=0.;float fr=16.,am=.5;vec3 w=curl*.035+cu2*.024;
  for(int i=0;i<6;i++){float ww=clamp(1.6-foot*fr*3.,0.,1.);if(ww<=0.)break;vec4 g=gnp((p+w)*vec3(fr,fr*2.2,fr)+float(i)*7.3);det+=am*g.x*ww;w+=cross(n,g.yzw)*am*.32/fr;fr*=2.05;am*=.62;}
  // 大風暴
  vec3 sc=normalize(vec3(cos(uSeedF),-.38,sin(uSeedF)));vec3 e=n-sc;e.y*=2.1;float sd=length(e)/.2;float swirl=0.;
  if(sd<1.6){float an=atan(dot(e,cross(sc,vec3(0,1,0))),e.y)+4./(sd+.25)-uTime*.01;swirl=gn(vec3(cos(an)*1.5,sin(an)*1.5,sd*5.))*smoothstep(1.3,.3,sd);}
  float l2=lat+det*.055+w.y*.8+a.x*.02;
  float bnd=.5+.5*sin(l2*19.+uSeedF*3.+1.4*sin(l2*7.));float fine=.5+.5*sin(l2*83.+det*3.);
  vec3 c=mix(uPalA,uPalB,smoothstep(.15,.85,bnd));c=mix(c,uPalC,smoothstep(.55,.95,.5+.5*sin(l2*11.-uSeedF))*.55);c*=.86+.2*fine+.55*det;
  c=mix(c,uPalC*vec3(1.1,.8,.65),smoothstep(1.05,.55,sd)*.75*(.75+swirl));
  c=mix(c,uPalB*.55,smoothstep(.72,1.,abs(lat)));c=max(c,.003);
  float mu=dot(n,uSun),nv=max(-dot(n,rd),0.);float lit=smoothstep(-.06,.25,mu)*(.25+.75*max(mu,0.));
  float sh=1.;if(uRing.x>0.){float dn=dot(uSun,uRingN),tt=-dot(n,uRingN)/dn;if(tt>0.){vec4 R=ringAt(length(n+uSun*tt),.004);sh=1.-R.a*.85;}}
  vec3 L=c*c*.72*uSunC*.3183*lit*sh*mix(vec3(1.,.6,.4),vec3(1),smoothstep(0.,.3,mu))*mix(.55,1.,pow(nv,.35));
  float rim=pow(1.-nv,4.);L+=uSunC*.3183*uPalB*rim*.35*smoothstep(-.15,.4,mu);
  o=vec4(L,1.);oD=t;}`);

const Sky = {
  init() {
    this.n3 = mkTex({ w: 128, h: 128, d: 128, kind: '3d', fmt: 'rgba8', wrap: 'repeat', mips: 'all' }); this.z = 0;
    this.sv = mkFbo([mkTex({ w: 256, h: 144 })]);
    gl.bindTexture(gl.TEXTURE_2D, this.sv.colors[0].t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    this.black = mkTex({ w: 1, fmt: 'rgba8' }); this.blackCube = mkTex({ w: 1, fmt: 'rgba8', kind: 'cube' });
    for (let i = 0; i < 6; i++) { mkFbo([{ tex: this.blackCube, layer: i }]).bind(); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    this.dummy = { tr: this.black, ms: this.black, ir: this.black, cov: this.blackCube };
  },
  // 3D 噪聲逐片生成，避免卡住畫面
  noiseStep(n) { for (let i = 0; i < n && this.z < 128; i++, this.z++) { const f = mkFbo([{ tex: this.n3, layer: this.z }]).bind(); P_noise3.use({ uZ: (this.z + .5) / 128 }); drawTri(); f.free(); } if (this.z === 128) { this.n3.genMips(); this.z++; } return this.z >= 128; },
  params(b) {
    const a = b.atm; if (!a) return { uAtmOn: 0, uRg: b.R, uHt: 60, uBR: [0, 0, 0], uBO: [0, 0, 0], uBM: 0, uBMe: 0, uHR: 8, uHM: 1.2, uMieG: .8, uMieT: [1, 1, 1] };
    return { uAtmOn: 1, uRg: b.R, uHt: a.H, uBR: a.ray, uBO: a.oz, uBM: a.mie, uBMe: a.mie * 1.11, uHR: a.hr, uHM: a.hm, uMieG: a.g, uMieT: a.mieT };
  },
  luts(b) { return b.lut || this.dummy; },
  build(b) { // 每顆行星各一套查表
    if (!b.atm || b.lut) return; const p = this.params(b), tr = mkTex({ w: 256, h: 64 }), ms = mkTex({ w: 32 }), ir = mkTex({ w: 64, h: 16 });
    gl.bindVertexArray(GLX.vao); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    mkFbo([tr]).bind(); P_trans.use(p); drawTri();
    mkFbo([ms]).bind(); P_ms.use(p); P_ms.set({ uTr: tr }); drawTri();
    mkFbo([ir]).bind(); P_irr.use(p); P_irr.set({ uTr: tr, uMs: ms, uSun: [0, 1, 0], uAlt: 0 }); drawTri();
    b.lut = { tr, ms, ir, cov: this.blackCube };
    if (b.cloud) {
      const S = 768, cv = b.lut.cov = mkTex({ w: S, kind: 'cube', fmt: 'rg8', mips: 'all' });
      const F = CUBEF;
      F.forEach((f, i) => { const fb = mkFbo([{ tex: cv, layer: i }]).bind(); P_cover.use({ uFace: f.flat(), uSeedF: b.seed % 97 + .37, uCovA: b.cloud.cover }); drawTri(); fb.free(); });
      cv.genMips();
    }
  },
  /* 讀回低解析雲量，供挑選晴朗的降落點 */
  readCover(b) {
    const S = 96, F = gl.createFramebuffer(), faces = []; gl.bindFramebuffer(gl.FRAMEBUFFER, F);
    for (let i = 0; i < 6; i++) { const a = new Uint8Array(S * S * 4); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, b.lut.cov.t, 3); gl.readPixels(0, 0, S, S, gl.RGBA, gl.UNSIGNED_BYTE, a); faces.push(a); }
    gl.deleteFramebuffer(F); const m = App.cloudRot(b);
    return n => { const d = [0, 1, 2].map(i => m[i] * n[0] + m[3 + i] * n[1] + m[6 + i] * n[2]); let f = 0, best = -9; CUBEF.forEach((c, i) => { const v = V.dot(c[2], d); if (v > best) { best = v; f = i; } }); const c = CUBEF[f], x = V.dot(c[0], d) / best, y = V.dot(c[1], d) / best; return faces[f][(clamp((y * .5 + .5) * S | 0, 0, S - 1) * S + clamp((x * .5 + .5) * S | 0, 0, S - 1)) * 4] / 255; };
  },
  free(b) { if (b.lut) { for (const k of ['tr', 'ms', 'ir']) b.lut[k].free(); if (b.cloud) b.lut.cov.free(); b.lut = null; } }
};
const CUBEF = [[[0, 0, -1], [0, -1, 0], [1, 0, 0]], [[0, 0, 1], [0, -1, 0], [-1, 0, 0]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[1, 0, 0], [0, -1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, -1]]];
