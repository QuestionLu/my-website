'use strict';
/* 共用 GLSL 片段 */
GLSL.hash = `
uvec3 pcg3(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 h33u(uvec3 p){return vec3(pcg3(p))*(1./4294967295.);}
vec3 h33(ivec3 p){return h33u(uvec3(p));}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;
GLSL.noise = `
#include hash
// 梯度噪聲，回傳 (值, 導數)
vec4 gnd(ivec3 ip,vec3 f){
  vec3 u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.);
  vec3 a=h33(ip)*2.-1.,b=h33(ip+ivec3(1,0,0))*2.-1.,c=h33(ip+ivec3(0,1,0))*2.-1.,d=h33(ip+ivec3(1,1,0))*2.-1.;
  vec3 e=h33(ip+ivec3(0,0,1))*2.-1.,g=h33(ip+ivec3(1,0,1))*2.-1.,h=h33(ip+ivec3(0,1,1))*2.-1.,k=h33(ip+ivec3(1,1,1))*2.-1.;
  float va=dot(a,f),vb=dot(b,f-vec3(1,0,0)),vc=dot(c,f-vec3(0,1,0)),vd=dot(d,f-vec3(1,1,0));
  float ve=dot(e,f-vec3(0,0,1)),vf=dot(g,f-vec3(1,0,1)),vg=dot(h,f-vec3(0,1,1)),vh=dot(k,f-vec3(1,1,1));
  float v=va+u.x*(vb-va)+u.y*(vc-va)+u.z*(ve-va)+u.x*u.y*(va-vb-vc+vd)+u.y*u.z*(va-vc-ve+vg)+u.z*u.x*(va-vb-ve+vf)+(-va+vb+vc-vd+ve-vf-vg+vh)*u.x*u.y*u.z;
  vec3 dv=a+u.x*(b-a)+u.y*(c-a)+u.z*(e-a)+u.x*u.y*(a-b-c+d)+u.y*u.z*(a-c-e+h)+u.z*u.x*(a-b-e+g)+(-a+b+c-d+e-g-h+k)*u.x*u.y*u.z
    +du*(vec3(vb,vc,ve)-va+u.yzx*vec3(va-vb-vc+vd,va-vc-ve+vg,va-vb-ve+vf)+u.zxy*vec3(va-vb-ve+vf,va-vb-vc+vd,va-vc-ve+vg)+u.yzx*u.zxy*(-va+vb+vc-vd+ve-vf-vg+vh));
  return vec4(v,dv);
}
float gn(vec3 p){vec3 i=floor(p);return gnd(ivec3(i),p-i).x;}
vec4 gnp(vec3 p){vec3 i=floor(p);return gnd(ivec3(i),p-i);}
float fbm(vec3 p,int o){float a=.5,s=0.;for(int i=0;i<o;i++){s+=a*gn(p);p=p*2.03+17.1;a*=.5;}return s;}
`;
GLSL.color = `
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
// 黑體輻射色（正規化亮度），T 單位 K
vec3 blackbody(float T){
  T=clamp(T,900.,60000.);float t=T/100.;vec3 c;
  // 由 CIE 1931 色度近似（Kim et al. 2002）轉線性 sRGB
  float x=T<4000.?(-.2661239e9/(T*T*T)-.2343589e6/(T*T)+.8776956e3/T+.179910):(-3.0258469e9/(T*T*T)+2.1070379e6/(T*T)+.2226347e3/T+.240390);
  float y=T<2222.?(-1.1063814*x*x*x-1.34811020*x*x+2.18555832*x-.20219683):T<4000.?(-.9549476*x*x*x-1.37418593*x*x+2.09137015*x-.16748867):(3.0817580*x*x*x-5.87338670*x*x+3.75112997*x-.37001483);
  vec3 X=vec3(x/y,1.,(1.-x-y)/y);
  c=mat3(3.2404542,-.9692660,.0556434,-1.5371385,1.8760108,-.2040259,-.4985314,.0415560,1.0572252)*X;
  return max(c,0.);
}
`;
/* 球殼幾何：以高度而非半徑計算，避免單精度相減誤差 */
GLSL.shell = `
// r:相機距球心, b:dot(ro,rd), alt:相機高度, h:球殼高度, R:基準半徑
vec2 shellHit(float r,float b,float alt,float h,float R){
  float c=(alt-h)*(r+R+h),d=b*b-c;if(d<0.)return vec2(1e30,-1e30);
  float s=sqrt(d);float q=b>0.?-b-s:-b+s;float t0=q,t1=c/q;return t0<t1?vec2(t0,t1):vec2(t1,t0);
}
float altAt(float r,float b,float alt,float t){float n=sqrt(max(r*r+2.*b*t+t*t,1e-9));return alt+t*(2.*b+t)/(r+n);}
`;
