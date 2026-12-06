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
/* 做出存檔用的一面：裁切拉正（可略過）、旋轉、縮到長邊 1600 */
SC.makeSide=async(srcBlob,corners,deg,doCrop)=>{
  const c=await toCanvas(srcBlob,MAX_SRC);
  let out=null,cropped=false;
  if(doCrop){const q=usableQuad(corners,c.width,c.height);if(q){try{out=warp(c,q);cropped=!!out}catch(_){out=null}}}
  if(!out)out=scale(c,MAX_OUT);
  out=rotate(out,+deg||0);
  const blob=await jpeg(out,.88);
  const th=scale(out,THUMB);const thumb=th.toDataURL('image/jpeg',.72);
  return{blob,thumb,cropped,w:out.width,h:out.height};
};
SC.imgTest={homography,warp,orderCorners,usableQuad,rotate,toCanvas};
})();
