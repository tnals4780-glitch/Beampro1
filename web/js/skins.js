// 물건 전체를 싸는 입히기. 좌표는 scenes.js와 같은 픽셀 좌표다.
// 면들을 종이 전개도처럼 한 장으로 펼쳐 놓고(unfold) 그 위의 무늬를 면마다 원근에 맞게 되감는다.
// 그래서 이웃한 면은 모서리에서 무늬가 끊기지 않는다. 무늬는 한 번 그려 그래픽 카드에 두고 쓴다.

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
const area = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - a[1] * b[0] }, 0) / 2
const TAU = Math.PI * 2

// ---------- 모양을 면으로 ----------

// 시계 방향, 위쪽 변부터 시작하는 네 점
function upright(p) {
  const q = area(p) < 0 ? [...p].reverse() : p
  const k = q.reduce((m, _, i) => q[i][1] + q[(i + 1) % 4][1] < q[m][1] + q[(m + 1) % 4][1] ? i : m, 0)
  return [...q.slice(k), ...q.slice(0, k)]
}
const convex = p => p.length === 4 && p.every((a, i) => {
  const b = p[(i + 1) % 4], c = p[(i + 2) % 4]
  return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 1
})
const bounds = p => {
  const x = p.map(a => a[0]), y = p.map(a => a[1])
  return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]
}

// 어떤 모양이든 [{role, pts}] 면 목록으로 바꾼다. drawEdges에 그대로 넣을 수 있다.
export function facesOf(kind, pts, { width = 1920, height = 1080 } = {}) {
  const p = pts
  if (kind === 'group') return p.filter(f => f?.pts?.length > 2)
  if (kind === 'wall') return [{ role: 'face', pts: [[0, 0], [width, 0], [width, height], [0, height]] }]
  if (kind === 'shelf') {
    const d = height * 0.04
    return [{ role: 'face', pts: [p[0], p[1], [p[1][0], p[1][1] + d], [p[0][0], p[0][1] + d]] }]
  }
  if (kind === 'corner') {
    const a = [p[0], p[1], p[4], p[5]], b = [p[1], p[2], p[3], p[4]], left = Math.abs(area(a)) >= Math.abs(area(b))
    return [{ role: left ? 'wall' : 'side', pts: a }, { role: left ? 'side' : 'wall', pts: b }]
  }
  if (kind === 'box') {
    const lift = [p[4][0] - p[1][0], p[4][1] - p[1][1]]
    const out = [{ role: 'wall', pts: p.slice(0, 4) }, { role: 'side', pts: [p[1], p[4], p[5], p[2]] }]
    if (lift[1] < -2) out.push({ role: 'roof', pts: [[p[0][0] + lift[0], p[0][1] + lift[1]], p[4], p[1], p[0]] })
    return out
  }
  if (kind === 'round') {
    const c = mid(mid(p[0], p[2]), mid(p[1], p[3])), u = [(p[1][0] - p[3][0]) / 2, (p[1][1] - p[3][1]) / 2], v = [(p[2][0] - p[0][0]) / 2, (p[2][1] - p[0][1]) / 2]
    const at = (a, b) => [c[0] + u[0] * a + v[0] * b, c[1] + u[1] * a + v[1] * b]
    return [{ role: 'face', round: true, quad: [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], pts: Array.from({ length: 64 }, (_, i) => at(Math.sin(i * TAU / 64), -Math.cos(i * TAU / 64))) }]
  }
  return [{ role: 'face', pts: kind === 'free' ? p : p.slice(0, 4) }]
}

// 비스듬히 보인 네모의 진짜 가로÷세로를 어림한다. 짧아 보이는 변은 그만큼 멀리 있다고 보고 깊이를 더한다.
function trueRatio(q, focal) {
  const [t, r, b, l] = q.map((a, i) => Math.max(1, dist(a, q[(i + 1) % 4])))
  const w = Math.max(1, dist(mid(q[0], q[3]), mid(q[1], q[2]))), h = Math.max(1, dist(mid(q[0], q[1]), mid(q[3], q[2])))
  const deep = (len, near, far) => { const d = Math.max(far, near - 8) / far; // 손으로 맞춘 점이 몇 픽셀 틀린 것은 원근으로 치지 않는다
    return clamp(Math.hypot(len * d, focal * (d - 1)) / near / (len * 2 / (near + far)), 1, 3) }
  return clamp(w / h * deep(w, Math.max(l, r), Math.min(l, r)) / deep(h, Math.max(t, b), Math.min(t, b)), 0.02, 60)
}

// 면마다 펼친 종이 위의 자리(uv)를 준다. 전체의 짧은 쪽을 1로 맞춘다.
export function unfold(list, focal = 2300) {
  const faces = list.filter(f => Math.abs(area(f.pts)) > 4).map(f => { // 점이 한데 겹친 면은 뺀다
    const four = f.pts.length === 4 && convex(upright(f.pts)), pts = four ? upright(f.pts) : f.pts
    const [x0, y0, x1, y1] = bounds(pts)
    return { role: f.role || 'face', round: !!f.round, four, pts, quad: f.quad || (four ? pts : [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) }
  })
  const near = (a, b) => dist(a, b) < 2.5
  const place = (f, a, b, i) => { // i번째 변이 종이의 a→b에 놓인다
    const n = f.pts.length, p = f.pts[i], q = f.pts[(i + 1) % n]
    if (f.four) {
      const r = trueRatio(f.quad, focal), d = i % 2 ? r : 1 / r, x = -(b[1] - a[1]) * d, y = (b[0] - a[0]) * d
      f.uv = []
      f.uv[i] = a; f.uv[(i + 1) % 4] = b; f.uv[(i + 2) % 4] = [b[0] + x, b[1] + y]; f.uv[(i + 3) % 4] = [a[0] + x, a[1] + y]
      f.at = f.uv
      return
    }
    // 네모가 아닌 면은 돌리고 키우기만 한다
    const dx = q[0] - p[0], dy = q[1] - p[1], L = dx * dx + dy * dy || 1, ex = b[0] - a[0], ey = b[1] - a[1]
    const c = (ex * dx + ey * dy) / L, s = (ey * dx - ex * dy) / L
    const map = ([X, Y]) => [a[0] + c * (X - p[0]) - s * (Y - p[1]), a[1] + s * (X - p[0]) + c * (Y - p[1])]
    f.uv = f.quad.map(map); f.at = f.pts.map(map)
  }
  let shift = 0
  for (const root of [...faces].sort((a, b) => (b.role === 'wall') - (a.role === 'wall') || Math.abs(area(b.pts)) - Math.abs(area(a.pts)))) {
    if (root.uv) continue
    if (root.four) { const h = Math.max(1, dist(mid(root.quad[0], root.quad[1]), mid(root.quad[2], root.quad[3]))); place(root, [shift, 0], [shift + h * trueRatio(root.quad, focal), 0], 0) }
    else { const q = root.quad, w = dist(q[0], q[1]), h = dist(q[0], q[3]); root.uv = [[shift, 0], [shift + w, 0], [shift + w, h], [shift, h]]; root.at = root.pts.map(p => [shift + p[0] - q[0][0], p[1] - q[0][1]]) }
    const queue = [root], isle = [root]
    while (queue.length) {
      const f = queue.shift()
      for (const g of faces) {
        if (g.uv || g.round) continue
        const n = g.pts.length
        for (let i = 0; i < n && !g.uv; i++) {
          const a = f.pts.findIndex(p => near(p, g.pts[i])), b = f.pts.findIndex(p => near(p, g.pts[(i + 1) % n]))
          if (a >= 0 && b >= 0 && a !== b) { place(g, f.at[a], f.at[b], i); queue.push(g); isle.push(g) }
        }
      }
    }
    const [x0, y0, x1, y1] = bounds(isle.flatMap(f => f.at)), k = 1 / Math.max(1, Math.min(x1 - x0, y1 - y0))
    for (const f of isle) { // 이어진 면끼리 한 장. 크기도 장마다 맞춘다
      const fit = p => [(p[0] - x0) * k, (p[1] - y0) * k]
      f.at = f.at.map(fit); if (f.uv.length) f.uv = f.uv.map(fit)
      f.whole = [(x1 - x0) * k, (y1 - y0) * k]; f.px = 1 / k
    }
  }
  seam(faces)
  return faces
}

// 손으로 맞춘 점은 조금씩 틀려서 이웃한 두 면의 원근이 모서리에서 다르다. 두 면이 가운데 값을 함께 쓰게 해
// 무늬가 어긋나지 않게 한다. k는 네 변(위, 오른쪽, 아래, 왼쪽)마다 고칠 만큼이고 딱 맞으면 1이다.
const SIDES = [[0, 1], [1, 2], [3, 2], [0, 3]]
function seam(faces) {
  const near = (a, b) => dist(a, b) < 2.5
  for (const f of faces) { f.w = depths(f.quad); f.k = [1, 1, 1, 1] }
  for (const f of faces) for (const g of faces) {
    if (f === g || !f.four) continue
    SIDES.forEach(([a, b], i) => {
      const own = f.w[b] / f.w[a], A = f.quad[a], B = f.quad[b]
      if (!g.four) { if (!g.round && g.pts.some(p => near(p, A)) && g.pts.some(p => near(p, B))) f.k[i] = own; return }
      for (const [c, d] of SIDES) {
        const same = near(g.quad[c], A) && near(g.quad[d], B), turned = near(g.quad[c], B) && near(g.quad[d], A)
        if (same || turned) f.k[i] = Math.sqrt(own / (same ? g.w[d] / g.w[c] : g.w[c] / g.w[d]))
      }
    })
  }
}

// 종이 위 네모를 네 점으로 옮길 때 꼭짓점마다의 깊이. 이것이 있어야 가운데가 원근대로 쏠린다.
function depths([a, b, c, d]) {
  const x1 = b[0] - c[0], x2 = d[0] - c[0], y1 = b[1] - c[1], y2 = d[1] - c[1]
  const sx = a[0] - b[0] + c[0] - d[0], sy = a[1] - b[1] + c[1] - d[1], det = x1 * y2 - x2 * y1
  if (Math.abs(det) < 1e-9) return [1, 1, 1, 1]
  const g = (sx * y2 - x2 * sy) / det, h = (x1 * sy - sx * y1) / det
  const w = [1, 1 + g, 1 + g + h, 1 + h]
  return w.every(v => v > 0.02) ? w : [1, 1, 1, 1]
}
// 종이에서 본 면 안의 0~1 자리를 화면 픽셀로. 셰이더가 하는 일의 거꾸로다.
export function onFace({ quad: q, w = depths(q), k: e = [1, 1, 1, 1] }) {
  const back = (x, k) => x / (k * (1 - x) + x)
  return (S, T) => {
    let s = S, t = T
    if (e.some(v => v !== 1)) for (let i = 0; i < 4; i++) { s = back(S, e[0] ** (1 - t) * e[2] ** t); t = back(T, e[3] ** (1 - s) * e[1] ** s) }
    const k = [(1 - s) * (1 - t) * w[0], s * (1 - t) * w[1], s * t * w[2], (1 - s) * t * w[3]], n = k[0] + k[1] + k[2] + k[3]
    return [(k[0] * q[0][0] + k[1] * q[1][0] + k[2] * q[2][0] + k[3] * q[3][0]) / n, (k[0] * q[0][1] + k[1] * q[1][1] + k[2] * q[2][1] + k[3] * q[3][1]) / n]
  }
}
// 면 위의 곧은 금. 원근을 고친 면에서는 살짝 휘므로 나눠 긋는다.
const along = (m, [a, b], [c, d], n = 8) => Array.from({ length: n + 1 }, (_, i) => m(a + (c - a) * i / n, b + (d - b) * i / n))

function trace(ctx, pts, open) {
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
  if (!open) ctx.closePath()
}

// ---------- 맞추기 모눈 ----------

// active: 지금 고른 꼭짓점 번호. 없으면 -1. 묶음(group)은 고른 점의 좌표 [x, y].
export function drawGrid(ctx, kind, pts, active) {
  const size = ctx.canvas, faces = unfold(facesOf(kind, pts, size), size.width * 1.2), k = Math.max(1, size.height / 1080)
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  for (const f of faces) {
    const m = onFace(f), W = dist(f.uv[0], f.uv[1]), H = dist(f.uv[0], f.uv[3])
    const n = L => clamp(Math.round(L * (kind === 'shelf' ? 2 : 8)), 1, 60)
    ctx.save()
    ctx.beginPath(); trace(ctx, f.pts)
    ctx.fillStyle = '#0d5a58'; ctx.fill()
    if (!f.four) ctx.clip()
    ctx.beginPath()
    for (let i = 1, c = n(W); i < c; i++) trace(ctx, along(m, [i / c, 0], [i / c, 1]), true)
    for (let i = 1, c = n(H); i < c; i++) trace(ctx, along(m, [0, i / c], [1, i / c]), true)
    ctx.strokeStyle = '#eafff6'; ctx.lineWidth = 1.8 * k; ctx.stroke()
    ctx.restore()
    ctx.beginPath(); trace(ctx, f.pts)
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4 * k; ctx.stroke()
  }
  // 잡을 꼭짓점. 고른 것은 크고 노랗게, 정확한 자리는 십자로 보인다.
  const list = kind === 'group' ? pts.flatMap(f => f.pts) : pts
  const on = Array.isArray(active) ? list.find(p => dist(p, active) < 2.5) : list[active]
  for (const p of on ? [...list.filter(p => dist(p, on) > 0.5), on] : list) {
    const [x, y] = p, r = (p === on ? 15 : 8) * k
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU)
    ctx.fillStyle = '#072624'; ctx.fill()
    ctx.strokeStyle = p === on ? '#ffd24a' : '#ffffff'; ctx.lineWidth = (p === on ? 4 : 3) * k; ctx.stroke()
    if (p !== on) continue
    ctx.beginPath()
    trace(ctx, [[x - r * 2, y], [x + r * 2, y]], true); trace(ctx, [[x, y - r * 2], [x, y + r * 2]], true)
    ctx.lineWidth = 2 * k; ctx.stroke()
  }
  ctx.restore()
}

