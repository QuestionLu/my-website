'use strict';
/* ═════════ 渲染引擎 ═════════ 延遲著色 + 探針全域光照 + SSR + SSAO + 體積光 + TAA */
const DYN_W = 1020, DYN_PER = 204, DYN_ROWS = 80, MAXDYN = DYN_PER * DYN_ROWS;
GLSL.hash = `
uvec3 pcg3(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 h33(ivec3 p){return vec3(pcg3(uvec3(p)))*(1./4294967295.);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
`;
GLSL.vin = `
layout(location=0) in vec3 aP;layout(location=1) in vec4 aN;layout(location=2) in vec2 aT;layout(location=3) in uvec4 aM;layout(location=4) in uint aS;
#ifdef DYN
uniform sampler2D uDyn;uniform int uBase;
vec4 dt(int i,int k){return texelFetch(uDyn,ivec2((i%${DYN_PER})*5+k,i/${DYN_PER}),0);}
vec3 qr(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
#endif
`;
const VS_GEO = `
#include vin
uniform mat4 uVP,uVPn,uVPp;
out vec3 vP,vO,vN;out vec2 vT;flat out uvec4 vM;flat out vec4 vA;out vec2 vB;out vec4 vCu,vPr;
void main(){vM=aM;vB=vec2(float(aM.z)/255.,aN.w);vT=aT;vO=aP;vec3 w,pw;
#ifdef DYN
  int i=uBase+int(aS);vec4 a=dt(i,0),q=dt(i,1),b=dt(i,2),r=dt(i,3);vA=dt(i,4);w=qr(q,aP*a.w)+a.xyz;pw=qr(r,aP*b.w)+b.xyz;vN=qr(q,aN.xyz);
#else
  w=aP;pw=aP;vN=aN.xyz;vA=vec4(0);
#endif
  vP=w;gl_Position=uVP*vec4(w,1.);vCu=uVPn*vec4(w,1.);vPr=uVPp*vec4(pw,1.);}`;
const VS_DEPTH = `
#include vin
uniform mat4 uVP;void main(){vec3 w=aP;
#ifdef DYN
  int i=uBase+int(aS);vec4 a=dt(i,0);w=qr(dt(i,1),aP*a.w)+a.xyz;
#endif
  gl_Position=uVP*vec4(w,1.);}`;
