export const info={id:'moth',name:'나방 잡기',line:'방을 어둡게 하는 종이 나방을 모두 잡으세요.',keys:{square:'달려서 작은 나방 잡기',l1:'굴러서 작은 나방 잡기',r1:'빛을 던져 나방 눈부시게 하기',r2:'숨는 나방 잡기, 큰 나방에 줄 걸기',cross:'뛰기, 줄 건 큰 나방 끌어내리기'}}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
// 함께 나오는 묶음. 뒤로 갈수록 수가 늘고 까다로운 것이 섞인다. 큰 나방은 마지막에 혼자 나온다.
const groups=[
  ['small','small'],['small','zig'],['small','hide'],['zig','small','small'],['hide','zig'],
  ['small','hide','zig'],['zig','small','zig'],['hide','small','hide'],['zig','hide','small'],
  ['zig','zig','hide'],['hide','small','zig'],['zig','hide','zig'],['hide','zig','small'],['queen']
]
const REST=1.2 // 화면이 비면 이만큼(초) 뒤에 다음 묶음이 나온다
const EACH=9 // 못 잡고 있어도 한 마리에 이만큼 지나면 다음 묶음이 나온다

const TIRED=28 // 이만큼(초) 지나면 지쳐서 내려앉는다
const LIGHTS=3 // 벽과 바닥에 함께 붙여 둘 수 있는 빛