// ---------- 그래픽 카드로 되감기 ----------

const VERTEX = `#version 300 es
layout(location=0) in vec3 at;
layout(location=1) in vec2 own;
uniform vec2 screen;
out vec2 raw;
void main(){raw=own;gl_Position=vec4((at.x/screen.x*2.-1.)*at.z,(1.-at.y/screen.y*2.)*at.z,0,at.z);}`
// uv: 펼친 종이 위 자리(짧은 쪽이 1), st: 이 면 안의 0~1, whole: 종이 전체 크기, face: 이 면의 크기
const HEAD = `#version 300 es
precision highp float;
in vec2 raw;
vec2 uv,st;
uniform mat3x2 sheet;
uniform vec4 seam;
uniform sampler2D tex;
uniform vec3 c[4];
uniform float t,energy,cells,ratio;
uniform vec2 whole,face;
uniform int role;
out vec4 o;
const float PI=3.14159265;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float ease(float x,float k){return k*x/(1.-x+k*x);}
void skin();
void main(){
  vec2 r=clamp(raw,0.,1.);
  st=vec2(ease(r.x,pow(seam.x,1.-r.y)*pow(seam.z,r.y)),ease(r.y,pow(seam.w,1.-r.x)*pow(seam.y,r.x)));
  uv=sheet[0]+sheet[1]*st.x+sheet[2]*st.y;
  skin();
}
// 종이 위로 천천히 지나가는 빛
float sheen(vec2 p){float x=fract((p.x+p.y*.55)*.42-t*.045);return smoothstep(0.,.12,x)*smoothstep(.3,.12,x);}
`
let gl = null, glCanvas = null, programs, textures, buffer
const LIMIT = 14 // 그래픽 카드에 두는 무늬 수. 넘으면 오래 안 쓴 것부터 버린다

function graphics(w, h) {
  if (gl?.isContextLost()) gl = null
  if (!gl) {
    if (typeof OffscreenCanvas === 'undefined') return null
    glCanvas = new OffscreenCanvas(w, h)
    gl = glCanvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true })
    if (!gl) return null
    programs = new Map(); textures = new Map(); buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    ;[[3, 0], [2, 12]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 20, at) })
    gl.enable(gl.SCISSOR_TEST)
  }
  if (glCanvas.width < w || glCanvas.height < h) { glCanvas.width = Math.max(w, glCanvas.width); glCanvas.height = Math.max(h, glCanvas.height) }
  return gl
}

function program(id, code) {
  let p = programs.get(id)
  if (p) return p
  const made = gl.createProgram()
  for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, HEAD + code]]) {
    const s = gl.createShader(type)
    gl.shaderSource(s, text); gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(id + ' ' + gl.getShaderInfoLog(s))
    gl.attachShader(made, s); gl.deleteShader(s)
  }
  gl.linkProgram(made)
  p = { made, at: Object.fromEntries(['screen', 'tex', 'c', 't', 'energy', 'cells', 'ratio', 'whole', 'face', 'role', 'sheet', 'seam'].map(k => [k, gl.getUniformLocation(made, k)])) }
  programs.set(id, p)
  return p
}

// key가 같으면 다시 올리지 않는다. fresh면 같은 자리에 새 그림을 덮는다(영상).
function texture(key, source, { repeat = true, fresh = false } = {}) {
  let entry = textures.get(key)
  textures.delete(key)
  if (!entry) {
    if (textures.size >= LIMIT) { const [old, e] = textures.entries().next().value; gl.deleteTexture(e.made); textures.delete(old) }
    entry = { made: gl.createTexture(), empty: true }
  }
  textures.set(key, entry)
  gl.bindTexture(gl.TEXTURE_2D, entry.made)
  if (entry.empty || fresh) {
    const image = source()
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    entry.ratio = (image.videoWidth || image.naturalWidth || image.width) / (image.videoHeight || image.naturalHeight || image.height)
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
    if (fresh) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    else {
      gl.generateMipmap(gl.TEXTURE_2D)
      const ext = gl.getExtension('EXT_texture_filter_anisotropic') // 비스듬한 먼 쪽이 뭉개지지 않게
      if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8)
    }
    entry.empty = false
  }
  return entry
}

const ROLES = { face: 0, wall: 1, side: 2, roof: 3, window: 4 }
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
const tile = (size, paint) => { const c = new OffscreenCanvas(size, size), x = c.getContext('2d'); x.scale(size / 1000, size / 1000); paint(x); return c }

// 면들을 셰이더로 칠해 ctx에 얹는다. 그래픽을 못 쓰면 단색으로라도 채운다.
function wrap(ctx, faces, look) {
  const { width: w, height: h } = ctx.canvas, g = graphics(w, h)
  const loose = faces.some(f => !f.four)
  if (!g) {
    ctx.save(); ctx.beginPath(); for (const f of faces) trace(ctx, f.pts)
    ctx.fillStyle = look.colors[0]; ctx.fill(); ctx.restore()
    return
  }
  let [x0, y0, x1, y1] = bounds(faces.flatMap(f => f.pts))
  x0 = Math.max(0, Math.floor(x0) - 1); y0 = Math.max(0, Math.floor(y0) - 1); x1 = Math.min(w, Math.ceil(x1) + 1); y1 = Math.min(h, Math.ceil(y1) + 1)
  if (x1 <= x0 || y1 <= y0) return
  const GH = glCanvas.height, p = program(look.id, look.code)
  g.viewport(0, GH - h, w, h); g.scissor(x0, GH - y1, x1 - x0, y1 - y0)
  g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT)
  g.useProgram(p.made)
  const tex = look.texture?.()
  g.uniform2f(p.at.screen, w, h); g.uniform1i(p.at.tex, 0); g.uniform3fv(p.at.c, look.colors.slice(0, 4).flatMap(rgb))
  g.uniform1f(p.at.t, look.t % 7200); g.uniform1f(p.at.energy, look.energy); g.uniform1f(p.at.cells, look.cells); g.uniform1f(p.at.ratio, tex?.ratio || 1)
  for (const f of faces) {
    const [o, a, , b] = f.uv, st = [[0, 0], [1, 0], [1, 1], [0, 1]]
    const v = [0, 1, 3, 2].flatMap(i => [...f.quad[i], f.w[i], ...st[i]])
    g.bufferData(g.ARRAY_BUFFER, new Float32Array(v), g.STREAM_DRAW)
    g.uniformMatrix3x2fv(p.at.sheet, false, [...o, a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1]]); g.uniform4fv(p.at.seam, f.k)
    g.uniform2f(p.at.whole, ...f.whole); g.uniform2f(p.at.face, dist(f.uv[0], f.uv[1]), dist(f.uv[0], f.uv[3])); g.uniform1i(p.at.role, ROLES[f.role] ?? 0)
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4)
  }
  ctx.save()
  if (loose) { ctx.beginPath(); for (const f of faces) trace(ctx, f.pts); ctx.clip() }
  ctx.drawImage(glCanvas, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0)
  ctx.restore()
}

