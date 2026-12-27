// 공간 꾸미기. 점은 모두 view 좌표(0~1)이고, 그림은 코드로 그린다.
import {SCENES} from './scenes.js'
import * as skins from './skins.js' // 테두리 빛은 아직 없을 수도 있다
export const sceneOf=({kind,scene})=>SCENES[kind]?.find(s=>s.id===scene)||SCENES[kind]?.[0]
const corner=['왼쪽 위','오른쪽 위','오른쪽 아래','왼쪽 아래']
export const KINDS={
  corner:{name:'모서리 두 면',steps:['왼쪽 위','모서리 위','오른쪽 위','오른쪽 아래','모서리 아래','왼쪽 아래'].map(c=>'두 면의 '+c)},
  frame:{name:'액자',scene:'내 사진',steps:corner.map(c=>'액자 '+c)},
  box:{name:'상자',scene:'불 켜지는 집',steps:[...corner.map(c=>'상자 앞면 '+c),'상자 옆면 위쪽 끝','상자 옆면 아래쪽 끝']},
  shelf:{name:'선반',scene:'쌓이는 눈',steps:['선반 윗선 왼쪽 끝','선반 윗선 오른쪽 끝']},
  window:{name:'창틀',scene:'비 오는 골목',steps:[...corner.map(c=>'창틀 바깥 '+c),...corner.map(c=>'창틀 안쪽 '+c)]},
  round:{name:'둥근 것',scene:'달',steps:['위쪽 끝','오른쪽 끝','아래쪽 끝','왼쪽 끝'].map(c=>'둥근 것 '+c)},
  free:{name:'자유 모양',scene:'색유리',steps:Array.from({length:12},(_,i)=>`${i+1}번째 모서리`),min:3},
  mask:{name:'가리기',steps:Array.from({length:12},(_,i)=>`${i+1}번째 모서리`),min:3},
  group:{name:'이어 붙인 모양',steps:[]},
  wall:{name:'벽 전체',scene:'나뭇잎 그림자',steps:[]}
}
export const enough=(kind,n)=>kind==='group'?n>3&&n<=80:n>=(KINDS[kind].min??KINDS[kind].steps.length)&&n<=KINDS[kind].steps.length
const open=kind=>kind==='free'||kind==='mask' // 점 수가 정해지지 않은 모양
const clamp=v=>Math.max(0,Math.min(1,v))

// 어떤 순서로 찍어도 왼쪽 위부터 시계 방향
function quad(p){
  const cx=p.reduce((s,q)=>s+q[0],0)/4,cy=p.reduce((s,q)=>s+q[1],0)/4
  const ring=[...p].sort((a,b)=>Math.atan2(a[1]-cy,a[0]-cx)-Math.atan2(b[1]-cy,b[0]-cx))
  const k=ring.reduce((m,q,i)=>q[0]+q[1]<ring[m][0]+ring[m][1]?i:m,0)
  return [...ring.slice(k),...ring.slice(0,k)]
}
const small=q=>q.some((a,i)=>Math.hypot(a[0]-q[(i+1)%q.length][0],a[1]-q[(i+1)%q.length][1])<.008)

function tidy(kind,p){
  if(!enough(kind,p.length)) throw Error('점을 더 찍어 주세요.')
  const pts=p.map(q=>q.map(clamp))
  if(kind==='shelf') pts.sort((a,b)=>a[0]-b[0])
  const out=kind==='frame'?quad(pts):kind==='box'?[...quad(pts.slice(0,4)),...pts.slice(4).sort((a,b)=>a[1]-b[1])]:
    kind==='window'?[...quad(pts.slice(0,4)),...quad(pts.slice(4))]:pts
  const size=kind==='corner'?6:open(kind)?12:4
  if(kind!=='group') for(let i=0;i<out.length;i+=size) if(small(out.slice(i,i+size))) throw Error('점이 너무 가까워요. 조금 더 떨어뜨려 찍으세요.')
  return out
}

