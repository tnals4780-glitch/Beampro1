// 시범 화면을 찍은 사진 한 장으로 벽을 편다. 사진은 이 컴퓨터 안에서만 읽고 저장하지 않는다.
import {chart} from './measure.js'
import {level} from './tilt.js'

// 흑백 바둑판. 칸 모서리로 자리를 재고, 칸 가운데 점이 있고 없음으로 어느 칸인지 안다.
export const layout=(w,h,columns=64)=>{
  const size=Math.round(w/columns),cols=Math.floor(w/size),rows=Math.floor(h/size)
  return {size,cols,rows,x:Math.floor((w-cols*size)/2),y:Math.floor((h-rows*size)/2)}
}
export const dot=(c,r)=>{
  let v=Math.imul(c+1,0x9e3779b1)^Math.imul(r+1,0x85ebca6b)
  v=Math.imul(v^v>>>15,0x2c1b3c6d);v=Math.imul(v^v>>>12,0x297a2d39)
  return (v^v>>>15)>>>7&1
}
export function drawPattern(ctx,w,h,columns){
  const {size,cols,rows,x,y}=layout(w,h,columns),d=2*Math.round(size*.2)
  ctx.fillStyle='white';ctx.fillRect(0,0,w,h)
  for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){
    const dark=(c+r)&1,X=x+c*size,Y=y+r*size
    ctx.fillStyle=dark?'black':'white';ctx.fillRect(X,Y,size,size)
    if(dot(c,r)){ctx.fillStyle=dark?'white':'black';ctx.fillRect(X+(size-d)/2,Y+(size-d)/2,d,d)}
  }
}

/* ---- 모서리 찾기 ---- */

const RING=[[0,-5],[2,-5],[4,-4],[5,-2],[5,0],[5,2],[4,4],[2,5],[0,5],[-2,5],[-4,4],[-5,2],[-5,0],[-5,-2],[-4,-4],[-2,-5]]
const soften=({w,h,a})=>{
  let from=a
  for(const [step,len] of [[1,w],[w,h]]){
    const to=new Float32Array(from)
    for(let i=0;i<a.length;i++){const k=step===1?i%w:Math.floor(i/w);if(k&&k<len-1) to[i]=.25*from[i-step]+.5*from[i]+.25*from[i+step]}
    from=to
  }
  return {w,h,a:from}
}
const at=({w,h,a},x,y)=>{
  x=Math.max(0,Math.min(w-1.001,x));y=Math.max(0,Math.min(h-1.001,y))
  const i=Math.floor(x),j=Math.floor(y),s=x-i,t=y-j,k=j*w+i
  return (1-t)*((1-s)*a[k]+s*a[k+1])+t*((1-s)*a[k+w]+s*a[k+w+1])
}
function resize(img,scale){
  const w=Math.round(img.w*scale),h=Math.round(img.h*scale),a=new Float32Array(w*h)
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) a[y*w+x]=at(img,(x+.5)*img.w/w-.5,(y+.5)*img.h/h-.5)
  return {w,h,a}
}
// 바둑판 모서리에서는 마주 보는 쪽이 같고 직각으로 다르다. 벽돌 줄눈 같은 곧은 줄은 걸러진다.
function corners({w,h,a}){
  const off=RING.map(([x,y])=>y*w+x),score=new Float32Array(w*h),found=[],ring=new Float32Array(16),[o0,,o2,,o4,,o6,,o8,,o10,,o12,,o14]=off
  for(let y=6;y<h-6;y++) for(let x=6;x<w-6;x++){
    const k=y*w+x
    // 대부분의 점은 여덟 곳만 봐도 모서리가 아니다.
    if(Math.abs(a[k+o0]+a[k+o8]-a[k+o4]-a[k+o12])+Math.abs(a[k+o2]+a[k+o10]-a[k+o6]-a[k+o14])<8) continue
    let lo=1e9,hi=-1e9,sum=0
    for(let n=0;n<16;n++){const v=ring[n]=a[k+off[n]];sum+=v;if(v<lo)lo=v;if(v>hi)hi=v}
    const c=hi-lo
    if(c<8) continue
    let s=0
    for(let n=0;n<4;n++) s+=Math.abs(ring[n]+ring[n+8]-ring[n+4]-ring[n+12])
    if(s<3*c) continue
    for(let n=0;n<8;n++) s-=Math.abs(ring[n]-ring[n+8])
    s-=16*Math.abs((a[k]+a[k-1]+a[k+1]+a[k-w]+a[k+w])/5-sum/16)*.5
    if(s>1.6*c) score[k]=s
  }
  for(let y=6;y<h-6;y++) for(let x=6;x<w-6;x++){
    const k=y*w+x,v=score[k]
    if(!v) continue
    let top=true
    for(let j=-4;j<=4&&top;j++) for(let i=-4;i<=4;i++) if(score[k+j*w+i]>v||(score[k+j*w+i]===v&&j*w+i<0)){top=false;break}
    if(!top) continue
    const p=direction({w,h,a},x,y);if(p) found.push(p)
  }
  return found
}
// 모서리를 지나는 두 선의 방향. e1은 거기서 시계 방향으로 돌면 밝은 칸이 나오는 선이다.
function direction(img,x,y){
  const n=32,v=[]
  for(let i=0;i<n;i++) v.push(at(img,x+5*Math.cos(i*2*Math.PI/n),y+5*Math.sin(i*2*Math.PI/n)))
  const mid=(Math.max(...v)+Math.min(...v))/2,cross=[]
  for(let i=0;i<n;i++){const p=v[i]-mid,q=v[(i+1)%n]-mid;if(p*q<0||p===0) cross.push([(i+p/(p-q))*2*Math.PI/n,q>p])}
  if(cross.length!==4) return null
  const line=up=>{
    const [p,q]=cross.filter(c=>c[1]===up).map(c=>c[0])
    if(q===undefined) return null
    const X=Math.cos(p)-Math.cos(q),Y=Math.sin(p)-Math.sin(q),l=Math.hypot(X,Y)
    return l>1.7?[X/l,Y/l]:null
  }
  const e1=line(true),e2=line(false)
  return e1&&e2&&Math.abs(e1[0]*e2[1]-e1[1]*e2[0])>.4?{x,y,e:[e1,e2]}:null
}
// 둘레의 밝기 기울기가 모두 모서리를 가리키게 자리를 다듬는다.
function sharpen(img,p,radius){
  let {x,y}=p
  const R=Math.max(3,Math.min(12,Math.round(radius)))
  for(let k=0;k<6;k++){
    let a=0,b=0,c=0,d=0,e=0
    for(let j=-R;j<=R;j++) for(let i=-R;i<=R;i++){
      if(i*i+j*j>R*R) continue
      const X=x+i,Y=y+j,gx=at(img,X+1,Y)-at(img,X-1,Y),gy=at(img,X,Y+1)-at(img,X,Y-1)
      const w=Math.exp(-2*(i*i+j*j)/(R*R))
      a+=w*gx*gx;b+=w*gx*gy;c+=w*gy*gy;d+=w*(gx*gx*X+gx*gy*Y);e+=w*(gx*gy*X+gy*gy*Y)
    }
    const det=a*c-b*b
    if(!(det>1e-3*a*c)) return
    const X=(d*c-b*e)/det,Y=(a*e-b*d)/det,step=Math.hypot(X-x,Y-y)
    if(Math.hypot(X-p.x,Y-p.y)>radius*.7) return
    x=X;y=Y
    if(step<.01) break
  }
  p.x=x;p.y=y
}