// ---------- 무늬 그림 ----------

const shape = (x, color, pts) => { x.fillStyle = color; x.beginPath(); trace(x, pts); x.fill() }
const disc = (x, color, cx, cy, r, ry = r) => { x.fillStyle = color; x.beginPath(); x.ellipse(cx, cy, r, ry, 0, 0, TAU); x.fill() }
const star = (x, color, cx, cy, r, n = 8, inner = 0.42) => shape(x, color, Array.from({ length: n * 2 }, (_, i) => { const a = i * Math.PI / n, k = i % 2 ? r * inner : r; return [cx + k * Math.sin(a), cy - k * Math.cos(a)] }))

function pine(x, cx, base, h, color, snow, gold) {
  shape(x, '#7a4a2b', [[cx - h * 0.05, base], [cx - h * 0.05, base - h * 0.14], [cx + h * 0.05, base - h * 0.14], [cx + h * 0.05, base]])
  for (let i = 0; i < 3; i++) {
    const b = base - h * (0.12 + i * 0.25), w = h * (0.34 - i * 0.075), top = b - h * 0.36
    shape(x, color, [[cx, top], [cx + w, b], [cx + w * 0.5, b - h * 0.045], [cx, b], [cx - w * 0.5, b - h * 0.045], [cx - w, b]])
    shape(x, snow, [[cx, top], [cx + w * 0.42, top + h * 0.15], [cx + w * 0.16, top + h * 0.12], [cx, top + h * 0.17], [cx - w * 0.2, top + h * 0.11], [cx - w * 0.42, top + h * 0.15]])
  }
  star(x, gold, cx, base - h * 1.0, h * 0.09, 5, 0.45)
}
function cabin(x, cx, base, h, wall, roof, light, door) {
  const w = h * 0.52
  shape(x, wall, [[cx - w, base], [cx - w, base - h * 0.48], [cx, base - h * 0.86], [cx + w, base - h * 0.48], [cx + w, base]])
  shape(x, door, [[cx + w * 0.42, base - h * 0.7], [cx + w * 0.42, base - h * 0.98], [cx + w * 0.7, base - h * 0.98], [cx + w * 0.7, base - h * 0.5]])
  x.strokeStyle = roof; x.lineWidth = h * 0.13; x.lineJoin = x.lineCap = 'round'
  x.beginPath(); trace(x, [[cx - w * 1.12, base - h * 0.42], [cx, base - h * 0.88], [cx + w * 1.12, base - h * 0.42]], true); x.stroke()
  shape(x, door, [[cx - h * 0.09, base], [cx - h * 0.09, base - h * 0.27], [cx + h * 0.09, base - h * 0.27], [cx + h * 0.09, base]])
  for (const s of [-1, 1]) {
    const a = cx + s * w * 0.6
    shape(x, light, [[a - h * 0.09, base - h * 0.18], [a - h * 0.09, base - h * 0.37], [a + h * 0.09, base - h * 0.37], [a + h * 0.09, base - h * 0.18]])
    x.fillStyle = door; x.fillRect(a - h * 0.012, base - h * 0.37, h * 0.024, h * 0.19); x.fillRect(a - h * 0.09, base - h * 0.29, h * 0.18, h * 0.024)
  }
  disc(x, light, cx, base - h * 0.56, h * 0.065)
}
function bell(x, cx, top, h, color, dark, knot) {
  disc(x, dark, cx, top + h * 0.9, h * 0.1)
  x.fillStyle = color; x.beginPath(); x.moveTo(cx, top)
  x.bezierCurveTo(cx + h * 0.34, top, cx + h * 0.22, top + h * 0.55, cx + h * 0.44, top + h * 0.78)
  x.lineTo(cx - h * 0.44, top + h * 0.78); x.bezierCurveTo(cx - h * 0.22, top + h * 0.55, cx - h * 0.34, top, cx, top); x.fill()
  x.fillStyle = dark; x.fillRect(cx - h * 0.33, top + h * 0.58, h * 0.66, h * 0.06)
  for (const s of [-1, 1]) shape(x, knot, [[cx, top + h * 0.03], [cx + s * h * 0.3, top - h * 0.14], [cx + s * h * 0.24, top + h * 0.14]])
  disc(x, knot, cx, top + h * 0.02, h * 0.075)
}
function cane(x, cx, top, h, color, stripe) {
  const r = h * 0.17, path = () => { x.beginPath(); x.moveTo(cx + r, top + h); x.lineTo(cx + r, top + r); x.arc(cx, top + r, r, 0, -Math.PI, true); x.lineTo(cx - r, top + r * 1.7) }
  x.save(); x.lineCap = 'round'; x.strokeStyle = color; x.lineWidth = h * 0.13; path(); x.stroke()
  x.lineCap = 'butt'; x.strokeStyle = stripe; x.setLineDash([h * 0.075, h * 0.1]); path(); x.stroke(); x.restore()
}
function bauble(x, cx, from, cy, r, color, band, cap) {
  x.strokeStyle = cap; x.lineWidth = 4; x.beginPath(); trace(x, [[cx, from], [cx, cy - r]], true); x.stroke()
  disc(x, color, cx, cy, r)
  x.save(); x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.clip()
  x.fillStyle = band; x.fillRect(cx - r, cy - r * 0.3, 2 * r, r * 0.6)
  for (let i = -3; i <= 3; i++) shape(x, color, [[cx + i * r * 0.4 - r * 0.2, cy + r * 0.2], [cx + i * r * 0.4, cy - r * 0.2], [cx + i * r * 0.4 + r * 0.2, cy + r * 0.2]])
  x.restore()
  x.fillStyle = cap; x.fillRect(cx - r * 0.2, cy - r * 1.18, r * 0.4, r * 0.24)
}

// 포장지: 네 줄. 줄 사이 단색 띠(390, 550, 870, 0)를 경계로 줄마다 따로 미끄러진다.
function wrapTile(x, [red, cream, green, gold]) {
  x.fillStyle = red; x.fillRect(0, 0, 1000, 390)
  for (let i = 0; i < 22; i++) disc(x, cream, (i * 379 + 40) % 1000, 34 + (i * 97) % 190, i % 3 ? 5 : 8)
  const hill = X => 318 + 16 * Math.sin(X * TAU / 1000 * 2) + 9 * Math.sin(X * TAU / 1000 * 3 + 1)
  shape(x, cream, [...Array.from({ length: 101 }, (_, i) => [i * 10, hill(i * 10)]), [1000, 392], [0, 392]])
  for (const [X, h] of [[90, 250], [205, 165], [590, 270], [715, 180], [905, 215]]) pine(x, X, hill(X) + 12, h, green, cream, gold)
  cabin(x, 395, hill(395) + 14, 210, gold, cream, '#fff6c8', red)
  x.fillStyle = cream; x.fillRect(0, 378, 1000, 182)
  for (let i = 0; i < 20; i++) {
    shape(x, green, [[i * 50, 405], [i * 50 + 50, 405], [i * 50 + 25, 437]]); shape(x, green, [[i * 50, 538], [i * 50 + 50, 538], [i * 50 + 25, 506]])
    disc(x, i % 2 ? gold : red, i * 50 + 25, 471, 13)
  }
  x.fillStyle = green; x.fillRect(0, 560, 1000, 305)
  x.fillStyle = gold; x.fillRect(0, 566, 1000, 8)
  for (const [X, y, r, c, b] of [[95, 690, 56, red, cream], [595, 720, 62, cream, red]]) bauble(x, X, 574, y, r, c, b, gold)
  bell(x, 265, 632, 170, gold, red, cream); bell(x, 770, 612, 170, gold, red, cream)
  cane(x, 425, 610, 190, cream, red); cane(x, 930, 620, 190, cream, red)
  for (let i = 0; i < 14; i++) star(x, cream, (i * 233 + 175) % 1000, 600 + (i * 71) % 235, 9, 4, 0.3)
  x.fillStyle = cream; x.fillRect(0, 860, 1000, 140)
  for (let i = 0; i < 10; i++) {
    const X = i * 100 + 50
    if (i % 2) star(x, red, X, 936, 42, 8, 0.5), disc(x, gold, X, 936, 10)
    else shape(x, green, [[X, 896], [X + 27, 936], [X, 976], [X - 27, 936]]), shape(x, cream, [[X, 918], [X + 12, 936], [X, 954], [X - 12, 936]])
    disc(x, red, i * 100, 936, 6)
  }
}
// 줄마다 옆으로 미끄러진 자리에서 무늬를 읽는다. 별과 창문 쪽은 이따금 반짝인다.
const WRAP = `void skin(){
  vec2 p=uv*cells,q=vec2(p.x,fract(p.y));
  float row=q.y<.39?0.:q.y<.55?1.:q.y<.87?2.:3.;
  float way=mod(row,2.)<.5?1.:-1.;
  vec2 dx=dFdx(p),dy=dFdy(p);
  vec3 a=textureGrad(tex,vec2(p.x+way*t*(.012+.004*row),p.y),dx,dy).rgb;
  float gold=smoothstep(.16,.02,distance(a,c[3]));
  float wink=smoothstep(.62,.9,noise(uv*5.+vec2(t*.35,-t*.2)));
  a+=gold*wink*(.35+.5*energy)*vec3(1.,.85,.5);
  o=vec4(a*(.94+.1*sheen(uv)+.08*energy),1);
}`

const tint = (hex, k) => '#' + rgb(hex).map(v => Math.round(255 * clamp(k > 0 ? v + (1 - v) * k : v * (1 + k))).toString(16).padStart(2, '0')).join('')

