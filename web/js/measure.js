// 벽에 빛이 닿은 것으로 볼 밝기 차이. 어두운 프로젝터에서는 낮춘다.
export function litLevel(black,white){
  const spans=[]
  for(let i=1;i<white.length;i+=388) spans.push(white[i]-black[i])
  spans.sort((a,b)=>b-a)
  return Math.min(32,Math.max(12,.3*spans[Math.floor(spans.length*.05)]))
}
// capture(pattern) returns a fresh camera ImageData. Pattern bands run along axis 0 or 1.
// quick: 반전 무늬를 빼고 흰 화면과 검은 화면의 가운데와 견준다.
export function* patterns({w,h},{quick=false}={}) {
  yield {level:0}
  yield {level:255}
  for (const axis of [0,1]) {
    const size = axis ? h : w
    for (let bit=Math.ceil(Math.log2(size))-1; bit>=0; bit--) {
      for (const inverse of quick?[0]:[0,1]) {
        const bands=Uint8Array.from({length:size},(_,i)=>255*((((i^(i>>1))>>bit)&1)^inverse))
        yield {axis,bit,inverse,bands}
      }
    }
  }
}

export function display(ctx,p) {
  const {width,height}=ctx.canvas
  ctx.fillStyle=p.level?'white':'black'
  ctx.fillRect(0,0,width,height)
  ctx.fillStyle='white'
  p.bands?.forEach((v,i)=>{
    if(v) p.axis ? ctx.fillRect(0,i,width,1) : ctx.fillRect(i,0,1,height)
  })
}

// Largest all-valid integer 16:9 window via maximal histogram rectangles.
export function largest(mask,w,h) {
  const heights=new Int32Array(w+1), stack=[]
  let best=0, rect
  for(let y=0;y<h;y++){
    stack.length=0
    for(let x=0;x<=w;x++){
      if(x<w) heights[x]=mask[y*w+x]?heights[x]+1:0
      while(stack.length && heights[stack.at(-1)]>heights[x]){
        const height=heights[stack.pop()], left=(stack.at(-1)??-1)+1
        const k=Math.floor(Math.min((x-left)/16,height/9))
        if(k>best){
          best=k
          rect={x:left+Math.floor((x-left-16*k)/2),y:y+1-9*k,w:16*k,h:9*k}
        }
      }
      stack.push(x)
    }
  }
  if(!rect) throw Error('벽이 잘 보이지 않습니다. 밝기와 카메라 위치를 확인하세요.')
  return rect
}