/* ── 材質 ── */
GLSL.mats = `
float seg(vec2 p,vec2 a,vec2 b,float w0,float w1){vec2 d=b-a;float t=clamp(dot(p-a,d)/dot(d,d),0.,1.);return length(p-a-d*t)-mix(w0,w1,t);}
float ink(float d){float w=fwidth(d)+2e-4;return smoothstep(w,-w,d);}

uniform sampler2D uNz;uniform sampler2DArray uPat;uniform vec3 uPal[10];uniform float uWet,uGT;
struct Sf{vec3 alb,emi,n;float ro,me;};
vec4 nz(vec2 u){return texture(uNz,u);}
vec4 nz3(vec3 p,vec3 n){vec3 a=abs(n);return a.y>a.x&&a.y>a.z?nz(p.xz):a.x>a.z?nz(p.zy):nz(p.xy);}
float edge(vec2 f,float w){vec2 a=min(f,1.-f);vec2 fw=fwidth(f)+1e-5;vec2 e=smoothstep(vec2(w)+fw,vec2(w)-fw*.2,a);return max(e.x,e.y);}
vec3 bump(vec3 n,vec3 p,float h){vec3 dx=dFdx(p),dy=dFdy(p);float a=dFdx(h),b=dFdy(h);vec3 r1=cross(dy,n),r2=cross(n,dx);float d=dot(dx,r1);return normalize(abs(d)*n-sign(d)*(a*r1+b*r2));}
/* 青花：依部位(a)選紋樣，pat 圖層 0 纏枝花 1 回紋 2 蓮瓣 3 海水雲紋 4 開片 */
float band(float v,float a,float b){return smoothstep(a-.001,a+.001,v)*smoothstep(b+.001,b-.001,v);}
float cobalt(vec2 t,int part){
  float u=t.x,v=t.y,k=0.;
  #define PT(L,U,V) texture(uPat,vec3(U,V,float(L))).r
  if(part==0){k=max(band(v,-.012,.004)*.9,band(v,.010,.013));} // 頸紋；五官與頭髮見 face()
  else if(part==1){ // 胸
    k=PT(0,u*2.,v*5.2)*band(v,.055,.245);k=max(k,PT(2,u*9.,(v-.0)*20.)*band(v,.0,.05));k=max(k,PT(1,u*14.,(v-.25)*28.)*band(v,.25,.286));k=max(k,band(v,.0505,.054)+band(v,.2465,.2495)+band(v,.287,.29));
  }else if(part==2){ // 腰
    k=PT(3,u*4.,v*9.)*band(v,-.03,.03)+PT(1,u*12.,v*24.)*band(v,.055,.095);k=max(k,band(v,.032,.035)+band(v,.05,.053));
  }else if(part==3){ // 骨盆與裙
    k=PT(3,u*5.,(v+.15)*7.5)*band(v,-.15,-.045);k=max(k,PT(1,u*18.,v*26.)*band(v,-.04,-.005));k=max(k,band(v,-.156,-.152)+band(v,-.044,-.041)+band(v,-.003,.0));
  }else if(part==4){ // 上臂
    k=PT(2,u*7.,-v*15.)*band(v,-.075,.03);k=max(k,PT(0,u*1.,v*4.6)*band(v,-.2,-.09));k=max(k,PT(1,u*6.,v*30.)*band(v,-.245,-.212));k=max(k,band(v,-.081,-.078)+band(v,-.207,-.204)+band(v,-.251,-.248));
  }else if(part==5){ // 前臂
    k=PT(0,u*1.,v*4.9+.3)*band(v,-.165,-.045);k=max(k,PT(1,u*5.,v*30.)*band(v,-.215,-.182));k=max(k,band(v,-.176,-.172)+band(v,-.223,-.219)+band(v,-.04,-.036));
  }else if(part==7){ // 大腿
    k=PT(0,u*2.,v*4.4+.5)*band(v,-.33,-.12);k=max(k,PT(3,u*4.,v*9.)*band(v,-.40,-.345));k=max(k,band(v,-.339,-.335)+band(v,-.408,-.404)+band(v,-.115,-.111));
  }else if(part==8){ // 小腿
    k=PT(2,u*6.,(-v-.03)*13.)*band(v,-.11,-.035);k=max(k,PT(0,u*1.,v*4.)*band(v,-.31,-.13));k=max(k,PT(1,u*6.,v*30.)*band(v,-.365,-.33));k=max(k,band(v,-.119,-.115)+band(v,-.321,-.317)+band(v,-.374,-.37));
  }else if(part==9)k=PT(3,t.x*3.,t.y*8.)*.8;
  else if(part>=20&&part<40){ // 器皿：part-20 為型號，v 為公尺
    float s=float(part-20);k=PT(0,u*2.,v*4.+s*.37)*band(v,.1,.21);k=max(k,PT(2,u*8.,v*13.)*band(v,.012,.085));k=max(k,PT(1,u*12.,v*24.)*band(v,.222,.26));k=max(k,band(v,.09,.094)+band(v,.214,.218));
  }
  return clamp(k,0.,1.);}
vec3 glaze(vec2 t,int part,int style,vec3 o,out float ro,inout float me,inout vec3 emi){
  vec4 g=texture(uNz,t*vec2(3.,5.)+.1);ro=.07+.05*g.r;float k=cobalt(t,part);vec3 b;
  if(style==0){b=mix(vec3(.66,.71,.735),vec3(.74,.765,.76),g.g);k*=.72+.5*g.b;b=mix(b,mix(vec3(.13,.25,.62),vec3(.012,.035,.21),clamp(k*1.25-.25,0.,1.)),smoothstep(.05,.55,k));}
  else if(style==1){b=mix(vec3(.34,.56,.47),vec3(.47,.66,.55),g.g);b*=1.-.42*k;float c=texture(uPat,vec3(t*vec2(2.,6.),4.)).r;b=mix(b,vec3(.12,.18,.13),c*.55);}       // 青瓷：刻花積釉與開片
  else if(style==2){b=mix(vec3(.012,.012,.016),vec3(.05,.03,.02),pow(g.g,3.));float sp=smoothstep(.62,.8,texture(uNz,t*vec2(9.,14.)).b);b=mix(b,vec3(.35,.24,.12),sp*.5);ro=.05+.05*g.r;}   // 天目黑釉
  else if(style==3){b=mix(vec3(.30,.16,.52),vec3(.20,.42,.66),smoothstep(.3,.7,g.g+.25*sin(t.y*22.+g.r*5.)));b=mix(b,vec3(.62,.70,.84),smoothstep(.6,.85,g.b)*.6);}                      // 鈞窯窯變
  else if(style==5){b=mix(vec3(.30,.475,.50),vec3(.415,.585,.60),g.g);b*=1.-.16*k;ro=.16+.07*g.r;float c=texture(uPat,vec3(t*vec2(2.,6.),4.)).r,c2=texture(uPat,vec3(t*vec2(4.6,13.)+.3,4.)).r;b=mix(b,vec3(.34,.25,.15),c*.62+c2*.22);}   // 汝窯天青
  else if(style==6){b=mix(vec3(.20,.006,.010),vec3(.40,.020,.022),smoothstep(.25,.8,g.g));b=mix(b,vec3(.55,.36,.30),smoothstep(.70,.92,g.b)*.35);ro=.05+.04*g.r;}                                                       // 霽紅
  else if(style==7){b=mix(vec3(.004,.005,.012),vec3(.010,.014,.045),g.g);ro=.045;vec2 q=t*vec2(5.,15.);vec2 c0=floor(q);float md=9.;float id=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 c=c0+vec2(i,j);vec3 h=h33(ivec3(c,17));if(h.z<.45)continue;vec2 d=q-c-h.xy;float l=length(d)/(.16+.42*(h.z-.45));if(l<md){md=l;id=h.z;}}
    float rg=smoothstep(.55,.85,md)*smoothstep(1.35,.95,md);vec3 ir=.5+.5*cos(6.2832*(vec3(.62,.42,.22)+id*.35+md*.45));b+=ir*vec3(.06,.14,.38)*rg;emi+=ir*vec3(.015,.05,.17)*rg*.5;b=mix(b,vec3(.22,.24,.27),smoothstep(.42,.2,md)*.5);b+=vec3(.010,.022,.075)*smoothstep(3.6,1.2,md);}                                                                                              // 曜變天目
  else if(style==8){b=mix(vec3(.60,.36,.045),vec3(.74,.50,.10),g.g);float f=smoothstep(.12,.5,k);vec3 e=g.b<.42?vec3(.42,.03,.07):g.b<.58?vec3(.03,.22,.12):vec3(.05,.10,.38);b=mix(b,e,f);ro=.08+.06*g.r;}                  // 黃地琺瑯彩
  else if(style==9){b=mix(vec3(.16,.055,.03),vec3(.26,.09,.045),g.g);float bd=band(t.y,.055,.175);vec2 q=vec2(fract(t.x*3.)-.5,(t.y-.115)*5.2);float dm=ink(abs(q.x)*1.7+abs(q.y)*1.6-.42);b=mix(b,vec3(.50,.035,.02),bd*.9);b=mix(b,vec3(.92,.62,.16),dm*bd);b=mix(b,vec3(.02),ink(abs(abs(q.x)*1.7+abs(q.y)*1.6-.30)-.03)*bd);b=mix(b,vec3(.03,.02,.02),band(t.y,.045,.055)+band(t.y,.175,.185));ro=.35+.2*g.r;}  // 火藥罈
  else if(style==10){b=mix(vec3(1.,.66,.22),vec3(1.,.78,.36),g.g);me=1.;ro=.14+.26*k+.08*g.r;b*=1.-.35*k;}                                                                                                       // 金身
  else if(style==13){b=mix(vec3(.105,.11,.12),vec3(.215,.225,.24),g.g);b*=1.-.5*k;float rs=smoothstep(.60,.86,g.b);b=mix(b,vec3(.17,.065,.025),rs*.6);me=1.-rs*.6;ro=.36+.24*g.r+rs*.25;} // 鐵胎
  else if(style==14){b=mix(vec3(.56,.34,.13),vec3(.74,.47,.20),g.g);float pt=smoothstep(.42,.74,g.b);b=mix(b,vec3(.10,.31,.25),pt*.72);b*=1.-.42*k;me=1.-pt*.8;ro=.28+.25*g.r+pt*.25;} // 青銅
  else if(style==11||style==12){b=style==11?mix(vec3(.010,.010,.013),vec3(.022,.020,.022),g.g):mix(vec3(.006,.022,.16),vec3(.014,.05,.27),g.g);float f=smoothstep(.12,.45,k);b=mix(b,vec3(1.,.70,.27),f);me=f;ro=mix(ro,.24,f);}   // 墨地／霽藍描金
  else {b=vec3(.50,.49,.455);b=mix(b,vec3(.36,.37,.33),texture(uPat,vec3(t*vec2(2.,5.),4.)).r*.35);}                                                                          // 白瓷（玩家）
  return b;}
// 頭部彩繪：髮際黑釉、眉、睫、唇與額間花鈿
void face(vec2 t,int st,inout vec3 b,inout float ro,inout float me,vec4 g){
  float a=abs(fract(t.x-.25+.5)-.5)*6.2831853,s=sign(fract(t.x-.25+.5)-.5),y=t.y;vec2 p=vec2(a*.079,y);
  float hl=y-(.2055-.02*a*a*(1.-smoothstep(.5,1.,a)*.2)-.075*smoothstep(.55,1.15,a)-.045*smoothstep(1.5,2.4,a));hl=min(hl,y-.0);float hair=ink(-hl);
  bool dk=st==2||st==6||st==7||st>=10;vec3 ic=st==0?vec3(.015,.04,.24):st==1||st==5?vec3(.05,.11,.08):dk?vec3(.62,.42,.16):vec3(.05,.03,.10);
  float k=ink(seg(p,vec2(.011,.1395),vec2(.036,.1485),.0021,.0019))+ink(seg(p,vec2(.036,.1485),vec2(.055,.140),.0019,.0003));k+=ink(seg(p,vec2(.014,.1165),vec2(.034,.1145),.0006,.0013))+ink(seg(p,vec2(.034,.1145),vec2(.056,.1235),.0014,.0003));
  float f=1.;for(int i=0;i<3;i++){float q=float(i)*.9;vec2 r=p-vec2(0.,.163);r=vec2(r.x*cos(q)-r.y*sin(q),r.x*sin(q)+r.y*cos(q));f=min(f,length(vec2(r.x*2.3,r.y-.007))-.0062);}k+=ink(f);
  float lip=ink(length(vec2(p.x*.62,(y-.0705)*1.5))-.0095+.0025*smoothstep(.006,.0,p.x)*step(.0705,y));float fr=smoothstep(1.4,1.1,a);
  b=mix(b,ic,clamp(k,0.,1.)*fr);b=mix(b,dk?vec3(.62,.42,.16):vec3(.46,.045,.03),lip*fr*(st==4||st==10?.0:1.));b=mix(b,vec3(.012,.012,.016),hair);ro=mix(ro,.09+.08*g.r,hair);
  float gd=band(y,.2495,.2645);b=mix(b,vec3(1.,.70,.27),gd);me=gd;ro=mix(ro,.2,gd);}
Sf surf(uvec4 M,vec3 P,vec3 N,vec2 T,vec3 O,vec2 B,vec4 A,float dist){
  Sf s;s.n=N;s.emi=vec3(0);s.me=0.;s.ro=.7;int m=int(M.x),a=int(M.y);vec3 pal=uPal[min(a,9)];s.alb=pal;
  float fade=smoothstep(26.,6.,dist);
  if(m==0){vec4 g=nz3(P*.23,N),h=nz3(P*1.7,N);s.alb*=.86+.2*g.r+.1*(h.g-.5);s.alb*=mix(.78,1.,smoothstep(.0,.55,P.y+g.b*.25));s.ro=.82;s.n=bump(N,P,(h.g*.0007+g.r*.0016)*fade);}
  else if(m==1){vec4 g=nz3(P*.7,N),h=nz3(P*vec3(.5,3.,.5)*2.,N);s.alb*=.92+.16*g.r;s.ro=.13+.16*g.g*g.g+.06*h.r;s.n=bump(N,P,g.b*.0006*fade);}
  else if(m==2){vec2 w=vec2(T.x*.35,T.y*5.);if(abs(N.y)>.5)w=T.yx*vec2(.35,5.);vec4 g=nz(w),h=nz(w*vec2(3.,4.)+.3);float r=g.r*.6+h.g*.4;s.alb*=.62+.75*r;s.ro=.38+.25*h.r;s.n=bump(N,P,r*.0012*fade);if(B.y>.5){s.alb=mix(vec3(.50,.31,.15),vec3(.66,.46,.26),nz(vec2(O.x*7.,O.y*60.)+O.z*9.).r);s.ro=.92;}}
  else if(m==3){vec2 c=P.xz/vec2(.9);float row=floor(c.y);c.x+=.5*mod(row,2.);vec2 f=fract(c),id=floor(c);float e=edge(f,.006);vec3 h=h33(ivec3(id,3));vec4 g=nz(P.xz*.31+h.xy),q=nz(P.xz*1.3);
    s.alb*=.82+.28*h.x+.2*(g.r-.5);s.ro=clamp(.10+.20*g.g*g.g+.12*q.r*h.y+.1*smoothstep(.55,.8,g.b),.05,1.);s.alb=mix(s.alb,s.alb*.25,e);s.ro=mix(s.ro,.8,e);s.n=bump(normalize(N+vec3(h.x-.5,0.,h.y-.5)*.006),P,(-e*.002+q.g*.0002)*fade);}
  else if(m==4){vec4 g=nz3((A==vec4(0)?P:O)*3.,N);float pt=smoothstep(.5,.75,g.r);s.alb=mix(vec3(.30,.20,.10),vec3(.10,.26,.21),pt*.8);s.me=1.-pt*.8;s.ro=.32+.3*g.g+pt*.3;}
  else if(m==5){vec4 g=nz3((A==vec4(0)?P:O)*4.,N);s.alb=vec3(1.,.70,.27);s.me=1.;s.ro=.16+.2*g.r;s.n=bump(N,P,g.g*.0004*fade);}
  else if(m==6){vec4 g=nz(T*vec2(2.,3.));float rib=smoothstep(.06,.0,abs(fract(T.y*14.)-.5)*.2);s.alb=pal*.6;s.emi=pal*(2.6+1.2*g.r)*(1.-.35*rib)*(1.-min(A.y,1.));s.ro=.8;}
  else if(m==7){int st=int(A.x+.5);float ro;s.alb=glaze(T,a,st,O,ro,s.me,s.emi);if(a==0)face(T,st,s.alb,ro,s.me,nz(T*vec2(4.,9.)));s.ro=ro;
    // 裂紋與金線：B.x 為到最近裂縫的距離
    float d=B.x*.04;float h=float(M.w)/255.;
    if(A.y>0.&&M.w>0u){float on=step(h,A.y);float w=.0011+.0006*h;float g=smoothstep(w+.0006,w-.0002,d)*on;if(g>0.){s.alb=mix(s.alb,vec3(1.,.68,.24),g);s.me=mix(s.me,1.,g);s.ro=mix(s.ro,.18,g);s.n=bump(N,P,smoothstep(w+.001,0.,d)*.0011);}}
    if(A.z>0.){float g=smoothstep(.0045*A.z+.0006,.0,d);s.emi+=vec3(1.,.55,.16)*g*A.z*26.;}                                     // 擊中瞬間裂縫透光
    }
  else if(m==8){vec4 g=nz3(O*9.,N);s.alb=mix(vec3(.66,.56,.46),vec3(.80,.72,.62),g.r);if(int(A.x+.5)==2)s.alb*=.35;s.ro=.9;if(A.y>0.&&B.y>.5&&M.z<9u&&float(M.w)/255.<=A.y){s.alb=vec3(1.,.68,.24);s.me=1.;s.ro=.25;}s.emi+=vec3(1.,.55,.16)*A.z*3.*step(float(M.z),8.);}
  else if(m==10){vec4 g=nz(T*vec2(9.,9.));s.alb*=.8+.3*g.r;s.ro=.95;s.n=bump(N,P,(sin(T.x*900.)*sin(T.y*900.))*.0002*smoothstep(4.,1.,dist));}
  else if(m==11){vec4 g=nz3(P*.6,N),h=nz3(P*2.9,N);s.alb*=.7+.5*g.r*h.g+.2*h.r;s.ro=.62+.25*h.b;s.n=bump(N,P,(h.r*.004+g.b*.008)*fade);}
  else if(m==12){s.emi=pal*9.;s.alb=vec3(.8);}
  else if(m==13){vec4 g=nz3(P*1.1,N);s.alb*=.6+.6*g.r;s.ro=.3+.35*g.g;s.n=bump(N,P,g.b*.002*fade);if(uWet<0.){float k=smoothstep(.45,.8,N.y+.35*(nz(P.xz*.7).r-.5));s.alb=mix(s.alb,vec3(.80,.83,.88),k);s.ro=mix(s.ro,.9,k);}}
  else if(m==14){vec4 g=nz3(O*2.,N);s.alb=vec3(.014,.014,.018);s.ro=.10+.1*g.r;}
  else if(m==15){s.ro=.6;s.alb*=.7+.5*nz(T).r;}
  else if(m==16){vec4 c=texture(uPat,vec3(T,5.+float(a)));s.alb=c.rgb;s.ro=.85;}
  else if(m==17){vec4 g=nz(vec2(O.y*3.,O.x*40.));float ham=smoothstep(.0,.004,T.x-.012-.004*sin(O.y*60.+g.r*4.)-.002*sin(O.y*131.));s.alb=mix(vec3(.80,.82,.85),vec3(.42,.44,.48),ham);s.me=1.;s.ro=mix(.22,.10,ham)+.05*g.r;}
  else if(m==18){vec4 g=nz3((A==vec4(0)?P:O)*6.,N);s.alb=vec3(.12,.115,.12)*(.8+.4*g.r);s.me=1.;s.ro=.30+.22*g.g;}
  else if(m==19){vec2 c=P.xz/vec2(.62,.42);float row=floor(c.y);c.x+=.37*mod(row,3.);vec2 f=fract(c);vec3 h=h33(ivec3(floor(c),9));vec4 g=nz(P.xz*.13),q=nz(P.xz*.9+h.xy);float e=edge(f,.035);
    s.alb*=.6+.5*h.x+.4*(q.r-.5);s.ro=.55+.3*q.g;float hgt=(1.-e)*.012+q.r*.006;s.n=bump(N,P,hgt*fade);float wt=max(uWet,0.);float pud=smoothstep(.47,.62,g.r+.12*g.g-(1.-e)*.03)*wt;s.ro=mix(mix(s.ro,s.ro*.45,wt),.035,pud);s.alb*=mix(1.,.55,wt*(.5+.5*pud));s.n=normalize(mix(s.n,N,pud));}
  else if(m==21){vec2 q=P.xz;float t=uGT;vec4 a1=nz(q*.035+vec2(t*.010,-t*.006)),a2=nz(q*.11+a1.rg*.35-vec2(t*.013,t*.004)),a3=nz(q*.42+a2.gb*.2);float k=a1.r*.5+a2.g*.38+a3.r*.12;float cr=smoothstep(.44,.60,k);s.emi=mix(mix(vec3(9.,3.6,.6),vec3(3.2,.62,.05),smoothstep(.30,.46,k)),vec3(.12,.012,.002),cr)*1.3;s.alb=vec3(.03,.02,.018);s.ro=.8;}
  else if(m==20){vec2 q=P.xz;float t=uGT;vec4 a1=nz(q*.05+vec2(t*.006,t*.004)),a2=nz(q*.11-vec2(t*.008,-t*.005)),a3=nz(q*.37+vec2(t*.02,0.));s.alb=pal*.6;s.ro=.045;s.me=0.;s.n=normalize(N+vec3(a1.r-.5+(a3.g-.5)*.25,0.,a2.r-.5+(a3.r-.5)*.25)*.10*smoothstep(60.,4.,dist));}
  return s;}
`;
const FS_GB = `
#include hash
#include mats
in vec3 vP,vO,vN;in vec2 vT;flat in uvec4 vM;flat in vec4 vA;in vec2 vB;in vec4 vCu,vPr;uniform vec3 uEye,uRim;
layout(location=0) out vec4 g0;layout(location=1) out vec4 g1;layout(location=2) out vec4 g2;layout(location=3) out vec4 g3;
void main(){vec3 N=normalize(vN);Sf s=surf(vM,vP,N,vT,vO,vB,vA,length(vP-uEye));
  g0=vec4(sqrt(clamp(s.alb,0.,1.)),s.ro);g1=vec4(s.n,s.me);
#ifdef DYN
  if(vM.x==7u||vM.x==8u){float nv=abs(dot(s.n,normalize(uEye-vP)));s.emi+=(s.alb+.10)*uRim*max(vA.w,0.)*(.16+1.5*pow(1.-nv,2.6));}
  float dy=vM.x==13u||vA.w<-.5?0.:1.;
#else
  float dy=vM.x==12u||vM.x==6u?.55:0.;
#endif
  g2=vec4(s.emi,1.);g3=vec4((vCu.xy/vCu.w-vPr.xy/vPr.w)*.5,dy,0.);}`;