export function create({game,objects=[],seed=1}){
  game.state.sparkMax=LIGHTS
  let rng=seed>>>0
  const random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296)
  const homes=objects.filter(o=>o.kind!=='wall'&&o.pts?.length>=2).map(({pts:p})=>({
    x:clamp((p[0][0]+p[1][0])/2,.1,.9),y:clamp((p[0][1]+p[1][1])/2,.18,.77)
  }))
  const moths=[],paper=[]
  let index=0,time=0,next=0,empty=0,caught=0,dark=.08,glow=0,last=-20,finished=false,disposed=false
  let left=groups.flat().length
  let line=null,prevJump=false,hit=null
  const target={point:{x:0,y:0}} // 지금 줄로 낚을 수 있는 나방. 줄이 날아가는 동안에도 따라간다
  function spawn(kind){
    let home=homes[Math.floor(random()*homes.length)]||{x:.14+random()*.72,y:.38+random()*.32}
    // 숨는 나방끼리 같은 자리에 숨지 않는다
    const side=home.x<.5?.08:-.08
    while(kind==='hide'&&moths.some(m=>m.kind==='hide'&&!m.fold&&Math.abs(m.home.x-home.x)<.07&&Math.abs(m.home.y-home.y)<.12))home={x:home.x+side,y:home.y}
    const x=.12+random()*.76
    const y=.18+random()*.27
    moths.push({kind,x:kind==='hide'?home.x:x,y:kind==='hide'?home.y:y,home,phase:random()*6.28,age:0,
      hits:0,stun:0,hidden:false,hooked:false,fold:0,r:kind==='queen'?.068:.033})
  }
  function catchOne(a){
    a.fold=.001
    left--
    a.hooked=false
    caught=time
    glow=Math.min(1,glow+(time-last<10?.42:.18))
    last=time
    dark=Math.max(0,dark-.16)
  }
  function update(dt,input={}){
    if(disposed||finished||!(dt>0))return
    time+=dt
    glow=Math.max(0,glow-dt*.06)
    if(line&&(line.ttl-=dt)<=0)line=null
    const aspect=game.state.aspect||16/9,b=game.body(),[hx,hy]=game.hand()
    const bx=b.x+b.w/2,by=b.y+b.h/2
    const dist=(a,x,y)=>Math.hypot((a.x-x)*aspect,a.y-y)
    const rope=game.rope(),press=!!(input.jump||input.hop),jump=press&&!prevJump
    prevJump=press
    // 매달린 채로는 몸의 줄 대신 따로 낚는다
    const handy=input.rope&&game.state.rope&&!game.state.shot
    empty=moths.some(a=>!a.fold)?0:empty+dt
    if(index===groups.length){if(!moths.length){finished=true;return}}
    else if(!index||empty>=REST||time>=next&&index<groups.length-1){
      const group=groups[index++]
      for(const kind of group)spawn(kind)
      next=time+EACH*group.length
      if(empty)caught=time
      empty=0
    }
    let hook=null,best=Infinity,landing,near=Infinity,aimed=false
    // 지친 나방은 내 곁에 한 마리씩 떨어져 앉는다. 안내가 가리키는 가장 오래된 나방이 가장 가까이 앉고, 화면 끝에서는 안쪽 빈자리로 간다.
    const seats=new Map(),mid=clamp(bx,.06,.94)
    let n=0
    for(const a of moths)if(!a.fold&&a.age+dt>=TIRED){
      let x
      do{x=mid+(n%2?1:-1)*Math.ceil(n/2)*.13/aspect;n++}while(n<40&&(x<.06||x>.94))
      seats.set(a,clamp(x,.06,.94))
    }
    for(let i=moths.length-1;i>=0;i--){
      const a=moths[i],boss=a.kind==='queen'
      if(a.fold){
        a.fold+=dt
        a.y=Math.min(.963,a.y+dt*.48)
        a.x=clamp(a.x+Math.sin(a.fold*8)*dt*.09/aspect,.05,.95)
        if(a.fold>2.1){
          paper.push({x:a.x,y:.963,phase:a.phase,kind:a.kind})
          moths.splice(i,1)
        }
        continue
      }
      a.age+=dt
      const tired=a.age>=TIRED,t=a.age+a.phase
      a.stun=Math.max(0,a.stun-dt)
      a.hidden=a.kind==='hide'&&!tired&&a.age%6<2.1
      let tx=a.home.x+.21*Math.sin(t*.86)/aspect,ty=a.home.y+.14*Math.cos(t)
      let speed=.23
      if(a.kind==='small'){
        let nearest=Infinity
        for(const s of game.sparks){
          const d=dist(a,s.x,s.y)
          if(d<nearest){tx=s.x;ty=s.y;nearest=d}
        }
        if(nearest===Infinity){tx=a.home.x;ty=a.home.y+.025*Math.sin(t*4)}
      }else if(a.kind==='zig'){
        tx+=.19*Math.sin(4*t)/aspect
        ty+=.11*Math.cos(3*t)
        if(dist(a,bx,by)<.24)tx=a.x+(a.x<bx?-.24:.24)/aspect
        speed=.38+.012*index // 뒤로 갈수록 조금씩 빨라진다
      }else if(a.kind==='hide'){
        if(a.hidden){tx=a.home.x;ty=a.home.y+.03}
        else ty=a.home.y-.1
      }else{
        tx=.5+.29*Math.sin(t*.85);ty=.38+.16*Math.sin(t*1.5)
      }
      if(tired||a.stun){
        if(!landing){
          landing={x:bx,y:clamp(by,.82,.95)}
          if(!game.canReach(landing,{rope:true,wings:true}))landing.y=by
        }
        tx=tired?seats.get(a):landing.x;ty=landing.y
        if(boss&&a.stun&&!tired)ty=.42
        speed=a.stun?.48:.105
      }
      const margin=Math.min(.42,a.r*1.35/aspect)
      tx=clamp(tx,margin,1-margin);ty=clamp(ty,.1,1-a.r)
      const step=Math.min(1,dt*speed/Math.max(.001,dist(a,tx,ty)))
      a.x+=(tx-a.x)*step
      a.y+=tired?clamp(ty-a.y,-dt*.82,dt*.82):(ty-a.y)*step
      dark=Math.min(.58,dark+dt*(dist(a,a.home.x,a.home.y)<.1?.027:.006))
      if(a.hidden)continue
      for(let k=game.sparks.length-1;k>=0;k--){
        const s=game.sparks[k]
        if(a.stun||a.kind==='hide'||dist(a,s.x,s.y)>a.r+(tired?.16:.066))continue
        game.takeSpark(k)
        if(a.kind==='small')catchOne(a)
        else if(++a.hits>=(boss?3:1))a.stun=boss?Infinity:7
        break
      }
      if(a.fold)continue
      if(a.hooked){
        if(jump||game.state.pose==='hang')a.pulling=true
        if(a.pulling){
          a.x+=(hx-a.x)*Math.min(1,dt*5)
          a.y+=dt*.55
          if(a.y>=.89||dist(a,hx,hy)<.065)catchOne(a)
        }
        continue
      }
      const contact=dist(a,clamp(a.x,b.x,b.x+b.w),clamp(a.y,b.y,b.y+b.h))<a.r
      if(!boss&&a.kind!=='hide'&&contact&&(a.stun||a.kind==='small'&&(input.dash||input.roll||game.state.pose==='roll'))){
        catchOne(a);continue
      }
      if(a.kind!=='hide'&&!a.stun)continue
      const d=dist(a,hx,hy)
      const score=[rope,hit].some(r=>r&&dist(a,r.x,r.y)<a.r+.055)?0:d,open=d<.8||tired||Math.abs(a.x-hx)*aspect<.18
      if(open&&d<near){near=d;aimed=true;target.point.x=a.x;target.point.y=a.y}
      if(score<best&&(score===0||handy&&open)){
        best=score;hook=a
      }
    }
    if(hook){
      if(hook.kind==='queen')hook.hooked=true
      else{if(handy)line={x:hook.x,y:hook.y,ttl:.22};catchOne(hook)}
      aimed=false
    }
    hit=null
    game.state.ropeTo=aimed?target:null
  }
  // text는 노트북에, say는 벽에 잠깐 띄운다. say는 숨었다 나왔다 할 때마다 바뀌지 않게 한다.
  function hud(){
    const h=task(),a=moths.find(a=>!a.fold)
    return {...h,count:left,say:!a||finished?'':a.kind==='hide'&&!a.hooked?'R2 / E로 줄을 걸어 잡으세요':h.text,now:!!a?.hooked,stuck:time-caught>15}
  }
  function task(){
    const a=moths.find(a=>!a.fold)
    if(!a)return {text:finished?'방이 환해졌어요':'다음 나방을 찾아보세요'}
    if(a.hooked)return {text:'X / 스페이스로 매달려 끌어내리세요'}
    if(a.kind==='hide'||a.stun)return {text:a.hidden?'종이 끝이 보이면 나올 때를 기다리세요':'R2 / E로 줄을 걸어 보세요'}
    if(a.kind==='queen')return {text:'큰 나방에 빛을 세 번 맞히세요'}
    return {text:a.kind==='small'?'달려서 잡거나 R1 / R로 빛을 던져 보세요':'R1 / R로 눈부시게 한 뒤 잡으세요'}
  }
  function draw(ctx,w,h,layer){
    if(disposed)return
    ctx.save()
    if(layer==='back'){
      ctx.fillStyle='rgba(6,9,22,'+dark+')'
      ctx.fillRect(-w,-h,3*w,3*h) // 놀이 자리 밖의 벽도 함께 어두워진다
      if(glow){ctx.fillStyle='rgba(255,207,107,'+glow*.17+')';ctx.fillRect(-w,-h,3*w,3*h)}
      for(const a of paper)drawPaper(ctx,a,w,h,2.1,time)
    }else{
      const [x,y]=game.hand()
      for(const a of line?[...moths,line]:moths){
        if(a.hooked||a===line){
          ctx.strokeStyle='#ffedab';ctx.lineWidth=h*.005
          ctx.beginPath();ctx.moveTo(x*w,y*h);ctx.lineTo(a.x*w,a.y*h);ctx.stroke()
        }
        if(a!==line)drawPaper(ctx,a,w,h,a.fold,time)
      }
      if(!finished){
        ctx.font=Math.round(h*.042)+'px "Gowun Dodum"';ctx.textAlign='right'
        ctx.fillStyle='rgba(246,221,176,.85)';ctx.fillText(`남은 나방 ${left}마리`,w*.975,h*.062)
      }
    }
    ctx.restore()
  }
  return {update,draw,hud,moths,onEvent(e){if(e.type==='rope')hit=e},done:()=>finished?{title:'방이 환해졌어요',line:'종이 나방이 모두 잠들었어요.'}:null,
    dispose(){disposed=true;game.state.ropeTo=game.state.sparkMax=null;moths.length=paper.length=0}}
}