// 리본 매듭. 셰이더가 두 리본이 만나는 자리에 얹는다.
function bowTile(x, [, , c]) {
  const dark = tint(c, -0.38), deep = tint(c, -0.6), light = tint(c, 0.28)
  for (const s of [-1, 1]) {
    x.save(); x.translate(500, 470); x.scale(s, 1)
    shape(x, dark, [[20, 20], [130, 10], [285, 400], [190, 365], [135, 440]])
    shape(x, c, [[10, 30], [95, 20], [235, 385], [185, 362], [135, 440]])
    x.fillStyle = c; x.beginPath(); x.moveTo(10, 0); x.bezierCurveTo(120, -260, 420, -300, 440, -120); x.bezierCurveTo(460, 60, 200, 90, 10, 20); x.fill()
    x.fillStyle = deep; x.beginPath(); x.moveTo(90, -30); x.bezierCurveTo(190, -190, 370, -200, 370, -105); x.bezierCurveTo(370, -10, 200, 20, 90, -10); x.fill()
    x.fillStyle = dark; x.beginPath(); x.moveTo(90, -14); x.bezierCurveTo(200, -60, 330, -110, 372, -100); x.bezierCurveTo(360, -10, 200, 20, 90, -10); x.fill()
    x.strokeStyle = light; x.lineWidth = 12; x.lineCap = 'round'; x.beginPath(); x.moveTo(110, -140); x.bezierCurveTo(200, -238, 330, -262, 385, -205); x.stroke()
    x.restore()
  }
  x.fillStyle = dark; x.beginPath(); x.roundRect(432, 405, 136, 132, 40); x.fill()
  x.fillStyle = c; x.beginPath(); x.roundRect(440, 405, 116, 118, 36); x.fill()
  x.strokeStyle = dark; x.lineWidth = 9; x.beginPath(); trace(x, [[478, 425], [484, 505]], true); trace(x, [[518, 425], [513, 505]], true); x.stroke()
}
const GIFT = `void skin(){
  float band=.062,far=role==3?.5:.4;
  vec2 q=(st-vec2(.5,far))*face;
  vec2 g=uv*9.;g.x+=mod(floor(g.y),2.)*.5;vec2 d=fract(g)-.5;
  float r=length(d),aa=fwidth(r)+.01;
  vec3 a=mix(c[0],c[1],smoothstep(.17+aa,.17-aa,r));
  a*=.92+.14*sheen(uv);
  float across=abs(q.x),level=abs(q.y),e=fwidth(across)+.002;
  float shade=min(smoothstep(0.,.05,across-band),smoothstep(0.,.05,level-band));
  a*=.55+.45*shade;
  for(int i=0;i<2;i++){
    float d=i==0?level:across,l=i==0?uv.x+face.x*.3:st.y*face.y;
    float w=fwidth(d)+.0015;
    float satin=.74+.34*(1.-d/band*d/band)+.5*pow(.5+.5*sin(l*5.-t*.7),14.);
    satin*=1.-.45*smoothstep(.72,.78,d/band)*smoothstep(.9,.84,d/band);
    a=mix(a,c[2]*satin,smoothstep(band+w,band-w,d));
  }
  if(role<2){
    float size=min(.62,face.x*.8);vec2 b=q/size+vec2(.5,.47);
    vec4 shadow=texture(tex,b-vec2(.012,.022)),bow=texture(tex,b);
    if(b.x>0.&&b.y>0.&&b.x<1.&&b.y<1.){a*=1.-.5*shadow.a;a=a*(1.-bow.a)+bow.rgb*(1.+.22*sin(t*.9+b.x*6.)*bow.a);}
  }
  o=vec4(a*(1.+.12*energy),1);
}`

// 뜨개: 한 코씩 V자로 떠서 무늬를 만든다.
const ROWS = 48, STITCH = 32
function knitTile(x, [base, yarn, spot]) {
  const chart = (i, j) => {
    if (j < 5) return j === 0 || j === 4 ? yarn : (i + j) % 4 === 0 || (i - j + 32) % 4 === 0 ? spot : base
    if (j >= 7 && j < 26) {
      const a = Math.abs(i - 9), b = Math.abs(j - 16), hi = Math.max(a, b), lo = Math.min(a, b)
      if ((lo === 0 && hi <= 9) || (lo === hi && hi <= 6 && hi > 1) || (hi === 7 && lo === 1) || (hi === 8 && lo === 2) || (hi === 4 && lo === 1) || (hi === 5 && lo === 2)) return yarn
      const c = Math.abs(i - 25), d = Math.abs(j - 16)
      if (c + d <= 4 && (c + d) % 2 === 0) return c + d === 0 ? spot : yarn
      if (i === 25 && (j === 9 || j === 23)) return yarn
      return base
    }
    if (j >= 28 && j < 33) return j === 28 || j === 32 ? yarn : (i + j) % 4 === 0 || (i - j + 64) % 4 === 0 ? spot : base
    if (j >= 35 && j < 46) { const k = i % 16, h = j - 35, w = [0, 1, 2, 1, 2, 3, 2, 3, 4, 0, 0][h]; if (Math.abs(k - 8) <= w) return h > 8 ? spot : yarn; if (k === 0 && h % 5 === 2) return spot }
    return base
  }
  const w = 1000 / STITCH, h = 1000 / ROWS
  x.fillStyle = tint(base, -0.55); x.fillRect(0, 0, 1000, 1000)
  x.lineCap = 'round'
  for (let j = -1; j <= ROWS; j++) for (let i = 0; i < STITCH; i++) {
    const color = chart(i, (j + ROWS) % ROWS), X = (i + 0.5) * w, Y = j * h
    for (const s of [-1, 1]) {
      const from = [X + s * w * 0.31, Y - h * 0.25], to = [X + s * w * 0.13, Y + h * 0.95]
      x.strokeStyle = tint(color, -0.3); x.lineWidth = w * 0.37; x.beginPath(); trace(x, [from, to], true); x.stroke()
      x.strokeStyle = color; x.lineWidth = w * 0.27; x.beginPath(); trace(x, [from, to], true); x.stroke()
      x.strokeStyle = tint(color, 0.22); x.lineWidth = w * 0.05; x.beginPath(); trace(x, [[from[0] - w * 0.05, from[1] + h * 0.15], [to[0] - w * 0.05, to[1] - h * 0.2]], true); x.stroke()
    }
  }
}
const KNIT = `void skin(){
  vec2 p=uv*cells;
  vec3 a=texture(tex,p).rgb;
  vec2 id=floor(p*vec2(${STITCH}.,${ROWS}.));
  float bright=smoothstep(.45,.75,dot(a,vec3(.3,.6,.1)));
  float wink=pow(.5+.5*sin(t*(.6+hash(id))+hash(id+7.)*20.),10.);
  a*=.86+.2*noise(uv*2.3+t*.09)+.12*sheen(uv);
  o=vec4(a+bright*wink*(.16+.4*energy),1);
}`

const CHECK = `
vec3 sett(float x){
  float w=fwidth(x)*.8+.0015,f=fract(x);
  vec3 a=c[0];
  a=mix(a,c[1],smoothstep(.42-w,.42+w,f)*smoothstep(.86+w,.86-w,f));
  a=mix(a,c[0],smoothstep(.61-w,.61+w,f)*smoothstep(.67+w,.67-w,f));
  a=mix(a,c[2],smoothstep(.2-w,.2+w,f)*smoothstep(.222+w,.222-w,f));
  return mix(a,c[2],smoothstep(.63-w,.63+w,f)*smoothstep(.65+w,.65-w,f));
}
void skin(){
  vec2 p=uv*cells+vec2(.18,.3),n=p*84.;
  float soft=clamp(1.4-max(fwidth(n.x),fwidth(n.y))*1.6,0.,1.);
  float twill=smoothstep(-.35,.35,sin((n.x+n.y)*PI*.5));
  vec3 a=mix(sett(p.x),sett(p.y),mix(.5,twill,soft));
  a*=mix(1.,.8+.32*abs(sin(n.x*PI))*abs(sin(n.y*PI))+.1,soft);
  // 가는 실을 따라 빛이 지나간다
  vec2 g=abs(fract(p-.211+.5)-.5);
  float run=smoothstep(.02,.0,g.x)*pow(.5+.5*sin(p.y*2.-t*.8+floor(p.x)*2.),12.)+smoothstep(.02,.0,g.y)*pow(.5+.5*sin(p.x*2.-t*.7+floor(p.y)*3.),12.);
  o=vec4(a*(.92+.14*sheen(uv))+c[2]*run*(.45+.6*energy),1);
}`

const WATER = `void skin(){
  vec2 p=uv*cells*3.1,q=p;
  float s=0.;
  for(int i=0;i<4;i++){
    float k=float(i);
    q=p+vec2(cos(t*.42-q.x+k)+sin(t*.33+q.y*1.1),sin(t*.38-q.y+k*1.3)+cos(t*.29+q.x*1.2))*.62;
    s+=pow(1.-abs(sin(q.x*1.35+k)*cos(q.y*1.35-k*.7)),7.);
  }
  s/=4.;
  float deep=.5+.5*noise(p*.35+t*.06);
  vec3 a=c[0]*(.42+.5*deep)*(1.12-.45*uv.y/whole.y);
  a+=c[1]*smoothstep(.1,.6,s)*(.95+.5*energy)+c[2]*smoothstep(.55,1.,s)*.8;
  o=vec4(a,1);
}`

// 마블링 종이: 물감 띠를 저어 놓은 결이 천천히 흐른다.
const FLOW = `void skin(){
  vec2 p=uv*cells*1.5;
  float a=noise(p*1.1+vec2(t*.05,-t*.03)),b=noise(p*1.3+vec2(-t*.04,t*.05)+7.);
  vec2 q=p+vec2(a,b)*1.7;
  float f=noise(q*1.25+t*.03)+.5*noise(q*2.6-t*.04)+.16*sin(q.y*4.+q.x*2.);
  float k=f*7.+t*.06,w=fwidth(k)*.9+.01,i=floor(k),x=fract(k);
  vec3 now=c[int(mod(i,4.))],next=c[int(mod(i+1.,4.))];
  vec3 col=mix(now,next,smoothstep(1.-w,1.,x));
  float vein=smoothstep(.09+w,.05,min(x,1.-x));
  col=mix(col,c[3]*.25,vein*.55);
  col*=.86+.22*noise(q*9.)+.1*energy;
  o=vec4(col*(.94+.12*sheen(uv)),1);
}`

