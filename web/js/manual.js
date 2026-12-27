export function grid(type,projector={w:1920,h:1080}){
  const cols=type==='fold'?3:Number(type),rows=type==='fold'?2:cols
  const pos=[],ok=[]
  for(let y=0;y<rows;y++) for(let x=0;x<cols;x++){
    pos.push(x/(cols-1),y/(rows-1))
    ok.push(1)
  }
  return {version:1,projector,aspect:16/9,cols,rows,pos,ok}
}

// Apply a control grid displacement without replacing fine automatic corrections.
export function edit(map,type,index,dx,dy){
  const {cols,rows}=grid(type)
  const pos=map.pos.map((v,k)=>{
    const i=k>>1
    const x=i%map.cols/(map.cols-1)*(cols-1),y=Math.floor(i/map.cols)/(map.rows-1)*(rows-1)
    const weight=Math.max(0,1-Math.abs(x-index%cols))*Math.max(0,1-Math.abs(y-Math.floor(index/cols)))
    return Math.max(0,Math.min(1,v+weight*(k%2?dy:dx)))
  })
  function area(p,a,b,c){
    return (p[2*b]-p[2*a])*(p[2*c+1]-p[2*a+1])-(p[2*c]-p[2*a])*(p[2*b+1]-p[2*a+1])
  }
  function unsafe(a,b,c){
    if(!map.ok[a]||!map.ok[b]||!map.ok[c]) return false
    const before=area(map.pos,a,b,c),after=area(pos,a,b,c)
    return before*after<0 || (before!==0 && Math.abs(after)<1e-12)
  }
  for(let i=0;i<map.ok.length-map.cols;i++){
    if((i+1)%map.cols===0) continue
    if(unsafe(i,i+1,i+map.cols)||unsafe(i+map.cols+1,i+map.cols,i+1)) return map
  }
  return {...map,pos}
}

export function parseMap(json){
  const map=JSON.parse(json)
  const {cols,rows,pos,ok,gain,projector,version,aspect}=map
  const n=cols*rows
  const array=(a,len,test)=>Array.isArray(a)&&a.length===len&&a.every(test)
  if(version!==1||aspect!==16/9||![cols,rows,projector?.w,projector?.h].every(v=>Number.isInteger(v)&&v>=2&&v<=16384)
    ||n>3000000||!array(pos,n*2,v=>Number.isFinite(v)&&v>=0&&v<=1)
    ||!array(ok,n,v=>v===0||v===1)||!ok.includes(1)
    ||(gain!==undefined&&!array(gain,n*3,v=>Number.isFinite(v)&&v>=0&&v<=8)))
    throw Error('벽 지도 형식이나 좌표를 확인하세요.')
  return map
}
