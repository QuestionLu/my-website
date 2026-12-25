'use strict';
/* ═════════ 行星地形：立方球四元樹，每塊高度圖由 GPU 即時生成並快取 ═════════
   每個噪聲倍頻的格點座標在 CPU 以雙精度拆成「整數格 + 小數」，因此從數千公里到數公分都不會抖動。 */
const NOCT = 22, TN = 129, GRID = 64;
const FACES = [
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
const TYPE = { terra: 0, desert: 1, ice: 2, lava: 3, moon: 4, exo: 5 };

GLSL.tileGeo = `
uniform vec3 uQ0,uU,uV;uniform float uSize;
// 回傳：塊中心方向 → 此點方向 的精確差值，n 為單位法向
vec3 tileDiff(vec2 l,out vec3 n){
  vec3 dq=l.x*uU+l.y*uV,q=uQ0+dq;float a=length(uQ0),b=length(q);
  n=q/b;return (dq-uQ0/a*((2.*dot(uQ0,dq)+dot(dq,dq))/(a+b)))/b;}
`;
GLSL.height = `
#include noise
#include tileGeo
uniform ivec3 uCell[${NOCT}];uniform vec3 uFrac[${NOCT}];uniform float uMaxOct;uniform vec4 uP;uniform float uR;
float W(int k){return clamp(uMaxOct-float(k)+1.,0.,1.);}
vec4 O(int k,vec3 d){vec3 x=uFrac[k]+d*exp2(float(k)),f=floor(x);return gnd(uCell[k]+ivec3(f),x-f);}
// 沿坡向刻出溪溝的侵蝕濾波：side 為等高線方向
vec4 ero(int k,vec3 d,vec3 side){
  vec3 x=uFrac[k]+d*exp2(float(k)),fl=floor(x),f=x-fl;ivec3 ip=uCell[k]+ivec3(fl);vec4 va=vec4(0);float wt=1e-4;
  for(int c=-1;c<=1;c++)for(int b=-1;b<=1;b++)for(int a=-1;a<=1;a++){
    vec3 o=vec3(a,b,c),pp=f-o-(h33(ip+ivec3(a,b,c))*.8+.1);float w=max(0.,1.-dot(pp,pp));w*=w;
    float m=dot(pp,side)*6.2831853;va+=vec4(cos(m),-sin(m)*side*6.2831853)*w;wt+=w;}
  return va/wt;}
float crater(int k,vec3 d,float dens){
  vec3 x=uFrac[k]+d*exp2(float(k)),fl=floor(x),f=x-fl;ivec3 ip=uCell[k]+ivec3(fl);float s=0.;
  for(int c=-1;c<=1;c++)for(int b=-1;b<=1;b++)for(int a=-1;a<=1;a++){
    vec3 r=h33(ip+ivec3(a,b,c)+77),q=h33(ip+ivec3(a,b,c)+1931);if(q.x>dens)continue;
    vec3 pp=f-vec3(a,b,c)-r;float R=mix(.16,.48,q.y*q.y),e=length(pp)/R;if(e>2.)continue;
    float bowl=e<1.?mix(-1.,.35,smoothstep(.25,1.,e)):.35*exp(-(e-1.)*4.)*smoothstep(2.,1.4,e);
    float peak=.35*smoothstep(.22,.0,e)*step(.3,q.y);
    s+=(bowl+peak)*R;}
  return s;}
float detail(int a,vec3 d,float g){float s=0.,m=1.,v=1.;for(int k=a;k<${NOCT};k++){float w=W(k);if(w<=0.)break;vec4 o=O(k,d);s+=m*w*o.x*v;v=clamp(v*(.75+o.x*1.3),.25,1.4);m*=g;}return s;}
// 回傳 高度(km)，aux：濕度 / 裂隙等材質資訊
float heightAt(vec3 d,vec3 n,out float aux){
  float lk=log2(uR/2400.);            // 尺度參考
  vec3 w=vec3(O(1,d).x,O(1,d+vec3(5.2,1.3,8.1)).x,O(1,d+vec3(9.7,3.1,4.4)).x);
  vec3 dw=d+w*.32;float h=0.;aux=0.;
#if TYPE==4                                     // 月岩：多尺度隕石坑
    float b=O(1,dw).x+.5*O(2,dw).x+.25*O(3,dw).x;
    h=b*2.2;aux=smoothstep(-.15,.35,b);
    float a=1.;for(int k=2;k<13;k++){float ww=W(k+1);if(ww<=0.)break;h+=ww*crater(k,d,k<4?.35:.55)*uR*exp2(-float(k))*.085*(k<4?.55:1.)*a;}
    float r=0.,m=1.;for(int k=5;k<9;k++){r+=m*W(k)*O(k,d).x;m*=.5;}h+=r*.5;
    h+=detail(9,d,.52)*.12;return h;
#else
  float c=0.,m=1.;for(int k=1;k<10;k++){c+=m*W(k)*O(k,k<7?dw:d).x;m*=.56;}
  float land=c+uP.x;                                // 大陸
  float mo=O(2,dw+vec3(31.7,11.3,2.9)).x,mo2=O(4,dw+vec3(3.1,7.7,1.9)).x;
  float belt=clamp(1.-abs(mo+mo2*.25)*3.4,0.,1.);
  float moist=O(2,d+vec3(12.1,45.2,7.3)).x*1.3+O(5,dw).x*.5+O(8,d).x*.3*W(8);
  // 山脈基底：累積切向梯度
  float b=0.,a=1.;vec3 g=vec3(0);
  for(int k=5;k<9;k++){vec4 o=O(k,d+w*.02);vec3 dg=o.yzw-n*dot(n,o.yzw);g+=dg*a*exp2(float(k-5))*W(k);b+=a*W(k)*o.x/(1.+.12*dot(g,g));a*=.5;}
  float mm=smoothstep(.1,.85,belt);
#if TYPE==0||TYPE==5
    float coast=smoothstep(.0,.16,land);
    h=land>0.?land*1.1:land*1.4-3.6*smoothstep(.05,.35,-land);
    float hill=smoothstep(-.1,.35,O(3,dw+vec3(8.8,2.2,6.1)).x);
    float A=coast*(mm*uP.y*1.25+hill*.75+.12);
    float mh=clamp(b*1.1+.52,0.,2.);h+=A*mh*mh*(1.1+.45*mh);
    vec3 gg=g*A;float e=0.,ea=.5;vec3 eg=vec3(0);
    for(int k=7;k<13;k++){float ww=W(k);if(ww<=0.)break;
      vec3 s=cross(n,gg*2.2+eg);float sl=length(s),fs=smoothstep(.04,1.,sl);s/=sl+1e-4;
      vec4 r=ero(k,d,s);e+=ww*ea*fs*(r.x-.1);eg+=(r.yzw-n*dot(n,r.yzw))*fs*ea*exp2(float(k-7))*.3;ea*=.585;}
    h+=e*A*.62*clamp(mh*1.4,.15,1.);
    float rough=coast*(.12+.88*clamp(A*mh*.8,0.,1.));
    h+=detail(12,d,.5)*(.008+.13*rough);
#if TYPE==5
    {float t=.42,q=h/t,f=fract(q);h=mix(h,(floor(q)+smoothstep(.55,1.,f))*t,step(0.,h)*.75*smoothstep(-.1,.2,mo2));}
#endif
    aux=moist;
#elif TYPE==1                               // 沙漠：峽谷網、層狀台地、新月沙丘
    float v=abs(O(4,dw).x+O(5,dw).x*.5+O(6,d).x*.3*W(6)+O(7,d).x*.17*W(7)+O(8,d).x*.1*W(8)+O(9,d).x*.05*W(9));
    float wall=smoothstep(.02,.2,v),q=wall*5.+O(7,d).x*.35,f=fract(q),tr=clamp((floor(q)+.9*smoothstep(.66,.97,f)+.1*f)/5.,0.,1.);
    float open=smoothstep(-.12,.2,mo2+mo*.5);wall=mix(wall*.35,mix(wall,tr,W(9)),open);
    h=land*1.3+wall*uP.y*.85+mm*uP.y*.8*clamp(b+.4,0.,2.);
    vec3 s=cross(n,g*2.4);float sl=length(s),fs=smoothstep(.04,1.,sl);s/=sl+1e-4;
    float edge=clamp(4.*wall*(1.-wall),0.,1.)*open+mm+.1;
    float e=0.,ea=.3;for(int k=7;k<13;k++){float ww=W(k);if(ww<=0.)break;e+=ww*ea*fs*(ero(k,d,s).x-.1);ea*=.58;}h+=e*edge*.8;
    float du=(1.-smoothstep(.04,.3,mix(wall,wall*2.5,1.-open)))*(1.-mm)*smoothstep(-.35,.05,O(6,dw+vec3(4.1,1.1,2.2)).x+.12);
    if(W(12)>0.){vec3 x=uFrac[12]+d*4096.;float ph=x.x+x.z+O(9,d).x*2.6+O(11,d).x*.55,t=fract(ph);
      float dn=t<.74?t/.74:(1.-t)/.26;dn=dn*dn*(3.-2.*dn);h+=du*dn*(.055+.05*O(10,d).x)*W(12);}
    h+=detail(12,d,.53)*mix(.09,.002,du);aux=du;
#elif TYPE==2                               // 冰封：冰脊與藍色裂隙
    h=land*.9+mm*uP.y*clamp(b*1.2+.45,0.,2.);
    float ck=0.,D=.62;for(int k=3;k<11;k++){float ww=W(k+1);if(ww<=0.)break;float q=abs(O(k,d+w*.05).x)*(1.+.6*abs(w.y));
      float wd=k<5?.035:.055,c0=smoothstep(wd,.0,q);h+=ww*D*(.45*smoothstep(wd*3.,wd,q)-1.25*c0);ck=max(ck,c0*ww*(k<9?1.:.6)*(k==3||k==6?1.:.7));D*=.55;}
    vec3 s=cross(n,g*mm*2.);float sl=length(s);float fs=smoothstep(.04,1.,sl);s/=sl+1e-4;
    float e=0.,ea=.4;for(int k=8;k<13;k++){float ww=W(k);if(ww<=0.)break;e+=ww*ea*fs*(ero(k,d,s).x-.1);ea*=.48;}h+=e*mm;
    h+=detail(11,d,.48)*(.02+.12*mm);aux=ck;
#else                                            // 熔岩
    h=land*1.4+mm*uP.y*clamp(b*1.2+.5,0.,2.);
    vec3 s=cross(n,g*mm*2.);float sl=length(s);float fs=smoothstep(.04,1.,sl);s/=sl+1e-4;
    float e=0.,ea=.45;for(int k=7;k<13;k++){float ww=W(k);if(ww<=0.)break;e+=ww*ea*fs*(ero(k,d,s).x-.1);ea*=.5;}h+=e*(mm+.12);
    float cr=1e3;for(int k=6;k<13;k++){if(W(k)<=0.)break;vec4 o=O(k,d+w*.01);cr=min(cr,abs(o.x)*exp2(float(k-6)*.55));}
    float ck=smoothstep(.06,.0,cr)*(1.-smoothstep(.2,.7,mm));h-=.045*ck;
    h+=detail(11,d,.52)*.09;
    float lake=smoothstep(.0,-.1,land)*(1.-mm);
    float pl=1e3;for(int k=9;k<17;k++){if(W(k)<=0.)break;vec4 o=O(k,d+w*.003);pl=min(pl,abs(o.x)*exp2(float(k-9)*.42));}
    float la=smoothstep(.03,-.05,h+.12)*lake;h=mix(h,-.17+.012*smoothstep(.0,.16,pl),la);
    aux=max(ck*(1.-la),la*(.2+.8*smoothstep(.10,.0,pl)));
#endif
#endif
  return h;}
`;
/* 每種星球各編譯一份，避免 Direct3D 編譯器展開用不到的分支 */
const P_heights = [0, 1, 2, 3, 4, 5].map(T => FULL('height' + T, `
#include height
layout(location=0) out vec4 o;
void main(){vec2 l=((gl_FragCoord.xy-1.5)/${GRID * 2}.-.5)*uSize;vec3 n,d=tileDiff(l,n);float a,h=heightAt(d,n,a);o=vec4(h,a,0,0);}`, '#define TYPE ' + T));
/* 第二趟：由高度差求法線，寫入快取陣列 */
const P_tnorm = FULL('tnorm', `
#include tileGeo
uniform sampler2D uH;uniform float uR,uSea;
layout(location=0) out float oH;layout(location=1) out vec4 oN;
vec3 P(ivec2 q,out float h){vec2 l=((vec2(q)-1.)/${GRID * 2}.-.5)*uSize;vec3 n,d=tileDiff(l,n);h=texelFetch(uH,q,0).x;return d*uR+n*h;}
void main(){ivec2 q=ivec2(gl_FragCoord.xy)+1;float h,t;
  vec3 dx=P(q+ivec2(1,0),t)-P(q-ivec2(1,0),t),dy=P(q+ivec2(0,1),t)-P(q-ivec2(0,1),t);
  vec3 N=normalize(cross(dx,dy)),n;vec2 l=((vec2(q)-1.)/${GRID * 2}.-.5)*uSize;tileDiff(l,n);
  vec3 T=normalize(uU-n*dot(uU,n)),B=cross(n,T);float z=max(dot(N,n),.02);
  vec4 s=texelFetch(uH,q,0);oH=s.x;oN=vec4(-dot(N,T)/z,-dot(N,B)/z,s.x,s.y);}`);

GLSL.tileVS = `
#include tileGeo
uniform mat4 uVP;uniform vec3 uC;uniform float uR,uSea;uniform ivec4 uL;uniform vec2 uMorph;uniform float uSkirt;
uniform highp sampler2DArray uHgt;
out vec3 vP,vN;out vec4 vT;out float vM,vW;
void main(){
  ivec2 g=ivec2(gl_VertexID%${GRID + 3},gl_VertexID/${GRID + 3}),c=clamp(g-1,0,${GRID});bool sk=any(notEqual(g-1,c));
  float h=texelFetch(uHgt,ivec3(c*2,uL.x),0).r;
  ivec2 pc=c+uL.zw*${GRID},a=pc&~1,b=a+(pc&1)*2;
  float hp=.25*(texelFetch(uHgt,ivec3(a,uL.y),0).r+texelFetch(uHgt,ivec3(b.x,a.y,uL.y),0).r+texelFetch(uHgt,ivec3(a.x,b.y,uL.y),0).r+texelFetch(uHgt,ivec3(b,uL.y),0).r);
  vec3 n,d=tileDiff((vec2(c)/${GRID}.-.5)*uSize,n);vec3 p=uC+d*uR;
  h=max(h,uSea);hp=max(hp,uSea);
  float m=clamp((length(p+n*h)-uMorph.x)/(uMorph.y-uMorph.x),0.,1.);
  p+=n*(mix(h,hp,m)-(sk?uSkirt:0.));
  vP=p;vN=n;vM=m;vT=vec4((vec2(c)*2.+.5)/${TN}.,(vec2(pc)+.5)/${TN}.);
  gl_Position=uVP*vec4(p,1.);vW=gl_Position.w;}
`;
GLSL.logz = `const float LOGC=1000.,LOGF=.02325581;float logz(float w){return log2(1.+max(w,0.)*LOGC)*LOGF;}`;
const P_shadow = new Program('shadow', GLSL.tileVS, `void main(){}`);

/* 地表材質與光照 */
GLSL.shadowFn = `
uniform highp sampler2DArrayShadow uSh;uniform mat4 uShM[3];uniform float uShOn;
float shadowAt(vec3 p,vec3 n,float dither){
  if(uShOn<.5)return 1.;
  for(int i=0;i<3;i++){vec3 q=(uShM[i]*vec4(p,1.)).xyz;vec2 e=abs(q.xy);float m=max(e.x,e.y);
    if(m<.94&&q.z<1.){vec3 s=q*.5+.5;float a=dither*6.283,r=0.;
      for(int k=0;k<5;k++){vec2 o=vec2(cos(a),sin(a))*(sqrt((float(k)+.5)/5.))*1.6/1024.;a+=2.39996;r+=texture(uSh,vec4(s.xy+o,float(i),s.z-(.0009+.0006*float(i))));}
      r*=.2;return i==2?mix(r,1.,smoothstep(.75,.94,m)):r;}}
  return 1.;}
`;
const P_terrain = new Program('terrain', GLSL.tileVS, `
#include noise
#include color
#include logz
#include atmo
#include skyview
#include shadowFn
in vec3 vP,vN;in vec4 vT;in float vM,vW;
layout(location=0) out vec4 oC;layout(location=1) out float oD;
uniform highp sampler2DArray uNt;uniform ivec4 uL;uniform vec3 uU;uniform int uType;uniform float uSea,uTime,uCiv,uFrame,uPix;
uniform sampler2D uDet;uniform vec4 uDo[4];uniform vec3 uSunC,uPalA,uPalB,uPalC,uAmb;uniform samplerCube uCov;uniform float uCovOn,uCovH;
uniform mat3 uCovM;uniform vec4 uRing;uniform vec3 uRingN;
vec4 det(int i,vec2 uv){return texture(uDet,uDo[i].xy+uv*uDo[i].z)*2.-1.;}
float ggx(vec3 n,vec3 h,float a){float c=max(dot(n,h),0.),d=c*c*(a*a-1.)+1.;return a*a/(3.14159*d*d);}
void main(){
  gl_FragDepth=logz(vW);
  vec3 n=normalize(vN),V=normalize(vP);float dist=length(vP);
  vec4 s=mix(texture(uNt,vec3(vT.xy,uL.x)),texture(uNt,vec3(vT.zw,uL.y)),vM);
  vec3 T=normalize(uU-n*dot(uU,n)),B=cross(n,T);float h=s.z,aux=s.w;
  vec2 uv=vT.xy-.5;float px=dist*uPix;                         // 每像素公里
  vec3 fd=1.-smoothstep(vec3(.25),vec3(1.),px*vec3(12.)/vec3(.0045,.043,.61));
  vec4 d0=det(0,uv)*fd.x,d1=det(1,uv)*fd.y,d2=det(2,uv)*fd.z;
  float d3=det(3,uv).r*(1.-smoothstep(.02,.25,px*.12));
  float grain=d0.r*.4+d1.r*.35+d2.r*.25+d3*.25;
  float hum=d3*.55+d2.r*.3+d1.r*.2;
  bool wet=uSea>-50.&&h<uSea+.0004;
  vec3 N,alb;vec3 emi=vec3(0);float rough=1.,spec=.0,water=0.;
  float lat=abs(n.y),slope=length(s.xy);
  float alt0=max(uAlt,0.);
  vec3 bump=vec3(d0.gb*.4+d1.gb*.6+d2.gb*.6,0.);
  float cov=0.;
  if(uCovOn>.5){vec3 q=uCovM*normalize(n+uSun*uCovH/uRg/max(dot(n,uSun),.12));cov=texture(uCov,q).r;cov=smoothstep(.18,.7,cov);}
  if(wet){
    // 海面：多尺度移動波紋；遠處以粗糙度取代
    float dep=(uSea-h);water=1.;
    float t=uTime;vec2 a=(texture(uDet,uDo[1].xy*1.+uv*uDo[1].z+vec2(t*.013,t*.007)).gb+texture(uDet,uDo[1].yx+uv.yx*uDo[1].z*1.37+vec2(-t*.011,t*.009)).gb-1.)*fd.y
      +(texture(uDet,uDo[0].xy+uv*uDo[0].z+vec2(t*.05,-t*.03)).gb+texture(uDet,uDo[0].yx+uv.yx*uDo[0].z*1.21-vec2(t*.04,t*.06)).gb-1.)*fd.x*.8
      +(texture(uDet,uDo[2].xy+uv*uDo[2].z+vec2(t*.0016,t*.001)).gb-.5)*2.*fd.z*.5;
    N=normalize(n-(T*a.x+B*a.y)*.16);
    float atten=1.-exp(-dep*55.);
    alb=mix(uPalC*2.4+vec3(.02,.05,.045),uPalC*mix(.55,.3,smoothstep(5.,300.,alt0)),max(atten,smoothstep(.4,2.5,px)));
    alb=mix(vec3(.3,.26,.18)*exp(-dep*vec3(420.,160.,130.)),alb,max(1.-exp(-dep*260.),smoothstep(.2,1.,px)));
    float fo=smoothstep(.0045,.0,dep+.0012*sin(t*.7+d2.r*9.+d1.r*3.))*smoothstep(-.1,.5,d1.r+d0.r*.8+.25)*fd.y;
    float ice=smoothstep(.80,.86,lat+hum*.05+texture(uDet,uDo[2].yx+uv*uDo[2].z*.13).r*.04-.02);
    alb=mix(alb,vec3(.8),clamp(fo,0.,1.)*.8);alb=mix(alb,vec3(.62,.72,.8),ice);water=1.-max(ice,clamp(fo,0.,1.)*.7);
    rough=mix(.06,.2,smoothstep(.0,.6,1.-fd.y));if(ice>.5)N=n;
  }else{
    vec3 g=T*(s.x+bump.x*.55)+B*(s.y+bump.y*.55);N=normalize(n-g);
    float st=slope+length(bump.xy)*.12;
    if(uType==0||uType==5){
      float hh=h-max(uSea,0.);
      float temp=1.24-lat*1.25-hh*.21+aux*.12+hum*.06;
      float moi=.5+aux*.8-abs(lat-.28)*.3+.12*hum,grove=moi+hum*.55;
      vec3 rock=mix(vec3(.13,.115,.105),vec3(.25,.225,.2),clamp(.5+grain*.9,0.,1.))*uPalB;
      rock*=.75+.5*fract(sin(floor(h*46.+hum*1.5)*12.9)*43758.5)*.35+.1;
      vec3 grass=mix(uType==5?vec3(.13,.1,.06)+uPalA*.9:vec3(.23,.175,.075),uPalA*1.15,smoothstep(.12,.5,moi));
      vec3 forest=uPalA*vec3(.42,.46,.42);
      vec3 veg=mix(grass,forest,smoothstep(.40,.56,grove)*smoothstep(.3,.5,temp));
      veg*=.8+.45*grain+.2*hum;
      veg=mix(vec3(.17,.155,.12)*(1.+grain*.4),veg,smoothstep(.08,.34,temp));
      vec3 sand=mix(vec3(.46,.37,.25),vec3(.36,.3,.21),grain*.5+.5);
      alb=mix(sand,veg,max(smoothstep(.006,.022,hh+hum*.007),smoothstep(.15,1.2,px)));
      alb=mix(alb,rock,smoothstep(.42,.72,st+hum*.14));
      float sn=smoothstep(.02,-.12,temp-.02+st*.13-grain*.05);
      alb=mix(alb,vec3(.82,.86,.92),sn*smoothstep(1.25,.75,st));spec=sn*.25;
    }else if(uType==1){
      float ly=sin(h*38.+hum*2.+d2.r)*.5+.5;
      vec3 rock=mix(uPalA,uPalB,ly*.75+grain*.25);vec3 sand=mix(uPalB,uPalC,.5+.4*hum);
      alb=mix(rock,sand,max(aux,smoothstep(.6,.2,st)*.8));alb*=.85+.35*grain;
      float rip=texture(uDet,uDo[0].xy+vec2(uv.x*.25,uv.y*2.5)*uDo[0].z).r-.5;N=normalize(N-B*rip*aux*.25*fd.x);
      alb=mix(alb,vec3(.8,.78,.76),smoothstep(.93,.97,lat+hum*.02));
    }else if(uType==2){
      alb=mix(vec3(.80,.83,.87),uPalA,smoothstep(.1,.9,aux)*.9);alb=mix(alb,uPalB,smoothstep(.55,.95,st)*.7);
      alb*=.9+.18*grain;spec=.55;rough=.35;
    }else if(uType==3){
      vec3 rk=mix(vec3(.022,.02,.02),uPalB,clamp(.35+.5*grain+h*.12,0.,1.));alb=rk;
      float a=aux+(hum*.16+grain*.1)*step(.02,aux);float cr=smoothstep(.35,1.,a);
      float pul=.8+.2*sin(uTime*.6+d2.r*6.+h*30.);
      emi=blackbody(mix(950.,2150.,cr*cr))*vec3(1.,.8,.7)*(smoothstep(.12,.45,a)*.07+cr*cr*cr*6.5)*pul*(1.-.55*smoothstep(-.1,.7,d1.r+d0.r*.5));
    }else{
      alb=mix(uPalA,uPalB,aux)*(.82+.35*grain);
      alb*=1.+.5*smoothstep(.35,.9,slope);
    }
  }
  float mu=dot(n,uSun);
  vec3 sunT=sunTrans(max(h-max(uSea,-50.)*step(-50.,uSea),0.),mu)*uSunC;
  float sh=shadowAt(vP+n*dist*.0004,N,ign(gl_FragCoord.xy+uFrame*5.588))*(1.-cov*.82);
  if(uRing.x>0.){float dn=dot(uSun,uRingN),t=-dot(n,uRingN)/dn;if(t>0.){float q=length(n+uSun*t);sh*=1.-.75*smoothstep(uRing.x,uRing.x+.05,q)*smoothstep(uRing.y,uRing.y-.05,q);}}
  // 高處遠觀時補回被 LOD 平滑掉的地形陰影
  float nl=clamp(dot(N,uSun),0.,1.)*smoothstep(-.02,.06,mu);
  vec3 amb=skyIrr(max(h,0.),mu)*uSunC*(1.5-cov*.45)+uAmb;amb+=sunT*max(mu,0.)*.07;
  float ao=clamp(.62+.38*dot(N,n)+hum*.1,.3,1.);
  vec3 col=alb/3.14159*(sunT*nl*sh+amb*ao*(.55+.45*dot(N,n)))+emi;
  if(water>0.){
    vec3 R=reflect(V,N);R+=n*max(0.,.02-dot(R,n));R=normalize(R);
    float f=.02+.98*pow(1.-clamp(dot(-V,N),0.,1.),5.);f*=mix(1.,.62,smoothstep(.0,.05,px*20.));
    vec3 sky=uAtmOn>.5?skyView(R)*uSunC:vec3(0);
    float far=smoothstep(30.,400.,alt0);sky=mix(sky,amb*.12,far);
    vec3 H=normalize(uSun-V);float rg=mix(rough,.19,far);
    vec3 sp=sunT*sh*min(ggx(N,H,rg*rg+.004),180.)*smoothstep(-.01,.05,dot(n,uSun))*.25;
    col=mix(col,sky,f*water)+sp*(.02+.98*pow(1.-clamp(dot(H,uSun),0.,1.),5.))*water*(1.+3.*f)*mix(1.,.45,far);
  }else if(spec>0.){vec3 H=normalize(uSun-V);col+=sunT*sh*nl*ggx(N,H,.3)*spec*.04;}
  // 夜面城市燈光
  if(uCiv>0.&&!wet){float nt=smoothstep(.05,-.12,mu);if(nt>0.){
    float c=smoothstep(-.05,.45,gn(n*7.+3.)+.7*gn(n*19.)+.28-h*.8-smoothstep(.5,.75,lat)*1.5),L=0.,fq=52.,am=1.;
    for(int o=0;o<3;o++){vec3 q=n*fq,b0=floor(q-.5);for(int k=0;k<8;k++){ivec3 ic=ivec3(b0)+ivec3(k&1,(k>>1)&1,k>>2);vec3 r=h33(ic+o*57);vec3 e=q-vec3(ic)-.25-r*.5;float m=pow(r.x*r.y,o==0?3.5:2.4);L+=am*m*(exp(-dot(e,e)*90.)*2.5+exp(-dot(e,e)*14.)*.28);}fq*=2.9;am*=.62;}
    emi=mix(vec3(1.,.5,.18),vec3(1.,.8,.55),clamp(L,0.,1.))*L*c*nt*1.7*smoothstep(.9,.3,slope)*smoothstep(3.,40.,alt0);col+=emi*uCiv;}}
  oC=vec4(min(col,vec3(6e4)),1.);oD=dist;}`);

/* 植被 / 岩石：沿用地塊高度圖在頂點著色器散佈 */
const P_scatter = new Program('scatter', `
#include hash
#include tileGeo
uniform mat4 uVP;uniform vec3 uC;uniform float uR,uSea,uTime,uFar,uBig;uniform ivec4 uL;uniform int uType,uSeedI;uniform sampler2D uDet;uniform vec4 uDo[4];
uniform highp sampler2DArray uHgt,uNt;
layout(location=0) in vec4 aP;
uniform vec3 uSunV;out vec3 vP,vN,vG;out float vW,vK,vH,vF;
void main(){
  vec3 r=h33(ivec3(gl_InstanceID,uSeedI,11)),q=h33(ivec3(gl_InstanceID,uSeedI,57));
  vec2 g=r.xy;vec2 tx=(g*${GRID * 2}.+.5)/${TN}.;vec4 s=textureLod(uNt,vec3(tx,uL.x),0.);
  vec2 fx=g*${GRID * 2}.;ivec2 i0=min(ivec2(fx),ivec2(${GRID * 2 - 1}));vec2 f=fx-vec2(i0);
  float h=mix(mix(texelFetch(uHgt,ivec3(i0,uL.x),0).r,texelFetch(uHgt,ivec3(i0+ivec2(1,0),uL.x),0).r,f.x),mix(texelFetch(uHgt,ivec3(i0+ivec2(0,1),uL.x),0).r,texelFetch(uHgt,ivec3(i0+1,uL.x),0).r,f.x),f.y);
  vec3 n,d=tileDiff((g-.5)*uSize,n);vec3 p=uC+d*uR+n*h;float dist=length(p),sl=length(s.xy);
  float keep=1.,sz;float hh=h-max(uSea,0.);
  if(uType==0||uType==5){
    float temp=1.24-abs(n.y)*1.25-hh*.21+s.w*.12,moi=.5+s.w*.8-abs(abs(n.y)-.28)*.3;
    float hum=(textureLod(uDet,uDo[3].xy+(g-.5)*uDo[3].z,1.).r*2.-1.)*.55+(textureLod(uDet,uDo[2].xy+(g-.5)*uDo[2].z,2.).r*2.-1.)*.3;
    keep=(.05+.95*smoothstep(.40,.55,moi+hum*.67+(q.z-.5)*.08))*smoothstep(.12,.3,temp)*smoothstep(.02,.03,hh)*smoothstep(.62,.45,sl);
    sz=mix(.007,.017,q.x*q.x)*smoothstep(0.,.5,keep+.3)*(uType==5?1.7:1.);
  }else{keep=.55*smoothstep(.9,.4,sl)*(uType==1?1.-s.w*.9:1.);sz=mix(.0006,.0055,pow(q.x,5.));}
  float fade=smoothstep(uFar,uFar*.72,dist);sz*=fade;if(q.y>keep||fade<=0.)sz=0.;
  vec3 T=normalize(uU-n*dot(uU,n)),B=cross(n,T);float a=r.z*6.283,ca=cos(a),sa=sin(a);
  vec3 l=aP.xyz;float wd=mix(.8,1.25,q.z);l.xz*=wd;
  if(uType!=0&&uType!=5){l*=.7+.6*h33(ivec3(gl_VertexID,gl_InstanceID&63,5));l.y-=.25;}
  else{l.xz*=.72+.56*h33(ivec3(gl_VertexID/3,gl_InstanceID&255,9)).x*step(.02,aP.w)+.0;l.xz+=l.y*l.y*.03*vec2(sin(uTime*1.3+r.x*40.),cos(uTime*1.1+r.y*40.));}
  vec3 ax=T*ca+B*sa,az=B*ca-T*sa;
  vec3 w=(ax*l.x+n*l.y+az*l.z)*sz;vP=p-n*sz*.06+w;vN=n;vF=smoothstep(-.03,.16,dot(normalize(n-T*s.x-B*s.y),uSunV));vG=normalize(ax*l.x+az*l.z+n*mix(.35,.9,aP.y));vK=q.z;vH=aP.w;
  gl_Position=sz>0.?uVP*vec4(vP,1.):vec4(2.,2.,2.,1.);vW=gl_Position.w;}`, `
#include hash
#include color
#include logz
#include atmo
#include shadowFn
in vec3 vP,vN,vG;in float vW,vK,vH,vF;layout(location=0) out vec4 oC;layout(location=1) out float oD;
uniform vec3 uSunC,uPalA,uPalB,uAmb;uniform int uType;uniform float uFrame;
void main(){gl_FragDepth=logz(vW);float mu=dot(vN,uSun);vec3 N=normalize(vG);
  if(uType!=0&&uType!=5)N=normalize(cross(dFdx(vP),dFdy(vP)));
  vec3 alb=uType==0||uType==5?mix(uPalA*vec3(.22,.34,.42),uPalA*vec3(.5,.56,.4),vK*.75+.2*vH)*(.28+.5*vH):mix(uPalB,uPalA,vK)*.8;
  float sh=shadowAt(vP+vN*.0015,N,ign(gl_FragCoord.xy+uFrame*5.588));
  float nl=uType==0||uType==5?clamp(dot(N,uSun)*.65+.35,0.,1.):clamp(dot(N,uSun),0.,1.);
  vec3 c=alb/3.14159*(sunTrans(.1,mu)*uSunC*nl*vF*sh+(skyIrr(.1,mu)*uSunC*1.5+uAmb)*(.35+.65*vH));
  oC=vec4(c,1.);oD=length(vP);}`);

/* 可平鋪細節紋理：r 高度, gb 斜率 */
const P_detail = FULL('detail', `
#include hash
out vec4 o;
float vn(vec2 p,int per,int sd){vec2 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);ivec2 a=ivec2(i);
  #define H(X,Y) h33(ivec3((a.x+X)%per,(a.y+Y)%per,sd)).x
  return mix(mix(H(0,0),H(1,0),f.x),mix(H(0,1),H(1,1),f.x),f.y);}
float F(vec2 u){float s=0.,a=.5;int p=5;u=fract(u);for(int i=0;i<7;i++){float v=vn(u*float(p),p,i);s+=a*(i%2==0?v:1.-abs(v*2.-1.));a*=.55;p*=2;}return s;}
void main(){float e=1./512.;float h=F(vUv),x=F(vUv+vec2(e,0))-F(vUv-vec2(e,0)),y=F(vUv+vec2(0,e))-F(vUv-vec2(0,e));
  o=vec4((h-.5)*1.6+.42,.5+x*7.,.5+y*7.,1.);}`);

class Tile {
  constructor(face, L, x, y, parent) {
    this.face = face; this.L = L; this.x = x; this.y = y; this.parent = parent; this.kids = null; this.layer = -1; this.used = 0;
    const s = this.size = 2 / 2 ** L, u = this.u = -1 + (x + .5) * s, v = this.v = -1 + (y + .5) * s, [F, U, W] = FACES[face];
    this.q0 = [F[0] + u * U[0] + v * W[0], F[1] + u * U[1] + v * W[1], F[2] + u * U[2] + v * W[2]];
    const a = V.len(this.q0); this.dir = V.norm(this.q0); this.S = s / a ** 1.5; this.E = s / a * .72; // 立方球投影後的實際邊長與半徑
  }
  children() { return this.kids || (this.kids = [0, 1, 2, 3].map(i => new Tile(this.face, this.L + 1, this.x * 2 + (i & 1), this.y * 2 + (i >> 1), this))); }
}

const Terrain = {
  LAYERS: 512, K: 1.9, kA: 1, budget: 9, frame: 0, SH: 1024,
  init() {
    this.LAYERS = Math.min(this.LAYERS, gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS));
    this.H = mkTex({ w: TN, d: this.LAYERS, kind: 'array', fmt: 'r32f', filter: 'nearest' });
    this.N = mkTex({ w: TN, d: this.LAYERS, kind: 'array', fmt: 'rgba16f' });
    this.tmp = mkFbo([mkTex({ w: TN + 2, fmt: 'rgba32f', filter: 'nearest' })]);
    this.fbos = []; this.slots = new Array(this.LAYERS).fill(null); this.free = [...Array(this.LAYERS).keys()].reverse();
    // 格網索引（含裙邊）
    const n = GRID + 3, idx = [];
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; (i + j) & 1 ? idx.push(a, b, c, b, d, c) : idx.push(a, b, d, a, d, c); }
    this.nIdx = idx.length; this.ibo = gl.createBuffer();
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    // 針葉樹與岩石的網格
    const cone = [], sides = 6, tri = (a, b, c) => cone.push(...a, ...b, ...c);
    for (const [y0, y1, r, k] of [[.12, .55, .27, .15], [.34, .78, .2, .5], [.58, 1.05, .125, .85]]) for (let i = 0; i < sides; i++) {
      const p = t => [Math.cos(t / sides * 6.2832) * r, y0, Math.sin(t / sides * 6.2832) * r, k]; tri(p(i + 1), p(i), [0, y1, 0, Math.min(1, k + .3)]);
    }
    for (let i = 0; i < 4; i++) { const p = (t, y) => [Math.cos(t * 1.5708) * .03, y, Math.sin(t * 1.5708) * .03, 0]; tri(p(i + 1, 0), p(i, 0), p(i, .25)); tri(p(i + 1, 0), p(i, .25), p(i + 1, .25)); }
    const rock = []; const g = (1 + Math.sqrt(5)) / 2, iv = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(v => V.mul(V.norm(v), .5));
    for (const f of [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]) for (const i of f) rock.push(...iv[i], .8);
    const mk = a => { const v = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); return { v, n: a.length / 4 }; };
    this.tree = mk(cone); this.rock = mk(rock); gl.bindVertexArray(GLX.vao);
    // 細節紋理
    this.det = mkTex({ w: 512, fmt: 'rgba8', wrap: 'repeat', mips: 'all' });
    if (GLX.aniso) { gl.bindTexture(gl.TEXTURE_2D, this.det.t); gl.texParameterf(gl.TEXTURE_2D, GLX.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
    mkFbo([this.det]).bind(); P_detail.use(); drawTri(); this.det.genMips();
    // 日照陰影
    this.sh = mkTex({ w: this.SH, d: 3, kind: 'array', fmt: 'depth', shadow: true });
    this.shF = [0, 1, 2].map(i => mkFbo([], { tex: this.sh, layer: i })); this.shC = [null, null, null];
    this.pbo = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, 16, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  },
  attach(body) { body.roots = FACES.map((_, i) => new Tile(i, 0, 0, 0, null)); const r = RNG(body.seed); body.octOff = Array.from({ length: NOCT }, () => [r() * 9e3, r() * 9e3, r() * 9e3].map(v => v - 4500)); body.ground = 0; body.maxL = Math.min(17, Math.round(Math.log2(2 * body.R / 128 / .0006))); },
  release(body) { for (let i = 0; i < this.slots.length; i++) if (this.slots[i] && this.slots[i].body === body) { this.slots[i].t.layer = -1; this.slots[i] = null; this.free.push(i); } body.roots = null; },
  alloc(tile, body) {
    let i;
    if (this.free.length) i = this.free.pop();
    else { let best = Infinity; i = -1; for (let k = 0; k < this.slots.length; k++) { const s = this.slots[k]; if (s && s.t.used < best && s.t.used < this.frame - 1) { best = s.t.used; i = k; } } if (i < 0) return -1; this.slots[i].t.layer = -1; }
    this.slots[i] = { t: tile, body }; return tile.layer = i;
  },
  generate(tile, body) {
    const layer = this.alloc(tile, body); if (layer < 0) return false;
    const [, U, W] = FACES[tile.face], cell = [], frac = [];
    for (let k = 0; k < NOCT; k++) { const f = 2 ** k; for (let c = 0; c < 3; c++) { const v = tile.dir[c] * f + body.octOff[k][c], i = Math.floor(v); cell.push(i); frac.push(v - i); } }
    const maxOct = Math.log2(128 / tile.size / 2.4);
    this.tmp.bind();
    P_heights[TYPE[body.type]].use({ uQ0: tile.q0, uU: U, uV: W, uSize: tile.size, uCell: cell, uFrac: frac, uMaxOct: maxOct, uP: body.shape, uR: body.R }); drawTri();
    if (!this.fbos[layer]) this.fbos[layer] = mkFbo([{ tex: this.H, layer }, { tex: this.N, layer }]);
    this.fbos[layer].bind();
    P_tnorm.use({ uQ0: tile.q0, uU: U, uV: W, uSize: tile.size, uH: this.tmp.colors[0], uR: body.R }); drawTri();
    return true;
  },
  /* 選擇要畫的地塊；cam: 行星座標系下的相機位置(km) */
  select(body, cam, frustum, quality) {
    const R = body.R, r = V.len(cam), up = V.mul(cam, 1 / r), alt = r - R, K = this.K * quality * this.kA * (body.kx = 1 + 1.3 * sstep(.08, .5, alt / R)), draw = [], all = [], want = [], scat = [], fr = this.frame;
    const hor = Math.acos(clamp(R / Math.max(r, R + .02), 0, 1)) + Math.acos(R / (R + 9));
    const g = body.ground, camLow = alt - g;
    const lv = body.lv = {}; const visit = t => { lv[t.L] = (lv[t.L] || 0) + 1;
      t.used = fr;
      const c0 = V.sub(V.mul(t.dir, R), cam), c = V.mad(c0, t.dir, g), half = t.E * R, ang = Math.acos(clamp(V.dot(t.dir, up), -1, 1));
      if (ang - t.size * .75 > hor && t.L > 0) return;
      const lc = V.len(c), d = Math.max(lc - half, Math.max(camLow, .0005) * .7);
      const inF = frustum(c, half + clamp(lc * .27, .05, 9));              // 高度未知，依距離放寬
      if (t.L < body.maxL && d < (inF ? K : K * .2) * t.S * R && d < 60 * R) {
        const ks = t.children(); let ok = true;
        for (const k of ks) if (k.layer < 0) { ok = false; want.push({ t: k, p: k.L * 1.5 + (inF ? 0 : 6) + d / (t.S * R) }); } else k.used = fr;
        if (ok) { if (t.S * R < 1.6 && t.S * R >= .8) scat.push({ t, c, c0, d }); for (const k of ks) visit(k); return; }
      }
      if (t.S * R < 1.6 && t.S * R >= .8) scat.push({ t, c, c0, d });
      const o = { t, c, c0, half, d }; all.push(o); if (inF) draw.push(o);
    };
    for (const t of body.roots) { if (t.layer < 0) want.push({ t, p: -9 }); }
    if (body.roots.every(t => t.layer >= 0)) body.roots.forEach(visit);
    draw.sort((a, b) => a.d - b.d);
    return { draw, all, want, scat };
  },
  produce(wants) { // 依優先順序生成
    wants.sort((a, b) => a.p - b.p); let n = 0; this.kA = Math.min(1, this.kA * 1.001); gl.bindVertexArray(GLX.vao);
    for (const w of wants) { if (n >= this.budget) break; if (w.t.layer < 0) { if (!this.generate(w.t, w.body)) { this.kA = Math.max(.5, this.kA * .985); break; } w.t.used = this.frame; n++; } }
    return n;
  },
  tileUniforms(p, body, o) {
    const t = o.t, [, U, W] = FACES[t.face], par = t.parent && t.parent.layer >= 0 ? t.parent : null, S = t.size * body.R, K = this.K * this.q * this.kA * (body.kx || 1);
    p.set({ uQ0: t.q0, uU: U, uV: W, uSize: t.size, uC: o.c0, uL: par ? [t.layer, par.layer, t.x & 1, t.y & 1] : [t.layer, t.layer, 0, 0],
      uMorph: par ? [K * par.S * body.R * .62, K * par.S * body.R * .96] : [1e12, 2e12], uSkirt: S * .03 });
    if (p.u.uDo) { const pr = [.0045, .043, .61, 7.7], a = []; for (let i = 0; i < 4; i++) a.push(fract(t.u * body.R / pr[i]), fract(t.v * body.R / pr[i]), S / pr[i], 0); p.set({ uDo: a }); }
  },
  /* 以太陽視角畫三層陰影圖，每幀輪流更新一層 */
  shadows(body, cam, sel, sun, alt, camQ, fov) {
    this.shOn = alt < 160 && V.dot(sun, V.norm(cam)) > -.12; if (!this.shOn) return;
    const base = Math.max(.35, 2 ** Math.round(Math.log2(Math.max(alt, .02) * 2.2))), ext = [base, base * 7, base * 48];
    const x = V.ortho(sun), y = V.cross(sun, x), f = Q.rot(camQ, [0, 0, -1]); gl.bindVertexArray(this.vao);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    for (let i = 0; i < 3; i++) {
      const old = this.shC[i], stale = !old || old.e !== ext[i] || old.body !== body || V.dot(old.sun, sun) < .9999999 - i * 2e-7;
      if (!(stale || (this.frame + i) % (i === 0 ? 1 : i === 1 ? 2 : 4) === 0)) continue;
      const e = ext[i], ctr = V.mad(cam, f, e * .55), dep = Math.max(e * 2.5, 14);
      const c = { e, body, sun, ctr, x, y, dep }; this.shC[i] = c;
      const rel = V.sub(cam, ctr);
      const vp = this.shMat(c, rel);
      this.shF[i].bind(); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
      P_shadow.use({ uVP: vp, uHgt: this.H, uR: body.R, uSea: body.sea ? 0 : -99 });
      for (const o of sel.all) {
        const rc = V.sub(V.add(o.c, cam), ctr), px = V.dot(rc, x), py = V.dot(rc, y); if (Math.abs(px) > e + o.half + 4 || Math.abs(py) > e + o.half + 4) continue;
        this.tileUniforms(P_shadow, body, o); gl.drawElements(gl.TRIANGLES, this.nIdx, gl.UNSIGNED_SHORT, 0);
      }
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
  },
  shMat(c, rel) { // 相機相對座標 → 光源裁切空間
    const { e, x, y, sun, dep } = c, row = (a, s) => [a[0] * s, a[1] * s, a[2] * s, V.dot(a, rel) * s], X = row(x, 1 / e), Y = row(y, 1 / e), Z = row(sun, -1 / dep);
    return [X[0], Y[0], Z[0], 0, X[1], Y[1], Z[1], 0, X[2], Y[2], Z[2], 0, X[3], Y[3], Z[3], 1];
  },
  shadowU(cam) { const m = []; for (const c of this.shC) m.push(...(c && this.shOn ? this.shMat(c, V.sub(cam, c.ctr)) : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 9, 9, 9, 1])); return { uSh: this.sh, uShM: m, uShOn: this.shOn ? 1 : 0 }; },
  draw(body, sel, common, scatterOn) {
    gl.bindVertexArray(this.vao); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
    P_terrain.use(common); P_terrain.set({ uHgt: this.H, uNt: this.N, uDet: this.det, uR: body.R, uSea: body.sea ? 0 : -99, uType: TYPE[body.type] });
    for (const o of sel.draw) { this.tileUniforms(P_terrain, body, o); gl.drawElements(gl.TRIANGLES, this.nIdx, gl.UNSIGNED_SHORT, 0); }
    if (scatterOn && sel.scat.length) {
      const veg = body.type === 'terra' || body.type === 'exo', m = veg ? this.tree : this.rock, far = veg ? 5.5 : 1.8;
      gl.bindVertexArray(m.v); gl.disable(gl.CULL_FACE);
      P_scatter.use(common); P_scatter.set({ uSunV: common.uSun, uDet: this.det, uHgt: this.H, uNt: this.N, uR: body.R, uSea: body.sea ? 0 : -99, uType: TYPE[body.type], uFar: far });
      for (const o of sel.scat) if (o.d < far && o.t.layer >= 0) { this.tileUniforms(P_scatter, body, o); P_scatter.set({ uSeedI: (o.t.x * 7919 + o.t.y * 104729 + o.t.face) & 0xffffff }); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, Math.round((veg ? 8000 : 2600) * this.dens * (o.d < 1.4 ? 1 : .55))); }
    }
    gl.disable(gl.CULL_FACE); gl.bindVertexArray(GLX.vao);
  },
  dens: 1, q: 1,
  /* 非同步讀回地面高度（正下方 / 前方），不阻塞 GPU */