function leafTile(x) {
  const leaf = (X, Y, r, s) => {
    x.save(); x.translate(X, Y); x.rotate(r); x.beginPath(); x.moveTo(0, 0)
    x.bezierCurveTo(s * 0.2, -s * 0.3, s * 0.7, -s * 0.28, s, 0); x.bezierCurveTo(s * 0.7, s * 0.28, s * 0.2, s * 0.3, 0, 0); x.fill(); x.restore()
  }
  x.fillStyle = x.strokeStyle = '#000'; x.lineCap = 'round'
  // 가지가 가장자리를 넘어도 반대쪽에서 이어지게 아홉 번 그린다
  for (const ox of [-1000, 0, 1000]) for (const oy of [-1000, 0, 1000]) {
    for (const [X, Y, r, n, s] of [[-40, 60, 0.45, 8, 190], [1010, 250, 2.55, 6, 165], [90, 640, -0.35, 5, 210], [700, 1010, -1.9, 7, 175], [420, 560, 0.9, 4, 150]]) {
      x.save(); x.translate(X + ox, Y + oy); x.rotate(r); x.lineWidth = 8
      x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(n * 24, -46, n * 50, 14); x.stroke()
      for (let i = 1; i <= n; i++) {
        const q = i / n, px = 2 * q * (1 - q) * n * 24 + q * q * n * 50, py = -2 * q * (1 - q) * 46 + q * q * 14, k = s * (1.05 - 0.45 * q) * (0.75 + 0.5 * noiseOf(i * 5 + X))
        leaf(px, py, -1.25 + 0.8 * noiseOf(i + X), k); leaf(px + 12, py, 0.45 + 0.8 * noiseOf(i * 3 + Y), k * 0.94)
      }
      x.restore()
    }
  }
}
const noiseOf = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }
const LEAVES = `void skin(){
  vec2 p=uv*cells;
  vec2 sway=vec2(sin(t*.7+p.y*2.6)+.4*sin(t*1.7+p.x*5.),cos(t*.6+p.x*2.2))*(.012+.02*energy);
  float near=textureLod(tex,p+sway,2.6).a;
  float far=textureLod(tex,mat2(.8,.6,-.6,.8)*p*.83+vec2(.37,.21)+sway.yx*.7,5.).a;
  vec3 sun=mix(c[1],c[0],smoothstep(-.2,1.1,(uv.x/whole.x+uv.y/whole.y)*.5+.25*noise(uv*1.2+t*.05)));
  float light=(1.-.9*near)*(1.-.55*far);
  o=vec4(sun*light+c[2]*.05*(1.-light),1);
}`

const MEDIA = `void skin(){
  vec2 p=uv/whole-.5;float r=whole.x/whole.y;
  p*=r>ratio?vec2(1.,ratio/r):vec2(r/ratio,1.);
  p/=1.04+.03*sin(t*.11);
  p+=vec2(.012*sin(t*.07),.012*cos(t*.09));
  o=vec4(texture(tex,p+.5).rgb*c[0]*(1.+.15*energy),1);
}`
// 사진을 아직 넣지 않았을 때 보이는 빈 엽서
function postcard(x) {
  x.fillStyle = '#e9d9b4'; x.fillRect(0, 0, 1000, 1000)
  disc(x, '#f6f0d8', 700, 330, 95)
  shape(x, '#7d9a86', [[0, 640], [250, 420], [470, 620], [640, 500], [1000, 720], [1000, 1000], [0, 1000]])
  shape(x, '#3f6b5f', [[0, 790], [330, 640], [700, 830], [1000, 740], [1000, 1000], [0, 1000]])
}
const names = new WeakMap(); let nextName = 1
function paintMedia(ctx, faces, o) {
  const m = o.media, video = !!m && 'videoWidth' in m
  const ready = m && (video ? m.readyState >= 2 && m.videoWidth : (m.naturalWidth ?? m.width) > 0 && m.complete !== false)
  const texture0 = () => {
    if (!ready) return baked('postcard', [], 512, postcard)()
    if (!names.has(m)) names.set(m, { id: nextName++ })
    const own = names.get(m), fresh = video && own.at !== m.currentTime
    own.at = video ? m.currentTime : 0
    try {
      return texture('media' + own.id, () => {
        const w = m.naturalWidth || m.width, h = m.naturalHeight || m.height, k = 2048 / Math.max(w, h)
        if (video || k >= 1) return m
        const c = new OffscreenCanvas(Math.round(w * k), Math.round(h * k)); c.getContext('2d').drawImage(m, 0, 0, c.width, c.height); return c
      }, { repeat: false, fresh: video ? fresh || !textures.has('media' + own.id) : false })
    } catch { return baked('postcard', [], 512, postcard)() } // 다른 곳에서 온 그림이라 읽을 수 없을 때
  }
  wrap(ctx, faces, { ...o, id: 'media', code: MEDIA, texture: texture0 })
}

const TEXT = `void skin(){
  float high=.36/cells,y=uv.y/high,row=floor(y);
  float way=mod(row,2.)<.5?1.:-1.;
  vec2 p=vec2(uv.x/high/ratio+way*t*.035+hash(vec2(row,3.))*.7,fract(y));
  float ink=textureGrad(tex,p,vec2(dFdx(uv.x)/high/ratio,dFdx(y)),vec2(dFdy(uv.x)/high/ratio,dFdy(y))).a;
  vec3 back=mod(row,2.)<.5?c[0]:c[1],front=mod(row,2.)<.5?c[1]:c[0];
  float gap=smoothstep(.0,.02,p.y)*smoothstep(1.,.98,p.y);
  o=vec4(mix(back,front,ink)*(.92+.14*sheen(uv)+.1*energy)*mix(.6,1.,gap),1);
}`
const FONT = '"Orbit","Gowun Dodum",sans-serif', loaded = new Set()
function paintText(ctx, faces, o) {
  const words = (o.text || '').trim().replace(/\s+/g, ' ').slice(0, 60) || '어서 오세요'
  // 글꼴이 오기 전에 그린 글씨가 남지 않게, 받은 뒤에는 새로 그린다
  if (!loaded.has(words) && typeof document !== 'undefined') document.fonts?.load('240px ' + FONT, words).then(() => loaded.add(words), () => {})
  const art = () => {
    const c = new OffscreenCanvas(64, 300), x = c.getContext('2d'), font = '216px ' + FONT
    x.font = font
    const w = x.measureText(words).width, k = Math.min(1, 3900 / (w + 190))
    c.width = Math.ceil((w + 190) * k); x.font = font; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = 9
    x.scale(k, 1); x.fillText(words, 40, 160); x.strokeText(words, 40, 160)
    disc(x, '#000', w + 118, 152, 17)
    return c
  }
  wrap(ctx, faces, { ...o, id: 'text', code: TEXT, texture: () => { const e = texture('text' + words + loaded.has(words), art); return e } })
}

// ---------- 빛나는 선 ----------

// 번짐, 색, 흰 심을 겹쳐 그은 한 줄. ink는 색이나 그라데이션.
function glow(ctx, pts, ink, width, core = true) {
  const base = ctx.globalAlpha
  ctx.beginPath(); trace(ctx, pts, true)
  ctx.strokeStyle = ink
  for (const [w, a] of [[4.6, 0.12], [2.6, 0.26], [1, 1]]) { ctx.lineCap = w > 1 ? 'butt' : 'round'; ctx.globalAlpha = base * a; ctx.lineWidth = width * w; ctx.stroke() }
  if (core) { ctx.strokeStyle = '#fffdf2'; ctx.globalAlpha = base * 0.85; ctx.lineWidth = width * 0.42; ctx.stroke() }
  ctx.globalAlpha = base
}
// 이어진 점들에서 길이 from~to(0~1)만 잘라 낸다
function part(pts, from, to) {
  const len = pts.slice(1).map((p, i) => dist(pts[i], p)), all = len.reduce((a, b) => a + b, 0), out = []
  let at = 0
  for (let i = 0; i < len.length; i++) {
    const a = clamp((from * all - at) / (len[i] || 1)), b = clamp((to * all - at) / (len[i] || 1)), put = k => out.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k])
    if (b > a) { if (!out.length) put(a); put(b) }
    at += len[i]
  }
  return out
}
// 그려지고, 머물고, 처음부터 지워지는 한 바퀴. [어디부터, 어디까지]
function cycle(t, period = 9) {
  const k = ((t / period) % 1 + 1) % 1, soft = x => { const v = clamp(x); return v * v * (3 - 2 * v) }
  return [soft((k - 0.72) / 0.28), soft(k / 0.42)]
}
const COLORS = ['#ffcf6b', '#ff7657', '#f7f0d6', '#59c9b4']

// 면의 가장자리를 빛나는 선으로 긋는다. mode: still 가만히, draw 차례로 그려짐, flow 색이 돎.
// width는 픽셀, color는 색 하나나 여러 색의 배열.
export function drawEdges(ctx, faces, t, { width = 4, color = '#fff6df', mode = 'still' } = {}) {
  const list = []
  for (const f of faces || []) {
    if (!(f?.pts?.length > 1)) continue
    f.pts.forEach((a, i) => { // 두 면이 함께 쓰는 변은 한 번만
      const b = f.pts[(i + 1) % f.pts.length], same = (p, q) => dist(p, q) < 2.5
      if (dist(a, b) > 0.5 && !list.some(e => (same(e[0], a) && same(e[1], b)) || (same(e[0], b) && same(e[1], a)))) list.push([a, b])
    })
  }
  const len = list.map(([a, b]) => dist(a, b)), all = len.reduce((a, b) => a + b, 0)
  if (!all) return
  const one = Array.isArray(color) ? color[0] : color, many = Array.isArray(color) && color.length > 1 ? color : [one, ...COLORS.filter(c => c !== one)]
  const [from, to] = mode === 'draw' ? cycle(t) : [0, 1]
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  let at = 0
  list.forEach((e, i) => {
    const pts = part(e, clamp((from * all - at) / len[i]), clamp((to * all - at) / len[i]))
    let ink = one
    if (mode === 'flow') {
      ink = ctx.createLinearGradient(...e[0], ...e[1])
      const n = 8
      for (let j = 0; j <= n; j++) ink.addColorStop(j / n, between(many, (at + len[i] * j / n) / all * many.length - t * 0.6))
    }
    if (pts.length > 1) glow(ctx, pts, ink, width)
    at += len[i]
  })
  ctx.restore()
}
function between(list, x) {
  const n = list.length, i = ((Math.floor(x) % n) + n) % n, k = x - Math.floor(x), a = rgb(list[i]), b = rgb(list[(i + 1) % n])
  return `rgb(${a.map((v, j) => Math.round(255 * (v + (b[j] - v) * k)))})`
}