export async function measure(projector,capture,mode='avoid',{quick=false}={}){
  const seq=patterns(projector,{quick})
  const next=()=>capture(seq.next().value)
  const {width:w,height:h,data:black,colorTrusted}=await next(), n=w*h
  const {data:white}=await next()
  if(white.length!==black.length) throw Error('사진 크기가 달라졌습니다.')
  const xy=[new Uint16Array(n),new Uint16Array(n)]
  // 축마다: 끝에서부터 이어서 못 읽은 가는 줄 수, 그 밖에 애매했던 줄 수
  const low=[new Uint8Array(n),new Uint8Array(n)],odd=[new Uint8Array(n),new Uint8Array(n)]
  const base=litLevel(black,white),lit=new Uint8Array(n)
  let litCount=0
  for(let i=0;i<n;i++) if(white[4*i+1]-black[4*i+1]>base){lit[i]=1;litCount++}
  const opposite=a=>({width:a.width,height:a.height,data:a.data.map((v,i)=>white[i]+black[i]-v)})
  const blind=[false,false]
  for(const p of seq){
    // 이 굵기가 이미 거의 안 보이면 더 가는 줄은 찍지 않는다.
    if(quick&&blind[p.axis]){
      for(let i=0;i<n;i++) if(lit[i]){low[p.axis][i]++;xy[p.axis][i]*=2}
      continue
    }
    const a=await capture(p), b=quick?opposite(a):await next()
    if([a,b].some(f=>f.width!==w||f.height!==h)) throw Error('사진 크기가 달라졌습니다.')
    const v=xy[p.axis],l=low[p.axis],o=odd[p.axis]
    let faint=0
    for(let i=0;i<n;i++){
      if(!lit[i]) continue
      const j=i*4+1,d=a.data[j]-b.data[j]
      if(Math.abs(d)<Math.min(16,Math.max(5,(white[j]-black[j])*.2))){l[i]++;faint++}
      else{o[i]+=l[i];l[i]=0}
      v[i]=2*v[i]+((v[i]&1)^(d>0))
    }
    if(faint>litCount*.7) blind[p.axis]=true
  }
  const {w:pw,h:ph}=projector
  // 못 읽은 가는 줄은 굵은 줄이 알려 준 칸의 가운데로 본다. 경계에서 한 줄이 애매한 것은 어느 쪽이든 이웃 값이라 괜찮다.
  const valid=new Uint8Array(n),pos2=[new Float32Array(n),new Float32Array(n)],weight=new Float32Array(n)
  let cells=1,read=0,fineFilled=0
  const seen=[0,0,0,0,0,0]
  for(let i=0;i<n;i++){
    if(!lit[i]) continue
    const k=Math.max(low[0][i],low[1][i])
    if(k>4||odd[0][i]>1||odd[1][i]>1) continue
    let inside=true
    for(const c of [0,1]){
      const size=1<<low[c][i],at=xy[c][i]-xy[c][i]%size+size/2
      if(at>=(c?ph:pw)) inside=false
      pos2[c][i]=at
    }
    if(!inside) continue
    valid[i]=1;read++;seen[k]++
    if(k) fineFilled++
    weight[i]=1/(1<<2*k)
  }
  for(let k=0,sum=0;k<5;k++){sum+=seen[k];if(sum>read*.7){cells=1<<k;break}}
  return chart({projector,mode,width:w,height:h,pos2,valid,low,weight,lit,cells,white,black,
    colorTrusted:colorTrusted!==false&&capture.colorTrusted!==false,litCount,read,fineFilled})
}

