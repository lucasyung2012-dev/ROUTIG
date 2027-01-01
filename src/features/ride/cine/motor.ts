// @ts-nocheck
/*
 * CINE: o motor da paisagem em pixel. É desenho puro, sem bibliotecas, e não conhece o app.
 * Cada parte abaixo é um arquivo do motor, copiado inteiro e sem mudança; por isso as linhas longas e os nomes curtos.
 * Tudo mora dentro de uma função, para os nomes curtos não vazarem para o resto do app.
 * Versão nova do motor: troque o que está entre "==== nome.js ====" e o próximo "====" pelo arquivo novo, na mesma ordem.
 * O app só fala com ele por `cine/index.ts`.
 */
export function criarMotor() {
// ==== base.js ====
// BASE: números, ruído, tela de pixels, materiais, luz por hora.
const BY=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5].map(v=>(v+.5)/16-.5);
const cl=(v,a=0,b=1)=>v<a?a:v>b?b:v, sm=t=>t*t*(3-2*t), lerp=(a,b,k)=>a+(b-a)*k, mod=(a,n)=>((a%n)+n)%n;
const ease=k=>k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2, passo=(a,b,x)=>sm(cl((x-a)/(b-a)));
const hx=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)), mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
const h2=(x,y)=>{let n=Math.imul(x|0,374761393)+Math.imul(y|0,668265263);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967296};
const pn=(x,y,p)=>{const a=Math.floor(x),b=Math.floor(y),u=sm(x-a),v=sm(y-b),A=mod(a,p),B=mod(a+1,p);return(h2(A,b)*(1-u)+h2(B,b)*u)*(1-v)+(h2(A,b+1)*(1-u)+h2(B,b+1)*u)*v};
const pf=(x,y,p,o=4)=>{let s=0,a=.5,n=0;for(let i=0;i<o;i++){s+=pn(x,y+i*37.7,p)*a;n+=a;x*=2;y*=2;p*=2;a*=.5}return s/n};
const rf=(x,y,p,o=5)=>{let s=0,a=1,n=0;for(let i=0;i<o;i++){s+=(1-Math.abs(pn(x,y+i*31.3,p)*2-1))*a;n+=a;x*=2;y*=2;p*=2;a*=.48}return s/n};
const di=(x,y)=>BY[(y&3)*4+(x&3)];
const pk=c=>(255<<24|c[2]<<16|c[1]<<8|c[0])>>>0;
// quadro
let W=293,H=633,HZ=342,RD=444,LT=378,BX0=.34,F=new Uint32Array(W*H),T0=0;
const mx=(c,d,a)=>{a|=0;const b=256-a;return(255<<24|((((c&0xff00ff)*b+(d&0xff00ff)*a)/256)&0xff00ff)|((((c>>>8&255)*b+(d>>>8&255)*a)>>8)<<8))>>>0};
const ad=(c,d,a)=>{let r=(c&255)+((d&255)*a>>8),g=(c>>>8&255)+((d>>>8&255)*a>>8),b=(c>>>16&255)+((d>>>16&255)*a>>8);return(255<<24|(b>255?255:b)<<16|(g>255?255:g)<<8|(r>255?255:r))>>>0};
const px=(x,y,c)=>{x|=0;y|=0;if(x>=0&&y>=0&&x<W&&y<H)F[y*W+x]=c};
const pa=(x,y,c,a)=>{x|=0;y|=0;if(x>=0&&y>=0&&x<W&&y<H){const i=y*W+x;F[i]=ad(F[i],c,a)}};
const pm=(x,y,c,a)=>{x|=0;y|=0;if(x>=0&&y>=0&&x<W&&y<H){const i=y*W+x;F[i]=mx(F[i],c,a)}};
const rc=(x,y,w,h,c)=>{for(let b=0;b<h;b++)for(let a=0;a<w;a++)px(x+a,y+b,c)};
const lin=(x0,y0,x1,y1,f)=>{const n=Math.max(1,Math.abs(x1-x0),Math.abs(y1-y0))|0;for(let i=0;i<=n;i++)f(Math.round(x0+(x1-x0)*i/n),Math.round(y0+(y1-y0)*i/n),i/n)};
const brilho=(cx,cy,r,c,f,ry=1)=>{const x0=Math.max(0,cx-r|0),x1=Math.min(W-1,cx+r|0),y0=Math.max(0,cy-r*ry|0),y1=Math.min(H-1,cy+r*ry|0);for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const dx=(x-cx)/r,dy=(y-cy)/(r*ry),d=dx*dx+dy*dy;if(d<1){const k=(1-d)*(1-d)*f*256+di(x,y)*14;if(k>3){const i=y*W+x;F[i]=ad(F[i],c,k|0)}}}};
// materiais: [cor, cor acesa, limiar de escuro para acender]
const M={},MC=[null],ME=[null];const mat=(n,c,e,t)=>{M[n]=MC.length;MC.push(hx(c));ME.push(e?[hx(e),t]:null)};
`rock 8a8794;rock2 6d6a7c;cliff 9a8878;snow f3f6fb;pine 3a6a50;pine2 2e5646;pine3 4a7a4e;leaf 57864a;leaf2 76a24e;out c98a3c;grass 76a052;grass2 90b25a;grass3 5f8c4c;dry c2b06a;earth 8f6e4e;sand d6bf90;trunk 634636;wood 946841;wood2 704a30;wall ece2cc;wall2 cdb99e;wall3 bf9078;wall4 a7b0b8;wall5 d8a978;roof bd5a40;roof2 85493b;slate 545c72;asph 575763;asph2 666672;asph3 4a4a56;line eadfb4;white f6f2e8;metal a5aeb8;iron 3f4554;conc b2afa9;conc2 918f9a;conc3 73727f;glass 7ba0b5;glass2 557a90;water 44839f;water2 2f6a8a;foam e6f4f5;red cf4431;orange e3701c;orange2 b9520f;cream f8ebcb;cream2 dccba4;yellow f5c624;black 181620;tire 1b1a24;skin d9a078;hair 2f2019;shirt 3377ba;jeans 35466a;bag c23f4e;case 33272e;fl1 ea7f95;fl2 f4d562;fl3 b990da;brick a9604a;teal 46918c;pink d68a94;blue 4468a8;green 4a8f5c;gold d9a94a;mus 7c3b52;field a8b85c;field2 c9b866;field3 7f9a4a;tent 3f7a5e;suit 7a4a2e;suit2 34586e`.split(';').forEach(s=>{const[a,b]=s.split(' ');mat(a,'#'+b)});
['#7f97a8','#7389a0','#8ca3b0','#6b8298','#7f97a8','#748ba0'].forEach((c,i)=>mat('w'+i,c,['#ffd27a','#ffbe5c','#ffe0a0','#ffc768','#ffb04e','#ffe9bd'][i],[.18,.3,.42,.55,.7,.97][i]));
['#7b9cb2','#86a6ba','#6f8fa6'].forEach((c,i)=>mat('c'+i,c,['#a9dcff','#d6f0ff','#86b8f0'][i],[.3,.5,.8][i]));
mat('lamp','#e8e4d4','#ffe6a8',.2);mat('lampb','#dfe8ec','#dff4ff',.2);mat('neon','#d86a8a','#ff7aa8',.15);mat('neon2','#5fb0b8','#7af0f0',.15);mat('tela','#8fb0c8','#bfe4ff',.1);
mat('bw','#ffe2a0','#ffd883',0);mat('bw2','#fff0c8','#ffefc0',0);mat('bw3','#e8b468','#eeb05a',0);mat('bsil','#5a3628','#5a3324',0);mat('farol','#fffbe8','#fffbe0',0);mat('traz','#a8342a','#ff4a34',.2);
const NM=MC.length;
class Tile{constructor(w,h,loop=0){this.w=w;this.h=h;this.loop=loop;this.d=new Uint16Array(w*h);this.v=[]}
 set(x,y,m,s=1,z=0){x=Math.floor(x);y=Math.floor(y);if(y<0||y>=this.h)return this;if(this.loop)x=mod(x,this.w);else if(x<0||x>=this.w)return this;this.d[y*this.w+x]=m?m|(s<<7)|(z<<9):0;return this}
 get(x,y){x=Math.floor(x);y=Math.floor(y);if(y<0||y>=this.h)return 0;if(this.loop)x=mod(x,this.w);else if(x<0||x>=this.w)return 0;return this.d[y*this.w+x]}
 r(x,y,w,h,m,s=1,z=0){for(let b=0;b<h;b++)for(let a=0;a<w;a++)this.set(x+a,y+b,m,s,z);return this}
 l(x0,y0,x1,y1,m,s=1,z=0){lin(x0,y0,x1,y1,(x,y)=>this.set(x,y,m,s,z));return this}
 c(cx,cy,r,m,s=1,z=0){for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++)if(x*x+y*y<=r*r+r*.6)this.set(cx+x,cy+y,m,s,z);return this}
 sh(x,y,s){const i=this.get(x,y);if(i)this.set(x,y,i&127,s,i>>9)}
 b(t,x,y){for(let b=0;b<t.h;b++)for(let a=0;a<t.w;a++){const i=t.d[b*t.w+a];if(i)this.set(x+a,y+b,i&127,i>>7&3,i>>9)}return this}}
// luz por hora
const P0={noite:{sky:'#060818 #080b20 #0b102b #0f1739 #152148 #1b2b59 #223565 #2b4273 #37527f',near:'#04050f',haze:'#33507f',cl:'#3d568c',cs:'#1a2750',sun:'#e8f0ff',rim:'#8fb0ea',amb:[.19,.24,.44],dir:[.44,.56,.88],sil:.42,hzm:.85,D:1},
aurora:{sky:'#29447f #3a5f9a #5480b4 #749fc6 #98bfd3 #bdd6d6 #dfddca #f5dfb8 #ffd09a',near:'#12263a',haze:'#d3cbc4',cl:'#fff0dc',cs:'#a9b4cc',sun:'#fffbe6',rim:'#ffe6b8',amb:[.42,.48,.66],dir:[1.02,.86,.74],sil:.34,hzm:.9,D:.3},
dia:{sky:'#2d69a6 #3c7ab3 #4f8cbf #669fca #7fb0d2 #99c1d8 #b3d0dc #cbdcdc #dfe5d8',near:'#1b3140',haze:'#afcbd8',cl:'#fdfaf0',cs:'#a9c0d2',sun:'#fffdf0',rim:'#fff6d8',amb:[.50,.60,.76],dir:[1.02,1.0,.90],sil:.06,hzm:.74,D:0},
ouro:{sky:'#1b1546 #2c1d5e #4a2873 #74347f #a5427d #d75a6b #f27f55 #fbaa55 #ffd27a',near:'#150d30',haze:'#e8745f',cl:'#ffa578',cs:'#8c3f74',sun:'#fff0b8',rim:'#ffb36b',amb:[.40,.28,.48],dir:[1.15,.74,.52],sil:.68,hzm:1,D:.42},
crep:{sky:'#0c0d2c #15133f #241a55 #3b2468 #5b3074 #833e76 #ac526f #cf7065 #e6975f',near:'#0b0820',haze:'#8d4b72',cl:'#d87a78',cs:'#452a60',sun:'#ffd9a0',rim:'#e88f72',amb:[.26,.21,.42],dir:[.70,.46,.54],sil:.66,hzm:.95,D:.78}};
const PSP={noite:{sky:'#070918 #0a0e22 #0f142e #161b3c #21234a #322c56 #48365e #623f5f #7e4b5c',haze:'#4d3f64',cl:'#5b4a70',cs:'#201f42',rim:'#b79ad0'},ouro:{sky:'#201a50 #352463 #562f76 #80397f #ad4a79 #d6626a #ee835c #f9a95c #ffd190',haze:'#dc7a68'},dia:{sky:'#3a6c9e #4a7cab #5f8fb8 #78a2c4 #92b4cc #acc4d1 #c3d1d3 #d6dad0 #e6e0cc',haze:'#bccbd2'}};
const PAL={};const prep=p=>{const q={...p,sky:p.sky.split(' ').map(hx)};for(const k of['near','haze','cl','cs','sun','rim'])q[k]=hx(p[k]);return q};
PAL.serra={};PAL.sp={};for(const k in P0){PAL.serra[k]=prep(P0[k]);PAL.sp[k]=prep({...P0[k],...(PSP[k]||{})})}
const HORAS=[[0,'noite'],[4.5,'noite'],[5.8,'aurora'],[7.6,'dia'],[15.4,'dia'],[17.3,'ouro'],[18,'ouro'],[18.8,'crep'],[19.9,'noite'],[24,'noite']];
function luz(t,h,chuva){let i=0;while(i<HORAS.length-2&&h>=HORAS[i+1][0])i++;const a=PAL[t][HORAS[i][1]],b=PAL[t][HORAS[i+1][1]],k=sm(cl((h-HORAS[i][0])/(HORAS[i+1][0]-HORAS[i][0])));const o={};for(const n of['near','haze','cl','cs','sun','rim','amb','dir'])o[n]=mix(a[n],b[n],k);o.sky=a.sky.map((c,j)=>mix(c,b.sky[j],k));for(const n of['sil','hzm','D'])o[n]=lerp(a[n],b[n],k);
 if(chuva){const g=v=>{const m=(v[0]*.3+v[1]*.5+v[2]*.2);return mix(v,[m*.86,m*.95,m*1.1],.55).map(q=>q*lerp(.72,.9,o.D))};o.sky=o.sky.map(g);o.haze=g(o.haze);o.cl=g(o.cl);o.cs=g(o.cs);o.rim=mix(o.rim,o.haze,.5);o.dir=mix(o.dir,o.amb,.55);o.D=Math.max(o.D,.34)}return o}
// tabela de cor: índice do desenho -> cor na hora. haze=quanto some no ar, sil=quanto vira silhueta
const SK=[1,.9,.62,.34],RK=[0,0,.2,.5];
function tab(L,P,{haze=0,zr=.5,sil=1,zn=8,min=0,esc=1,cab=1,frio=0}){const nr=P.near,hzc=P.haze,bb=[0,0,0];for(let m=1;m<NM;m++){const e=ME[m],b=MC[m],on=e&&P.D>=e[1]&&!(e[1]===0&&cab<.5&&m!==M.bsil);for(let s=0;s<4;s++)for(let z=0;z<zn;z++){const H_=cl(haze*P.hzm+z/7*zr);for(let c=0;c<3;c++){let v;if(on){v=lerp(e[0][c],hzc[c],H_*.55);if(e[1]===0&&P.D<.3)v=lerp(v,b[c]*P.dir[c]*.9,.35);v*=esc<1?lerp(esc,1,.5):1}else{let li=s===0?P.amb[c]:s===1?(P.amb[c]*.45+P.dir[c]*.55):P.dir[c]*(s===3?1.1:1);li=Math.max(li,min);let q=(e&&e[1]===0?b[c]*.28:b[c])*li*esc;q=lerp(q,nr[c],P.sil*sil*SK[s]);q=lerp(q,hzc[c],H_);v=lerp(q,P.rim[c],RK[s]*(1-H_*.5)*(.35+P.sil)*Math.min(1,sil+.3)*esc)}bb[c]=v>255?255:v}
 L[m|s<<7|z<<9]=(255<<24|bb[2]<<16|bb[1]<<8|bb[0])>>>0}}return L}
const nL=()=>new Uint32Array(4096);
// relevo de pedra pronto (0 sombra .. 3 brilho)
const REL=(()=>{const d=new Uint8Array(65536),f=(x,y)=>rf(x/32,y/32,8,5);for(let y=0;y<256;y++)for(let x=0;x<256;x++){const v=.5+(f(x-2,y+1)-f(x+2,y-1))*3.4+di(x,y)*.3;d[y<<8|x]=v<.27?0:v<.66?1:v<1.02?2:3}return d})();
// colar
function camada(T,L,off,y0){const w=T.w,mk=w-1,o=Math.floor(off)&mk,d=T.d;for(let r=Math.max(0,-y0);r<T.h&&r+y0<H;r++){let p=(r+y0)*W;const q=r*w;for(let x=0;x<W;x++,p++){const i=d[q+((x+o)&mk)];if(i)F[p]=L[i]}}}
function cola(T,x,yb,L,sw=0,flip=0,yc=1e9){x=Math.round(x-T.w/2);const y0=Math.round(yb)-T.h+1,w=T.w,d=T.d;if(x>=W+4||x+w<-4)return;const sx=Math.round(sw);for(let r=0;r<T.h;r++){const y=r+y0;if(y<0||y>=H||y>yc)continue;const f=1-r/T.h,o=x+(sx?Math.round(sx*f*f*1.3):0);let a=o<0?-o:0,b=o+w>W?W-o:w;let p=y*W+o+a,q=r*w;for(let c=a;c<b;c++,p++){const i=d[q+(flip?w-1-c:c)];if(i)F[p]=L[i]}}}
function colaZ(T,cx,yb,k,L,zb=0,yc=1e9,sh=0){const w=T.w*k,h=T.h*k,x0=cx-w/2,y0=yb-h,ik=1/k,d=T.d,tw=T.w;if(x0>W||x0+w<0||h<1)return;const ya=Math.max(0,Math.ceil(y0)),yz=Math.min(H-1,Math.floor(yb),yc);for(let y=ya;y<=yz;y++){const r=Math.min(T.h-1,(y-y0)*ik|0)*tw,o=x0+sh*(yb-y);const xa=Math.max(0,Math.ceil(o)),xz=Math.min(W-1,o+w-.01|0);let p=y*W+xa;for(let x=xa;x<=xz;x++,p++){const i=d[r+((x-o)*ik|0)];if(i)F[p]=L[(i&511)|zb]}}}

// ==== sprites.js ====
// DESENHOS: árvores, casas, gente, carros, ônibus (de lado, perto, de trás).
function pinheiro(T,cx,yb,h,sd,m=M.pine,z=0,g=.27){const tr=Math.max(3,Math.round(h/7)),tk=Math.max(1,h*.07|0);for(let j=0;j<tk+1;j++)for(let a=0;a<Math.max(1,h/18|0);a++)T.set(cx+a,yb-j,M.trunk,a?2:0,z);for(let j=0;j<h-tk;j++){const f=j/(h-tk),n=(j%tr)/tr,hf=f*g*h*(.5+.5*n)+.45,y=yb-h+1+j;for(let a=-Math.round(hf);a<=Math.round(hf);a++){const q=h2(a+sd*7,j+sd*13);if(Math.abs(a)>hf-.8&&q<.35&&h>9)continue;const v=a/(hf+.5)*.7+(q-.5)*.8+(n<.3?-.45:n>.75?.2:0);T.set(cx+a,y,m,v<-.32?0:v<.38?1:v<.95||h<14?2:3,z)}}}
function copa(T,cx,yb,h,sd,m=M.leaf,m2=M.leaf2,z=0){const th=h*.42,tw=Math.max(1,h/14);for(let j=0;j<th+2;j++)for(let a=-tw/2;a<tw/2;a++)T.set(cx+a+Math.sin(j*.3+sd)*.5,yb-j,M.trunk,a<0?0:2,z);const n=11+(h/8|0),R=h*.155;for(let i=0;i<n;i++){const an=i*2.4+sd,rr=Math.sqrt(1-(i+.5)/n)*h*.31,bx=cx+Math.cos(an)*rr*1.25,by=yb-h*.64+Math.sin(an)*rr*.78,r=R*(.6+h2(i,sd)*.5);for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){const d=(x*x+y*y)/(r*r);if(d>1||(d>.7&&h2(x+i*9|0,y+sd|0)<.4))continue;const q=h2(bx+x|0,by+y|0),v=(x-y*1.3)/r*.55+(q-.5)*.6+(bx-cx+(yb-h*.64-by))/h*.9-.08;T.set(bx+x,by+y,q>.66&&v>0?m2:m,v<-.28?0:v<.4?1:v<.85?2:3,z)}}}
function moita(w,h,sd,m=M.leaf,m2=M.grass2,fl=0){const T=new Tile(w,h);for(let i=0;i<w*.8;i++){const r=h*(.25+h2(i,sd)*.25),bx=r+h2(i,sd+1)*(w-2*r),by=h-r*(.7+h2(i,sd+2)*(h/r-1.6));for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++)if(x*x+y*y<r*r){const q=h2(bx+x|0,by+y|0),v=(x-y*1.3)/r*.5+(q-.5);T.set(bx+x,by+y,q>.55?m2:m,v<-.25?0:v<.45?1:2)}}if(fl)for(let i=0;i<w*.5;i++){const x=h2(i,sd+7)*w|0,y=h2(i,sd+8)*h|0;if(T.get(x,y)){T.set(x,y,fl,2);T.set(x+1,y,fl,1)}}return T}
function capim(w,h,sd,m=M.grass,fl=0){const T=new Tile(w,h);for(let i=0;i<w*.9;i++){const x=1+h2(i,sd)*(w-2),hh=h*(.45+h2(i,sd+1)*.55),b=(h2(i,sd+2)-.5)*w*.35;for(let j=0;j<hh;j++){const k=j/hh;T.set(x+b*k*k,h-1-j,m,k<.3?0:k<.7?1:2)}if(fl&&i%3===0){const fx=x+b,fy=h-hh;T.set(fx,fy,fl,2);T.set(fx+1,fy,fl,2);T.set(fx,fy-1,fl,2);T.set(fx,fy+1,fl,1)}}return T}
function pedra(w,h,sd,m=M.rock){const T=new Tile(w,h);for(let x=0;x<w;x++){const e=Math.pow(Math.sin(Math.PI*(x+.5)/w),.8)*h*(.62+pn(x*6/w,sd,99)*.42);for(let j=0;j<e;j++){const v=(x/w-.4)*1.1+(j/e-.5)*.9+(h2(x>>1,j+sd)-.5)*.7;T.set(x,h-1-j,m,v<-.3?0:v<.3?1:v<.75?2:3)}}for(let i=0;i<w*.4;i++)T.set(h2(i,sd)*w,h-1-h2(i,sd+3)*h*.3,M.grass3,1);return T}
function casa(T,x,yb,w,h,sd,z=0,big=0){const wl=[M.wall,M.wall2,M.wall3,M.wall5][h2(sd,1)*4|0],rf=h2(sd,2)>.4?M.roof:M.slate,rh=Math.round(w*.42);T.r(x,yb-h,w,h,wl,1,z);T.r(x+w-Math.max(1,w*.25|0),yb-h,Math.max(1,w*.25|0),h,wl,2,z);T.r(x,yb-h,1,h,wl,0,z);for(let j=0;j<rh;j++){const k=j/rh;const a=x-1+k*w*.28,b=x+w+1-k*w*.28;for(let i=a|0;i<b;i++)T.set(i,yb-h-j,rf,(i+j*3)%5===0?0:i>x+w*.6?2:1,z)}const c=x+w*.7|0;T.r(c,yb-h-rh-2,big?3:1,big?6:3,M.brick,1,z);const s=big?3:1,g=big?6:3;for(let y=yb-h+(big?3:1);y<yb-s;y+=g+ (big?2:0))for(let i=x+(big?3:1);i<x+w-s;i+=g){T.r(i,y,s,s,M['w'+(h2(i,y+sd)*5|0)],2,z);if(big)T.r(i,y+s,s,1,M.white,2,z)}T.r(x+(w*.45|0),yb-(big?7:2),big?4:1,big?7:2,M.wood2,1,z);return[c,yb-h-rh-3]}
function carro(c,k=1,dir=1){const w=Math.round(14*k),h=Math.round(5.4*k),T=new Tile(w,h+1);const g=h*.45|0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=x/w;if(y<g){const a=.2+.12*(1-y/g),b=.72+.1*(y/g);if(u>a&&u<b)T.set(x,y,y===0?c:(Math.abs(u-.47)<.04?c:M.glass2),y===0?3:2)}else T.set(x,y,c,y===g?2:y>h-2?0:1)}const r=Math.max(1,1.15*k|0);for(const u of[.2,.78]){T.c(w*u|0,h-r+ (k>1?0:1),r,M.tire,1);T.set(w*u,h-r+(k>1?0:1),M.metal,2)}T.r(w-1,g+1,1,Math.max(1,k|0),M.farol,2);T.r(0,g+1,1,Math.max(1,k|0),M.traz,2);return T}
function carroTras(c,frente){const T=new Tile(36,30);T.r(5,2,26,2,c,2).r(4,4,28,9,c,1).r(6,4,24,8,M.glass2,1);for(let i=0;i<9;i++)T.set(8+i,11-i,M.glass,3);T.r(1,13,34,12,c,1).r(1,13,34,1,c,3).r(30,14,5,10,c,2).r(1,24,34,2,M.iron,1).r(3,25,7,5,M.tire,1).r(26,25,7,5,M.tire,1);const m=frente?M.farol:M.traz;T.r(2,15,6,4,m,2).r(28,15,6,4,m,2).r(13,19,10,4,frente?M.iron:M.white,1);return T}
// gente na escala 10 px/m (17 px); passo 0..3
function pessoa(f=0,{camisa=M.shirt,cabelo=M.hair,item=0,costas=0}={}){const T=new Tile(18,24),x=8,b=23,lg=[[0,0],[2,-2],[0,0],[-2,2]][f],up=f%2?0:0;for(let j=0;j<7;j++){const k=j/6;T.r(x+Math.round(lg[0]*(1-k)*.9)-1+ (lg[0]?0:0),b-j,2,1,j===0?M.white:M.jeans,0);T.r(x+Math.round(lg[1]*(1-k)*.9)+1,b-j,2,1,j===0?M.white:M.jeans,2)}
 T.r(x-1,b-13+up,5,7,camisa,1).r(x+3,b-13,1,7,camisa,2).r(x-1,b-13,1,7,camisa,0);T.r(x+1+(lg[1]>>1),b-12,2,5,camisa,2).set(x+1+(lg[1]>>1),b-7,M.skin,2);T.r(x,b-14,2,1,M.skin,0);T.r(x-1,b-18,4,4,M.skin,2).r(x-1,b-19,5,2,cabelo,1).r(x-1,b-18,1,3,cabelo,0);if(costas)T.r(x-1,b-18,4,3,cabelo,1);else T.set(x+2,b-17,M.black,0);
 if(item==='violao'){for(let j=0;j<15;j++){const w=j<7?2:j<9?3:j<11?4:5;T.r(x-4-(w>>1),b-20+j,w,1,M.case,j%5?1:2)}T.r(x-6,b-9,1,3,M.case,0)}if(item==='mochila')T.r(x-4,b-13,4,6,M.bag,1).r(x-4,b-13,4,1,M.bag,2).r(x-4,b-9,3,2,M.bag,0);return T}
