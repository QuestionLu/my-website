'use strict';
/* ═════════ 後製：時間性反鋸齒、泛光、自動曝光、色調映射 ═════════ */
const P_taa = FULL('taa', `
uniform sampler2D uCur,uHist,uDist;uniform mat3 uCam;uniform mat4 uPrevVP;uniform vec2 uTan,uRes;uniform vec3 uMove;uniform float uK;out vec4 o;
vec3 Y(vec3 c){return vec3(.25*c.r+.5*c.g+.25*c.b,.5*c.r-.5*c.b,-.25*c.r+.5*c.g-.25*c.b);}vec3 RGB(vec3 c){float t=c.x-c.z;return vec3(t+c.y,c.x+c.z,t-c.y);}
vec3 tm(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));}vec3 itm(vec3 c){return c/max(1.-max(c.r,max(c.g,c.b)),1e-4);}
vec3 hist(vec2 uv){vec2 p=uv*uRes,c=floor(p-.5)+.5,f=p-c;vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2;
  if(textureSize(uHist,0)!=ivec2(uRes))return texture(uHist,uv).rgb;
  vec2 t0=(c-1.)/uRes,t3=(c+2.)/uRes,t12=(c+w2/w12)/uRes;
  vec3 r=texture(uHist,vec2(t12.x,t0.y)).rgb*w12.x*w0.y+texture(uHist,vec2(t0.x,t12.y)).rgb*w0.x*w12.y+texture(uHist,t12).rgb*w12.x*w12.y+texture(uHist,vec2(t3.x,t12.y)).rgb*w3.x*w12.y+texture(uHist,vec2(t12.x,t3.y)).rgb*w12.x*w3.y;
  float w=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y;return max(r/w,0.);}
void main(){ivec2 q=ivec2(gl_FragCoord.xy),mx=ivec2(uRes)-1;vec3 m1=vec3(0),m2=vec3(0),cur=vec3(0);float D=1e30;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ivec2 p=clamp(q+ivec2(i,j),ivec2(0),mx);vec3 c=Y(tm(texelFetch(uCur,p,0).rgb*uK));m1+=c;m2+=c*c;if(i==0&&j==0)cur=c;D=min(D,texelFetch(uDist,p,0).r);}
  m1/=9.;m2=sqrt(max(m2/9.-m1*m1,0.));
  vec3 rd=normalize(uCam*vec3((vUv*2.-1.)*uTan,-1.));vec3 w=D>1e20?rd:rd*D+uMove;vec4 cp=uPrevVP*vec4(w,D>1e20?0.:1.);vec2 uv=cp.xy/cp.w*.5+.5;
  float a=.09;if(cp.w<=0.||any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(1))))a=1.;
  vec3 h=Y(tm(hist(uv)*uK));vec3 lo=m1-m2*1.35,hi=m1+m2*1.35;vec3 cl=clamp(h,lo,hi);a=mix(a,min(a*2.5,1.),clamp(length(h-cl)*6.,0.,1.)*.6);
  o=vec4(itm(max(RGB(mix(cl,cur,a)),0.))/uK,1.);if(any(isnan(o))||any(isinf(o)))o=vec4(0,0,0,1);}`);