// 사진의 자리마다 읽은 프로젝터 좌표(pos2)로 지도를 만든다. 줄무늬 여러 장과 시범 화면 사진 한 장이 함께 쓴다.
export function chart({projector,mode='avoid',width:w,height:h,pos2,valid,low,weight,lit,cells=1,white,black,colorTrusted,litCount,read,fineFilled=0,full=false,step=mode==='cover'?2:6}){
  const n=w*h,cover=mode==='cover',{w:pw,h:ph}=projector
  const [u,v]=pos2
  // 칸마다 옆 픽셀로 갈 때 프로젝터 좌표가 얼마나 변하는지. 비스듬할수록 크다.
  const B=32,bw=Math.ceil(w/B),bh=Math.ceil(h/B),limit=new Float32Array(bw*bh),slopes=new Float32Array(4*bw*bh)
  for(let by=0;by<bh;by++) for(let bx=0;bx<bw;bx++){
    const steps=[],parts=[[],[],[],[]]
    for(let y=by*B;y<Math.min(h-8,by*B+B);y+=3) for(let x=bx*B;x<Math.min(w-8,bx*B+B);x+=3){
      const i=y*w+x
      if(!valid[i]) continue
      for(const [k,j] of [i+8,i+8*w].entries()) if(valid[j]){
        const du=(u[j]-u[i])/8,dv=(v[j]-v[i])/8
        steps.push(Math.max(Math.abs(du),Math.abs(dv)))
        parts[k].push(du);parts[k+2].push(dv)
      }
    }
    steps.sort((a,b)=>a-b)
    limit[by*bw+bx]=4+2*(steps[steps.length>>1]||0)
    parts.forEach((a,k)=>{a.sort((x,y)=>x-y);slopes[4*(by*bw+bx)+k]=a[a.length>>1]||0})
  }
  const limitAt=(x,y)=>limit[Math.floor(y/B)*bw+Math.floor(x/B)]
  const R=cells>=4?6:4,side=2*R+1
  const mark=new Int32Array(side*side),queue=new Int32Array(side*side)
  let stamp=0
  // (x,y)에서 끊기지 않고 이어진 이웃만 모아 평면을 맞춘다. 줄눈의 떨림은 사라지고 큰 단차는 넘지 않는다.
  function fit(x,y,all=false,strict=all,X=Math.round(x),Y=Math.round(y)){
    const lim=limitAt(Math.min(w-1,Math.max(0,X)),Math.min(h-1,Math.max(0,Y)))
    let count=0
    stamp++
    const add=(dx,dy)=>{mark[(dy+R)*side+dx+R]=stamp;queue[count++]=(dy+R)*side+dx+R}
    const good=(dx,dy)=>X+dx>=0&&Y+dy>=0&&X+dx<w&&Y+dy<h&&valid[(Y+dy)*w+X+dx]
    if(all){
      for(let dy=-R;dy<=R;dy++) for(let dx=-R;dx<=R;dx++) if(good(dx,dy)) add(dx,dy)
    }else{
      if(!good(0,0)) return null
      add(0,0)
      for(let q=0;q<count;q++){
        const dx=queue[q]%side-R,dy=Math.floor(queue[q]/side)-R,i=(Y+dy)*w+X+dx
        for(let k=0;k<4;k++){
          const ex=dx+(k===0)-(k===1),ey=dy+(k===2)-(k===3)
          if(Math.abs(ex)>R||Math.abs(ey)>R||mark[(ey+R)*side+ex+R]===stamp||!good(ex,ey)) continue
          const j=(Y+ey)*w+X+ex
          const room=lim+Math.max(1<<Math.max(low[0][i],low[1][i]),1<<Math.max(low[0][j],low[1][j]))-1
          if(Math.abs(u[i]-u[j])<=room&&Math.abs(v[i]-v[j])<=room) add(ex,ey)
        }
      }
    }
    if(count<(all?side*side*.4:6)) return null
    const out=[0,0],slope=[0,0,0,0]
    let worst=0
    for(const c of [0,1]){
      const m=pos2[c]
      let A=0,Bx=0,By=0
      for(let pass=0;pass<2;pass++){
        let s=0,sx=0,sy=0,xx=0,xy=0,yy=0,t=0,tx=0,ty=0,rr=0
        for(let q=0;q<count;q++){
          const dx=queue[q]%side-R,dy=Math.floor(queue[q]/side)-R,i=(Y+dy)*w+X+dx
          const px=X+dx-x,py=Y+dy-y
          let g=weight[i]
          if(pass){
            const e=(m[i]-A-Bx*px-By*py)/(1+(1<<low[c][i])/2)
            g/=1+e*e
          }
          s+=g;sx+=g*px;sy+=g*py;xx+=g*px*px;xy+=g*px*py;yy+=g*py*py
          t+=g*m[i];tx+=g*px*m[i];ty+=g*py*m[i]
        }
        // 한쪽에 몰린 점으로 기울기를 지어내지 않게 아주 약하게 누른다.
        xx+=.02*s;yy+=.02*s
        const det=s*(xx*yy-xy*xy)-sx*(sx*yy-xy*sy)+sy*(sx*xy-xx*sy)
        if(!(Math.abs(det)>1e-9)) return null
        A=(t*(xx*yy-xy*xy)-sx*(tx*yy-xy*ty)+sy*(tx*xy-xx*ty))/det
        Bx=(s*(tx*yy-xy*ty)-t*(sx*yy-xy*sy)+sy*(sx*ty-tx*sy))/det
        By=(s*(xx*ty-tx*xy)-sx*(sx*ty-tx*sy)+t*(sx*xy-xx*sy))/det
        if(strict&&pass){
          for(let q=0;q<count;q++){
            const dx=queue[q]%side-R,dy=Math.floor(queue[q]/side)-R,i=(Y+dy)*w+X+dx
            const e=m[i]-A-Bx*(X+dx-x)-By*(Y+dy-y);rr+=e*e
          }
          worst=Math.max(worst,Math.sqrt(rr/count))
        }
      }
      out[c]=A;slope[2*c]=Bx;slope[2*c+1]=By
    }
    if(strict&&worst>1.2+cells*.5) return null
    return out
  }
  // 어두운 줄눈처럼 좁게 못 읽은 곳은 둘레가 한 면일 때만 메운다. 물건의 단차나 그림자는 메우지 않는다.
  const near=new Uint32Array((w+1)*(h+1))
  for(let y=0;y<h;y++) for(let x=0,row=0;x<w;x++){row+=valid[y*w+x];near[(y+1)*(w+1)+x+1]=near[y*(w+1)+x+1]+row}
  const fills=[]
  for(let y=R;y<h-R;y++) for(let x=R;x<w-R;x++){
    if(valid[y*w+x]) continue
    const a=(y-R)*(w+1)+x-R,b=a+side,c=side*(w+1)
    if(near[b+c]-near[a+c]-near[b]+near[a]<side*side*.4) continue
    // 바깥으로 늘려 그리지 않게 마주 보는 쪽 모두에 읽은 점이 있어야 한다.
    const both=d=>{let l=0,r=0;for(let k=1;k<=R;k++){l|=valid[y*w+x-k*d];r|=valid[y*w+x+k*d]}return l&&r}
    if(!both(1)||!both(w)) continue
    const at=fit(x,y,true)
    if(at&&at[0]>=0&&at[1]>=0&&at[0]<pw&&at[1]<ph) fills.push(y*w+x,...at)
  }
  for(let k=0;k<fills.length;k+=3){
    const i=fills[k]
    valid[i]=2;u[i]=fills[k+1];v[i]=fills[k+2];weight[i]=.05
  }
  const repaired=fills.length/3
  // 벽돌처럼 울퉁불퉁해도 고르게 편 면이 이어지면 한 벽이다. 물건은 편 뒤에도 단차가 남는다.
  const G=8,gw=Math.floor((w-1)/G)+1,gh=Math.floor((h-1)/G)+1
  const nodes=Array.from({length:gw*gh},(_,k)=>fit(k%gw*G,Math.floor(k/gw)*G,true,false))
  const smooth=(k,d)=>{
    const a=nodes[k],b=nodes[k+d]
    if(!a||!b) return false
    const down=+(d!==1),q=4*(Math.min(bh-1,Math.floor(Math.floor(k/gw)*G/B))*bw+Math.min(bw-1,Math.floor(k%gw*G/B)))
    const du=slopes[q+down]*G,dv=slopes[q+2+down]*G
    return Math.hypot(b[0]-a[0]-du,b[1]-a[1]-dv)<=3+.35*Math.hypot(du,dv)
  }
  const even=new Uint8Array(gw*gh)
  for(let y=0;y<gh-1;y++) for(let x=0;x<gw-1;x++){
    const k=y*gw+x
    even[k]=+(smooth(k,1)&&smooth(k,gw)&&smooth(k+gw,1)&&smooth(k+1,gw))
  }
  const evenAt=(x,y)=>even[Math.floor(y/G)*gw+Math.floor(x/G)]
  const zones=Array.from({length:24},(_,i)=>({col:i%6+1,row:Math.floor(i/6)+1,lit:0,weak:0}))
  const safe=new Uint8Array(n)
  for(let i=0;i<n;i++){
    if(lit[i]){
      const z=zones[Math.floor(i/w*4/h)*6+Math.floor(i%w*6/w)]
      z.lit++
      z.weak+=low[0][i]>0||low[1][i]>0||!valid[i]
    }
    if(i<w||i>=n-w||i%w===0||i%w===w-1) continue
    if(evenAt(i%w,Math.floor(i/w))){safe[i]=1;continue}
    if(!valid[i]) continue
    const lim=limitAt(i%w,Math.floor(i/w))
    safe[i]=1
    for(const j of [i-1,i+1,i-w,i+w]){
      const room=lim+Math.max(1<<Math.max(low[0][i],low[1][i]),1<<Math.max(low[0][j],low[1][j]))-1
      if(!valid[j]||Math.abs(u[i]-u[j])>room||Math.abs(v[i]-v[j])>room) safe[i]=0
    }
  }
  let rect=largest(safe,w,h)
  if(cover){
    let l=w,r=0,t=h,b=0
    for(let y=0;y<h;y++){
      const row=safe.subarray(y*w,y*w+w), start=row.indexOf(1)
      if(start<0) continue
      l=Math.min(l,start);r=Math.max(r,row.lastIndexOf(1))
      t=Math.min(t,y);b=y
    }
    const k=Math.min(Math.floor(w/16),Math.floor(h/9),Math.ceil(Math.max((r-l+1)/16,(b-t+1)/9)))
    const center=(a,size,limit)=>Math.max(0,Math.min(limit-size,Math.floor((a-size)/2)))
    rect={x:center(l+r+1,k*16,w),y:center(t+b+1,k*9,h),w:k*16,h:k*9}
  }
  const cols=Math.ceil(rect.w/step)+1, rows=Math.ceil(rect.h/step)+1
  const pos=[],ok=[],gain=[]
  const channels=[0,0,0]
  let samples=0,clipped=0
  for(let i=0;i<n;i+=37){
    if(!safe[i]) continue
    samples++
    for(let c=0;c<3;c++){
      const k=4*i+c
      channels[c]+=white[k]-black[k]
      if(white[k]>=253) clipped++
    }
  }
  const target=channels.reduce((a,b)=>a+b,0)/(3*samples)
  const trusted=colorTrusted!==false&&target>=65&&clipped<samples*.05&&
    Math.min(...channels)>.55*Math.max(...channels)
  for(let j=0;j<rows;j++) for(let i=0;i<cols;i++){
    const x=rect.x-.5+rect.w*i/(cols-1), y=rect.y-.5+rect.h*j/(rows-1)
    const X=cover?Math.min(w-2,Math.max(1,Math.round(x))):Math.min(rect.x+rect.w-1,Math.round(x))
    const Y=cover?Math.min(h-2,Math.max(1,Math.round(y))):Math.min(rect.y+rect.h-1,Math.round(y))
    const at=evenAt(X,Y)?fit(x,y,true,false,X,Y):fit(x,y,false,false,X,Y)
    ok.push(+!!at)
    pos.push(...(at?[at[0]/pw,at[1]/ph]:[0,0]).map(a=>Math.max(0,Math.min(1,a))))
    if(trusted){
      const sums=[0,0,0]
      let count=0
      for(let dy=-2;dy<=2;dy++) for(let dx=-2;dx<=2;dx++){
        const k=(Y+dy)*w+X+dx
        if(X+dx<0||X+dx>=w||Y+dy<0||Y+dy>=h||!lit[k]) continue
        count++
        for(let c=0;c<3;c++) sums[c]+=white[4*k+c]-black[4*k+c]
      }
      for(const v of sums) gain.push(Math.max(.8,Math.min(1.55,target*(count||1)/Math.max(1,v))))
    }
  }
  if(cover){
    for(let i=0;i<ok.length;i++){
      if(!ok[i]) continue
      for(const j of [i+1,i+cols,i+cols-1]){
        if(ok[j]&&Math.abs(i%cols-j%cols)<=1&&
          (Math.abs(pos[2*i]-pos[2*j])*pw>10||Math.abs(pos[2*i+1]-pos[2*j+1])*ph>10)) ok[i]=0
      }
    }
    // 빛 끝에서는 한두 칸 더 이어 프로젝터 화면 테두리에 붙인다. 칸 단위로 끊긴 계단이 사라진다.
    // full: 사진처럼 빛 끝까지 이은 지도면 남은 작은 구멍도 메운다.
    for(let pass=0;pass<(full?10:2);pass++){
      const more=[]
      for(let i=0;i<ok.length;i++){
        if(ok[i]) continue
        const x=i%cols,y=Math.floor(i/cols),guess=[]
        for(let b=-1;b<=1;b++) for(let a=-1;a<=1;a++){
          if((!a&&!b)||x+2*a<0||x+2*a>=cols||y+2*b<0||y+2*b>=rows) continue
          const p=i+b*cols+a,q=p+b*cols+a
          if((full?ok[p]&&ok[q]:ok[p]===1&&ok[q]===1)) guess.push([2*pos[2*p]-pos[2*q],2*pos[2*p+1]-pos[2*q+1]])
        }
        if(!guess.length) continue
        const at=[0,1].map(k=>guess.reduce((s,g)=>s+g[k],0)/guess.length)
        if(full||at.some(v=>v<=0||v>=1)) more.push(i,...at)
      }
      for(let k=0;k<more.length;k+=3){const i=more[k];ok[i]=2;pos[2*i]=more[k+1];pos[2*i+1]=more[k+2]}
    }
    // 테두리를 한 칸 넘게 벗어난 것은 빛이 닿지 않는 곳이다. 넣어 두면 편 화면의 가장자리가 잘린다.
    for(let i=0;i<ok.length;i++) ok[i]=+(ok[i]===1||ok[i]===2&&[cols-1,rows-1].every((c,k)=>Math.max(-pos[2*i+k],pos[2*i+k]-1)*c<=1))
    for(let i=0;i<pos.length;i++) pos[i]=ok[i>>1]?Math.max(0,Math.min(1,pos[i])):0
  }
  return {version:1,projector,aspect:16/9,cols,rows,pos,ok,...(trusted?{gain}:{}),rect,cells,missing:1-read/Math.max(1,litCount),repaired,fineFilled,zones}
}