probe(body, cam, ahead) {
  if (this.fence) {
    const s = gl.clientWaitSync(this.fence, 0, 0); if (s === gl.TIMEOUT_EXPIRED) return;
    gl.deleteSync(this.fence); this.fence = null; const a = new Float32Array(1); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, a); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    if (this.pBody === body && isFinite(a[0])) { const h = body.sea ? Math.max(a[0], 0) : a[0]; if (this.pAhead) body.groundA = h; else body.ground = h; }
  }
  const [t, u, v] = this.locate(body, V.norm(cam)); if (!t) return;
  const fb = this.rfb || (this.rfb = gl.createFramebuffer()); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.H.t, 0, t.layer); gl.readBuffer(gl.COLOR_ATTACHMENT0);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo); gl.readPixels(Math.round(u * 128), Math.round(v * 128), 1, 1, gl.RED, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); this.pBody = body; this.pAhead = ahead;
},
  locate(body, n) {
    let f = 0, m = -9; FACES.forEach(([F], i) => { const d = V.dot(F, n); if (d > m) { m = d; f = i; } });
    const [, U, W] = FACES[f], u = V.dot(n, U) / m, v = V.dot(n, W) / m; let t = body.roots && body.roots[f]; if (!t || t.layer < 0) return [];
    let fu = (u + 1) / 2, fv = (v + 1) / 2;
    while (t.kids) { const a = fu >= .5 ? 1 : 0, b = fv >= .5 ? 1 : 0, k = t.kids[a + b * 2]; if (k.layer < 0) break; t = k; fu = fu * 2 - a; fv = fv * 2 - b; }
    return [t, clamp(fu, 0, 1), clamp(fv, 0, 1)];
  },
  /* 即時生成某方向上第 L 層的地塊並讀回，供精選落點 */
  patch(body, n, L) {
    let f = 0, m = -9; FACES.forEach(([F], i) => { const d = V.dot(F, n); if (d > m) { m = d; f = i; } }); const [, U, W] = FACES[f]; let fu = (V.dot(n, U) / m + 1) / 2, fv = (V.dot(n, W) / m + 1) / 2, t = body.roots[f];
    gl.bindVertexArray(GLX.vao); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    for (let i = 0; i < L; i++) { const a = fu >= .5 ? 1 : 0, b = fv >= .5 ? 1 : 0; t = t.children()[a + b * 2]; fu = fu * 2 - a; fv = fv * 2 - b; if (t.layer < 0) this.generate(t, body); t.used = this.frame; }
    return t.layer < 0 ? null : { t, h: this.readTile(t) };
  },
  /* 同步讀整塊高度圖（僅於抵達前挑選景點時使用） */
  readTile(t) { const a = new Float32Array(TN * TN), fb = this.rfb || (this.rfb = gl.createFramebuffer()); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.H.t, 0, t.layer); gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, TN, TN, gl.RED, gl.FLOAT, a); return a; }
};