const gente=(c,h=6)=>{const T=new Tile(h>8?4:3,h);const w=T.w,l=h*.42|0;T.r(0,h-l,1,l,M.jeans,0).r(w-1,h-l,1,l,M.jeans,1).r(0,h-l-(h*.32|0)-1,w,(h*.32|0)+1,c,1).r(w-1,h-l-(h*.32|0)-1,1,(h*.32|0)+1,c,2);T.r(h>8?1:1,0,h>8?2:1,h>8?2:1,M.skin,2);if(h>8)T.r(1,0,2,1,M.hair,1);return T};
// ÔNIBUS de lado, 44x20 (3,4 px/m)
const BUS={};
BUS.p=(()=>{const T=new Tile(46,20),R=(...a)=>T.r(...a);R(9,0,7,2,M.suit,1).R=0;R(10,0,3,1,M.suit,2);R(17,1,5,1,M.suit2,2);R(24,0,9,2,M.tent,1);R(24,0,9,1,M.tent,2);R(6,2,30,1,M.iron,1);T.set(7,1,M.iron);T.set(35,1,M.iron);
 R(2,3,40,1,M.cream,3);R(1,4,43,9,M.cream,1);R(1,4,43,1,M.cream,2);for(let i=0;i<9;i++){R(3+i*4,5,3,3,i%4===3?M.bw3:M.bw,1);R(3+i*4,5,3,1,M.bw2,1)}R(39,5,5,3,M.glass,2);T.set(43,4,0);R(40,5,2,1,M.glass,3);T.set(18,6,M.bsil);T.set(18,7,M.bsil);T.set(19,7,M.bsil);
 R(1,8,44,1,M.cream2,1);R(0,9,45,1,M.orange,3);for(let i=0;i<7;i++){R(4+i*5,10,4,2,i===2?M.bw3:M.bw,1)}R(39,10,6,3,M.glass,2);R(36,9,3,7,M.orange2,1);R(37,10,1,5,M.bw2,1);R(0,12,45,1,M.cream,1);R(0,13,45,3,M.orange,1);R(36,13,3,3,M.orange2,0);R(37,10,1,5,M.bw2,1);R(0,13,45,1,M.orange,2);R(0,16,45,1,M.orange2,0);R(0,10,1,2,M.glass2,1);R(0,13,1,2,M.traz,1);R(44,13,2,2,M.farol,2);R(12,14,7,1,M.orange2,1);R(21,14,8,1,M.orange2,1);R(45,8,1,3,M.iron,1);
 for(const x of[7,11,32]){R(x-1,14,5,1,M.black,0)}return T})();
// ÔNIBUS de perto, 134x52 (10 px/m)
BUS.g=(()=>{const T=new Tile(138,56),R=(x,y,w,h,m,s=1)=>T.r(x,y,w,h,m,s);
 // bagageiro
 R(20,9,84,1,M.iron,2);R(20,11,84,1,M.iron,1);for(let i=0;i<8;i++)R(20+i*12,9,1,3,M.iron,1);
 R(23,3,13,7,M.suit,1);R(23,3,13,1,M.suit,3);R(26,3,1,7,M.gold,1);R(32,3,1,7,M.gold,1);R(37,5,9,5,M.suit2,1);R(37,5,9,1,M.suit2,2);R(40,4,3,1,M.iron,1);
 R(49,5,20,5,M.tent,1);R(49,5,20,1,M.tent,3);R(49,9,20,1,M.tent,0);for(const x of[53,63])R(x,5,1,5,M.dry,2);T.c(70,7,2,M.tent,2);
 for(const x of[79,91]){for(let a=0;a<20;a++){const q=a/20*6.283;T.set(x+Math.cos(q)*3.6,6+Math.sin(q)*3.6,M.black,1)}T.set(x,6,M.metal,2)}T.l(79,6,84,2,M.red,2).l(84,2,90,2,M.red,2).l(84,2,86,6,M.red,1).l(86,6,79,6,M.red,1).l(86,6,90,2,M.red,2).l(91,6,89,0,M.metal,2).l(89,0,92,0,M.iron,1).r(82,1,3,1,M.iron,1);
 R(106,9,10,3,M.cream2,1);R(106,9,10,1,M.white,3);
 // corpo
 const A=12,B=50;for(let y=A;y<B;y++){const e=y<A+2?3-(y-A):0,f=y<A+14?Math.max(0,4-(y-A)*.3)|0:0,g=y>B-3?1:0;for(let x=2+e;x<134-f-g;x++){let m=y<31?M.cream:y<33?M.orange:y<41?M.cream:M.orange,s=1;if(y<A+2)s=3;else if(y===A+2)s=2;else if(y===33)s=2;else if(y===41)s=3;else if(y<44&&y>41)s=2;else if(y>46)s=0;if(y>=B-2)m=M.orange2;T.set(x,y,m,s)}}
 R(2,31,132,1,M.orange,3);R(2,39,132,1,M.cream2,1);R(4,45,126,1,M.orange2,1);
 // janelas de cima
 for(let i=0;i<9;i++){const x=7+i*12;R(x-1,15,12,12,M.iron,1);R(x,16,10,10,M.bw,1);R(x,16,10,2,M.bw2,1);R(x,24,10,2,M.bw3,1);if(i!==4&&i!==3){R(x,16,2,9,i%2?M.red:M.cream2,1);R(x+8,16,2,9,i%2?M.red:M.cream2,2);T.set(x+2,16,i%2?M.red:M.cream2,1)}if(i===1){R(x+4,20,4,5,M.bsil);R(x+3,19,6,1,M.bsil)}if(i===6)R(x+3,18,5,4,M.teal,1).r(x+4,19,3,2,M.fl2,2);if(i===7){T.l(x+6,16,x+6,19,M.iron);R(x+5,19,3,2,M.bw2)}R(x-1,27,12,1,M.cream2,0);T.l(x+3,22,x+6,18,M.bw2,3)}
 // menino na mesa de cima (janela 4) e luminária
 R(51,23,16,1,M.wood2,1);R(44,23,8,1,M.wood2,1);T.l(62,23,62,19,M.iron).l(62,19,59,18,M.iron).r(58,18,2,2,M.bw2,1);R(53,22,4,1,M.white,2);
 // para-brisa de cima e de baixo
 for(let y=15;y<28;y++){const x1=133-Math.max(0,4-(y-12)*.3)|0;R(117,y,x1-117,1,M.glass,y<18?3:2)}R(116,15,1,13,M.iron);T.l(121,26,127,17,M.white,2).l(123,26,129,17,M.white,2);R(114,28,20,3,M.cream,2);R(116,29,15,1,M.orange,2);
 // janelas de baixo: cozinha, sofá, beliche
 for(const[x,w]of[[8,13],[24,17],[54,20],[77,15]]){R(x-1,33,w+2,7,M.iron,1);R(x,34,w,5,M.bw,1);R(x,34,w,1,M.bw2,1)}R(26,36,5,3,M.bsil);R(34,35,1,4,M.bsil);R(56,37,10,2,M.red,0);R(56,35,2,4,M.red,1);R(68,36,4,3,M.green,1);R(80,34,2,5,M.cream2,1);R(88,34,2,5,M.cream2,2);R(10,37,9,2,M.blue,1);
 // motorista
 for(let y=33;y<41;y++)R(123,y,10,1,M.glass,y<35?3:2);R(122,33,1,8,M.iron);R(125,36,3,4,M.bsil);R(125,34,3,3,M.bsil);
 // compartimentos, escape, toldo
 for(const[x,w]of[[52,13],[67,13],[82,10]]){R(x,42,w,1,M.orange2,1);R(x,42,1,6,M.orange2,1);R(x+w,42,1,6,M.orange2,1);R(x+(w>>1)-1,46,3,1,M.metal,2)}for(let i=0;i<4;i++)R(5,42+i*1.5|0,11,1,M.orange2,i%2);R(44,29,46,1,M.white,2);R(44,30,46,1,M.red,1);
 R(2,42,2,5,M.traz,2);R(131,42,4,4,M.farol,2);R(131,46,3,1,M.yellow,1);R(128,48,8,2,M.iron,1);R(1,48,4,2,M.iron,1);R(134,30,2,7,M.iron,1);T.l(131,29,135,30,M.iron);T.l(3,13,3,47,M.metal,2);for(let y=14;y<46;y+=4)R(1,y,3,1,M.metal,2);
 for(const x of[24,36,102])for(let y=-8;y<1;y++)for(let a=-8;a<=8;a++)if(a*a+y*y<58)T.set(x+a,49+y,M.black,0);return T})();
BUS.menino=(()=>{const a=new Tile(8,8),b=new Tile(8,10);a.r(2,2,3,3,M.hair,0).r(4,3,1,2,M.skin,1).r(1,5,5,3,M.shirt,0).r(5,6,2,1,M.shirt,0);b.r(3,2,3,3,M.hair,0).r(2,5,5,5,M.shirt,0).r(1,0,1,6,M.shirt,0).r(7,0,1,6,M.shirt,0);return[a,b]})();
BUS.roda=[0,1,2,3].map(k=>{const T=new Tile(13,13);for(let y=-6;y<=6;y++)for(let x=-6;x<=6;x++){const d=x*x+y*y;if(d<40)T.set(6+x,6+y,d>18?M.tire:M.metal,d>32?1:d>18?0:d>12?0:2)}for(let i=0;i<5;i++){const q=i*1.2566+k*.314;for(let r=1;r<4;r++)T.set(6.5+Math.cos(q)*r,6.5+Math.sin(q)*r,M.iron,1)}T.set(6,6,M.orange,3);return T});
BUS.porta=(()=>{const T=new Tile(11,17);T.r(0,0,11,17,M.iron,1).r(1,1,9,16,M.bw,1).r(1,1,9,2,M.bw2).r(6,4,1,10,M.metal,2);for(let i=0;i<4;i++)T.r(1+i,13+i,9-i,1,i%2?M.wood2:M.wood,2);return T})();
BUS.portaF=(()=>{const T=new Tile(11,17);T.r(0,0,11,17,M.orange2,1).r(1,1,4,15,M.orange,2).r(6,1,4,15,M.orange,2).r(1,2,4,9,M.glass,2).r(6,2,4,9,M.glass,2).r(2,3,1,5,M.white,2).r(7,3,1,5,M.white,2);return T})();
// ÔNIBUS de trás, 62x112 (23,5 px/m)
BUS.t=(()=>{const T=new Tile(70,118),R=(x,y,w,h,m,s=1)=>T.r(x+4,y+4,w,h,m,s);
 R(6,8,50,2,M.iron,2);R(6,11,50,1,M.iron,1);for(const x of[6,18,30,43,55])R(x,8,1,5,M.iron,1);R(9,1,17,8,M.suit,1);R(9,1,17,1,M.suit,3);R(13,1,1,8,M.gold,2);R(21,1,1,8,M.gold,2);R(15,-1,5,2,M.iron,1);
 for(let y=-5;y<=5;y++)for(let x=-5;x<=5;x++)if(x*x+y*y<=27)T.set(38+x,8+y,M.tent,x*x+y*y>18?2:x*x+y*y<4?0:((x*x+y*y)%7<3?1:2));R(44,4,11,5,M.suit2,1);R(44,4,11,1,M.suit2,3);
 for(let y=12;y<104;y++){const e=y<15?(15-y)*1.3|0:y>101?1:0;for(let x=e;x<62-e;x++){let m=y<53?M.cream:y<57?M.orange:y<66?M.cream:M.orange,s=x<3?0:x>57?2:1;if(y<15)s=3;if(x>59&&y>14)s=3;if(y===53||y===66)s=3;if(y>95)m=M.orange2;R(x,y,1,1,m,s)}}
 // janela de cima
 R(7,18,48,26,M.iron,1);R(9,20,44,22,M.bw,1);R(9,20,44,4,M.bw2,1);R(9,37,44,5,M.bw3,1);for(let i=0;i<7;i++){R(9+i,20,1,19-i*2,M.red,i%2?1:0);R(52-i,20,1,19-i*2,M.red,i%2?2:1)}R(30,20,2,22,M.iron,1);
 for(let i=0;i<14;i++)R(10+i*3,22+Math.round(Math.sin(i/13*9.4)**2*2),1,1,i%3?M.fl2:M.white,3);R(18,36,10,6,M.bsil);R(21,31,5,6,M.bsil);R(36,34,8,8,M.wood2,1);R(37,35,2,6,M.teal,2);R(40,35,1,6,M.red,2);R(42,36,1,5,M.yellow,2);
 T.l(38,40,46,25,M.bw2,3).l(40,40,48,25,M.bw2,3);R(7,44,48,1,M.cream2,0);R(16,47,30,3,M.orange,2);R(16,49,30,1,M.orange2,1);
 // janela de baixo pequena, vigia, estepe
 R(12,58,38,6,M.iron,1);R(13,59,36,4,M.bw3,1);R(13,59,36,1,M.bw,1);R(27,59,1,4,M.iron);R(38,59,1,4,M.iron);
 for(let y=-9;y<=9;y++)for(let x=-9;x<=9;x++){const d=x*x+y*y;if(d<=84)T.set(35+x,82+y,d>56?M.tire:M.cream,d>70?1:d>56?0:x+y<-3?1:x-y>5?3:2)}T.c(35,82,2,M.orange,2);for(let i=0;i<5;i++){const q=i*1.257;T.set(35+Math.cos(q)*5,82+Math.sin(q)*5,M.iron)}
 // grades
 for(const x of[5,43])for(let i=0;i<6;i++){R(x+ (x<9?0:0),84+i*2,14,1,M.orange2,0);R(x,85+i*2,14,1,M.orange,2)}
 for(const x of[3,52]){R(x-1,68,9,14,M.iron,1);R(x,69,7,5,M.traz,2);R(x,74,7,3,M.orange,2);R(x,77,7,4,M.white,2);R(x+1,70,2,2,M.traz,3)}
 for(const x of[5,20,40,55])R(x,15,2,1,M.traz,2);
 R(22,93,18,5,M.white,1);R(22,93,18,1,M.white,3);R(24,95,14,1,M.slate,1);
 R(1,98,60,5,M.iron,1);R(1,98,60,1,M.metal,2);R(3,100,5,2,M.traz,2);R(54,100,5,2,M.traz,2);
 R(4,103,12,9,M.tire,1);R(46,103,12,9,M.tire,1);for(let i=0;i<4;i++){R(5+i*3,103,1,9,M.tire,0);R(47+i*3,103,1,9,M.tire,0)}R(3,103,14,2,M.black,0);R(45,103,14,2,M.black,0);R(42,103,3,3,M.metal,2);R(43,104,1,1,M.black,0);
 // escada e espelhos
 R(57,14,1,52,M.metal,2);R(52,45,1,21,M.metal,2);for(let y=46;y<66;y+=4)R(52,y,6,1,M.metal,2);R(-3,28,3,1,M.iron);R(-4,29,3,8,M.iron,1);R(62,28,3,1,M.iron);R(63,29,3,8,M.iron,2);return T})();
// placas, postes, objetos
const S={};
S.pin=[[22,1,M.pine],[30,2,M.pine2],[38,3,M.pine],[26,4,M.pine3],[44,5,M.pine2]].map(([h,s,m])=>{const T=new Tile(h*.62|0,h+1);pinheiro(T,T.w>>1,h,h,s,m);return T});
S.pinG=[[130,11,M.pine],[150,12,M.pine2],[112,13,M.pine3]].map(([h,s,m])=>{const T=new Tile(h*.6|0,h+1);pinheiro(T,T.w>>1,h,h,s,m);return T});
S.cop=[[24,1],[32,2],[28,3]].map(([h,s])=>{const T=new Tile(h*1.1|0,h+1);copa(T,T.w>>1,h,h,s);return T});
S.ipe=(()=>{const T=new Tile(34,31);copa(T,17,30,30,5,M.gold,M.fl2);return T})();S.ipeR=(()=>{const T=new Tile(34,31);copa(T,17,30,30,8,M.fl3,M.fl1);return T})();
S.copG=[[96,21],[84,22]].map(([h,s])=>{const T=new Tile(h*1.1|0,h+1);copa(T,T.w>>1,h,h,s);return T});
S.moi=[moita(22,11,1),moita(30,14,2,M.leaf,M.grass2,M.fl1),moita(18,9,3,M.pine3,M.leaf2),moita(36,18,4,M.grass3,M.leaf2,M.fl2)];S.moiG=[moita(56,30,5,M.leaf,M.leaf2,M.fl1),moita(64,34,6,M.pine3,M.leaf)];
S.cap=[capim(14,9,1),capim(18,12,2,M.grass2,M.fl2),capim(16,10,3,M.grass3),capim(20,14,4,M.grass,M.fl3),capim(12,8,5,M.dry)];S.capG=[capim(38,30,6,M.grass,M.fl1),capim(44,34,7,M.grass2),capim(36,38,8,M.dry,M.fl2)];
S.ped=[pedra(14,8,1),pedra(22,12,2,M.rock2),pedra(9,5,3),pedra(34,20,4)];S.pedG=[pedra(90,46,5,M.cliff),pedra(70,60,6,M.rock2)];
S.junco=capim(16,13,9,M.dry);S.tronco=(()=>{const T=new Tile(30,8);T.r(1,2,26,5,M.trunk,1).r(1,2,26,1,M.trunk,3).r(1,6,26,1,M.trunk,0).c(27,4,2,M.sand,2);T.r(6,1,8,1,M.grass2,2);return T})();
S.cerca=(()=>{const T=new Tile(40,13);for(const x of[2,15,28]){T.r(x,0,3,13,M.wood,1).r(x+2,0,1,13,M.wood,2)}T.r(0,3,40,2,M.wood,2).r(0,8,40,2,M.wood,1);return T})();
S.placa=(()=>{const T=new Tile(15,30);T.r(7,12,1,18,M.metal,1).r(0,0,15,12,M.green,1).r(0,0,15,1,M.white,2).r(0,11,15,1,M.white,1).r(0,0,1,12,M.white,1).r(14,0,1,12,M.white,2).l(4,8,10,5,M.white,2).l(10,5,8,3,M.white,2).l(10,5,7,7,M.white,2);return T})();
S.placaA=(()=>{const T=new Tile(13,26);T.r(6,10,1,16,M.metal,1);for(let y=0;y<13;y++){const w=6-Math.abs(6-y);T.r(6-w,y,w*2+1,1,w<2||y===0?M.black:M.yellow,y<6?2:1)}T.l(4,8,6,4,M.black).l(6,4,8,7,M.black);return T})();
S.marco=(()=>{const T=new Tile(4,7);T.r(0,0,4,7,M.white,1).r(3,0,1,7,M.white,3).r(0,1,4,2,M.orange,2);return T})();
S.band=(()=>{const T=new Tile(16,34);T.r(1,0,1,34,M.metal,2);for(let x=0;x<13;x++)for(let y=0;y<8;y++)T.set(2+x,2+y+Math.round(Math.sin(x*.6)),y<3?M.orange:y<5?M.cream:M.orange,x%5<2?2:1);return T})();
S.pier=(()=>{const T=new Tile(64,18);T.r(0,9,64,2,M.wood,2).r(0,11,64,1,M.wood2,0);for(let x=2;x<64;x+=9)T.r(x,11,2,7,M.wood2,1);T.b(gente(M.red),12,3).b(gente(M.teal),38,3);T.l(15,5,26,1,M.iron).l(41,5,53,0,M.iron);T.r(20,7,3,2,M.blue,1).r(2,2,8,7,M.wood,1).r(1,1,10,1,M.roof,2).r(4,4,3,2,M.w1,2);return T})();
S.barco=(()=>{const T=new Tile(17,16);T.r(8,0,1,12,M.wood2,1);for(let y=1;y<11;y++)T.r(9,y,(y*.6|0)+1,1,M.cream,2),T.r(8-(y*.35|0),y,y*.35|0,1,M.cream2,1);T.r(1,12,15,2,M.red,1).r(2,14,13,1,M.white,1);return T})();
S.bote=(()=>{const T=new Tile(14,8);T.b(gente(M.yellow),5,0).r(0,5,14,1,M.wood,2).r(1,6,12,2,M.wood2,1);return T})();
S.pato=(()=>{const T=new Tile(4,3);T.r(0,1,3,2,M.white,2).set(3,0,M.white,2);return T})();
S.vaca=(()=>{const T=new Tile(9,6);T.r(1,0,6,3,M.white,1).r(2,0,2,2,M.black,1).r(5,1,2,1,M.black,1).r(7,0,2,2,M.white,2).r(1,3,1,3,M.white,0).r(6,3,1,3,M.white,1);return T})();
S.bike=(()=>{const T=new Tile(8,8);T.b(gente(M.fl2,6),3,0).r(0,5,3,3,M.iron,1).r(5,5,3,3,M.iron,1).set(1,6,0).set(6,6,0);return T})();
S.lampada=(()=>{const T=new Tile(18,46);T.r(3,2,1,44,M.iron,1).r(4,2,1,44,M.iron,2).r(3,1,11,1,M.iron,2).r(11,2,5,1,M.lamp,2);return T})();
S.lampG=(()=>{const T=new Tile(40,150);T.r(6,8,3,142,M.iron,1).r(8,8,1,142,M.iron,3).r(6,5,24,3,M.iron,2).r(24,8,12,3,M.lamp,2);return T})();
S.ponto=(()=>{const T=new Tile(36,16);T.r(0,0,36,2,M.conc,2).r(2,2,1,14,M.metal,1).r(33,2,1,14,M.metal,2).r(3,3,30,8,M.glass,1).r(3,3,30,1,M.glass,3).r(7,11,20,1,M.wood,2).r(8,12,1,4,M.iron).r(25,12,1,4,M.iron).r(28,3,5,10,M.tela,2);T.b(gente(M.pink,10),12,6).b(gente(M.green,10),19,6);return T})();
S.gente=[M.red,M.blue,M.fl2,M.green,M.white,M.pink].map(c=>gente(c,10));S.genteP=[M.red,M.blue,M.fl2,M.green].map(c=>gente(c,6));
S.car=[M.white,M.metal,M.red,M.blue,M.iron,M.wall5,M.teal].map(c=>carro(c,1));S.carM=[M.white,M.metal,M.red,M.blue,M.iron,M.yellow].map(c=>carro(c,1.9));S.carT=[M.white,M.red,M.blue,M.metal].map(c=>carroTras(c,0));S.carF=[M.white,M.iron,M.teal,M.wall5].map(c=>carroTras(c,1));
S.coqueiro=(()=>{const T=new Tile(30,46);for(let j=0;j<34;j++)T.r(14+Math.sin(j*.05)*2,45-j,2,1,M.trunk,j%4?1:2);for(let i=0;i<9;i++){const a=-2.9+i*.68;for(let r=0;r<14;r++){const x=15+Math.cos(a)*r,y=11+Math.sin(a)*r*.5+r*r*.035;T.r(x,y,1,2+(r<10),M.leaf,i<4?1:2)}}return T})();
S.caixa=(()=>{const T=new Tile(20,14);T.r(0,2,20,12,M.conc,1).r(0,2,20,1,M.conc,3);for(let i=0;i<8;i++)T.b(capim(6,7,i,M.leaf2,i%2?M.fl1:0),i*2,-1);return T})();
S.banca=(()=>{const T=new Tile(26,17);T.r(1,3,24,14,M.green,1).r(0,2,26,2,M.green,3).r(3,6,20,7,M.lamp,1);for(let i=0;i<9;i++)T.r(4+i*2,7+(i%2)*3,1,2,[M.red,M.blue,M.fl2,M.pink][i%4],2);return T})();