// 위, 오른쪽, 아래, 왼쪽 네 점을 지나는 타원
export function oval([a,b,c,d],n=40){
  const x=(b[0]+d[0])/2,y=(a[1]+c[1])/2,u=[(b[0]-d[0])/2,(b[1]-d[1])/2],v=[(c[0]-a[0])/2,(c[1]-a[1])/2]
  return Array.from({length:n},(_,i)=>{const t=2*Math.PI*i/n,k=Math.cos(t),s=Math.sin(t);return [x+u[0]*k+v[0]*s,y+u[1]*k+v[1]*s]})
}
// 딛고 설 윗선. 자유 모양은 하늘을 보는 완만한 변만, 둥근 것은 꼭대기만 쓴다.
function tops(item){
  const {kind,pts}=item
  if(kind==='round'){const w=Math.abs(pts[1][0]-pts[3][0])*.22,[x,y]=pts[0];return [[[x-w,y],[x+w,y]]]}
  if(kind==='mask') return []
  if(kind==='corner') return [pts.slice(0,2),pts.slice(1,3)]
  if(kind==='group') return rims(item).filter(e=>e.role!=='window'&&e.out[1]<-.7).map(e=>[pts[e.a],pts[e.b]])
  if(kind!=='free') return [pts.slice(0,2)]
  return pts.map((a,i)=>{const b=pts[(i+1)%pts.length];return a[0]<b[0]?[a,b]:[b,a]}).filter(([a,b])=>b[0]-a[0]>.03&&Math.abs(b[1]-a[1])<(b[0]-a[0])*.9&&within(pts,(a[0]+b[0])/2,(a[1]+b[1])/2+.004)&&!within(pts,(a[0]+b[0])/2,(a[1]+b[1])/2-.004))
}
// 물건의 바깥 테두리. 선반은 윗선 아래로 두께를 조금 준다.
export function outline({kind,pts:p}){
  if(kind==='shelf') return [[p[0][0],p[0][1]-.03],[p[1][0],p[1][1]-.03],[p[1][0],p[1][1]+.04],[p[0][0],p[0][1]+.04]]
  if(kind==='round') return oval(p)
  if(open(kind)||kind==='corner') return p
  if(kind==='group'){const X=p.map(q=>q[0]),Y=p.map(q=>q[1]),a=Math.min(...X),b=Math.min(...Y),c=Math.max(...X),d=Math.max(...Y);return [[a,b],[c,b],[c,d],[a,d]]}
  return kind==='box'?[p[0],p[1],p[4],p[5],p[2],p[3]]:p.slice(0,4)
}
// 장면을 그려도 되는 자리. 위에서 내려다본 상자는 윗면까지 든다.
const lid=i=>{const p=i.pts,dy=i.kind==='box'?p[4][1]-p[1][1]:0;return dy<0?[p[0],[p[0][0]+p[4][0]-p[1][0],p[0][1]+dy],p[4],p[5],p[2],p[3]]:outline(i)}
// 물건을 이루는 면들. 점은 왼쪽 위부터 시계 방향이다.
export function facesOf(i){
  const p=i.pts,f=(role,pts)=>({role,pts})
  if(i.kind==='group') return i.faces.map(({at,...face})=>({...face,pts:at.map(k=>p[k])}))
  if(i.kind==='corner') return [f('wall',[p[0],p[1],p[4],p[5]]),f('side',[p[1],p[2],p[3],p[4]])]
  if(i.kind==='box'){const l=lid(i);return [f('wall',p.slice(0,4)),f('side',[p[1],p[4],p[5],p[2]]),...(l.length===6&&p[4][1]<p[1][1]?[f('roof',[l[1],l[2],p[1],p[0]])]:[])]}
  if(i.kind==='window') return [f('wall',p.slice(0,4)),f('window',p.slice(4))]
  return p.length?[f('face',outline(i))]:[]
}
const rings=i=>i.kind==='group'?facesOf(i).map(f=>f.pts):[i.kind==='box'?lid(i):outline(i)]
// 면으로 나눌 수 있는 물건을 점을 나눠 갖는 묶음으로 바꾼다. 같은 점을 쓰는 면은 함께 움직인다.
export function asGroup(i){
  if(i.kind==='group') return {pts:i.pts,faces:i.faces}
  if(!['frame','corner','box','window'].includes(i.kind)) return null
  const pts=[],faces=facesOf(i).map(({role,pts:q})=>({role,at:q.map(p=>{let k=pts.findIndex(o=>o[0]===p[0]&&o[1]===p[1]);if(k<0) k=pts.push([...p])-1;return k})}))
  return {pts,faces}
}
// 다른 면과 맞닿지 않은 변. out은 바깥쪽 방향이다.
export function rims(i,aspect=16/9){
  const g=asGroup(i);if(!g) return []
  const count=new Map(),list=[],key=(a,b)=>Math.min(a,b)+'-'+Math.max(a,b)
  g.faces.forEach((f,k)=>f.at.forEach((a,n)=>{const b=f.at[(n+1)%4],id=key(a,b);count.set(id,(count.get(id)||0)+1);list.push({a,b,face:k,role:f.role,id})}))
  return list.filter(e=>count.get(e.id)===1&&e.role!=='window').map(e=>{const [x,y]=g.pts[e.a],[u,v]=g.pts[e.b],dx=(u-x)*aspect,dy=v-y,l=Math.hypot(dx,dy)||1;return {...e,p:g.pts[e.a],q:g.pts[e.b],out:[dy/l,-dx/l],long:l}})
}
// 처음 놓일 때의 모양. 가운데에 두고 꼭짓점을 물건에 맞춘다.
export function starter(kind,[x,y]=[.5,.5],aspect=16/9){
  const at=list=>list.map(([a,b])=>[x+a/aspect,y+b])
  return kind==='corner'?at([[-.36,-.2],[0,-.26],[.36,-.2],[.36,.2],[0,.26],[-.36,.2]]):kind==='box'?at([[-.27,-.16],[.13,-.16],[.13,.24],[-.27,.24],[.3,-.24],[.3,.14]]):
    kind==='round'?at([[0,-.2],[.2,0],[0,.2],[-.2,0]]):kind==='frame'?at([[-.3,-.2],[.3,-.2],[.3,.2],[-.3,.2]]):null
}
export const within=(q,x,y)=>q.reduce((n,[a,b],i)=>{const [c,d]=q[(i+1)%q.length];return (b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a?!n:n},false)

// 저장된 겉모습에서 아는 것만 받는다.
const COLOR=/^#[0-9a-f]{6}$/i,MODES=['still','draw','flow']
function looks({scene,skin,color,text,media,bright,edge}){
  return {...(typeof scene==='string'&&{scene}),...(typeof skin==='string'&&{skin}),...(Number.isInteger(color)&&color>=0&&{color}),...(typeof text==='string'&&{text:text.slice(0,40)}),...(typeof media==='string'&&{media}),
    ...(bright>=.1&&bright<1&&{bright}),...(edge&&edge.width>0&&edge.width<=30&&COLOR.test(edge.color)&&MODES.includes(edge.mode)&&{edge:{width:edge.width,color:edge.color,mode:edge.mode}})}
}
const sound=(faces,n)=>Array.isArray(faces)&&faces.length>0&&faces.length<=24&&faces.every(f=>typeof f?.role==='string'&&Array.isArray(f.at)&&f.at.length===4&&f.at.every(k=>Number.isInteger(k)&&k>=0&&k<n))

export function createDecor(saved){
  let items=[],history=[],next=1
  const remember=()=>{history.push(structuredClone(items));if(history.length>50)history.shift()}
  const make=(kind,pts,more={})=>({id:next++,kind,pts:tidy(kind,pts),...looks(more),...(kind==='group'&&{faces:more.faces})})
  const change=(id,fn)=>{items=items.map(i=>i.id===id?fn(i):i)}
  try{
    for(const {kind,pts,...more} of JSON.parse(saved||'[]')){
      if(kind==='group'&&!sound(more.faces,pts.length)) continue
      if(KINDS[kind]&&enough(kind,pts.length)&&pts.every(p=>p.length===2&&p.every(Number.isFinite))) items.push(make(kind,pts,more))
    }
  }catch{items=[]}
  return {
    get items(){return items},
    get canUndo(){return history.length>0},
    add(kind,pts){
      const item=make(kind,pts)
      if(kind==='wall'&&items.some(i=>i.kind==='wall')) return items.find(i=>i.kind==='wall')
      remember();items.push(item)
      return item
    },
    replace(list){const made=list.map(([k,p])=>make(k,p));remember();items=made},
    // more: 같은 끌기를 이어 가는 중이면 되돌리기 칸을 새로 만들지 않는다.
    move(id,i,x,y,more){
      if(!more) remember()
      items.find(a=>a.id===id).pts[i]=[clamp(x),clamp(y)]
    },
    scene(id,scene){remember();change(id,({skin,...i})=>({...i,scene}))},
    // 겉모습을 바꾼다. face가 있으면 그 면만 바꾼다. 값이 undefined면 지운다.
    look(id,patch,{face=null,more=false}={}){
      if(!more) remember()
      change(id,i=>face===null?{...i,...patch,...(i.faces&&'skin' in patch&&{faces:i.faces.map(({skin,color,...f})=>f)})}:{...i,faces:i.faces.map((f,k)=>k===face?{...f,...patch}:f)})
    },
    order(id,by){
      const k=items.findIndex(i=>i.id===id),n=Math.max(0,Math.min(items.length-1,k+by));if(k<0||n===k) return
      remember();items=[...items];items.splice(n,0,items.splice(k,1)[0])
    },
    // 변 하나에 새 면을 덧붙인다. 새 면의 꼭짓점 번호 하나를 돌려준다.
    extend(id,edge,aspect=16/9){
      const item=items.find(i=>i.id===id),g=asGroup(item),e=rims(item,aspect).find(e=>e.id===edge);if(!g||!e||g.faces.length>=24) return null
      remember()
      const far=Math.max(.04,Math.min(.3,e.long*.5)),push=p=>[clamp(p[0]+e.out[0]*far/aspect),clamp(p[1]+e.out[1]*far)],n=g.pts.length
      const [x,y]=e.out,side=Math.abs(x)>Math.abs(y),ring=[n,n+1,e.b,e.a],turn=side?x>0?3:1:y<0?0:2
      const face={role:side?'side':y<0?'roof':'face',at:[...ring.slice(turn),...ring.slice(0,turn)]}
      change(id,({kind,scene,...i})=>({...i,kind:'group',pts:[...g.pts,push(g.pts[e.a]),push(g.pts[e.b])],faces:[...g.faces.map(f=>({...f})),face]}))
      return n
    },
    // 놓은 꼭짓점 가까이에 다른 꼭짓점이 있으면 붙인다. 같은 묶음이면 한 점이 되어 함께 움직인다.
    stick(id,i,reach=.012,aspect=16/9){
      const item=items.find(o=>o.id===id),[x,y]=item.pts[i];let best=reach,hit=null
      for(const o of items) o.pts.forEach((p,k)=>{if(o===item&&(k===i||(o.faces||[]).some(f=>f.at.includes(i)&&f.at.includes(k)))||(o===item&&!o.faces)) return;const d=Math.hypot((p[0]-x)*aspect,p[1]-y);if(d<best){best=d;hit=[o,k,p]}})
      if(!hit) return false
      const [o,k,p]=hit
      if(o!==item) item.pts[i]=[...p]
      else change(id,q=>({...q,pts:q.pts.filter((_,n)=>n!==i),faces:q.faces.map(f=>({...f,at:f.at.map(n=>{const m=n===i?k:n;return m>i?m-1:m})}))}))
      return true
    },
    // 분위기 하나로 모든 물건의 장면을 바꾼다. 벽 전체가 꺼져 있으면 켠다.
    dress(scenes,skins){
      remember();items=items.map(({skin,...i})=>scenes[i.kind]?{...i,scene:scenes[i.kind]}:skins?{...i,skin:skins,...(i.faces&&{faces:i.faces.map(({skin,color,...f})=>f)})}:i)
      if(scenes.wall&&!items.some(i=>i.kind==='wall')) items=[...items,make('wall',[],{scene:scenes.wall})]
    },
    remove(id){remember();items=items.filter(i=>i.id!==id)},
    undo(){
      if(!history.length) return false
      items=history.pop()
      return true
    },
    // 누른 자리에 있는 물건. 나중에 찍은 것이 위다.
    at:(x,y)=>[...items].reverse().find(i=>i.pts.length&&rings(i).some(q=>within(q,x,y))),
    toJSON:()=>items,
    platforms:()=>items.filter(i=>i.kind!=='wall').flatMap(i=>tops(i).map(([a,b])=>({id:i.id,kind:i.kind,x1:a[0],y1:a[1],x2:b[0],y2:b[1]})))
  }
}

// 캐릭터에 방이 답하는 정도. 좌표는 view, 시간은 초. me는 {x,y,id:밟고 선 물건,run}이다.
export function createMood(){
  const nears=new Map(),glows=new Map(),wets=new Map();let flakes=[],dents=[],gust=0,at=null
  const ease=(map,id,on,up,down,dt)=>map.set(id,clamp((map.get(id)||0)+(on?dt/up:-dt/down)))
  return {
    get flakes(){return flakes},get gust(){return gust},get at(){return at},
    near:id=>nears.get(id)||0,glow:id=>glows.get(id)||0,wet:id=>wets.get(id)||0,
    dent:(id,x)=>dents.reduce((n,d)=>d.id===id?Math.max(n,d.k*Math.max(0,1-Math.abs(x-d.x)/.035)):n,0),
    land(item,x,power=.5){
      if(item?.kind!=='shelf') return
      const [a,b]=item.pts,y=a[1]+(b[1]-a[1])*clamp((x-a[0])/(b[0]-a[0]))
      dents=[...dents.slice(-5),{id:item.id,x,k:clamp(.45+power)}]
      const made=Array.from({length:Math.round(7+11*clamp(power))},()=>({x:x+(Math.random()-.5)*.06,y:y-.008,vx:(Math.random()-.5)*.09,vy:-.1*Math.random(),r:2.5+3.5*Math.random(),t:0}))
      flakes=[...flakes,...made].slice(-60)
    },
    step(dt,items,me){
      at=me
      for(const i of items){
        if(i.pts.length){
          const xs=i.pts.map(p=>p[0]),top=Math.min(...i.pts.map(p=>p[1])),by=me.id===i.id||(me.x>Math.min(...xs)-.03&&me.x<Math.max(...xs)+.03&&me.y>top)
          ease(nears,i.id,by,.8,1.6,dt);if(i.kind==='box') ease(glows,i.id,by,.8,3.5,dt)
        }
        if(i.kind==='window') ease(wets,i.id,me.id===i.id,.4,.9,dt)
      }
      gust=clamp(gust+(me.run&&items.some(i=>i.kind==='wall')?dt/.7:-dt/1.8))
      for(const f of flakes){f.t+=dt;f.vy=Math.min(.22,f.vy+.5*dt);f.y+=f.vy*dt;f.x+=(f.vx+.02*Math.sin(f.t*7+f.r))*dt}
      flakes=flakes.filter(f=>f.t<2.2&&f.y<1)
      for(const d of dents) d.k-=dt/9
      dents=dents.filter(d=>d.k>0)
    }
  }
}

// 0~1 네모를 네 점으로 옮기는 원근 변환
function onto([[x0,y0],[x1,y1],[x2,y2],[x3,y3]]){
  const a=x1-x2,b=x3-x2,c=y1-y2,d=y3-y2,sx=x0-x1+x2-x3,sy=y0-y1+y2-y3,det=a*d-b*c
  const g=(sx*d-b*sy)/det,h=(a*sy-sx*c)/det
  return (s,t)=>{const w=g*s+h*t+1;return [((x1-x0+g*x1)*s+(x3-x0+h*x3)*t+x0)/w,((y1-y0+g*y1)*s+(y3-y0+h*y3)*t+y0)/w]}
}
const inside=(m,x,y,w,h)=>(s,t)=>m(x+s*w,y+t*h)
function path(ctx,m,pts){
  ctx.beginPath()
  for(const p of pts) ctx.lineTo(...m(...p))
  ctx.closePath()
}
function fill(ctx,m,pts,color,alpha=1){
  ctx.globalAlpha=alpha;ctx.fillStyle=color
  path(ctx,m,pts);ctx.fill();ctx.globalAlpha=1
}
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
const round=(x,y,rx,ry=rx)=>Array.from({length:28},(_,i)=>[x+rx*Math.cos(i*Math.PI/14),y+ry*Math.sin(i*Math.PI/14)])
const noise=i=>{const s=Math.sin(i*127.1+311.7)*43758.5453;return s-Math.floor(s)}
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const mix=(a,b,t)=>`rgb(${a.map((v,i)=>Math.round(v+(b[i]-v)*t))})`
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])