const P_down = FULL('down', `uniform sampler2D uT;uniform vec2 uPx;uniform float uKaris;out vec4 o;
vec3 g(vec2 d){vec3 c=min(texture(uT,vUv+d*uPx).rgb,vec3(4e4));return c;}float w(vec3 c){return uKaris>0.?1./(1.+max(c.r,max(c.g,c.b))*uKaris):1.;}
void main(){vec3 a=g(vec2(-1,-1)),b=g(vec2(1,-1)),c=g(vec2(-1,1)),d=g(vec2(1,1)),e=g(vec2(0));float wa=w(a),wb=w(b),wc=w(c),wd=w(d),we=w(e)*2.;o=vec4((a*wa+b*wb+c*wc+d*wd+e*we)/(wa+wb+wc+wd+we),1.);}`);
const P_up = FULL('up', `uniform sampler2D uT;uniform vec2 uPx;uniform float uW;out vec4 o;void main(){vec3 s=vec3(0);s+=texture(uT,vUv+vec2(-1,-1)*uPx).rgb+texture(uT,vUv+vec2(1,-1)*uPx).rgb+texture(uT,vUv+vec2(-1,1)*uPx).rgb+texture(uT,vUv+vec2(1,1)*uPx).rgb;s+=2.*(texture(uT,vUv+vec2(1,0)*uPx).rgb+texture(uT,vUv+vec2(-1,0)*uPx).rgb+texture(uT,vUv+vec2(0,1)*uPx).rgb+texture(uT,vUv+vec2(0,-1)*uPx).rgb);s+=4.*texture(uT,vUv).rgb;o=vec4(s/16.*uW,1.);}`);
const P_lum = FULL('lum', `uniform sampler2D uT,uP;uniform float uA;uniform vec2 uLim;out vec4 o;
void main(){float s=0.,w=0.;for(int y=0;y<14;y++)for(int x=0;x<20;x++){vec2 u=(vec2(x,y)+.5)/vec2(20.,14.);vec3 c=texture(uT,u).rgb;float l=dot(c,vec3(.2126,.7152,.0722));vec2 d=u-.5;float k=exp(-dot(d,d)*4.);s+=log2(clamp(l,1e-5,2e3))*k;w+=k;}
  float L=exp2(s/w),t=clamp(.6/pow(L,.8),uLim.x,uLim.y),p=texelFetch(uP,ivec2(0),0).r;if(!(p>0.))p=t;o=vec4(exp2(mix(log2(p),log2(t),uA)),L,0,1);}`);
const P_final = FULL('final', `
#include hash
uniform sampler2D uT,uB,uE;uniform float uFrame,uFadeW,uFadeB,uExpo,uCon;uniform vec2 uRes,uRt;out vec4 o;
// AgX（Troy Sobotka）近似
vec3 agx(vec3 v){const mat3 m=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
  v=m*v;v=clamp(log2(max(v,1e-10)),-12.47393,4.026069);v=(v+12.47393)/16.5;vec3 x2=v*v,x4=x2*x2;return 15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;}
vec3 agxI(vec3 v){const mat3 m=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);return m*v;}
void main(){float E=texelFetch(uE,ivec2(0),0).r*uExpo;vec2 d=vUv-.5;vec3 c=texture(uT,vUv).rgb;
  // 銳化在壓縮後的亮度空間進行，避免高反差邊緣出現黑圈
  vec2 px=1./uRt;
  #define SQ(v) (v)/(1.+max((v).r,max((v).g,(v).b))*E)
  vec3 c0=SQ(c),s1=SQ(texture(uT,vUv+vec2(px.x,0)).rgb),s2=SQ(texture(uT,vUv-vec2(px.x,0)).rgb),s3=SQ(texture(uT,vUv+vec2(0,px.y)).rgb),s4=SQ(texture(uT,vUv-vec2(0,px.y)).rgb);
  vec3 lo=min(c0,min(min(s1,s2),min(s3,s4))),hi=max(c0,max(max(s1,s2),max(s3,s4)));c0=clamp(c0+(c0-(s1+s2+s3+s4)*.25)*.6,lo,hi);
  c=c0/max(1.-max(c0.r,max(c0.g,c0.b))*E,1e-4);
  c=c+texture(uB,vUv).rgb*.045;c*=E;c*=1.-dot(d,d)*.62;
  c=agx(c);float L=dot(c,vec3(.2126,.7152,.0722));c=max(L+(c-L)*1.46,0.);c=max(c-.012,0.)*1.02;c=pow(c,vec3(uCon));c=agxI(c);c=clamp(c,0.,1.);
  c=pow(c,vec3(1.));c=mix(c,vec3(1),uFadeW);c*=1.-uFadeB;c+=(ign(gl_FragCoord.xy+uFrame*3.1)-.5)*(1.6/255.);o=vec4(c,1.);}`);