// ==== terras.js ====
// TERRAS: cada lugar é uma receita de dados. GER = pincéis das camadas do fundo.
const GER={
 // montanha de pedra com relevo, neve e fendas
 picos(o){const w=1024,h=o.amp+46,T=new Tile(w,h,1),top=[],s=o.seed;for(let x=0;x<w;x++)top[x]=Math.round(h-34-rf(x*o.n/w,s*7.3,o.n,6)**1.7*o.amp*1.12+ (o.desce||0));
  for(let x=0;x<w;x++){const sl=(top[(x+4)%w]-top[mod(x-4,w)])/8;for(let y=Math.max(0,top[x]);y<h;y++){const d=y-top[x],wp=pn(x*o.n*2/w,y*.03+s,o.n*2)*.35+(x<0?0:0),f=q=>rf((x+q)*o.n*4/w+wp,y*.03+(x+q)*0+s,o.n*4,5),g=(f(-2)-f(1))*3.6;const v=cl(.42+sl*.45*Math.exp(-d/30)+g*1.5+di(x,y)*.34),sn=o.neve&&(y<o.neve+(pn(x*40/w,s,40)-.5)*34+g*26-d*.12);const sh=v<.3?0:v<.62?1:2;T.set(x,y,sn?M.snow:(pn(x*.11,y*.3,113)>.62?M.rock2:M.rock),sn?Math.max(v<.3?0:1,sh):sh,cl(Math.round(d/(h*.9)*7+di(x,y)*1.6),0,7))}
   for(let k=0;k<2;k++)if(sl>.12)T.sh(x,top[x]+k,3)}return T},
 // serra coberta de mata: pinheirinhos em fileiras
 mata(o){const w=1024,h=o.amp+44,T=new Tile(w,h,1),s=o.seed,top=x=>h-26-((o.liso?pf:rf)(x*o.n/w,s*5.1,o.n,5))**1.4*o.amp*1.1,ms=[M.pine,M.pine2,M.pine,M.pine3];const pa_=o.passo||4,al=o.alt||8;
  for(let x=0;x<w;x++)for(let y=top(x)|0;y<h;y++)T.set(x,y,M.pine2,0,cl((y-top(x))/h*6|0,0,7));
  for(let y=6;y<h+6;y+=pa_*.8)for(let x=0;x<w;x+=pa_){const X=x+(h2(x,y*9)-.5)*pa_*1.4,t=top(X),Y=y+h2(x,y+3)*3;if(Y<t+1)continue;const d=(Y-t)/h;if(o.clareira&&pn(X*o.n*2/w,Y*.06+s,o.n*2)>.68){for(let a=-3;a<4;a++)for(let b=0;b<3;b++)T.set(X+a,Y-b,M.grass,h2(X+a|0,Y-b|0)>.6?2:1,cl(d*6|0,0,7));continue}pinheiro(T,X|0,Y|0,al*(.65+h2(x,y)*.7)|0,x+y,ms[h2(y,x)*4|0],cl(Math.round(d*(o.zk??6)+di(x,y)),0,7),.3)}
  (o.marcos||[]).forEach(m=>MARCO[m[0]](T,m[1],top,h,m[2]));return T},
 // cidade: fileiras de prédios
 cidade(o){const w=1024,h=o.amp+30,T=new Tile(w,h,1),s=o.seed;for(let f=0;f<(o.fileiras||2);f++){let x=0;while(x<w-4){const bw=Math.round(o.bw*(.6+h2(x,s+f)*.9)),en=pf(x*o.n/w,s+f*3,o.n,3),bh=Math.round(o.amp*(.22+en*en*1.5*(.55+h2(x,s+f+9)*.7))*(f?0.72:1));predio(T,x,h-4,Math.min(bw,w-x),Math.min(bh,o.amp),s*31+x+f*777,cl(4-f*2+(o.z||0),0,7),o.an||2);x+=bw+(h2(x,s+5)>.8?3:h2(x,s+6)>.6?1:0)}}
  if(o.arv)for(let x=0;x<w;x+=5)copa(T,x+h2(x,3)*4,h-1,9+h2(x,4)*7|0,x,M.leaf,M.pine3,1);else T.r(0,h-5,w,5,M.conc3,0,2);(o.marcos||[]).forEach(m=>MARCO[m[0]](T,m[1],()=>h-4,h,m[2]));return T},
 morros(o){const w=1024,h=o.amp+30,T=new Tile(w,h,1);for(let x=0;x<w;x++){const t=h-26-pf(x*o.n/w,o.seed,o.n,4)*o.amp;for(let y=t|0;y<h;y++){const v=pn(x*.25,y*.3,256);T.set(x,y,v>.5?M.pine:M.pine2,v>.6?2:v>.3?1:0,cl((y-t)/10|0,0,7))}}return T}};
function predio(T,x,yb,w,h,s,z=0,an=2){const q=k=>h2(s,k),wl=[M.conc,M.wall2,M.wall4,M.conc2,M.wall5,M.slate,M.brick,M.wall][q(1)*8|0],e=q(2)*4|0,y0=yb-h,lado=Math.max(1,w*.26|0);for(let b=0;b<h;b++)for(let a=0;a<w;a++)T.set(x+a,y0+b,wl,a>=w-lado?2:a===0?0:1,z);T.r(x,y0,w,1,wl,3,z);
 const jn=(a,b)=>M[(q(7)>.72?'c':'w')+(h2(a*3+s,b*5)*(q(7)>.72?3:6)|0)];for(let b=an;b<h-1;b+=an)for(let a=1;a<w-1;a++){if(e===0&&a%2===0||e===3&&a%3===0)continue;if(e===1&&a%4===0)continue;if(e===2&&b%(an*2)===0)continue;const hh=Math.max(1,an-(an>2?2:1));for(let k=0;k<hh;k++)T.set(x+a,y0+b+k,e===1?jn(a>>2,b):an>2?jn(a>>1,b):jn(a,b),a>=w-lado?2:1,z)}
 if(an>3)for(let b=an;b<h-2;b+=an)if(e!==2)for(let a=2;a<w-3;a+=6)if(h2(a+b,s)>.6)T.r(x+a,y0+b+an-2,3,1,M.white,2,z);
 const r=q(4);if(r<.3)T.r(x+w/2,y0-6-q(5)*8,1,15,M.iron,1,z).set(x+w/2,y0-7-q(5)*8,M.traz,3,z);else if(r<.55&&w>6)T.r(x+w*.3,y0-3,w*.4,3,wl,1,z).r(x+w*.3,y0-3,w*.4,1,wl,3,z);else if(r<.7&&w>6)T.r(x+2,y0-3,3,3,M.slate,1,z);else if(r<.78&&w>8)T.r(x-1+w*.2,y0-1,w*.6,1,M.red,2,z)}
// marcos da paisagem
const MARCO={
 cachoeira(T,x,top,h){const y=top(x)|0;for(let j=4;j<46;j++){const w=5+j*.22+pn(j*.3,1,99)*4;for(let a=-w;a<=w;a++){const v=h2(x+a>>1,j>>1);T.set(x+a,y+j,v>.5?M.rock:M.rock2,a>w*.3?2:v<.3?0:1,2)}}T.v.push({t:'queda',x,y:y+4,h:42})},
 vila(T,x,top,h,n=8){for(let i=0;i<n;i++){const X=x+i*9+(h2(i,x)*4|0),Y=h-15-(h2(i,x+1)*9|0)-(i%3)*3,w=7+(h2(i,5)*3|0);const c=casa(T,X,Y,w,5,i*7+x,1);if(i%2===0)T.v.push({t:'fumaca',x:c[0],y:c[1]})}const X=x+n*4.5|0,Y=h-22;T.r(X,Y-16,5,16,M.wall,1,1).r(X+3,Y-16,2,16,M.wall,3,1).r(X+5,Y-8,8,8,M.wall,2,1);for(let j=0;j<9;j++)T.r(X+(j*.28|0),Y-25+j,5-2*(j*.28|0),1,0);for(let j=0;j<9;j++){const a=j*.3|0;T.r(X+2-a,Y-25+j,1+2*a,1,M.slate,a?1:2,1)}for(let j=0;j<4;j++)T.r(X+5+j,Y-9-j,8-j,1,M.roof2,2,1);T.r(X+1,Y-13,2,2,M.w0,2,1).r(X+7,Y-5,1,3,M.w1,2).r(X+10,Y-5,1,3,M.w0,2)},
 campo(T,x,top,h,w=90){for(let a=0;a<w;a++)for(let b=0;b<14;b++){const e=Math.sin(a/w*3.14)*14;if(b<e)T.set(x+a,h-4-b,[M.field,M.field2,M.grass][(a+b*2)/22%3|0],(a+b)%3?1:2,1)}},
 farolete(T,x,top,h){const y=h-14;T.r(x,y-24,5,24,M.white,1).r(x+3,y-24,2,24,M.white,3);for(const k of[4,12])T.r(x,y-20+k,5,4,M.red,1);T.r(x-1,y-25,7,1,M.iron).r(x+1,y-29,3,4,M.lamp,2).r(x+1,y-31,3,2,M.red,1);T.v.push({t:'lampejo',x:x+2,y:y-27})},
 agulha(T,x,top,h){const y=h-4;predio(T,x,y,17,66,91,2,2);predio(T,x+3,y-60,11,18,92,2,2);for(let j=0;j<46;j++){const w=(46-j)*.075;T.set(x+8.5-w,y-78-j,j%8<4?M.white:M.red,1,1);T.set(x+8.5+w,y-78-j,j%8<4?M.white:M.red,2,1);if(j%4===0)T.r(x+8.5-w,y-78-j,w*2,1,M.iron,1,1)}T.v.push({t:'pisca',x:x+8,y:y-124})},
 catedral(T,x,top,h){const y=h-4,m=M.wall2;const tor=X=>{T.r(X,y-44,9,44,m,1,1).r(X+6,y-44,3,44,m,2,1).r(X,y-44,1,44,m,0,1);for(let j=0;j<22;j++){const a=4*(1-j/22);T.r(X+4-a,y-45-j,a*2+1,1,M.slate,2,1);T.set(X+4-a,y-45-j,M.slate,0,1)}T.r(X+4,y-71,1,5,M.gold,2,1);for(const k of[38,26,14])T.r(X+3,y-k,3,7,M.w0,2,1).r(X+4,y-k-1,1,1,M.w0,2,1)};T.r(x+4,y-26,40,26,m,1,1).r(x+4,y-26,40,1,m,3,1);for(let i=0;i<6;i++)T.r(x+14+i*4,y-17,2,9,M.w1,2,1);for(let b=0;b<20;b++){const a=Math.sqrt(1-(b/20)**2)*12;for(let i=-a;i<=a;i++)T.set(x+34+i,y-27-b,M.teal,i>a*.35?3:i<-a*.3?0:(i|0)%3?1:2,1)}T.r(x+33,y-54,3,8,m,2,1).r(x+34,y-60,1,6,M.gold,2,1);tor(x);tor(x+13);T.c(x+11,y-20,3,M.w0,2,1);T.r(x+9,y-8,4,8,M.wood2,1,1)},
 estadio(T,x,top,h){const y=h-4;for(let a=0;a<84;a++){const k=(a-42)/42,e=Math.sqrt(Math.max(0,1-k*k)),hh=16+e*9;for(let b=0;b<hh;b++)T.set(x+a,y-b,M.conc,b>hh-3?3:a%6===0?0:b%5===0?0:a>56?2:1,1)}T.r(x+6,y-15,72,2,M.lampb,2,1);for(const a of[4,26,56,78]){T.r(x+a,y-46,1,28,M.iron,1,1);T.r(x+a-3,y-50,7,5,M.lampb,2,1);T.v.push({t:'refletor',x:x+a,y:y-48})}},
 ponteX(T,x,top,h){const y=h-10,c=x+90;T.r(x,y,180,3,M.conc,2,0).r(x,y+2,180,1,M.conc3,0,0);for(let a=8;a<180;a+=24)T.r(x+a,y+3,2,9,M.conc3,1,0);const P=(k,d)=>{const q=k/78;return c+d*(q<.45?15-q*26:q*15-3.5)};for(let i=0;i<15;i++)for(const d of[-1,1]){const k=50+i*1.8,x0=P(k,d);T.l(x0,y+12-k-8,c+d*(14+i*5),y,M.gold,1,1)}for(let k=0;k<80;k++)for(const d of[-1,1]){T.r(P(k,d)-1.5,y+12-k,4,1,M.conc,1,0);T.set(P(k,d)+2,y+12-k,M.conc,3,0)}T.r(c-7,y-24,15,2,M.conc,2,0);T.v.push({t:'pisca',x:c-11,y:y-68},{t:'pisca',x:c+12,y:y-68});for(let a=6;a<180;a+=12)T.r(x+a,y-4,1,4,M.iron).set(x+a,y-5,M.lamp,2)}};
// nuvens em faixa
const NUV={};function nuvens(nome,n,esc,lim,sd,h=320){const w=1024,d=new Uint8Array(w*h),L=new Float32Array(w*(h+6));for(let y=0;y<h+6;y++)for(let x=0;x<w;x++)L[y*w+x]=pf(x*n/w+pn(x*n*2/w,y*.03,n*2)*.5,y*esc+sd,n,5);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const v=L[y*w+x]+di(x,y)*.025;if(v<lim-.035)continue;const c=L[(y+4)*w+x],u=y>3?L[(y-4)*w+x]:0;d[y*w+x]=v<lim?1:c<lim+.012?4:u<lim+.01?3:v>lim+.1?5:2}NUV[nome]={w,h,d}}
const TERRAS={
serra:{nome:'Serra da Disciplina',curto:'Serra',hora:17.75,agua:'lago',margem:'rocha',nevoa:1,
 camadas:[{g:'picos',n:8,amp:112,seed:3,neve:62,sp:.012,haze:.74,zr:.3,base:6},{g:'picos',n:11,amp:80,seed:9,neve:22,sp:.028,haze:.54,zr:.36,base:10},
  {g:'mata',n:9,amp:66,seed:14,passo:4,alt:7,sp:.055,haze:.36,zr:.42,base:16,marcos:[['cachoeira',190],['cachoeira',720]]},{g:'mata',n:13,amp:36,seed:21,passo:5,alt:11,sp:.1,haze:.2,zr:.36,base:12,clareira:1,zk:5,marcos:[['campo',96],['vila',118,9],['campo',600,70],['vila',610,6],['farolete',420]]},
  {g:'mata',n:20,amp:9,seed:33,passo:5,alt:10,liso:1,sp:.18,haze:.1,zr:.2,lago:16,zk:3}],
 beira:[S.ped[1],0,S.junco,S.ped[0],S.pin[0],0,S.pier,S.junco,S.ped[2],0,S.pin[3],S.moi[0],0,S.junco],barcos:[S.barco,0,S.bote,0,S.pato,S.pato],
 faixas:[{y:3,c:21,k:[S.cap[0],S.cap[4],0,S.ped[2],S.cap[2],S.marco]},{y:13,c:26,k:[S.cap[1],S.ped[0],S.moi[2],S.cap[3],0]},{y:27,c:33,k:[S.moi[0],S.cap[1],S.ped[1],S.cap[3],S.cerca]},{y:45,c:38,k:[S.moi[1],S.pin[1],S.cop[0],S.moi[3],S.ped[3],S.cap[3]]},{y:68,c:44,k:[S.moi[3],S.capG[0],S.cop[1],S.capG[2],S.tronco,S.pin[4]]},{y:98,c:52,k:[S.capG[1],S.moiG[0],S.capG[0],S.ped[3]]},{y:140,c:58,k:[S.moiG[1],S.capG[1],S.moiG[0],S.pedG[0]]},{y:190,c:64,k:[S.moiG[1],S.capG[1]]}],
 frente:[{sp:1.5,c:330,y:20,k:[S.pinG[2],0,S.placaA,0]},{sp:2.3,c:900,y:70,k:[S.pinG[0],0,S.copG[0],S.pinG[1]]}],
 bif:['Vila do Lago','Passo da Bandeira'],marcosTras:'mata',tunel:'Galeria',
 altura:1}
,sp:{nome:'São Paulo',curto:'São Paulo',hora:18.25,agua:'rio',margem:'cais',nevoa:0,
 camadas:[{g:'morros',n:6,amp:44,seed:5,sp:.01,haze:.8,zr:.15,base:8},{g:'cidade',n:7,amp:78,bw:9,seed:4,an:2,sp:.02,haze:.6,zr:.22,base:8,fileiras:2},{g:'cidade',n:6,amp:96,bw:13,seed:12,an:2,sp:.042,haze:.38,zr:.24,base:12,fileiras:2,marcos:[['agulha',500],['agulha',960]]},
  {g:'cidade',n:9,amp:46,bw:15,seed:27,an:3,sp:.085,haze:.2,zr:.22,base:20,fileiras:2,marcos:[['estadio',290],['ponteX',520],['catedral',800],['ponteX',60]]},{g:'cidade',n:12,amp:27,bw:19,seed:41,an:5,sp:.17,haze:.05,zr:.2,lago:3,fileiras:1,arv:1}],
 beira:[S.cop[0],0,S.coqueiro,S.moi[0],0,S.cop[2],0,S.moi[2],S.pin[0],0],barcos:[0,0,S.pato,0,0],
 faixas:[],frente:[{sp:1.5,c:260,y:70,k:[S.lampG,0,S.lampG,0]},{sp:2.3,c:820,y:110,k:[S.copG[0],0,S.lampG,S.copG[1]]}],bif:['Centro','Ponte do rio'],marcosTras:'cidade',tunel:'Viaduto'}};
TERRAS.sp.pecas=1;
function pinta(t){const R=TERRAS[t];if(R.pronta)return R;R.T=R.camadas.map(o=>GER[o.g](o));R.L=R.camadas.map(nL);R.pronta=1;return R}

// ==== lado.js ====
// FUNDO (céu, astros, nuvens, camadas, água) e PLANO LADO.
const E={terra:'serra',hora:17.75,plano:'lado',chuva:0,s:260,v:20,va:20,t:0,rumo:0,piloto:true,acel:0,freio:0,seta:0,farol:1,cabine:1,bordo:1,curva:0,cena:null,ev:[],off:0};
let P=null,SKY=null,R=null,SX=0,SY=0,MXX=0,MY=0,chave='',NC=[];
const Lr=nL(),Lm=nL(),Lb=nL(),Lf=[0,1,2,3,4,5,6,7].map(nL),Lfr=nL(),Lz=nL(),Lp=nL(),Lbe=nL(),LA=[0,1,2,3,4,5,6,7].map(()=>new Uint32Array(512));
const K={};// cores avulsas já na luz da hora
function atualiza(f){const k=E.terra+(Math.round(E.hora*40))+'|'+E.chuva+W+'x'+H+(E.cabine*10|0);if(k===chave&&!f)return;chave=k;R=pinta(E.terra);P=luz(E.terra,E.hora,E.chuva);R.camadas.forEach((o,i)=>tab(R.L[i],P,{haze:o.haze*(E.chuva?1.1:1),zr:o.zr,sil:1-o.haze*.35}));tab(Lr,P,{haze:.05,zr:.25,sil:.9});tab(Lbe,P,{haze:.09,zr:.2,sil:.9});tab(Lm,P,{haze:0,zr:0,sil:.1,zn:1,min:lerp(.9,.62,P.D)});tab(Lb,P,{haze:0,zr:0,sil:.16,zn:1,min:lerp(.72,.42,P.D),cab:E.cabine});for(let i=0;i<8;i++)tab(Lf[i],P,{haze:.05*(1-i/8),zr:.1,sil:.85+i*.07,zn:1,esc:1-i*.05*(.4+P.D)});tab(Lfr,P,{haze:0,sil:1.25,zn:1,esc:.62});tab(Lz,P,{haze:.0,zr:.86,sil:.82,min:.1});tab(Lp,P,{haze:0,zr:.2,sil:.55,min:lerp(.2,.24,P.D)});for(let i=0;i<8;i++)tab(LA[i],P,{haze:(i&3)*.17,zr:0,sil:.52,zn:1,esc:i>3?.72:1,min:.12});
 const h=E.hora,d=cl((h-5.7)/12.65),el=Math.sin(Math.PI*d);SX=W*(.66+(d-.94)*.28);SY=HZ+40-Math.pow(Math.max(0,el),.6)*H*.55+(d<=0||d>=1?90:0);const mh=h<12?h+24:h,mk=cl((mh-18.4)/11.4);MXX=W*(.86-mk*.5);MY=HZ-30-Math.sin(Math.PI*cl(mk*.9+.06))*H*.36;
 for(const n of['near','haze','sun','rim','cl','cs'])K[n]=pk(P[n].map(Math.round));K.br=pk([255,255,255]);K.am=pk([255,210,130]);K.fri=pk([190,215,255]);K.vm=pk([255,60,40]);K.ag=pk(mix(mix(MC[M.water2],P.near,.35+P.D*.4),P.haze,.2).map(Math.round));K.chu=pk(mix([170,195,225],P.haze,.3).map(Math.round));K.fog=pk(mix(P.haze,[235,238,245],P.D>.6?.05:.35).map(Math.round));
 NC=[0,[K.cl,70],[pk(mix(P.cl,P.cs,.62).map(Math.round)),120],[K.cl,P.D<.3?215:60],[K.cl,P.D<.3?80:190],[K.cs,150]];
 // céu com pontilhado
 const n=P.sky.length-1,rows=HZ+50;if(!SKY||SKY.length!==W*rows)SKY=new Uint32Array(W*rows);const sk=P.sky.map(c=>pk(c.map(Math.round))),mn=P.D>.75,cx=mn?MXX:SX,cy=mn?MY:SY,g=E.chuva?.1:mn?.34:lerp(.2,.3,P.D),rr=mn?34:72;for(let y=0;y<rows;y++){const b=Math.pow(Math.min(1,y/HZ),1.15);for(let x=0;x<W;x++){const dx=x-cx,dy=(y-cy)*1.25,q=Math.sqrt(dx*dx+dy*dy);const v=(b+(q<rr*4?Math.exp(-q/rr)*g:0))*n+di(x,y)*.9;SKY[y*W+x]=sk[v<0?0:v>n?n:Math.round(v)]}}
 const disco=(cx,cy,r,lua)=>{for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){const d=x*x+y*y;if(d>r*r)continue;const X=cx+x|0,Y=cy+y|0;if(X<0||X>=W||Y<0||Y>=rows)continue;let c=P.sun;if(lua){if(pn(x*.3+9,y*.3+4,99)>.62)c=mix(c,P.sky[6],.3);if(x-y*.3<-r*.62)c=mix(c,P.sky[5],.35)}else if(P.D>.25&&y>r*.15&&(y|0)%5<Math.max(1,y/8))continue;SKY[Y*W+X]=pk(c.map(Math.round))}};
 if(SY<HZ+30&&P.D<.8&&!E.chuva)disco(SX,SY,P.D>.2?17:12,0);if(P.D>.6&&!E.chuva)disco(MXX,MY,12,1);const LO=P.D>.75?[MXX,MY]:[SX,SY];K.lx=LO[0];K.ly=LO[1]}