function image(ctx,m,img,shape,alpha){
  const iw=img.width,ih=img.height,k=Math.min(iw/shape,ih),sw=k*shape,sh=k,ox=(iw-sw)/2,oy=(ih-sh)/2,n=8
  ctx.globalAlpha=alpha
  for(let j=0;j<n;j++) for(let i=0;i<n;i++){
    const [a,b,c,d]=rect(i/n,j/n,1/n,1/n).map(p=>m(...p)),w=sw/n,h=sh/n
    ctx.save();ctx.beginPath()
    // 이음새가 보이지 않게 조각을 조금 크게 자른다.
    const mx=(a[0]+c[0])/2,my=(a[1]+c[1])/2
    for(const [x,y] of [a,b,c,d]) ctx.lineTo(x+Math.sign(x-mx)*.6,y+Math.sign(y-my)*.6)
    ctx.clip()
    ctx.transform((b[0]-a[0])/w,(b[1]-a[1])/w,(d[0]-a[0])/h,(d[1]-a[1])/h,a[0],a[1])
    ctx.drawImage(img,ox+i*w,oy+j*h,w,h,0,0,w+1,h+1)
    ctx.restore()
  }
  ctx.globalAlpha=1
}

function sunset(ctx,m,t,shape){
  const low=.5+.5*Math.sin(t/9)
  for(let i=0;i<12;i++) fill(ctx,m,rect(0,i*.05,1,.055),mix([238,140,92],[250,196,140],i/11))
  fill(ctx,m,round(.68,.27+.05*low,.13,.13*shape),'#fff0c4')
  fill(ctx,m,[[0,.62],[.26,.4],[.46,.55],[.7,.38],[1,.6],[1,.7],[0,.7]],'#5b5478')
  for(let i=0;i<8;i++) fill(ctx,m,rect(0,.62+i*.0475,1,.0525),mix([214,122,108],[150,78,92],i/7))
  for(let i=0;i<7;i++){
    const w=.1+.13*noise(i)+.04*Math.sin(t*1.3+i*2)
    fill(ctx,m,rect(.68-w/2+.02*Math.sin(t+i),.66+i*.045,w,.013),'#fff0c4',.55+.35*Math.sin(t*1.7+i))
  }
}

