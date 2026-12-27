// 벽에 크게 비추는 메뉴. 노트북의 판(#panel)과 바닥 단추(#floor)를 읽어 같은 차례로 다시 그린다.
// 그래서 새 화면은 app.js에서 판만 만들면 벽에도 나온다. 글자는 3미터 떨어져 읽히게 1080줄 기준 40 아래로 줄이지 않으려 한다.
const PLATE='#122020',LAMP='#f6ddb0',INK='#33230d',TEXT='#f3e9d6',SOFT='#c9d0bd',TRIM='#a99873',DIM='#5d6a5e'
const TITLE='Orbit',BODY='"Gowun Dodum"',LIST=1320 // 목록만 있는 판의 너비. 남는 쪽으로 꾸민 벽이 보인다
const said=e=>(e?.textContent||'').replace(/\s+/g,' ').trim()
const STYLE=['fill','stroke','stroke-width','stroke-dasharray','stroke-linejoin','stroke-linecap','fill-rule','opacity']

export function createBoard(changed=()=>{}){
  const images=new Map()
  let pen,now
  // 화면의 svg를 그대로 그린다. 새 그림을 여는 동안에는 앞의 그림을 둔다.
  function picture(svg,name){
    const key=name+svg.outerHTML
    if(!images.has(key)){
      const copy=svg.cloneNode(true),from=[svg,...svg.querySelectorAll('*')],to=[copy,...copy.querySelectorAll('*')],{width:w,height:h}=svg.viewBox.baseVal,img=new Image()
      from.forEach((e,i)=>{const s=getComputedStyle(e);for(const k of STYLE) to[i].style.setProperty(k,s.getPropertyValue(k))})
      copy.setAttribute('xmlns','http://www.w3.org/2000/svg');copy.setAttribute('width',w*4);copy.setAttribute('height',h*4)
      if(images.size>80) images.clear()
      images.set(key,img);img.onload=()=>{img.ready=true;images.set(name,img);changed()}
      img.src='data:image/svg+xml,'+encodeURIComponent(copy.outerHTML)
    }
    const img=images.get(key);return img.ready?img:images.get(name)
  }
  const font=(size,face=BODY)=>{pen.font=`${Math.round(size)}px ${face}`;pen.wordSpacing=face===TITLE?`${(-.28*size).toFixed(1)}px`:'0px'}
  const wide=(t,size,face)=>{font(size,face);return pen.measureText(t).width}
  function write(t,x,y,size,color=TEXT,align='left',face){font(size,face);pen.textAlign=align;pen.textBaseline='middle';pen.fillStyle=color;pen.fillText(t,x,y)}
  function wrap(t,w,size,face){
    const out=[''];for(const word of t.split(' ')){const next=out.at(-1)?out.at(-1)+' '+word:word;if(out.at(-1)&&wide(next,size,face)>w) out.push(word);else out[out.length-1]=next}
    return out
  }
  const lines=(list,x,y,size,step,color,align,face)=>list.forEach((t,i)=>write(t,x,y+step*(i+.5),size,color,align,face))
  const lit=e=>e===now
  function chip(b,x,y,w,h,size){
    if(lit(b)){pen.fillStyle=LAMP;pen.fillRect(x,y,w,h)}else{pen.strokeStyle=TRIM;pen.lineWidth=3;pen.strokeRect(x+1.5,y+1.5,w-3,h-3)}
    write(said(b)||b.getAttribute('aria-label')||'',x+w/2,y+h/2,size,lit(b)?INK:b.disabled?DIM:TEXT,'center')
  }
  /* 판의 한 덩이. h는 높이, draw(x,y)는 그 자리에 그린다. at은 고른 것이 있는 줄이다. */
  function rows(ul,w,s){
    const list=[...ul.querySelectorAll('.row')],H=Math.round((list[0]?.querySelector('canvas')?132:112)*s),size=66*s
    return {h:list.length*H,at:list.findIndex(lit)*H,draw(x,y){list.forEach((b,i)=>{
      const top=y+i*H,on=lit(b),color=on?INK:TEXT,mid=top+H/2,art=b.querySelector('canvas'),[name,small]=b.querySelectorAll(':scope>span,:scope>small')
      if(on){pen.fillStyle=LAMP;pen.fillRect(x,top,w,H)}else if(i){pen.fillStyle=TRIM;pen.fillRect(x,top,w,2)}
      let left=x+28*s;if(art){pen.drawImage(art,left,top+6*s,(H-12*s)*art.width/art.height,H-12*s);left+=H}
      if(b.names) dial(b,x+w-28*s,mid,s,color,on)
      let room=w-56*s;const note=b.names?'':said(small)
      const label=said(name),most=b.names?room-350*s:room,fits=size*Math.min(1,most/wide(label,size,TITLE))
      write(label,left,mid,fits,color,'left',TITLE)
      room-=wide(label,fits,TITLE)+40*s
      if(note&&wide(note,46*s)<=room) write(note,x+w-28*s,mid,46*s,on?INK:SOFT,'right')
    })}}
  }
  // 좌우로 바꾸는 줄. 칸이 많으면 막대로, 적으면 말로 보인다.
  function dial(b,right,mid,s,color,on){
    const arrow=(x,d)=>{pen.strokeStyle=color;pen.lineWidth=7*s;pen.beginPath();pen.moveTo(x-d*8*s,mid-18*s);pen.lineTo(x+d*10*s,mid);pen.lineTo(x-d*8*s,mid+18*s);pen.stroke()}
    let w=330*s;if(b.names.length>3){
      if(b.value) for(let i=1;i<b.names.length;i++){pen.fillStyle=color;pen.globalAlpha=i<=b.value?1:.25;const h=(16+10*i)*s;pen.fillRect(right-w+(50+(i-1)*48)*s,mid+34*s-h,32*s,h)}
      pen.globalAlpha=1;if(!b.value) write(b.names[0],right-w/2,mid,54*s,color,'center')
    }else{const t=b.names[b.value]??b.other;w=Math.max(w,wide(t,54*s)+110*s);write(t,right-w/2,mid,54*s,color,'center')}
    if(on){if(b.value>0) arrow(right-w+12*s,-1);if(b.value<b.names.length-1) arrow(right-12*s,1)}
  }
  function checks(ul,w,s){
    const size=42*s,name=300*s,list=[...ul.children].map(li=>{
      const buttons=[...li.querySelectorAll('button')].map(b=>({b,w:wide(said(b),size)+48*s})),used=buttons.reduce((n,b)=>n+b.w+16*s,0),text=wrap(said(li.querySelector('p')),w-name-used-24*s,size)
      return {li,buttons,used,text,h:Math.max(94*s,text.length*52*s+22*s)}
    })
    let at=0,h=0;for(const l of list){if(l.buttons.some(b=>lit(b.b))) at=h;h+=l.h}
    return {h,at,draw(x,y){for(const l of list){
      pen.fillStyle=TRIM;pen.fillRect(x,y,w,2);const mid=y+l.h/2
      pen.beginPath();pen.arc(x+18*s,mid,13*s,0,7);pen.fillStyle=pen.strokeStyle=LAMP;pen.lineWidth=5*s;l.li.classList.contains('good')?pen.fill():pen.stroke()
      write(said(l.li.querySelector('b')),x+50*s,mid,52*s,LAMP,'left',TITLE);lines(l.text,x+name,mid-l.text.length*26*s,size,52*s)
      let left=x+w-l.used+16*s;for(const {b,w:W} of l.buttons){chip(b,left,mid-36*s,W,72*s,size);left+=W+16*s}
      y+=l.h
    }}}
  }
  function things(box,w,s){
    const list=[...box.children],cols=list.filter(b=>b.offsetTop===list[0].offsetTop).length,W=w/cols,down=Math.ceil(list.length/cols)
    const art=(down>1?190:380)*s,small=list.map(b=>wrap(said(b.querySelector('small')),W-30*s,40*s)),deep=Math.max(...small.map((t,i)=>said(list[i].querySelector('small'))?t.length:0)),H=art+92*s+deep*48*s+18*s
    return {h:H*down,at:Math.floor(Math.max(0,list.findIndex(lit))/cols)*H,draw(x,y){list.forEach((b,i)=>{
      const X=x+i%cols*W,Y=y+Math.floor(i/cols)*H,svg=b.querySelector('svg'),{width:a,height:c}=svg.viewBox.baseVal,k=Math.min((W-30*s)/a,(art-14*s)/c),img=picture(svg,b.dataset.id),name=said(b.querySelector('b')),size=54*s*Math.min(1,(W-40*s)/wide(name,54*s,TITLE)),wName=wide(name,size,TITLE)+28*s
      pen.globalAlpha=b.disabled?.35:1
      if(img) pen.drawImage(img,X+(W-a*k)/2,Y+art-c*k,a*k,c*k)
      if(lit(b)){pen.fillStyle=LAMP;pen.fillRect(X+(W-wName)/2,Y+art+10*s,wName,72*s)}
      write(name,X+W/2,Y+art+46*s,size,lit(b)?INK:LAMP,'center',TITLE);if(deep) lines(small[i],X+W/2,Y+art+88*s,40*s,48*s,SOFT,'center')
      pen.globalAlpha=1
    })}}
  }
  // 조작 보기: 가운데 조이스틱, 양쪽에 단추와 뜻
  function buttons(box,w,s){
    const svg=box.querySelector('svg'),side=w*.335,size=40*s,step=48*s,gap=16*s,pic=w-2*side-60*s,{width:a,height:c}=svg.viewBox.baseVal
    const cols=[...box.querySelectorAll('ul')].map(ul=>[...ul.children].map(li=>{const key=said(li.querySelector('b'));return {li,key,text:wrap(key+' '+said(li).slice(key.length).trim(),side-20*s,size)}}))
    const tall=col=>col.reduce((n,l)=>n+l.text.length*step+gap,0),h=Math.max(...cols.map(tall))
    return {h,at:0,draw(x,y){
      const img=picture(svg,'pad');if(img) pen.drawImage(img,x+side+30*s,y+(h-pic*c/a)/2,pic,pic*c/a)
      cols.forEach((col,k)=>{let top=y+(h-tall(col))/2;for(const l of col){
        const on=l.li.classList.contains('lit'),X=k?x+w-side:x,H=l.text.length*step
        if(on){pen.fillStyle=LAMP;pen.fillRect(X,top-4*s,side,H+8*s)}
        l.text.forEach((t,i)=>{const mid=top+step*(i+.5),W=wide(t,size);let left=k?X+10*s:X+side-10*s-W
          if(!i){write(l.key,left,mid,size,on?INK:LAMP);left+=wide(l.key,size);t=t.slice(l.key.length)}write(t,left,mid,size,on?INK:TEXT)})
        top+=H+gap
      }})
    }}
  }
  function keyboard(box,w,s){
    const W=w/5,step=44*s,list=[...box.children].map(r=>{let x=0;return [...r.children].map(p=>{const span=p.classList.contains('wide')?3:1,key=said(p.querySelector('b')),c={p,key,x,w:W*span-10*s,text:wrap(said(p).slice(key.length).trim(),W*span-40*s,38*s)};x+=W*span;return c})})
    const tall=list.map(r=>Math.max(...r.map(c=>c.text.length))*step+72*s)
    return {h:tall.reduce((a,b)=>a+b+10*s,0),at:0,draw(x,y){list.forEach((r,i)=>{for(const c of r){
      const on=c.p.classList.contains('lit');pen.fillStyle=on?LAMP:'#23423f';pen.fillRect(x+c.x,y,c.w,tall[i]);write(c.key,x+c.x+16*s,y+36*s,44*s,on?INK:LAMP);lines(c.text,x+c.x+16*s,y+62*s,38*s,step,on?INK:TEXT)
    }y+=tall[i]+10*s})}}
  }
  const words=(t,w,s,color=TEXT,size=46)=>{const l=wrap(t,w,size*s);return {h:l.length*60*s,at:0,draw:(x,y)=>lines(l,x,y,size*s,60*s,color)}}
  // 바닥 단추. 말 다음에 단추가 이어지고, 넘치면 다음 줄로 간다.
  function strip(floor,w,s,extra){
    const size=46*s,H=80*s,parts=[],todo=said(floor.querySelector('.todo'))
    let x=0,y=0;const lay=(W,draw)=>{if(x&&x+W>w){x=0;y+=H+14*s}parts.push({x,y,draw});x+=W+20*s}
    if(extra) lay(wide(extra,size)+48*s,(X,Y)=>{pen.fillStyle=LAMP;pen.fillRect(X,Y,wide(extra,size)+48*s,H);write(extra,X+24*s,Y+H/2,size,INK)})
    if(todo){const t=wrap(todo,w,size);lay(Math.max(...t.map(l=>wide(l,size)))+10*s,(X,Y)=>lines(t,X,Y,size,H,LAMP));y+=(t.length-1)*H}
    for(const b of floor.querySelectorAll('button,input,select')){
      if(b.tagName==='BUTTON'){const W=wide(said(b),size)+48*s;lay(W,(X,Y)=>chip(b,X,Y,W,H,size));continue}
      const label=said(b.closest('label')?.firstChild)||b.getAttribute('aria-label')||'',value=b.type==='checkbox'?(b.checked?'켬':'끔'):b.tagName==='SELECT'?b.selectedOptions[0]?.text:'',t=label+' '+value,W=wide(t,size)+48*s
      lay(W,(X,Y)=>{if(lit(b)){pen.fillStyle=LAMP;pen.fillRect(X,Y,W,H)}write(t,X+24*s,Y+H/2,size,lit(b)?INK:TEXT)})
    }
    return {h:parts.length?y+H:0,at:0,draw:(X,Y)=>parts.forEach(p=>p.draw(X+p.x,Y+p.y))}
  }
  const list=(panel,w,s,side)=>[...panel.children].flatMap(e=>{
    if(e.tagName==='H1') return {h:wrap(said(e),w-side,75*s,TITLE).length*90*s,at:0,draw:(x,y)=>lines(wrap(said(e),w-side,75*s,TITLE),x,y,75*s,90*s,LAMP,'left',TITLE)}
    if(e.matches('.rows')) return rows(e,w,s)
    if(e.matches('.checks')) return checks(e,w,s)
    if(e.matches('.things,.cuts')) return e.children.length?things(e,w,s):[]
    if(e.matches('.board')) return buttons(e,w,s)
    if(e.matches('.keyboard')) return keyboard(e,w,s)
    if(e.matches('p')) return said(e)?words(said(e),w,s,SOFT):[]
    if(e.matches('ol')) return words(said(e.querySelector('.now')),w,s)
    const art=e.querySelector('canvas'),p=[...e.querySelectorAll('p,li.now')].map(p=>words(said(p),w,s))
    return [art&&{h:380*s,at:0,draw:(x,y)=>pen.drawImage(art,x,y,380*s*art.width/art.height,380*s)},...p].filter(Boolean)
  })
  // 입힐 것 가운데 고른 것과 그 옆의 것들
  function pics(all,w,s){
    const n=Math.min(7,all.length),on=Math.max(0,all.findIndex(b=>b.getAttribute('aria-pressed')==='true')),from=Math.max(0,Math.min(all.length-n,on-3)),W=w/n,art=W-24*s
    return {h:art*.625+70*s,at:0,draw(x,y){all.slice(from,from+n).forEach((b,i)=>{
      const X=x+i*W+12*s,mine=from+i===on,name=said(b);if(mine){pen.fillStyle=LAMP;pen.fillRect(X-8*s,y-8*s,art+16*s,art*.625+78*s)}
      pen.drawImage(b.querySelector('canvas'),X,y,art,art*.625);write(name,X+art/2,y+art*.625+36*s,38*s*Math.min(1,art/wide(name,38*s)),mine?INK:TEXT,'center')
    })}}
  }
  // 판 전체. box는 벽에서 쓸 수 있는 자리(점), note는 방금 한 말, hint는 단추 안내다.
  function draw(ctx,[X,Y,W,H],{panel,floor,focus,note,hint,corner}){
    pen=ctx;now=focus
    const narrow=!panel.querySelector('.checks,.things,.cuts,.board,.keyboard'),k=Math.min(W/1840,H/1040)
    let s,w,side,body,foot,top,bottom
    for(let i=0;i<12;i++){
      s=(1.1-.04*i)*k
      w=Math.min(W,(narrow?LIST:1840)*k)-112*k
      side=corner?wide(corner,40*s)+40*s:0 // 오른쪽 위 구석의 배터리. 제목은 그만큼 비켜 쓴다
      body=list(panel,w,s,side);if(corner&&!panel.querySelector('h1')) body.unshift({h:50*s,at:0,draw(){}}) // 제목이 없으면 배터리 자리를 따로 비운다
      foot=[strip(floor,w,s),note&&words(note,w,s,LAMP),hint&&words(hint,w,s,SOFT,40)].filter(b=>b&&b.h)
      top=body.reduce((n,b)=>n+b.h+26*s,0);bottom=foot.reduce((n,b)=>n+b.h+18*s,0)
      if(top+bottom+72*k<=H) break
    }
    const tall=Math.min(H,top+bottom+72*k),room=tall-72*k-bottom,y=Y+(H-tall)/2,x=X+56*k
    ctx.save();ctx.fillStyle='rgb(0 0 0/.5)';ctx.fillRect(0,0,1920,1080);ctx.fillStyle=PLATE;ctx.fillRect(X,y,w+112*k,tall)
    // 다 들어가지 않으면 고른 줄이 보이게 밀어 올린다
    let at=0,sum=0;for(const b of body){if(b.at>0) at=sum+b.at;sum+=b.h+26*s}
    const slip=Math.max(0,Math.min(top-room,at-room*.5))
    if(corner) write(corner,x+w-side+40*s,y+81*k,40*s,SOFT)
    ctx.save();ctx.beginPath();ctx.rect(X,y+30*k,w+112*k,room+8*k);ctx.clip();let at2=y+36*k-slip;for(const b of body){b.draw(x,at2);at2+=b.h+26*s}ctx.restore()
    at2=y+tall-36*k-bottom+18*s;for(const b of foot){b.draw(x,at2);at2+=b.h+18*s}
    ctx.restore()
  }
  // 벽의 그림을 봐야 하는 화면에서는 아래쪽에 바닥 단추만 띠로 비춘다.
  function low(ctx,[X,Y,W,H],{panel,floor,focus,note,fitting,top}){
    pen=ctx;now=focus;const k=Math.min(W/1840,H/1040),inside=floor.contains(focus),label=focus&&!inside?said(focus)||focus.getAttribute('aria-label')||'':''
    const all=[...panel.querySelectorAll('.pic')],tip=said(floor.querySelector('.hint')),todo=said(floor.querySelector('.todo'))
    const parts=[note&&words(note,W-80*k,k,LAMP),all.length&&pics(all,W-80*k,k),fitting?words(todo,W-80*k,k,LAMP):strip(floor,W-80*k,k,label),tip&&words(tip,W-80*k,k,SOFT)].filter(b=>b&&b.h),h=parts.reduce((n,b)=>n+b.h+16*k,0)+32*k;let y=top?Y:Y+H-h
    ctx.save();ctx.fillStyle=PLATE;ctx.fillRect(X,y,W,h);y+=24*k;for(const b of parts){b.draw(X+40*k,y);y+=b.h+16*k}ctx.restore()
  }
  return {draw,low}
}