// 네온: 테두리와 그 안의 겹선이 차례로 그려진다.
function paintNeon(ctx, faces, { colors, t, energy }) {
  const base = ctx.globalAlpha
  ctx.save()
  ctx.beginPath(); for (const f of faces) trace(ctx, f.pts)
  ctx.fillStyle = '#050708'; ctx.fill()
  ctx.clip()
  ctx.lineCap = ctx.lineJoin = 'round'
  const width = clamp(faces[0].px * 0.008, 2, 6) * (1 + 0.5 * energy)
  const loops = []
  faces.forEach((f, n) => {
    const m = onFace(f), W = dist(f.uv[0], f.uv[1]), H = dist(f.uv[0], f.uv[3]), short = Math.min(W, H)
    const c = f.pts.reduce((s, p) => [s[0] + p[0] / f.pts.length, s[1] + p[1] / f.pts.length], [0, 0])
    ;[0.02, 0.1, 0.18, 0.3].forEach((gap, i) => {
      const d = gap * short
      const pts = f.four
        ? [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]].flatMap(([a, b, x, y]) => along(m, [a ? 1 - d / W : d / W, b ? 1 - d / H : d / H], [x ? 1 - d / W : d / W, y ? 1 - d / H : d / H], 4))
        : [...f.pts, f.pts[0]].map(p => [c[0] + (p[0] - c[0]) * (1 - 2 * gap), c[1] + (p[1] - c[1]) * (1 - 2 * gap)])
      loops.push([pts, colors[i % 3], width * (i === 0 ? 1.2 : 0.75), n * 0.7 + i * 1.1])
    })
  })
  for (const [pts, color, w, wait] of loops) {
    // 꺼진 유리관이 희미하게 남아 있다
    ctx.globalAlpha = base * 0.16; ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); trace(ctx, pts, true); ctx.stroke()
    ctx.globalAlpha = base
    const [a, b] = cycle(t + 3.2 - wait, 11), line = part(pts, a, b)
    if (line.length > 1) glow(ctx, line, color, w)
  }
  ctx.restore()
}

// ---------- 집 꾸미기 ----------

// 바뀌지 않는 부분은 점이 그대로인 동안 한 번만 그려 둔다.
const drawn = new Map()
function still(ctx, id, faces, paint) {
  if (typeof OffscreenCanvas === 'undefined') return paint(ctx)
  let [x0, y0, x1, y1] = bounds(faces.flatMap(f => f.pts)).map(Math.round)
  x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(ctx.canvas.width, x1 + 2); y1 = Math.min(ctx.canvas.height, y1 + 2)
  if (x1 <= x0 || y1 <= y0) return
  const key = id + ctx.canvas.width + JSON.stringify(faces.map(f => [f.role, f.pts]))
  let c = drawn.get(key)
  drawn.delete(key)
  if (!c) {
    if (drawn.size >= 8) drawn.delete(drawn.keys().next().value)
    c = new OffscreenCanvas(x1 - x0, y1 - y0)
    const x = c.getContext('2d'); x.translate(-x0, -y0); paint(x)
  }
  drawn.set(key, c)
  ctx.drawImage(c, x0, y0)
}

// 면을 펼친 크기(짧은 쪽이 1쯤)로 그리는 붓. 원근은 여기서 처리한다.
function brush(ctx, f) {
  const m = onFace(f), W = dist(f.uv[0], f.uv[1]), H = dist(f.uv[0], f.uv[3]), at = (x, y) => m(x / W, y / H), base = ctx.globalAlpha
  const px = f.px || 1
  const poly = (pts, color, alpha = 1) => { ctx.globalAlpha = base * clamp(alpha); ctx.fillStyle = color; ctx.beginPath(); trace(ctx, pts.map(p => at(p[0], p[1]))); ctx.fill(); ctx.globalAlpha = base }
  return {
    W, H, at, poly, px,
    box: (x, y, w, h, color, alpha) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], color, alpha),
    oval: (x, y, rx, ry, color, alpha, n = 18) => poly(Array.from({ length: n }, (_, i) => [x + rx * Math.cos(i * TAU / n), y + ry * Math.sin(i * TAU / n)]), color, alpha),
    line: (pts, color, width, alpha = 1) => { ctx.globalAlpha = base * clamp(alpha); ctx.strokeStyle = color; ctx.lineWidth = width * px; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); trace(ctx, pts.map(p => at(p[0], p[1])), true); ctx.stroke(); ctx.globalAlpha = base }
  }
}
const inFace = (ctx, f, fn) => { ctx.save(); ctx.beginPath(); trace(ctx, f.pts); ctx.clip(); fn(brush(ctx, f)); ctx.restore() }

// 종이 위 점을 그 면의 왼쪽 위에서 잰 자리로
const flat = (f, W, H, p) => {
  const [o, a, , b] = f.uv, x = p[0] - o[0], y = p[1] - o[1]
  return [(x * (a[0] - o[0]) + y * (a[1] - o[1])) / W, (x * (b[0] - o[0]) + y * (b[1] - o[1])) / H]
}
const within = (f, W, H, [x, y]) => {
  const p = f.at.map(q => flat(f, W, H, q))
  return p.reduce((on, a, i) => { const b = p[(i + 1) % p.length]; return (a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] ? !on : on }, false)
}
// 아래에 다른 벽이 이어지지 않으면 땅에 닿은 벽이다
const grounded = (f, walls) => {
  const low = [...f.pts].sort((a, b) => b[1] - a[1]).slice(0, 2)
  return !walls.some(g => g !== f && low.every(p => g.pts.some(q => dist(p, q) < 2.5)) && mid(...bounds(g.pts).reduce((r, v, i) => (r[i >> 1].push(v), r), [[], []]))[1] > mid(low[0], low[1])[1])
}
// 벽에 창과 문을 놓을 자리. 진짜 창(window 면)이 따로 있으면 벽에는 그리지 않는다.
function openings(f, W, H, real) {
  if (real) return { windows: [], door: null }
  if (!f.four) { // 박공 벽: 비탈에 걸리지 않는 창만 두고, 하나도 없으면 가운데에 다락 창
    const o = openings({ ...f, four: true, role: 'side' }, W, H, false), windows = o.windows.filter(([x, y, w, h]) => [[x - w * 0.3, y - w * 0.3], [x + w * 1.3, y - w * 0.3], [x + w * 1.3, y + h + w * 0.3], [x - w * 0.3, y + h + w * 0.3]].every(p => within(f, W, H, p)))
    if (windows.length) return { windows, door: null }
    const u = f.at.reduce((c, p) => [c[0] + p[0] / f.at.length, c[1] + p[1] / f.at.length], [0, 0]), [cx, cy] = flat(f, W, H, u), w = Math.sqrt(Math.abs(area(f.at))) * 0.24
    return { windows: w > 0.05 ? [[cx - w / 2, cy - w * 0.4, w, w]] : [], door: null }
  }
  const cols = clamp(Math.round(W / 0.33), 1, 5), rows = clamp(Math.round(H / 0.5), 1, 5), cw = W / cols, ch = H / rows
  const w = Math.min(cw * 0.52, ch * 0.42), h = w * 1.3, windows = [], mid = f.role === 'side' ? -1 : Math.floor((cols - 1) / 2)
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (!(j === rows - 1 && i === mid)) windows.push([(i + 0.5) * cw - w / 2, (j + 0.5) * ch - h * 0.42, w, h])
  const dh = Math.min(ch * 0.74, w * 2)
  return { windows, door: mid < 0 ? null : [(mid + 0.5) * cw - dh * 0.27, H - dh, dh * 0.54, dh] }
}
const split = faces => ({ real: faces.some(f => f.role === 'window'), roofs: faces.filter(f => f.role === 'roof'), panes: faces.filter(f => f.role === 'window'), walls: faces.filter(f => f.role !== 'roof' && f.role !== 'window') })

// 창 하나: 불빛, 지나가는 그림자, 창살
function pane(b, [x, y, w, h], light, frame, on, inside) {
  b.box(x, y, w, h, '#1c1a18')
  b.box(x, y, w, h, light, on)
  b.box(x, y + h * 0.55, w, h * 0.45, tint(light, 0.35), on * 0.45)
  inside?.(x, y, w, h)
  b.box(x + w * 0.465, y, w * 0.07, h, frame); b.box(x, y + h * 0.44, w, h * 0.055, frame)
}
const frameOf = (b, [x, y, w, h], color, sill) => {
  const e = w * 0.12
  b.box(x - e, y - e, w + 2 * e, h + 2 * e, color)
  b.box(x - e * 1.7, y + h + e * 0.6, w + 3.4 * e, e * 1.5, sill)
}
// 벽 윗변을 따라 늘어진 전구 줄. [자리, 색 번호]
function garland(W, y, step = 0.14) {
  const n = Math.max(2, Math.round(W / 0.55)), out = []
  const curve = x => y + 0.055 * Math.sin(Math.PI * ((x / W * n) % 1))
  for (let i = 0; i < Math.max(4, Math.round(W / step)); i++) { const x = W * (i + 0.5) / Math.max(4, Math.round(W / step)); out.push([x, curve(x)]) }
  return { bulbs: out, wire: Array.from({ length: 41 }, (_, i) => [W * i / 40, curve(Math.min(W * i / 40, W * 0.99999))]) }
}
function shingles(b, color) {
  b.box(0, 0, b.W, b.H, color)
  const rh = 0.105, n = Math.ceil(b.H / rh)
  for (let j = 0; j < n; j++) {
    b.line([[0, (j + 1) * rh], [b.W, (j + 1) * rh]], tint(color, -0.4), 0.011)
    for (let x = (j % 2) * 0.075; x < b.W; x += 0.15) b.line([[x, j * rh], [x, (j + 1) * rh]], tint(color, -0.4), 0.007)
    for (let i = 0; i < b.W / 0.15; i++) if (noiseOf(i * 7 + j * 31) > 0.72) b.box((j % 2) * 0.075 + i * 0.15 + 0.008, j * rh + 0.01, 0.134, rh - 0.02, tint(color, 0.12))
  }
}
const drift = (W, y, a, seed, n = 60) => Array.from({ length: n + 1 }, (_, i) => { const x = W * i / n; return [x, y + a * (Math.sin(x * 7 + seed) * 0.6 + Math.sin(x * 15 + seed * 2.3) * 0.4)] })

