// 벽 지도를 자르고 고치는 계산. 화면과 장치는 모른다.
import {grid} from './manual.js'
import {adjust} from './measure.js'

// 지도에서 view의 한 부분 [x,y,w,h]만 떼어 0~1 화면으로 쓴다.
export function crop(map,[x,y,w,h],thin=1){
  const size=(n,part,least)=>part===1?Math.max(2,Math.round((n-1)/thin)+1):Math.max(least,Math.round((n-1)*part/thin)+1)
  const cols=size(map.cols,w,65),rows=size(map.rows,h,37)
  const pos=[],ok=[],gain=map.gain?[]:undefined
  for(let j=0;j<rows;j++) for(let i=0;i<cols;i++){
    const a=Math.min(map.cols-1,(x+w*i/(cols-1))*(map.cols-1)),b=Math.min(map.rows-1,(y+h*j/(rows-1))*(map.rows-1))
    const p=Math.min(map.cols-2,Math.floor(a+1e-9)),q=Math.min(map.rows-2,Math.floor(b+1e-9)),s=a-p,t=b-q
    let px=0,py=0,good=1
    const g=[0,0,0]
    for(const [dx,dy,m] of [[0,0,(1-s)*(1-t)],[1,0,s*(1-t)],[0,1,(1-s)*t],[1,1,s*t]]){
      if(Math.abs(m)<1e-6) continue
      const k=(q+dy)*map.cols+p+dx
      if(!map.ok[k]) good=0
      px+=m*map.pos[2*k];py+=m*map.pos[2*k+1]
      if(gain) for(let c=0;c<3;c++) g[c]+=m*map.gain[3*k+c]
    }
    pos.push(px,py);ok.push(good);gain?.push(...g)
  }
  return {version:1,projector:map.projector,aspect:map.aspect,cols,rows,pos,ok,...(gain&&{gain})}
}

// view(16:9) 안의 자리 [x,y,w,h]에 영상 비율을 지켜 넣는다.
export function fit([x,y,w,h],aspect){
  const now=16/9*w/h
  if(Math.abs(now-aspect)<.01) return [x,y,w,h]
  const W=aspect<now?w*aspect/now:w,H=aspect<now?h:h*now/aspect
  return [x+(w-W)/2,y+(h-H)/2,W,H]
}

// 한 번 찍은 사진을 n개의 계산이 같은 순서로 나눠 쓴다.
export function tee(capture,n){
  const shots=new Map()
  return Array.from({length:n},()=>{
    let i=0
    return p=>{
      const k=i++
      if(!shots.has(k)) shots.set(k,{frame:capture(p),left:n})
      const shot=shots.get(k)
      if(!--shot.left) shots.delete(k)
      return shot.frame
    }
  })
}

// view에서 옮긴 만큼을 프로젝터에서 옮길 만큼으로 바꾸는 기울기 [ax,bx,ay,by]
export function axes({cols,rows,pos,ok}){
  const step=Math.max(1,Math.floor(ok.length/20000)), rowsOf=[]
  const mean=[0,0,0,0]
  for(let i=0;i<ok.length;i+=step){
    if(!ok[i]) continue
    const r=[i%cols/(cols-1),Math.floor(i/cols)/(rows-1),pos[2*i],pos[2*i+1]]
    rowsOf.push(r);r.forEach((v,k)=>mean[k]+=v)
  }
  const m=mean.map(v=>v/rowsOf.length),s=(a,b)=>rowsOf.reduce((n,r)=>n+(r[a]-m[a])*(r[b]-m[b]),0)
  const xx=s(0,0),xy=s(0,1),yy=s(1,1),d=xx*yy-xy*xy
  return [2,3].flatMap(k=>[(s(0,k)*yy-s(1,k)*xy)/d,(s(1,k)*xx-s(0,k)*xy)/d])
}