// [expected x,y, observed x,y] in normalized projector coordinates. Fit affine drift.
export function adjust(map,marks,projective=false){
  if(marks.length<4) return null
  if(projective) return projectiveAdjust(map,marks)
  const m=Array.from({length:3},()=>Array(5).fill(0))
  for(const [x,y,a,b] of marks){
    if(!(Math.hypot(a-x,b-y)<.025)) return null
    const r=[a,b,1,x,y]
    m.forEach((row,i)=>r.forEach((v,j)=>row[j]+=r[i]*v))
  }
  for(let k=0;k<3;k++){
    const d=m[k][k]
    if(Math.abs(d)<1e-6) return null
    m[k]=m[k].map(v=>v/d)
    m.forEach((row,i)=>{if(i!==k)m[i]=row.map((v,j)=>v-row[k]*m[k][j])})
  }
  const f=(x,y,c)=>m[0][c]*x+m[1][c]*y+m[2][c]
  if(marks.some(([x,y,a,b])=>Math.hypot(f(a,b,3)-x,f(a,b,4)-y)>.002)) return null
  const pos=[]
  for(let i=0;i<map.pos.length;i+=2){
    const x=map.pos[i],y=map.pos[i+1],a=f(x,y,3),b=f(x,y,4)
    if(map.ok[i/2] && !(Math.hypot(a-x,b-y)<.025 && a>=0 && b>=0 && a<=1 && b<=1)) return null
    pos.push(a,b)
  }
  return {...map,pos}
}