function nuvem(nm,off,y0,f=1){const N=NUV[nm],mk=N.w-1,o=Math.floor(off)&mk;for(let r=Math.max(0,-y0);r<N.h&&r+y0<HZ+20;r++){let p=(r+y0)*W;const q=r*N.w;for(let x=0;x<W;x++,p++){const v=N.d[q+((x+o)&mk)];if(v)F[p]=mx(F[p],NC[v][0],NC[v][1]*f|0)}}}
function neblina(y0,h,off,f){const N=NUV.b,mk=1023,o=Math.floor(off);for(let j=0;j<h;j++){const y=y0+j;if(y<0||y>=H)continue;const e=Math.sin(Math.PI*(j+.5)/h)*f;let p=y*W;const q=((j*3)%N.h)*1024;for(let x=0;x<W;x++,p++){const v=e+(N.d[q+(((x+o)>>1)&mk)]?.16:0)+di(x,y)*.14-.12;if(v>0)F[p]=mx(F[p],K.fog,(v>.5?.5:v)*256|0)}}}
function ceu(o){F.set(SKY.subarray(0,Math.min(SKY.length,F.length)));const t=E.t;if(P.D>.45&&!E.chuva)for(let i=0;i<190;i++){const y=h2(i,2)*HZ*.86|0,x=h2(i,1)*W|0,w=.55+.45*Math.sin(t*(1+h2(i,5)*2.5)+i);if(h2(i,6)>P.D*1.3-.3)continue;pm(x,y,K.br,(.2+h2(i,3)*.75)*w*(1-y/HZ*.6)*240|0);if(i<7){pm(x+1,y,K.br,60*w);pm(x-1,y,K.br,60*w);pm(x,y+1,K.br,60*w);pm(x,y-1,K.br,60*w)}}
 const a=o+t*1.1,nf=P.D>.8?.62:1;nuvem('a',a*.5+80,HZ-330,nf);nuvem('b',a*.9+400,HZ-215,nf);if(P.D>.75&&!E.chuva)brilho(MXX,MY,46,K.sun,.4*(P.D-.5)*2);if(E.chuva)nuvem('a',a*1.8,HZ-300,.9)}
// bichos e luzes vivas das camadas
function vivos(T,L,off,y0){const t=E.t;for(const o of T.v){let x=mod(o.x-off,T.w);if(x>T.w-60)x-=T.w;if(x>W+50)continue;const y=o.y+y0;if(o.t==='queda'){for(let j=0;j<o.h;j++){const w=1.6+j*.05;for(let a=-w;a<=w;a++){const v=h2(x|0?o.x+a|0:0,(j-t*26|0)>>1);px(x+a+.5,y+j,L[M.foam|(v>.6?3:v>.25?2:1)<<7|1<<9])}}for(let i=0;i<9;i++)pm(x+(h2(i,t*6|0)-.5)*13,y+o.h-h2(i+20,t*6|0)*6,L[M.foam|2<<7],130)}
  else if(o.t==='fumaca'){for(let i=0;i<9;i++){const k=(i/9+t*.07)%1;pm(x+Math.sin(k*5+i)*1.5+k*7,y-k*17,K.cl,(1-k)*120|0);if(k>.3)pm(x+1+Math.sin(k*5+i)*1.5+k*7,y-k*17,K.cl,(1-k)*80|0)}}
  else if(o.t==='pisca'){if(P.D>.3&&(t*.7+o.x*.13)%1<.5){px(x,y,K.vm);brilho(x,y,5,K.vm,.5)}}
  else if(o.t==='refletor'){if(P.D>.3){brilho(x,y,16,K.fri,.75);brilho(x+1,y+30,26,K.fri,.16)}}
  else if(o.t==='lampejo'&&P.D>.3){const q=Math.cos(t*.9);brilho(x,y,7,K.am,.9);for(let i=3;i<70;i++)for(let j=-i*.09;j<=i*.09;j++)pa(x+i*q,y+j,K.am,(1-i/70)*70*Math.abs(q)|0)}}}
function fundo(o,ate=99,ag=1){const C=R.camadas;ceu(o*.02);const t=E.t;
 if(R.pecas){for(let i=0;i<2;i++){const k=(t*.018+i*.53)%1,x=W*1.2-k*W*1.4,y=HZ*(.5+i*.13)-k*HZ*.1|0;rc(x,y,5,1,K.cs);px(x+1,y-1,K.cs);if(P.D>.3){px(x,y,K.br);if((t*1.3+i*.4)%1<.25)brilho(x+4,y,4,K.vm,1)}}}
 C.forEach((c,i)=>{if(i>=ate)return;const y0=c.lago?LT+c.lago-R.T[i].h:HZ+c.base+26-R.T[i].h,of=o*c.sp*3.4+i*131;camada(R.T[i],R.L[i],of,y0);vivos(R.T[i],R.L[i],of,y0);if(R.nevoa&&i<4){const m=(E.hora<8?1:0)*passo(9.5,6.5,E.hora)*1+(E.chuva?.8:0)+.26;neblina(HZ-26+i*12,26+i*4,t*(3+i)+o*c.sp*3.4+i*300,Math.min(.62,.34*m))}
  if(i===0&&!E.chuva&&P.D<.72&&SY<HZ+20)brilho(SX,SY+4,90,K.sun,.3,.9);
  if(R.pecas&&i===4&&ag){const x=mod(-o*.14*3.4-t*26,W*3)-W;for(let c2=0;c2<5;c2++){const X=x+c2*23|0,Y=LT-7;rc(X,Y,22,6,Lbe[M.metal|1<<7]);rc(X,Y,22,1,Lbe[M.metal|3<<7]);rc(X,Y+4,22,1,Lbe[M.red|1<<7]);for(let w=0;w<5;w++)rc(X+2+w*4,Y+2,3,2,Lbe[(P.D>.15?M.bw:M.glass)|1<<7])}}});
 // pássaros
 if(P.D<.7&&!E.chuva)for(let i=0;i<7;i++){const X=mod(i*9+(i%2)*5+t*9-o*.1,W*1.6)-20|0,Y=HZ*.66+((i*7)%16)+Math.sin(t*.6+i)*3|0,f=Math.sin(t*9+i*2)>0?-1:1;px(X,Y,K.near);px(X-1,Y+f*-1,K.near);px(X+1,Y+f*-1,K.near);px(X-2,Y-(f>0?1:0),K.near);px(X+2,Y-(f>0?1:0),K.near)}}
function agua(o,y0,y1,eixo=y0,esp=1.9){const t=E.t,n=y1-y0,nr=P.near;for(let y=y0;y<y1;y++){if(y<0||y>=H)continue;const k=(y-y0)/n,my=cl(eixo-1-(y-y0)*esp|0,0,H-1),wob=Math.round(Math.sin(y*1.7+t*3)*(.5+k*2.1)+Math.sin(y*.6-t*1.4)*k),q=my*W,a=46+k*64+(P.D<.3?34:0)|0,of=o*(.2+k*.55)*3.4;let p=y*W;const wd=5+k*12,lx=K.lx+Math.sin(y*2.3+t*2.2)*3,gl=!E.chuva;for(let x=0;x<W;x++,p++){let X=x+wob;X=X<0?0:X>=W?W-1:X;let c=mx(F[q+X],K.ag,a);const u=x+of|0,r=h2(u>>2,y*7+(t*2.4|0)*0+((u>>5)+(t*3|0)));if(r>.968)c=mx(c,K.cl,60+k*40|0);else if(r<.05)c=mx(c,K.near,40);if(gl){const sd=Math.abs(x-lx);if(sd<wd&&h2((x+t*7|0)>>2,y+((t*5|0)<<5))>.4+sd/wd*.35)c=mx(c,sd<wd*.5?K.sun:K.rim,lerp(150,225,P.D>.2?1:0)-k*40|0)}F[p]=c}}
 if(E.chuva)for(let i=0;i<40;i++){const q=(t*2+h2(i,3))%1,x=h2(i,(t*2+h2(i,3)|0))*W,y=y0+h2(i+50,(t*2+h2(i,3)|0))*n;pm(x-q*3,y,K.cl,120*(1-q));pm(x+q*3,y,K.cl,120*(1-q))}}
function faixa(f,i,off,y,L,sw=1){const p=1+f.y*.0058,o=(off+W*BX0)*p-W*BX0,c=f.c*p,a=Math.floor(o/c)-1,b=Math.ceil((o+W)/c)+1;for(let n=a;n<b;n++){const s=f.k[h2(n,i*17+3)*f.k.length|0];if(s){const big=s.h>16;cola(s,n*c-o+h2(n,i+40)*c*.7,y+(h2(n,i+9)*3|0),L,sw?Math.sin(E.t*1.5+n*1.3)*(s.h>7?big?1.6:1:0):0,h2(n,i)>.5)}}}
// chão em perspectiva
const CHAO={};
CHAO.serra=(()=>{const T=new Tile(512,200,1);for(let y=0;y<200;y++)for(let x=0;x<512;x++){const e=1+y*.012,n=pf(x/32,y*.11/e+3,16,4),q=h2(x/(1+(y>70))|0,y/(1+(y>90))|0),m=n>.62?M.dry:n>.5?M.grass2:n>.36?M.grass:M.grass3;T.set(x,y,y<2?M.earth:q>.985?M.fl2:q>.972?M.fl1:m,q>.97?2:cl(Math.round(1+(pn(x*.2,y*.35,512)-.5)*2.6+(q-.5)*1.1),0,2))}for(let y=20;y<34;y++)for(let x=0;x<512;x++)if(Math.abs(y-27-Math.sin(x/512*12.566)*4)<2.2)T.set(x,y,M.earth,h2(x>>1,y)>.5?1:2);return T})();
CHAO.sp=(()=>{const T=new Tile(512,200,1);for(let y=0;y<200;y++)for(let x=0;x<512;x++){const q=h2(x,y),n=pn(x*.06,y*.1,31);let m=M.asph,s=n>.6&&q>.7?2:n<.3&&q>.7?0:1;if(y<9){m=M.conc;s=(x%12===0||y%4===0)?0:q>.8?2:1}else if(y<11){m=M.conc2;s=y===9?3:0}else if(y<88){if((y===34||y===62)&&x%26<13){m=M.white;s=2}else if(y===36||y===63)s=0;if(y===12||y===86){m=M.line;s=1}if(q>.97)s=2;if(q<.02)s=0}else if(y<91){m=M.conc2;s=y===88?3:0}else{const a=Math.sin(x*.0982+(y>>1)*.35)*5,b=mod(y+a,14)<7;m=b?M.white:M.slate;s=x%8===0||y%6===0?0:q>.7?2:1}T.set(x,y,m,s)}return T})();
TERRAS.sp.faixas=[{y:58,c:27,k:[S.gente[0],0,S.gente[1],S.cop[0],S.gente[3],0,S.lampada]},{y:140,c:40,k:[S.gente[2],0,S.ipe,S.gente[4],S.cop[1],S.caixa,S.gente[5],S.lampada]},{y:166,c:60,k:[S.banca,S.ponto,S.ipeR,S.gente[0],S.cop[2],S.ponto,0]},{y:196,c:80,k:[S.caixa,S.moi[3],S.lampada,S.moi[1]]}];
const LOJAS=(()=>{const T=new Tile(1024,42,1);let x=0,i=0;while(x<1024){const w=Math.min(1024-x,26+h2(i,1)*26|0),c=[M.wall,M.wall3,M.teal,M.wall5,M.brick,M.conc2,M.pink][h2(i,2)*7|0];T.r(x,0,w,42,c,1).r(x,0,1,42,c,0).r(x,8,w,1,c,2);for(let a=3;a<w-5;a+=8)T.r(x+a,2,5,5,M['w'+(h2(x+a,1)*6|0)],2).r(x+a,7,5,1,M.white,2);const k=h2(i,3);if(k<.35){for(let y=16;y<40;y+=2)T.r(x+3,y,w-6,1,M.metal,y%4?1:0);T.r(x+3,15,w-6,1,M.iron)}else if(k<.75){T.r(x+2,17,w-4,20,M.lamp,1);for(let a=0;a<w-6;a+=3)T.r(x+3+a,24+h2(a,i)*5,2,8,[M.red,M.blue,M.green,M.wood,M.fl1][h2(a,x)*5|0],1);T.r(x+(w>>1),17,1,23,M.iron);for(let a=0;a<w-2;a++)T.r(x+1+a,12,1,4,(a>>2)%2?M.white:[M.red,M.teal,M.orange][i%3],a%4>2?2:1)}else for(let y=12;y<40;y++)for(let a=2;a<w-2;a++){const q=Math.sin(a*.35+i)+Math.cos(y*.3+a*.1);T.set(x+a,y,q>.9?M.fl2:q>.2?M.orange:q>-.5?M.teal:M.mus,q*9%2>1?2:1)}T.r(x+4,10,w*.5,2,[M.neon,M.neon2,M.lamp][i%3],2);x+=w;i++}T.r(0,39,1024,3,M.conc2,0);return T})();
const PT=[];for(let i=0;i<70;i++)PT.push({x:0,y:0,vx:0,vy:0,l:0,d:1,c:0,a:0});let pi=0;
function po(x,y,vx,vy,d,c,a){const p=PT[pi=(pi+1)%70];p.x=x;p.y=y;p.vx=vx;p.vy=vy;p.l=p.d=d;p.c=c;p.a=a}
function particulas(dt){for(const p of PT)if(p.l>0){p.l-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;const k=p.l/p.d;pm(p.x,p.y,p.c,p.a*k);pm(p.x+1,p.y,p.c,p.a*k*.8);if(k<.7){pm(p.x,p.y-1,p.c,p.a*k*.8);pm(p.x+1,p.y-1,p.c,p.a*k*.5)}}}
function chove(f=1){if(!E.chuva)return;const t=E.t,n=W*H/900*f|0;for(let i=0;i<n;i++){const z=h2(i,9),sp=300+z*260,x=mod(h2(i,7)*W*1.4-t*(70+E.v*3)*(.6+z),W*1.4)-10,y=mod(h2(i,8)*H+t*sp,H+20)-10,l=4+z*6;for(let q=0;q<l;q++)pm(x-q*.3,y-q,K.chu,(38+z*62)|0)}}
const evAt=(tp,s)=>{for(const e of E.ev)if(e.t===tp&&s>e.a&&s<e.b)return e;return null};
// pedaços especiais da estrada (em px da tela)
function trechos(fn){for(const e of E.ev){const a=e.a*3.4-E.off,b=e.b*3.4-E.off;if(b>-260&&a<W+260)fn(e,a,b)}}
function luzFarol(x,y,n,k,fi=.17,c=K.am){if(k<=0)return;for(let a=0;a<n;a++){const h=1+a*fi,f=(1-a/n)*k*256;for(let q=-h|0;q<=h*1.15;q++)pa(x+a,y+q*1+a*.03,c,f*(Math.abs(q)/h>.75?.45:1)*(.9+di(x+a|0,y+q|0)*.5)|0)}}
function onibusP(bx,by){const t=E.t,mv=Math.min(1,E.v/6),j=mv&&(Math.sin(t*11)+Math.sin(t*7.3)>.9)?1:0,fk=E.freio?1:0;// sombra
 for(let a=-2;a<48;a++)for(let q=0;q<3;q++)pm(bx+a,by+q,K.near,(150-q*45)*(a<1||a>45?.5:1)|0);
 const T=BUS.p;cola(T,bx+23,by-1-j,Lb);if(!E.bordo){px(bx+18,by-15-j,Lb[M.bw|128]);px(bx+18,by-14-j,Lb[M.bw|128]);px(bx+19,by-14-j,Lb[M.bw|128])}
 const q=(E.s/.5)%6.283;for(const w of[7,11,32]){const cx=bx+w+1,cy=by-2;for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)if(x*x+y*y<7)px(cx+x,cy+y,Lb[(x*x+y*y<2?M.metal:M.tire)|(x*x+y*y<2?2:1)<<7]);px(cx+Math.cos(q)*1.3+.5,cy+Math.sin(q)*1.3+.5,Lb[M.iron|0])}
 const nt=cl((P.D-.1)*1.6);if(E.farol)luzFarol(bx+46,by-5-j,95,.12+nt*.42);if(E.cabine>.5&&nt){for(let a=-14;a<60;a++)for(let r=0;r<9;r++)pa(bx+a,by+r,K.am,nt*36*Math.exp(-Math.abs(a-22)/22)*(1-r/9)|0);brilho(bx+22,by-11,40,K.am,.10*nt,.6)}
 if(E.freio){rc(bx,by-5-j,2,3,K.vm);brilho(bx,by-4,13,K.vm,.9)}else if(nt)brilho(bx,by-4,6,K.vm,.5);if(E.seta&&t*1.6%1<.5){rc(bx+44,by-5,2,2,K.am);rc(bx,by-7,1,2,K.am);brilho(bx+45,by-4,7,K.am,.55);brilho(bx,by-5,6,K.am,.45)}
 if(mv&&h2(t*30|0,2)<.3)po(bx-1,by-3,-E.v*1.2-4,-3-h2(t*60|0,3)*4,.9,K.cl,80);if(mv&&h2(t*30|0,5)<(E.chuva?.9:.25))po(bx+[7,32][t*60%2|0],by-1,-E.v*1.5,-7,.45,E.chuva?K.chu:K.cs,110)}
function lado(dt){const t=E.t,o=E.off,L=Lr,sp=R.pecas;fundo(E.s);agua(E.s,LT,RD-3);
 // beira
 const ba=(x)=>Math.round(pn((x+o*.96)*.06,5,4096)*5);{const l=sp?Lr:Lbe;trechos(()=>{});for(let x=0;x<W;x++){const s=(x+o)/3.4,pt=!sp&&evAt('ponte',s),e=sp?3:pt?-9:ba(x);for(let y=RD-5-e;y<RD;y++){const q=h2(x+o|0,y);px(x,y,l[(sp?(y<RD-6?M.conc3:M.conc2):q>.8?M.rock:M.grass3)|(y===RD-5-e?2:q>.5?1:0)<<7])}}}
 {const c=34,of=o*.93,a=Math.floor(of/c)-2,b=Math.ceil((of+W)/c)+2;for(let n=a;n<b;n++){const X=n*c-of+h2(n,5)*20;if(!sp&&evAt('ponte',(X+o)/3.4))continue;const s=R.beira[h2(n,71)*R.beira.length|0];if(s)cola(s,X,RD-4+(s===S.pier?-3:0),Lbe,s.h>10&&s!==S.pier?Math.sin(t*1.4+n):0);}const c2=120,o2=o*.4,a2=Math.floor(o2/c2)-1,b2=Math.ceil((o2+W)/c2)+1;for(let n=a2;n<b2;n++){const s=R.barcos[h2(n,73)*R.barcos.length|0];if(s){const X=n*c2-o2+h2(n,6)*70+Math.sin(t*.3+n)*4,Y=LT+12+h2(n,8)*(RD-LT-30)+(Math.sin(t*1.5+n)>.3?1:0)|0;for(let j=1;j<s.h;j++)for(let x=-s.w/2;x<s.w/2;x++){const i=s.d[(s.h-j)*s.w+(x+s.w/2|0)];if(i)pm(X+x+Math.sin(j+t*3)*.9,Y+j,Lbe[i],110)}cola(s,X,Y,Lbe)}}}
 // túnel, parede de dentro
 trechos((e,a,b)=>{if(e.t!=='tunel')return;if(!sp){for(let x=Math.max(0,a|0);x<Math.min(W,b);x++)for(let y=RD-30;y<RD;y++){const q=h2(x+o|0,y>>1);px(x,y,L[M.rock2|(q>.7?1:0)<<7])}for(let n=Math.floor((a+o)/40)*40+20;n<b+o;n+=40)if(n>a+o)brilho(n-o,RD-27,24,K.am,.55)}else{for(const q of[a+8,b-16])rc(q,RD-46,7,46,L[M.conc2|1<<7])}});
 // mureta e guard-rail
 if(sp){rc(0,RD-6,W,5,L[M.conc|1<<7]);rc(0,RD-6,W,1,L[M.conc|3<<7]);const a=Math.floor(o/28);for(let n=a;n<a+W/28+1;n++)rc(n*28-o|0,RD-5,1,4,L[M.conc3|0]);const c=96,a2=Math.floor(o/c)-1;for(let n=a2;n<a2+W/c+3;n++){const X=n*c-o|0;cola(S.lampada,X,RD-5,L);if(P.D>.2){brilho(X+4,RD-48,15,K.am,.8);brilho(X+4,RD-8,34,K.am,.3,.8)}}}
 else for(let x=0;x<W;x++){const u=x+o|0,pt=evAt('ponte',u/3.4);if(pt){for(let y=RD-5;y<RD;y++)px(x,y,L[M.cliff|(y===RD-5?3:(u+(y>>1)*4)%9===0?0:1)<<7])}else{px(x,RD-5,L[M.metal|3<<7]);px(x,RD-4,L[M.metal|1<<7]);if(mod(u,16)===0)for(let y=RD-5;y<RD;y++)px(x,y,L[M.metal|0]);if(mod(u,48)===8&&P.D>.3)px(x,RD-4,K.am)}}
 // asfalto
 for(let y=RD;y<RD+12;y++){let p=y*W;const j=y-RD;for(let x=0;x<W;x++,p++){const u=x+o|0,q=h2(u,y*3);let m=M.asph,s=j===0?2:q>.93?2:q<.06?0:1;if(j===5&&mod(u,22)<11){m=M.line;s=2}if(j===1||j===10){m=M.white;s=1}if(j===11){m=sp?M.conc:M.earth;s=q>.5?2:1}F[p]=L[m|s<<7]}}
 if(E.chuva)for(let y=RD+1;y<RD+11;y++)for(let x=0;x<W;x++)if(h2((x+o|0)>>3,y)>.35){const i=y*W+x;F[i]=mx(F[i],F[(RD-3-(y-RD)*3)*W+x],105)}
 // carros na outra pista
 const nc=sp?6:2,esp=sp?52:150;for(let i=0;i<nc;i++){const X=mod(i*esp+h2(i,4)*30-E.t*(sp?26:22)*3.4*.35-o*1.0,nc*esp+60)-40;const c=S.car[(i*3+(sp?1:0))%S.car.length];cola(c,X,RD+4,Lb,0,1);if(P.D>.2){luzFarolE(X-7,RD+2,40,.3);brilho(X+7,RD+2,4,K.vm,.8)}}
 const bx=E.cena?.busX??Math.round(W*BX0+(E.v-20)*.5)-4,by=RD+10;E.bx=bx;if(!E.cena?.semBus)onibusP(bx,by);
 // chão da frente
 const C=CHAO[E.terra],y0=RD+12;
 if(sp){rc(0,RD+12,W,1,L[M.conc|3<<7]);rc(0,RD+13,W,4,L[M.conc2|1<<7]);rc(0,RD+17,W,2,L[M.conc3|0]);for(let n=Math.floor(o/24);n<(o+W)/24;n++)rc(n*24-o|0,RD+13,1,4,L[M.conc3|0]);const l=Lf[1];camada(LOJAS,l,o*.82,RD+19);for(let y=RD+19;y<RD+36;y++)for(let x=0,p=y*W;x<W;x++,p++)F[p]=mx(F[p],K.near,150-(y-RD-19)*8);}
 const y1=sp?RD+61:y0;for(let y=y1;y<H;y++){const j=y-y1+(sp?0:0),r=Math.min(199,j),p=1+(y-y0)*.0058,l=Lf[Math.min(7,j/22|0)],q=r*512,du=1/p;let i=y*W,uf=E.s*3.4+W*BX0*(1-du)+8192;for(let x=0;x<W;x++,i++,uf+=du)F[i]=l[C.d[q+((uf|0)&511)]]}
 if(sp){// pilares e rua de baixo
  const c=112;for(let n=Math.floor(o/c)-1;n<(o+W)/c+1;n++){const X=n*c-o+30|0;for(let y=RD+18;y<RD+68;y++){const w=y<RD+26?14-(y-RD-18):6;for(let a=-w;a<=w;a++)px(X+a,y,Lf[0][(h2(n,3)>.5&&y>RD+40&&y<RD+62?(h2(a+n*9>>1,y>>2)>.5?M.orange:M.teal):M.conc2)|(a>w*.4?2:a<-w*.4?0:1)<<7])}if(P.D>.2)brilho(X+48,RD+66,36,K.am,.26,.5)}
  for(let f=0;f<3;f++){const jy=[22,46,72][f],Y=RD+61+jy,p=1+(Y-y0)*.0058,dr=f<2?1:-1,vv=[12,16,-13][f]*3.4*p,g=110,N=5;for(let i=0;i<N;i++){const X=mod(i*g+h2(i,f)*50+t*vv-E.s*3.4*p,N*g)-60,s=f===0?S.carM[(i*2+f)%6]:S.carM[(i+f*2)%6];for(let a=-13;a<14;a++)pm(X+a,Y+1,K.near,120);cola(s,X,Y,Lf[2],0,dr<0);if(P.D>.2){if(dr>0)luzFarol(X+13,Y-4,34,.4,.2);else luzFarolE(X-13,Y-4,34,.4);brilho(X-13*dr,Y-4,7,K.vm,.8)}}}
  R.faixas.forEach((f,i)=>{faixa(f,i,o,RD+12+f.y,Lf[Math.min(7,2+i)]);});if(P.D>.2){const f=R.faixas[1];}}
 else{trechos((e,a,b)=>{if(e.t!=='ponte')return;const cx=W*BX0;for(let y=y0;y<H;y++){const j=y-y0,pp=1+Math.max(0,j-40)*.0058,p2=j<40?1:1+j*.0058,xa=Math.max(0,cx+(a-cx)*(1+j*.0058)+Math.sin(j*.3)*2|0),xb=Math.min(W,cx+(b-cx)*(1+j*.0058)+Math.cos(j*.3)*2|0);for(let x=j<40?Math.max(0,a|0):xa;x<(j<40?Math.min(W,b|0):xb);x++){let c;if(j<40){const u=mod(x-a,46),du=(u-23)/18,dv=(j-40)/29,ab=du*du+dv*dv<1;if(!ab){const br=mod(x-a+(j>>2&1)*4|0,8)===0||j%4===3;c=L[M.cliff|(j<2?3:br?0:du*du+dv*dv<1.25?2:h2(x-a>>3,j>>2)>.5?1:2)<<7]}else{const du2=(u-29)/18;c=du2*du2+dv*dv>=1?L[M.cliff|0]:mx(F[(LT+20+((j*.6)|0))*W+x],K.ag,70)}}else{const my=cl(y0+79-j,0,H-1)|0,X=cl(x+Math.sin(y*1.3+t*3)*2|0,0,W-1);c=mx(F[my*W+X],K.ag,120);if(h2((x+o*p2|0)>>2,y*5+(t*3|0))>.965)c=mx(c,K.cl,90)}F[y*W+x]=c}}});
  R.faixas.forEach((f,i)=>{const p=1+f.y*.0058;const of=(o+W*BX0)*p-W*BX0;const y=y0+f.y,c=f.c*p,a=Math.floor(of/c)-1,b=Math.ceil((of+W)/c)+1;if(y>H+40)return;for(let n=a;n<b;n++){const s=f.k[h2(n,i*17+3)*f.k.length|0];if(!s)continue;const X=n*c-of+h2(n,i+40)*c*.7,wr=(W*BX0+(X-W*BX0)/p+o)/3.4;let skip=0;for(const e of E.ev)if(e.t==='ponte'&&wr>e.a-3&&wr<e.b+3)skip=1;if(!skip)cola(s,X,y+(h2(n,i+9)*3|0),Lf[Math.min(7,i)],s.h>7&&!S.ped.includes(s)&&!S.pedG.includes(s)?Math.sin(t*1.5+n*1.3)*(s.h>16?1.7:1.1):0,h2(n,i)>.5)}});
  const n0=Math.floor(o/3400)-0;for(let n=n0;n<n0+2;n++)cola(S.band,n*3400+900-o,RD+14,L)}
 // túnel, rocha da frente / viaduto
 trechos((e,a,b)=>{if(e.t!=='tunel')return;if(!sp)for(let x=Math.max(0,a-90|0);x<Math.min(W,b+90);x++){const u=x+o,dn=x<a?(x-a+90)/90:x>b?(b+90-x)/90:1,e2=sm(cl(dn))*(66+pn(u*.03,8,4096)*34),dt_=x>a&&x<b;for(let y=RD-e2|0;y<RD+14;y++){const m=mod(u-a-o,40);if(dt_&&y>RD-25+Math.max(0,(Math.abs(m-23.5)-10)*.9)&&y<RD+12&&m>7)continue;const rl=REL[((y*1.3|0)&255)<<8|(u&255)],q=rl/3,d=y-(RD-e2),gr=d<5+REL[40<<8|(u*3&255)]*4;px(x,y,L[(gr?(h2(u,y)>.5?M.grass:M.grass3):dt_&&y>RD-31?M.cliff:M.rock)|(dt_&&y>RD-31&&m<8?(m>4?2:1):dt_&&y===RD-31?3:rl)<<7])}if(h2(u|0,91)>.955&&dn>.2)cola(S.pin[h2(u|0,3)*5|0],x,RD-e2+5,L)}
  else{rc(a-20,RD-62,b-a+40,15,L[M.conc2|1<<7]);rc(a-20,RD-62,b-a+40,2,L[M.conc|3<<7]);rc(a-20,RD-49,b-a+40,2,L[M.conc3|0]);for(let q=a-16;q<b+16;q+=9)rc(q,RD-67,1,5,L[M.metal|1<<7]);rc(a-20,RD-67,b-a+40,1,L[M.metal|2<<7]);for(const q of[a-6,b+2]){rc(q,RD-47,9,64,L[M.conc|1<<7]);rc(q+6,RD-47,3,64,L[M.conc|3<<7]);rc(q,RD-47,1,64,L[M.conc3|0])}if(P.D>.2)brilho((a+b)/2,RD-44,40,K.am,.4);const c=S.car[(e.a|0)%7];cola(c,lerp(a-14,b+14,(t*.25)%1),RD-62,Lb)}});
 // fios e primeiro plano
 {const o2=o*1.8,per=230,yp=RD-62;if(!sp)for(let x=0;x<W;x++){const m=mod(x+o2,per);if(m<3)for(let y=yp;y<RD+50;y++)px(x,y,Lfr[M.trunk|(m>1.9?2:0)<<7]);if(m>per-11||m<14){px(x,yp+5,Lfr[M.trunk]);px(x,yp+6,Lfr[M.trunk])}if(Math.abs(m-1-9)<1||Math.abs(m-per+8)<1)px(x,yp+4,Lfr[M.white|128]);for(let w=0;w<2;w++)px(x,yp+4+w*2+Math.round(Math.sin(m/per*Math.PI)*(15+w*3)),K.near)}
  if(!sp){const a=Math.floor((o2+30)/per),X=a*per+115-o2;if(h2(a,5)>.3)for(let i=0;i<4;i++)rc(X+i*5-8,yp+2+Math.round(Math.sin((115+i*5-8)/per*Math.PI)*15),2,2,K.near)}}
 R.frente.forEach((f,i)=>{const of=o*f.sp,a=Math.floor(of/f.c)-1;for(let n=a;n<(of+W)/f.c+1;n++){const s=f.k[h2(n,i+50)*f.k.length|0];if(s){const X=n*f.c-of+h2(n,i+60)*f.c*.5;cola(s,X,RD+12+f.y+(i?30:0),Lfr,s.h>60?Math.sin(t+n)*2:0);if(s===S.lampG&&P.D>.2)brilho(X+10,RD+12+f.y+(i?30:0)-140,30,K.am,.7)}}});
 particulas(dt);chove()}