const draws={
  frame(ctx,p,t,{photos=[]}){
    const w=dist(p[0],p[1]),h=dist(p[0],p[3]),e=.14*Math.min(w,h)
    const m=inside(onto(p),e/w,e/h,1-2*e/w,1-2*e/h),shape=(w-2*e)/(h-2*e)
    ctx.save();path(ctx,m,rect(0,0,1,1));ctx.clip()
    if(!photos.length) sunset(ctx,m,t,shape)
    else{
      const k=Math.floor(t/60),now=photos[k%photos.length],f=smooth(58.5,60,t%60)
      image(ctx,m,now,shape,1)
      if(f&&photos.length>1) image(ctx,m,photos[(k+1)%photos.length],shape,f)
    }
    ctx.restore()
  },
  box(ctx,p,t,{mood},{id}){
    const near=mood?.glow(id)
    const front=onto(p.slice(0,4)),side=onto([p[1],p[4],p[5],p[2]]),now=t%48
    const lift=[p[4][0]-p[1][0],p[4][1]-p[1][1]]
    if(lift[1]<-2) fill(ctx,onto([[p[0][0]+lift[0],p[0][1]+lift[1]],p[4],p[1],p[0]]),rect(0,0,1,1),'#e08d6a')
    fill(ctx,front,rect(0,0,1,1),'#c4664f');fill(ctx,side,rect(0,0,1,1),'#8c4337')
    const pane=(m,x,y,w,h,k,frame)=>{
      // 창마다 차례로 켜지고, 마지막에 하나씩 꺼진다.
      const on=mood?smooth(k*.11,k*.11+.3,near):smooth(2+k*2.6,2.5+k*2.6,now)*(1-smooth(39+k*.8,39.4+k*.8,now))
      fill(ctx,m,rect(x,y,w,h),mix([86,40,36],[255,217,140],on))
      if(on>.5&&k%3===1){const a=((now*.05+k*.37)%1.4)-.2;fill(ctx,m,round(x+w*clamp(a),y+h*.72,w*.13,h*.3),'#c98a4d',a>.12&&a<.88?.8:0)}
      fill(ctx,m,rect(x+w*.46,y,w*.08,h),frame);fill(ctx,m,rect(x,y+h*.46,w,h*.08),frame)
      fill(ctx,m,rect(x-.015,y+h,w+.03,.03),'#e08d6a')
    }
    pane(front,.12,.13,.2,.23,0,'#c4664f');pane(front,.4,.13,.2,.23,3,'#c4664f');pane(front,.68,.13,.2,.23,5,'#c4664f')
    pane(front,.42,.56,.2,.23,1,'#c4664f');pane(front,.7,.56,.2,.23,4,'#c4664f')
    fill(ctx,front,rect(.13,.56,.2,.44),'#e08d6a');fill(ctx,front,rect(.16,.6,.14,.12),mix([86,40,36],[255,217,140],mood?smooth(0,.3,near):smooth(1,1.5,now)*(1-smooth(45,45.5,now))))
    fill(ctx,front,round(.295,.79,.012),'#ffd98c')
    pane(side,.26,.15,.48,.22,2,'#8c4337');pane(side,.26,.57,.48,.22,6,'#8c4337')
  },
  shelf(ctx,[a,b],t,{mood},{id,pts}){
    const len=dist(a,b),u=[(b[0]-a[0])/len,(b[1]-a[1])/len],H=Math.min(len*.12,70)
    const grown=smooth(-6,55,t%80)*(1-smooth(76,80,t%80)),drop=(t%11)/11
    const at=(s,h)=>[a[0]+u[0]*s*len+u[1]*h,a[1]+u[1]*s*len-u[0]*h]
    const top=s=>H*grown*(.62+.2*Math.sin(s*9+1)+.13*Math.sin(s*23))*smooth(-.02,.05,s)*(1-.75*smooth(.93,1,s)*(drop<.5?0:1-smooth(.5,1,drop)))*(mood?1-.8*mood.dent(id,pts[0][0]+(pts[1][0]-pts[0][0])*s):1)
    ctx.fillStyle='#f7f3ea'
    for(let i=0;i<46;i++){
      const s=(noise(i)+.02*Math.sin(t+i)+1)%1,fall=((t*(.09+.06*noise(i+50))+noise(i+99))%1)
      const [x,y]=at(s,len*.52*(1-fall)+top(s))
      ctx.globalAlpha=.9*smooth(0,.12,fall);ctx.beginPath();ctx.arc(x,y,2+3*noise(i+7),0,7);ctx.fill()
    }
    ctx.globalAlpha=1;ctx.beginPath()
    ctx.moveTo(...at(-.004,-3))
    for(let i=0;i<=60;i++) ctx.lineTo(...at(i/60,top(i/60)))
    // 오른쪽 끝에서 눈이 처졌다가 툭 떨어진다.
    const sag=H*grown*.9*smooth(.15,.5,drop)*(drop<.5?1:0)
    ctx.quadraticCurveTo(...at(1.012,H*.3*grown),...at(1.012,-sag));ctx.lineTo(...at(.985,-sag*.6-3));ctx.closePath();ctx.fill()
    if(drop>=.5&&grown>.15){
      const f=(drop-.5)*11,[x,y]=at(1.002,0),r=H*.24*Math.min(1,grown*1.5)
      ctx.globalAlpha=1-smooth(.5,1,f);ctx.beginPath();ctx.ellipse(x,y+sag+len*.5*f*f+8,r,r*1.25,0,0,7);ctx.fill();ctx.globalAlpha=1
    }
    ctx.strokeStyle='#cfdadd';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(...at(0,-1));ctx.lineTo(...at(1,-1));ctx.stroke()
  },
  window(ctx,p,t,{mood},{id}){
    const m=onto(p.slice(4)),V=[.49,.47]
    const wall=side=>(u,v)=>{const x=side*(u*.44),y0=u*.4,y1=1-u*.4;return m(side>0?x:1+x*1.04,y0+(y1-y0)*v)}
    const L=wall(1),R=wall(-1)
    ctx.save();path(ctx,m,rect(0,0,1,1));ctx.clip()
    for(let i=0;i<8;i++) fill(ctx,m,rect(0,i*.08,1,.09),mix([20,44,66],[58,84,102],i/7))
    fill(ctx,m,[[.4,.62],[.6,.62],[1,1.02],[0,1.02]],'#46535f')
    fill(ctx,L,rect(0,0,1,1),'#6b4a43');fill(ctx,R,rect(0,0,1,1),'#7a5a46')
    const lights=[[.12,.2,0],[.12,.56,1],[.48,.24,2],[.5,.58,3],[.78,.3,4]]
    for(const [M,k] of [[L,0],[R,7]]) for(const [u,v,i] of lights){
      const on=noise(i+k)>.35||Math.sin(t/13+i*2+k)>.2
      fill(ctx,M,rect(u,v,.2,.17),on?'#ffd98c':'#33292d');fill(ctx,M,rect(u+.09,v,.02,.17),'#4a352f')
    }
    fill(ctx,L,rect(.3,.72,.14,.28),'#3a2a2a');fill(ctx,R,rect(.28,.7,.3,.05),'#c4664f')
    // 가로등과 젖은 길에 비친 빛
    const glow=.22+.03*Math.sin(t*2.1)
    fill(ctx,m,[[.605,.36],[.47,.86],[.8,.86]],'#ffd98c',glow)
    fill(ctx,m,rect(.6,.35,.012,.46),'#1c2730');fill(ctx,m,round(.606,.35,.022,.016),'#fff0c4')
    for(let i=0;i<6;i++) fill(ctx,m,rect(.56+.02*Math.sin(t*2+i*2),.83+i*.028,.1+.03*Math.sin(t*3+i),.012),'#ffd98c',.45)
    // 우산 쓴 사람이 골목 안쪽에서 걸어 나온다.
    const go=(t%36)/30
    if(go<1){
      const k=.18+go*go*1.1,x=.47-.12*go,y=.64+.42*go*go,b=Math.abs(Math.sin(t*4))*.008*k
      fill(ctx,m,[[x-.035*k,y-b],[x-.028*k,y-.2*k-b],[x+.028*k,y-.2*k-b],[x+.035*k,y-b]],'#23303a')
      fill(ctx,m,round(x,y-.21*k-b,.12*k,.075*k).filter(q=>q[1]<=y-.2*k-b),'#d9694f')
    }
    ctx.strokeStyle='#cfe3ea';ctx.lineWidth=Math.max(1,dist(p[4],p[5])/170)
    for(let i=0;i<70;i++){
      const y=((t*(1.1+.5*noise(i))+noise(i+20))%1.15)-.1,x=noise(i+60)-.02*y,l=.035+.03*noise(i+9)
      ctx.globalAlpha=.25+.45*noise(i+3);ctx.beginPath();ctx.moveTo(...m(x,y));ctx.lineTo(...m(x-.008,y+l));ctx.stroke()
    }
    for(let i=0;i<9;i++){
      const f=(t*.9+noise(i))%1,k=Math.floor(t*.9+noise(i)),x=.15+.7*noise(i+k*13),y=.84+.13*noise(i*3+k)
      ctx.globalAlpha=.6*(1-f);path(ctx,m,round(x,y,.035*f,.012*f));ctx.stroke()
    }
    ctx.globalAlpha=1;ctx.restore()
    const wet=mood?.wet(id)
    if(wet) splash(ctx,p,t,wet,mood.at.x*ctx.canvas.width)
  }
}
// 창틀에 선 캐릭터 둘레로 떨어져 튀는 빗방울
function splash(ctx,[a,b],t,wet,x){
  const line=x=>a[1]+(b[1]-a[1])*clamp((x-a[0])/(b[0]-a[0])),s=ctx.canvas.height/1080
  ctx.strokeStyle=ctx.fillStyle='#d8e9ee';ctx.lineWidth=2.4*s
  for(let i=0;i<14;i++){
    const f=(t*1.7+noise(i))%1,k=Math.floor(t*1.7+noise(i)),X=x+(noise(i*5+k*3)-.5)*190*s,y=line(X)
    if(X<a[0]||X>b[0]) continue
    if(f<.35){const h=(1-f/.35)*150*s;ctx.globalAlpha=.7*wet;ctx.beginPath();ctx.moveTo(X+h*.05,y-h-24*s);ctx.lineTo(X,y-h);ctx.stroke()}
    else{const g=(f-.35)/.65;ctx.globalAlpha=.8*wet*(1-g);for(const d of [-1,1]){ctx.beginPath();ctx.arc(X+d*g*(14+12*noise(i+k))*s,y-4*g*(1-g)*(16+18*noise(i*3+k))*s,2.6*s,0,7);ctx.fill()}}
  }
  ctx.globalAlpha=1
}