const P_gb = new Program('gb', VS_GEO, FS_GB), P_gbD = new Program('gbD', VS_GEO, FS_GB, '#define DYN');
/* 可撿物品的輪廓：先把剪影畫進遮罩，再沿邊緣描線 */
const P_mark = new Program('mark', VS_DEPTH, `uniform sampler2D uD;uniform vec2 uZ;uniform vec4 uC;out vec4 o;
float lz(float d){d=d<.02?d/.02:d;float z=d*2.-1.;return 2.*uZ.x*uZ.y/(uZ.y+uZ.x-z*(uZ.y-uZ.x));}
void main(){float a=lz(texelFetch(uD,ivec2(gl_FragCoord.xy),0).r),b=lz(gl_FragCoord.z);if(texelFetch(uD,ivec2(gl_FragCoord.xy),0).r<.02||b>a+.05+a*.006)discard;o=uC;}`, '#define DYN');
const P_line = FULL('line', `uniform sampler2D uT;uniform vec2 uPx;uniform float uK;out vec4 o;
void main(){float c=smoothstep(.0,.06,textureLod(uT,vUv,0.).a),m=0.,g=0.,w=0.;vec3 q=vec3(0);
  for(int i=0;i<12;i++){float a=float(i)*.5235988;vec2 d=vec2(cos(a),sin(a))*uPx;vec4 s=textureLod(uT,vUv+d,0.),t=textureLod(uT,vUv+d*3.1,0.);m=max(m,s.a);g+=t.a;q+=s.rgb+t.rgb*.4;w+=s.a+t.a*.4;}
  if(w<=0.)discard;q/=w;float l=m*(1.-c)+g*.075*(1.-c)+c*.10*m;o=vec4(q*l,l*.85)*uK;}`);