function luzFarolE(x,y,n,k){for(let a=0;a<n;a++){const h=1+a*.16,f=(1-a/n)*k*256;for(let q=-h|0;q<=h;q++)pa(x-a,y+q,K.am,f*(.9+di(x-a|0,y+q|0)*.5)|0)}}

// ==== tras.js ====
// PLANO TRÁS: estrada com ponto de fuga, curvas e morros.
const FO=293,CH=5.2,ZB=12.47,NZ=150,ZS=[],rZ=new Float32Array(2000),rX=new Float32Array(2000),tX=new Float32Array(NZ),tY=new Float32Array(NZ),tM=new Int16Array(NZ);for(let i=0;i<NZ;i++)ZS[i]=2.6*Math.pow(1.034,i);
const curva=s=>Math.sin(s*.0057)*.0030+Math.sin(s*.0131+2)*.0016,morro=s=>Math.sin(s*.021)*1.7+Math.sin(s*.0083+1)*3.4;
const TEX=(()=>{const d=new Uint8Array(65536);for(let y=0;y<256;y++)for(let x=0;x<256;x++)d[y<<8|x]=cl((pf(x/16,y/16,16,4)*.9+h2(x,y)*.35-.1)*255,0,255);return d})();
let hzT=0,topo=0;
function PJ(X,h,z){const q=cl(Math.log(z/2.6)/.033435,0,NZ-1.01),i=q|0,f=q-i,k=FO/z;PJ.x=tX[i]+(tX[i+1]-tX[i])*f+X*k;PJ.y=tY[i]+(tY[i+1]-tY[i])*f-h*k;PJ.k=k;PJ.c=tM[i];PJ.zl=Math.min(7,z/42+di(z*3|0,1)*.0|0)<<9;return PJ}
function prepT(){const s=E.s-ZB,cx=W/2-1.35*0,h0=morro(s),i0=morro(s+ZB);let x=0,dx=0,pz=0,mn=H+400;const inc=(morro(s+40)-h0)/40*.55;for(let i=0;i<NZ;i++){const z=ZS[i],dz=z-pz;dx+=(curva(s+z*.5+pz*.5))*dz;x+=dx*dz*.5;pz=z;const d=morro(s+z)-h0-inc*z;tX[i]=cx+(x-1.55)*FO/z;tY[i]=HZ+(CH-d)*FO/z;tM[i]=mn;const y=Math.ceil(tY[i]);if(y<mn){const z0=i?ZS[i-1]:z*.9,y0=i?tY[i-1]:H+60,x0=i?tX[i-1]:tX[i];for(let r=Math.min(H-1,mn-1);r>=y&&r>=0;r--){const k=cl((y0-r)/Math.max(.01,y0-tY[i]));const iz=1/z0+(1/z-1/z0)*k;rZ[r]=1/iz;rX[r]=x0+(tX[i]-x0)*k}mn=y}}topo=Math.max(0,mn)}
function parede(X,h0,h1,m,za,zb,s){// muro contínuo ao longo da via
 let px0=null,y0a,y0b;for(let i=NZ-1;i>=0;i--){const z=ZS[i];if(z>zb||z<za)continue;const k=FO/z,x=tX[i]+X*k,ya=tY[i]-h1*k,yb=tY[i]-h0*k;if(px0!==null&&Math.abs(x-px0)<W*2){const n=Math.ceil(Math.abs(x-px0))+1,zl=Math.min(7,z/42|0)<<9;for(let j=0;j<=n;j++){const f=j/n,X_=px0+(x-px0)*f|0;if(X_<0||X_>=W)continue;const a=y0a+(ya-y0a)*f,b=y0b+(yb-y0b)*f,zz=E.s-ZB+lerp(ZS[Math.min(NZ-1,i+1)],z,f),jt=mod(zz,4)<.22;for(let y=Math.max(0,a|0);y<=Math.min(H-1,b|0,tM[i]);y++)F[y*W+X_]=Lz[m|(y-a<1.5?3:jt?0:s)<<7|zl]}}px0=x;y0a=ya;y0b=yb}}
const FAC=[0,1,2,3,4,5].map(k=>{const T=new Tile(32,128),wl=[M.conc,M.wall2,M.wall4,M.brick,M.slate,M.wall5][k];for(let y=0;y<128;y++)for(let x=0;x<32;x++){const u=x%8,v=y%6,i=h2((x>>3)*7+k*100,(y/6|0)*3);let m=wl,s=1;if(k%3===0){if(u>1&&u<7&&v>1&&v<5){m=M[(k===0&&i>.6?'c':'w')+(i*(k===0&&i>.6?1:1)*5.9%(k===0&&i>.6?3:6)|0)];s=2}else if(v===5&&u>0){m=M.white;s=1}}else if(k%3===1){if(v>0&&v<4){m=M['w'+(h2(x>>2,(y/6|0)+k*50)*6|0)];s=x%4===0?0:2}}else{if(u<5&&v<5){m=M['c'+(h2(x>>3,(y/6|0)+k*9)*3|0)];if(h2(x>>3,y/6|0)>.5)m=M['w'+(h2(x>>3,y/6+3|0)*6|0)];s=u===0?3:2}else s=u===7?2:0}T.set(x,y,m,s)}return T});
function predioZ(X0,X1,z0,z1,h,sd,lad){const T=FAC[sd%6];if(z0<5)z0=5;const zl=z=>Math.min(7,z/46|0)<<9,bs=-10;const a=PJ(X0,h,z0),ax=a.x,ay=a.y,ak=a.k,az=zl(z0);const fx1=ax+(X1-X0)*ak,by=Math.min(H-1,ay+(h-bs)*ak,PJ.c);const b=PJ(X0,h,z1),bx=b.x,byy=b.y;const inn=lad>0?ax:fx1;const Xi=lad>0?X0:X1;
 // face lateral
 PJ(Xi,h,z1);const x1=PJ.x,y1=PJ.y,k1=PJ.k;const n=Math.abs(x1-inn),st=x1>inn?1:-1;for(let i=0;i<=n;i++){const x=inn+st*i|0;if(x<0||x>=W)continue;const f=i/Math.max(1,n),k=lerp(ak,k1,f),z=FO/k,yt=lerp(ay,y1,f),yb=Math.min(H-1,yt+(h-bs)*k,RDT),u=(z+E.s-ZB)*2&31,l=zl(z),sb=lad>0?1:0;for(let y=Math.max(0,yt|0);y<=yb;y++){const v=(y-yt)/k*2&127,q=T.d[v*32+u];F[y*W+x]=Lz[(q&127)|((y-yt<1.5)?3:Math.max(0,(q>>7&3)-1+ (lad<0?1:0)))<<7|l]}}
 if(z0<=5.01)return;const xa=Math.max(0,Math.ceil(Math.min(ax,fx1))),xb=Math.min(W-1,Math.max(ax,fx1)|0);for(let y=Math.max(0,ay|0);y<=by;y++){const v=((y-ay)/ak*2&127)*32;for(let x=xa;x<=xb;x++){const q=T.d[v+((x-ax)/ak*2&31)];F[y*W+x]=Lz[(q&127)|(y-ay<1.5?3:q>>7&3)<<7|az]}}
 if(h2(sd,9)>.5){const X=(ax+fx1)/2;rc(X,ay-ak*6,Math.max(1,ak*.25),ak*6,Lz[M.iron|128|az]);if((E.t+sd)%1.4<.7&&P.D>.3)brilho(X,ay-ak*6,6,K.vm,.9)}else rc(ax+(fx1-ax)*.3,ay-ak*2.6,(fx1-ax)*.35,ak*2.7,Lz[M.conc3|128|az])}
let RDT=2000;
function tras(dt){const t=E.t,sp=R.pecas,s=E.s-ZB;prepT();RDT=H;const C=R.camadas,hz=HZ,o=E.rumo*300/3.4+4000;
 // fundo com o rumo da curva
 ceu(o*.05);C.forEach((c,i)=>{if(sp&&i===4)return;const y0=(c.lago?LT+c.lago-4:HZ+c.base+22)-R.T[i].h,of=o*3.4*(.5+i*.14)+i*131+E.s*c.sp*.3;camada(R.T[i],R.L[i],of,y0);vivos(R.T[i],R.L[i],of,y0);if(R.nevoa&&i<4)neblina(HZ-20+i*10,26,t*3+of*.2,.12+(E.chuva?.2:0)+(E.hora<8?.15:0));if(i===0&&!E.chuva&&P.D<.72&&SY<HZ+20)brilho(SX,SY+4,90,K.sun,.3,.9)});
 const tu=E.ev.find(e=>e.t==='tunel'&&e.b>s+4),dentro=tu&&tu.a<s+3;const nt=cl((P.D-.1)*1.6);
 // chão linha a linha
 const bri=E.ev.find(e=>e.t==='ponte');for(let y=topo;y<H;y++){const z=rZ[y],ik=z/FO,zw=s+z,cx=rX[y],e=Math.max(-6,Math.min(5,Math.floor(-Math.log2(ik))))-1,kx=Math.pow(2,e),dz=z*z/(FO*CH),kz=Math.pow(2,Math.min(4,Math.floor(-Math.log2(dz)))),tz=(zw*kz&255)<<8,zl=Math.min(7,Math.max(0,z/42+di(y*3,y)*.5)|0)<<9,br=bri&&zw>bri.a&&zw<bri.b&&!sp,lar=sp?8:5.1;let p=y*W,X=-cx*ik;const dash=mod(zw,9)<4.5,mw=Math.max(.07,ik*.6),my=cl(2*(HZ+16)-y|0,0,H-1)*W;
  for(let x=0;x<W;x++,p++,X+=ik){const a=X<0?-X:X;let m,q=TEX[tz|(X*kx*1.5&255)],sh=q>168?2:q<70?0:1;
   if(a<lar){m=M.asph;sh=q>196?2:q<34?0:1;if(a<4.9+ (sp?3:0)){const r=Math.abs(Math.abs(a-(sp?1.9:2))-.9);if(r<.28&&q<(z<30?118:90))sh=0;if(sp?((Math.abs(a-3.9)<mw)&&dash)||a<mw*1.3||Math.abs(a-7.3)<mw*1.3:Math.abs(a-4.2)<mw||(a<mw&&dash)){m=a<1?M.line:M.white;sh=2}}if(!sp&&a>4.5){m=q>110?M.earth:M.asph;}
     if(E.chuva&&(m!==M.white)){let c=Lz[m|sh<<7|zl];const k=TEX[(zw*2&255)<<8|(X*9&255)];if(k>120)c=mx(c,F[cl(HZ-(y-HZ)*.9|0,0,H-1)*W+x],k>150?120:70);F[p]=c;continue}}
   else if(sp){m=((zw>>4)+(X>>4))%3===0?M.leaf:mod(zw,40)<9?M.asph3:[M.conc3,M.roof2,M.asph3,M.slate][h2(zw>>3,X>>3)*4|0];if(mod(X,8)<.5||mod(zw,8)<.5)sh=0;if(q>225&&P.D>.3){F[p]=K.am;continue}}
   else if(br||X<-9.5-TEX[zw*2&255]/90){const c0=F[my+cl(x+Math.sin(y*1.6+t*3)*2|0,0,W-1)];let c=mx(c0,K.ag,80);const g=h2(X*kx*1.5|0,(zw*kz|0)+(t*3|0));if(g>.95)c=mx(c,K.cl,120);if(Math.abs(x-K.lx)<7+(y-HZ)*.1&&g>.5&&!E.chuva)c=mx(c,K.sun,190);F[p]=c;continue}
   else{const q2=TEX[(zw*3&255)<<8|(X*3+77&255)];m=a<5.9?M.earth:X<-8.6?(q>120?M.ped2:M.sand)||M.sand:q2>175?M.dry:q2>135?M.grass2:q2>80?M.grass:M.grass3;if(q>236&&z<50){m=q2>140?M.fl2:M.fl1;sh=2}}
   F[p]=Lz[m|sh<<7|zl]}}
 // lâmpadas e objetos, de longe para perto
 const obj=(T,X,h,z,sw)=>{const q=PJ(X,0,z);if(q.x<-200||q.x>W+200)return;colaZ(T,q.x,q.y+1,h*q.k/T.h,Lz,Math.min(7,z/46|0)<<9,1e9,sw||0);return q};
 const Z1=260,ps=sp?16:7;let muro=Z1;for(let n=Math.floor((s+Z1)/ps);n*ps>s+2;n--){const z=n*ps-s,wz=n*ps,noT=E.ev.some(e=>e.t==='tunel'&&wz>e.a-6&&wz<e.b+4),br=!sp&&E.ev.some(e=>e.t==='ponte'&&wz>e.a-4&&wz<e.b+4);
  if(tu&&!dentro&&!sp&&Math.abs(tu.a-wz)<ps/2+.01&&z>4)boca(tu.a-s);
  if(sp){for(const l of[1,-1]){const r=h2(n,l+5);if(r>.14){const X=13+h2(n,l+8)*9,w=11+h2(n,l)*9,h=6+Math.pow(h2(n,l+3),1.8)*58;l>0?predioZ(X,X+w,z,z+ps*.8,h,(n*7+l*3)&1023,1):predioZ(-X-w,-X,z,z+ps*.8,h,(n*5+9)&1023,-1)}else if(z<150){obj(S.copG[n&1],l*14,13,z)}if(z<170)obj(S.cop[n%3],l*(10.4+r*3),7,z)}}
  else if(!br&&!noT){const r=h2(n,1),r2=h2(n,2),c=pn(wz*.01,7,4096);if(c>.3){obj(S.pinG[n%3],9.5+r*7,9+r2*9,z,Math.sin(t+n)*.004);if(r>.3)obj(S.pinG[(n+1)%3],19+r2*22,12+r*8,z);if(r2>.5)obj(S.pinG[(n+2)%3],38+r*40,14,z)}else{obj(S.pedG[n%2],16+r*6,3.4+r2*3,z);obj(S.pinG[n%3],12+r2*9,8+r*7,z);if(r>.5)obj(S.copG[n&1],22+r2*10,10,z)}
    obj(r>.5?S.moiG[n&1]:S.capG[n%3],7+r2*2,r>.5?1.8:1.2,z);if(r2>.75)obj(S.ped[n%4],6.6,.9,z);if(r<.22)obj(S.pinG[n%3],-8.8,6+r2*6,z);if(r>.6)obj(S.capG[n%3],-7.6,1,z);if(n%15===0)obj(S.marco,5.6,1,z);if(n%41===7)obj(S.placaA,6.4,3,z);if(n%59===9)obj(S.placa,6.6,4,z);if(n%486===120)obj(S.band,11,7,z)}
  // muros do trecho
  if(sp){parede(-8,0,1,M.conc,Math.max(2.6,z-1),z+ps+1,1);parede(8,0,1,M.conc,Math.max(2.6,z-1),z+ps+1,2)}else if(br){parede(-5.7,0,1.1,M.cliff,Math.max(2.6,z-.5),z+ps,1);parede(5.7,0,1.1,M.cliff,Math.max(2.6,z-.5),z+ps,2)}else if(!noT){parede(-5.9,.45,.8,M.metal,Math.max(2.6,z-.5),z+ps,1);for(let j=0;j<2;j++){const q=PJ(-5.9,.8,z+j*3.5);if(q.k>1)rc(q.x,q.y,Math.max(1,q.k*.14),q.k*.8,Lz[M.metal|Math.min(7,z/42|0)<<9])}}
  // postes
  if(n%(sp?2:5)===0&&!noT&&!br){const q=PJ(sp?8.3:-7,0,z),h=sp?9:8.5,x=q.x,y=q.y,k=q.k,z9=Math.min(7,z/46|0)<<9,m=sp?M.iron:M.trunk;rc(x,y-h*k,Math.max(1,k*.18),h*k,Lz[m|128|z9]);if(sp){rc(x-k*2.4,y-h*k,k*2.4,Math.max(1,k*.14),Lz[m|256|z9]);rc(x-k*2.6,y-h*k,k*.9,Math.max(1,k*.2),Lz[M.lamp|256|z9]);if(P.D>.2){brilho(x-k*2.2,y-h*k,Math.min(46,4+k*1.5),K.am,.75);brilho(x-k*3,y,Math.min(90,k*6),K.am,.22,.35)}}else{rc(x-k*.9,y-(h-.7)*k,k*1.9,Math.max(1,k*.14),Lz[m|128|z9]);if(z<200){const q2=PJ(-7,h-.6,z+35);for(const d of[-.8,.8]){const x0=x+d*k,y0=y-(h-.7)*k,x1=q2.x+d*q2.k,y1=q2.y;lin(x0,y0,x1,y1,(a,b,f)=>px(a,b+Math.sin(f*3.14)*k*.9*(1-f*.6),K.near))}}}}
  if(sp&&tu&&!dentro&&Math.abs(tu.a-wz)<ps/2+.01)passarela(tu.a-s)}
 // trânsito
 for(let i=0;i<(sp?5:2);i++){const ida=sp&&i>2,L0=sp?260:420,z=mod((ida?h2(i,3)*200+Math.sin(t*.1+i)*25+i*40:i*(sp?88:210)-E.s*1-t*17),L0)+(ida?16:5);if(z<7)continue;const X=ida?(i%2?5.7:5.6):(sp?(i%2?-5.7:-1.9):-2.1),T=(ida?S.carT:S.carF)[i%4],q=PJ(X,0,z);const k=1.8*q.k/36;for(let a=-k*17;a<k*17;a++)pm(q.x+a,q.y,K.near,130);colaZ(T,q.x,q.y+1,k,Lz,Math.min(7,z/46|0)<<9);if(P.D>.2){const g=Math.min(30,3+q.k*1.4);for(const d of[-.65,.65])brilho(q.x+d*q.k,q.y-.75*q.k,g*(ida?.55:1),ida?K.vm:K.am,.95)}}
 if(dentro&&!sp)interior(tu,s);
 // clarão do farol na pista
 const by=HZ+CH*FO/ZB|0;const cv=curva(E.s+18);if(nt>0&&E.farol){for(let y=Math.max(topo,HZ+14);y<by-20;y++){const z=rZ[y];if(z<ZB||z>95)continue;const k=FO/z,c=rX[y]+1.9*k,w=(1.3+(z-ZB)*.11)*k,f=(1-(z-ZB)/84)*nt*.95*256;for(let x=c-w|0;x<c+w;x++){const d=Math.abs(x-c)/w;pa(x,y,K.am,f*(1-d*d)*(.85+di(x,y)*.5)|0)}}}
 onibusT(W/2+.3*FO/ZB+cv*-900,by,cv);particulas(dt);chove(1.2)}