function paintChristmas(ctx, all, { colors: [wall, trim, roof, gold], t, energy, kind }) {
  const { real, walls, roofs, panes } = split(all), snow = '#f7f6ec'
  still(ctx, 'christmas' + [wall, trim, roof], all, x => {
    for (const f of walls) inFace(x, f, b => {
      const { W, H } = b, face = f.role === 'side' ? tint(wall, -0.24) : wall, o = openings(f, W, H, real)
      b.box(0, 0, W, H, face)
      for (let y = 0.085; y < H; y += 0.085) b.line([[0, y], [W, y]], tint(face, -0.28), 0.008)
      if (f.four) for (const X of [0, W - 0.05]) b.box(X, 0, 0.05, H, tint(trim, f.role === 'side' ? -0.2 : 0))
      for (const w of o.windows) { frameOf(b, w, trim, snow); b.poly([...drift(1, 0, 0.012, w[0] * 9, 12).map(([a, c]) => [w[0] - w[2] * 0.2 + a * w[2] * 1.4, w[1] + w[3] + w[2] * 0.02 + c]), [w[0] + w[2] * 1.2, w[1] + w[3] + w[2] * 0.2], [w[0] - w[2] * 0.2, w[1] + w[3] + w[2] * 0.2]], snow) }
      if (o.door) {
        const [X, Y, w, h] = o.door
        b.box(X - w * 0.13, Y - w * 0.13, w * 1.26, h + w * 0.13, trim); b.box(X, Y, w, h, roof)
        b.box(X + w * 0.14, Y + h * 0.56, w * 0.72, h * 0.34, tint(roof, -0.3))
        for (let i = 0; i < 14; i++) b.oval(X + w / 2 + w * 0.24 * Math.cos(i * TAU / 14), Y + h * 0.29 + w * 0.24 * Math.sin(i * TAU / 14), w * 0.085, w * 0.085, i % 2 ? '#2f7a53' : '#245f43')
        for (let i = 0; i < 5; i++) b.oval(X + w / 2 + w * 0.24 * Math.cos(i * TAU / 5 + 0.4), Y + h * 0.29 + w * 0.24 * Math.sin(i * TAU / 5 + 0.4), w * 0.035, w * 0.035, '#d9402f')
        b.oval(X + w * 0.86, Y + h * 0.52, w * 0.05, w * 0.05, gold)
      }
      if (grounded(f, walls)) b.poly([...drift(W, H - 0.05, 0.022, f.role === 'side' ? 3 : 1), [W, H], [0, H]], snow)
      if (f.four) b.line(garland(W, 0.05).wire, '#1d3b2c', 0.012)
      else { // 박공 벽은 비탈을 따라 눈이 얹힌다
        x.strokeStyle = snow; x.lineWidth = 0.09 * b.px; x.lineJoin = 'round'
        f.pts.forEach((p, i) => { const q = f.pts[(i + 1) % f.pts.length]; if (q[0] - p[0] > 1) { x.beginPath(); trace(x, [p, q], true); x.stroke() } })
      }
    })
    for (const f of roofs) inFace(x, f, b => {
      shingles(b, roof)
      const deep = b.H * 0.62
      b.poly([[0, 0], [b.W, 0], ...drift(b.W, deep + 0.025, 0.06, 2).reverse()], '#b9cbd0')
      b.poly([[0, 0], [b.W, 0], ...drift(b.W, deep, 0.06, 2).reverse()], snow)
      b.poly([...drift(b.W, b.H - 0.045, 0.018, 5), [b.W, b.H], [0, b.H]], snow)
    })
    for (const f of panes) inFace(x, f, b => b.box(0, 0, b.W, b.H, trim))
  })
  const lamp = i => clamp(0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.4 + i * TAU / 3)) + energy * 0.4)
  const cozy = (i, b) => (x, y, w, h) => { // 창 안: 트리나 고양이가 앉아 있다
    if (i % 3 === 0) for (let k = 0; k < 3; k++) b.poly([[x + w * 0.27, y + h * (0.42 + k * 0.15)], [x + w * (0.1 - k * 0.02), y + h * (0.68 + k * 0.16)], [x + w * (0.44 + k * 0.02), y + h * (0.68 + k * 0.16)]], '#3d5a35')
    if (i % 3 === 1) {
      const c = x + w * 0.72, s = w * 0.17, tail = Math.sin(t * 1.5 + i) * s * 0.5
      b.oval(c, y + h - s * 0.9, s, s * 1.15, '#4a3524'); b.oval(c, y + h - s * 2.2, s * 0.68, s * 0.6, '#4a3524')
      for (const e of [-1, 1]) b.poly([[c + e * s * 0.62, y + h - s * 2.3], [c + e * s * 0.58, y + h - s * 3.15], [c + e * s * 0.08, y + h - s * 2.65]], '#4a3524')
      b.line([[c - s * 0.8, y + h - s * 0.3], [c - s * 1.5, y + h - s * 0.6], [c - s * 1.6 + tail, y + h - s * 1.5]], '#4a3524', s * 0.32)
    }
  }
  let n = 0
  for (const f of walls) inFace(ctx, f, b => {
    for (const w of openings(f, b.W, b.H, real).windows) { const i = n++; pane(b, w, '#ffc765', trim, 0.8 + 0.12 * Math.sin(t * 0.8 + i * 2) + energy * 0.1, cozy(i, b)) }
    if (f.four) garland(b.W, 0.05).bulbs.forEach(([x, y], i) => {
      const c = [gold, '#e8503a', '#58b98a'][i % 3], a = lamp(i)
      b.oval(x, y + 0.028, 0.062, 0.062, c, 0.26 * a); b.oval(x, y + 0.028, 0.02, 0.028, tint(c, 0.45 * a - 0.25)); b.box(x - 0.01, y - 0.006, 0.02, 0.014, '#1d3b2c')
    })
    for (let i = 0; i < 26 * b.W; i++) { const y = ((t * (0.045 + 0.04 * noiseOf(i)) + noiseOf(i + 40)) % 1) * b.H, r = 0.006 + 0.007 * noiseOf(i + 9); b.oval(noiseOf(i + 80) * b.W + 0.03 * Math.sin(t * 0.8 + i), y, r, r, snow, 0.85, 7) }
  })
  for (const f of roofs) inFace(ctx, f, b => {
    for (let i = 0; i < 12; i++) { const a = Math.max(0, Math.sin(t * 1.1 + i * 2.1)) ** 6, x = noiseOf(i + 3) * b.W, y = noiseOf(i + 17) * b.H * 0.55, r = 0.035 * a; if (r > 0.004) b.poly([[x, y - r], [x + r * 0.2, y - r * 0.2], [x + r, y], [x + r * 0.2, y + r * 0.2], [x, y + r], [x - r * 0.2, y + r * 0.2], [x - r, y], [x - r * 0.2, y - r * 0.2]], gold) }
  })
  panes.forEach((f, i) => inFace(ctx, f, b => pane(b, [b.W * 0.07, b.H * 0.07, b.W * 0.86, b.H * 0.86], '#ffc765', trim, 0.82 + 0.12 * Math.sin(t * 0.8 + i * 2), cozy(i, b))))
}

function web(b, x, y, r, sx, sy, color) {
  const spokes = Array.from({ length: 6 }, (_, i) => { const a = i / 5 * Math.PI / 2; return [Math.cos(a) * sx, Math.sin(a) * sy] })
  for (const [u, v] of spokes) b.line([[x, y], [x + u * r, y + v * r]], color, 0.0055, 0.9)
  for (let k = 1; k <= 4; k++) for (let i = 0; i < 5; i++) {
    const d = r * k / 4.4, [a, c] = [spokes[i], spokes[i + 1]], m = [(a[0] + c[0]) * 0.43, (a[1] + c[1]) * 0.43]
    b.line([[x + a[0] * d, y + a[1] * d], [x + m[0] * d, y + m[1] * d], [x + c[0] * d, y + c[1] * d]], color, 0.0045, 0.8)
  }
}
function ghost(b, x, y, s, t, color, eye) {
  const hem = Array.from({ length: 13 }, (_, i) => [x + s * (0.5 - i / 12), y + s * (0.62 + 0.09 * Math.sin(i * 1.6 + t * 3))])
  b.poly([...Array.from({ length: 13 }, (_, i) => [x - s * 0.42 * Math.cos(i * Math.PI / 12), y - s * 0.12 - s * 0.46 * Math.sin(i * Math.PI / 12)]), ...hem], color)
  for (const e of [-1, 1]) { b.oval(x + e * s * 0.15, y - s * 0.16, s * 0.065, s * 0.1, eye); b.oval(x + e * s * 0.46, y + s * (0.12 + 0.05 * Math.sin(t * 2.4 + e)), s * 0.12, s * 0.09, color) }
  b.oval(x, y + s * 0.05, s * 0.05, s * 0.075, eye)
}
function pumpkin(b, x, y, r, skin, light) {
  b.box(x - r * 0.1, y - r * 1.12, r * 0.2, r * 0.4, '#5d7a3c')
  for (const [d, k] of [[-0.62, -0.28], [0.62, -0.28], [-0.32, -0.12], [0.32, -0.12], [0, 0]]) b.oval(x + d * r, y, r * 0.52, r * 0.82, tint(skin, k))
  if (!light) return
  for (const e of [-1, 1]) b.poly([[x + e * r * 0.58, y - r * 0.08], [x + e * r * 0.14, y - r * 0.08], [x + e * r * 0.4, y - r * 0.48]], light)
  b.poly([[x - r * 0.68, y + r * 0.12], [x - r * 0.4, y + r * 0.22], [x - r * 0.28, y + r * 0.12], [x - r * 0.12, y + r * 0.26], [x + r * 0.12, y + r * 0.26], [x + r * 0.28, y + r * 0.12], [x + r * 0.4, y + r * 0.22], [x + r * 0.68, y + r * 0.12], [x + r * 0.34, y + r * 0.52], [x + r * 0.1, y + r * 0.44], [x - r * 0.08, y + r * 0.56], [x - r * 0.36, y + r * 0.5]], light)
}
// 번개: 11초에 한 번, 두 번 번쩍인다. 눈이 부시지 않게 짧고 드물게 둔다.
const bolt = t => { const k = ((t % 11) + 11) % 11; return Math.max(0, 1 - Math.abs(k - 0.12) / 0.12, k > 0.45 ? 1 - (k - 0.45) / 0.7 : 0) * (k < 1.2 ? 1 : 0) }

