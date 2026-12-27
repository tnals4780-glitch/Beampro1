// QR version 3-L, byte mode, one RS block, mask 0. The longest pairing URL is 51 bytes.
export function drawQR(ctx,text,x,y,size){
  const bytes=new TextEncoder().encode(text)
  if(bytes.length>53)throw RangeError('QR 주소가 너무 길어요.')
  const bits=[]
  function add(n,count){while(count--)bits.push(n>>count&1)}
  add(4,4);add(bytes.length,8)
  for(const b of bytes)add(b,8)
  add(0,4)
  for(let i=0;bits.length<440;i++)add(i%2?17:236,8)

  function mul(a,b){
    let p=0
    while(b){
      if(b&1)p^=a
      a=(a<<1)^(a&128?0x11d:0)
      b>>=1
    }
    return p
  }
  const gen=[1],rem=Array(15).fill(0)
  for(let i=0,r=1;i<15;i++,r=mul(r,2)){
    gen.push(0)
    for(let j=i+1;j;j--)gen[j]^=mul(gen[j-1],r)
  }
  for(let i=0;i<440;i+=8){
    const f=bits.slice(i,i+8).reduce((a,b)=>2*a+b,0)^rem.shift()
    rem.push(0)
    for(let j=0;j<15;j++)rem[j]^=mul(gen[j+1],f)
  }
  for(const b of rem)add(b,8)

  const m=Array.from({length:29},()=>Array(29))
  for(let i=0;i<29;i++)m[i][6]=m[6][i]=1-i%2
  for(const [cx,cy,r] of [[3,3,4],[25,3,4],[3,25,4],[22,22,2]]){
    for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){
      const d=Math.max(Math.abs(a),Math.abs(b))
      if(m[cy+b]&&cx+a>=0&&cx+a<29)m[cy+b][cx+a]=r===2?d!==1:d!==2&&d!==4
    }
  }
  for(let i=0;i<15;i++){
    const f=0x77c4>>i&1
    if(i<8)m[8][28-i]=f
    else m[i+14][8]=f
    if(i<8)m[i<6?i:i+1][8]=f
    else m[8][i===8?7:14-i]=f
  }
  m[21][8]=1
  let k=0,up=true
  for(let c=28;c>0;c-=2,up=!up){
    if(c===6)c--
    for(let i=0;i<29;i++){
      const row=up?28-i:i
      for(let j=c;j>=c-1;j--)if(m[row][j]===undefined)m[row][j]=bits[k++]^((row+j)%2===0)
    }
  }
  ctx.save()
  ctx.fillStyle='#fff';ctx.fillRect(x,y,size,size)
  ctx.fillStyle='#000'
  const edge=i=>Math.round((i+4)*size/37)
  m.forEach((row,i)=>row.forEach((v,j)=>{
    if(v)ctx.fillRect(x+edge(j),y+edge(i),edge(j+1)-edge(j),edge(i+1)-edge(i))
  }))
  ctx.restore()
}