// 유튜브 화면에서 손이 되어 주는 크롬 확장(extension 폴더)에 부탁한다. 확장이 없거나 꺼져 있으면 null.
const ID='mmbheokmdfghjmojaeeelbgojbnfhfed'
const VERSION=1 // extension/hands.js와 같은 수
export const hands=(what,data)=>new Promise(ok=>{
 if(!globalThis.chrome?.runtime?.sendMessage)return ok(null)
 chrome.runtime.sendMessage(ID,{...data,do:what},r=>{void chrome.runtime.lastError;ok(r??null)})
})
// 확장이 있는지. 크롬이 예전 것을 기억하고 있으면 새로 읽게 한 뒤에 답한다.
export const ready=(async()=>{
 let r=await hands('ping')
 if(!r||r.version===VERSION)return !!r
 await hands('reload')
 for(let i=0;i<20&&r?.version!==VERSION;i++){await new Promise(r=>setTimeout(r,250));r=await hands('ping')}
 return !!r
})()