/* ---- 이웃 잇기와 자리 부호 ---- */

function link(points){
  const B=24,bins=new Map(),key=(x,y)=>Math.floor(y/B)*4096+Math.floor(x/B)
  points.forEach((p,i)=>{p.to=[null,null,null,null];const k=key(p.x,p.y);bins.has(k)?bins.get(k).push(i):bins.set(k,[i])})
  // to: [e1+, e2+, e1-, e2-]
  points.forEach((p,i)=>{
    const best=[1e9,1e9,1e9,1e9]
    for(let ring=0,left=3;ring<7&&left;ring++){
      if(best.every(v=>v<1e9)) left--
      for(let by=-ring;by<=ring;by++) for(let bx=-ring;bx<=ring;bx++){
        if(Math.max(Math.abs(bx),Math.abs(by))!==ring) continue
        for(const j of bins.get(key(p.x+bx*B,p.y+by*B))||[]){
          if(i===j) continue
          const q=points[j],X=q.x-p.x,Y=q.y-p.y,l=Math.hypot(X,Y)
          if(l<6) continue
          for(const t of [0,1]){
            const along=(X*p.e[t][0]+Y*p.e[t][1])/l,theirs=Math.abs(X*q.e[1-t][0]+Y*q.e[1-t][1])/l
            const slot=along>0?t:t+2
            if(Math.abs(along)>.94&&theirs>.92&&l<best[slot]){best[slot]=l;p.to[slot]=j}
          }
        }
      }
    }
  })
  // 서로를 가리키는 짝만 남긴다.
  const keep=points.map((p,i)=>p.to.map(j=>j!==null&&points[j].to.includes(i)?j:null))
  points.forEach((p,i)=>p.to=keep[i])
}
function pieces(points){
  const out=[]
  for(const seed of points){
    if(seed.piece||!seed.to.some(j=>j!==null)) continue
    const list=[],grid=new Map(),name=(i,j)=>i+','+j
    const [a,b]=seed.e,turn=a[0]*b[1]-a[1]*b[0]
    Object.assign(seed,{i:0,j:0,X:a,Y:turn>0?b:[-b[0],-b[1]],piece:list});grid.set('0,0',seed);list.push(seed)
    for(let k=0;k<list.length;k++){
      const p=list[k]
      for(const t of p.to){
        if(t===null) continue
        const q=points[t]
        if(q.piece) continue
        const X=q.x-p.x,Y=q.y-p.y,l=Math.hypot(X,Y),cx=(X*p.X[0]+Y*p.X[1])/l,cy=(X*p.Y[0]+Y*p.Y[1])/l
        const flat=Math.abs(cx)>Math.abs(cy),i=p.i+(flat?Math.sign(cx):0),j=p.j+(flat?0:Math.sign(cy))
        if(grid.has(name(i,j))) continue
        // 이미 놓인 이웃과 간격이 크게 다르면 엉뚱한 모서리다.
        const back=grid.get(name(2*p.i-i,2*p.j-j))
        if(back){const m=Math.hypot(p.x-back.x,p.y-back.y);if(l>1.8*m||m>1.8*l) continue}
        const dots=(e,v)=>e[0]*v[0]+e[1]*v[1],pick=v=>{
          const e=Math.abs(dots(q.e[0],v))>Math.abs(dots(q.e[1],v))?q.e[0]:q.e[1];return dots(e,v)<0?[-e[0],-e[1]]:e
        }
        Object.assign(q,{i,j,X:pick(p.X),Y:pick(p.Y),piece:list});grid.set(name(i,j),q);list.push(q)
      }
    }
    if(list.length>=9) out.push({list,grid})
  }
  return out.sort((a,b)=>b.list.length-a.list.length)
}
// 점이 있고 없음을 무늬 전체와 견줘 덩어리의 자리를 정한다. 몇 칸을 잘못 읽어도 된다.
function locate({list,grid},img,plan){
  const cells=[]
  for(const p of list){
    const q=[[0,0],[1,0],[1,1],[0,1]].map(([a,b])=>grid.get((p.i+a)+','+(p.j+b)))
    if(q.some(v=>!v)) continue
    const spot=(s,t)=>at(img,...['x','y'].map(k=>(1-t)*((1-s)*q[0][k]+s*q[1][k])+t*((1-s)*q[3][k]+s*q[2][k])))
    const body=[[.2,.2],[.8,.2],[.8,.8],[.2,.8]].map(v=>spot(...v)).sort((a,b)=>a-b),mid=[[.5,.5],[.44,.5],[.56,.5],[.5,.44],[.5,.56]].map(v=>spot(...v)).reduce((a,b)=>a+b)/5
    cells.push({i:p.i,j:p.j,body:(body[1]+body[2])/2,mid})
  }
  const by=new Map(cells.map(c=>[c.i+','+c.j,c]))
  for(const c of cells){
    const near=[[1,0],[-1,0],[0,1],[0,-1]].map(([a,b])=>by.get((c.i+a)+','+(c.j+b))?.body).filter(v=>v!==undefined)
    if(!near.length) continue
    const other=near.reduce((a,b)=>a+b)/near.length
    if(Math.abs(other-c.body)<5) continue
    c.dark=+(c.body<other);c.bit=+((c.mid-c.body)/(other-c.body)>.42)
  }
  const use=cells.filter(c=>c.bit!==undefined)
  if(use.length<8) return null
  const {cols,rows}=plan,turn=(k,i,j)=>[[i,j],[-j-1,i],[-i-1,-j-1],[j,-i-1]][k]
  const first=use.slice(0,260)
  let best={gain:-1e9},second=-1e9
  const gain=(set,k,a,b)=>{
    let g=0
    for(const c of set){
      const [x,y]=turn(k,c.i,c.j),X=x+a,Y=y+b
      if(X<0||Y<0||X>=cols||Y>=rows){g-=2;continue}
      g+=((X+Y)&1)===c.dark&&dot(X,Y)===c.bit?.88:-2.6
    }
    return g
  }
  for(let k=0;k<4;k++){
    const t=first.map(c=>turn(k,c.i,c.j)),xs=t.map(v=>v[0]),ys=t.map(v=>v[1])
    for(let b=-Math.max(...ys);b<rows-Math.min(...ys);b++) for(let a=-Math.max(...xs);a<cols-Math.min(...xs);a++){
      const [X,Y]=[xs[0]+a,ys[0]+b]
      if(((X+Y)&1)!==first[0].dark) continue
      const g=gain(first,k,a,b)
      if(g>best.gain){second=best.gain;best={gain:g,k,a,b}}else second=Math.max(second,g)
    }
  }
  if(best.gain<18||best.gain-second<8) return null
  // 잇다가 한 칸 밀린 곳은 둘레의 부호가 절반쯤 틀린다. 그런 자리의 모서리는 버린다.
  const miss=new Map(use.map(c=>{const [x,y]=turn(best.k,c.i,c.j);return [c.i+','+c.j,+(dot(x+best.a,y+best.b)!==c.bit||((x+best.a+y+best.b)&1)!==c.dark)]}))
  const wrong=[...miss.values()].reduce((a,b)=>a+b)
  const trust=p=>{
    let n=0,bad=0
    for(let b=-3;b<3;b++) for(let a=-3;a<3;a++){const v=miss.get((p.i+a)+','+(p.j+b));if(v!==undefined){n++;bad+=v}}
    return n>=6&&bad<=.25*n
  }
  // 칸이 아니라 모서리 번호로 바꾼다.
  const node=(i,j)=>{const [x,y]=[[i,j],[-j,i],[-i,-j],[j,-i]][best.k];return [x+best.a,y+best.b]}
  return {wrong:wrong/use.length,off:list.filter(p=>!trust(p)),nodes:list.filter(trust).map(p=>({p,at:node(p.i,p.j)}))}
}