let shade
function leaf(c,x,y,r,s){
  c.save();c.translate(x,y);c.rotate(r);c.scale(s,s)
  c.beginPath();c.moveTo(0,0);c.bezierCurveTo(5,-8,18,-9,30,0);c.bezierCurveTo(18,9,5,8,0,0);c.fill();c.restore()
}
// 벽 전체 장면은 물건 앞을 비켜 간다.
function around(ctx,w,h,holes){
  for(const p of holes){ctx.beginPath();ctx.rect(0,0,w,h);ctx.moveTo(...p[0]);p.slice(1).forEach(q=>ctx.lineTo(...q));ctx.closePath();ctx.clip('evenodd')}
}
function sway(ctx,w,h,t,holes,gust=0){
  shade??=new OffscreenCanvas(960,540)
  const c=shade.getContext('2d')
  c.clearRect(0,0,960,540)
  // 창 한 짝으로 들어온 빛 네 칸. 벽을 다 덮지 않고 비스듬히 눕는다.
  const sun=c.createLinearGradient(250,60,740,470)
  sun.addColorStop(0,'#f3c58b');sun.addColorStop(1,'#c98058')
  c.fillStyle=sun;c.globalAlpha=.8
  for(const i of [0,1]) for(const j of [0,1]){
    const x=262+i*196+j*46,y=64+j*196-i*18
    c.beginPath();for(const [a,b] of [[0,0],[182,-17],[225,166],[43,183]]) c.lineTo(x+a,y+b);c.fill()
  }
  c.globalCompositeOperation='destination-out';c.globalAlpha=.8;c.lineCap='round'
  for(const [x,y,r,n,s,k] of [[236,70,.5,11,1.15,0],[700,60,2.35,10,1.1,1],[300,430,-.62,10,1.1,2],[770,440,-2.75,11,1.15,3],[500,30,1.45,8,1,4]]){
    c.save();c.translate(x,y);c.rotate(r+.05*Math.sin(t*.7+k*1.7)+.02*Math.sin(t*1.9+k)+gust*.09*Math.sin(t*6.5+k*1.3));c.scale(s,s)
    c.lineWidth=2.6;c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(n*8,-12,n*17,3);c.stroke()
    for(let i=1;i<=n;i++){
      const q=i/n,px=2*q*(1-q)*n*8+q*q*n*17,py=2*q*(1-q)*-12+q*q*3,f=.12*Math.sin(t*1.6+i*.9+k)+gust*.26*Math.sin(t*9+i*1.1+k)
      leaf(c,px,py,-.95+f,1.05-.3*q);leaf(c,px+4,py,.85+f,1-.3*q)
    }
    c.restore()
  }
  c.globalCompositeOperation='source-over';c.globalAlpha=1
  ctx.save();around(ctx,w,h,holes);ctx.imageSmoothingQuality='high'
  ctx.drawImage(shade,0,0,w,h);ctx.restore()
}