function boca(z){const q=PJ(0,0,z),k=q.k,cx=q.x,cy=q.y-1*k,R0=6.6*k,zl=Math.min(7,z/46|0)<<9;if(z<3)return;const top=26*k;for(let y=Math.max(0,q.y-top|0);y<Math.min(H,q.y+2);y++)for(let x=0;x<W;x++){const dx=x-cx,dy=y-cy,d=Math.sqrt(dx*dx+dy*dy),e=top*(1-Math.pow(Math.abs(dx)/(34*k),2))*(.8+pn(x/k*.25+50,3,999)*.3);if(q.y-y>e)continue;if(d<R0||(y>cy&&Math.abs(dx)<R0)){if(y<rodape(z))F[y*W+x]=mx(Lz[M.rock2],K.am,cl(1-d/R0)*60|0);continue}const u=(x-cx)/k,v=(y-cy)/k,n=REL[((v*9+900|0)&255)<<8|((u*7+900|0)&255)];F[y*W+x]=Lz[(d<R0*1.16?M.cliff:q.y-y>e-2.4*k?M.grass3:M.rock)|(d<R0*1.16?(Math.atan2(dy,dx)*9|0)%2?1:2:n)<<7|zl]}brilho(cx,cy-R0*.6,R0*.9,K.am,.5)}
const rodape=z=>PJ(0,0,z).y;
function passarela(z){if(z<4)return;const q=PJ(0,0,z),k=q.k,x=q.x,y=q.y,zl=Math.min(7,z/46|0)<<9;rc(0,y-9.4*k,W,3*k,Lz[M.conc2|128|zl]);rc(0,y-9.4*k,W,Math.max(1,k*.3),Lz[M.conc|3<<7|zl]);rc(0,y-6.6*k,W,Math.max(1,k*.3),Lz[M.conc3|zl]);rc(0,y-10.6*k,W,Math.max(1,k*.12),Lz[M.metal|256|zl]);for(let a=-30;a<30;a+=2)rc(x+a*k,y-10.6*k,Math.max(1,k*.1),1.2*k,Lz[M.metal|128|zl]);for(const a of[-10.5,9])rc(x+a*k,y-6.5*k,1.5*k,6.5*k,Lz[M.conc|(a>0?2:1)<<7|zl]);cola(S.car[3],x+((E.t*9)%50-25)*k,y-9.4*k,Lb)}
function interior(tu,s){const zf=tu.b-s,cX=W/2-.3*0+1.55*0,A0=6.6*6.6-3.5*3.5;for(let y=0;y<H;y++)for(let x=0;x<W;x++){const z0=y>=topo?rZ[y]:1e9;const dx=(x-cX)/FO,dy=(HZ-y)/FO,ox=1.55,B=ox*dx+3.5*dy,A=dx*dx+dy*dy,z=(-B+Math.sqrt(Math.max(0,B*B+A*(6.6*6.6-ox*ox-3.5*3.5))))/(A+1e-6);if(z<z0){if(z<zf){const zw=s+z,l=mod(zw,14),g=Math.exp(-Math.min(l,14-l)*.5),an=(dx*z+ox),hh=CH+dy*z,n=h2(zw*2|0,an*3|0);let c=Lz[M.rock2|Math.max(0,REL[((an*14+600|0)&255)<<8|(zw*9&255)]-(n>.8?0:1))<<7];if(hh>5.9&&Math.abs(an)<1&&l<2)c=K.br;else c=mx(c,K.am,g*130+12|0);F[y*W+x]=mx(c,K.near,Math.min(120,z))}}else if(z0<zf){const l=mod(s+z0,14),g=Math.exp(-Math.min(l,14-l)*.5),i=y*W+x;F[i]=ad(mx(F[i],K.near,110),K.am,g*70|0)}}}
function onibusT(bx,by,cv){const t=E.t,mv=Math.min(1,E.v/6),j=mv*(Math.sin(t*10)*.7+Math.sin(t*6.1)*.7),T=BUS.t,nt=cl((P.D-.1)*1.6),ln=cv*-14*mv;for(let y=-5;y<5;y++)for(let x=-40;x<=40;x++){const d=(x/38)**2+(y/5)**2;if(d<1)pm(bx+x,by+y+1,K.near,(1-d)*210|0)}
 const yb=Math.round(by+2),jj=Math.round(j);// pneus no chão, carroceria balança
 const x0=Math.round(bx-T.w/2);for(let r=0;r<T.h;r++){const pn_=r>=107,y=yb-T.h+1+r+(pn_?0:jj);if(y<0||y>=H)continue;const sh=Math.round(ln*(T.h-r)*.12*(pn_?0:1));for(let c=0;c<T.w;c++){let i=T.d[r*T.w+c];if(!i)continue;const m=i&127;if(!E.bordo&&m===M.bsil)i=M.bw|128;const X=x0+c+sh;if(X<0||X>=W)continue;if(pn_&&m===M.tire&&mv)i=M.tire|(((r+E.s*30|0)%4)<2?0:2)<<7;F[y*W+X]=Lb[i]}}
 const q=yb-T.h+1+jj,tl=x0+Math.round(ln*4);if(nt&&E.cabine>.5){brilho(bx,q+36,46,K.am,.34*nt,.7);brilho(bx,by+6,52,K.vm,.16*nt,.3)}for(const X of[tl+10,tl+59]){if(E.freio){rc(X-3,q+73,7,5,K.vm);brilho(X,q+76,24,K.vm,1)}else if(nt)brilho(X,q+76,11,K.vm,.7)}if(E.seta&&t*1.6%1<.5){const X=E.seta>0?tl+59:tl+10;rc(X-3,q+78,7,3,K.am);brilho(X,q+79,16,K.am,1);brilho(X,by+4,18,K.am,.35,.4)}
 if(E.chuva)for(let y=0;y<46;y++){const yy=by+4+y;if(yy>=H)break;const a=(1-y/46)*100;for(const X of[tl+10,tl+59])for(let d=-4;d<5;d++)pa(X+d+Math.sin(y*.8+t*6)*1.5,yy,K.vm,a*(nt*.8+.2)*(E.freio?1.6:.8)|0)}
 if(mv){if(h2(t*40|0,2)<.35)po(tl+48,by-5,10+h2(t*50|0,1)*8,4,.8,K.cs,90);if(h2(t*40|0,7)<(E.chuva?1:.15))po(tl+(t*60%2<1?12:54),by,(h2(t*70|0,4)-.5)*40,-14*h2(t*80|0,9),.5,E.chuva?K.chu:K.cl,120)}}

// ==== alto.js ====
// PLANO ALTO: miniatura em diagonal (2:1). u = ao longo da estrada, v = de lado. 1 m = 2 px em x; altura 2,45 px/m.
const AP=1024,AQ=860,AQ0=430,VU=512;const ALT={};
const desvio=u=>Math.sin(u/VU*6.2832*2)*9+Math.sin(u/VU*6.2832*3+1)*4;
class Iso{constructor(){this.T=new Tile(AP,AQ,1)}
 q(u,v,h){return 2*v-2.45*h+AQ0}
 s(u,v,h,m,s=1){const sx=2*(u+v);this.T.set(sx,this.q(u,v,h),m,s)}
 // caixa: topo, face da esquerda (-u) e face da direita (+v)
 caixa(u0,v0,l,w,z,h,mt,mp,jan,sd=0){const x0=Math.round(2*(u0+v0)),nw=Math.round(w*2),nl=Math.round(l*2),qb=Math.round(2*v0-2.45*z+AQ0),hh=Math.round(h*2.45),T=this.T;for(let b=0;b<nw;b++)for(let a=0;a<nl;a++){T.set(x0+a+b,qb+b-hh,mt,(a+b*3)%17===0?0:b<1||a>nl-2?3:2)}
  for(let b=0;b<nw;b++)for(let y=0;y<hh;y++){let m=mp,s=y===0?2:0;if(jan&&y>1&&y<hh-1){const fy=y%jan,fx=b%4;if(fy>0&&fy<jan-(jan>5?2:1)&&fx>0)m=h2(sd+(b>>2)*7,(y/jan|0)*5)>.55?M.glass2:M['w'+(h2(sd+(b>>2)*3,y/jan|0)*6|0)],s=1}T.set(x0+b,qb+b-hh+y+1,m,s)}
  for(let a=0;a<nl;a++)for(let y=0;y<hh;y++){let m=mp,s=y===0?3:2;if(jan&&y>1&&y<hh-1){const fy=y%jan,fx=a%4;if(fy>0&&fy<jan-(jan>5?2:1)&&fx>0)m=h2(sd+(a>>2)*11,(y/jan|0)*3)>.5?M.glass2:M['w'+(h2(sd+50+(a>>2)*3,y/jan|0)*6|0)],s=2}T.set(x0+nw+a,qb+nw-hh+y,m,s)}
  for(let y=0;y<hh;y++)T.set(x0+nw,qb+nw-hh+y,mp,3)}
 telhado(u0,v0,l,w,z,mt){const h=w*.5;for(let i=0;i<=w*2;i++){const v=v0+i/2,t=1-Math.abs(v-v0-w/2)/(w/2),zz=z+t*h;for(let a=-1;a<=l*2;a++){const u=u0+a/2,y=this.q(u,v,zz),s=v<v0+w/2?1:2;for(let k=0;k<3;k++)this.T.set(2*(u+v),y+k,mt,(a%4===0)?Math.max(0,s-1):t>.93?3:s)}}for(let i=0;i<w*2;i++){const v=v0+i/2,t=1-Math.abs(v-v0-w/2)/(w/2);for(let y=0;y<t*h*2.45;y++)this.T.set(2*(u0+v),this.q(u0,v,z)-y,M.wall,0)}}
 casa(u,v,z,sd){const l=7+h2(sd,1)*3,w=6,mp=[M.wall,M.wall2,M.wall5,M.wall3][h2(sd,2)*4|0];this.sombra(u+l,v+1,z,5);this.caixa(u,v,l,w,z,3.4,mp,mp,8,sd);this.telhado(u-.5,v-.4,l+1,w+.8,z+3.4,h2(sd,3)>.35?M.roof:M.slate);const cu=u+l*.7,cv=v+1.5;this.caixa(cu,cv,1,1,z+5,2.4,M.brick,M.brick);this.T.v.push({t:'fumaca',x:2*(cu+cv),y:this.q(cu,cv,z+8)})}
 sombra(u,v,z,r){const X=2*(u+v),Y=this.q(u,v,z);for(let y=-r/2;y<=r/2;y++)for(let x=-r;x<=r*1.4;x++)if((x/r)**2+(y*2/r)**2<1.2)this.T.sh(X+x,Y+y,0)}
 pin(u,v,z,h,sd,m){this.sombra(u+1.5,v,z,h*.5);pinheiro(this.T,Math.round(2*(u+v)),Math.round(this.q(u,v,z)),Math.round(h*2.3),sd,m||[M.pine,M.pine2,M.pine3][sd%3],0,.25)}
 copa(u,v,z,h,sd,m,m2){this.sombra(u+1.5,v,z,h*.6);copa(this.T,Math.round(2*(u+v)),Math.round(this.q(u,v,z)),Math.round(h*2.4),sd,m||M.leaf,m2||M.leaf2)}}
function carroIso(c){const T=new Tile(12,9);for(let b=0;b<4;b++)for(let a=0;a<8;a++)T.set(a+b,b+4-(a>>1),c,a>1&&a<6&&b>0?3:2);for(let b=0;b<4;b++){T.set(b,b+5,c,0);T.set(b,b+6>8?8:b+6,M.tire,0)}for(let a=0;a<8;a++){T.set(4+a,8-(a>>1)-1,a>1&&a<6?M.glass2:c,1);T.set(4+a,8-(a>>1),c,1)}T.set(11,4,M.farol,2);T.set(0,5,M.traz,2);return T}
S.carI=[M.white,M.red,M.blue,M.metal,M.yellow,M.iron].map(carroIso);
ALT.serra=()=>{const I=new Iso(),T=I.T,hg=new Float32Array(VU*2*4),per=VU,vmin=-240,vmax=250;
 const alt=(u,v)=>{const d=v-desvio(u),a=Math.abs(d),n=pf(u/32,v/32+7,16,5),r=rf(u/64,v/70+3,8,4);let h=d<0?4+(n-.42)*26*passo(8,40,a)+Math.pow(cl((a-34)/150),1.3)*88*(r*1.25)+(r-.5)*24*passo(50,120,a):4-passo(9,34,a)*5.6+(n-.5)*16*passo(14,70,a)+Math.exp(-Math.pow((a-118)/42,2))*(6+14*n);return lerp(4,h,passo(5.5,15,a))};
 // objetos por linha v
 const ob=new Map(),add=(v,f)=>{v=Math.round(v);if(!ob.has(v))ob.set(v,[]);ob.get(v).push(f)};
 for(let i=0;i<4200;i++){const u=h2(i,1)*VU,v=vmin+h2(i,2)*(vmax-vmin),d=v-desvio(u),h=alt(u,v),den=pn(u/20,v/22,VU/20|0);if(h<2.3||Math.abs(d)<9||h>50+h2(i,9)*14||den<(d<-14?.3:.52))continue;if(u>150&&u<262&&d>8&&d<52)continue;if(u>330&&u<420&&d<-8&&d>-70)continue;const big=h2(i,4);add(v,()=>big>.9?I.copa(u,v,h,6+big*3,i,...(h2(i,8)>.6?[M.gold,M.fl2]:[])):I.pin(u,v,h,6+h2(i,3)*8,i))}
 for(let i=0;i<15;i++){const u=158+(i%5)*19+h2(i,1)*6,d=12+(i/5|0)*13,v=d+desvio(u);add(v+6,()=>I.casa(u,v,Math.max(2.2,alt(u+4,v+3)),i+3))}
 add(36+desvio(205),()=>{const u=205,v=30+desvio(205),z=alt(u,v);I.caixa(u,v,5,5,z,13,M.wall,M.wall,9,3);for(let k=0;k<12;k++){const w=5*(1-k/12);I.caixa(u+(5-w)/2,v+(5-w)/2,w,w,z+13+k*.8,.9,M.slate,M.slate)}I.caixa(u+5,v,11,6,z,5,M.wall,M.wall,8,4);I.telhado(u+5,v-.3,11,6.6,z+5,M.roof2)});
 for(let i=0;i<60;i++){const u=332+h2(i,1)*84,d=-14-h2(i,2)*50,v=d+desvio(u);if(i<16)add(v,()=>{const z=alt(u,v);i%2?T.b(S.vaca,2*(u+v)|0,I.q(u,v,z)-6|0):I.caixa(u,v,2,1.4,z,1.3,M.dry,M.dry)})}
 for(let i=0;i<7;i++){const u=i*73+20,v=desvio(u)+60+h2(i,5)*60;add(v,()=>{if(alt(u,v)<-.2)T.b(i%2?S.barco:S.bote,2*(u+v)|0,I.q(u,v,0)-12|0)})}
 add(desvio(238)+54,()=>{for(let k=0;k<34;k++)for(let w=0;w<4;w++)I.s(238+w*.5,desvio(238)+32+k*.7,1,M.wood,w===3?3:k%3?2:1)});
 for(let v=vmin;v<vmax;v+=.5){for(let p=0;p<AP;p++){let u=p/2-v;const ud=mod(u,per);const d=v-desvio(u);let h=alt(u,v),m,s,a=Math.abs(d);const q=h2(p,v*2|0);
   if(h<0){m=M.water;s=h<-2.2?1:2;h=0;if(h>-.01&&alt(u,v)>-.5&&(pn(u*.3,v*.4,VU*.3|0)>.45)){m=M.foam;s=2}}
   else{const gu=alt(u+1.4,v)-alt(u-1.4,v),gv=alt(u,v+1.4)-alt(u,v-1.4),sl=Math.hypot(gu,gv);const L_=.5-gv*.16-gu*.10+di(p,v*2|0)*.35+(q-.5)*.22;s=L_<.22?0:L_<.62?1:L_<1.1?2:3;const z=h+(pn(u*.14,v*.14,VU*.14|0)-.5)*9;
    m=h<1.3?M.sand:z>58?M.snow:z>42||sl>5.2?(q>.5?M.rock:M.cliff):z>27?(q>.4?M.grass3:M.rock2):pn(u/18,v/16+9,VU/18|0)>.6?M.grass2:pn(u/9,v/9+3,VU/9|0)>.55?M.grass:M.grass3;if(m===M.sand&&s<1)s=1;if(q>.995&&h<20&&m!==M.sand){m=h2(p,v)>.5?M.fl2:M.fl1;s=3}
    if(u=ud,ud>330&&ud<420&&d<-12&&d>-68){const f=((ud-330)/30|0)+((-d-12)/19|0)*3;m=[M.field,M.field2,M.grass2,M.field3,M.dry][f%5];s=mod(ud-330,30)<1||mod(-d-12,19)<1?0:(f%2?(v*2|0)%4:(p>>1)%4)<1?1:2}
    if(a<7){h=4;if(a<4.6){m=M.asph;s=q>.9?2:q<.06?0:1;if(a<.3&&mod(ud,8)<4){m=M.line;s=2}if(a>3.9&&a<4.3){m=M.white;s=2}}else{m=M.earth;s=q>.5?2:1}}
    else if(ud>150&&ud<262&&d>7&&d<50&&(mod(ud-153,19)<2.2||Math.abs(d-25)<1)){m=M.sand;s=q>.7?1:2}}
   const y=Math.round(I.q(u,v,h)),n=m===M.water?2:Math.min(10,3+(h>10?6:2));for(let k=0;k<n;k++){const Y=y+k;if(Y>=0&&Y<AQ)T.d[Y*AP+p]=m|(k>2&&s>0&&m!==M.water?s:s)<<7}}
  if(v===Math.round(v)){const l=ob.get(v);if(l)for(const f of l)f();}
  // guard-rail
 }
 for(let p=0;p<AP;p++){const v=(()=>{let v=0;for(let i=0;i<4;i++)v=5.4+desvio(p/2-v);return v})(),y=I.q(0,v,4.8)|0;T.set(p,y,M.metal,3);T.set(p,y+1,M.metal,p%6?1:0)}
 return T};
ALT.sp=()=>{const I=new Iso(),T=I.T,Z=7;const rv=[];// quadras: linhas em v
 for(let v=-224;v<230;v+=34)rv.push(v);const rio=v=>v>62&&v<104;
 for(let v=-240;v<250;v+=.5)for(let p=0;p<AP;p++){const u=mod(p/2-v,VU),q=h2(p,v*2|0),bv=mod(v+224,34),bu=mod(u,42.667),n=pn(u*.12,v*.12,61);let m,s=q>.85?2:q<.1?0:1;if(rio(v)){m=M.water;s=1;if(v<63.5||v>102.5){m=M.conc;s=2}}else if(bv<9||bu<9){m=M.asph;const d=bv<9?bv:bu,o=bv<9?u:v;if(Math.abs(d-4.5)<.3&&mod(o,6)<3){m=M.line;s=2}else if(d<1.4||d>7.6){m=M.conc;s=q>.5?2:1}if(bv<9&&bu<9){m=M.asph;s=1}else if((bv<9?bu:bv)<11.2&&mod(d,1.4)<.7&&d>1.4&&d<7.6){m=M.white;s=2}}else{m=n>.62?M.grass3:n>.5?M.grass:M.conc2;if(q>.9)s=2}T.d[Math.round(2*v+AQ0)*AP+p]=m|s<<7;if(v*2%1===0){const y=Math.round(2*v+AQ0);if(y+1<AQ)T.d[(y+1)*AP+p]=m|s<<7}}
 const nb=12,lb=VU/nb;for(const v0 of rv){for(let b=nb-1;b>=0;b--){const u0=b*lb+10.5,sd=b*31+v0,meio=v0+9<14&&v0+34>-12;
   if(rio(v0+12)||rio(v0+30)){continue}
   if(meio)continue;const r=h2(sd,1),perto=Math.abs(v0+20)<50;
   if(r<.14){for(let i=0;i<22;i++)I.copa(u0+28-h2(i,sd)*27,v0+10+i*1.0,0,5+h2(i,sd+2)*3.5,i+b,...(h2(i,sd+5)>.75?[M.fl3,M.fl1]:[]));continue}
   if(r<.2){for(let w=0;w<20;w++)for(let a=0;a<28;a++)for(const e of[0,.5])for(const f of[0,.5])I.s(u0+a+e,v0+11+w+f,0,M.grass2,(a>>2)%2?2:1);for(const k of[-1,1])for(let a=0;a<26;a++)I.s(u0+1+a,v0+21+k*8.5,0,M.white,2);for(let w=0;w<17;w+=.5)I.s(u0+14,v0+12.5+w,0,M.white,2);continue}
   let cu=u0+30;for(let row=0;row<2;row++){const v=v0+10+row*11.5;cu=u0+30;let k=0;while(cu>u0+4){const l=Math.min(cu-u0,8+h2(sd+k,row+3)*8),hq=h2(sd+k*7,row+5);cu-=l;const h=(perto?5:7)+Math.pow(hq,2.6)*(perto?26:62),mp=[M.conc,M.wall2,M.wall4,M.wall5,M.brick,M.wall,M.slate][h2(sd+k,row+9)*7|0],w=9.5;I.sombra(cu+l,v+w,0,10);I.caixa(cu,v,l-1,w,0,h,h<12?[M.roof2,M.conc2,M.conc][k%3]:M.conc2,mp,h>12?5:6,sd*3+k*17+row);
      if(h<9&&hq>.25)I.telhado(cu,v,l-1,w,h,[M.roof,M.roof2][k%2]);else{I.caixa(cu+1.5,v+1.5,2.6,2.6,h,2.2,M.conc,M.conc3);if(h>24&&h2(k,sd)>.5){for(let a=0;a<14;a++)for(let c=0;c<14;c++){const d=(a-7)**2+(c-7)**2;if(d<44)I.s(cu+l*.35+a*.45,v+3+c*.45,h,d>30?M.yellow:M.conc3,2)}}if(h>30){for(let a=0;a<22;a++)T.set(2*(cu+2+v+2),I.q(0,v+2,h+2)-a,a%6<3?M.red:M.white,2);T.v.push({t:'pisca',x:2*(cu+4+v),y:I.q(0,v+2,h+2)-23})}if(h2(k,sd+2)>.6)for(let a=0;a<5;a++)I.caixa(cu+l-5,v+2+a*1.3,2.5,.8,h,.5,M.blue,M.iron)}
      k++}}
   for(let i=0;i<5;i++)I.copa(u0+28-i*6.4,v0+33.2,0,4.6+h2(i,sd)*2,i+sd|0)}
  if(v0<-20&&v0+34>-20){// avenida elevada
   }}
 // avenida elevada por cima das ruas, com árvores e pilares
 for(let b=23;b>=0;b--)for(const v of[-15,14]){const u=b*VU/24+6;if(v<0)I.copa(u,v,0,6.5,b,...(b%4===0?[M.gold,M.fl2]:[]))}
 for(let v=-9;v<=9;v+=.5)for(let p=0;p<AP;p++){const u=mod(p/2-v,VU),a=Math.abs(v),q=h2(p,v*4|0);let m=M.asph,s=q>.9?2:q<.06?0:1,h=Z;if(a>8){m=M.conc;s=v<0?2:3;h=Z+1}else if(a<.3){m=M.yellow;s=2}else if(Math.abs(a-3.8)<.3&&mod(u,9)<4.5){m=M.white;s=2}else if(a>7.2&&a<7.6){m=M.white;s=1}const y=Math.round(I.q(u,v,h));T.d[y*AP+p]=m|s<<7;T.d[(y+1)*AP+p]=m|s<<7}
 for(let p=0;p<AP;p++){const y=I.q(0,9,Z+1)+1|0,pl=mod(p/2-9,21.33);for(let k=0;k<9;k++)T.set(p,y+k,k<5?M.conc:M.conc2,k===0?3:k<5?2:0);for(let k=9;k<20;k++)if(pl<2.6)T.set(p,y+k,M.conc,pl>1.3?2:0);else if(k<17)T.sh(p,y+k,0)}
 for(let b=23;b>=0;b--){const u=b*VU/24+6;I.copa(u,14.5,0,6.2,b+40,...(b%5===0?[M.fl3,M.fl1]:[]));for(const v of[-8.3,8.3])if(b%2){for(let k=0;k<18;k++)I.s(u,v,Z+1+k*.4,M.iron,2);for(let k=0;k<5;k++)I.s(u,v-(v>0?k*.5:-k*.5),Z+8.2,M.lamp,2);T.v.push({t:'luz',x:2*(u+v-(v>0?1.5:-1.5)),y:I.q(u,v,Z+8)})}}
 // ponte sobre o rio
 for(const u of[85.3,298.6]){for(let v=60;v<106;v+=.5)for(let a=0;a<9;a+=.5)I.s(u+a,v,1.5,a===0||a>8?M.conc:M.asph,a>4&&a<5&&v*2%6<3?3:a===0?3:1);for(let v=60;v<106;v+=.5)for(let k=0;k<3;k++)T.set(2*(u+v),I.q(u,v,1.5)+k+1,M.conc,0)}
 return T};