// 읽은 격자를 바깥으로 한 칸씩 늘린다. 굴곡 너머 흐린 곳도 있을 자리를 알면 찾을 수 있고, 부호가 맞을 때만 받는다.
const pitch=(own,{c,r,x,y})=>Math.min(...[[1,0],[-1,0],[0,1],[0,-1]].map(([a,b])=>own.get((c+a)+','+(r+b))).filter(Boolean).map(q=>Math.hypot(q.x-x,q.y-y)))
function grow(nodes,img,{cols,rows},all){
  const get=(c,r)=>nodes.get(c+','+r),D=[[1,0],[-1,0],[0,1],[0,-1]]
  const like=(x,y)=>{ // 모서리다운 정도. 곧은 줄이면 0보다 작다.
    const v=RING.map(([a,b])=>at(img,x+a,y+b)),c=Math.max(...v)-Math.min(...v)
    if(c<5) return -1
    let s=0
    for(let n=0;n<4;n++) s+=Math.abs(v[n]+v[n+8]-v[n+4]-v[n+12])
    for(let n=0;n<8;n++) s-=Math.abs(v[n]-v[n+8])
    return s/c
  }
  // 둘레 칸의 색과 가운데 점이 무늬와 맞는가. 바둑판 색만 보면 두 칸 밀려도 맞아 보여서 점을 따로 센다.
  const cells=new Map() // 칸을 읽은 값. 모서리가 바뀌면 그 둘레만 지운다.
  const changed=(c,r)=>{for(const [i,j] of [[0,0],[-1,0],[0,-1],[-1,-1]]) cells.delete((r+j)*cols+c+i)}
  const cell=(C,R)=>{
    const k=R*cols+C;let v=cells.get(k);if(v!==undefined) return v
    const A=get(C,R),B=get(C+1,R),E=get(C,R+1),F=get(C+1,R+1)
    if(!A||!B||!E||!F) v=null
    else{
      const spot=(s,t)=>at(img,(1-t)*((1-s)*A.x+s*B.x)+t*((1-s)*E.x+s*F.x),(1-t)*((1-s)*A.y+s*B.y)+t*((1-s)*E.y+s*F.y))
      v={C,R,body:(spot(.2,.2)+spot(.8,.2)+spot(.2,.8)+spot(.8,.8))/4,mid:(spot(.5,.5)+spot(.44,.5)+spot(.56,.5)+spot(.5,.44)+spot(.5,.56))/5}
    }
    cells.set(k,v);return v
  }
  const missed=(c,r,near=2,least=3)=>{
    const seen=[],tone=[[],[]],wide=Math.max(2,near)
    for(let R=Math.max(0,r-wide);R<Math.min(rows,r+wide);R++) for(let C=Math.max(0,c-wide);C<Math.min(cols,c+wide);C++){
      const v=cell(C,R);if(!v) continue
      tone[(C+R)&1].push(v.body)
      if(C>=c-near&&C<c+near&&R>=r-near&&R<r+near) seen.push(v)
    }
    if(seen.length<least||!tone[0].length||!tone[1].length) return 1
    const [light,dark]=tone.map(t=>t.reduce((a,b)=>a+b)/t.length)
    if(light-dark<4) return 1
    let miss=0
    for(const {C,R,body,mid} of seen){
      const odd=(C+R)&1,gap=(odd?light:dark)-body
      if(odd?gap<=0:gap>=0) miss++
      else miss+=+((mid-body)/gap>.42)!==dot(C,R)
    }
    return miss/seen.length
  }
  let edge=[...nodes.values()],refused=new Map()
  for(let pass=0;pass<80&&edge.length;pass++){
    const tries=new Map(),added=[]
    for(const n of edge) for(const [a,b] of D){
      const c=n.c+a,r=n.r+b,k=c+','+r
      if(c<1||r<1||c>=cols||r>=rows||nodes.has(k)||(refused.get(k)||0)>2||tries.has(k)) continue
      const guess=[]
      for(const [i,j] of D){
        const p=get(c+i,r+j),q=get(c+2*i,r+2*j),t=get(c+3*i,r+3*j)
        if(p&&q) guess.push(t?[2.5*p.x-2*q.x+.5*t.x,2.5*p.y-2*q.y+.5*t.y,Math.hypot(p.x-q.x,p.y-q.y)]:[2*p.x-q.x,2*p.y-q.y,Math.hypot(p.x-q.x,p.y-q.y)])
        // 비스듬한 이웃 셋이면 네모의 나머지 한 점
        for(const [u,v] of D){if(i*u+j*v) continue;const A=get(c+i,r+j),B=get(c+u,r+v),C=get(c+i+u,r+j+v);if(A&&B&&C) guess.push([A.x+B.x-C.x,A.y+B.y-C.y,Math.hypot(A.x-C.x,A.y-C.y)])}
      }
      if(!guess.length) continue
      const g=[0,1,2].map(i=>guess.map(v=>v[i]).sort((a,b)=>a-b)[guess.length>>1])
      // 다른 덩어리가 바로 그 자리에서 읽은 칸은 다시 찾지 않는다.
      if(!all.some(o=>{const q=o!==nodes&&o.get(k);return q&&Math.hypot(q.x-g[0],q.y-g[1])<.35*g[2]})) tries.set(k,{c,r,part:n.part,g})
    }
    for(const [k,{c,r,part,g:[x,y,cell]}] of tries){
      const R=Math.min(12,.36*cell),step=Math.max(.7,R/7);let best={v:.35}
      for(let j=-R;j<=R;j+=step) for(let i=-R;i<=R;i+=step){const v=like(x+i,y+j)-.6*Math.hypot(i,j)/R;if(v>best.v) best={v,x:x+i,y:y+j}}
      if(best.x===undefined){refused.set(k,(refused.get(k)||0)+1);continue}
      const n={c,r,part,x:best.x,y:best.y};sharpen(img,n,.32*cell)
      if(Math.hypot(n.x-x,n.y-y)>.4*cell) {n.x=best.x;n.y=best.y}
      nodes.set(k,n);changed(c,r);added.push([k,n])
    }
    edge=added.filter(([k,n])=>{
      if(missed(n.c,n.r)<=.2&&missed(n.c,n.r,1,1)<.4) return true
      nodes.delete(k);changed(n.c,n.r);refused.set(k,(refused.get(k)||0)+1);return false
    }).map(v=>v[1])
  }
  // 어긋난 곳과 맞닿은 점은 맞는 칸 절반 덕에 통과하기 쉽다. 바로 둘레를 따로 보며 더 버릴 것이 없을 때까지 깎는다.
  for(let pass=0,gone=1;gone&&pass<12;pass++){
    for(const n of nodes.values()) n.miss=missed(n.c,n.r,3,4)
    const bad=[...nodes].filter(([,n])=>n.miss>.2||missed(n.c,n.r,2,2)>.25||missed(n.c,n.r,1,1)>.4)
    bad.forEach(([k,n])=>{nodes.delete(k);changed(n.c,n.r)});gone=bad.length
  }
}

