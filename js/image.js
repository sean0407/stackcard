/* Stackcard 名片匣 v1 — 照片處理：讀檔、縮圖、透視裁切拉正 */
(function(){
'use strict';
const SC=window.SC;
const MAX_SRC=2400,MAX_OUT=1600,THUMB=360;
const canvasOf=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c};
const jpeg=(c,q)=>new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('toBlob')),'image/jpeg',q));

async function decode(blob){
  try{const b=await createImageBitmap(blob,{imageOrientation:'from-image'});return{src:b,w:b.width,h:b.height,close:()=>{b.close&&b.close()}}}catch(_){}
  const url=URL.createObjectURL(blob);const im=new Image();im.src=url;
  try{await im.decode()}catch(e){URL.revokeObjectURL(url);throw e}
  return{src:im,w:im.naturalWidth,h:im.naturalHeight,close:()=>URL.revokeObjectURL(url)};
}
function draw(src,w,h,max){const r=Math.min(1,max/Math.max(w,h));const c=canvasOf(w*r,h*r);const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(src,0,0,c.width,c.height);return c}
const scale=(c,max)=>c.width<=max&&c.height<=max?c:draw(c,c.width,c.height,max);
async function toCanvas(blob,max){const d=await decode(blob);try{if(!d.w||!d.h)throw new Error('empty');return draw(d.src,d.w,d.h,max)}finally{d.close()}}

/* 讀進使用者的照片：src 給裁切用（長邊 2400），ai 給辨識用（長邊 1600） */
SC.prepImage=async file=>{
  const big=await toCanvas(file,MAX_SRC);
  const src=await jpeg(big,.92);
  const ai=await jpeg(scale(big,MAX_OUT),.86);
  return{src,ai};
};

