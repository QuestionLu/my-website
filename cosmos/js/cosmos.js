'use strict';
/* ═════════ 銀河：體積光線步進（單位：千光年） ═════════ */
GLSL.galaxy = `
uniform sampler3D uN3;uniform vec4 uGal;uniform vec3 uGc1,uGc2,uG;   // x:臂數 y:捲曲 z:核球 w:種子
float armPh(vec2 p){float r=length(p)+.02;return uGal.x*(atan(p.y,p.x)-log(r)*uGal.y+uGal.w);}
// rgb 發光, a 塵埃消光
vec4 galD(vec3 p,float lod){
  float r=length(p.xz);if(r>27.||abs(p.y)>7.)return vec4(0);
  // 隨盤面旋臂剪切的噪聲座標：讓塵埃與星雲沿臂拉成絲狀
  float ua=-uGal.y*.62*log(r+.6),us=sin(ua),uc=cos(ua);vec3 u=vec3(uc*p.x-us*p.z,p.y,us*p.x+uc*p.z);u=vec3(u.x*.8+u.z*.6,u.y,u.z*.8-u.x*.6);
  vec4 n1=textureLod(uN3,vec3(p.x,p.y*2.,p.z)*.041+uGal.w,lod);
  vec2 pw=p.xz+(n1.rg-.5)*3.4*smoothstep(0.,7.,r);float ph=armPh(pw);
  vec4 n2=textureLod(uN3,u*vec3(.17,.42,.17)+.37,max(lod+1.7,0.)),n3=textureLod(uN3,vec3(u.x*.42-u.z*.55,u.y*1.3,u.z*.42+u.x*.55)+.71,max(lod+3.6,0.)),n4=textureLod(uN3,vec3(u.x*1.9+u.z*1.1,u.y*3.1,u.z*1.9-u.x*1.1)+.21,max(lod+5.3,0.));
  // 主臂、次臂與臂間的羽狀分支
  float arm=pow(.5+.5*cos(ph),3.2),arm2=pow(.5+.5*cos(ph*2.+1.7+n2.r*2.),5.)*.3,spur=pow(.5+.5*cos(ph*3.+r*.9+n2.g*4.),6.)*.22;
  float lane=pow(.5+.5*cos(ph+.85+(n3.r-.5)*.9),9.);
  float inner=smoothstep(1.4,3.8,r),disk=exp(-r/6.6)*smoothstep(26.,14.,r);
  float th=.18+.5*exp(-r*.55)+r*.007;float v=exp(-abs(p.y)/th);
  float clump=n2.r*.45+n3.r*.35+n4.r*.3;
  float a=(arm+arm2+spur)*inner;float old=disk*v*(.075+.40*a*(.4+n2.b));
  float yng=disk*exp(-abs(p.y)/.13)*a*pow(smoothstep(.36,.86,clump),1.7)*8.5;
  float hii=disk*exp(-abs(p.y)/.1)*(arm+.4*arm2)*inner*pow(smoothstep(.55,.84,n3.g*.55+n4.g*.25+n2.r*.22),2.)*30.;
  vec3 bq=p*vec3(1.,1.55,1.);float br=length(bq);float blg=exp(-br*1.6/uGal.z)*1.35+.3/(1.+pow(br/.26,3.2))*8.;
  vec3 c=old*vec3(1.,.76,.54)+yng*mix(uGc1,uGc1*uGc1,.12)*mix(.45,1.,smoothstep(1.,7.,length(p-uG)))+hii*uGc2+blg*vec3(1.,.66,.34);
  float fil=smoothstep(.40,.74,n2.a*.45+n3.a*.4+n4.a*.2);
  float dust=disk*exp(-abs(p.y)/.11)*(lane*2.4+.10+a*.35)*fil*smoothstep(.6,2.4,r)*4.6;
  dust+=exp(-pow((r-1.7)*1.6,2.))*exp(-abs(p.y)/.08)*.5*fil;
  return vec4(c*1.15,dust*2.6);}
vec4 galMarch(vec3 ro,vec3 rd,float di,int N,float px){
  // 圓柱邊界
  float a=dot(rd.xz,rd.xz),b=dot(ro.xz,rd.xz),c=dot(ro.xz,ro.xz)-26.*26.,d=b*b-a*c;if(d<0.)return vec4(0,0,0,1);
  float s=sqrt(d),t0=(-b-s)/a,t1=(-b+s)/a;float iy=1./(abs(rd.y)<1e-5?1e-5:rd.y),y0=(-6.-ro.y)*iy,y1=(6.-ro.y)*iy;
  t0=max(max(t0,min(y0,y1)),0.);t1=min(t1,max(y0,y1));if(t1<=t0)return vec4(0,0,0,1);
  float L=t1-t0,pw=mix(1.,2.1,smoothstep(30.,0.,t0)*smoothstep(6.,20.,L)*step(t0,.001));
  // 讓取樣集中於盤面附近
  float tm=clamp(-ro.y*iy,t0,t1);vec3 E=vec3(0);float T=1.;float w=clamp(1.2/max(abs(rd.y),.02),.8,L);
  float tp=t0;
  for(int i=0;i<N;i++){float u=(float(i)+di)/float(N);float t,dt;
    if(pw>1.05){t=t0+L*pow(u,pw);dt=L*pw*pow(max(u,.004),pw-1.)/float(N);}
    else{float A=atan((t0-tm)/w),B=atan((t1-tm)/w),an=mix(A,B,u);float tn=tan(an);t=tm+w*tn;dt=w*(1.+tn*tn)*(B-A)/float(N);}
    vec4 g=galD(ro+rd*t,log2(max(t*px,dt*.10)*5.8+.4));vec3 ex=g.a*vec3(.72,1.,1.42);float k=exp(-g.a*dt);
    E+=T*g.rgb*dt*(g.a*dt>.01?(1.-k)/(g.a*dt):1.);T*=k;if(T<.01)break;}
  return vec4(E,T);}
`;
const P_galaxy = FULL('galaxy', `
#include hash
#include galaxy
uniform mat3 uCam;uniform vec2 uTan;uniform float uFrame,uPix,uI;uniform int uSteps;out vec4 o;
void main(){vec3 rd=normalize(uCam*vec3((vUv*2.-1.)*uTan,-1.));vec4 g=galMarch(uG,rd,fract(ign(gl_FragCoord.xy)+uFrame*.618034),uSteps,uPix);o=vec4(g.rgb*uI,g.a);}`);
const P_copy = FULL('copy', `uniform sampler2D uT;uniform float uK;out vec4 o;void main(){o=texture(uT,vUv)*uK;}`);
const P_sky = FULL('skycube', `uniform samplerCube uCube;uniform mat3 uCam;uniform vec2 uTan;uniform float uK;layout(location=0) out vec4 o;layout(location=1) out float d;void main(){o=vec4(texture(uCube,normalize(uCam*vec3((vUv*2.-1.)*uTan,-1.))).rgb*uK,1.);d=1e30;}`);
const P_skylive = FULL('skylive', `uniform sampler2D uT;layout(location=0) out vec4 o;layout(location=1) out float d;void main(){o=vec4(texture(uT,vUv).rgb,1.);d=1e30;}`);