/* ---- 사진 한 장에서 격자까지 ---- */

const problem=(code,message)=>Object.assign(Error(message),{code})
export function readPattern(img,plan){
  let best
  // 멀리서 찍었거나 줄인 사진은 칸이 몇 픽셀뿐이라 키워서 찾는다.
  const long=Math.max(img.w,img.h),up=long<2000?Math.min(3,3600/long):1
  for(let scale=up,now=up>1?resize(img,up):soften(img);Math.max(now.w,now.h)>=500;scale/=Math.SQRT2){
    const points=corners(now)
    link(points)
    const parts=pieces(points).map(part=>({...part,...locate(part,now,plan)})).filter(p=>p.nodes)
    const count=parts.reduce((s,p)=>s+p.nodes.length,0)
    if(!best||count>best.count*1.05) best={count,scale,parts,now,found:points.length}
    if(count<best.count*.6) break
    now=resize(soften(now),Math.SQRT1_2)
  }
  if(!best) throw problem('blur','사진이 너무 작아요. 줄이지 않은 원본 사진을 넣어 주세요.')
  // 덩어리마다 다듬고 늘린 뒤 합친다.
  const parts=best.parts.map((part,id)=>{
    const own=new Map(part.nodes.map(({p,at:[c,r]})=>[c+','+r,{c,r,x:p.x,y:p.y,part:id}]))
    for(const n of own.values()) sharpen(best.now,n,.32*pitch(own,n))
    // 무늬 바깥 테두리는 모서리가 아니다.
    for(const [k,n] of own) if(n.c<1||n.r<1||n.c>=plan.cols||n.r>=plan.rows) own.delete(k)
    return own
  })
  parts.forEach(own=>grow(own,best.now,plan,parts))
  const nodes=new Map();let twice=0
  for(const own of parts.sort((a,b)=>b.size-a.size)){
    // 프로젝터의 한 점은 벽의 한 곳에만 닿는다. 같은 칸이 두 곳에서 보이면 작은 쪽은 비친 것이거나 잘못 이은 것이다.
    // 덩어리 끝의 점은 굴곡 너머로 잘못 늘어났을 수 있으니 속에 든 점끼리만 견준다.
    for(const n of own.values()){n.near=0;for(let b=-1;b<=1;b++) for(let a=-1;a<=1;a++) n.near+=own.has((n.c+a)+','+(n.r+b))}
    const apart=(n,o)=>Math.hypot(n.x-o.x,n.y-o.y)>.7*pitch(own,n)
    const again=[...own].filter(([k,n])=>{const o=nodes.get(k);return o&&n.near===9&&o.near===9&&apart(n,o)}).length
    if(again>=8){twice+=own.size;continue}
    for(const [k,n] of own){const o=nodes.get(k);if(!o||(apart(n,o)&&n.near-20*n.miss>o.near-20*o.miss)) nodes.set(k,n)}
  }
  // 격자는 이어져 보이는데 부호가 틀리고 다른 덩어리로도 설명되지 않는 모서리
  const near=new Map(),spot=(x,y)=>(x>>5)+','+(y>>5)
  for(const n of nodes.values()){const k=spot(n.x,n.y);near.has(k)?near.get(k).push(n):near.set(k,[n])}
  const odd=best.parts.flatMap(p=>p.off).filter(p=>{
    for(let j=-1;j<=1;j++) for(let i=-1;i<=1;i++) if(near.get(spot(p.x+32*i,p.y+32*j))?.some(n=>Math.hypot(n.x-p.x,n.y-p.y)<4)) return false
    return true
  })
  // 그런 곳이 뭉쳐 있으면 맞닿은 점도 버린다.
  if(odd.length>=12) for(const [k,n] of nodes){
    const cell=pitch(nodes,n);if(odd.filter(p=>Math.hypot(n.x-p.x,n.y-p.y)<1.3*cell).length>1) nodes.delete(k)
  }
  for(const n of nodes.values()){n.x=(n.x+.5)/best.scale-.5;n.y=(n.y+.5)/best.scale-.5}
  return {nodes,parts:best.parts.map(p=>({count:p.nodes.length,wrong:p.wrong})),scale:best.scale,found:best.found,twice,odd:odd.length}
}