/* 解線性方程（高斯消去），給透視變換用 */
function solve(A,b){
  const n=b.length;
  for(let i=0;i<n;i++){
    let p=i;for(let r=i+1;r<n;r++)if(Math.abs(A[r][i])>Math.abs(A[p][i]))p=r;
    [A[i],A[p]]=[A[p],A[i]];[b[i],b[p]]=[b[p],b[i]];
    const v=A[i][i];if(Math.abs(v)<1e-10)return null;
    for(let r=i+1;r<n;r++){const f=A[r][i]/v;for(let k=i;k<n;k++)A[r][k]-=f*A[i][k];b[r]-=f*b[i]}
  }
  const x=new Array(n);
  for(let i=n-1;i>=0;i--){let s=b[i];for(let k=i+1;k<n;k++)s-=A[i][k]*x[k];x[i]=s/A[i][i]}
  return x;
}
/* 求把 from 四點對到 to 四點的透視矩陣 */
function homography(from,to){
  const A=[],b=[];
  for(let i=0;i<4;i++){const [x,y]=from[i],[u,v]=to[i];A.push([x,y,1,0,0,0,-u*x,-u*y]);b.push(u);A.push([0,0,0,x,y,1,-v*x,-v*y]);b.push(v)}
  const h=solve(A,b);return h&&[...h,1];
}
/* 依 AI 給的四個角，把名片拉成正面的長方形（雙線性取樣） */
function warp(src,q){
  const d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  let w=Math.max(d(q[0],q[1]),d(q[3],q[2])),h=Math.max(d(q[0],q[3]),d(q[1],q[2]));
  const r=Math.min(1,MAX_OUT/Math.max(w,h));w=Math.max(8,Math.round(w*r));h=Math.max(8,Math.round(h*r));
  const H=homography([[0,0],[w,0],[w,h],[0,h]],q);if(!H||!H.every(Number.isFinite))return null;
  const sw=src.width,sh=src.height,sd=src.getContext('2d').getImageData(0,0,sw,sh).data;
  const out=canvasOf(w,h),og=out.getContext('2d'),img=og.createImageData(w,h),od=img.data;
  for(let y=0;y<h;y++){
    const Y=y+.5;
    for(let x=0;x<w;x++){
      const X=x+.5,z=H[6]*X+H[7]*Y+1;
      let u=(H[0]*X+H[1]*Y+H[2])/z-.5,v=(H[3]*X+H[4]*Y+H[5])/z-.5;
      if(!(u>0))u=0;if(!(v>0))v=0;if(u>sw-1)u=sw-1;if(v>sh-1)v=sh-1;
      const x0=u|0,y0=v|0,x1=x0+1<sw?x0+1:x0,y1=y0+1<sh?y0+1:y0,fx=u-x0,fy=v-y0;
      const i00=(y0*sw+x0)*4,i10=(y0*sw+x1)*4,i01=(y1*sw+x0)*4,i11=(y1*sw+x1)*4,o=(y*w+x)*4;
      for(let k=0;k<3;k++){const a=sd[i00+k]+(sd[i10+k]-sd[i00+k])*fx,b=sd[i01+k]+(sd[i11+k]-sd[i01+k])*fx;od[o+k]=a+(b-a)*fy}
      od[o+3]=255;
    }
  }
  og.putImageData(img,0,0);return out;
}
function rotate(c,deg){
  deg=((Math.round(deg/90)*90)%360+360)%360;if(!deg)return c;
  const sw=deg===180;const o=canvasOf(sw?c.width:c.height,sw?c.height:c.width);const g=o.getContext('2d');
  g.translate(o.width/2,o.height/2);g.rotate(deg*Math.PI/180);g.drawImage(c,-c.width/2,-c.height/2);return o;
}
/* 四個角排成：左上、右上、右下、左下 */
function orderCorners(pts){
  const cx=pts.reduce((s,p)=>s+p[0],0)/4,cy=pts.reduce((s,p)=>s+p[1],0)/4;
  const s=[...pts].sort((a,b)=>Math.atan2(a[1]-cy,a[0]-cx)-Math.atan2(b[1]-cy,b[0]-cx));
  let i=0;s.forEach((p,j)=>{if(p[0]+p[1]<s[i][0]+s[i][1])i=j});
  return [...s.slice(i),...s.slice(0,i)];
}
function convexArea(q){
  let area=0,sign=0;
  for(let i=0;i<4;i++){const a=q[i],b=q[(i+1)%4],c=q[(i+2)%4];area+=a[0]*b[1]-b[0]*a[1];const cr=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);const sg=Math.sign(cr);if(sg){if(sign&&sg!==sign)return 0;sign=sg}}
  return Math.abs(area)/2;
}
/* 檢查 AI 給的角落座標（0–1000）能不能用；拍得很正（四角幾乎就是照片四角）時不裁切 */
function usableQuad(corners,W,H){
  if(!Array.isArray(corners)||corners.length!==4)return null;
  const pts=corners.map(p=>Array.isArray(p)&&p.length===2?[+p[0],+p[1]]:null);
  if(pts.some(p=>!p||!p.every(Number.isFinite)))return null;
  const q=orderCorners(pts.map(([x,y])=>[Math.min(1000,Math.max(0,x))/1000*W,Math.min(1000,Math.max(0,y))/1000*H]));
  if(convexArea(q)<.12*W*H)return null;
  const tol=.03*Math.max(W,H),full=[[0,0],[W,0],[W,H],[0,H]];
  if(q.every((p,i)=>Math.hypot(p[0]-full[i][0],p[1]-full[i][1])<tol))return null;
  return q;
}
/* AI 給的角落只是大概位置：在附近找照片裡真正的名片邊緣，把四條邊貼上去 */
function edgeMap(c){
  const sc=Math.min(1,480/Math.max(c.width,c.height)),w=Math.max(8,Math.round(c.width*sc)),h=Math.max(8,Math.round(c.height*sc));
  const k=canvasOf(w,h),g=k.getContext('2d');g.drawImage(c,0,0,w,h);
  const d=g.getImageData(0,0,w,h).data,gr=new Float32Array(w*h),bl=new Float32Array(w*h);
  for(let i=0;i<w*h;i++)gr[i]=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let s=0,n=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<w&&Y<h){s+=gr[Y*w+X];n++}}bl[y*w+x]=s/n}
  const gx=new Float32Array(w*h),gy=new Float32Array(w*h),at=(x,y)=>bl[Math.min(h-1,Math.max(0,y))*w+Math.min(w-1,Math.max(0,x))];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    gx[y*w+x]=(at(x+1,y-1)+2*at(x+1,y)+at(x+1,y+1))-(at(x-1,y-1)+2*at(x-1,y)+at(x-1,y+1));
    gy[y*w+x]=(at(x-1,y+1)+2*at(x,y+1)+at(x+1,y+1))-(at(x-1,y-1)+2*at(x,y-1)+at(x+1,y-1));
  }
  return{w,h,sc,gx,gy};
}
/* 一條線有多少比例落在連續的邊緣上（文字是斷斷續續的，名片邊緣是連續的） */
function lineScore(E,a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy);if(L<4)return{f:0,m:0};
  const nx=-dy/L,ny=dx/L,N=Math.max(20,Math.min(80,Math.round(L/3)));let hit=0,inn=0,sum=0;
  for(let i=1;i<N;i++){
    const x=Math.round(a[0]+dx*i/N),y=Math.round(a[1]+dy*i/N);
    if(x<1||y<1||x>=E.w-1||y>=E.h-1)continue;inn++;
    const v=Math.abs(E.gx[y*E.w+x]*nx+E.gy[y*E.w+x]*ny);sum+=Math.min(v,400);if(v>60)hit++;
  }
  return inn<(N-1)*.5?{f:0,m:0}:{f:hit/inn,m:sum/inn};
}
function cross(p1,p2,p3,p4){
  const d=(p1[0]-p2[0])*(p3[1]-p4[1])-(p1[1]-p2[1])*(p3[0]-p4[0]);if(Math.abs(d)<1e-6)return null;
  const a=p1[0]*p2[1]-p1[1]*p2[0],b=p3[0]*p4[1]-p3[1]*p4[0];
  return[(a*(p3[0]-p4[0])-(p1[0]-p2[0])*b)/d,(a*(p3[1]-p4[1])-(p1[1]-p2[1])*b)/d];
}
function refineQuad(c,q){
  const E=edgeMap(c),s=E.sc,Q=q.map(p=>[p[0]*s,p[1]*s]);
  const R=Math.round(.18*Math.max(E.w,E.h)),st=Math.max(1,Math.round(R/40));
  /* 名片內的色塊、色帶也是連續邊緣：離 AI 原位置越遠扣分越多，往內縮再多扣一些。
     寧可多留一點背景，也不要切掉名片內容 */
  const cx=Q.reduce((s,p)=>s+p[0],0)/4,cy=Q.reduce((s,p)=>s+p[1],0)/4,lines=[];
  for(let i=0;i<4;i++){
    const a=Q[i],b=Q[(i+1)%4],dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1;
    let nx=-dy/L,ny=dx/L;if(nx*(cx-(a[0]+b[0])/2)+ny*(cy-(a[1]+b[1])/2)<0){nx=-nx;ny=-ny}/* 正方向＝往名片中心 */
    let best=null;
    for(let d0=-R;d0<=R;d0+=st)for(let d1=-R;d1<=R;d1+=st){
      const A=[a[0]+nx*d0,a[1]+ny*d0],B=[b[0]+nx*d1,b[1]+ny*d1],r=lineScore(E,A,B);
      if(r.f<.55)continue;
      const mv=(d0+d1)/2/R,sc=r.f-.25*Math.abs(mv)-.35*Math.max(mv,0)+r.m/4000;
      if(sc>=.5&&(!best||sc>best.sc))best={sc,a:A,b:B};
    }
    lines.push(best?[best.a,best.b]:[a,b]);/* 找不到夠連續的邊緣就沿用原本的位置 */
  }
  const out=[];
  for(let i=0;i<4;i++){const p=cross(lines[(i+3)%4][0],lines[(i+3)%4][1],lines[i][0],lines[i][1]);if(!p)return q;out.push([Math.min(E.w,Math.max(0,p[0]))/s,Math.min(E.h,Math.max(0,p[1]))/s])}
  const A=convexArea(out);return A>=.12*c.width*c.height&&A>=.7*convexArea(q)?out:q;/* 縮太多多半是貼錯了 */
}
/* 做出存檔用的一面：裁切拉正（可略過）、旋轉、縮到長邊 1600。
   refine：自動找邊緣（AI 的角落）；手動調整過的角落不再自動修正。回傳實際用的角落（0–1000），給手動調整當起點 */
