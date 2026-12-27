// 꾸민 물건이 없는 벽에서 놀 때 놓는 종이 선반. 자리는 놀이 자리의 0~1이고, 밟는 윗선이다.
// 가운데 위는 비워 둔다. 사진 맞추기의 액자가 거기 놓이고, 줄을 타고 흔들 곳이기도 하다.
export const SHELVES=[[.08,.71,.27],[.71,.63,.91],[.15,.4,.32],[.64,.31,.8]].map(([x1,y,x2])=>[[x1,y],[x2,y]])
const TONES=[['#f1dfbd','#dcbf92','#b98d62'],['#eec9a0','#d8a77c','#aa7550'],['#e9d9b4','#cdb283','#a38257'],['#f0d2ae','#dbb088','#b27f58']]
// 두꺼운 종이를 접어 만든 선반: 윗면, 앞으로 접은 앞면, 받치는 세모 둘
export function drawShelves(c,lines,w,h){
  lines.forEach(({x1,x2,y1},i)=>{
    const [light,mid,deep]=TONES[i%4],X=x1*w,W=(x2-x1)*w,Y=y1*h,u=h/100
    const shape=(color,...p)=>{c.fillStyle=color;c.beginPath();for(let k=0;k<p.length;k+=2) c.lineTo(X+p[k],Y+p[k+1]);c.closePath();c.fill()}
    c.save();c.shadowColor='rgb(10 6 4/.6)';c.shadowBlur=1.6*u;c.shadowOffsetY=.7*u
    for(const k of [.16,.84]){const m=W*k,d=k<.5?1:-1;shape(deep,m-1.5*u*d,2*u,m+4.2*u*d,2*u,m-1.5*u*d,7.4*u)}
    // 앞면의 아래는 가위로 자른 듯 조금 비뚤다
    const cut=[];for(let k=0;k<=9;k++) cut.push(W*(1-k/9),(3.1+.28*Math.sin(k*2.3+i*1.7))*u)
    shape(mid,0,0,W,0,...cut);c.restore()
    shape(light,0,0,W,0,W-.5*u,1*u,.5*u,1*u)
    // 접은 자국과 귀퉁이의 풀칠한 종이
    c.strokeStyle=deep;c.globalAlpha=.55;c.lineWidth=.16*u;c.beginPath();c.moveTo(X+.5*u,Y+1.05*u);c.lineTo(X+W-.5*u,Y+1.05*u);c.stroke();c.globalAlpha=1
    for(const k of [.16,.84]) shape(light,W*k-1.1*u,1.5*u,W*k+1.1*u,1.4*u,W*k+1*u,2.5*u,W*k-1*u,2.6*u)
  })
}