// ônibus em blocos, girado para a direção da via
const BI={};function busIso(a){const k=Math.round(a*14);if(BI[k])return BI[k];const T=new Tile(84,64),g=.25,zb=new Float32Array(84*64).fill(-1e9);a=k/14;const c=Math.cos(a),s=Math.sin(a);const put=(x,y,z,m,sh)=>{const u=x*c-y*s,v=x*s+y*c,X=42+2*(u+v)|0,Y=40+(v-u)-2.45*z|0,d=v-u+z*.9;if(X<0||Y<0||X>83||Y>63)return;if(d>zb[Y*84+X]){zb[Y*84+X]=d;T.d[Y*84+X]=m|sh<<7}};
 for(let x=-6.5;x<=6.5;x+=g)for(let z=.3;z<=4.2;z+=.2){let m=z<1.5?M.orange:z<1.7?M.cream:z<2.2?M.bw:z<2.5?M.orange:z<2.9?M.cream:z<3.7?M.bw:M.cream,sh=1;const col=Math.floor((x+6.5)/1.3);if(m===M.bw){if(mod(x+6.5,1.3)<.3)m=M.cream;else if(z<2.2&&col%3===2)m=M.orange2}if(z<.6)m=M.orange2;if(x>4.6&&x<5.5&&z<2.3)m=z>1.1?M.bw2:M.orange2;put(x,1.3,z,m,2);put(x,-1.3,z,m,0)}
 for(let y=-1.3;y<=1.3;y+=g)for(let z=.3;z<=4.2;z+=.2){let m=z<2.3?M.orange:z<2.7?M.cream:z<3.7?M.bw:M.cream;if(z>1.5&&z<2.3)m=M.bw3;if(z<1.3&&Math.abs(y)>.8)m=M.traz;if(z<.6)m=M.iron;put(-6.5,y,z,m,0);m=z>1.4&&z<2.3?M.glass2:z>2.8&&z<3.8?M.glass:z<1.4?M.orange:M.cream;if(z<1&&Math.abs(y)>.8)m=M.farol;put(6.5,y,z,m,1)}
 for(let x=-6.5;x<=6.5;x+=g)for(let y=-1.3;y<=1.3;y+=g)put(x,y,4.25,M.cream,Math.abs(y)>1.1?3:2);const cx=(x0,x1,y0,y1,z0,z1,m)=>{for(let x=x0;x<=x1;x+=g)for(let y=y0;y<=y1;y+=g)for(let z=z0;z<=z1;z+=.2)put(x,y,z,m,z>z1-.2?3:y>y1-.2?2:0)};
 cx(-5,-3.6,-.9,.6,4.3,5,M.suit);cx(-3.3,-2.2,-.6,.7,4.3,4.8,M.suit2);cx(-1.8,.6,-.4,.4,4.3,4.9,M.tent);cx(1.4,3.2,-.1,.1,4.3,5.2,M.red);cx(4,5.2,-.6,.6,4.3,4.6,M.cream2);for(const x of[-4,-2.8,3.6])for(let q=-.6;q<=.6;q+=.2)for(let z=0;z<1;z+=.2)if(q*q+(z-.5)**2<.3){put(x+q,1.36,z,M.tire,1)}return BI[k]=T}
function alto(dt){const t=E.t;if(!ALT[E.terra].v){const f=ALT[E.terra];const T=f();ALT[E.terra]=Object.assign(()=>T,{v:T})}const T=ALT[E.terra].v,sp=R.pecas,bx=Math.round(W*.46),by=Math.round(H*.52),us=mod(E.s*.62,VU);// u da tela: ônibus em (bx,by)
 const dv=sp?3.8:desvio(us)+2,zr=sp?7:4,po_=Math.round(2*(us+dv))-bx,qo=Math.round(2*dv-2.45*zr+AQ0)-by-(bx>>1);const N=NUV.a,co=t*5+E.s*.9,f=E.t*3|0;
 const nv=NUV.b.d;for(let y=0;y<H;y++){let p=y*W;const hz=cl(.62-y/H*1.25,0,1)*3.2;for(let x=0;x<W;x++,p++){let q=y+(x>>1)+qo;q=q<0?0:q>=AQ?AQ-1:q;const u=(x+po_)&1023,i=T.d[q*AP+u];let l=hz+di(x,y)*.95;l=l<0?0:l>3?3:l+.5|0;const sb=N.d[((q>>1)%320)*1024+((u+(co|0)+ (x+po_-u)>>1)&1023)]>1;let c=LA[l+(sb?4:0)][i&511];if((i&127)===M.water){const r=h2(u>>2,q*3+f*0+((u>>4)+f>>1));if(r>.95)c=mx(c,K.cl,110);else if(r<.06)c=mx(c,K.near,50);if(Math.abs(x-W*.7-Math.sin(q*.4+t)*4)<16&&r>.6&&!E.chuva)c=mx(c,K.sun,120)}F[p]=c}}
 const TX=(u)=>u-po_,TY=(u,q)=>q-qo-((u-po_)>>1);
 for(const o of T.v){let x=mod(o.x-po_,AP);if(x>AP-80)x-=AP;if(x>W+30)continue;const y=o.y-qo-(x>>1);if(y<-20||y>H+20)continue;if(o.t==='fumaca'){for(let i=0;i<7;i++){const k=(i/7+t*.09)%1;pm(x+k*8,y-k*14,K.cl,(1-k)*150|0);pm(x+1+k*8,y-k*14,K.cl,(1-k)*100|0)}}else if(o.t==='luz'&&P.D>.2){brilho(x,y,8,K.am,.7);brilho(x,y+18,24,K.am,.28,.55)}else if(o.t==='pisca'&&P.D>.3&&(t*.8+o.x*.1)%1<.5){px(x,y,K.vm);brilho(x,y,6,K.vm,.8)}}
 if(P.D>.5)for(let i=0;i<0;i++);
 // carros
 const nc=sp?9:2;for(let i=0;i<nc;i++){const ida=sp&&i%3===0,fx=sp?(ida?6:i%3===1?-2.2:-5.8):-2,du=mod(i*(sp?37:130)+h2(i,2)*20+(ida?t*3:-t*15-E.s*.62),sp?330:260)-130+(ida?0:0);if(ida&&du>-26&&du<30)continue;const u=us+du,v=(sp?0:desvio(u))+fx,X=bx+2*(du+v-dv)|0,Y=by+(v-dv)-du-2.45*0|0;if(X<-20||X>W+20)continue;cola(S.carI[i%6],X,Y+4,Lp,0,0);if(P.D>.2){const d=ida?1:-1;brilho(X+5*d,Y-2*d,8,ida?K.am:K.am,.8);for(let a=0;a<22;a++)for(let b=-a*.2;b<=a*.2;b++)pa(X+d*(5+a),Y-d*(2+a*.5)+b,K.am,(1-a/22)*90|0);brilho(X-5*d,Y+2*d,5,K.vm,.8)}}
 if(sp)for(let i=0;i<16;i++){// ruas de baixo
  const a=i%2,du=mod(i*41+t*(a?7:-8)-E.s*.62,360)-170,v=(i%4<2?-1:1)*(i%4<2?25.5+ (i%3)*34:42.5+(i%3)*0)+(a?1.6:-1.6)-(i%4<2?0:0),X=bx+2*(du+v-dv)|0,Y=by+(v-dv)-du+17|0;if(X<-20||X>W+20||Y<0||Y>H)continue;cola(S.carI[(i*5)%6],X,Y+4,Lp);if(P.D>.2){brilho(X+(a?5:-5),Y,7,K.am,.8);brilho(X-(a?5:-5),Y,4,K.vm,.8)}}
 // parada à frente
 const falta=E.falta;if(falta<260){const du=falta*.62,v=(sp?0:desvio(us+du))+(sp?6.5:6.5),X=bx+2*(du+v-dv)|0,Y=by+(v-dv)-du|0;cola(S.ponto,X,Y,Lp);cola(S.band,X+18,Y+2,Lp);if(P.D>.2)brilho(X,Y-8,26,K.am,.6)}
 // ônibus
 const an=sp?0:Math.atan((desvio(us+2)-desvio(us-2))/4),B=busIso(an),mv=Math.min(1,E.v/6),j=mv&&Math.sin(t*11)+Math.sin(t*7)>.9?1:0,nt=cl((P.D-.1)*1.6),ca=Math.cos(an),sa=Math.sin(an),dx=2*(ca+sa),dy=sa-ca;
 for(let a=-7;a<8;a+=.4)for(let b=-1.5;b<4.2;b+=.4){const u=a*ca-b*sa,v=a*sa+b*ca;pm(bx+2*(u+v)+1,by+(v-u),K.near,60)}
 if(E.farol&&nt)for(let a=0;a<46;a+=.5)for(let b=-1.2-a*.2;b<=1.2+a*.2;b+=.5){const u=(6.6+a)*ca-b*sa,v=(6.6+a)*sa+b*ca;pa(bx+2*(u+v),by+(v-u),K.am,(1-a/46)*nt*84|0)}
 cola(B,bx,by+23-j,Lb);if(!E.bordo)px(bx+4,by-10,Lb[M.bw|128]);if(nt&&E.cabine>.5)brilho(bx,by-4,34,K.am,.14*nt,.7);const rx=bx-6.6*dx,ry=by-6.6*dy-3;if(E.freio)brilho(rx,ry,13,K.vm,1);else if(nt)brilho(rx,ry,7,K.vm,.7);if(E.seta&&t*1.6%1<.5){brilho(bx+6.4*dx+3,by+6.4*dy,8,K.am,1);brilho(rx+3,ry+1,8,K.am,1)}
 if(mv&&h2(t*30|0,2)<.3)po(rx,ry,-10,3,.8,K.cl,90);
 // nuvens baixas e pássaros
 for(let y=0;y<H*.52;y++){const f=Math.pow(1-y/(H*.52),1.2);let p=y*W;const q=((y*.8|0)%320)*1024;for(let x=0;x<W;x++,p++){const v=nv[q+((x+(t*6+E.s*1.5)|0)&1023)];if(v&&f*1.25+di(x,y)*.4>.28)F[p]=mx(F[p],v===3?K.cl:K.fog,f*(v===1?40:105)|0)}}
 if(P.D<.7)for(let i=0;i<6;i++){const X=mod(t*12+i*8+(i%2)*6,W*1.3)-20,Y=H*.3+i*5-X*.3,g=Math.sin(t*9+i*2)>0?1:0;pm(X+9,Y+30,K.near,110);px(X,Y,K.br);px(X-1,Y-g,K.br);px(X+1,Y-g,K.br)}
 particulas(dt);chove(.9)}

// ==== perto.js ====
// CHEGADA: cena de perto, 10 px por metro.
const PRED={};// cada tipo de lugar: fachada + posição da porta
const ladoT=(w,h)=>new Tile(w,h);
PRED.musica=()=>{const T=ladoT(168,132),b=131;T.r(6,46,140,86,M.wall5,1).r(120,46,26,86,M.wall5,2).r(6,46,2,86,M.wall5,0);for(let y=50;y<130;y+=5)for(let x=8;x<146;x++)if(h2(x>>3,y)>.55)T.sh(x,y,0);
 for(let j=0;j<34;j++){const a=j*1.15;T.r(2+a,46-j,148-a*2,1,M.roof,j%4===0?0:1);T.r(150-a-26,46-j,24,1,M.roof,j%4===0?1:2)}T.r(0,46,152,3,M.white,2).r(0,49,152,1,M.conc3,0);T.r(30,6,10,26,M.brick,1).r(37,6,3,26,M.brick,2).r(28,4,14,3,M.conc,2);
 // sótão redondo com piano
 T.c(76,32,10,M.white,2).c(76,32,8,M.w0,2);T.r(75,24,2,17,M.white,1).r(68,31,17,2,M.white,1);
 for(const[x,c]of[[14,0],[98,1]]){T.r(x-2,56,34,26,M.white,2).r(x,58,30,22,M.w1,2);T.r(x+14,58,2,22,M.white,1).r(x,68,30,1,M.white,1);T.r(x,58,5,22,M.mus,1).r(x+25,58,5,22,M.mus,1);T.r(x-4,82,38,2,M.wood,2);for(let i=0;i<5;i++)T.b(capim(8,8,i+c*9,M.leaf2,i%2?M.fl1:M.fl2),x-2+i*7,76)}
 T.r(56,56,36,26,M.white,2).r(58,58,32,22,M.w0,2).r(62,70,18,10,M.black,1).r(62,70,18,1,M.white,2).r(82,62,2,18,M.iron).r(78,62,8,1,M.iron);
 // vitrine com violões
 T.r(10,92,50,34,M.wood2,1).r(12,94,46,30,M.w0,2);for(let i=0;i<4;i++){const x=18+i*11,c=[M.gold,M.red,M.wood,M.teal][i];T.r(x,97,2,13,M.wood2,1);T.c(x,113,4,c,1).c(x,108,3,c,2);T.c(x,112,1,M.black,0)}T.r(12,120,46,4,M.wood,2);
 // toldo, letreiro sem texto (nota musical) e porta
 for(let i=0;i<58;i++){T.r(6+i,86,1,7+(i%8<4?1:0),(i>>3)%2?M.cream:M.mus,i%8>6?2:1)}T.r(92,96,20,36,M.wood2,1).r(94,98,16,34,M.w0,2).r(94,98,16,2,M.w1,2).r(101,98,2,34,M.wood2,1).r(99,114,1,4,M.gold,3).r(104,114,1,4,M.gold,3);for(let i=0;i<30;i++)T.r(87+i,88,1,6+(i%6<3?1:0),(i/6|0)%2?M.cream:M.mus,1);
 T.r(122,92,18,26,M.white,2).r(124,94,14,22,M.w2,2).r(130,94,1,22,M.white,1);T.r(118,58,3,2,M.iron).r(146,72,14,1,M.iron);T.r(148,73,18,22,M.mus,1).r(148,73,18,1,M.gold,3).r(148,94,18,1,M.gold,2).r(148,73,1,22,M.gold,2).r(165,73,1,22,M.gold,2);T.r(156,78,1,10,M.neon,2).r(161,77,1,9,M.neon,2).r(156,77,6,2,M.neon,2).c(155,88,1,M.neon,2).c(160,86,1,M.neon,2);T.r(146,62,1,70,M.iron,1);
 T.r(88,129,28,3,M.conc,2);T.r(88,131,28,1,M.conc,0);for(let i=0;i<4;i++)T.b(S.moi[i%2],[62,74,118,132][i],118+(i%2?-1:2));return{T,porta:102,w:168}};
PRED.escola=()=>{const T=ladoT(250,128),b=127;T.r(0,30,236,98,M.wall,1).r(200,30,36,98,M.wall,2);T.r(0,24,238,7,M.teal,1).r(0,24,238,1,M.teal,3).r(0,31,238,1,M.conc3,0).r(0,76,236,4,M.teal,1).r(0,76,236,1,M.teal,3);
 for(let f=0;f<2;f++)for(let i=0;i<8;i++){const x=6+i*29,y=38+f*48;if(f&&(i===3||i===4))continue;T.r(x-1,y-1,24,26,M.white,2);for(let a=0;a<3;a++){const m=M['w'+((i*2+f*3+a)%5)];T.r(x+a*8,y,6,11,m,2).r(x+a*8,y+12,6,12,m,2)}if(i%3===0)T.r(x+2,y+15,7,9,M.green,1);else if(i%3===1)for(let a=0;a<3;a++)T.r(x+3+a*6,y+19,3,5,M.slate,0);T.r(x-2,y+25,26,1,M.conc,0)}
 T.r(86,8,66,20,M.wall,1).r(140,8,12,20,M.wall,2).r(84,5,70,4,M.teal,2).c(119,18,7,M.white,2).c(119,18,8,0);T.c(119,18,8,M.iron,1).c(119,18,7,M.white,3);T.l(119,18,119,13,M.black).l(119,18,122,20,M.black);
 T.r(88,84,62,44,M.conc,1).r(86,80,66,5,M.orange,1).r(86,80,66,1,M.orange,3);for(const x of[90,143])T.r(x,85,5,43,M.conc,2).r(x,85,1,43,M.conc,0);T.r(104,92,30,36,M.iron,1).r(106,94,12,34,M.w0,2).r(120,94,12,34,M.w0,2).r(106,108,12,1,M.iron).r(120,108,12,1,M.iron).r(97,94,5,20,M.red,1).r(136,94,5,20,M.blue,1);
 T.r(178,0,1,30,M.metal,2);for(let x=0;x<18;x++)for(let y=0;y<10;y++)T.set(179+x,1+y+Math.round(Math.sin(x*.5)),M.green,(x+y)%5?1:2);T.c(188,6,3,M.yellow,2).c(188,6,1,M.blue,1);
 for(let i=0;i<6;i++)T.b(S.moi[i%2?0:2],[4,26,54,156,182,208][i],118);T.r(150,120,2,8,M.metal);for(let i=0;i<4;i++){const x=158+i*9;for(let a=0;a<14;a++){const q=a/14*6.28;T.set(x+Math.cos(q)*3.5,124+Math.sin(q)*3.5,M.iron,1)}T.l(x,124,x+4,119,[M.red,M.teal,M.orange,M.blue][i],2)}return{T,porta:119,w:236}};
PRED.cinema=()=>{const T=ladoT(232,142),b=141;T.r(0,26,222,116,M.conc2,1).r(188,26,34,116,M.conc2,2);for(let x=0;x<222;x+=18)T.r(x,26,1,70,M.conc3,0);for(let y=42;y<96;y+=16)T.r(0,y,222,1,M.conc3,0);T.r(0,22,224,5,M.conc,3);
 T.r(62,4,86,74,M.mus,1).r(136,4,12,74,M.mus,2).r(62,4,86,2,M.gold,3).r(62,4,2,74,M.gold,2);// tela e claquete
 T.r(72,14,64,38,M.black,1).r(74,16,60,34,M.tela,2);for(let i=0;i<60;i++)for(let j=0;j<34;j++){const q=pn(i*.1,j*.13,99);if(j>22+Math.sin(i*.2)*4)T.set(74+i,16+j,M.neon2,1);else if((i-44)**2+(j-10)**2<36)T.set(74+i,16+j,M.lamp,2);else if(q>.66)T.set(74+i,16+j,M.neon,2)}for(const k of[56,62,68])T.r(84,k,40-(k-56)*2,2,M.lamp,1);
 T.r(50,80,110,12,M.orange2,1).r(50,80,110,1,M.gold,3).r(50,91,110,1,M.gold,2);for(let i=0;i<22;i++)T.r(52+i*5,85,2,2,M.lamp,2);T.v.push({t:'bulbos',x:52,y:85,n:22});
 T.r(54,94,102,48,M.w0,2);for(const x of[54,78,102,128,154])T.r(x,92,2,50,M.iron,1);T.r(54,106,102,1,M.iron,1);T.r(60,116,16,26,M.red,1).r(60,116,16,2,M.white,2);for(let i=0;i<5;i++)T.r(61+i*3,118,1,9,M.white,2);T.r(63,112,10,4,M.fl2,2);T.r(132,118,20,24,M.wood2,1).r(134,112,4,6,M.slate,0).r(144,111,4,7,M.slate,0);
 for(const[x,c,d]of[[8,M.blue,M.fl2],[30,M.orange,M.teal],[166,M.mus,M.fl1],[190,M.teal,M.orange]]){T.r(x-1,97,18,28,M.lamp,1).r(x,98,16,26,c,1);T.c(x+9,107,4,d,2);for(let i=0;i<16;i++)T.r(x+i,124-3-h2(i,x)*6,1,3+h2(i,x)*6,M.black,1)}T.r(0,130,54,1,M.metal,2);for(const x of[10,34,180,204])T.b(moita(20,11,x,M.pine3,M.leaf2),x,131);return{T,porta:115,w:222}};
const PC={};function chaoPerto(t,mir){const k=t+(mir?1:0);if(PC[k])return PC[k];const T=new Tile(900,230);for(let y=0;y<230;y++)for(let x=0;x<900;x++){const q=h2(x,y),n=pn(x*.05,y*.1,999);let m,s=q>.86?2:q<.1?0:1;const a=x-(y-20)*.5;
   if(mir){if(y<10){m=q>.5?M.grass:M.grass3;s=n>.6?2:1}else if(y<58){m=t==='sp'?M.conc2:M.earth;s=q>.86?2:q<.08?0:1;if(t==='sp'&&(mod(a,18)<1||(y-10)%8===0))s=0;if(t!=='sp'&&q>.985){m=M.rock;s=3}}else if(y<61){m=M.white;s=y===58?3:0}else if(y<120){m=M.asph;if(y>86&&y<89&&mod(x,40)<20){m=M.line;s=2}}else if(y<124){m=M.conc;s=y===120?3:0}else{m=t==='sp'?M.conc2:n>.5?M.grass2:M.grass3;if(t==='sp')s=mod(a,14)<1||y%9===0?0:s;else if(q>.985){m=M.fl2;s=2}}}
   else if(y<24){m=M.conc;s=mod(a,16)<1||y%7===0?0:q>.8?2:1}else if(y<27){m=M.conc2;s=y===24?3:0}else if(y<66){m=M.asph;if(y>33&&y<36&&mod(x,26)<13&&0){m=M.white}if(n>.55&&q>.6)s=2;if(x>430&&x<446&&0)m=M.white}else if(y<69){m=M.conc2;s=y===66?3:0}else if(y<112){const w=Math.sin(a*.12+(y>>2)*.5)*4;m=t==='sp'?(mod(y+w,12)<6?M.white:M.slate):M.conc;s=t==='sp'?(q>.7?2:1):mod(a,20)<1||y%10===0?0:q>.8?2:1}else if(y<115){m=M.conc2;s=y===112?3:0}else{m=n>.55?M.grass2:n>.35?M.grass:M.grass3;if(q>.985){m=M.fl1;s=2}}T.set(x,y,m,s)}
  if(!mir)for(let i=0;i<9;i++){const x=520+i*26;for(let j=0;j<36;j++)T.r(x+j*.5,28+j,2,1,M.white,2)}return PC[k]=T}