/* ---- 격자에서 지도까지 ---- */

const mid=(a,b,t=.5)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
const apart=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
// 모서리마다 조금씩 떨린 것을 둘레 7x7의 휜 면에 맞춰 고른다. 떨림보다 뚜렷이 큰 꺾임은 그대로 둔다.
function calm(own,get,each){
  const wobble=[]
  each((c,r,p)=>{if(p) for(const [a,b] of [[1,0],[0,1]]){const l=get(own,c-a,r-b),g=get(own,c+a,r+b);if(l&&g) wobble.push(apart(p,mid(l,g))/1.44)}})
  const noise=wobble.sort((a,b)=>a-b)[wobble.length>>1]
  if(!noise) return own
  const out=new Map(own)
  each((c,r,p,k)=>{
    if(!p) return
    const near=[]
    for(let b=-3;b<=3;b++) for(let a=-3;a<=3;a++){const q=get(own,c+a,r+b);if(q) near.push([[1,a,b,a*a,a*b,b*b],q,Math.exp(-(a*a+b*b)/6)])}
    if(near.length<14) return
    let fit,weights=near.map(n=>n[2])
    for(let pass=0;pass<4;pass++){
      const A=Array.from({length:6},()=>new Float64Array(8))
      near.forEach(([f,q],i)=>{for(let u=0;u<6;u++){const g=weights[i]*f[u];for(let v=0;v<6;v++) A[u][v]+=g*f[v];A[u][6]+=g*(q[0]-p[0]);A[u][7]+=g*(q[1]-p[1])}})
      for(let u=0;u<6;u++){
        const d=A[u][u]+1e-6
        for(let v=u;v<8;v++) A[u][v]/=d
        for(let j=0;j<6;j++) if(j!==u){const g=A[j][u];for(let v=u;v<8;v++) A[j][v]-=g*A[u][v]}
      }
      fit=A
      near.forEach(([f,q],i)=>{
        let X=p[0]-q[0],Y=p[1]-q[1];for(let u=0;u<6;u++){X+=f[u]*A[u][6];Y+=f[u]*A[u][7]}
        weights[i]=near[i][2]/(1+(X*X+Y*Y)/(4*noise*noise))
      })
    }
    const move=[fit[0][6],fit[0][7]]
    if(Math.hypot(...move)<3.5*noise) out.set(k,[p[0]+move[0],p[1]+move[1]])
  })
  return out
}
// 덩어리마다 격자를 다듬는다. 틀린 점은 버리고, 못 읽은 점은 양쪽 이웃으로 잇고, 가장자리는 한 칸만 늘린다.
function meshes(nodes,{cols,rows}){
  const parts=new Map(),key=(c,r)=>r*(cols+1)+c
  for(const n of nodes.values()){if(!parts.has(n.part)) parts.set(n.part,new Map());parts.get(n.part).set(key(n.c,n.r),[n.x,n.y])}
  let dropped=0,filled=0
  const out=[...parts.values()].map(raw=>{
    let own=raw
    const get=(m,c,r)=>c<0||r<0||c>cols||r>rows?undefined:m.get(key(c,r))
    const each=f=>{for(let r=0;r<=rows;r++) for(let c=0;c<=cols;c++) f(c,r,get(own,c,r),key(c,r))}
    const bad=[]
    each((c,r,p)=>{
      if(!p) return
      let least=Infinity
      for(const [a,b] of [[1,0],[0,1]]){
        const l=get(own,c-a,r-b),g=get(own,c+a,r+b)
        if(l&&g) least=Math.min(least,apart(p,mid(l,g))/apart(l,g)*2)
      }
      // 꺾인 곳은 한 방향만 휜다. 두 방향 모두 어긋나야 틀린 점이다.
      if(least<Infinity&&least>.22) bad.push(key(c,r))
    })
    // 둘레 여덟 점은 고른데 혼자만 튄 점
    each((c,r,p,k)=>{
      if(!p) return
      const off=(a,b)=>{ // 마주 보는 두 짝의 가운데에서 벗어난 만큼
        const o=get(own,c+a,r+b),v=[]
        if(o) for(const [i,j] of [[1,0],[0,1],[1,1],[1,-1]]){
          if((a+i===0&&b+j===0)||(a-i===0&&b-j===0)) if(a||b) continue
          const l=get(own,c+a-i,r+b-j),g=get(own,c+a+i,r+b+j);if(l&&g) v.push(apart(o,mid(l,g))/apart(l,g)*2)
        }
        return v.sort((x,y)=>x-y)
      }
      const mine=off(0,0);if(mine.length<3||mine[0]<.12) return
      const near=[];for(let b=-1;b<=1;b++) for(let a=-1;a<=1;a++) if(a||b){const v=off(a,b);if(v.length) near.push(v[0])}
      near.sort((x,y)=>x-y)
      if(near.length>=4&&mine[0]>4*near[near.length>>1]) bad.push(k)
    })
    new Set(bad).forEach(k=>own.delete(k)&&dropped++)
    own=calm(own,get,each)
    const inner=new Map(own)
    each((c,r,p)=>{
      if(p) return
      const guess=[]
      for(const [a,b] of [[1,0],[0,1]]){
        let i=1,j=1
        while(i<=3&&!get(own,c-a*i,r-b*i)) i++
        while(j<=3&&!get(own,c+a*j,r+b*j)) j++
        if(i<=3&&j<=3){const l=get(own,c-a*i,r-b*i),g=get(own,c+a*j,r+b*j);guess.push({p:mid(l,g,i/(i+j)),n:i+j,cell:apart(l,g)/(i+j)})}
      }
      if(!guess.length||(guess[1]&&apart(guess[0].p,guess[1].p)>.5*guess[0].cell)) return
      guess.sort((a,b)=>a.n-b.n)
      inner.set(key(c,r),guess[1]&&guess[1].n===guess[0].n?mid(guess[0].p,guess[1].p):guess[0].p);filled++
    })
    // 못 읽은 칸은 둘레 점들의 평면으로 잇는다. 피하기는 한 칸만, 덮기는 빛 끝까지.
    const widen=from=>{
      const out=new Map(from)
      each((c,r)=>{
        if(get(from,c,r)||![[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>get(from,c+a,r+b))) return
        let s=0,x=0,y=0,xx=0,xy=0,yy=0,n=0;const t=[[0,0,0],[0,0,0]]
        for(let b=-4;b<=4;b++) for(let a=-4;a<=4;a++){
          const p=get(from,c+a,r+b);if(!p) continue
          const g=Math.exp(-(a*a+b*b)/8);n++;s+=g;x+=g*a;y+=g*b;xx+=g*a*a;xy+=g*a*b;yy+=g*b*b
          for(const k of [0,1]){t[k][0]+=g*p[k];t[k][1]+=g*a*p[k];t[k][2]+=g*b*p[k]}
        }
        const det=s*(xx*yy-xy*xy)-x*(x*yy-xy*y)+y*(x*xy-xx*y)
        if(n<8||!(det>1e-6*s*s*s)) return
        out.set(key(c,r),t.map(([a,b,d])=>(a*(xx*yy-xy*xy)-x*(b*yy-xy*d)+y*(b*xy-xx*d))/det))
      })
      return out
    }
    const outer=widen(inner);let far=outer
    for(let k=0,n=0;k<12&&n<far.size;k++){n=far.size;far=widen(far)}
    return {own,inner,outer,far,size:own.size}
  })
  return {nodes:out.flatMap(o=>[...o.own]),parts:out.sort((a,b)=>b.size-a.size),key,dropped,filled}
}
// 칸마다 흰 곳과 검은 곳의 밝기
function shades(image,{parts,key},{cols,rows}){
  const own=new Float32Array(3*cols*rows).fill(NaN),px=(x,y,k)=>image.data[4*(Math.max(0,Math.min(image.height-1,Math.round(y)))*image.width+Math.max(0,Math.min(image.width-1,Math.round(x))))+k]
  for(const {inner} of parts) for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){
    const q=[[0,0],[1,0],[0,1],[1,1]].map(([a,b])=>inner.get(key(c+a,r+b)))
    if(q.some(v=>!v)) continue
    for(let k=0;k<3;k++){
      const v=[[.18,.18],[.82,.18],[.18,.82],[.82,.82]].map(([s,t])=>px(...mid(mid(q[0],q[1],s),mid(q[2],q[3],s),t),k)).sort((a,b)=>a-b)
      own[3*(r*cols+c)+k]=(v[1]+v[2])/2
    }
  }
  const tone=dark=>{
    let a=new Float32Array(own.length).fill(NaN)
    for(let r=0;r<rows;r++) for(let c=0;c<cols;c++) if(((c+r)&1)===dark) for(let k=0;k<3;k++) a[3*(r*cols+c)+k]=own[3*(r*cols+c)+k]
    for(let pass=0;pass<4;pass++){
      const b=a.slice()
      for(let r=0;r<rows;r++) for(let c=0;c<cols;c++) for(let k=0;k<3;k++){
        if(!Number.isNaN(a[3*(r*cols+c)+k])) continue
        let s=0,n=0
        for(const [x,y] of [[1,0],[-1,0],[0,1],[0,-1]]) if(c+x>=0&&c+x<cols&&r+y>=0&&r+y<rows){const v=a[3*((r+y)*cols+c+x)+k];if(!Number.isNaN(v)){s+=v;n++}}
        if(n) b[3*(r*cols+c)+k]=s/n
      }
      a=b
    }
    return a
  }
  return {white:tone(0),black:tone(1)}
}
// 사진 밖으로 이어지는 칸을 세어 어디가 잘렸는지 말한다. 사진에서 보이는 방향이다.
function cutOff({parts,key},{cols,rows},w,h){
  const lost={왼쪽:[],오른쪽:[],위:[],아래:[]};let n=0
  for(const {own} of parts) for(const [k,p] of own){
    const c=k%(cols+1),r=(k-c)/(cols+1)
    for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
      if(c+a<1||r+b<1||c+a>=cols||r+b>=rows||own.has(key(c+a,r+b))) continue
      const q=own.get(key(c-a,r-b));if(!q) continue
      const [x,y]=mid(q,p,2),cell=apart(p,q),side=x<.7*cell?'왼쪽':x>w-.7*cell?'오른쪽':y<.7*cell?'위':y>h-.7*cell?'아래':''
      if(!side) continue
      n+=a>0?cols-1-c:a<0?c-1:b>0?rows-1-r:r-1
      lost[side].push(p)
    }
  }
  if(n<.02*cols*rows) return null
  const most=Math.max(...Object.values(lost).map(v=>v.length)),sides=Object.keys(lost).filter(s=>lost[s].length>=Math.max(2,.2*most))
  const all=parts.flatMap(p=>[...p.own.values()]),middle=k=>{const v=all.map(p=>p[k]).sort((a,b)=>a-b);return v[v.length>>1]}
  let [side]=sides
  if(sides.length===1){ // 한쪽의 위나 아래만 잘렸으면 귀퉁이까지 말한다
    const flat=side==='위'||side==='아래',k=+!flat,m=middle(k),half=lost[side].every(p=>p[k]<m)?0:lost[side].every(p=>p[k]>m)?1:-1
    if(half>=0) side=flat?['왼쪽','오른쪽'][half]+' '+side:side+' '+['위','아래'][half]
  }else if(sides.length===2&&/쪽/.test(sides[0])&&!/쪽/.test(sides[1])) side=sides.join(' ')
  else side=sides.length===2?sides[0]+(/쪽/.test(sides[0])?'과 ':'와 ')+sides[1]:'여러 곳'
  return side+(/쪽$|곳$/.test(side)?'이':'가')+' 잘렸어요. 조금 뒤에서 화면이 다 나오게 다시 찍어 주세요.'
}
const W=1280,H=720
// image: {width,height,data} 사진 점들. focal: 사진에 적힌 35mm 환산 초점거리(없으면 흔한 값). tilt: 거짓이면 기울기를 고치지 않는다.
export function fitImage(image,projector,{columns,tilt=true,focal}={}){
  const plan=layout(projector.w,projector.h,columns),{width:w,height:h,data}=image,a=new Float32Array(w*h)
  for(let i=0;i<a.length;i++) a[i]=.3*data[4*i]+.6*data[4*i+1]+.1*data[4*i+2]
  const read=readPattern({w,h,a},plan),{nodes}=read,total=(plan.cols-1)*(plan.rows-1),coverage=nodes.size/total
  const list=[...nodes.values()]
  const mesh=meshes(nodes,plan),cut=nodes.size>30&&cutOff(mesh,plan,w,h)
  if(cut) throw problem('cut',cut)
  if(read.twice>.03*total) throw problem('mixed','시범 화면이 두 겹으로 보여요. 거울이나 유리에 비친 화면은 빼고 다시 찍어 주세요.')
  if(coverage>=.25&&read.odd>.1*nodes.size) throw problem('mixed','무늬 일부가 어긋나 보여요. 화면을 가린 것을 치우고 다시 찍어 주세요.')
  if(coverage<.25){
    let bright=0;for(let i=0;i<a.length;i+=97) bright+=a[i]>60
    if(bright<a.length/97*.01) throw problem('dark','사진이 너무 어두워요. 화면을 눌러 밝게 맞춘 뒤 다시 찍어 주세요.')
    if(nodes.size>30||read.found>400) throw problem('blur','무늬가 흐려요. 화면을 더 크게 담고 손을 고정해 다시 찍어 주세요.')
    throw problem('no-pattern','사진에서 시범 화면을 찾지 못했어요. 벽에 뜬 무늬가 다 나오게 찍어 주세요.')
  }
  const shade=shades(image,mesh,plan),turned=tilt?level(list,plan,projector,image,focal):null
  const move=turned?.move||((x,y)=>[x,y])
  // 화면을 1280x720에 꽉 차게 놓는다. 이어 붙인 가장자리도 들어오게 하되 터무니없이 멀리 간 것은 뺀다.
  const seen=list.map(n=>move(n.x,n.y)),spread=mesh.parts.flatMap(p=>[...p.far.values()]).map(p=>move(...p))
  const range=k=>{
    const v=seen.map(p=>p[k]).sort((a,b)=>a-b),room=.2*(v.at(-1)-v[0]),t=spread.map(p=>p[k]).filter(q=>q>v[0]-room&&q<v.at(-1)+room)
    return [t.reduce((a,b)=>Math.min(a,b),v[0]),t.reduce((a,b)=>Math.max(a,b),v.at(-1))]
  }
  const [x0,x1]=range(0),[y0,y1]=range(1),zoom=Math.min(W*.96/(x1-x0),H*.96/(y1-y0))
  const place=p=>{const [x,y]=move(...p);return [(x-(x0+x1)/2)*zoom+W/2,(y-(y0+y1)/2)*zoom+H/2]}
  const n=W*H,pos2=[new Float32Array(n),new Float32Array(n)],valid=new Uint8Array(n)
  const paint=which=>{for(const part of mesh.parts){
    const at=new Map([...part[which]].map(([k,p])=>[k,place(p)]))
    for(let r=0;r<plan.rows;r++) for(let c=0;c<plan.cols;c++){
      const q=[[0,0],[1,0],[0,1],[1,1]].map(([i,j])=>at.get(mesh.key(c+i,r+j)))
      if(q.some(v=>!v)) continue
      for(const [i,j,k] of [[0,1,2],[3,2,1]]){
        const [A,B,C]=[q[i],q[j],q[k]],det=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0])
        if(!det) continue
        const lo=t=>Math.max(0,Math.ceil(Math.min(A[t],B[t],C[t]))),hi=(t,m)=>Math.min(m-1,Math.floor(Math.max(A[t],B[t],C[t])))
        for(let y=lo(1);y<=hi(1,H);y++) for(let x=lo(0);x<=hi(0,W);x++){
          const o=y*W+x;if(valid[o]) continue
          let s=((x-A[0])*(C[1]-A[1])-(y-A[1])*(C[0]-A[0]))/det,t=((B[0]-A[0])*(y-A[1])-(B[1]-A[1])*(x-A[0]))/det
          if(s<-1e-6||t<-1e-6||s+t>1+1e-6) continue
          if(i===3){s=1-s;t=1-t}
          const U=plan.x+(c+s)*plan.size,V=plan.y+(r+t)*plan.size
          if(U<0||V<0||U>=projector.w||V>=projector.h) continue
          valid[o]=1;pos2[0][o]=U;pos2[1][o]=V
        }
      }
    }
  }}
  paint('inner');paint('outer');const sure=valid.slice();paint('far')
  const lights=[shade.white,shade.black].map(t=>{
    const out=new Uint8ClampedArray(4*n)
    for(let o=0;o<n;o++){
      out[4*o+3]=255
      if(!valid[o]) continue
      const c=Math.max(0,Math.min(plan.cols-1.001,(pos2[0][o]-plan.x)/plan.size-.5)),r=Math.max(0,Math.min(plan.rows-1.001,(pos2[1][o]-plan.y)/plan.size-.5)),i=Math.floor(c),j=Math.floor(r)
      for(let k=0;k<3;k++){
        let s=0,m=0
        for(const [x,y,g] of [[0,0,(1-c+i)*(1-r+j)],[1,0,(c-i)*(1-r+j)],[0,1,(1-c+i)*(r-j)],[1,1,(c-i)*(r-j)]]){const v=t[3*((j+y)*plan.cols+i+x)+k];if(!Number.isNaN(v)){s+=g*v;m+=g}}
        out[4*o+k]=m?s/m:0
      }
    }
    return {width:W,height:H,data:out}
  })
  const count=sure.reduce((s,v)=>s+v,0),made=mode=>chart({projector,mode,full:true,step:mode==='cover'?4:6,width:W,height:H,pos2:pos2.map(m=>m.slice()),valid:(mode==='cover'?valid:sure).slice(),low:[new Uint8Array(n),new Uint8Array(n)],
    weight:new Float32Array(n).fill(1),lit:mode==='cover'?valid:sure,white:lights[0].data,black:lights[1].data,read:count,litCount:count/Math.max(.01,Math.min(1,coverage)),colorTrusted:true})
  const cover=made('cover');let avoid=null
  try{avoid=made('avoid')}catch{}
  return {cover,avoid,white:lights[0],mesh,tilt:{corrected:!!turned?.move,degrees:turned?.keystone?turned.degrees:Math.abs(turned?.roll||0),roll:turned?.roll??0,keystone:!!turned?.keystone},coverage,quality:coverage>=.85&&read.odd<.03*nodes.size?'good':'part',place,read:{...read,dropped:mesh.dropped,filled:mesh.filled,turned}}
}