/* 星點：在相機周圍無限延展的格點中即時雜湊，密度依銀河模型 */
const P_stars = new Program('stars', `
#include hash
#include color
uniform mat4 uVP;uniform mat3 uToF;uniform ivec3 uCi;uniform vec3 uCf,uG;uniform float uL,uPxH,uI,uN,uFade;uniform vec4 uGal;uniform vec3 uGc1;
out vec3 vC;out float vS;
void main(){
  vec3 u=h33(ivec3(gl_VertexID,7,3)),k=-floor(u-uCf+.5),rel=u+k-uCf;ivec3 cell=uCi+ivec3(k);
  vec3 q=h33(cell*ivec3(1,317,7919)+ivec3(gl_VertexID,gl_VertexID*3,5)),w=h33(cell+ivec3(gl_VertexID*13,1,gl_VertexID));
  vec3 lp=rel*uL,p=uG+lp*.001;float r=length(p.xz);
  float ph=uGal.x*(atan(p.z,p.x)-log(r+.02)*uGal.y+uGal.w),arm=pow(.5+.5*cos(ph),2.)*smoothstep(1.5,4.,r);
  float dens=exp(-r/7.)*exp(-abs(p.y)/(.32+.6*exp(-r*.5)))*(.45+1.1*arm)*smoothstep(26.,17.,r)*2.4+exp(-length(p)*1.2);
  float d=max(length(lp),uL*.0006);vec3 dir=lp/d;
  float m=pow(q.y,7.);float lu=(.015+m*1.6+step(.997,q.y)*3.5)*uL*uL*.022;
  float T=mix(3000.,6800.,w.x);if(w.y>.62)T=mix(7000.,16000.,w.x*w.x);if(q.y>.96&&w.z>.55)T=3400.;
  float f=lu/(d*d);vec3 e=abs(rel);f*=smoothstep(.5,.36,max(e.x,max(e.y,e.z)));
  if(q.x>dens*.9)f=0.;f*=uFade;
  float s=clamp(pow(f*60.,.33)*1.05,1.35,9.)*uPxH;vS=s;vC=mix(vec3(1),blackbody(T),.85)*f*uI/(s*s)*26.;
  gl_Position=f>1e-5?uVP*vec4(uToF*dir,1.):vec4(2.,2.,2.,1.);gl_Position.z=0.;gl_PointSize=s+1.;}`, `
in vec3 vC;in float vS;layout(location=0) out vec4 o;void main(){vec2 p=(gl_PointCoord-.5)*(vS+1.);float r=dot(p,p)/(vS*vS*.25);float a=exp(-r*3.2)+.08*exp(-r*.7);o=vec4(min(vC*a*(1.-smoothstep(.8,1.3,r)),vec3(300)),0.);}`);
/* 星團粒子：固定附著在銀河旋臂上，讓整座銀河由可見的星點構成 */
const P_gstars = new Program('gstars', `
#include hash
#include color
uniform mat4 uVP;uniform mat3 uToF;uniform vec3 uG;uniform float uPxH,uI;uniform vec4 uGal;uniform vec3 uGc1,uGc2;out vec3 vC;out float vS;
void main(){
  vec3 a=h33(ivec3(gl_VertexID,41,3)),b=h33(ivec3(gl_VertexID,87,5)),c=h33(ivec3(gl_VertexID,13,9));
  float r=-log(max(a.x*.985+.015,1e-3))*4.6+.25;bool yg=b.x<.62;float k=floor(a.y*uGal.x),jit=(b.y+b.z+c.x-1.5)*(yg?.42:1.15);
  float th=(6.2831853*k-uGal.w*uGal.x)/uGal.x+uGal.y*log(r+.02)+jit*(1.+1.2/(r+.4));if(!yg&&c.y<.5)th=a.y*6.2831853;
  vec3 p=vec3(cos(th)*r,(c.z-.5)*(yg?.22:.5+1.6*exp(-r)),sin(th)*r);p.xz+=(h33(ivec3(gl_VertexID,3,77)).xy-.5)*.9;
  vec3 v=p-uG;float d=length(v);float hi=step(.965,c.y)*float(yg);
  vec3 col=yg?mix(uGc1,vec3(1.,.95,.9),c.x*.6):blackbody(mix(3300.,5600.,c.x));if(hi>0.)col=uGc2*1.3;
  float lu=(.10+1.5*pow(a.z,9.))*(yg?1.5:.8)*(1.+hi*1.5);float f=lu*smoothstep(27.,16.,r)*smoothstep(.02,.35,d);float s=clamp((1.2+pow(a.z,9.)*1.6)*mix(1.,1.7,smoothstep(12.,1.,d)),1.2,3.4)*uPxH;
  vS=s;vC=col*f*uI*min(1.,900./(d*d))*.34;gl_Position=uVP*vec4(uToF*v/d,1.);gl_Position.z=0.;gl_PointSize=s+1.;}`, P_stars.fsrc);
