const fs=require('node:fs'), path=require('node:path')
const poses=['stand','walk','jump','fall','wobble','dash','rope','climb','hang','glide','crouch','greet','roll','throw','flip','burst','slam','kick','watch','watch-look','watch-snack','watch-clap']
const root=path.join(__dirname,'web','characters')
const invalid=message=>{throw new Error(message)}
function local(dir,file,max){
  const p=path.join(dir,file), stat=fs.lstatSync(p)
  if(!stat.isFile()||stat.size>max||stat.nlink!==1)invalid('파일 크기나 종류를 확인하세요.')
  return fs.readFileSync(p)
}
function packs(base=root){
  const characters=[],errors=[]
  if(!fs.existsSync(base))return {characters,errors}
  if(fs.lstatSync(base).isSymbolicLink())invalid('연결 폴더는 사용할 수 없습니다.')
  for(const entry of fs.readdirSync(base,{withFileTypes:true})){
    if(entry.isFile())continue
    const id=entry.name,dir=path.join(base,id)
    try{
      if(!entry.isDirectory()||!/^[a-zA-Z][\w-]{0,63}$/.test(id))invalid('영문 폴더 이름을 확인하세요.')
      const source=JSON.parse(local(dir,'character.json',32768).toString().replace(/^\uFEFF/,''))
      const {name,height,foot,poses:p}=source
      const options={}
      for(const key of ['hand','back','ropeColor','wingColor']){
        if(!Object.hasOwn(source,key))continue
        const value=source[key]
        if(key==='hand'||key==='back'){
          if(!Array.isArray(value)||value.length!==2||!value.every(n=>Number.isFinite(n)&&n>=0&&n<=1))
            invalid((key==='hand'?'손':'등')+' 위치('+key+')는 0~1 사이의 숫자 두 개로 적어 주세요.')
        }else if(typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value)){
          invalid((key==='ropeColor'?'줄':'날개')+' 색('+key+')은 #FFE064처럼 여섯 자리로 적어 주세요.')
        }
        options[key]=value
      }
      if(typeof name!=='string'||!name.trim()||name.length>50||!Number.isFinite(height)||height<=0||height>1)invalid('이름이나 키를 확인하세요.')
      if(!Array.isArray(foot)||foot.length!==2||foot.some(x=>!Number.isFinite(x)||x<0||x>1))invalid('발 위치를 확인하세요.')
      if(!p?.stand||Object.keys(p).some(k=>!poses.includes(k)))invalid('stand와 동작 이름을 확인하세요.')
      function png(file){
        if(typeof file!=='string'||!/^[\w-]+\.png$/.test(file))invalid('PNG 파일 이름을 확인하세요.')
        const b=local(dir,file,4*1024*1024)
        if(b.length<57||b.toString('hex',0,8)!=='89504e470d0a1a0a'||b.toString('ascii',12,16)!=='IHDR'||b.toString('hex',b.length-12)!=='0000000049454e44ae426082'||![16,20].every(i=>b.readUInt32BE(i)>0&&b.readUInt32BE(i)<=2048))invalid('손상되거나 너무 큰 PNG입니다.')
        let hasData=false
        for(let i=8;i<b.length;){
          const end=i+8+b.readUInt32BE(i)
          if(end+4>b.length||require('node:zlib').crc32(b.subarray(i+4,end))!==b.readUInt32BE(end))invalid('PNG 데이터가 손상됐습니다.')
          if(b.toString('ascii',i+4,i+8)==='IDAT')hasData=true
          i=end+4
        }
        if(!hasData)invalid('PNG에 그림이 없습니다.')
        return '/characters/'+id+'/'+file
      }
      const images={}
      for(const [k,v] of Object.entries(p)){
        if(k==='walk'&&(!Array.isArray(v)||!v.length||v.length>12))invalid('걷기 그림은 1~12장입니다.')
        try{images[k]=k==='walk'?v.map(png):png(v)}
        catch(e){invalid(k+' 동작 그림을 확인하세요. '+(e.code?'파일을 읽을 수 없습니다.':e.message))}
      }
      characters.push({name,height,foot,...options,poses:images})
    }catch(e){errors.push({id,reason:e.code?'파일을 읽을 수 없습니다.':e instanceof SyntaxError?'character.json 문법을 확인하세요.':e.message})}
  }
  return {characters,errors}
}

module.exports=()=>function servePacks(req,res){
  if(req.url!=='/api/maker/packs'||req.method!=='GET')return false
  try{
    const data=packs()
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(data))
  }catch{
    res.writeHead(500).end()
  }
  return true
}
module.exports.packs=packs