function onibusG(bx,by,o){const t=E.t,T=BUS.g,nt=cl((P.D-.1)*1.6),j=Math.round(o.bal||0),inc=o.nariz||0;for(let y=-3;y<5;y++)for(let x=-2;x<138;x++){const k=Math.min(1,(x+4)/8,(140-x)/8)*(1-Math.abs(y)/5);if(k>0)pm(bx+x,by+y,K.near,k*200|0)}
 const y0=by-T.h+4+j;for(let c=0;c<T.w;c++){const X=Math.round(bx+c),dv=Math.round(inc*(c/T.w-.3));if(X<0||X>=W)continue;for(let r=0;r<T.h;r++){const i=T.d[r*T.w+c],y=y0+r+dv;if(i&&y>=0&&y<H)F[y*W+X]=Lb[i]}}
 const rt=mod(o.giro/2.5,1.2566)/.3142|0;for(const x of[24,36,102])cola(BUS.roda[rt&3],bx+x,by+2,Lb);
 if(o.porta>0){const a=o.porta*9|0;cola(BUS.porta,bx+117,by-1+j,Lb);const pt=BUS.portaF;for(let y=0;y<17;y++)for(let x=0;x<11-a;x++){const i=pt.d[y*11+x+ (a>>1)];if(i)px(bx+112+x-(0),by-17+y+j,Lb[i])}}else cola(BUS.portaF,bx+117,by-1+j,Lb);
 if(o.menino){const s=o.menino===2?BUS.menino[1]:BUS.menino[0];cola(s,bx+55,y0+ (o.menino===2?24:24),Lb)}
 if(nt&&E.cabine>.5){brilho(bx+55,by-26,80,K.am,.2*nt,.55);for(let a=-10;a<146;a++)for(let q=0;q<15;q++)pa(bx+a,by+3+q,K.am,nt*40*(1-q/15)*(.7+.3*Math.sin(a*.5))*Math.min(1,(a+10)/20,(146-a)/20)|0)}
 if(E.farol)luzFarol(bx+135,by-7+j,120,.1+nt*.45,.16);if(E.freio){brilho(bx+2,by-7+j,22,K.vm,1);rc(bx+1,by-9+j,3,6,K.vm)}else if(nt&&E.farol)brilho(bx+2,by-6+j,12,K.vm,.6);if(E.seta&&t*1.6%1<.5){rc(bx+132,by-5+j,4,2,K.am);rc(bx+1,by-12+j,2,3,K.am);brilho(bx+134,by-5,14,K.am,1);brilho(bx+2,by-10,12,K.am,1);for(let a=0;a<30;a++)pa(bx+118+a,by+4,K.am,90-a*3)}
 if(E.chuva)for(let y=0;y<24;y++)for(let x=0;x<136;x++){const X=bx+x+Math.sin(y*.9+t*5)*1.3|0,Y=by+5+y,sy=by-3-y*1.9|0;if(X>=0&&X<W&&Y<H&&sy>0&&h2(x>>3,y)>.3)F[Y*W+X]=mx(F[Y*W+X],F[sy*W+X],(1-y/24)*120|0)}}
function perto(dt){const c=E.cena,t=E.t,mir=c.tipo==='bordo',sp=R.pecas,cam=Math.round(c.cam),gy=RD+14;// gy: linha do pneu
 fundo(E.s+cam*.12,mir?99:sp?5:5);agua(E.s,LT,RD-2);const C=chaoPerto(E.terra,mir),y0=gy-(mir?46:46);
 if(!mir){// árvores e casario atrás do lugar
  for(let i=0;i<9;i++)cola(sp?S.copG[i%2]:S.pinG[i%3],i*58-60-cam*.8+h2(i,3)*20,y0+4,Lbe,Math.sin(t+i)*1.5)}
 for(let y=Math.max(0,y0);y<H;y++){const r=Math.min(229,y-y0)*900;let p=y*W;const l=y<gy+70?Lp:Lf[Math.min(7,(y-gy-60)/16|0)];for(let x=0;x<W;x++,p++){F[p]=l[C.d[r+cl(x+cam+300,0,899)]]}}
 const X=x=>x-cam;
 if(mir){for(let x=0;x<W;x++){const u=x+cam;for(let y=0;y<11;y++)px(x,y0-4+y,Lp[M.cliff|(y<2?3:mod(u+(y>>2)*5,11)<1||y%4===1?0:h2(u/11|0,y>>2)>.5?2:1)<<7]);if(mod(u,20)<2)for(let y=0;y<9;y++)px(x,y0-13+y,Lp[M.iron|(mod(u,20)<1?1:2)<<7]);if(mod(u,2)<9)px(x,y0-13,Lp[M.iron|256]),px(x,y0-9,Lp[M.iron|128])}
  cola(sp?S.copG[0]:S.pinG[0],X(-52),y0+12,Lp,Math.sin(t*.9)*2);cola(S.moiG[0],X(-20),y0+13,Lp);cola(sp?S.coqueiro:S.pinG[2],X(228),y0+10,Lp,Math.sin(t+1)*2);cola(S.moiG[1],X(262),y0+14,Lp);
  const bx=X(166);rc(bx,y0+4,26,2,Lp[M.wood|256]);rc(bx,y0-3,26,2,Lp[M.wood|256]);rc(bx,y0,26,1,Lp[M.wood|128]);rc(bx+2,y0+6,2,5,Lp[M.iron|128]);rc(bx+22,y0+6,2,5,Lp[M.iron|128]);const lx=X(206);rc(lx,y0-38,2,50,Lp[M.iron|128]);rc(lx-3,y0-42,8,5,Lp[M.lamp|256]);if(P.D>.2){brilho(lx+1,y0-39,34,K.am,.8);brilho(lx,y0+12,48,K.am,.35,.35)}
  const bn=X(150);rc(bn,y0-8,2,18,Lp[M.metal|128]);rc(bn-4,y0-13,10,5,Lp[M.metal|256]);rc(bn+5,y0-12,3,3,Lp[M.iron|128])}
 else{const G=c.pred,gx=X(c.gx),yb=y0+14;cola(G.T,gx+G.T.w/2,yb,Lp);const dx=gx+G.porta;if(c.luzP>0){brilho(dx,yb-14,40,K.am,.5*c.luzP);rc(dx-6,yb-24,12,24,K.am);for(let a=0;a<30;a++)for(let b=-8-a*.5;b<8+a*.5;b++)pa(dx+b,yb+a,K.am,(1-a/30)*130*c.luzP|0)}if(P.D>.2){brilho(dx,yb-20,60,K.am,.35);brilho(dx,yb+6,80,K.am,.25,.3)}for(const o of G.T.v)if(o.t==='bulbos')for(let i=0;i<o.n;i++)if((i+(t*6|0))%3===0){px(gx+o.x+i*5,yb-G.T.h+1+o.y,K.br);if(P.D>.2)brilho(gx+o.x+i*5,yb-G.T.h+1+o.y,5,K.am,1)}
  const gp=[[-34,S.gente[1]],[c.gx+G.porta+46,S.gente[0]],[c.gx+G.porta+52,S.gente[3]]];for(const[a,s]of gp)for(let q=0;q<1;q++)cola(pess[(a|0)&3]||pess[0],X(a),yb+6,Lp);
  // abrigo
  const ax=X(-60);rc(ax,yb-26,50,3,Lp[M.conc|3<<7]);rc(ax+3,yb-23,2,26,Lp[M.metal|128]);rc(ax+45,yb-23,2,26,Lp[M.metal|256]);for(let y=0;y<17;y++)for(let x=0;x<36;x++)pm(ax+6+x,yb-21+y,K.cl,70);rc(ax+10,yb-6,26,2,Lp[M.wood|256]);rc(ax+40,yb-20,6,18,Lp[M.tela|256]);if(P.D>.2)brilho(ax+24,yb-16,34,K.am,.45)}
 const bx=X(c.bx);if(c.atras)menino(c,X,gy);onibusG(bx,gy,{giro:c.bx/10,bal:c.bal,nariz:c.nariz,porta:c.porta,menino:c.menino});if(!c.atras)menino(c,X,gy);
 if(c.vapor>0)for(let i=0;i<14;i++)pm(bx+34+(h2(i,t*9|0)-.5)*34,gy+2-h2(i+9,t*9|0)*7*(1.5-c.vapor),K.cl,c.vapor*150|0);
 // perto da câmera
 const kit=mir?[S.capG[0],0,S.capG[1],S.moiG[0],0]:[S.moiG[0],0,S.capG[0],0,S.moiG[1]];for(let f=0;f<2;f++)for(let i=-2;i<9;i++){const s=kit[h2(i,f+(mir?4:8))*5|0];if(s)cola(s,i*62-cam*(1.2+f*.3)+h2(i,f)*30,gy+104+f*46,Lf[3+f*2],Math.sin(t*1.3+i)*1.5)}if(H-gy>90&&!mir){cola(sp?S.lampG:S.lampada,X(-30),gy+66,Lp);}
 particulas(dt);chove()}
const PE={};const pess=[pessoa(0,{camisa:M.red}),pessoa(0,{camisa:M.fl2,cabelo:M.trunk}),pessoa(0,{camisa:M.teal}),pessoa(0,{camisa:M.pink,cabelo:M.black})];
function menino(c,X,gy){if(!c.px)return;const k=c.item+(c.anda?(c.px/3.2|0)&3:0)+(c.costas?'c':'');const T=PE[k]||(PE[k]=pessoa(c.anda?(c.px/3.2|0)&3:0,{item:c.item,costas:c.costas}));const y=gy+c.py;for(let a=-5;a<6;a++)pm(X(c.px)+a,y+1,K.near,110);cola(T,X(c.px),y+1,Lm)}

// ==== cine.js ====
// CINE: estado, condução, diretor, transição entre planos, chegada e funções públicas.
const CINE=(()=>{let cv,g,im,snap,tr=null,ult='',dir={on:true,t:0,prox:24},man=false,raf=0,ant=0,ouv={},bif=null,proxBif=1500,hab={},pausa=0;const calmo=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||E.calmo;
const diz=(e,d)=>{(ouv[e]||[]).forEach(f=>f(d))};const PL={lado,tras,alto,perto};
function tamanho(){const r=cv.parentNode.getBoundingClientRect(),d=window.devicePixelRatio||1,cw=r.width||390,ch=r.height||844;const k=Math.max(Math.round(1.33*d)||1,Math.ceil(Math.sqrt(cw*ch*d*d/262000)));const w=Math.ceil(cw*d/k),h=Math.ceil(ch*d/k);if(w===W&&h===H&&im)return;W=w;H=h;cv.width=W;cv.height=H;cv.style.width=W*k/d+'px';cv.style.height=H*k/d+'px';const dp=Math.max(62,Math.round(H*.16));BX0=W>H?.62:.34;HZ=Math.round(H*(H>W?.54:.48));RD=HZ+dp;LT=HZ+Math.round(dp*.36);im=g.createImageData(W,H);F=new Uint32Array(im.data.buffer);snap=new Uint32Array(W*H);SKY=null;chave='';tr=null}
function set(o){if(o.terra&&o.terra!==E.terra){E.terra=o.terra;E.nova=1}if(o.hora!=null)E.hora=mod(+o.hora,24);if(o.chuva!=null)E.chuva=o.chuva?1:0;if(o.piloto!=null)E.piloto=!!o.piloto;if(o.calmo!=null)E.calmo=o.calmo;if(o.diretor!=null)dir.on=!!o.diretor;if(o.velocidade!=null)E.v=E.va=o.velocidade;if(o.plano)plano(o.plano,o.corte);if(o.dist!=null)E.s=o.dist;atualiza()}
function plano(p,corte){if(p===E.plano)return;const de=E.plano;E.plano=p;dir.t=0;if(!corte&&!calmo()&&im&&ult){snap.set(F);tr={k:0,de,p}}diz('plano',p)}
// transição: chicote de câmera (de lado) ou grua (para cima), com borrão
function mistura(dt){if(!tr)return;tr.k+=dt/.6;if(tr.k>=1){tr=null;return}const k=tr.k,e=ease(k),v=Math.sin(Math.PI*k),vert=tr.p==='alto'||tr.de==='alto',sg=tr.p==='alto'||tr.p==='tras'?1:-1;if(!hab.b)hab.b=new Uint32Array(0);if(hab.b.length!==F.length)hab.b=new Uint32Array(F.length);const B=hab.b;B.set(F);const bl=v*(vert?22:16)|0;if(vert){const o=e*H|0;for(let y=0;y<H;y++){for(let x=0;x<W;x++){let c;for(let q=0;q<2;q++){let yy=y+(sg>0?-o:o)+(q?(bl*(.6+di(x,y)))|0:0);let w;if(sg>0){w=yy<0?B[cl(yy+H,0,H-1)*W+x]:snap[Math.min(H-1,yy)*W+x]}else{w=yy>=H?B[cl(yy-H,0,H-1)*W+x]:snap[Math.max(0,yy)*W+x]}c=q?mx(c,w,128):w}F[y*W+x]=c}}}
 else{const o=e*W|0;for(let y=0;y<H;y++){const r=y*W;for(let x=0;x<W;x++){let c;for(let q=0;q<2;q++){const xx=x+(sg>0?o:-o)+(q?(bl*(.6+di(x,y)))|0:0);let w;if(sg>0)w=xx>=W?B[r+Math.min(W-1,xx-W)]:snap[r+Math.max(0,xx)];else w=xx<0?B[r+Math.max(0,xx+W)]:snap[r+Math.min(W-1,xx)];c=q?mx(c,w,128):w}F[r+x]=c}}}}
function eventos(){if(!E.ev.length)E.ev.push({t:'ponte',a:(E.s0=Math.min(E.s,260))+190,b:E.s0+250},{t:'tunel',a:E.s0+620,b:E.s0+(R.pecas?634:710)});for(const e of E.ev){if(E.s>e.b+160){const l=e.t==='ponte'?62:R.pecas?14:90;e.a=E.s+620+h2(E.s|0,7)*700;for(const f of E.ev)if(f!==e&&Math.abs(f.a-e.a)<330)e.a=f.b+340;e.b=e.a+l;e.dito=0}if(!e.dito&&E.s>e.a-70&&E.s<e.a){e.dito=1;if(!(R.pecas&&e.t==='ponte')){diz('trecho',e.t);if(dir.on&&E.foco&&dir.t>8)corta(e.t==='ponte'?'alto':'tras')}}}
 if(!bif&&E.s>proxBif-420&&!E.cena&&!E.foco){bif={nomes:R.bif,em:proxBif};diz('bifurcacao',bif)}if(bif&&(E.s>bif.em||E.cena||E.foco)){bif=null;proxBif=E.s+2600;diz('bifurcacao',null)}}
function escolher(i){if(!bif)return;E.seta=i?1:-1;E.setaT=3.2;const e=E.ev[i?1:0];e.a=E.s+240;e.b=e.a+(i?(R.pecas?14:90):62);e.dito=0;const nome=bif.nomes[i];bif=null;proxBif=E.s+2600;diz('bifurcacao',null);diz('caminho',nome)}
const corta=p=>plano(p);
function dirige(dt){if(E.setaT>0&&(E.setaT-=dt)<=0)E.seta=0;const c=E.cena;if(c&&c.fase==='frear'){E.freio=1;E.seta=1;E.v=Math.max(3,E.v-dt*6.5);c.t+=dt;if(c.t>2.6)entra();}
 else if(!c){if(E.acel){E.v=Math.min(33,E.v+dt*9);E.freio=0}else if(E.pe){E.v=Math.max(0,E.v-dt*15);E.freio=1}else{E.freio=0;const al=E.piloto?E.va:E.v>8?8:E.v;E.v+=cl(al-E.v,-dt*(E.piloto?5:1.6),dt*6)}}
 if(E.plano!=='perto'){E.s+=E.v*dt;E.rumo+=curva(E.s)*E.v*dt*3.4*.3}E.off=Math.floor(E.s*3.4);
 if(E.foco&&!c){E.resta-=dt*(E.rapido||1);E.falta=Math.max(0,E.resta*E.km*1000/Math.max(1,E.total));if(E.resta<=0)chegar()}else if(!c)E.falta=1e9;
 if(dir.on&&E.foco&&!c){dir.t+=dt;if(dir.t>dir.prox){dir.prox=20+h2(E.s|0,3)*20;const o=['lado','tras','lado','alto'];dir.i=((dir.i||0)+1)%4;corta(o[dir.i]===E.plano?o[(dir.i+1)%4]:o[dir.i])}}}
function viagem({tipo='bordo',nome='Leitura',minutos=30,lugarTipo='musica',hora='17:00'}={}){E.vg={tipo,nome,minutos,lugarTipo,hora};E.km=Math.max(1,Math.round(minutos*.6));E.foco=1;E.total=E.resta=minutos*60;E.cena=null;E.cabine=1;E.farol=1;E.bordo=1;E.freio=0;if(E.plano==='perto')plano('lado');dir.t=0;diz('viagem',E.vg)}
function chegar(){if(E.cena)return;if(!E.vg)E.vg={tipo:'bordo',nome:'Leitura',minutos:30,lugarTipo:'musica',hora:'17:00'},E.km=18;E.foco=0;E.falta=E.v*3;diz('chegando',E.vg);E.cena={fase:'frear',t:0,tipo:E.vg.tipo};if(calmo()){entra();fimCena()}else plano('lado')}
function entra(){const v=E.vg,c=E.cena,pr=v.tipo==='parada'?(PRED['_'+v.lugarTipo]||(PRED['_'+v.lugarTipo]=PRED[v.lugarTipo]())):null;Object.assign(c,{fase:'perto',t:0,pred:pr,gx:156,bx:-170,porta:0,menino:1,luzP:0,px:0,py:0,bal:0,nariz:0,vapor:0,item:v.lugarTipo==='musica'?'violao':'mochila',cam:0});c.fim=pr?15.5:10;const ent=pr?156+pr.porta:0;c.c0=pr?(W<420?-58:(156+pr.w)/2-W/2-20):(W<420?-72:100-W/2);c.c1=pr?(W<420?ent-W*.72:(170+pr.w)/2-W/2):c.c0+16;c.ent=ent;E.freio=1;plano('perto');anima(0)}
function anima(dt){const c=E.cena;if(!c||c.fase==='frear')return;c.t+=dt;const t=c.t,a=cl(t/3.6),par=c.pred?18:10;c.bx=par-190*Math.pow(1-a,2.6);E.v=t<3.6?6*(1-a):0;c.nariz=t<3.6?a*2.4:2.4*Math.exp(-(t-3.6)*3)*Math.cos((t-3.6)*7);c.bal=t<3.6?Math.sin(t*12)*.5*(1-a):0;c.vapor=t>3.7&&t<4.6?1-(t-3.7)/.9:0;E.freio=t<4.1?1:0;E.seta=t<4.2?1:0;E.farol=t<(c.pred?6.4:4.7)?1:0;c.menino=1;
 if(c.pred){c.cam=lerp(c.c0,c.c1,passo(4.6,11,t));c.porta=t<4.2?0:t<11?passo(4.2,4.9,t):1-passo(11,11.7,t);if(t>4.9){c.menino=0;const A=[127,-1],B=[128,8],C_=[164,9],D=[c.ent-10,-12],F_=[c.ent,-30];const sg=[[A,B,.7],[B,C_,1.5],[C_,D,Math.hypot(D[0]-164,21)/22],[D,F_,1.2]];let q=t-4.9,p=null;c.anda=1;c.costas=0;for(let i=0;i<4;i++){const[x,y,d]=sg[i];if(q<=d){const k=q/d;p=[lerp(x[0],y[0],k),lerp(x[1],y[1],k)];c.costas=i===3;break}q-=d}c.px=p?p[0]:0;c.py=p?p[1]:0;c.luzP=p&&c.costas?1:p?0:Math.max(0,1-q*.7);if(!p)c.entrou=1}E.cabine=t>12.2?0:1;E.bordo=0;if(t>6.6&&!c.card){c.card=1;diz('cartao',E.vg)}}
 else{c.cam=lerp(c.c0,c.c1,passo(3,9.5,t));c.porta=passo(4.6,5.2,t);if(t>5.3){E.bordo=0;c.menino=0;const k1=cl((t-5.3)/.6),k2=cl((t-5.9)/1.3),k3=cl((t-7.2)/1.9);c.px=127+k1+k2*26+k3*6;c.py=-1+k1*9-k3*39;c.anda=k3<1;c.costas=k3>0;c.item=0}if(t>4.9&&!c.card){c.card=1;diz('cartao',E.vg)}}
 atualiza();if(t>=c.fim&&!c.ok){c.ok=1;diz('chegou',E.vg)}}
function fimCena(){const c=E.cena;if(!c)return;if(c.fase==='frear')entra();if(c.ok)return;tr=null;c.t=c.fim;anima(0)}
function seguir(){E.cena=null;E.foco=0;E.vg=null;E.cabine=1;E.farol=1;E.bordo=1;E.seta=0;E.freio=0;E.v=6;E.s+=60;plano('lado');diz('seguiu')}
function quadro(dt=1/60){if(E.nova){E.nova=0;E.ev.length=0;chave=''}E.t+=dt;dirige(dt);anima(dt);atualiza();eventos();PL[E.plano](dt);ult=E.plano;mistura(dt);g.putImageData(im,0,0)}
function laco(a){raf=requestAnimationFrame(laco);if(document.hidden)return;const d=(a-ant)/1000,mi=E.foco||E.cena?.ok?1/32:1/64;if(d<mi)return;ant=a;const p=performance.now();quadro(Math.min(.05,d));E.custo=E.custo?E.custo*.95+(performance.now()-p)*.05:performance.now()-p}
function mount(c,o={}){cv=c;g=c.getContext('2d',{alpha:false});nuvens('a',5,.03,.56,3);nuvens('b',9,.05,.54,11,210);tamanho();addEventListener('resize',()=>{tamanho();if(man)quadro(0)});if(o.set)set(o.set);atualiza();man=!!o.manual;let id=null;
 const solta=()=>{E.acel=E.pe=0;id=null;diz('pedal',0)};c.addEventListener('pointerdown',e=>{if(E.cena){fimCena();if(man)quadro(0);return}id=e.pointerId;const d=e.clientX-c.getBoundingClientRect().left>c.clientWidth/2;E.acel=d?1:0;E.pe=d?0:1;diz('pedal',d?1:-1)});for(const n of['pointerup','pointercancel','pointerleave'])c.addEventListener(n,solta);window.quadro=quadro;quadro(0);if(!man)raf=requestAnimationFrame(laco);return CINE}
return{mount,set,viagem,chegar,escolher,seguir,pular:fimCena,quadro,on:(e,f)=>{(ouv[e]=ouv[e]||[]).push(f);return CINE},estado:E,parar:()=>cancelAnimationFrame(raf),get diretor(){return dir.on},terras:TERRAS}})();

// ==== generica: fachada para o lugar que ainda não tem desenho próprio (veio de cena.js) ====
PRED.generica=()=>{const T=ladoT(176,118),b=117;// casa de esquina com toldo: serve para qualquer lugar que ainda não tem desenho próprio
 T.r(6,40,150,78,M.wall3,1).r(126,40,30,78,M.wall3,2).r(6,40,2,78,M.wall3,0);for(let y=44;y<116;y+=6)for(let x=8;x<154;x++)if(h2(x>>3,y)>.6)T.sh(x,y,0);
 for(let j=0;j<22;j++)T.r(2+j*1.6,39-j,158-j*3.2,1,M.slate,j%4===0?0:1);T.r(0,40,162,3,M.white,2).r(0,43,162,1,M.conc3,0);T.r(112,10,10,22,M.brick,1).r(118,10,4,22,M.brick,2).r(110,8,14,3,M.conc,2);
 for(const x of[16,50,124]){T.r(x-2,50,24,20,M.white,2).r(x,52,20,16,M.w1,2).r(x+9,52,2,16,M.white,1);T.r(x-3,70,26,2,M.wood,2);for(let i=0;i<4;i++)T.b(capim(7,7,i+x,M.leaf2,i%2?M.fl1:M.fl2),x-1+i*6,65)}
 T.r(12,86,54,28,M.white,2).r(14,88,50,24,M.w0,2).r(38,88,2,24,M.white,1);for(let i=0;i<5;i++)T.r(18+i*9,104-(i%3)*3,5,8+(i%3)*3,[M.teal,M.red,M.gold,M.blue,M.pink][i],1);
 for(let i=0;i<62;i++)T.r(8+i,79,1,7+(i%8<4?1:0),(i>>3)%2?M.cream:M.teal,i%8>6?2:1);
 T.r(86,80,22,38,M.wood2,1).r(88,82,18,36,M.wood,1).r(91,86,12,12,M.w0,2).r(103,100,2,2,M.gold,3);T.r(83,77,28,3,M.white,2);T.r(82,115,30,3,M.conc,2);
 T.r(160,44,2,74,M.iron,2);T.c(161,36,9,M.orange,2).c(161,36,4,M.white,3);// placa de parada, sem texto
 for(let i=0;i<4;i++)T.b(S.moi[i%2],[70,118,134,148][i],104);return{T,porta:97,w:176}};
// ==== fim ====
return { CINE, PRED, tom: () => P.near };
}