const P_dep = new Program('dep', VS_DEPTH, 'void main(){}'), P_depD = new Program('depD', VS_DEPTH, 'void main(){}', '#define DYN');

GLSL.light = `
uniform highp sampler2DShadow uSh;uniform mat4 uShM;uniform vec3 uKD,uKC;uniform float uShR;
uniform sampler3D uG0,uG1,uG2;uniform vec3 uGo,uGs,uGn;
float shadow(vec3 P,vec3 N,float a,int n){vec3 q=(uShM*vec4(P+N*.022,1.)).xyz*.5+.5;if(any(lessThan(q,vec3(0)))||any(greaterThan(q,vec3(1))))return 1.;float s=0.;a*=6.2831853;for(int i=0;i<n;i++){float r=sqrt((float(i)+.5)/float(n))*uShR;s+=textureLod(uSh,vec3(q.xy+vec2(cos(a),sin(a))*r,q.z-.0007),0.);a+=2.3999632;}return s/float(n);}
vec3 gi(vec3 P,vec3 N){vec3 c=clamp((P+N*.22-uGo)/uGs,vec3(0),uGn-1.);vec3 u=(c+.5)/uGn;vec4 k=vec4(1.,N);return max(vec3(dot(textureLod(uG0,u,0.),k),dot(textureLod(uG1,u,0.),k),dot(textureLod(uG2,u,0.),k)),0.);}
`;
/* 探針烘焙與反射立方圖用的簡化前向著色 */
const P_bake = new Program('bake', VS_GEO, `
#include hash
#include mats
#include light
in vec3 vP,vO,vN;in vec2 vT;flat in uvec4 vM;flat in vec4 vA;in vec2 vB;in vec4 vCu,vPr;uniform vec3 uEye;uniform float uBn,uHi;out vec4 o;
void main(){vec3 N=normalize(vN);if(dot(N,uEye-vP)<0.){o=vec4(0,0,0,1);return;}Sf s;if(uHi>.5)s=surf(vM,vP,N,vT,vO,vB,vA,2.);else{int m=int(vM.x);vec3 p=uPal[min(int(vM.y),9)];s.alb=p*.92;if(m==20)s.alb*=.4;s.emi=m==6?p*3.:m==12?p*9.:m==21?vec3(2.3,.62,.08):vec3(0);s.n=N;s.me=0.;if(m==7)s.alb=vec3(.7);}
  vec3 c=s.emi+s.alb*(uKC*max(dot(N,uKD),0.)*shadow(vP,N,.3,4)*.3183+gi(vP,N)*uBn);if(s.me>.5)c=s.emi+s.alb*gi(vP,N)*uBn*1.1;o=vec4(min(c,vec3(60)),1.);}`);
const P_skyb = FULL('skyb', `uniform mat4 uIVP;uniform vec3 uS0,uS1,uS2,uKD,uKC;uniform float uMoon,uGT;uniform sampler2D uNz;out vec4 o;
#include skyc
void main(){vec4 p=uIVP*vec4(vUv*2.-1.,1.,1.),q=uIVP*vec4(vUv*2.-1.,-1.,1.);o=vec4(skyc(normalize(p.xyz/p.w-q.xyz/q.w)),1.);}`);
GLSL.skyc = `
vec3 skyc(vec3 d){float t=clamp(d.y,-1.,1.);vec3 c=mix(uS1,uS0,pow(clamp(t,0.,1.),.55));c=mix(c,uS2,smoothstep(.0,-.12,t));vec2 u=d.xz/(abs(d.y)+.16);float n=texture(uNz,u*.045+vec2(uGT*.0006,0.)).r*.6+texture(uNz,u*.13-vec2(uGT*.0009,0.)).g*.4;c=mix(c,uS1*1.35,smoothstep(.45,.78,n)*smoothstep(.02,.3,t)*.65);
  float m=dot(d,uKD);if(uMoon>0.){float R0=uMoon>20.?.9976:.99935;float r=smoothstep(R0,R0+(1.-R0)*.09,m);c+=vec3(1.,.96,.88)*r*uMoon*(.62+.5*texture(uNz,d.xy*2.2).r)+uKC*.10*pow(max(m,0.),160.);if(t>.02){vec3 q=d*150.,g=floor(q);float h=fract(sin(dot(g,vec3(12.98,78.23,37.71)))*43758.5);c+=mix(vec3(1.,.86,.7),vec3(.75,.86,1.),fract(h*977.))*step(.9955,h)*(.35+1.3*fract(h*3571.))*smoothstep(.36,.05,length(q-g-.5))*smoothstep(.02,.4,t);}}
  else c+=uKC*(.30*pow(max(m,0.),420.)+.05*pow(max(m,0.),14.));return c;}
`;
const P_sh = FULL('shproj', `uniform sampler2D uT;uniform int uR;layout(location=0) out vec4 a;layout(location=1) out vec4 b;layout(location=2) out vec4 c;
vec3 dir(int f,vec2 u){return f==0?vec3(1,-u.y,-u.x):f==1?vec3(-1,-u.y,u.x):f==2?vec3(u.x,1,u.y):f==3?vec3(u.x,-1,-u.y):f==4?vec3(u.x,-u.y,1):vec3(-u.x,-u.y,-1);}
void main(){a=b=c=vec4(0);float W=0.;for(int f=0;f<6;f++)for(int y=0;y<uR;y++)for(int x=0;x<uR;x++){vec2 u=(vec2(x,y)+.5)/float(uR)*2.-1.;vec3 d=dir(f,u);float w=pow(dot(d,d),-1.5);d=normalize(d);vec3 l=texelFetch(uT,ivec2(f*uR+x,y),0).rgb;vec4 k=vec4(1.,d*2.)*w;a+=l.r*k;b+=l.g*k;c+=l.b*k;W+=w;}a/=W;b/=W;c/=W;}`);

GLSL.recon = `
uniform sampler2D uD;uniform mat4 uIVP;uniform vec2 uZ;
const float VMR=.02;
float rawD(ivec2 p){float d=texelFetch(uD,p,0).r;return d<VMR?d/VMR:d;}
float linz(float d){float z=d*2.-1.;return 2.*uZ.x*uZ.y/(uZ.y+uZ.x-z*(uZ.y-uZ.x));}
vec3 wpos(vec2 uv,float d){vec4 p=uIVP*vec4(vec3(uv,d)*2.-1.,1.);return p.xyz/p.w;}
`;
const P_ao = FULL('ao', `
#include hash
#include recon
uniform sampler2D uN1;uniform mat4 uView;uniform vec2 uTan,uRes;uniform float uFr;out vec4 o;
void main(){ivec2 p=ivec2(gl_FragCoord.xy)*2;float d=rawD(p);if(d>=1.){o=vec4(1,1e4,0,0);return;}vec2 uv=(vec2(p)+.5)/uRes;float z=linz(d);vec3 V=vec3((uv*2.-1.)*uTan*z,-z),N=normalize(mat3(uView)*texelFetch(uN1,p,0).xyz);
  float R=.55,a=ign(gl_FragCoord.xy+uFr*5.588)*6.283,s=0.,w=0.;for(int i=0;i<12;i++){float r=(float(i)+.6)/12.;r=r*r*R;float t=a+float(i)*2.39996;vec2 q=uv+vec2(cos(t),sin(t))*r/(z*uTan*2.);if(any(lessThan(q,vec2(0)))||any(greaterThan(q,vec2(1))))continue;float e=linz(rawD(ivec2(q*uRes)));vec3 S=vec3((q*2.-1.)*uTan*e,-e)-V;float l=length(S);s+=max(0.,dot(S/(l+1e-4),N)-.12)*smoothstep(R*1.6,R*.3,l);w+=1.;}
  o=vec4(clamp(1.-s/max(w,1.)*2.3,0.,1.),z,0,0);}`);