// A rotating projector changes both axes by a homography, even on a curved wall.
function projectiveAdjust(map,marks){
  const m=[]
  for(const [x,y,u,v] of marks){
    m.push([u,v,1,0,0,0,-x*u,-x*v,x],[0,0,0,u,v,1,-y*u,-y*v,y])
  }
  if(m.length!==8) return null
  for(let k=0;k<8;k++){
    for(let j=k+1;j<8;j++) if(Math.abs(m[j][k])>Math.abs(m[k][k])) [m[k],m[j]]=[m[j],m[k]]
    const d=m[k][k]
    if(Math.abs(d)<1e-7) return null
    m[k]=m[k].map(v=>v/d)
    for(let j=0;j<8;j++) if(j!==k) m[j]=m[j].map((v,i)=>v-m[j][k]*m[k][i])
  }
  const [a,b,c,d,e,f,g,h]=m.map(row=>row[8])
  const pos=map.pos.slice(),ok=map.ok.slice()
  for(let i=0;i<ok.length;i++){
    if(!ok[i]) continue
    const x=pos[2*i],y=pos[2*i+1],z=g*x+h*y+1
    const u=(a*x+b*y+c)/z,v=(d*x+e*y+f)/z
    if(!(Math.hypot(u-x,v-y)<.05&&z>.9&&z<1.1)) return null
    if(u<0||u>1||v<0||v>1) ok[i]=0
    else {pos[2*i]=u;pos[2*i+1]=v}
  }
  return {...map,pos,ok}
}