/* 可造訪的恆星與遙遠星系 */
const P_marks = new Program('marks', `
#include color
uniform mat4 uVP;uniform mat3 uToF;uniform vec4 uS[32];uniform float uT[32];uniform float uPxH,uI;out vec3 vC;out float vS;
void main(){vec4 s=uS[gl_VertexID];float d=length(s.xyz),f=s.w/(d*d+1e-9);f=min(f,60.);float z=clamp(pow(f*60.,.33)*1.1,1.8,11.)*uPxH;vS=z;vC=(uT[gl_VertexID]<100.?vec3(1.,.8,.6):blackbody(uT[gl_VertexID]))*max(f,.05)*uI/(z*z)*26.;
  gl_Position=s.w>0.?uVP*vec4(uToF*s.xyz/d,1.):vec4(2.,2.,2.,1.);gl_Position.z=0.;gl_PointSize=z+1.;}`, P_stars.fsrc);
const P_fargal = new Program('fargal', `
#include hash
uniform mat4 uVP;uniform mat3 uToF;uniform float uPxH;uniform int uSd;out vec3 vC;out vec4 vE;out float vR;
void main(){vec3 a=h33(ivec3(gl_VertexID,uSd,1)),b=h33(ivec3(gl_VertexID,uSd,2)),c=h33(ivec3(gl_VertexID,uSd,3));float z=a.x*2.-1.,t=a.y*6.283,s=sqrt(1.-z*z);
  float sz=(2.+26.*pow(a.z,9.))*uPxH;vC=mix(vec3(1.,.62,.36),vec3(.6,.78,1.),smoothstep(.3,.8,b.x))*(.006+.05*b.y*b.y);vE=vec4(cos(b.z*6.28),sin(b.z*6.28),mix(1.,5.,c.x),c.y);vR=sz;
  gl_Position=uVP*vec4(uToF*vec3(s*cos(t),z,s*sin(t)),1.);gl_Position.z=0.;gl_PointSize=sz;}`, `
in vec3 vC;in vec4 vE;in float vR;layout(location=0) out vec4 o;uniform float uI;void main(){vec2 p=gl_PointCoord*2.-1.;p=vec2(p.x*vE.x+p.y*vE.y,(-p.x*vE.y+p.y*vE.x)*vE.z);float r=length(p);
  float a=exp(-r*4.2)*1.3+exp(-r*16.)*2.;if(vE.w>.45&&vR>9.){float t=atan(p.y,p.x);a*=.55+.75*pow(.5+.5*cos(2.*t-log(r+.03)*5.),2.);}o=vec4(vC*a*smoothstep(1.,.7,r)*uI,0.);}`);