function paintHalloween(ctx, all, { colors: [wall, fire, roof, pale], t, energy }) {
  const { real, walls, roofs, panes } = split(all), flash = Math.max(bolt(t), 0)
  still(ctx, 'halloween' + [wall, fire, roof, pale], all, x => {
    for (const f of walls) inFace(x, f, b => {
      const { W, H } = b, face = f.role === 'side' ? tint(wall, -0.3) : wall, o = openings(f, W, H, real)
      b.box(0, 0, W, H, face)
      for (let i = 0, X = 0; X < W; i++) { const w = 0.1 + 0.05 * noiseOf(i + 2); b.box(X, 0, w, H, tint(face, 0.1 * noiseOf(i) - 0.06)); b.line([[X, 0], [X + 0.012 * (noiseOf(i + 5) - 0.5), H]], tint(face, -0.5), 0.009); X += w }
      for (const w of o.windows) { // 비뚤어진 창틀과 널빤지
        frameOf(b, w, tint(roof, 0.08), tint(roof, 0.2))
      }
      if (o.door) {
        const [X, Y, w, h] = o.door
        b.box(X - w * 0.12, Y - w * 0.1, w * 1.24, h + w * 0.1, tint(roof, 0.08)); b.box(X, Y, w, h, tint(wall, -0.62))
        for (const k of [0.33, 0.66]) b.line([[X + w * k, Y], [X + w * k, H]], '#0d100e', 0.008)
        b.oval(X + w * 0.82, Y + h * 0.55, w * 0.055, w * 0.055, fire)
      }
      if (f.four) { web(b, 0, 0, Math.min(0.42, W * 0.55), 1, 1, pale); if (W > 0.8) web(b, W, 0, 0.3, -1, 1, pale) }
    })
    for (const f of roofs) inFace(x, f, b => { shingles(b, roof); web(b, b.W, 0, Math.min(0.5, b.H * 0.8), -1, 1, pale) })
    for (const f of panes) inFace(x, f, b => b.box(0, 0, b.W, b.H, tint(roof, 0.08)))
  })
  const flick = i => clamp(0.78 + 0.13 * Math.sin(t * 5.1 + i * 4) + 0.09 * Math.sin(t * 8.7 + i) + energy * 0.15)
  // 불빛 앞을 유령 그림자가 차례로 지나간다
  const haunted = (i, b) => (x, y, w, h) => {
    const k = ((t * 0.09 + i * 0.37) % 1.6) * 1.6 - 0.4, up = 0.03 * Math.sin(t * 1.7 + i)
    b.poly([[x, y + h], [x + w, y + h], [x + w * 0.8, y + h * 0.7], [x + w * 0.2, y + h * 0.7]], '#ffd98a', 0.35)
    if (k > -0.4 && k < 1.4) {
      ctx.save(); ctx.beginPath(); trace(ctx, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(p => b.at(...p))); ctx.clip()
      ghost(b, x + w * k, y + h * (0.52 + up), w * 0.72, t + i, '#2a160c', fire); ctx.restore()
    }
  }
  let n = 0
  for (const f of walls) inFace(ctx, f, b => {
    const { W, H } = b, o = openings(f, W, H, real)
    for (const w of o.windows) { const i = n++; pane(b, w, fire, tint(roof, 0.08), flick(i), haunted(i, b)) }
    const r = Math.min(0.12, H * 0.13), spots = !grounded(f, walls) ? [] : f.role === 'side' ? [0.72] : W > 0.9 ? [0.13, 0.74, 0.9] : [0.2, 0.8]
    spots.forEach((k, i) => {
      const s = r * (i === 2 ? 0.7 : 1), on = flick(i + 9)
      b.oval(W * k, H - s * 0.6, s * 2.1, s * 1.7, fire, 0.13 * on); b.oval(W * k, H - s * 0.6, s * 1.5, s * 1.2, fire, 0.13 * on)
      pumpkin(b, W * k, H - s * 0.82, s, tint(fire, -0.12), tint('#ffdf7e', on * 0.3 - 0.12))
    })
    if (flash > 0) b.box(0, 0, W, H, '#dff0ea', 0.26 * flash)
  })
  for (const f of roofs) inFace(ctx, f, b => {
    if (flash <= 0) return
    b.box(0, 0, b.W, b.H, '#dff0ea', 0.18 * flash)
    const x = b.W * (0.25 + 0.5 * noiseOf(Math.floor(t / 11))), z = [[0, 0], [0.05, 0.22], [-0.03, 0.27], [0.07, 0.55], [0, 0.6], [0.09, 1]].map(([a, c]) => [x + a * 1.6, c * b.H])
    b.line(z, '#bfe6e0', 0.05, 0.4 * flash); b.line(z, '#ffffff', 0.018, flash)
  })
  panes.forEach((f, i) => inFace(ctx, f, b => { pane(b, [b.W * 0.07, b.H * 0.07, b.W * 0.86, b.H * 0.86], fire, tint(roof, 0.08), flick(i), haunted(i, b)); if (flash > 0) b.box(0, 0, b.W, b.H, '#dff0ea', 0.25 * flash) }))
}

const baked = (id, colors, size, paint) => () => texture(id + colors.join(), () => tile(size, x => paint(x, colors)))

// ---------- 목록 ----------

const CELLS = { shelf: 0.5, wall: 1.7 } // 가늘거나 아주 큰 모양에서 무늬 크기를 맞춘다
const HOUSE = ['group', 'box', 'corner']
function skin(id, name, colors, paint, kinds) {
  return {
    id, name, colors, ...(kinds && { kinds }),
    draw(ctx, kind, pts, t, { color, media, text, energy } = {}) {
      const tone = Array.isArray(color) && color.length ? color : colors[color] || colors[0]
      const faces = unfold(facesOf(kind, pts, ctx.canvas), ctx.canvas.width * 1.2)
      if (!faces.length) return
      const o = { t: t || 0, colors: Array.from({ length: 4 }, (_, i) => tone[i] || colors[0][i] || tone[0]), energy: clamp(energy || 0), cells: CELLS[kind] || 1, media, text, kind }
      ctx.save()
      if (kinds || !faces.some(f => f.role === 'window')) paint(ctx, faces, o)
      else { // 묶음의 창은 무늬로 덮지 않고 불 켜진 창으로 둔다
        const rest = faces.filter(f => f.role !== 'window')
        if (rest.length) paint(ctx, rest, o)
        for (const f of faces) if (f.role === 'window') inFace(ctx, f, b => { b.box(0, 0, b.W, b.H, tint(o.colors[1], -0.35)); pane(b, [b.W * 0.07, b.H * 0.07, b.W * 0.86, b.H * 0.86], '#ffd27a', tint(o.colors[1], -0.35), 0.85 + 0.1 * Math.sin(o.t)) })
      }
      ctx.restore()
    }
  }
}
const paper = (id, code, size, art, cells = 1.4) => (ctx, faces, o) =>
  wrap(ctx, faces, { ...o, id, code, cells: cells * o.cells, texture: art && baked(id, o.colors, size, art) })

export const SKINS = [
  skin('wrap', '크리스마스 포장지', [['#b5282f', '#fff0d6', '#1f6b4c', '#f2b84b'], ['#1f4e79', '#f5f1e2', '#4b93ad', '#ecc25f'], ['#23614a', '#f8ead0', '#a8322e', '#e8a942']], paper('wrap', WRAP, 2048, wrapTile)),
  skin('gift', '리본 묶은 선물', [['#1f5c57', '#e9dcb8', '#d8432f'], ['#f1e2c2', '#c9493a', '#2f7a5f'], ['#8e2433', '#f0c27a', '#f2e4c4']], paper('gift', GIFT, 1024, bowTile)),
  skin('knit', '눈꽃 뜨개', [['#a5303a', '#f7efdc', '#e6b657'], ['#2d5673', '#f3efe2', '#d9775a'], ['#e9dcc0', '#3f7565', '#b8493c']], paper('knit', KNIT, 2048, knitTile, 1.25)),
  skin('check', '체크', [['#96262b', '#1f4238', '#f0d9a0'], ['#234a70', '#d8cbb0', '#e3a53f'], ['#d8a03c', '#5c3825', '#f7ebd2']], paper('check', CHECK, 0, null, 2)),
  skin('neon', '그려지는 네온 선', [['#ffb03b', '#ff5f52', '#ffe9b8'], ['#4fd0b5', '#f4efd6', '#eab04a'], ['#ff7f50', '#ffd45e', '#76cbe6']], paintNeon),
  skin('water', '물결 빛', [['#12586a', '#5fc0c4', '#f2fbe8'], ['#1c4a3f', '#7fc59b', '#f6f5cf'], ['#7a3a1e', '#f0a04b', '#fff0c4']], paper('water', WATER, 0, null, 1.2)),
  skin('flow', '색이 흐르는 종이', [['#c9472f', '#f3e3c0', '#1f6f73', '#e9a83a'], ['#28536b', '#f0ead8', '#d98c5f', '#86b3a6'], ['#3d5c3a', '#e8d9a6', '#b34a38', '#f2efe0']], paper('flow', FLOW, 0, null, 1)),
  skin('leaves', '나뭇잎 그림자', [['#ffb866', '#ffe6b0', '#7a4a20'], ['#e8f0c8', '#a9d08a', '#2c4a2a'], ['#a9cfe6', '#f1f4ea', '#2b4560']], paper('leaves', LEAVES, 1024, leafTile, 0.72)),
  skin('media', '내 사진, 영상 채우기', [['#ffffff'], ['#ffdcb0'], ['#c6e2ff']], paintMedia),
  skin('text', '글씨', [['#b7352c', '#fbecca'], ['#1d5550', '#f5e2b4'], ['#f0b03f', '#2c2a26']], paintText),
  skin('christmas', '크리스마스 집', [['#b4473a', '#f6ead0', '#2d5f4c', '#ffcf5e'], ['#3f6f86', '#f4efe0', '#8c3530', '#ffd36b'], ['#d9a45b', '#fbf1da', '#7a3b2c', '#ffdd7a']], paintChristmas, HOUSE),
  skin('halloween', '할로윈 집', [['#46594d', '#f28a2a', '#28302b', '#e4ead2'], ['#6b4a3a', '#ffa53a', '#2b2320', '#efe3c8'], ['#3f5663', '#e8772e', '#232c33', '#dfe9e6']], paintHalloween, HOUSE)
]
