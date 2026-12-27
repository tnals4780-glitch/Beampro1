// 사진과 무늬의 짝에서 휴대폰이 벽을 얼마나 비스듬히 봤는지 어림한다.
// 짝만으로는 휴대폰이 기운 것과 프로젝터가 기운 것이 다 갈리지 않아 흔한 값(투사비, 수평으로 놓음)을 함께 쓴다.
const RAD=Math.PI/180
export function rotation(yaw,pitch,roll){
  const [a,b,c]=[yaw,pitch,roll],m=(A,B)=>A.map(r=>B[0].map((_,j)=>r.reduce((s,v,k)=>s+v*B[k][j],0)))
  return m(m([[Math.cos(a),0,Math.sin(a)],[0,1,0],[-Math.sin(a),0,Math.cos(a)]],[[1,0,0],[0,Math.cos(b),-Math.sin(b)],[0,Math.sin(b),Math.cos(b)]]),[[Math.cos(c),-Math.sin(c),0],[Math.sin(c),Math.cos(c),0],[0,0,1]])
}
// 가우스 소거로 A x = B (여러 오른쪽 변)
function solve(A,B){
  const n=A.length,m=A.map((r,i)=>[...r,...B[i]])
  for(let k=0;k<n;k++){
    for(let j=k+1;j<n;j++) if(Math.abs(m[j][k])>Math.abs(m[k][k])) [m[k],m[j]]=[m[j],m[k]]
    const d=m[k][k];if(Math.abs(d)<1e-14) return null
    m[k]=m[k].map(v=>v/d)
    for(let j=0;j<n;j++) if(j!==k){const f=m[j][k];if(f) m[j]=m[j].map((v,i)=>v-f*m[k][i])}
  }
  return m.map(r=>r.slice(n))
}
// 순서: 휴대폰 옆, 위, 기울임 | 프로젝터 옆, 위, 기울임 | 투사비(로그), 렌즈 치우침 | 프로젝터 자리 x, y, z(휴대폰에서 벽까지가 1) | 휴대폰 초점거리(로그)
const MIDDLE=[0,0,0, 0,0,0, Math.log(1.3),.25, 0,0,1, 0]
const SPREAD=[18*RAD,35*RAD,4*RAD, 20*RAD,35*RAD,4*RAD, .15,.25, 1,1,.5, .15]
// pairs: [x,y,u,v] x,y는 사진 가운데가 0이고 초점거리로 나눈 값, u,v는 프로젝터 가운데가 0이고 폭으로 나눈 값
export function tiltOf(pairs,{sigma=.003,focal=.15,quarter=0}={}){
  // 렌즈 치우침은 프로젝터 몸통을 따라 돈다.
  const [ox,oy]=[[0,1],[-1,0],[0,-1],[1,0]][quarter],spread=SPREAD.slice();spread[11]=focal
  const residual=p=>{
    const C=rotation(p[0],p[1],p[2]),P=rotation(p[3],p[4],p[5]),thr=Math.exp(p[6]),out=p.map((v,i)=>(v-MIDDLE[i])/spread[i]),zoom=Math.exp(-p[11])
    for(const [x,y,u,v] of pairs){
      // 벽은 z=1. 휴대폰은 원점, 프로젝터는 z=1-p[10]
      const d=[0,1,2].map(k=>C[k][0]*x*zoom+C[k][1]*y*zoom+C[k][2]),X=d[0]/d[2],Y=d[1]/d[2]
      const q=[X-p[8],Y-p[9],p[10]],[a,b,c]=[0,1,2].map(k=>q[0]*P[0][k]+q[1]*P[1][k]+q[2]*P[2][k])
      out.push((thr*a/c+ox*p[7]*.6-u)/sigma,(thr*b/c+oy*p[7]*.6-v)/sigma)
    }
    return out
  }
  const ends=[]
  for(const yaw of [-15,15]) for(const pitch of [-45,-15,15,45]){
    let p=MIDDLE.slice(),lambda=1,r
    p[0]=yaw*RAD;p[1]=pitch*RAD
    r=residual(p);let cost=r.reduce((s,v)=>s+v*v,0),N
    for(let it=0;it<40;it++){
      const J=p.map((v,i)=>{const h=1e-5,q=p.slice();q[i]+=h;return residual(q).map((w,k)=>(w-r[k])/h)})
      N=J.map(a=>J.map(b=>a.reduce((s,v,k)=>s+v*b[k],0)))
      const g=J.map(a=>[-a.reduce((s,v,k)=>s+v*r[k],0)])
      const step=solve(N.map((row,i)=>row.map((v,j)=>i===j?v*(1+lambda):v)),g);if(!step) break
      const q=p.map((v,i)=>v+step[i][0]),s=residual(q),c=s.reduce((a,v)=>a+v*v,0)
      if(c<cost){const done=cost-c<1e-6*cost;p=q;r=s;cost=c;lambda*=.3;if(done) break}else lambda*=4
      if(lambda>1e9) break
    }
    ends.push({cost,p,N})
  }
  const best=ends.reduce((a,b)=>b.cost<a.cost?b:a)
  // 거의 똑같이 그럴듯한데 각도가 딴판인 답이 있으면 어느 쪽인지 모르는 것이다.
  const rival=ends.reduce((least,e)=>Math.hypot(e.p[0]-best.p[0],e.p[1]-best.p[1])>8*RAD?Math.min(least,e.cost-best.cost):least,99)
  const I=solve(best.N,best.N.map((_,i)=>best.N.map((_,j)=>+(i===j))))
  const [yaw,pitch,roll]=best.p
  return {yaw,pitch,roll,sure:I?[0,1,2].map(k=>Math.sqrt(Math.max(0,I[k][k]))/RAD):[99,99,99],cost:best.cost,rival,rolls:ends.filter(e=>e.cost<best.cost+6).map(e=>e.p[2]/RAD),all:best.p}
}
// 가장 넓은 평면의 호모그래피. pairs: [x,y,u,v], u,v에서 x,y로 간다.
function plane(pairs,limit){
  const fit=set=>{
    const A=Array.from({length:8},()=>Array(8).fill(0)),B=Array.from({length:8},()=>[0])
    for(const [x,y,u,v] of set) for(const [f,t] of [[[u,v,1,0,0,0,-u*x,-v*x],x],[[0,0,0,u,v,1,-u*y,-v*y],y]])
      for(let i=0;i<8;i++){B[i][0]+=f[i]*t;for(let j=0;j<8;j++) A[i][j]+=f[i]*f[j]}
    return solve(A,B)?.map(r=>r[0])
  }
  const go=(h,u,v)=>{const w=h[6]*u+h[7]*v+1;return [(h[0]*u+h[1]*v+h[2])/w,(h[3]*u+h[4]*v+h[5])/w]}
  const inside=h=>pairs.filter(([x,y,u,v])=>{const p=go(h,u,v);return Math.hypot(p[0]-x,p[1]-y)<limit})
  let seed=7,best=[]
  const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n}
  for(let k=0;k<150;k++){
    const h=fit([0,1,2,3].map(()=>pairs[random(pairs.length)])),set=h?inside(h):[]
    if(set.length>best.length) best=set
  }
  let h;for(let k=0;k<5&&best.length>=8;k++){h=fit(best);if(!h) return null;best=inside(h)}
  return h&&{go:(u,v)=>go(h,u,v),share:best.length/pairs.length,set:best}
}
// 사진 자리를 벽을 똑바로 마주 본 자리로 옮기는 함수. 확실하지 않으면 null.
// nodes: 사진 x,y와 무늬 c,r
export function level(nodes,{size,x:ox,y:oy},projector,image,focal35){
  const {width:w,height:h}=image
  const focal=Math.hypot(w,h)*(focal35||26)/43.27,all=nodes.map(n=>[(n.x-w/2)/focal,(n.y-h/2)/focal,(ox+n.c*size)/projector.w-.5,(oy+n.r*size-projector.h/2)/projector.w])
  const flat=plane(all,.004);if(!flat||flat.share<.4) return null
  const range=k=>{const v=flat.set.map(p=>p[k]).sort((a,b)=>a-b);return [v[v.length*.02|0],v[v.length*.98|0]]},[u0,u1]=range(2),[v0,v1]=range(3),pairs=[]
  for(let j=0;j<5;j++) for(let i=0;i<7;i++){const u=u0+(u1-u0)*i/6,v=v0+(v1-v0)*j/4;pairs.push([...flat.go(u,v),u,v])}
  // 프로젝터를 뒤집어 놓았거나 천장을 반대쪽에서 보면 무늬가 90도, 180도 돌아가 찍힌다. 그만큼은 먼저 떼어 낸다.
  const [cu,cv]=[(u0+u1)/2,(v0+v1)/2],a=flat.go(cu-.05,cv),b=flat.go(cu+.05,cv),quarter=(Math.round(Math.atan2(b[1]-a[1],b[0]-a[0])/RAD/90)+4)%4
  const turn=(u,v)=>[[u,v],[-v,u],[-u,-v],[v,-u]][quarter]
  const t=tiltOf(pairs.map(([x,y,u,v])=>[x,y,...turn(u,v)]),{focal:focal35?.03:.12,quarter}),size2=Math.hypot(t.yaw,t.pitch)/RAD,sure=Math.max(t.sure[0],t.sure[1])
  let move=(x,y)=>[x,y]
  const about={degrees:size2,sure,rival:t.rival,share:flat.share,keystone:false}
  const quad=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>flat.go(a*.53,b*.53*projector.h/projector.w)).map(([x,y])=>[x*focal+w/2,y*focal+h/2])
  const inside=(x,y)=>{let k=0;for(let i=0;i<4;i++){const [a,b]=[quad[i],quad[(i+1)%4]];k+=Math.sign((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]))}return Math.abs(k)===4}
  const middle=[0,1].map(k=>quad.reduce((s,p)=>s+p[k],0)/4),reach=Math.hypot(quad[0][0]-quad[2][0],quad[0][1]-quad[2][1])/2
  const found=lines(image,inside);let room=lean(found,move,middle,reach)
  // 사다리꼴은 짝만으로 뚜렷하거나, 방의 선이 확실히 더 반듯해질 때만 고친다.
  if(sure<7&&t.rival>2&&(size2>sure||Math.abs(t.roll)>2*RAD)){
    const C=rotation(t.yaw,t.pitch,t.roll),zoom=focal*Math.exp(t.all[11])
    const go=(x,y)=>{const X=(x-w/2)/zoom,Y=(y-h/2)/zoom,d=[0,1,2].map(k=>C[k][0]*X+C[k][1]*Y+C[k][2]);return d[2]>.1?[d[0]/d[2]*zoom,d[1]/d[2]*zoom]:[NaN,NaN]}
    const after=lean(found,go,middle,reach),gain=after.fit-room.fit;about.gain=gain
    if(nodes.every(n=>!Number.isNaN(go(n.x,n.y)[0]))&&(gain>.08||(t.rival>10&&gain>-.02))){move=go;room=after;about.keystone=true}
  }
  // 선이 없는 빈 벽이면 어느 답이든 똑같이 말하는 회전만 고친다.
  const agreed=!about.keystone&&Math.abs(t.roll)>1.5*RAD&&Math.max(...t.rolls)-Math.min(...t.rolls)<1.5
  const slant=room.fit>.35?room.turn:agreed?-t.roll:0;about.roll=slant/RAD
  if(slant){const go=move,c=Math.cos(slant),d=Math.sin(slant);move=(x,y)=>{const [X,Y]=go(x,y);return [c*X+d*Y,c*Y-d*X]}}
  return {...about,move:about.keystone||slant?move:null}
}
// 방의 선이 가로세로에서 돌아간 각도(turn)와 그 각도에 모인 정도(fit, 0~1). 빛에 가까운 선을 더 믿는다.
function lean(found,move,[cx,cy],reach){
  const all=[];let sum=0
  for(const [a,b,c,d] of found){
    const [p,q]=[move(a,b),move(c,d)],t=Math.atan2(q[1]-p[1],q[0]-p[0]),off=t-Math.round(t/(Math.PI/2))*Math.PI/2
    if(Number.isNaN(off)) continue
    const far=Math.max(0,Math.hypot((a+c)/2-cx,(b+d)/2-cy)-reach)/reach,g=Math.hypot(c-a,d-b)*Math.exp(-far*far)
    all.push([off/RAD,g]);sum+=g
  }
  let fit=0,turn=0
  if(all.length>=4&&sum>reach) for(let r=-12;r<=12;r+=.25){
    const v=all.reduce((s,[t,g])=>s+g*Math.exp(-(((t-r)/1.5)**2)),0)/sum
    if(v>fit){fit=v;turn=r}
  }
  return {fit,turn:turn*RAD}
}
// 사진 속 곧은 선(몰딩, 벽돌 줄, 액자). 화면 무늬가 있는 곳은 skip으로 뺀다. [x0,y0,x1,y1]
export function lines({width:W,height:H,data},skip){
  const k=Math.min(1,1000/Math.max(W,H)),w=Math.round(W*k),h=Math.round(H*k),a=new Float32Array(w*h),s=1/k
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    let v=0,n=0
    for(let j=Math.floor(y*s);j<Math.max(Math.floor(y*s)+1,(y+1)*s)&&j<H;j++) for(let i=Math.floor(x*s);i<Math.max(Math.floor(x*s)+1,(x+1)*s)&&i<W;i++){const o=4*(j*W+i);v+=.3*data[o]+.6*data[o+1]+.1*data[o+2];n++}
    a[y*w+x]=Math.sqrt(v/n)*16 // 어두운 방의 선도 보이게 밝기를 고르게 편다
  }
  const b=a.slice();for(let pass=0;pass<2;pass++){const c=b.slice();for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){const o=y*w+x;b[o]=(4*c[o]+2*(c[o-1]+c[o+1]+c[o-w]+c[o+w])+c[o-w-1]+c[o-w+1]+c[o+w-1]+c[o+w+1])/16}}
  // 화면을 캡처한 사진의 검은 띠는 방의 선이 아니다.
  const lit=(n,m,f)=>{const v=[];for(let i=0;i<n;i++){let top=0;for(let j=0;j<m;j+=3) top=Math.max(top,b[f(i,j)]);v.push(top>50)}return [v.indexOf(true)+5,v.lastIndexOf(true)-5]}
  const [x0,x1]=lit(w,h,(i,j)=>j*w+i),[y0,y1]=lit(h,w,(i,j)=>i*w+j)
  const size=new Float32Array(w*h),dir=new Float32Array(w*h),order=[]
  for(let y=Math.max(2,y0);y<=Math.min(h-3,y1);y++) for(let x=Math.max(2,x0);x<=Math.min(w-3,x1);x++){
    const o=y*w+x;if(skip((x+.5)*s,(y+.5)*s)) continue
    const gx=b[o+1]-b[o-1],gy=b[o+w]-b[o-w],g=Math.hypot(gx,gy)
    if(g>2.5){size[o]=g;dir[o]=Math.atan2(gy,gx);order.push(o)}
  }
  order.sort((p,q)=>size[q]-size[p])
  const used=new Uint8Array(w*h),found=[],least=.045*Math.hypot(w,h)
  for(const seed of order){
    if(used[seed]) continue
    const area=[seed];used[seed]=1;let cx=Math.cos(dir[seed]),cy=Math.sin(dir[seed])
    for(const o of area){
      for(let j=-1;j<=1;j++) for(let i=-1;i<=1;i++){
        const q=o+j*w+i;if(used[q]||!size[q]) continue
        const X=Math.cos(dir[q]),Y=Math.sin(dir[q]);if(X*cx+Y*cy<.93*Math.hypot(cx,cy)) continue
        used[q]=1;area.push(q);cx+=X;cy+=Y
      }
    }
    if(area.length<least) continue
    let m=0,mx=0,my=0;for(const o of area){m+=size[o];mx+=size[o]*(o%w);my+=size[o]*Math.floor(o/w)}
    mx/=m;my/=m
    let xx=0,xy=0,yy=0;for(const o of area){const X=o%w-mx,Y=Math.floor(o/w)-my;xx+=size[o]*X*X;xy+=size[o]*X*Y;yy+=size[o]*Y*Y}
    const t=.5*Math.atan2(2*xy,xx-yy),c=Math.cos(t),d=Math.sin(t);let lo=0,hi=0
    for(const o of area){const v=(o%w-mx)*c+(Math.floor(o/w)-my)*d;if(v<lo)lo=v;if(v>hi)hi=v}
    const wide=Math.sqrt((xx+yy-Math.hypot(xx-yy,2*xy))/2/m)
    if(hi-lo<least||wide>.02*(hi-lo)+.8) continue
    found.push([mx+lo*c,my+lo*d,mx+hi*c,my+hi*d].map(v=>(v+.5)*s-.5))
  }
  return found.sort((p,q)=>Math.hypot(q[2]-q[0],q[3]-q[1])-Math.hypot(p[2]-p[0],p[3]-p[1])).slice(0,60)
}