const P_aob = FULL('aob', `uniform sampler2D uT;uniform vec2 uPx;out vec4 o;void main(){vec2 c=texture(uT,vUv).rg;float s=0.,w=0.;for(int i=-3;i<=3;i++){vec2 q=texture(uT,vUv+uPx*float(i)).rg;float k=exp(-float(i*i)*.12)*exp(-abs(q.y-c.y)*14./(c.y*.2+.2));s+=q.x*k;w+=k;}o=vec4(s/w,c.y,0,0);}`);
/* 螢幕空間反射（半解析、沿用上一幀畫面） */
const P_ssr = FULL('ssr', `
#include hash
#include recon
uniform sampler2D uN1,uA0,uPrev;uniform mat4 uVPn,uVPp;uniform vec3 uEye;uniform vec2 uRes;uniform float uFr;out vec4 o;
void main(){ivec2 p=ivec2(gl_FragCoord.xy)*2;o=vec4(0);float raw=texelFetch(uD,p,0).r;if(raw>=1.||raw<VMR)return;float ro=texelFetch(uA0,p,0).a;if(ro>.48)return;vec2 uv=(vec2(p)+.5)/uRes;vec3 P=wpos(uv,raw);vec4 n=texelFetch(uN1,p,0);vec3 N=normalize(n.xyz),V=normalize(P-uEye);
  float a=ign(gl_FragCoord.xy+uFr*5.588),b=ign(gl_FragCoord.yx+uFr*3.77+31.);vec3 T=normalize(cross(abs(N.y)<.9?vec3(0,1,0):vec3(1,0,0),N)),B=cross(N,T);float r=ro*ro*sqrt(b/(1.05-b))*.8;vec3 H=normalize(N+(T*cos(a*6.283)+B*sin(a*6.283))*r);vec3 R=reflect(V,H);if(dot(R,N)<.01)R=reflect(V,N);
  float L=min(9.,1.5+length(P-uEye)*1.2);float t=.02+.03*a;vec3 hit;bool ok=false;float pt=0.;
  for(int i=0;i<30;i++){float s=(float(i)+a)/30.;t=L*s*s+.03;vec3 q=P+N*.01+R*t;vec4 c=uVPn*vec4(q,1.);if(c.w<=0.)break;vec2 u=c.xy/c.w*.5+.5;if(any(lessThan(u,vec2(0)))||any(greaterThan(u,vec2(1))))break;float dz=texelFetch(uD,ivec2(u*uRes),0).r;if(dz<VMR){pt=t;continue;}float zs=linz(dz),zr=c.w;float th=.06+(t-pt)*1.3;
    if(zr>zs+.004*zr){if(zr-zs<th){float lo=pt,hi=t;for(int k=0;k<5;k++){float m=(lo+hi)*.5;vec4 e=uVPn*vec4(P+N*.01+R*m,1.);vec2 w=e.xy/e.w*.5+.5;if(e.w>linz(texelFetch(uD,ivec2(w*uRes),0).r))hi=m;else lo=m;}hit=P+N*.01+R*hi;t=hi;ok=true;}break;}pt=t;}
  if(ok){vec4 c=uVPp*vec4(hit,1.);vec2 u=c.xy/c.w*.5+.5;vec2 e=smoothstep(vec2(0),vec2(.09),u)*smoothstep(vec2(1),vec2(.91),u);float k=e.x*e.y*smoothstep(.48,.3,ro)*smoothstep(L,L*.7,t);o=vec4(min(textureLod(uPrev,u,0.).rgb,vec3(12.)),k);}}`);
const P_vol = FULL('vol', `
#include hash
#include recon
#include light
uniform vec3 uEye;uniform vec2 uRes;uniform float uFr,uHaze,uGT;uniform sampler2D uNz;out vec4 o;
void main(){ivec2 p=ivec2(gl_FragCoord.xy)*2;float d=rawD(p);vec2 uv=(vec2(p)+.5)/uRes;vec3 P=wpos(uv,min(d,.99999)),V=P-uEye;float L=min(length(V),34.);V=normalize(V);float a=ign(gl_FragCoord.xy+uFr*5.588),mu=dot(V,uKD),g=.62,ph=.0796*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)+.03;vec3 S=vec3(0);float T=1.;const int n=20;
  for(int i=0;i<n;i++){float s=(float(i)+a)/float(n);float t=L*s*s,dt=L*2.*max(s,.02)/float(n);vec3 q=uEye+V*t;float den=uHaze*(.55+.9*textureLod(uNz,q.xz*.09+vec2(q.y*.07,uGT*.004),1.).r)*(1.+.8*exp(-max(q.y,0.)*1.1));vec3 h=(uShM*vec4(q,1.)).xyz*.5+.5;float sh=all(greaterThan(h,vec3(0)))&&all(lessThan(h,vec3(1)))?textureLod(uSh,vec3(h.xy,h.z-.0005),0.):1.;vec3 c=clamp((q-uGo)/uGs,vec3(0),uGn-1.);vec3 u=(c+.5)/uGn;vec3 am=vec3(textureLod(uG0,u,0.).r,textureLod(uG1,u,0.).r,textureLod(uG2,u,0.).r);S+=T*den*dt*(uKC*ph*sh+max(am,0.)*.10);T*=exp(-den*dt*.8);}o=vec4(S,T);}`);
const P_lit = FULL('lit', `
#include hash
#include recon
#include light
uniform sampler2D uA0,uN1,uE2,uAO,uSSR,uVol,uNz;uniform samplerCube uR0,uR1;uniform vec4 uRp[2];uniform vec3 uBx0[2],uBx1[2],uEye;uniform vec2 uRes;uniform float uFr,uMoon,uGT;uniform vec3 uS0,uS1,uS2;uniform vec4 uLp[24],uLc[24];uniform int uNl;uniform float uGiK,uVmA;uniform sampler2D uVe;out vec4 o;
#include skyc
float ggx(float nh,float a){float d=nh*nh*(a*a-1.)+1.;return a*a/(3.14159*d*d);}float vis(float nl,float nv,float a){return .5/(nl*sqrt(nv*nv*(1.-a*a)+a*a)+nv*sqrt(nl*nl*(1.-a*a)+a*a)+1e-4);}
vec3 env(vec3 P,vec3 R,float ro){float j=ign(gl_FragCoord.yx+uFr*2.1);float d0=distance(P,uRp[0].xyz),d1=distance(P,uRp[1].xyz);bool s=d1+(j-.5)*1.5<d0;int k=s?1:0;vec3 a=(uBx1[k]-P)/R,b=(uBx0[k]-P)/R,f=max(a,b);float t=min(min(f.x,f.y),f.z);vec3 q=P+R*max(t,0.)-uRp[k].xyz;float l=ro*6.5;return s?textureLod(uR1,q,l).rgb:textureLod(uR0,q,l).rgb;}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);float raw=texelFetch(uD,p,0).r,d=raw<VMR?raw/VMR:raw;vec2 uv=vUv;vec3 P=wpos(uv,d),V=normalize(uEye-P);vec4 vol=texture(uVol,uv);
  if(raw>=1.){o=vec4(skyc(-V)*mix(1.,vol.a,.35)+vol.rgb*.5,0.);return;}
  vec4 A=texelFetch(uA0,p,0),n=texelFetch(uN1,p,0);vec3 alb=A.rgb*A.rgb,N=normalize(n.xyz);float ro=max(A.a,.045),me=n.a,a=ro*ro,j=ign(gl_FragCoord.xy+uFr*5.588);float nv=max(dot(N,V),1e-3);
  // 法線貼圖造成的背面保護
  vec3 F0=mix(vec3(.045),alb,me),dif=alb*(1.-me);float ao=texture(uAO,uv).r;vec3 c=texelFetch(uE2,p,0).rgb;
  float nl=max(dot(N,uKD),0.);float sh=nl>0.?shadow(P,N,j,12):0.;if(raw<VMR)sh*=.42;vec3 H=normalize(V+uKD);float nh=max(dot(N,H),0.),vh=max(dot(V,H),0.);vec3 F=F0+(1.-F0)*pow(1.-vh,5.);
  c+=uKC*nl*sh*(dif*.3183+min(ggx(nh,max(a,.004))*vis(nl,nv,a),24.)*F);
  vec3 g=gi(P,N)*ao*uGiK;c+=dif*g;if(raw<VMR)c+=(dif*(.55+.45*N.y)+F0*.15)*uVmA;
  for(int i=0;i<uNl;i++){vec3 L=uLp[i].xyz-P;float r2=dot(L,L),R=uLp[i].w;if(r2>R*R)continue;float w=1.-r2/(R*R);w=w*w/(r2+.05);L=normalize(L);float l=max(dot(N,L)*.85+.15,0.);vec3 h=normalize(V+L);float pn=max(dot(N,L),0.);c+=(raw<VMR?.35:1.)*uLc[i].rgb*w*(dif*.3183*l+min(ggx(max(dot(N,h),0.),max(a,.012))*vis(pn,nv,a),30.)*pn*(F0+(1.-F0)*pow(1.-max(dot(V,h),0.),5.)))*mix(1.,ao,.6);}
  vec3 R=reflect(-V,N);vec3 Fr=F0+(max(vec3(1.-ro),F0)-F0)*pow(1.-nv,5.);vec3 e=env(P,R,ro);if(raw<VMR)e+=uVmA*(vec3(.34,.36,.38)*smoothstep(.1,.75,R.y+.2*N.x)+.08)*mix(1.,1.7,me);vec4 sr=texture(uSSR,uv);e=mix(e,sr.rgb,sr.a);float so=clamp(pow(nv+ao,exp2(-12.*ro))-1.+ao,0.,1.);
  vec2 ab=vec2(-1.04,1.04)*(min((1.-ro)*(1.-ro),exp2(-9.28*nv))*(1.-ro)+.0425-.572*ro+.022)+vec2(1.-ro*1.+.0,0.);c+=e*Fr*so*mix(1.,.7,ro);
  c=c*vol.a+vol.rgb;o=vec4(min(c,vec3(900)),texelFetch(uVe,p,0).z);}`);