const Post = {
  resize(w, h) {
    const T = o => mkTex({ w, h, ...o }); if (this.w === w && this.h === h) return; if (this.w && this.valid) { if (this.carry) this.carry.free(); this.carry = this.h0.colors[0]; this.h0.colors = []; } this.dispose(); this.w = w; this.h = h;
    this.depth = T({ fmt: 'depth', filter: 'nearest' }); this.cA = T({}); this.cB = T({}); this.dA = T({ fmt: 'r32f', filter: 'nearest' }); this.dB = T({ fmt: 'r32f', filter: 'nearest' });
    this.A = mkFbo([this.cA, this.dA], this.depth); this.B = mkFbo([this.cB, this.dB]); this.A2 = mkFbo([this.cA, this.dA]); this.Ac = mkFbo([this.cA]);
    this.h0 = mkFbo([T({})]); this.h1 = mkFbo([T({})]); this.valid = false;
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2); this.cl = mkFbo([mkTex({ w: hw, h: hh }), mkTex({ w: hw, h: hh, fmt: 'r32f', filter: 'nearest' })]); this.gal = mkFbo([mkTex({ w: hw, h: hh })]);
    this.bloom = []; let a = w, b = h; for (let i = 0; i < 7; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.bloom.push(mkFbo([mkTex({ w: a, h: b })])); }
    if (!this.e0) { this.e0 = mkFbo([mkTex({ w: 1, fmt: 'rgba16f', filter: 'nearest' })]); this.e1 = mkFbo([mkTex({ w: 1, fmt: 'rgba16f', filter: 'nearest' })]); for (const e of [this.e0, this.e1]) { e.bind(); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); } }
  },
  dispose() { if (!this.w) return; for (const f of [this.A, this.B, this.A2, this.Ac, this.h0, this.h1, this.cl, this.gal, ...this.bloom]) { f.colors.forEach(c => c.free()); f.free(); } this.depth.free(); },
  run(st) { // st: {src, dist, cam, tan, prevVP, move, dt, frame, fadeW, fadeB, expo, lim, W, H}
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(GLX.vao);
    [this.h0, this.h1] = [this.h1, this.h0]; [this.e0, this.e1] = [this.e1, this.e0];
    this.h0.bind(); P_taa.use({ uCur: st.src, uHist: this.valid ? this.h1.colors[0] : this.carry || st.src, uDist: st.dist, uCam: st.cam, uPrevVP: st.prevVP, uTan: st.tan, uRes: [this.w, this.h], uMove: st.move, uK: st.k }); drawTri(); this.valid = true; if (this.carry) { this.carry.free(); this.carry = null; } // 換解析度時沿用上一幀，畫面不閃
    let s = this.h0.colors[0]; this.bloom.forEach((b, i) => { b.bind(); P_down.use({ uT: s, uPx: [1 / s.w, 1 / s.h], uKaris: i ? 0 : .02 }); drawTri(); s = b.colors[0]; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.bloom.length - 1; i > 0; i--) { const t = this.bloom[i].colors[0]; this.bloom[i - 1].bind(); P_up.use({ uT: t, uPx: [1 / t.w, 1 / t.h], uW: .92 }); drawTri(); }
    gl.disable(gl.BLEND);
    this.e0.bind(); P_lum.use({ uT: this.bloom[3].colors[0], uP: this.e1.colors[0], uA: st.snap ? 1 : 1 - Math.exp(-st.dt * 1.6), uLim: st.lim }); drawTri();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, st.W, st.H);
    P_final.use({ uT: this.h0.colors[0], uB: this.bloom[0].colors[0], uE: this.e0.colors[0], uFrame: st.frame % 64, uFadeW: st.fadeW, uFadeB: st.fadeB, uRes: [st.W, st.H], uRt: [this.w, this.h], uExpo: st.expo, uCon: st.con }); drawTri();
  }
};