// 조절점 i가 view의 x,y를 얼마나 끌고 가는지(0~1)
function puller({type,i}){
  const {cols,rows}=grid(type)
  return (x,y)=>Math.max(0,1-Math.abs(x*(cols-1)-i%cols))*Math.max(0,1-Math.abs(y*(rows-1)-Math.floor(i/cols)))
}
// 손으로 고친 것 {type,i,dx,dy}(view 단위)를 지도에 더한다.
// manual.js의 edit는 카메라로 잰 촘촘한 지도의 잔떨림도 뒤집힘으로 보아 막는다. 뒤집힘은 folds로 따로 본다.
export function applyEdit(map,[ax,bx,ay,by],e){
  const pos=map.pos.slice(),X=ax*e.dx+bx*e.dy,Y=ay*e.dx+by*e.dy,{cols,rows}=map,pull=puller(e)
  for(let r=0,k=0;r<rows;r++) for(let c=0;c<cols;c++,k+=2){
    const m=pull(c/(cols-1),r/(rows-1))
    if(m){pos[k]=Math.max(0,Math.min(1,pos[k]+m*X));pos[k+1]=Math.max(0,Math.min(1,pos[k+1]+m*Y))}
  }
  return {...map,pos}
}
// 고친 점들이 서로 넘어가 그림이 접히는지 본다.
export function folds(edits){
  const n=24,p=Array.from({length:(n+1)**2},(_,k)=>landing(edits,[k%(n+1)/n,Math.floor(k/(n+1))/n]))
  const bad=(a,b,c)=>(p[b][0]-p[a][0])*(p[c][1]-p[a][1])-(p[c][0]-p[a][0])*(p[b][1]-p[a][1])<1e-5
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const a=y*(n+1)+x,b=a+1,c=a+n+1,d=c+1
    if(bad(a,b,c)||bad(d,c,b)) return true
  }
  return false
}

// 고친 뒤 view의 점이 벽에서 보이는 자리
export function landing(edits,[x,y]){
  let a=x,b=y
  for(const e of edits){
    const m=puller(e)(x,y)
    a+=m*e.dx;b+=m*e.dy
  }
  return [a,b]
}

// 빛이 닿는 테두리 안쪽. 물건 가장자리의 가는 틈은 메워서 본다.
function solid({cols,rows,ok}){
  const across=new Uint8Array(ok.length),mask=new Uint8Array(ok.length)
  for(let y=0;y<rows;y++){
    const row=ok.slice(y*cols,y*cols+cols),a=row.indexOf(1)
    if(a>=0) across.fill(1,y*cols+a,y*cols+row.lastIndexOf(1)+1)
  }
  for(let x=0;x<cols;x++){
    let a=-1,b=-1
    for(let y=0;y<rows;y++) if(ok[y*cols+x]){if(a<0)a=y;b=y}
    for(let y=a;a>=0&&y<=b;y++) mask[y*cols+x]=across[y*cols+x]
  }
  return mask
}
// 그 안에서 가장 큰 16:9
function biggest(map){
  // 칸 하나씩 줄여 가며 찾는다. sum은 왼쪽 위부터 더한 칸 수다.
  const {cols,rows}=map,mask=solid(map),W=cols+1,sum=new Uint32Array(W*(rows+1)),tall=w=>Math.round((w-1)*(rows-1)/(cols-1))+1
  for(let y=0;y<rows;y++) for(let x=0;x<cols;x++) sum[(y+1)*W+x+1]=mask[y*cols+x]+sum[y*W+x+1]+sum[(y+1)*W+x]-sum[y*W+x]
  const spot=w=>{
    const h=tall(w);let best=null,near=1/0
    for(let y=0;y+h<=rows;y++) for(let x=0;x+w<=cols;x++){
      if(sum[(y+h)*W+x+w]-sum[y*W+x+w]-sum[(y+h)*W+x]+sum[y*W+x]<w*h) continue
      const d=Math.hypot(2*x+w-cols,2*y+h-rows);if(d<near){near=d;best=[x/(cols-1),y/(rows-1),(w-1)/(cols-1),(h-1)/(rows-1)]}
    }
    return best
  }
  let lo=1,hi=cols,best=[0,0,1,1]
  while(lo<=hi){const w=(lo+hi)>>1,at=spot(w);if(at){best=at;lo=w+1}else hi=w-1}
  return best
}