/* ── 後製 ── */
const P_taa = FULL('taa', `
uniform sampler2D uCur,uHist,uD,uVe;uniform mat4 uIVP,uVPp;uniform vec2 uRes;uniform float uReset;out vec4 o;
vec3 Y(vec3 c){return vec3(.25*c.r+.5*c.g+.25*c.b,.5*c.r-.5*c.b,-.25*c.r+.5*c.g-.25*c.b);}vec3 RGB(vec3 c){float t=c.x-c.z;return vec3(t+c.y,c.x+c.z,t-c.y);}
vec3 tm(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));}vec3 it(vec3 c){return c/max(1.-max(c.r,max(c.g,c.b)),1e-3);}
void main(){ivec2 q=ivec2(gl_FragCoord.xy),mx=ivec2(uRes)-1;vec3 m1=vec3(0),m2=vec3(0),cur;float D=2.;ivec2 bp=q;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ivec2 p=clamp(q+ivec2(i,j),ivec2(0),mx);vec3 c=Y(tm(texelFetch(uCur,p,0).rgb));m1+=c;m2+=c*c;if(i==0&&j==0)cur=c;float d=texelFetch(uD,p,0).r;if(d<D){D=d;bp=p;}}
  m1/=9.;m2=sqrt(max(m2/9.-m1*m1,0.));vec2 ve;if(D>=1.){vec4 w=uIVP*vec4(vUv*2.-1.,1.,1.),e=uVPp*vec4(w.xyz/w.w,1.);ve=vUv-(e.xy/e.w*.5+.5);}else ve=texelFetch(uVe,bp,0).xy;vec2 uv=vUv-ve;
  float a=.10;if(uReset>.5||any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(1))))a=1.;vec2 pp=uv*uRes,f=fract(pp-.5);
  vec3 h=Y(tm(texture(uHist,uv).rgb));{vec2 px=1./uRes;vec3 n4=Y(tm(texture(uHist,uv+vec2(px.x,0)).rgb))+Y(tm(texture(uHist,uv-vec2(px.x,0)).rgb))+Y(tm(texture(uHist,uv+vec2(0,px.y)).rgb))+Y(tm(texture(uHist,uv-vec2(0,px.y)).rgb));h+=(h-n4*.25)*.55*(1.-abs(f.x-.5)*0.);}
  vec3 lo=m1-m2*1.25,hi=m1+m2*1.25,cl=clamp(h,lo,hi);a=mix(a,min(a+.18,1.),clamp(length(ve*uRes)*.03,0.,1.));o=vec4(it(max(RGB(mix(cl,cur,a)),0.)),mix(texture(uHist,uv).a,texelFetch(uCur,q,0).a,max(a,.16)));if(any(isnan(o))||any(isinf(o)))o=vec4(0,0,0,1);}`);
const P_down = FULL('down', `uniform sampler2D uT;uniform vec2 uPx;uniform float uK;out vec4 o;vec3 g(vec2 d){return min(texture(uT,vUv+d*uPx).rgb,vec3(200.));}float w(vec3 c){return uK>0.?1./(1.+max(c.r,max(c.g,c.b))):1.;}void main(){vec3 a=g(vec2(-1,-1)),b=g(vec2(1,-1)),c=g(vec2(-1,1)),d=g(vec2(1,1)),e=g(vec2(0));float wa=w(a),wb=w(b),wc=w(c),wd=w(d),we=w(e)*2.;o=vec4((a*wa+b*wb+c*wc+d*wd+e*we)/(wa+wb+wc+wd+we),1.);}`);
const P_up = FULL('up', `uniform sampler2D uT;uniform vec2 uPx;uniform float uW;out vec4 o;void main(){vec3 s=texture(uT,vUv+vec2(-1,-1)*uPx).rgb+texture(uT,vUv+vec2(1,-1)*uPx).rgb+texture(uT,vUv+vec2(-1,1)*uPx).rgb+texture(uT,vUv+vec2(1,1)*uPx).rgb;s+=2.*(texture(uT,vUv+vec2(1,0)*uPx).rgb+texture(uT,vUv+vec2(-1,0)*uPx).rgb+texture(uT,vUv+vec2(0,1)*uPx).rgb+texture(uT,vUv+vec2(0,-1)*uPx).rgb)+4.*texture(uT,vUv).rgb;o=vec4(s/16.*uW,1.);}`);
const P_mb = FULL('mb', `
#include hash
uniform sampler2D uT,uVe,uD;uniform vec2 uRes;uniform float uAmt;uniform mat4 uIVP,uVPp;out vec4 o;void main(){float d=texelFetch(uD,ivec2(gl_FragCoord.xy),0).r;vec2 v;if(d>=1.){vec4 w=uIVP*vec4(vUv*2.-1.,1.,1.),e=uVPp*vec4(w.xyz/w.w,1.);v=vUv-(e.xy/e.w*.5+.5);}else v=texelFetch(uVe,ivec2(gl_FragCoord.xy),0).xy;v*=uAmt;float l=length(v*uRes);if(l<1.){o=texelFetch(uT,ivec2(gl_FragCoord.xy),0);return;}v*=min(1.,46./l);float a=ign(gl_FragCoord.xy)-.5;vec4 s=vec4(0);for(int i=0;i<9;i++)s+=texture(uT,vUv+v*((float(i)+a)/8.-.5));o=s/9.;}`);
const P_exp = FULL('expo', `uniform sampler2D uT,uP;uniform float uK;out vec4 o;void main(){float s=0.,w=0.;for(int j=0;j<9;j++)for(int i=0;i<13;i++){vec2 u=(vec2(i,j)+.5)/vec2(13.,9.);vec2 d=u-.5;float k=exp(-dot(d,d)*3.);vec3 c=texture(uT,u).rgb;s+=log2(clamp(dot(c,vec3(.25,.65,.1)),.004,6.))*k;w+=k;}float v=s/w,p=texelFetch(uP,ivec2(0),0).r;o=vec4(uK>=1.||isnan(p)?v:mix(p,v,uK),0,0,1);}`);
const P_fin = FULL('fin', `
#include hash
uniform sampler2D uT,uB,uDi,uNz;uniform float uFr,uExp,uCon,uSat,uSlow,uFlash,uDead,uFade,uPunch,uCrack;uniform vec2 uRes;uniform vec3 uTint,uFlashC,uInk;uniform sampler2D uEx;uniform float uKey;out vec4 o;
vec3 agx(vec3 v){const mat3 m=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);v=m*v;v=clamp(log2(max(v,1e-10)),-12.47393,4.026069);v=(v+12.47393)/16.5;vec3 x2=v*v,x4=x2*x2;return 15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;}
vec3 agxI(vec3 v){const mat3 m=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);return m*v;}
void main(){vec2 d=vUv-.5;float r2=dot(d,d);vec2 uv=vUv+texture(uDi,vUv).xy;uv-=d*uPunch*r2*.6;float ca=(.0012+.004*uSlow*r2+.012*uPunch+.02*uDead)*(.3+r2*3.);vec3 c;c.r=texture(uT,uv+d*ca).r;c.g=texture(uT,uv).g;c.b=texture(uT,uv-d*ca).b;
  vec2 px=1./uRes;vec3 bl=(texture(uT,uv+vec2(px.x,0)).rgb+texture(uT,uv-vec2(px.x,0)).rgb+texture(uT,uv+vec2(0,px.y)).rgb+texture(uT,uv-vec2(0,px.y)).rgb)*.25;c+=clamp((c-bl)*.35,-.12*c,.12*c);
  float ms=texture(uT,uv).a;c+=texture(uB,uv).rgb*.05;float ev=clamp(exp2((uKey-texelFetch(uEx,ivec2(0),0).r)*.62),.55,2.6);c*=uExp*uTint*ev;c*=1.-r2*(.5+.5*uSlow);c=agx(c);float L=dot(c,vec3(.2126,.7152,.0722));
  // 時間停下時，世界褪成水墨；瓷與金保留顏色
  vec4 nq=texture(uNz,vUv*vec2(1.6,.9)+uFr*0.);float ik=uSlow*1.65-(1.-sqrt(r2)*1.35)*.42-(nq.r*.5+nq.g*.16);ik=smoothstep(0.,.30,ik)*(1.-ms);
  c=max(L+(c-L)*uSat*mix(1.,.34,ik),0.);c=pow(c,vec3(uCon));c=mix(c,(pow(c,vec3(.93))*1.05+.006)*uInk,ik);c=agxI(c);c=clamp(c,0.,1.);
  c=mix(c,vec3(dot(c,vec3(.3,.59,.11)))*vec3(1.,.93,.82),uDead*.75);c=mix(c,uFlashC,uFlash);c*=1.-uFade;c+=(ign(gl_FragCoord.xy+uFr*3.1)-.5)*(2./255.);o=vec4(c,1.);}`);