SC.makeSide=async(srcBlob,corners,deg,doCrop,refine=true)=>{
  const c=await toCanvas(srcBlob,MAX_SRC);
  let out=null,cropped=false,quad=null;
  if(doCrop){let q=usableQuad(corners,c.width,c.height);
    if(q&&refine){try{q=refineQuad(c,q)}catch(_){}}
    if(q){quad=q.map(p=>[Math.round(p[0]/c.width*1000),Math.round(p[1]/c.height*1000)]);try{out=warp(c,q);cropped=!!out}catch(_){out=null}}}
  if(!out)out=scale(c,MAX_OUT);
  out=rotate(out,+deg||0);
  const blob=await jpeg(out,.88);
  const th=scale(out,THUMB);const thumb=th.toDataURL('image/jpeg',.72);
  return{blob,thumb,cropped,quad:cropped?quad:null,w:out.width,h:out.height};
};
/* AI 說文字的上方朝向照片哪一邊 → 要順時針轉幾度 */
const UP={top:0,right:270,bottom:180,left:90};
SC.upToDeg=(up,rot)=>{const k=String(up||'').toLowerCase();return Object.hasOwn(UP,k)?UP[k]:((Math.round((+rot||0)/90)*90)%360+360)%360};
/* 手動拖的四點能不能拿來裁切（凸四邊形、夠大）；整張照片也算可以 */
SC.quadOK=pts=>{const q=orderCorners(pts.map(p=>[+p[0],+p[1]]));return convexArea(q)>=.12*1e6};
SC.imgTest={homography,warp,orderCorners,usableQuad,rotate,toCanvas,refineQuad,edgeMap,lineScore};
})();