export function wallFrom(cover,avoid,{w,h}){
  const {rect:c}=cover,a=avoid?.rect
  return {map:cover,edits:[],axes:axes(cover),rect:[c.x/w,c.y/h,c.w/w,c.h/h],big:biggest(cover),
    clear:a?[(a.x-c.x)/c.w,(a.y-c.y)/c.h,a.w/c.w,a.h/c.h]:null}
}

// 위아래가 뒤집힌 사진으로 맞춘 벽을 반 바퀴 돌린다. 천장을 찍으면 휴대폰이 위쪽을 거꾸로 적기도 한다.
export function halfTurn(w){
  const flip=(a,n)=>a&&Array.from({length:a.length},(_,i)=>a[a.length-n-(i-i%n)+i%n]),m=w.map,box=b=>b&&[1-b[0]-b[2],1-b[1]-b[3],b[2],b[3]]
  return {...w,map:{...m,pos:flip(m.pos,2),ok:flip(m.ok,1),...(m.gain&&{gain:flip(m.gain,3)})},edits:[],axes:w.axes.map(v=>-v),rect:box(w.rect),big:box(w.big),clear:box(w.clear)}
}
// 사람은 프로젝터 그림이 바로 보이게 놓는다. 사진에서 거꾸로 나왔으면 휴대폰이 돌아간 것이다.
export const upright=w=>w.axes[0]<0&&w.axes[3]<0?halfTurn(w):w
export function flatWall(projector){
  const map=grid('5',projector)
  return {map,edits:[],axes:[1,0,0,1],rect:[0,0,1,1],big:[0,0,1,1],clear:null,flat:true}
}

// 벽이 고르고 물건이 없는 가장 큰 16:9 자리. 두께 없는 액자는 색이 갈리는 테두리로 알아챈다. 없으면 null
const COLS=96,ROWS=54
export function blank({cols,rows,ok,gain},items=[]){
  const tone=new Float32Array(COLS*ROWS),mask=new Uint8Array(COLS*ROWS).fill(1)
  if(cols>COLS){ // 손으로 만든 성긴 지도에는 벽 모습이 없다.
    for(let y=0;y<ROWS;y++) for(let x=0;x<COLS;x++){
      let sum=0,n=0,holes=0
      for(let r=Math.floor(y*rows/ROWS);r<Math.min(rows,Math.ceil((y+1)*rows/ROWS));r++) for(let c=Math.floor(x*cols/COLS);c<Math.min(cols,Math.ceil((x+1)*cols/COLS));c++){
        const k=r*cols+c;n++
        if(ok[k]) sum+=gain?gain[3*k+1]:1;else holes++
      }
      tone[y*COLS+x]=sum/Math.max(1,n-holes)
      if(holes>n*.15) mask[y*COLS+x]=0
    }
    for(let y=0;y<ROWS;y++) for(let x=0;x<COLS;x++) for(const k of [x<COLS-1&&y*COLS+x+1,y<ROWS-1&&(y+1)*COLS+x]){
      const i=y*COLS+x;if(k&&Math.max(tone[i],tone[k])>1.1*Math.min(tone[i],tone[k])) mask[i]=mask[k]=0
    }
  }
  for(const {kind,pts} of items){
    if(kind==='wall') continue
    const X=pts.map(p=>p[0]),Y=pts.map(p=>p[1]),low=kind==='shelf'?.04:0
    for(let y=Math.max(0,Math.floor(Math.min(...Y)*ROWS));y<Math.min(ROWS,Math.ceil((Math.max(...Y)+low)*ROWS));y++)
      mask.fill(0,y*COLS+Math.max(0,Math.floor(Math.min(...X)*COLS)),y*COLS+Math.min(COLS,Math.ceil(Math.max(...X)*COLS)))
  }
  // 막힌 칸 수를 미리 더해 두고 큰 자리부터 훑는다.
  const sum=new Uint32Array((COLS+1)*(ROWS+1)),S=COLS+1
  for(let y=0;y<ROWS;y++) for(let x=0;x<COLS;x++) sum[(y+1)*S+x+1]=sum[y*S+x+1]+sum[(y+1)*S+x]-sum[y*S+x]+!mask[y*COLS+x]
  for(let h=ROWS;h>=ROWS*.17;h--){
    const w=Math.round(h*COLS/ROWS)
    for(let y=0;y+h<=ROWS;y++) for(let x=0;x+w<=COLS;x++) if(sum[(y+h)*S+x+w]-sum[y*S+x+w]-sum[(y+h)*S+x]+sum[y*S+x]===0) return [x/COLS,y/ROWS,w/COLS,h/ROWS]
  }
  return null
}