/* ═════════ 恆星表面：對流米粒、黑子、日冕、日珥 ═════════ */
const P_star = FULL('star', `
#include noise
#include color
#include logz
uniform mat3 uCam;uniform vec2 uTan;uniform vec3 uPos;uniform float uRs,uTemp,uTime,uPix,uLum;layout(location=0) out vec4 o;layout(location=1) out float oD;
void main(){vec3 rd=normalize(uCam*vec3((vUv*2.-1.)*uTan,-1.));float D=length(uPos);vec3 dir=uPos/D;float b=dot(rd,uPos);
  vec3 cr=cross(rd,dir);float sa=length(cr);if(b<0.&&D>uRs)discard;float ang=uRs/D;           // 角半徑
  float pr=max(ang,uPix*.9),k=min(1.,(ang*ang)/(pr*pr));vec3 base=mix(blackbody(uTemp*.8),vec3(1),.05);
  float x=sa/pr;vec3 col=vec3(0);oD=1e30;gl_FragDepth=1.;
  float c2=D*D-uRs*uRs,disc=b*b-c2;
  if(x<1.){float mu=sqrt(1.-x*x);float g=1.;vec3 cc=base;
    if(ang>uPix*6.&&disc>0.){float t=b-sqrt(disc);vec3 n=normalize(rd*t-uPos);mu=max(-dot(n,rd),0.);float foot=t*uPix/uRs;
      vec3 q=n*9.;float w=gn(q*.6+uTime*.02);vec4 a=gnp(q+w+uTime*.03);
      float gr=0.,am=1.,fr=26.;for(int i=0;i<5;i++){float ww=clamp(1.5-foot*fr*2.5,0.,1.);if(ww<=0.)break;vec4 v=gnp(n*fr+a.yzw*.35+vec3(0,uTime*.05*float(i+1),0));gr+=am*(1.-abs(v.x)*2.6)*ww-.25*am*ww;am*=.62;fr*=2.1;}
      float spot=smoothstep(.2,.36,gn(n*3.1+4.)+.35*gn(n*9.)-.35*abs(abs(n.y)-.3));float fac=smoothstep(.15,.5,a.x+w*.4);
      g=.72+.33*gr+.55*fac;g*=1.-.88*spot;float Tt=uTemp*(.42+.36*clamp(g,0.,1.6));cc=blackbody(Tt);g=max(g,.04);}
    float limb=.28+.72*pow(mu,.55);col=cc*g*limb*vec3(1.,mix(.72,1.,mu),mix(.5,1.,mu));col*=smoothstep(1.,1.-min(uPix/pr*1.5,.6),x);if(disc>0.&&ang>uPix)oD=b-sqrt(disc);
    if(ang>uPix)gl_FragDepth=logz(oD*dot(rd,-uCam[2]));}
  float e=max(x-1.,0.);
  vec3 ux=normalize(cross(dir,vec3(.013,1.,.02))),uy=cross(ux,dir);vec2 pp=vec2(dot(rd,ux),dot(rd,uy))/pr;float an=atan(pp.y,pp.x);
  if(x>=.985&&x<14.){float det=smoothstep(3.,14.,ang/uPix);vec3 cp=vec3(normalize(pp)*2.2,uTime*.012);
    float ray=.5+.7*gn(cp*1.7)+.45*gn(cp*5.+vec3(0,0,e*.4));float cor=.06*exp(-e*2.6)*ray+.022/(1.+e*e*7.);
    float pn=gn(vec3(pp*4.5,uTime*.03))+.5*gn(vec3(pp*11.,uTime*.05));float prom=smoothstep(.12,.45,pn)*exp(-e*13.)*smoothstep(0.,.02,e)*.55*det;
    float rim=exp(-e*60.)*.35*det;
    col+=base*cor*mix(.35,1.,det)*smoothstep(14.,6.,x)+vec3(1.,.32,.13)*prom+mix(base,vec3(1.,.45,.2),.5)*rim;}
  o=vec4(col*uLum*k,1.);}`);

