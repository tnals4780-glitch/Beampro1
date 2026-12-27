export async function packs(){
  const response=await fetch('/api/maker/packs',{mode:'same-origin',cache:'no-store'})
  if(!response.ok)throw new Error('캐릭터 폴더를 읽을 수 없습니다.')
  return response.json()
}
// Only remove a flat background connected to the outside. Preserve enclosed details.
export function trim({data,width:w,height:h},remove=true){
  const n=w*h
  const matches=i=>data[i*4+3]>245&&[0,1,2].every(c=>Math.abs(data[4*i+c]-data[c])<=16)
  if(remove&&[0,w-1,n-w,n-1].every(matches)){
    const queue=new Uint32Array(n)
    let end=0
    function add(i){if(matches(i)){queue[end++]=i;data[i*4+3]=0}}
    for(let i=0;i<w;i++){add(i);add(n-1-i)}
    for(let i=0;i<n;i+=w){add(i);add(i+w-1)}
    for(let j=0;j<end;j++){
      const i=queue[j]
      if(i%w)add(i-1)
      if(i%w<w-1)add(i+1)
      if(i>=w)add(i-w)
      if(i<n-w)add(i+w)
    }
  }
  let x=w,y=h,right=-1,bottom=-1,leftFoot,lastFoot
  for(let i=0;i<n;i++)if(data[4*i+3]>24){
    const a=i%w,b=Math.floor(i/w)
    x=Math.min(x,a);y=Math.min(y,b);right=Math.max(right,a)
    if(b!==bottom)leftFoot=a
    lastFoot=a;bottom=b
  }
  if(right<0)throw new Error('그림이 비었습니다. 배경 지우기를 끄고 다시 불러오세요.')
  const width=right-x+1
  return {x,y,w:width,h:bottom-y+1,foot:[((leftFoot+lastFoot+1)/2-x)/width,1]}
}
export async function importImage(file,{remove=true,name='내 캐릭터',hand,back,ropeColor,wingColor,poses={}}={}){
  const options={}
  for(const [key,value] of Object.entries({hand,back,ropeColor,wingColor})){
    if(value===undefined)continue
    if(key==='hand'||key==='back'){
      if(!Array.isArray(value)||value.length!==2||!value.every(n=>Number.isFinite(n)&&n>=0&&n<=1))
        throw Error(key+' 위치는 0~1 사이의 숫자 두 개로 적어 주세요.')
    }else if(typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value)){
      throw Error(key+' 색은 #FFE064처럼 여섯 자리로 적어 주세요.')
    }
    options[key]=value
  }
  if(!poses||typeof poses!=='object'||Array.isArray(poses))throw Error('동작별 그림을 확인하세요.')
  for(const [key,src] of Object.entries(poses)){
    if(!['dash','rope','climb','hang','glide','crouch','greet','roll','throw','flip','burst','slam','kick','watch','watch-look','watch-snack','watch-clap'].includes(key)||typeof src!=='string'||!src.trim())
      throw Error(key+' 동작 그림을 확인하세요.')
  }
  const bad='그림을 읽지 못했습니다. 그림 파일인지, 손상되지 않았는지 확인하고 다시 골라 주세요.'
  if(!(file instanceof Blob)||!file.size||(file.type&&!file.type.startsWith('image/')))throw Error(bad)
  if(file.size>32*1024*1024)throw Error('그림 파일이 너무 큽니다. 32MB 이하로 줄여 다시 골라 주세요.')
  const image=new Image(),url=URL.createObjectURL(file)
  try{
    await new Promise((resolve,reject)=>{
      image.onload=resolve
      image.onerror=()=>reject(Error(bad))
      image.src=url
    })
  }finally{URL.revokeObjectURL(url)}
  const {naturalWidth:w0,naturalHeight:h0}=image
  if(!w0||!h0)throw Error(bad)
  if(w0*h0>4096*4096)throw Error('그림이 너무 큽니다. 가로와 세로를 각각 4096픽셀 이하로 줄여 다시 골라 주세요.')
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,1024/Math.max(w0,h0))
  canvas.width=Math.max(1,Math.round(w0*scale))
  canvas.height=Math.max(1,Math.round(h0*scale))
  const ctx=canvas.getContext('2d')
  let pixels
  try{
    ctx.drawImage(image,0,0,canvas.width,canvas.height)
    pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
  }catch{throw Error(bad)}
  const {x,y,w,h,foot}=trim(pixels,remove)
  canvas.width=w;canvas.height=h
  ctx.putImageData(pixels,-x,-y)
  return {name,height:0.125,foot,...options,poses:{stand:canvas.toDataURL('image/png'),...poses}}
}