// 저장한 벽이 온전한지 본다. 하나라도 어긋나면 다시 재는 편이 안전하다.
export function soundWall(w){
  const nums=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite),m=w?.map,n=m?.cols*m?.rows
  return !!(m&&Number.isInteger(m.cols)&&Number.isInteger(m.rows)&&m.cols>1&&m.rows>1&&n<4e6&&nums(m.pos,2*n)&&nums(m.ok,n)&&(!m.gain||nums(m.gain,3*n))
    &&m.projector?.w>0&&m.projector?.h>0&&nums(w.axes,4)&&nums(w.rect,4)&&nums(w.big,4)&&(w.clear===null||nums(w.clear,4))
    &&Array.isArray(w.edits)&&w.edits.every(e=>['2','3','5','fold'].includes(e?.type)&&[e.i,e.dx,e.dy].every(Number.isFinite)))
}

// 놀이가 쓰는 자리 [x,y,w,h]. 모두 빛 안에 있는 네모다. 비껴 비춰서 귀퉁이가 빠지면 그만큼 좁힌다.
export function playArea(wall,map){
  if(!map||wall.flat) return [0,0,1,.985]
  // 빛이 빠진 칸이 가장 많은 쪽부터 한 줄씩 좁혀서 끝까지 빛 안에 있는 네모를 찾는다
  const {cols}=map,mask=solid(map);let a=0,b=cols-1,c=0,d=map.rows-1
  const gone=(n,at)=>{let k=0;for(let i=0;i<n;i++) k+=!mask[at(i)];return k/n}
  while(a<b&&c<d){
    const W=b-a+1,H=d-c+1,lost=[gone(H,i=>(c+i)*cols+a),gone(H,i=>(c+i)*cols+b),gone(W,i=>c*cols+a+i),gone(W,i=>d*cols+a+i)],most=Math.max(...lost)
    if(!most) break
    const k=lost.indexOf(most);k===0?a++:k===1?b--:k===2?c++:d--
  }
  const at=[a/(cols-1),c/(map.rows-1),(b-a)/(cols-1),(d-c)/(map.rows-1)],[,,w,h]=wall.big
  return at[2]*at[3]>=w*h&&at[2]/at[3]>.75?at:wall.big
}

// 놀이의 바닥 높이. 빛이 벽 아래까지 닿지 않는 줄은 빼고, 거의 모든 칸이 켜지는 가장 낮은 줄이다.
export function floorOf({cols,rows,ok}){
  const last=[]
  for(let x=0;x<cols;x++) for(let y=rows-1;y>=0;y--) if(ok[y*cols+x]){last.push(y/(rows-1));break}
  last.sort((a,b)=>a-b)
  return Math.max(.5,last[Math.floor(last.length*.1)]??1)
}