/* ═════════ 克爾黑洞：於 Kerr–Schild 座標以 RK4 積分零測地線 ═════════
   g = η + f·l⊗l。單位 M=1，自旋軸為 z。採用全域成立的自由落下觀察者標架，因此相機可以穿過事件視界。 */
GLSL.kerr = `
const float A=.94;
void geo(vec3 x,out float r,out float f,out vec3 l){
  float R2=dot(x,x),b=R2-A*A;float r2=.5*(b+sqrt(b*b+4.*A*A*x.z*x.z));r=sqrt(max(r2,1e-6));float q=r2+A*A;
  f=2.*r2*r/(r2*r2+A*A*x.z*x.z);l=vec3((r*x.x+A*x.y)/q,(r*x.y-A*x.x)/q,x.z/r);}
// 哈密頓方程：dx = p - f S l, dp = ½∇(f S²)
void deriv(vec3 x,vec3 p,float pt,out vec3 dx,out vec3 dp){
  float R2=dot(x,x),b=R2-A*A,az=A*A*x.z,r2=.5*(b+sqrt(b*b+4.*az*x.z)),r=sqrt(max(r2,1e-6)),q=r2+A*A,D=r2*r2+az*x.z;
  float f=2.*r2*r/D;vec3 l=vec3((r*x.x+A*x.y)/q,(r*x.y-A*x.x)/q,x.z/r);float S=dot(l,p)-pt;dx=p-f*S*l;
  vec3 gr=(r2*x+vec3(0,0,az))/(r*(2.*r2-b));
  vec3 gf=2.*(3.*r2*gr/D-r2*r*(4.*r2*r*gr+vec3(0,0,2.*az))/(D*D));
  float a=x.x*p.x+x.y*p.y,B=x.y*p.x-x.x*p.y;
  vec3 gS=(gr*a+r*vec3(p.xy,0.)+A*vec3(-p.y,p.x,0.))/q-(r*a+A*B)*2.*r*gr/(q*q)+vec3(0,0,p.z/r)-x.z*p.z*gr/r2;
  dp=.5*S*S*gf+f*S*gS;}
`;
const P_hole = FULL('hole', `
#include hash
#include color
#include kerr
uniform mat3 uCam,uToBH,uToG;uniform vec2 uTan;uniform vec3 uX;uniform samplerCube uCube;uniform sampler3D uN3;uniform float uTime,uFrame,uLum,uTd,uPix;uniform vec2 uDk;uniform int uSteps;
layout(location=0) out vec4 o;layout(location=1) out float oD;
vec4 streak(float r,float ph,float z,float t){
  float Om=1./(pow(r,1.5)+A),P=95.;float a=fract(t/P),b=fract(t/P+.5),wa=1.-abs(a*2.-1.);
  float pa=(ph-Om*(a-.5)*P)/6.2831853,pb=(ph-Om*(b-.5)*P)/6.2831853+.37;
  vec4 n=mix(textureLod(uN3,vec3(r*.16,pb*2.,z*.11+.4),0.),textureLod(uN3,vec3(r*.16,pa*2.,z*.11),0.),wa);
  vec4 m=mix(textureLod(uN3,vec3(r*.61,pb*3.,z*.3+.7),1.),textureLod(uN3,vec3(r*.61,pa*3.,z*.3+.2),1.),wa);return n*.6+m*.4;}
void main(){
  vec3 rf=normalize(uCam*vec3((vUv*2.-1.)*uTan,-1.)),n=uToBH*rf,x=uX;oD=1e30;
  float r0=length(x),ct=dot(x,n)/r0,b=r0*sqrt(max(1.-ct*ct,0.));vec3 col=vec3(0);float tr=1.;vec3 esc=n;bool dead=false;
  if(r0>60.&&(b>48.||(ct>0.&&r0>90.))){                         // 弱場：解析偏折
    float al=(2./b+5.89/(b*b))*(1.-ct);vec3 tw=normalize(-x+n*dot(x,n));esc=normalize(n*cos(al)+tw*sin(al));
  }else{
    float r,f;vec3 l;geo(x,r,f,l);float nl=dot(n,l);
    vec3 p=n+.5*f*(nl-1.)*l;float pt=1.+.5*f*(nl-1.);          // 由觀察者標架得到的初始動量
    float di=fract(ign(gl_FragCoord.xy)+uFrame*.618034);float rh=1.+sqrt(1.-A*A);bool inside=r<rh;
    for(int i=0;i<uSteps;i++){
      vec3 k1x,k1p;deriv(x,p,pt,k1x,k1p);float sp=length(k1x);
      float h=(r>25.?.16*r:.055*r+.02+.0035*r*r)/max(sp,.4);
      float Hd=.035*r+.05;if(r<uDk.y+3.){float lim=max(abs(x.z)*.55,Hd*.55)/max(abs(k1x.z),.06);h=min(h,max(lim,.05));h=min(h,.11*r+.05);}
      if(i==0)h*=.4+.6*di;
      vec3 k2x,k2p,k3x,k3p,k4x,k4p;deriv(x+.5*h*k1x,p+.5*h*k1p,pt,k2x,k2p);deriv(x+.5*h*k2x,p+.5*h*k2p,pt,k3x,k3p);deriv(x+h*k3x,p+h*k3p,pt,k4x,k4p);
      vec3 xo=x;x+=h/6.*(k1x+2.*k2x+2.*k3x+k4x);p+=h/6.*(k1p+2.*k2p+2.*k3p+k4p);geo(x,r,f,l);
      if(r<uDk.y&&r>uDk.x*.86){                                  // 吸積盤（體積）
        vec3 m=mix(xo,x,di);float R2=dot(m.xy,m.xy);float rr=sqrt(max(R2-A*A,1.)),Hh=.022*rr+.03,z=m.z/Hh;
        if(abs(z)<3.2&&rr>uDk.x*.86&&rr<uDk.y){
          float ph=atan(m.y,m.x);vec4 s=streak(rr,ph,m.z,uTime);
          float ed=smoothstep(uDk.x*.88,uDk.x*1.18,rr)*smoothstep(uDk.y,uDk.y*.55,rr);
          float den=exp(-z*z*.9)*ed*max(.06,smoothstep(.30,.78,s.r*.75+s.g*.35)*1.9);
          // 盤面流體四速度與紅移
          float Om=1./(pow(rr,1.5)+A);float r1,f1;vec3 l1;geo(m,r1,f1,l1);vec3 v=vec3(-m.y,m.x,0.)*Om;float lv=1.+dot(l1,v),g2=1.-dot(v,v)-f1*lv*lv;
          if(g2>1e-3){float ut=1./sqrt(g2);float e=(pt+dot(p,v))*ut;float g=clamp(1./max(e,.05),0.,4.);
            float tp=pow(uDk.x/rr,.75)*pow(max(1.-sqrt(uDk.x*.82/rr),.02),.25)*1.55;float T=uTd*tp*g;
            float I=pow(tp,4.)*g*g*g*g*8.;vec3 em=blackbody(T)*I*(.55+.9*s.b);
            float dl=h*sp,ta=den*dl*(1.9/(Hh*7.));float q=exp(-ta);col+=tr*em*(1.-q)*uLum;tr*=q;if(oD>1e29&&tr<.6)oD=r0;}}
      }
      if(tr<.01){dead=true;break;}
      if((!inside&&r<rh*1.004)||r<.12||dot(p,p)>4e4){dead=true;break;}
      if(r>max(r0*1.02,60.)&&dot(x,k4x)>0.){float R=length(x);vec3 d=normalize(k4x);float bb=length(cross(x,d));esc=normalize(d-normalize(x-d*dot(x,d)+1e-6)*(2./max(bb,8.))*(1.-dot(x/R,d)));break;}
      if(i==uSteps-1){if(r<12.)dead=true;esc=normalize(k4x);}
    }
  }
  if(!dead){vec3 c=texture(uCube,uToG*(transpose(uToBH)*esc)).rgb;col+=tr*c;}
  o=vec4(min(col,vec3(3e3)),1.);}`);