const paperColors={
  small:['#fff5c5','#ffba61','#e88642'],
  zig:['#c6ffed','#65dcd2','#3895aa'],
  hide:['#fff1d8','#d2bddf','#907cae'],
  queen:['#fff5ce','#ffb392','#e46475']
}
function drawPaper(c,a,w,h,fold,time){
  const [light,mid,deep]=paperColors[a.kind],big=a.kind==='queen'
  const size=h*(big?.068:.033),phase=time*9+a.phase
  const crease=Math.min(1,fold*2.6)
  c.save()
  c.translate(a.x*w,a.y*h)
  c.rotate(fold?.38*Math.sin(a.phase+fold*6):.15*Math.sin(phase*.44))
  c.scale(size,size)
  function shape(color,...points){
    c.beginPath()
    c.moveTo(points[0],points[1])
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    c.closePath();c.fillStyle=color;c.fill()
  }
  if(a.hidden){
    c.globalAlpha*=.72
    shape(mid,-.65,0,0,-.42,.65,0)
    shape(light,-.65,0,-.24,-.35,0,0)
    c.restore();return
  }
  if(a.stun&&!fold){
    for(let i=0;i<3;i++){
      const t=time*3+i*2.094
      c.save();c.translate(Math.cos(t)*.84,-.93+Math.sin(t)*.18)
      shape('#ffef96',0,-.16,.08,0,0,.16,-.08,0);c.restore()
    }
  }
  for(const side of [-1,1]){
    c.save()
    c.scale(side*(fold?1-.38*crease:.84+.16*Math.cos(phase)),1-.68*crease)
    shape(deep,0,.05,.94,.12,.56,.74,.14,.42)
    shape(mid,0,.04,.56,.74,.26,.3)
    shape(light,0,-.19,1.18,-.84,1.02,.14,.15,.4)
    shape(mid,0,-.19,1.18,-.84,.55,-.06)
    shape(deep,.55,-.06,1.18,-.84,1.02,.14)
    shape(light,.55,-.06,.95,-.43,1.02,.14)
    if(a.kind==='hide'||big){
      for(let i=0;i<3;i++){
        const y=.01+i*.085
        shape(deep,.26,y,.8-i*.08,y-.16,.8-i*.08,y-.125,.26,y+.035)
      }
    }
    if(a.kind==='zig')shape(deep,.22,-.07,.59,-.18,.48,.04,.78,-.04,.39,.19,.46,-.04)
    if(!fold)shape(light,0,-.32,.36,-.74,.26,-.48)
    c.restore()
  }
  if(!fold){
    shape(deep,0,-.49,.17,-.17,0,.62,-.17,-.17)
    shape(light,0,-.49,0,.62,-.17,-.17)
    if(big)for(let i=0;i<3;i++){
      const x=(i-1)*.37
      shape(i<a.hits?'#fffed3':'#99535f',x,-.85,x+.1,-.72,x,-.59,x-.1,-.72)
    }
  }
  c.restore()
}