// items를 ctx에 그린다. t는 초. photos는 액자에 넣을 그림들, mood는 캐릭터에 답하는 정도.
export function draw(ctx,items,t,options={}){
  const {width:w,height:h}=ctx.canvas,px=p=>p.map(([x,y])=>[x*w,y*h])
  const first=i=>sceneOf(i)===SCENES[i.kind]?.[0],scene=(i,p,energy)=>{ctx.save();if(i.pts.length&&i.kind!=='shelf') inside(i); sceneOf(i)?.draw(ctx,p,t,{aspect:w/h,photo:options.photos?.[0]||null,energy:energy||0,hits:options.mood?.hits||[]});ctx.restore();ctx.globalAlpha=1}
  const trace=i=>{ctx.beginPath();for(const q of rings(i)) px(q).forEach((p,k)=>k?ctx.lineTo(...p):ctx.moveTo(...p))}
  const inside=i=>{trace(i);ctx.clip()}
  const wear=(id,kind,pts,look,energy)=>{const s=skins.SKINS.find(s=>s.id===id);if(!s) return;ctx.save();s.draw(ctx,kind,pts,t,{aspect:w/h,color:s.colors?.[look.color||0]||s.colors?.[0]||[],media:options.media?.(look.media)||null,text:look.text||'',energy:energy||0});ctx.restore();ctx.globalAlpha=1}
  const dressed=(i,energy)=>{
    ctx.save();if(i.pts.length&&i.kind!=='shelf') inside(i)
    if(i.kind==='group'){
      const all=facesOf(i).map(f=>({...f,pts:px(f.pts)})),rest=all.filter(f=>!f.skin)
      if(i.skin&&rest.length) wear(i.skin,'group',rest.map(({role,pts})=>({role,pts})),i,energy)
      for(const f of all) if(f.skin) wear(f.skin,'frame',f.pts,f,energy)
    }else wear(i.skin,i.kind,i.pts.length?px(i.pts):[[0,0],[w,0],[w,h],[0,h]],i,energy)
    ctx.restore()
  }
  const finish=i=>{
    if(i.edge) skins.drawEdges?.(ctx,facesOf(i).map(f=>({role:f.role,pts:px(f.pts)})),t,i.edge)
    if(i.bright&&i.pts.length){ctx.fillStyle='rgb(0 0 0/'+(1-i.bright)+')';trace(i);ctx.fill()}
  }
  const wall=items.find(i=>i.kind==='wall')
  if(wall){
    const holes=items.filter(i=>i.pts.length&&i.kind!=='shelf').flatMap(i=>i.kind==='window'&&!i.skin?[px(i.pts.slice(4))]:rings(i).map(px))
    if(wall.skin){ctx.save();around(ctx,w,h,holes);dressed(wall,options.mood?.gust);ctx.restore()}
    else if(first(wall)) sway(ctx,w,h,t,holes,options.mood?.gust)
    else{ctx.save();around(ctx,w,h,holes);scene(wall,[[0,0],[w,0],[w,h],[0,h]],options.mood?.gust);ctx.restore()}
  }
  for(const i of items){
    if(i.kind==='wall'||i.kind==='mask'||options.hide===i.id) continue
    if(i.skin||i.kind==='group') dressed(i,options.mood?.near(i.id))
    else draws[i.kind]&&first(i)?draws[i.kind](ctx,px(i.pts),t,options,i):scene(i,px(i.pts),options.mood?.near(i.id))
    finish(i)
  }
  for(const i of items) if(i.kind==='mask'){ctx.fillStyle='#000';trace(i);ctx.fill()} // 가린 곳은 무엇보다 위에서 검다
  if(!options.mood) return
  ctx.fillStyle='#f7f3ea'
  for(const f of options.mood.flakes){ctx.globalAlpha=1-smooth(1.5,2.2,f.t);ctx.beginPath();ctx.arc(f.x*w,f.y*h,f.r*h/1080,0,7);ctx.fill()}
  ctx.globalAlpha=1
}