const Cosmos = {
  CUBE: 1536,
  init() {
    if (window.TCUBE) this.CUBE = window.TCUBE;
    this.cube = mkTex({ w: this.CUBE, kind: 'cube', fmt: 'rgba16f' });
    this.cubeF = [0, 1, 2, 3, 4, 5].map(i => mkFbo([{ tex: this.cube, layer: i }]));
    this.cubeKey = null; this.face = 30;
  },
  gal(u) { return { uN3: Sky.n3, uGal: u.gal, uGc1: u.gc1, uGc2: u.gc2 }; },
  starsPass(u, G, vp, toF, pxH, I, seen, gsK = .25) {
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.DEPTH_TEST);
    P_fargal.use({ uVP: vp, uToF: toF, uPxH: pxH, uSd: u.seed & 65535, uI: I * 5 }); gl.drawArrays(gl.POINTS, 0, 520);
    P_gstars.use({ uVP: vp, uToF: toF, uPxH: pxH, uI: I * gsK, uG: V.mul(G, .001), uGal: u.gal, uGc1: u.gc1, uGc2: u.gc2 }); gl.drawArrays(gl.POINTS, 0, App.mobile ? 26000 : 70000);
    P_stars.use({ uVP: vp, uToF: toF, uPxH: pxH, uI: I, uG: V.mul(G, .001), uGal: u.gal, uGc1: u.gc1 });
    for (const [L, n] of [[60, 9000], [700, 13000], [6000, 15000]]) {
      const C = V.mul(G, 1 / L), ci = C.map(Math.floor); P_stars.set({ uL: L, uCi: ci, uCf: C.map((v, i) => v - ci[i]), uFade: 1 }); gl.drawArrays(gl.POINTS, 0, n);
    }
    const S = [], T = []; for (let i = 0; i < 32; i++) { const s = u.systems[i]; if (s && s !== seen) { S.push(...V.sub(s.G, G), s.hole ? 9e5 : 900); T.push(s.temp); } else { S.push(1, 0, 0, 0); T.push(5000); } }
    P_marks.use({ uVP: vp, uToF: toF, uPxH: pxH, uI: I, uS: S, uT: T }); gl.drawArrays(gl.POINTS, 0, 32);
    gl.disable(gl.BLEND);
  },
  /* 進入星系後，把整片天空烘成立方體貼圖，每幀一面 */
  cubeStep(u, sys, all) {
    if (this.cubeKey !== sys) { this.cubeKey = sys; this.face = 0; }
    while (this.face < 30) { // 每面分四塊積分銀河，再疊上星點，避免單幀過重
      const i = this.face / 5 | 0, k = this.face++ % 5, F = CUBEF[i], fb = this.cubeF[i].bind(), h = fb.w >> 1; gl.bindVertexArray(GLX.vao); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      if (k < 4) { // 面座標：dir = x*F0 + y*F1 + F2；相機 -z 為前方
        gl.enable(gl.SCISSOR_TEST); gl.scissor((k & 1) * h, (k >> 1) * h, h, h);
        P_galaxy.use({ ...this.gal(u), uCam: [...F[0], ...F[1], ...V.mul(F[2], -1)], uTan: [1, 1], uG: V.mul(sys.G, .001), uFrame: 0, uPix: 2 / fb.w, uI: sys.hole ? 1.1 : .16, uSteps: App.mobile ? 72 : 110 }); drawTri(); gl.disable(gl.SCISSOR_TEST);
      } else {
        const vw = [F[0][0], F[1][0], -F[2][0], 0, F[0][1], F[1][1], -F[2][1], 0, F[0][2], F[1][2], -F[2][2], 0, 0, 0, 0, 1];
        this.starsPass(u, sys.G, M4.mul(M4.proj(1, 1), vw), [1, 0, 0, 0, 1, 0, 0, 0, 1], fb.w / 1500, .55, sys, sys.hole ? 1 : .25);
      }
      if (!all) break;
    }
    return this.face >= 30;
  }
};
