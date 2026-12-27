export const names=['비스듬히 비춘 벽','물결 커튼','방 모서리','액자와 상자가 있는 벽']
export function room(id,{noise=0,blur=0,flicker=0,color=[.92,.82,.7],brightness=1,baseline=.48,vertical=.14,yaw=.16,relief=false,focal=900,projector={w:1920,h:1080}}={}){
  const w=1280,h=720,n=w*h, lens=1410*projector.w/1920
  const u=new Float32Array(n),v=new Float32Array(n),rgb=new Float32Array(3*n)
  const objects=id===3?[[95,95,290,325,.09],[890,445,1220,710,.5]]:[]
  const cos=Math.cos(yaw),sin=Math.sin(yaw)
  for(let i=0;i<n;i++){
    const x=i%w,y=Math.floor(i/w), X=(x+.5-w/2)/focal,Y=(y+.5-h/2)/focal
    let z=2.5
    if(relief) z-=.16*Math.exp(-(((x-700)/85)**2+((y-360)/95)**2))
    if(id===1) z+=.14*Math.sin(x/39)*Math.cos(y/123)
    if(id===2) z/=1+.65*Math.abs(X)
    let shade=.9+.07*Math.cos(x/53+y/90), shadow=false
    for(const [l,t,r,b,d] of objects){
      if(x>=l&&x<r&&y>=t&&y<b){
        z-=d
        shade*=Math.min(x-l,r-x,y-t,b-y)<13?.36:.72
      }else{
        const shift=focal*(1/(2.5-d)-1/2.5)
        const a=x-baseline*shift,c=y-vertical*shift
        if(a>=l&&a<r&&c>=t&&c<b) shadow=true
      }
    }
    const a=X+baseline/z,b=Y+vertical/z,depth=sin*a+cos
    u[i]=projector.w/2+lens*(cos*a-sin)/depth
    v[i]=projector.h/2+lens*b/depth
    if(shadow||u[i]<0||u[i]>=projector.w||v[i]<0||v[i]>=projector.h) continue
    for(let c=0;c<3;c++) rgb[3*i+c]=shade*color[c]*brightness
  }
  let seed=17
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const light=new Float32Array(n)
  function capture({axis,bands,level}){
    const data=new Uint8ClampedArray(n*4), exposure=1+flicker*(2*random()-1)
    const coord=axis?v:u
    for(let i=0;i<n;i++) light[i]=(bands?bands[Math.floor(coord[i])]||0:level)*exposure
    for(let i=0;i<n;i++){
      const l=blur&&i>=w&&i<n-w&&i%w&&i%w!==w-1 ?
        light[i]*(1-4*blur)+blur*(light[i-1]+light[i+1]+light[i-w]+light[i+w]):light[i]
      const ambient=12+noise*(2*random()-1)
      for(let c=0;c<3;c++) data[4*i+c]=ambient+l*rgb[3*i+c]
      data[4*i+3]=255
    }
    return {width:w,height:h,data}
  }
  return {w,h,u,v,rgb,projector,capture}
}

// Invert the same two triangles per cell as the GPU, starting from each camera sample.
export function score(sim,{rect,cols,rows,pos,projector,ok,missing}){
  const errors=[]
  let total=0,sum=0,lit=0
  const sx=rect.w/(cols-1),sy=rect.h/(rows-1)
  for(let y=0;y<rect.h;y+=2) for(let x=0;x<rect.w;x+=2){
    total++
    const k=(rect.y+y)*sim.w+rect.x+x
    if(!sim.rgb[3*k]) continue
    lit++
    let a=(x+.5)/sx,b=(y+.5)/sy
    for(let iter=0;iter<5;iter++){
      const i=Math.floor(a),j=Math.floor(b)
      if(i<0||j<0||i>=cols-1||j>=rows-1) break
      const sign=a-i+b-j<=1?1:-1
      const p=i+j*cols+(sign===1?0:cols+1), q=p+sign,r=p+sign*cols
      if(!ok[p]||!ok[q]||!ok[r]) break
      const at=v=>sim.exact?v:Math.floor(v)+.5
      const dx=at(sim.u[k])/projector.w-pos[2*p],dy=at(sim.v[k])/projector.h-pos[2*p+1]
      const A=pos[2*q]-pos[2*p],B=pos[2*r]-pos[2*p]
      const C=pos[2*q+1]-pos[2*p+1],D=pos[2*r+1]-pos[2*p+1]
      const det=A*D-B*C
      const s=(dx*D-dy*B)/det,t=(dy*A-dx*C)/det
      a=i+(sign<0?1-s:s); b=j+(sign<0?1-t:t)
      if(s>=0&&t>=0&&s+t<=1){
        const e=Math.hypot(a*sx-x-.5,b*sy-y-.5)*1280/rect.w
        errors.push(e); sum+=e
        break
      }
    }
  }
  errors.sort((a,b)=>a-b)
  return {mean:sum/errors.length,p95:errors[Math.floor(.95*errors.length)],coverage:errors.length/total,litCoverage:errors.length/lit,missing}
}