/* ---- 파일에서 읽기 ---- */

// JPEG에 적힌 35mm 환산 초점거리. 카카오톡이 줄인 사진에는 없다.
export function focal35(buffer){
  const v=new DataView(buffer)
  try{
    if(v.getUint16(0)!==0xffd8) return null
    for(let k=2;k<v.byteLength-10;){
      const mark=v.getUint16(k),size=v.getUint16(k+2)
      if(mark===0xffe1&&v.getUint32(k+4)===0x45786966){
        const base=k+10,le=v.getUint16(base)===0x4949,u16=o=>v.getUint16(base+o,le),u32=o=>v.getUint32(base+o,le)
        const find=(dir,tag)=>{for(let i=0;i<u16(dir);i++) if(u16(dir+2+12*i)===tag) return dir+10+12*i}
        const more=find(u32(4),0x8769),at=more&&find(u32(more),0xa405)
        return at&&u16(at)||null
      }
      if((mark&0xff00)!==0xff00||mark===0xffda) return null
      k+=2+size
    }
  }catch{}
  return null
}
async function open(blob){
  let bitmap
  try{bitmap=await createImageBitmap(blob)}catch{throw problem('no-pattern','사진 파일을 열지 못했어요. JPG나 PNG 사진을 넣어 주세요.')}
  const k=Math.min(1,2800/Math.max(bitmap.width,bitmap.height)),c=new OffscreenCanvas(Math.round(bitmap.width*k),Math.round(bitmap.height*k))
  const ctx=c.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high'
  ctx.drawImage(bitmap,0,0,c.width,c.height);bitmap.close()
  return ctx.getImageData(0,0,c.width,c.height)
}
export function fitPhoto(blob,{width,height,signal}={}){
  return new Promise((done,fail)=>{
    const stop=()=>{worker.terminate();fail(Object.assign(Error('멈췄어요.'),{name:'AbortError'}))}
    const worker=new Worker(new URL('./photo.js',import.meta.url),{type:'module'})
    const end=()=>{signal?.removeEventListener('abort',stop);worker.terminate()}
    if(signal?.aborted) return stop()
    signal?.addEventListener('abort',stop)
    worker.onerror=()=>{end();fail(Error('사진을 분석하지 못했어요. 다시 넣어 주세요.'))}
    worker.onmessage=({data:{result,error}})=>{
      end()
      if(error) return fail(Object.assign(Error(error.message),error))
      const {white}=result
      done({...result,white:new ImageData(white.data,white.width,white.height)})
    }
    worker.postMessage({blob,projector:{w:width,h:height}})
  })
}
if(typeof WorkerGlobalScope!=='undefined') onmessage=async({data:{blob,projector}})=>{
  try{
    const image=await open(blob),{cover,avoid,white,tilt,coverage,quality}=fitImage(image,projector,{focal:focal35(await blob.slice(0,262144).arrayBuffer())})
    postMessage({result:{cover,avoid,white,tilt,coverage,quality}})
  }catch(e){postMessage({error:{message:e.code?e.message:'사진을 분석하지 못했어요. 다시 찍어 주세요.',code:e.code,detail:String(e.stack)}})}
}