const R = {
  lights: [], scale: 1, frame: 0, env: null, statics: [], probes: null,
  init() {
    this.dynA = new Float32Array(DYN_W * DYN_ROWS * 4); this.dyn = mkTex({ w: DYN_W, h: DYN_ROWS, fmt: 'rgba32f', filter: 'nearest' });
    this.shT = mkTex({ w: 2048, fmt: 'depth', shadow: true }); this.shF = mkFbo([], this.shT); this.shB = mkFbo([], this.shT);
    this.noise(); this.w = 0; this.ex = [0, 1].map(() => mkFbo([mkTex({ w: 1, h: 1, filter: 'nearest' })]));
  },
  /* 可平鋪的通用噪聲：r fbm, g 細 fbm, b worley, a 顆粒 */
  noise() {
    const n = 512, d = new Uint8Array(n * n * 4), r = RNG(7), lat = {}, V2 = (P, s) => lat[P + '_' + s] || (lat[P + '_' + s] = Float32Array.from({ length: P * P }, () => r())), vn = (x, y, P, s) => { const L = V2(P, s), i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (p, k) => L[((k % P) + P) % P * P + ((p % P) + P) % P]; return mix(mix(q(i, j), q(i + 1, j), a), mix(q(i, j + 1), q(i + 1, j + 1), a), b); };
    const pts = Array.from({ length: 144 }, () => [r(), r()]); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n, v = y / n, k = (y * n + x) * 4; let a = 0, b = 0, m = .5; for (let o = 0; o < 6; o++) { const P = 4 << o; a += m * vn(u * P, v * P, P, 1); m *= .5; } m = .5; for (let o = 0; o < 4; o++) { const P = 24 << o; b += m * vn(u * P, v * P, P, 2); m *= .5; } const cx = u * 12 | 0, cy = v * 12 | 0; let w = 9; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const gx = cx + i, gy = cy + j, q = pts[((gy + 12) % 12) * 12 + (gx + 12) % 12]; w = Math.min(w, Math.hypot(gx + q[0] - u * 12, gy + q[1] - v * 12)); } d[k] = clamp((a - .5) * 1.7 + .5, 0, 1) * 255; d[k + 1] = clamp((b - .47) * 2 + .5, 0, 1) * 255; d[k + 2] = clamp(w, 0, 1) * 255; d[k + 3] = r() * 255; }
    this.nz = mkTex({ w: n, fmt: 'rgba8', wrap: 'repeat', mips: 'all' }); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, this.nz.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_2D); if (GLX.aniso) gl.texParameterf(gl.TEXTURE_2D, GLX.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  },
  resize(w, h) {
    if (this.w === w && this.h === h) return; for (const f of this.all || []) { f.colors.forEach(c => c.free()); f.free(); } if (this.dep) this.dep.free(); this.w = w; this.h = h; const T = o => mkTex({ w, h, ...o }), hw = w + 1 >> 1, hh = h + 1 >> 1, H = o => mkTex({ w: hw, h: hh, ...o });
    this.dep = T({ fmt: 'depth', filter: 'nearest' }); this.gb = mkFbo([T({ fmt: 'rgba8', filter: 'nearest' }), T({ filter: 'nearest' }), T({ filter: 'nearest' }), T({ filter: 'nearest' })], this.dep);
    this.ao = mkFbo([H({})]); this.ao2 = mkFbo([H({})]); this.ssr = mkFbo([H({})]); this.vol = mkFbo([H({})]); this.di = mkFbo([H({})]); this.li = mkFbo([T({})]); this.liD = mkFbo([this.li.colors[0]], this.dep); this.h0 = mkFbo([T({})]); this.h1 = mkFbo([T({})]); this.mb = mkFbo([T({})]); this.mk = mkFbo([T({ fmt: 'rgba8' })]); this.bl = []; let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.bl.push(mkFbo([mkTex({ w: a, h: b })])); }
    this.all = [this.gb, this.ao, this.ao2, this.ssr, this.vol, this.di, this.li, this.h0, this.h1, this.mb, this.mk, ...this.bl]; this.reset = 3;
  },
  begin() { gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.bindVertexArray(GLX.vao); },
  upload(n) { const rows = Math.min(DYN_ROWS, Math.ceil(Math.max(n, 1) / DYN_PER)); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, this.dyn.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, DYN_W, rows, gl.RGBA, gl.FLOAT, this.dynA); },
  matU() { return { uNz: this.nz, uPat: Pat.tex, uPal: this.env.palF, uWet: this.env.wet || 0, uGT: this.gt || 0 }; },
  giU() { const p = this.probes; return { uG0: p.t[0], uG1: p.t[1], uG2: p.t[2], uGo: p.o, uGs: p.s, uGn: p.n }; },
  keyU() { const e = this.env; return { uSh: this.shT, uShM: this.shM, uKD: e.kd, uKC: e.kc, uShR: (e.soft || .03) / this.shExt }; },
  skyU() { const e = this.env; return { uS0: e.sky[0], uS1: e.sky[1], uS2: e.sky[2], uKD: e.kd, uKC: e.kc, uMoon: e.moon || 0, uGT: this.gt || 0, uNz: this.nz }; },

  /* ── 關卡載入：上傳、陰影矩陣、烘焙 ── */
  setLevel(L) { // L: {mesh, proxy, env, lo, hi, refl:[{p,lo,hi}]}
    for (const g of this.statics) g.free(); this.statics = [new Geo(L.mesh)]; if (this.proxy) this.proxy.free(); this.proxy = new Geo(L.proxy); const e = this.env = L.env; e.kd = V.norm(e.kd); e.palF = new Float32Array(30); e.pal.forEach((c, i) => e.palF.set(c, i * 3));
    const c = V.mul(V.add(L.lo, L.hi), .5), ext = V.len(V.sub(L.hi, L.lo)) / 2 + .5, up = Math.abs(e.kd[1]) > .95 ? [0, 0, 1] : [0, 1, 0]; this.shExt = ext * 2; this.shM = M4.mul(M4.ortho(ext, ext, .1, ext * 2 + 30), M4.look(V.mad(c, e.kd, ext + 15), c, up)); this.L = L;
    this.shadow([]); const sp = L.gs || 1.7, n = [0, 1, 2].map(k => Math.max(2, Math.min(k === 1 ? 8 : 26, Math.ceil((L.hi[k] - L.lo[k] - .5) / sp) + 1))), s = [0, 1, 2].map(k => (L.hi[k] - L.lo[k] - .5) / (n[k] - 1)); if (this.probes) this.probes.sets.flat().forEach(t => t.free()); const mk = () => [0, 1, 2].map(() => mkTex({ w: n[0], h: n[1], d: n[2], kind: '3d', fmt: 'rgba16f' })); const sets = [mk(), mk()]; this.probes = { o: V.add(L.lo, [.25, .25, .25]), s, n, sets, t: sets[0], i: 0, bounce: 0, tot: n[0] * n[1] * n[2] };
    // 清空
    for (const st of sets) for (let z = 0; z < n[2]; z++) { const f = mkFbo(st.map(tex => ({ tex, layer: z }))).bind(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); f.free(); }
    if (!this.bk) { this.bkR = 12; this.bk = mkFbo([mkTex({ w: this.bkR * 6, h: this.bkR, fmt: 'rgba16f', filter: 'nearest' })], mkTex({ w: this.bkR * 6, h: this.bkR, fmt: 'd24', filter: 'nearest' })); }
    const rf = L.refl && L.refl.length ? L.refl : [{ p: [c[0], 1.7, c[2]], lo: L.lo, hi: L.hi }]; this.refl = rf.slice(0, 2); if (this.refl.length < 2) this.refl.push(this.refl[0]); if (!this.cu) { this.cu = [0, 1].map(() => mkTex({ w: 256, kind: 'cube', mips: 'all', fmt: 'rgba16f' })); this.cuF = this.cu.map(t => [0, 1, 2, 3, 4, 5].map(i => mkFbo([{ tex: t, layer: i }], this.cuD || (this.cuD = mkTex({ w: 256, fmt: 'd24', filter: 'nearest' }))))); } this.stage = 0;
  },
  cubeVP(p, i, n = .03, f = 150) { const F = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]][i]; return M4.mul(M4.persp(1, 1, n, f), M4.look(p, V.add(p, F[0]), F[1])); },
  drawBake(geo, vp, eye, bn, hi) { this.begin(); P_skyb.use({ ...this.skyU(), uIVP: M4.inv(vp) }); drawTri(); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); P_bake.use({ uVP: vp, uVPn: vp, uVPp: vp, uEye: eye, uBn: bn, uHi: hi, ...this.matU(), ...this.giU(), ...this.keyU() }); geo.draw(); },
  /* 逐步烘焙，回傳進度 0..1 */
  bake(budget) {
    const P = this.probes, R1 = this.bkR; if (this.stage >= 3) return 1;
    while (budget-- > 0 && this.stage < 2) {
      const [nx, ny, nz] = P.n, k = P.i, x = k % nx, y = (k / nx | 0) % ny, z = k / (nx * ny) | 0, p = [P.o[0] + x * P.s[0], P.o[1] + y * P.s[1], P.o[2] + z * P.s[2]];
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bk.f); gl.viewport(0, 0, R1 * 6, R1); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      for (let f = 0; f < 6; f++) { gl.viewport(f * R1, 0, R1, R1); this.drawBake(this.proxy, this.cubeVP(p, f), p, this.stage ? 1 : 0, 0); }
      this.begin(); const st = P.sets[this.stage ? 1 : 0], f = mkFbo(st.map(tex => ({ tex, layer: z }))); f.bind(); gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, 1, 1); P_sh.use({ uT: this.bk.colors[0], uR: R1 }); drawTri(); gl.disable(gl.SCISSOR_TEST); f.free();
      if (++P.i >= P.tot) { P.i = 0; P.t = P.sets[this.stage ? 1 : 0]; this.stage++; }
    }
    if (this.stage === 2) { for (let c = 0; c < 2; c++) { if (c && this.refl[1] === this.refl[0]) { continue; } for (let i = 0; i < 6; i++) { this.cuF[c][i].bind(); gl.clear(gl.DEPTH_BUFFER_BIT); this.drawBake(this.statics[0], this.cubeVP(this.refl[c].p, i), this.refl[c].p, 1, 1); } this.cu[c].genMips(); } this.stage = 3; this.begin(); this.reset = 3; this.exReset = true; }
    return this.stage >= 3 ? 1 : (this.stage * P.tot + P.i) / (2 * P.tot + 1);
  },
  shadow(dyn) { this.shF.bind(); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.2, 2); P_dep.use({ uVP: this.shM }); for (const g of this.statics) g.draw(); if (dyn.length) { P_depD.use({ uVP: this.shM, uDyn: this.dyn }); for (const d of dyn) if (!d.noShadow) { P_depD.u.uBase(d.base); d.geo.draw(); } } gl.disable(gl.POLYGON_OFFSET_FILL); this.begin(); },

  marks(L, vpn, W, H, k) {
    this.mk.bind(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.CULL_FACE); P_mark.use({ uVP: vpn, uDyn: this.dyn, uD: this.dep, uZ: [.03, 220] }); for (const m of L) { P_mark.set({ uC: [m.c[0] * m.a, m.c[1] * m.a, m.c[2] * m.a, m.a] }); P_mark.u.uBase(m.base); m.geo.draw(); } this.begin();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const r = Math.max(1.4, H / 440); P_line.use({ uT: this.mk.colors[0], uPx: [r / W, r / H], uK: k }); drawTri(); this.begin();
  },
  /* ── 一幀 ── cam:{p,q,tan}, draws:[{geo,base,vm}], fwd(ctx) 繪製透明物, dist(ctx) 繪製扭曲 */
  render(cam, draws, o) {
    const W = o.W, H = o.H, w = Math.max(64, Math.round(W * this.scale)), h = Math.max(64, Math.round(H * this.scale)); this.resize(w, h); const f = this.frame++, asp = w / h, n = .03, fr = 220; this.gt = o.gt || 0;
    const hl = (i, b) => { let q = 1, r = 0; while (i) { q /= b; r += q * (i % b); i = i / b | 0; } return r; }, jx = (hl(f % 8 + 1, 2) - .5) / w * 2, jy = (hl(f % 8 + 1, 3) - .5) / h * 2;
    const view = M4.look(cam.p, V.add(cam.p, Q.rot(cam.q, [0, 0, -1])), Q.rot(cam.q, [0, 1, 0])), P0 = M4.persp(cam.tan, asp, n, fr), P1 = P0.slice(); P1[8] -= jx; P1[9] -= jy; const vpn = M4.mul(P0, view), vp = M4.mul(P1, view), vpp = this.pvp || vpn, ivp = M4.inv(vp), ivpn = M4.inv(vpn); if (this.reset > 0) this.pvp = null;
    const st = draws.filter(d => !d.glass); this.shadow(st.filter(d => !d.vm)); const rec = { uD: this.dep, uIVP: ivp, uZ: [n, fr] }, res = [w, h], common = { uVP: vp, uVPn: vpn, uVPp: vpp, uEye: cam.p, uRim: this.env.rim || [1, 1.05, 1.15], ...this.matU() };
    this.gb.bind(); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.CULL_FACE);
    P_gbD.use(common); P_gbD.set({ uDyn: this.dyn }); gl.depthRange(0, .02); for (const d of st) if (d.vm) { P_gbD.u.uBase(d.base); d.geo.draw(); } gl.depthRange(0, 1); for (const d of st) if (!d.vm) { P_gbD.u.uBase(d.base); d.geo.draw(); }
    P_gb.use(common); for (const g of this.statics) g.draw(); this.begin();
    const [g0, g1, g2, g3] = this.gb.colors, tan = [cam.tan * asp, cam.tan];
    this.ao.bind(); P_ao.use({ ...rec, uN1: g1, uView: view, uTan: tan, uRes: res, uFr: f % 64 }); drawTri(); const hx = this.ao.w, hy = this.ao.h; this.ao2.bind(); P_aob.use({ uT: this.ao.colors[0], uPx: [1 / hx, 0] }); drawTri(); this.ao.bind(); P_aob.use({ uT: this.ao2.colors[0], uPx: [0, 1 / hy] }); drawTri();
    this.ssr.bind(); P_ssr.use({ ...rec, uN1: g1, uA0: g0, uPrev: this.h0.colors[0], uVPn: vpn, uVPp: vpp, uEye: cam.p, uRes: res, uFr: f % 64 }); drawTri();
    this.vol.bind(); P_vol.use({ ...rec, ...this.giU(), ...this.keyU(), uEye: cam.p, uRes: res, uFr: f % 64, uHaze: this.env.haze, uGT: this.gt, uNz: this.nz }); drawTri();
    const lp = new Float32Array(96), lc = new Float32Array(96), ls = this.lights.slice(0, 24); ls.forEach((l, i) => { lp.set([...l.p, l.r], i * 4); lc.set([...l.c, 0], i * 4); });
    this.li.bind(); P_lit.use({ uVe: g3, ...rec, ...this.giU(), ...this.keyU(), ...this.skyU(), uA0: g0, uN1: g1, uE2: g2, uAO: this.ao.colors[0], uSSR: this.ssr.colors[0], uVol: this.vol.colors[0], uR0: this.cu[0], uR1: this.cu[this.refl[1] === this.refl[0] ? 0 : 1], uRp: this.refl.flatMap(r => [...r.p, 1]), uBx0: this.refl.flatMap(r => r.lo), uBx1: this.refl.flatMap(r => r.hi), uEye: cam.p, uRes: res, uFr: f % 64, uLp: lp, uLc: lc, uNl: ls.length, uGiK: this.env.gi || 1.8, uVmA: this.env.vm ?? .25 }); drawTri();
    const ctx = { vp, vpn, view, eye: cam.p, right: Q.rot(cam.q, [1, 0, 0]), up: Q.rot(cam.q, [0, 1, 0]), res, rec, f }; this.liD.bind(); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); if (o.fwd) o.fwd(ctx, draws.filter(d => d.glass)); gl.depthMask(true); if (o.fx) { this.li.bind(); gl.disable(gl.DEPTH_TEST); o.fx(ctx); } this.begin();
    this.di.bind(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); if (o.dist) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); o.dist(ctx); this.begin(); }
    [this.h0, this.h1] = [this.h1, this.h0]; this.h0.bind(); P_taa.use({ uCur: this.li.colors[0], uHist: this.h1.colors[0], uD: this.dep, uVe: g3, uIVP: ivpn, uVPp: vpp, uRes: res, uReset: this.reset > 0 ? 1 : 0 }); drawTri(); if (this.reset > 0) this.reset--;
    this.mb.bind(); P_mb.use({ uT: this.h0.colors[0], uVe: g3, uD: this.dep, uRes: res, uAmt: o.blur ?? .6, uIVP: ivpn, uVPp: vpp }); drawTri();
    let s = this.mb.colors[0]; this.bl.forEach((b, i) => { b.bind(); P_down.use({ uT: s, uPx: [1 / s.w, 1 / s.h], uK: i ? 0 : 1 }); drawTri(); s = b.colors[0]; }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = this.bl.length - 1; i > 0; i--) { const t = this.bl[i].colors[0]; this.bl[i - 1].bind(); P_up.use({ uT: t, uPx: [1 / t.w, 1 / t.h], uW: .95 }); drawTri(); } gl.disable(gl.BLEND);
    this.ex.reverse(); this.ex[0].bind(); P_exp.use({ uT: this.bl[4].colors[0], uP: this.ex[1].colors[0], uK: this.exReset ? 1 : .05 }); drawTri(); this.exReset = false;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); P_fin.use({ uEx: this.ex[0].colors[0], uKey: this.env.key ?? -2.6, uInk: this.env.ink || [1.0, .985, .95], uT: this.mb.colors[0], uB: this.bl[0].colors[0], uDi: this.di.colors[0], uNz: this.nz, uFr: f % 64, uExp: this.env.exp * (o.exp ?? 1), uCon: this.env.con || 1.25, uSat: this.env.sat || 1.35, uTint: this.env.tint || [1, 1, 1], uSlow: o.slow || 0, uFlash: o.flash || 0, uFlashC: o.flashC || [1, 1, 1], uDead: o.dead || 0, uFade: o.fade || 0, uPunch: o.punch || 0, uRes: res }); drawTri();
    if (o.mark && o.mark.length) this.marks(o.mark, vpn, W, H, 1 - (o.fade || 0));
    this.pvp = vpn; this.ctx = ctx;
  }
};
