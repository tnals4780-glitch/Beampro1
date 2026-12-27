import {hands,ready} from './hands.js'
// 확장이 있으면 창을 만들어 프로젝터로 옮겨 달라고 한다. 조이스틱만으로도 창이 뜬다.
let made=null
async function sent(){
  if(!window.screen.isExtended||!await ready) return
  if(!made||made.closed) made=window.open('beam.html','beamcontrol','popup,width=960,height=540')
  if(!made) return
  for(let i=0;i<25&&!made.closed;i++){if((await hands('beam'))?.ok) return true;await new Promise(r=>setTimeout(r,100))}
}
export async function openBeam(){
  const got=await sent()
  // 프로젝터 자리를 먼저 알아야 한 번 누른 것으로 창을 열면서 가득 채울 수 있다. 처음 한 번은 크롬이 허락을 묻는다.
  let target,wide='popup,width=960,height=540'
  if(!got&&window.getScreenDetails&&window.screen.isExtended) try{
    const details=await window.getScreenDetails();target=details.screens.find(s=>s!==details.currentScreen)
    if(target) wide=`popup,fullscreen,left=${target.availLeft},top=${target.availTop},width=${target.availWidth},height=${target.availHeight}`
  }catch{} // 허락하지 않아도 창은 연다. 그때는 창을 직접 옮긴다.
  const win=got&&made&&!made.closed?made:made=window.open('beam.html','beamcontrol',wide)
  if(!win) throw Error(navigator.userActivation?.isActive?'크롬이 창을 막았어요. 주소창 오른쪽의 창 그림을 누르고 ‘항상 허용’을 고르세요':'이 단추를 마우스로 한 번 누르면 벽에 화면이 떠요')
  for(let i=0;i<80;i++){
    await new Promise(r=>setTimeout(r,100))
    if(win.closed) break
    if(win.beam) return win
  }
  throw Error('벽에 띄울 창을 열지 못했어요. 한 번 더 누르세요')
}

export function media(video,notice,update){
  const sample=document.createElement('canvas')
  sample.width=48;sample.height=27
  const ctx=sample.getContext('2d',{willReadFrequently:true})
  let timer,url,image
  function stop(){
    clearInterval(timer)
    video.pause()
    video.srcObject?.getTracks().forEach(t=>t.stop())
    video.srcObject=null
    video.removeAttribute('src')
    video.load()
    if(url) URL.revokeObjectURL(url)
    url=image=null
    update(null)
  }
  async function start(file,audio,options={}){
    stop()
    try{
      if(file){
        url=URL.createObjectURL(file)
        if(file.type.startsWith('image/')){
          image=new Image()
          image.src=url
          await image.decode()
          update(image)
          return
        }
        video.src=url
        video.muted=false
      }else{
        const stream=options.stream||await navigator.mediaDevices.getDisplayMedia({video:true,audio,...options})
        video.srcObject=stream
        stream.getVideoTracks()[0].onended=stop
        video.muted=true
        if(!options.stream) notice(stream.getAudioTracks().length?'소리도 받습니다. 중복 재생을 막으려면 음소거를 유지하세요.':'영상만 받습니다. 소리는 원래 창에서 들으세요.')
      }
      await video.play()
      update(video)
      let black=0
      timer=setInterval(()=>{
        if(video.paused||video.readyState<2) return
        ctx.drawImage(video,0,0,48,27)
        const pixels=ctx.getImageData(0,0,48,27).data
        const lit=pixels.some((v,i)=>i%4!==3&&v>12)
        if(lit&&black>=8) notice('')
        black=lit?0:black+1
        if(black===8) notice('검은 화면이 계속됩니다. 선택한 창과 재생 상태를 확인하세요. 보호된 영상은 지원하지 않습니다.')
      },500)
    }catch(e){stop();throw e}
  }
  return {stop,start}
}

