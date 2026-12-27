// 인테리어 꾸미기 장면 모음. 좌표는 모두 픽셀 좌표(pts)이며, 그린 것은 해당 모양 안쪽에 꼭 맞는다.
// 약속.md: SCENES = { box, frame, shelf, window, wall, free, round }, MOODS = [{ id, name, scenes }]

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
const noise = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t))})`
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

// 0~1 네모를 네 점으로 옮기는 원근 변환 (호모그래피)
export function onto([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const a = x1 - x2, b = x3 - x2, c = y1 - y2, d = y3 - y2
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3
  const det = a * d - b * c
  if (Math.abs(det) < 1e-9) {
    return (s, t) => [x0 + (x1 - x0) * s + (x3 - x0) * t, y0 + (y1 - y0) * s + (y3 - y0) * t]
  }
  const g = (sx * d - b * sy) / det, h = (a * sy - sx * c) / det
  return (s, t) => {
    const w = g * s + h * t + 1
    return [((x1 - x0 + g * x1) * s + (x3 - x0 + h * x3) * t + x0) / w, ((y1 - y0 + g * y1) * s + (y3 - y0 + h * y3) * t + y0) / w]
  }
}

const inside = (m, x, y, w, h) => (s, t) => m(x + s * w, y + t * h)
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
const oval = (x, y, rx, ry = rx, n = 28) => Array.from({ length: n }, (_, i) => [x + rx * Math.cos(i * Math.PI * 2 / n), y + ry * Math.sin(i * Math.PI * 2 / n)])

function poly(ctx, pts) {
  ctx.beginPath()
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) ctx.moveTo(pts[i][0], pts[i][1])
    else ctx.lineTo(pts[i][0], pts[i][1])
  }
  ctx.closePath()
}

function path(ctx, m, pts) {
  ctx.beginPath()
  for (let i = 0; i < pts.length; i++) {
    const p = m(pts[i][0], pts[i][1])
    if (i === 0) ctx.moveTo(p[0], p[1])
    else ctx.lineTo(p[0], p[1])
  }
  ctx.closePath()
}

function fill(ctx, m, pts, color, alpha = 1) {
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  path(ctx, m, pts)
  ctx.fill()
  ctx.globalAlpha = 1
}

function strokeLine(ctx, m, a, b, color, width, alpha = 1) {
  ctx.globalAlpha = alpha
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(...m(a[0], a[1]))
  ctx.lineTo(...m(b[0], b[1]))
  ctx.stroke()
  ctx.globalAlpha = 1
}

// 네 점(위, 오른쪽, 아래, 왼쪽)으로 기울어진 타원을 맞춘다
function fitEllipse([top, right, bottom, left]) {
  const cx = (top[0] + right[0] + bottom[0] + left[0]) / 4
  const cy = (top[1] + right[1] + bottom[1] + left[1]) / 4
  const vx = [(right[0] - left[0]) / 2, (right[1] - left[1]) / 2]
  const vy = [(bottom[0] - top[0]) / 2, (bottom[1] - top[1]) / 2]
  const rx = Math.max(4, Math.hypot(vx[0], vx[1]))
  const ry = Math.max(4, Math.hypot(vy[0], vy[1]))
  const angle = Math.atan2(vx[1], vx[0])
  // 기울어진 비직교 타원도 네 꼭짓점에 정확히 닿는 2×2 변환
  const map = (u, v) => [cx + vx[0] * u + vy[0] * v, cy + vx[1] * u + vy[1] * v]
  return { cx, cy, vx, vy, rx, ry, angle, map }
}

function ellipsePath(ctx, map, n = 40) {
  ctx.beginPath()
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const p = map(Math.cos(a), Math.sin(a))
    if (i === 0) ctx.moveTo(p[0], p[1])
    else ctx.lineTo(p[0], p[1])
  }
  ctx.closePath()
}

// 프레임 안쪽 영역 계산 (decor.js와 같은 0.14 여백)
function frameMap(p) {
  const w = dist(p[0], p[1]), h = dist(p[0], p[3]), e = 0.14 * Math.min(w, h)
  const m = inside(onto(p), e / w, e / h, 1 - 2 * e / w, 1 - 2 * e / h)
  return { m, w, h, e, shape: Math.max(0.2, (w - 2 * e) / Math.max(1, h - 2 * e)) }
}

// 빛나는 테두리: 안쪽은 비워 두고(빔에서 투명) 모서리 1px 안으로 밝은 선과 광채가 돈다
function traceGlowLoop(ctx, loop, t, energy, warm = '#f6ddb0', core = '#fff7df') {
  const n = loop.length
  const total = loop.reduce((s, p, i) => s + dist(p, loop[(i + 1) % n]), 0)
  const baseW = clamp(total / 240, 2, 7)
  const pulse = 0.72 + 0.28 * Math.sin(t * 2.1) + energy * 0.25

  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  poly(ctx, loop)
  ctx.strokeStyle = warm
  ctx.globalAlpha = clamp(0.24 * pulse, 0, 0.55)
  ctx.lineWidth = baseW * 3.2
  ctx.stroke()
  ctx.globalAlpha = clamp(0.82 * pulse, 0, 1)
  ctx.lineWidth = baseW * 1.15
  ctx.stroke()
  ctx.strokeStyle = core
  ctx.globalAlpha = clamp(0.95, 0, 1)
  ctx.lineWidth = Math.max(1.4, baseW * 0.48)
  ctx.stroke()

  // 둘레를 천천히 도는 밝은 점 하나
  if (total > 10) {
    let at = ((t * 0.14) % 1) * total
    for (let i = 0; i < n; i++) {
      const a = loop[i], b = loop[(i + 1) % n], d = dist(a, b)
      if (at <= d) {
        const p = lerp(a, b, at / (d || 1))
        ctx.fillStyle = core
        ctx.globalAlpha = 0.45
        ctx.beginPath(); ctx.arc(p[0], p[1], baseW * 2.4, 0, Math.PI * 2); ctx.fill()
        ctx.globalAlpha = 0.98
        ctx.beginPath(); ctx.arc(p[0], p[1], baseW * 0.9, 0, Math.PI * 2); ctx.fill()
        break
      }
      at -= d
    }
  }
  ctx.restore()
}

// =========================================================================
// 기존 decor.js 다섯 장면 (모습 그대로 옮김)
// =========================================================================

function image(ctx, m, img, shape, alpha) {
  const iw = img.width, ih = img.height, k = Math.min(iw / shape, ih), sw = k * shape, sh = k, ox = (iw - sw) / 2, oy = (ih - sh) / 2, n = 8
  ctx.globalAlpha = alpha
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [a, b, c, d] = rect(i / n, j / n, 1 / n, 1 / n).map(p => m(...p)), w = sw / n, h = sh / n
    ctx.save(); ctx.beginPath()
    const mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2
    for (const [x, y] of [a, b, c, d]) ctx.lineTo(x + Math.sign(x - mx) * 0.6, y + Math.sign(y - my) * 0.6)
    ctx.clip()
    ctx.transform((b[0] - a[0]) / w, (b[1] - a[1]) / w, (d[0] - a[0]) / h, (d[1] - a[1]) / h, a[0], a[1])
    ctx.drawImage(img, ox + i * w, oy + j * h, w, h, 0, 0, w + 1, h + 1)
    ctx.restore()
  }
  ctx.globalAlpha = 1
}

function sunset(ctx, m, t, shape) {
  const low = 0.5 + 0.5 * Math.sin(t / 9)
  for (let i = 0; i < 12; i++) fill(ctx, m, rect(0, i * 0.05, 1, 0.055), mix([238, 140, 92], [250, 196, 140], i / 11))
  fill(ctx, m, oval(0.68, 0.27 + 0.05 * low, 0.13, 0.13 * shape), '#fff0c4')
  fill(ctx, m, [[0, 0.62], [0.26, 0.4], [0.46, 0.55], [0.7, 0.38], [1, 0.6], [1, 0.7], [0, 0.7]], '#5b5478')
  for (let i = 0; i < 8; i++) fill(ctx, m, rect(0, 0.62 + i * 0.0475, 1, 0.0525), mix([214, 122, 108], [150, 78, 92], i / 7))
  for (let i = 0; i < 7; i++) {
    const w = 0.1 + 0.13 * noise(i) + 0.04 * Math.sin(t * 1.3 + i * 2)
    fill(ctx, m, rect(0.68 - w / 2 + 0.02 * Math.sin(t + i), 0.66 + i * 0.045, w, 0.013), '#fff0c4', 0.55 + 0.35 * Math.sin(t * 1.7 + i))
  }
}

function drawFramePhoto(ctx, p, t, opts = {}) {
  const list = opts.photos?.length ? opts.photos : (opts.photo ? [opts.photo] : [])
  const { m, shape } = frameMap(p)
  ctx.save(); path(ctx, m, rect(0, 0, 1, 1)); ctx.clip()
  if (!list.length) sunset(ctx, m, t, shape)
  else {
    const k = Math.floor(t / 60), now = list[k % list.length], f = smooth(58.5, 60, t % 60)
    image(ctx, m, now, shape, 1)
    if (f && list.length > 1) image(ctx, m, list[(k + 1) % list.length], shape, f)
  }
  ctx.restore()
}

function drawBoxHouse(ctx, p, t, opts = {}) {
  const front = onto(p.slice(0, 4)), side = onto([p[1], p[4], p[5], p[2]]), now = t % 48
  const lift = [p[4][0] - p[1][0], p[4][1] - p[1][1]]
  const boost = opts.energy || 0
  if (lift[1] < -2) fill(ctx, onto([[p[0][0] + lift[0], p[0][1] + lift[1]], p[4], p[1], p[0]]), rect(0, 0, 1, 1), '#e08d6a')
  fill(ctx, front, rect(0, 0, 1, 1), '#c4664f')
  fill(ctx, side, rect(0, 0, 1, 1), '#8c4337')
  const pane = (m, x, y, w, h, k, frame) => {
    const on = clamp(smooth(2 + k * 2.6, 2.5 + k * 2.6, now) * (1 - smooth(39 + k * 0.8, 39.4 + k * 0.8, now)) + boost * 0.7)
    fill(ctx, m, rect(x, y, w, h), mix([86, 40, 36], [255, 217, 140], on))
    if (on > 0.5 && k % 3 === 1) {
      const a = ((now * 0.05 + k * 0.37) % 1.4) - 0.2
      fill(ctx, m, oval(x + w * clamp(a), y + h * 0.72, w * 0.13, h * 0.3), '#c98a4d', a > 0.12 && a < 0.88 ? 0.8 : 0)
    }
    fill(ctx, m, rect(x + w * 0.46, y, w * 0.08, h), frame)
    fill(ctx, m, rect(x, y + h * 0.46, w, h * 0.08), frame)
    fill(ctx, m, rect(x - 0.015, y + h, w + 0.03, 0.03), '#e08d6a')
  }
  pane(front, 0.12, 0.13, 0.2, 0.23, 0, '#c4664f'); pane(front, 0.4, 0.13, 0.2, 0.23, 3, '#c4664f'); pane(front, 0.68, 0.13, 0.2, 0.23, 5, '#c4664f')
  pane(front, 0.42, 0.56, 0.2, 0.23, 1, '#c4664f'); pane(front, 0.7, 0.56, 0.2, 0.23, 4, '#c4664f')
  fill(ctx, front, rect(0.13, 0.56, 0.2, 0.44), '#e08d6a')
  fill(ctx, front, rect(0.16, 0.6, 0.14, 0.12), mix([86, 40, 36], [255, 217, 140], clamp(smooth(1, 1.5, now) * (1 - smooth(45, 45.5, now)) + boost * 0.8)))
  fill(ctx, front, oval(0.295, 0.79, 0.012), '#ffd98c')
  pane(side, 0.26, 0.15, 0.48, 0.22, 2, '#8c4337'); pane(side, 0.26, 0.57, 0.48, 0.22, 6, '#8c4337')
}

function drawShelfSnow(ctx, [a, b], t) {
  const len = dist(a, b), u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], H = Math.min(len * 0.12, 70)
  const grown = smooth(-6, 55, t % 80) * (1 - smooth(76, 80, t % 80)), drop = (t % 11) / 11
  const at = (s, h) => [a[0] + u[0] * s * len + u[1] * h, a[1] + u[1] * s * len - u[0] * h]
  const top = s => H * grown * (0.62 + 0.2 * Math.sin(s * 9 + 1) + 0.13 * Math.sin(s * 23)) * smooth(-0.02, 0.05, s) * (1 - 0.75 * smooth(0.93, 1, s) * (drop < 0.5 ? 0 : 1 - smooth(0.5, 1, drop)))
  ctx.fillStyle = '#f7f3ea'
  for (let i = 0; i < 46; i++) {
    const s = (noise(i) + 0.02 * Math.sin(t + i) + 1) % 1, fall = ((t * (0.09 + 0.06 * noise(i + 50)) + noise(i + 99)) % 1)
    const [x, y] = at(s, len * 0.52 * (1 - fall) + top(s))
    ctx.globalAlpha = 0.9 * smooth(0, 0.12, fall); ctx.beginPath(); ctx.arc(x, y, 2 + 3 * noise(i + 7), 0, 7); ctx.fill()
  }
  ctx.globalAlpha = 1; ctx.beginPath()
  ctx.moveTo(...at(-0.004, -3))
  for (let i = 0; i <= 60; i++) ctx.lineTo(...at(i / 60, top(i / 60)))
  const sag = H * grown * 0.9 * smooth(0.15, 0.5, drop) * (drop < 0.5 ? 1 : 0)
  ctx.quadraticCurveTo(...at(1.012, H * 0.3 * grown), ...at(1.012, -sag)); ctx.lineTo(...at(0.985, -sag * 0.6 - 3)); ctx.closePath(); ctx.fill()
  if (drop >= 0.5 && grown > 0.15) {
    const f = (drop - 0.5) * 11, [x, y] = at(1.002, 0), r = H * 0.24 * Math.min(1, grown * 1.5)
    ctx.globalAlpha = 1 - smooth(0.5, 1, f); ctx.beginPath(); ctx.ellipse(x, y + sag + len * 0.5 * f * f + 8, r, r * 1.25, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1
  }
  ctx.strokeStyle = '#cfdadd'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(...at(0, -1)); ctx.lineTo(...at(1, -1)); ctx.stroke()
}

function drawWindowAlley(ctx, p, t) {
  const m = onto(p.slice(4))
  const wall = side => (u, v) => { const x = side * (u * 0.44), y0 = u * 0.4, y1 = 1 - u * 0.4; return m(side > 0 ? x : 1 + x * 1.04, y0 + (y1 - y0) * v) }
  const L = wall(1), R = wall(-1)
  ctx.save(); path(ctx, m, rect(0, 0, 1, 1)); ctx.clip()
  for (let i = 0; i < 8; i++) fill(ctx, m, rect(0, i * 0.08, 1, 0.09), mix([20, 44, 66], [58, 84, 102], i / 7))
  fill(ctx, m, [[0.4, 0.62], [0.6, 0.62], [1, 1.02], [0, 1.02]], '#46535f')
  fill(ctx, L, rect(0, 0, 1, 1), '#6b4a43'); fill(ctx, R, rect(0, 0, 1, 1), '#7a5a46')
  const lights = [[0.12, 0.2, 0], [0.12, 0.56, 1], [0.48, 0.24, 2], [0.5, 0.58, 3], [0.78, 0.3, 4]]
  for (const [M, k] of [[L, 0], [R, 7]]) for (const [u, v, i] of lights) {
    const on = noise(i + k) > 0.35 || Math.sin(t / 13 + i * 2 + k) > 0.2
    fill(ctx, M, rect(u, v, 0.2, 0.17), on ? '#ffd98c' : '#33292d'); fill(ctx, M, rect(u + 0.09, v, 0.02, 0.17), '#4a352f')
  }
  fill(ctx, L, rect(0.3, 0.72, 0.14, 0.28), '#3a2a2a'); fill(ctx, R, rect(0.28, 0.7, 0.3, 0.05), '#c4664f')
  const glow = 0.22 + 0.03 * Math.sin(t * 2.1)
  fill(ctx, m, [[0.605, 0.36], [0.47, 0.86], [0.8, 0.86]], '#ffd98c', glow)
  fill(ctx, m, rect(0.6, 0.35, 0.012, 0.46), '#1c2730'); fill(ctx, m, oval(0.606, 0.35, 0.022, 0.016), '#fff0c4')
  for (let i = 0; i < 6; i++) fill(ctx, m, rect(0.56 + 0.02 * Math.sin(t * 2 + i * 2), 0.83 + i * 0.028, 0.1 + 0.03 * Math.sin(t * 3 + i), 0.012), '#ffd98c', 0.45)
  const go = (t % 36) / 30
  if (go < 1) {
    const k = 0.18 + go * go * 1.1, x = 0.47 - 0.12 * go, y = 0.64 + 0.42 * go * go, b = Math.abs(Math.sin(t * 4)) * 0.008 * k
    fill(ctx, m, [[x - 0.035 * k, y - b], [x - 0.028 * k, y - 0.2 * k - b], [x + 0.028 * k, y - 0.2 * k - b], [x + 0.035 * k, y - b]], '#23303a')
    fill(ctx, m, oval(x, y - 0.21 * k - b, 0.12 * k, 0.075 * k).filter(q => q[1] <= y - 0.2 * k - b), '#d9694f')
  }
  ctx.strokeStyle = '#cfe3ea'; ctx.lineWidth = Math.max(1, dist(p[4], p[5]) / 170)
  for (let i = 0; i < 70; i++) {
    const y = ((t * (1.1 + 0.5 * noise(i)) + noise(i + 20)) % 1.15) - 0.1, x = noise(i + 60) - 0.02 * y, l = 0.035 + 0.03 * noise(i + 9)
    ctx.globalAlpha = 0.25 + 0.45 * noise(i + 3); ctx.beginPath(); ctx.moveTo(...m(x, y)); ctx.lineTo(...m(x - 0.008, y + l)); ctx.stroke()
  }
  for (let i = 0; i < 9; i++) {
    const f = (t * 0.9 + noise(i)) % 1, k = Math.floor(t * 0.9 + noise(i)), x = 0.15 + 0.7 * noise(i + k * 13), y = 0.84 + 0.13 * noise(i * 3 + k)
    ctx.globalAlpha = 0.6 * (1 - f); path(ctx, m, oval(x, y, 0.035 * f, 0.012 * f)); ctx.stroke()
  }
  ctx.globalAlpha = 1; ctx.restore()
}

let shade
function leaf(c, x, y, r, s) {
  c.save(); c.translate(x, y); c.rotate(r); c.scale(s, s)
  c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(5, -8, 18, -9, 30, 0); c.bezierCurveTo(18, 9, 5, 8, 0, 0); c.fill(); c.restore()
}
function drawWallLeaves(ctx, _p, t, opts = {}) {
  if (typeof OffscreenCanvas === 'undefined') return
  const { width: w, height: h } = ctx.canvas
  const holes = opts.holes || []
  shade ??= new OffscreenCanvas(960, 540)
  const c = shade.getContext('2d')
  c.clearRect(0, 0, 960, 540)
  const sun = c.createLinearGradient(250, 60, 740, 470)
  sun.addColorStop(0, '#f3c58b'); sun.addColorStop(1, '#c98058')
  c.fillStyle = sun; c.globalAlpha = 0.8
  for (const i of [0, 1]) for (const j of [0, 1]) {
    const x = 262 + i * 196 + j * 46, y = 64 + j * 196 - i * 18
    c.beginPath(); for (const [a, b] of [[0, 0], [182, -17], [225, 166], [43, 183]]) c.lineTo(x + a, y + b); c.fill()
  }
  c.globalCompositeOperation = 'destination-out'; c.globalAlpha = 0.8; c.lineCap = 'round'
  for (const [x, y, r, n, s, k] of [[236, 70, 0.5, 11, 1.15, 0], [700, 60, 2.35, 10, 1.1, 1], [300, 430, -0.62, 10, 1.1, 2], [770, 440, -2.75, 11, 1.15, 3], [500, 30, 1.45, 8, 1, 4]]) {
    c.save(); c.translate(x, y); c.rotate(r + 0.05 * Math.sin(t * 0.7 + k * 1.7) + 0.02 * Math.sin(t * 1.9 + k)); c.scale(s, s)
    c.lineWidth = 2.6; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(n * 8, -12, n * 17, 3); c.stroke()
    for (let i = 1; i <= n; i++) {
      const q = i / n, px = 2 * q * (1 - q) * n * 8 + q * q * n * 17, py = 2 * q * (1 - q) * -12 + q * q * 3, f = 0.12 * Math.sin(t * 1.6 + i * 0.9 + k)
      leaf(c, px, py, -0.95 + f, 1.05 - 0.3 * q); leaf(c, px + 4, py, 0.85 + f, 1 - 0.3 * q)
    }
    c.restore()
  }
  c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h)
  for (const hp of holes) {
    if (!hp.length) continue
    ctx.moveTo(hp[0][0], hp[0][1])
    for (let i = 1; i < hp.length; i++) ctx.lineTo(hp[i][0], hp[i][1])
    ctx.closePath()
  }
  ctx.clip('evenodd'); ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(shade, 0, 0, w, h); ctx.restore()
}

// 벽 장면 공통 클리핑 (물건 자리 holes를 피한다)
function withWallClip(ctx, w, h, holes, fn) {
  ctx.save()
  if (holes?.length) {
    ctx.beginPath()
    ctx.rect(0, 0, w, h)
    for (const hp of holes) {
      if (!hp.length) continue
      ctx.moveTo(hp[0][0], hp[0][1])
      for (let i = 1; i < hp.length; i++) ctx.lineTo(hp[i][0], hp[i][1])
      ctx.closePath()
    }
    ctx.clip('evenodd')
  }
  fn()
  ctx.restore()
}

// =========================================================================
// 새 상자 장면들 (빛은 왼쪽 위 → 오른쪽 옆면이 앞면보다 어둡다)
// =========================================================================

function drawBoxFireplace(ctx, p, t, opts = {}) {
  const front = onto(p.slice(0, 4)), side = onto([p[1], p[4], p[5], p[2]])
  const lift = [p[4][0] - p[1][0], p[4][1] - p[1][1]]
  const energy = opts.energy || 0
  if (lift[1] < -2) fill(ctx, onto([[p[0][0] + lift[0], p[0][1] + lift[1]], p[4], p[1], p[0]]), rect(0, 0, 1, 1), '#8c7d72')

  // 앞면·옆면 벽돌/돌 (옆면은 어둡게)
  fill(ctx, front, rect(0, 0, 1, 1), '#6b5e57')
  fill(ctx, side, rect(0, 0, 1, 1), '#403733')
  // 줄눈
  for (let r = 0; r < 5; r++) {
    const y = 0.2 * r
    strokeLine(ctx, front, [0, y], [1, y], '#433935', 2, 0.7)
    strokeLine(ctx, side, [0, y], [1, y], '#282220', 2, 0.8)
    for (let c = 0; c < 3; c++) {
      const x = (c + (r % 2) * 0.5) / 3
      if (x > 0 && x < 1) strokeLine(ctx, front, [x, y], [x, y + 0.2], '#433935', 1.8, 0.65)
    }
  }
  // 위 선반 턱
  fill(ctx, front, rect(0, 0, 1, 0.14), '#8f7d6e')
  fill(ctx, side, rect(0, 0, 1, 0.14), '#594c44')
  // 깊은 화덕 속 (검정)
  fill(ctx, front, [[0.14, 0.96], [0.14, 0.36], [0.22, 0.25], [0.78, 0.25], [0.86, 0.36], [0.86, 0.96]], '#0c0807')

  // 불빛 반사 (화덕 안쪽 바닥)
  const flick = 0.88 + 0.12 * Math.sin(t * 7.2) + 0.08 * Math.sin(t * 13.7) + energy * 0.25
  fill(ctx, front, oval(0.5, 0.74, 0.32 * Math.min(1.15, flick), 0.28), '#ff9c47', clamp(0.28 * flick, 0, 0.55))

  // 장작 두 토막
  fill(ctx, front, [[0.24, 0.89], [0.74, 0.74], [0.77, 0.82], [0.27, 0.96]], '#4f2c1a')
  fill(ctx, front, [[0.26, 0.75], [0.76, 0.89], [0.73, 0.96], [0.23, 0.82]], '#3a1f12')
  // 불씨 줄
  strokeLine(ctx, front, [0.34, 0.86], [0.66, 0.81], '#ff8d3d', 3, 0.85 * clamp(flick, 0.6, 1))

  // 불꽃 3겹 (바깥 주황 → 중간 황금 → 속 노랑)
  for (let i = 0; i < 4; i++) {
    const bx = 0.34 + i * 0.11
    const sw = Math.sin(t * (4.6 + i * 1.1) + i * 2) * 0.045
    const hgt = (0.34 + 0.1 * Math.sin(t * 6.5 + i * 1.7) + (i === 1 || i === 2 ? 0.1 : 0)) * (0.9 + energy * 0.35)
    fill(ctx, front, [[bx - 0.11, 0.86], [bx - 0.06 + sw * 0.5, 0.84 - hgt * 0.55], [bx + sw, 0.82 - hgt], [bx + 0.06 + sw * 0.5, 0.84 - hgt * 0.55], [bx + 0.11, 0.86]], '#eb6e34', 0.9)
    fill(ctx, front, [[bx - 0.065, 0.86], [bx + sw * 0.7, 0.84 - hgt * 0.74], [bx + 0.065, 0.86]], '#ffc459', 0.92)
    fill(ctx, front, [[bx - 0.032, 0.86], [bx + sw * 0.4, 0.84 - hgt * 0.42], [bx + 0.032, 0.86]], '#fff4cc', 0.95)
  }
  // 올라가는 작은 불티
  for (let i = 0; i < 6; i++) {
    const life = (t * (0.45 + 0.25 * noise(i)) + noise(i + 10)) % 1
    const x = 0.3 + 0.4 * noise(i + 20) + Math.sin(t * 3 + i) * 0.04
    const y = 0.72 - life * 0.44
    fill(ctx, front, oval(x, y, 0.012, 0.016), '#ffda88', (1 - life) * 0.9)
  }
  // 앞쪽 테두리 턱
  fill(ctx, front, rect(0.08, 0.92, 0.84, 0.08), '#9b897a')
}

function drawBoxAquarium(ctx, p, t, opts = {}) {
  const front = onto(p.slice(0, 4)), side = onto([p[1], p[4], p[5], p[2]])
  const lift = [p[4][0] - p[1][0], p[4][1] - p[1][1]]
  const speed = 1 + (opts.energy || 0) * 0.9
  if (lift[1] < -2) fill(ctx, onto([[p[0][0] + lift[0], p[0][1] + lift[1]], p[4], p[1], p[0]]), rect(0, 0, 1, 1), '#72bfc8', 0.65)

  // 앞면·옆면 물 (옆면이 더 어두움)
  fill(ctx, front, rect(0, 0, 1, 1), '#145869')
  fill(ctx, front, rect(0, 0, 1, 0.45), '#25879b', 0.55)
  fill(ctx, side, rect(0, 0, 1, 1), '#0b3540')
  fill(ctx, side, rect(0, 0, 1, 0.4), '#175d6d', 0.45)
  // 모래 바닥
  fill(ctx, front, [[0, 0.84], [0.35, 0.8], [0.72, 0.85], [1, 0.81], [1, 1], [0, 1]], '#c9a977')
  fill(ctx, side, [[0, 0.81], [0.5, 0.86], [1, 0.82], [1, 1], [0, 1]], '#7c6647')

  // 수면 빛 흔들림
  for (let i = 0; i < 4; i++) {
    const x = 0.08 + i * 0.24 + Math.sin(t * 1.4 + i) * 0.04
    fill(ctx, front, [[x, 0.04], [x + 0.11, 0.04], [x + 0.19, 0.62], [x - 0.01, 0.62]], '#aef1f7', 0.12 + 0.05 * Math.sin(t * 2 + i))
  }
  // 흔들리는 해초
  for (const [bx, hgt, col] of [[0.14, 0.44, '#2a8f74'], [0.22, 0.34, '#3fa883'], [0.84, 0.48, '#287e67']]) {
    const sw = Math.sin(t * 1.6 + bx * 10) * 0.04
    fill(ctx, front, [[bx - 0.025, 0.86], [bx - 0.01 + sw * 0.5, 0.86 - hgt * 0.5], [bx + sw, 0.86 - hgt], [bx + 0.02 + sw * 0.5, 0.86 - hgt * 0.5], [bx + 0.025, 0.86]], col)
  }
  // 물고기 (앞면 3마리, 옆면 1마리)
  const drawFish = (m, x, y, r, dir, col, tailCol) => {
    const wag = Math.sin(t * 7 * speed + y * 20) * 0.02
    ctx.save(); path(ctx, m, rect(0, 0, 1, 1)); ctx.clip() // 물고기는 유리 밖으로 나가지 않는다
    fill(ctx, m, oval(x, y, r * 1.3, r * 0.78), col)
    fill(ctx, m, [[x - dir * r * 1.1, y], [x - dir * r * 2.0, y - r * 0.75 + wag], [x - dir * r * 2.0, y + r * 0.75 + wag]], tailCol)
    fill(ctx, m, oval(x + dir * r * 0.65, y - r * 0.16, r * 0.18, r * 0.22), '#102026')
    ctx.restore()
  }
  const f1 = ((t * 0.09 * speed) % 1.2) - 0.1
  drawFish(front, f1, 0.36 + 0.04 * Math.sin(t * 2), 0.055, 1, '#f49a62', '#ffd18c')
  const f2 = 1.1 - ((t * 0.07 * speed + 0.4) % 1.2)
  drawFish(front, f2, 0.58 + 0.03 * Math.cos(t * 1.8), 0.046, -1, '#ffe082', '#f79a52')
  const f3 = ((t * 0.06 * speed + 0.75) % 1.2) - 0.1
  drawFish(front, f3, 0.24 + 0.02 * Math.sin(t * 2.5), 0.038, 1, '#ff7f7a', '#ffc8b8')
  drawFish(side, ((t * 0.14 * speed) % 1.2) - 0.1, 0.48, 0.07, 1, '#b8764a', '#d8a26a')

  // 공기 방울
  for (let i = 0; i < 8; i++) {
    const u = (t * (0.24 + 0.1 * noise(i)) + noise(i + 5)) % 1
    fill(ctx, front, oval(0.18 + 0.06 * noise(i + 9) + Math.sin(t * 3 + i) * 0.015, 0.82 - u * 0.76, 0.014, 0.018), '#d9fbff', (1 - u) * 0.75)
  }
  // 유리 테두리와 모서리
  for (const [a, b] of [[[0, 0], [1, 0]], [[1, 0], [1, 1]], [[1, 1], [0, 1]], [[0, 1], [0, 0]]]) strokeLine(ctx, front, a, b, '#b8eef2', 2.6, 0.8)
  for (const [a, b] of [[[0, 0], [1, 0]], [[1, 0], [1, 1]], [[1, 1], [0, 1]]]) strokeLine(ctx, side, a, b, '#6fb2bc', 2.2, 0.75)
}

// 뚫린 상자 안의 작은 방. 앞면을 0~1로 보고 안쪽 점(x, y, 깊이 z)을 한 소실점으로 모은다.
// 소실점은 옆면이 보이는 쪽으로 치우쳐서 바깥 옆면과 안쪽 벽이 같은 자리에서 본 것처럼 이어진다.
function drawBoxDiorama(ctx, p, t, opts = {}) {
  const [f0, f1, f2, f3, sTop, sBot] = p
  const energy = opts.energy || 0
  const right = sTop[0] + sBot[0] >= f1[0] + f2[0], above = sTop[1] - f1[1] < 0
  const lift = [sTop[0] - f1[0], sTop[1] - f1[1]]
  if (lift[1] < -2) fill(ctx, onto([[f0[0] + lift[0], f0[1] + lift[1]], sTop, f1, f0]), rect(0, 0, 1, 1), '#94765b')
  const outer = onto([f1, sTop, sBot, f2])
  fill(ctx, outer, rect(0, 0, 1, 1), '#5c4637')
  fill(ctx, outer, rect(0.55, 0, 0.45, 1), '#443228', 0.6)

  const front = onto([f0, f1, f2, f3]), eye = [right ? 0.66 : 0.34, above ? 0.4 : 0.56], deep = 1.05
  const P = (x, y, z) => { const k = 1 / (1 + z * deep); return front(eye[0] + (x - eye[0]) * k, eye[1] + (y - eye[1]) * k) }
  const face = (pts, color, alpha = 1) => { ctx.globalAlpha = alpha; ctx.fillStyle = color; poly(ctx, pts.map(q => P(...q))); ctx.fill(); ctx.globalAlpha = 1 }
  // 안으로 갈수록 색이 바뀌는 면
  const wall = (pts, near, far) => {
    const mid = (a, b) => lerp(P(...a), P(...b), 0.5), g = ctx.createLinearGradient(...mid(pts[0], pts[3]), ...mid(pts[1], pts[2]))
    g.addColorStop(0, near); g.addColorStop(1, far); face(pts, g)
  }
  const lit = right ? 0 : 1, dim = 1 - lit // 창문이 있는 벽과 그늘진 벽

  ctx.save()
  path(ctx, front, rect(0, 0, 1, 1)); ctx.clip()
  face([[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], '#dcc39f')
  wall([[0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 0]], '#2f2620', '#6b5a4c')
  wall([[lit, 0, 0], [lit, 0, 1], [lit, 1, 1], [lit, 1, 0]], '#6d5843', '#b99b77')
  wall([[dim, 0, 0], [dim, 0, 1], [dim, 1, 1], [dim, 1, 0]], '#3a2c22', '#80664d')
  wall([[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], '#a06f42', '#69472c')
  // 마루 널. 가로 이음매는 안쪽으로 갈수록 촘촘하다
  ctx.strokeStyle = '#4b301d'; ctx.lineWidth = Math.max(1, dist(f0, f1) * 0.005)
  const line = (a, b) => { ctx.beginPath(); ctx.moveTo(...P(...a)); ctx.lineTo(...P(...b)); ctx.stroke() }
  for (let i = 1; i < 8; i++) line([i / 8, 1, 0], [i / 8, 1, 1])
  for (let i = 0; i < 8; i++) for (const z of [(i * 0.37) % 1, (i * 0.37 + 0.5) % 1]) line([i / 8, 1, z], [(i + 1) / 8, 1, z])
  // 걸레받이
  face([[0, 0.94, 1], [1, 0.94, 1], [1, 1, 1], [0, 1, 1]], '#f1e2c6')
  face([[lit, 0.94, 0], [lit, 0.94, 1], [lit, 1, 1], [lit, 1, 0]], '#cdb592')

  // 창문과 바닥에 떨어진 햇살
  const pane = (z0, z1, y0, y1, color) => face([[lit, y0, z0], [lit, y0, z1], [lit, y1, z1], [lit, y1, z0]], color)
  pane(0.26, 0.8, 0.17, 0.67, '#f4e6cb')
  for (const [z0, z1] of [[0.3, 0.51], [0.55, 0.76]]) for (const [y0, y1] of [[0.21, 0.4], [0.44, 0.63]]) pane(z0, z1, y0, y1, '#fff0bd')
  const sun = 0.34 + 0.05 * Math.sin(t * 0.9) + energy * 0.14, at = d => Math.abs(lit - d)
  for (const [z0, z1] of [[0.24, 0.47], [0.52, 0.75]]) face([[at(0.14), 1, z0], [at(0.14), 1, z1], [at(0.58), 1, z1 - 0.1], [at(0.58), 1, z0 - 0.1]], '#ffe9ac', sun)

  // 뒷벽 그림
  face([[at(0.24), 0.2, 1], [at(0.56), 0.2, 1], [at(0.56), 0.5, 1], [at(0.24), 0.5, 1]], '#3a2c24')
  face([[at(0.27), 0.23, 1], [at(0.53), 0.23, 1], [at(0.53), 0.47, 1], [at(0.27), 0.47, 1]], '#7da3b5')
  face([[at(0.27), 0.47, 1], [at(0.36), 0.31, 1], [at(0.43), 0.41, 1], [at(0.47), 0.35, 1], [at(0.53), 0.47, 1]], '#4d6a5a')

  // 가구는 앞, 위, 옆면이 있는 덩어리로 놓는다
  const block = (a, b, top, z0, z1, [f, u, s], base = 1) => {
    const [x0, x1] = [Math.min(at(a), at(b)), Math.max(at(a), at(b))]
    face([[x0, 1, z0 - 0.05], [x1, 1, z0 - 0.05], [x1, 1, z1], [x0, 1, z1]], '#20140c', 0.35)
    for (const x of [x0, x1]) if (x === x0 ? x0 > eye[0] : x1 < eye[0]) face([[x, top, z0], [x, top, z1], [x, base, z1], [x, base, z0]], s)
    if (top > eye[1]) face([[x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1]], u)
    face([[x0, top, z0], [x1, top, z0], [x1, base, z0], [x0, base, z0]], f)
  }
  block(0.1, 0.62, 0.64, 0.86, 0.99, ['#3f6863', '#6b9a92', '#2c4b47'])
  block(0.1, 0.62, 0.82, 0.62, 0.86, ['#4c7a74', '#79aaa1', '#315350'])
  block(0.1, 0.17, 0.74, 0.6, 0.86, ['#5a8c85', '#86b7ae', '#3a615c'])
  block(0.55, 0.62, 0.74, 0.6, 0.86, ['#5a8c85', '#86b7ae', '#3a615c'])
  block(0.3, 0.56, 0.88, 0.2, 0.4, ['#8a5a38', '#c98d5c', '#5f3c25'])

  // 천장에 매달려 조금씩 흔들리는 등
  const lx = at(0.72) + 0.012 * Math.sin(t * 0.8), glow = 0.3 + 0.05 * Math.sin(t * 1.7) + energy * 0.25, c = P(lx, 0.36, 0.55), far = dist(f0, f3) * 0.3
  ctx.strokeStyle = '#1f1712'; line([at(0.72), 0, 0.55], [lx, 0.24, 0.55])
  const g = ctx.createRadialGradient(...c, 1, ...c, far)
  g.addColorStop(0, `rgba(255,226,150,${clamp(glow * 1.6)})`); g.addColorStop(1, 'rgba(255,226,150,0)')
  ctx.fillStyle = g; ctx.fillRect(c[0] - far, c[1] - far, far * 2, far * 2)
  face([[lx - 0.05, 0.24, 0.55], [lx + 0.05, 0.24, 0.55], [lx + 0.11, 0.35, 0.55], [lx - 0.11, 0.35, 0.55]], '#c76f54')
  face([[lx - 0.1, 0.35, 0.55], [lx + 0.1, 0.35, 0.55], [lx + 0.07, 0.375, 0.55], [lx - 0.07, 0.375, 0.55]], '#fff1c9')

  // 뚫린 상자의 판 두께
  const e = 0.03
  for (const [q, color] of [[[[0, 0], [1, 0], [1 - e, e], [e, e]], '#b89572'], [[[0, 0], [e, e], [e, 1 - e], [0, 1]], '#a58362'], [[[1, 0], [1, 1], [1 - e, 1 - e], [1 - e, e]], '#a58362'], [[[0, 1], [1, 1], [1 - e, 1 - e], [e, 1 - e]], '#d2b08a']]) fill(ctx, front, q, color)
  ctx.restore()
}

function drawBoxGlow(ctx, p, t, opts = {}) {
  const e = opts.energy || 0
  // 앞면과 옆면 테두리를 정확히 따라 빛나는 선 (면 안쪽은 투명 검정)
  traceGlowLoop(ctx, [p[0], p[1], p[2], p[3]], t, e)
  traceGlowLoop(ctx, [p[1], p[4], p[5], p[2]], t + 1.2, e, '#e6b877', '#ffefc4')
}

// =========================================================================
// 새 액자 장면들
// =========================================================================

function drawFrameLandscape(ctx, p, t, opts = {}) {
  const { m, shape } = frameMap(p)
  const e = opts.energy || 0
  ctx.save(); path(ctx, m, rect(0, 0, 1, 1)); ctx.clip()
  // 맑은 하늘과 따뜻한 구름
  for (let i = 0; i < 10; i++) fill(ctx, m, rect(0, i * 0.06, 1, 0.065), mix([98, 152, 198], [218, 232, 206], i / 9))
  fill(ctx, m, oval(0.24, 0.22, 0.085, 0.085 * shape), '#fff3c9')
  for (let i = 0; i < 3; i++) {
    const cx = ((i * 0.38 + t * (0.015 + i * 0.004)) % 1.35) - 0.18
    const cy = 0.18 + i * 0.09
    fill(ctx, m, oval(cx, cy, 0.12, 0.042 * shape), '#fff6e3', 0.88)
    fill(ctx, m, oval(cx + 0.06, cy - 0.02, 0.08, 0.036 * shape), '#fff6e3', 0.9)
  }
  // 먼 산과 가까운 초원 언덕
  fill(ctx, m, [[0, 0.56], [0.24, 0.38], [0.5, 0.52], [0.76, 0.35], [1, 0.54], [1, 0.72], [0, 0.72]], '#7498a3')
  const sway = Math.sin(t * 1.4) * 0.012
  fill(ctx, m, [[0, 0.62], [0.35 + sway, 0.5], [0.75, 0.62], [1, 0.55], [1, 1], [0, 1]], '#6a9458')
  fill(ctx, m, [[0, 0.76], [0.32, 0.7], [0.68 - sway, 0.78], [1, 0.72], [1, 1], [0, 1]], '#4f7a44')
  // 반짝이는 작은 시냇물
  fill(ctx, m, [[0.46, 0.6], [0.52, 0.6], [0.64, 1], [0.34, 1]], '#7dc4cf')
  for (let i = 0; i < 4; i++) {
    const y = 0.66 + i * 0.08, w = 0.08 + i * 0.03
    fill(ctx, m, rect(0.49 + Math.sin(t * 2 + i) * 0.02 - w / 2, y, w, 0.016), '#e8fbff', 0.7)
  }
  // 날아가는 작은 새 두 마리
  for (let i = 0; i < 2; i++) {
    const bx = ((t * (0.045 + i * 0.01) + i * 0.5) % 1.2) - 0.1
    const by = 0.28 + i * 0.07 + Math.sin(t * 3 + i) * 0.015
    const flap = Math.sin(t * (7 + e * 4) + i * 2) * 0.02
    strokeLine(ctx, m, [bx - 0.03, by - flap], [bx, by], '#2b3e4a', 2, 0.85)
    strokeLine(ctx, m, [bx, by], [bx + 0.03, by - flap], '#2b3e4a', 2, 0.85)
  }
  ctx.restore()
}

function drawFrameNightsky(ctx, p, t, opts = {}) {
  const { m, shape } = frameMap(p)
  const e = opts.energy || 0
  ctx.save(); path(ctx, m, rect(0, 0, 1, 1)); ctx.clip()
  for (let i = 0; i < 10; i++) fill(ctx, m, rect(0, i * 0.085, 1, 0.09), mix([12, 22, 48], [32, 52, 92], i / 9))
  // 초승달
  fill(ctx, m, oval(0.72, 0.24, 0.14, 0.14 * shape), '#ffeec6', 0.16)
  fill(ctx, m, oval(0.72, 0.24, 0.095, 0.095 * shape), '#fff1c9')
  fill(ctx, m, oval(0.755, 0.215, 0.082, 0.082 * shape), '#142246')
  // 반짝이는 별
  for (let i = 0; i < 24; i++) {
    const x = noise(i * 3 + 1), y = noise(i * 3 + 2) * 0.72
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * (1.2 + noise(i) * 2) + i)) + e * 0.2
    const r = 0.008 + noise(i + 40) * 0.011
    fill(ctx, m, oval(x, y, r, r * shape), i % 3 === 0 ? '#cfe4ff' : '#fff6dc', clamp(tw, 0, 1))
  }
  // 느린 별똥별 (14초 주기)
  const sh = (t % 14) / 14
  if (sh < 0.08) {
    const k = sh / 0.08, x = 0.18 + k * 0.65, y = 0.12 + k * 0.28
    strokeLine(ctx, m, [x - 0.14, y - 0.06], [x, y], '#fff6dc', 2.2, (1 - k) * 0.9)
  }
  // 밤 나무 능선
  fill(ctx, m, [[0, 0.84], [0.12, 0.72], [0.22, 0.83], [0.36, 0.69], [0.49, 0.82], [0.64, 0.74], [0.8, 0.84], [0.92, 0.73], [1, 0.82], [1, 1], [0, 1]], '#0b1326')
  ctx.restore()
}

// =========================================================================
// 새 선반 장면들
// =========================================================================

function drawShelfVine(ctx, [a, b], t, opts = {}) {
  const len = dist(a, b), u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
  const n = [-u[1], u[0]] // 선반 아래쪽 방향(일반적으로 +y)
  const e = opts.energy || 0
  const at = (s, down) => [a[0] + u[0] * s * len + n[0] * down, a[1] + u[1] * s * len + n[1] * down]

  ctx.save()
  ctx.lineCap = 'round'
  // 윗선 줄기
  ctx.strokeStyle = '#4c8056'; ctx.lineWidth = Math.max(2.5, len * 0.008)
  ctx.beginPath()
  ctx.moveTo(...at(0, -1))
  for (let i = 1; i <= 24; i++) {
    const s = i / 24
    ctx.lineTo(...at(s, -2 + Math.sin(s * 14 + t * 0.9) * 3))
  }
  ctx.stroke()

  // 늘어지는 덩굴 세 줄기
  for (const [s0, dropLen, phase] of [[0.18, 0.16, 0], [0.54, 0.22, 1.8], [0.84, 0.14, 3.3]]) {
    const d = Math.min(dropLen * len, 95)
    const sway = Math.sin(t * (1.2 + e * 0.8) + phase) * (5 + e * 6)
    ctx.strokeStyle = '#4c8056'; ctx.lineWidth = Math.max(2, len * 0.006)
    ctx.beginPath()
    ctx.moveTo(...at(s0, 0))
    ctx.quadraticCurveTo(...at(s0, d * 0.55), at(s0, d)[0] + sway, at(s0, d)[1])
    ctx.stroke()

    for (let k = 1; k <= 4; k++) {
      const f = k / 4.4
      const bx = at(s0, d * f)[0] + sway * f * f, by = at(s0, d * f)[1]
      const side = k % 2 ? 1 : -1
      ctx.save(); ctx.translate(bx, by); ctx.rotate(side * 0.7 + sway * 0.02)
      ctx.fillStyle = k % 2 ? '#6db073' : '#85c484'
      ctx.beginPath(); ctx.ellipse(side * 7, 0, 8, 4.2, 0, 0, Math.PI * 2); ctx.fill()
      ctx.restore()
    }
  }

  // 윗선에 핀 따뜻한 꽃 다섯 송이
  for (let i = 0; i < 5; i++) {
    const s = 0.1 + i * 0.2
    const [fx, fy] = at(s, -7 - Math.sin(i * 2.1) * 4)
    const bloom = 0.88 + 0.12 * Math.sin(t * 1.1 + i) + e * 0.15
    const r = Math.max(4.5, Math.min(10, len * 0.018)) * bloom
    ctx.fillStyle = i % 2 ? '#f4a58a' : '#fff0d4'
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2 + t * 0.15
      ctx.beginPath(); ctx.arc(fx + Math.cos(ang) * r * 0.62, fy + Math.sin(ang) * r * 0.62, r * 0.45, 0, Math.PI * 2); ctx.fill()
    }
    ctx.fillStyle = '#ffd166'
    ctx.beginPath(); ctx.arc(fx, fy, r * 0.36, 0, Math.PI * 2); ctx.fill()
  }
  ctx.restore()
}

function drawShelfBulbs(ctx, [a, b], t, opts = {}) {
  const len = dist(a, b), u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
  const n = [-u[1], u[0]]
  const e = opts.energy || 0
  const at = (s, down) => [a[0] + u[0] * s * len + n[0] * down, a[1] + u[1] * s * len + n[1] * down]
  const sag = Math.min(len * 0.12, 42)

  ctx.save()
  // 줄 (양 끝점이 찍은 점 a, b에 정확히 닿는다)
  ctx.strokeStyle = '#3b332b'; ctx.lineWidth = 2.4
  ctx.beginPath()
  ctx.moveTo(a[0], a[1])
  for (let i = 1; i <= 28; i++) {
    const s = i / 28
    ctx.lineTo(...at(s, Math.sin(s * Math.PI) * sag))
  }
  ctx.stroke()

  // 전구 7개
  const count = 7
  const r = clamp(len * 0.017, 5, 11)
  for (let i = 0; i < count; i++) {
    const s = (i + 0.5) / count
    const [bx, by] = at(s, Math.sin(s * Math.PI) * sag + r * 1.15)
    const glow = clamp(0.75 + 0.25 * Math.sin(t * 2.1 + i * 1.3) + e * 0.22, 0.5, 1)
    ctx.fillStyle = 'rgba(255, 214, 130, 0.22)'
    ctx.globalAlpha = glow
    ctx.beginPath(); ctx.arc(bx, by, r * 2.6, 0, Math.PI * 2); ctx.fill()
    ctx.globalAlpha = 1
    ctx.fillStyle = '#4a3d2f'
    ctx.fillRect(bx - r * 0.35, by - r * 1.2, r * 0.7, r * 0.45)
    ctx.fillStyle = mix([235, 185, 102], [255, 244, 200], glow)
    ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill()
  }
  ctx.restore()
}

// =========================================================================
// 새 창틀 장면들
// =========================================================================

function drawWindowOcean(ctx, p, t, opts = {}) {
  const m = onto(p.slice(4))
  const e = opts.energy || 0
  ctx.save(); path(ctx, m, rect(0, 0, 1, 1)); ctx.clip()
  // 노을 하늘
  for (let i = 0; i < 10; i++) fill(ctx, m, rect(0, i * 0.058, 1, 0.062), mix([198, 92, 92], [255, 208, 138], i / 9))
  // 해
  const sy = 0.48 + 0.03 * Math.sin(t / 7)
  fill(ctx, m, oval(0.5, sy, 0.22, 0.11), '#ffe6aa', 0.28 + e * 0.15)
  fill(ctx, m, oval(0.5, sy, 0.13, 0.065), '#fff4cf')
  // 노을 띠 구름
  for (let i = 0; i < 3; i++) {
    const x = ((i * 0.42 + t * 0.012) % 1.3) - 0.15
    fill(ctx, m, oval(x, 0.2 + i * 0.09, 0.16, 0.022), '#ffd2b2', 0.65)
  }
  // 바다
  for (let i = 0; i < 9; i++) fill(ctx, m, rect(0, 0.56 + i * 0.05, 1, 0.055), mix([214, 114, 96], [42, 66, 94], i / 8))
  // 반짝이는 수평 물결 반사
  for (let i = 0; i < 10; i++) {
    const y = 0.59 + i * 0.038
    const w = 0.16 + i * 0.025 + Math.sin(t * 2 + i) * 0.04
    const x = 0.5 + Math.sin(t * 1.4 + i * 1.7) * 0.035 - w / 2
    fill(ctx, m, rect(x, y, w, 0.015), '#fff0c4', 0.72 - i * 0.04)
  }
  ctx.restore()
}

function drawWindowPlanets(ctx, p, t, opts = {}) {
  const m = onto(p.slice(4))
  const e = opts.energy || 0
  ctx.save(); path(ctx, m, rect(0, 0, 1, 1)); ctx.clip()
  // 깊은 우주 바탕과 은은한 성운
  fill(ctx, m, rect(0, 0, 1, 1), '#070d1f')
  fill(ctx, m, oval(0.28, 0.3, 0.45, 0.28), '#2c487d', 0.28)
  fill(ctx, m, oval(0.75, 0.72, 0.4, 0.25), '#6e3f5b', 0.24)
  // 별
  for (let i = 0; i < 36; i++) {
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * (1 + noise(i) * 2) + i))
    fill(ctx, m, oval(noise(i * 5 + 1), noise(i * 5 + 2), 0.012, 0.006), i % 4 ? '#fff6dc' : '#b8dcff', tw)
  }
  // 고리 뒷부분
  const px = 0.5, py = 0.48, r = 0.22
  fill(ctx, m, oval(px, py, r * 1.9, r * 0.22), '#e8cf9b', 0.45)
  // 큰 행성 몸체
  fill(ctx, m, oval(px, py, r, r * 0.52), '#d9915d')
  fill(ctx, m, oval(px - r * 0.14, py - r * 0.06, r * 0.75, r * 0.38), '#f0b880', 0.7)
  // 가로 띠
  fill(ctx, m, rect(px - r * 0.9, py - r * 0.08, r * 1.8, r * 0.12), '#b86c43', 0.6)
  // 고리 앞부분 호
  ctx.strokeStyle = '#ffefc8'; ctx.lineWidth = Math.max(2, dist(p[4], p[5]) * 0.028)
  ctx.beginPath()
  for (let i = 0; i <= 18; i++) {
    const ang = (i / 18) * Math.PI
    const pt = m(px + Math.cos(ang) * r * 1.9, py + Math.sin(ang) * r * 0.22)
    if (i === 0) ctx.moveTo(pt[0], pt[1])
    else ctx.lineTo(pt[0], pt[1])
  }
  ctx.stroke()
  // 공전하는 작은 위성 두 개
  const a1 = t * (0.35 + e * 0.2)
  fill(ctx, m, oval(px + Math.cos(a1) * 0.34, py + Math.sin(a1) * 0.22, 0.045, 0.024), '#dfe6f0')
  const a2 = -t * (0.24 + e * 0.15) + 2.2
  fill(ctx, m, oval(px + Math.cos(a2) * 0.4, py + Math.sin(a2) * 0.3, 0.032, 0.017), '#ffd29d')
  ctx.restore()
}

// =========================================================================
// 새 벽 전체 장면들 (검정=빔 투명 활용)
// =========================================================================

let waterBuf
function drawWallWater(ctx, _p, t, opts = {}) {
  if (typeof OffscreenCanvas === 'undefined') return
  const { width: w, height: h } = ctx.canvas
  const e = opts.energy || 0
  const rw = 480, rh = 270
  waterBuf ??= new OffscreenCanvas(rw, rh)
  const c = waterBuf.getContext('2d')
  c.clearRect(0, 0, rw, rh)
  // 가는 물결 여섯 줄. 줄마다 밝은 토막만 천천히 지나가서 벽이 조용하다
  c.lineCap = 'round'
  for (let i = 0; i < 6; i++) {
    const baseY = (i + 0.5) / 6 * rh, at = rw * (0.5 + 0.55 * Math.sin(t * 0.12 + i * 2.1)), g = c.createLinearGradient(at - 190, 0, at + 190, 0)
    g.addColorStop(0, 'rgba(150,226,232,0)'); g.addColorStop(0.5, 'rgba(190,240,242,1)'); g.addColorStop(1, 'rgba(150,226,232,0)')
    c.strokeStyle = g; c.lineWidth = i % 2 ? 1 : 1.5; c.globalAlpha = 0.3 + e * 0.15
    c.beginPath()
    for (let x = 0; x <= rw; x += 8) c[x ? 'lineTo' : 'moveTo'](x, baseY + Math.sin(x * 0.017 + t * 0.35 + i * 1.3) * 7 + Math.sin(x * 0.031 - t * 0.22 + i) * 3)
    c.stroke()
  }
  c.globalAlpha = 1
  withWallClip(ctx, w, h, opts.holes, () => {
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(waterBuf, 0, 0, w, h)
  })
}

function drawWallBricks(ctx, _p, t, opts = {}) {
  const { width: w, height: h } = ctx.canvas
  const e = opts.energy || 0
  const rows = 9, cols = 10
  const bh = h / rows, bw = w / cols
  // 벽돌 면은 검정(빔 투명), 사이 줄눈으로만 따뜻한 금빛이 흘러나온다
  withWallClip(ctx, w, h, opts.holes, () => {
    ctx.save()
    ctx.lineCap = 'round'
    const waveX = ((t * 0.09) % 1.4) - 0.2
    const bright = 0.42 + e * 0.3
    ctx.strokeStyle = '#ffcf7a'
    ctx.lineWidth = Math.max(2.2, h * 0.0045)
    ctx.globalAlpha = clamp(bright * 0.55, 0, 0.85)
    ctx.beginPath()
    for (let r = 0; r <= rows; r++) {
      const y = r * bh
      ctx.moveTo(0, y); ctx.lineTo(w, y)
    }
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (bw * 0.5)
      for (let c = 0; c <= cols; c++) {
        const x = c * bw + off
        if (x > 0 && x < w) { ctx.moveTo(x, r * bh); ctx.lineTo(x, (r + 1) * bh) }
      }
    }
    ctx.stroke()

    // 줄눈을 따라 지나가는 따뜻한 빛줄기
    for (let r = 0; r <= rows; r++) {
      const y = r * bh
      const cx = (waveX + (r * 0.11) % 1) % 1.3 * w - w * 0.15
      const span = w * 0.28
      const g = ctx.createLinearGradient(cx - span, y, cx + span, y)
      g.addColorStop(0, 'rgba(255, 226, 150, 0)')
      g.addColorStop(0.5, `rgba(255, 238, 190, ${clamp(0.75 + e * 0.25, 0, 1)})`)
      g.addColorStop(1, 'rgba(255, 226, 150, 0)')
      ctx.strokeStyle = g
      ctx.lineWidth = Math.max(3, h * 0.0065)
      ctx.globalAlpha = 1
      ctx.beginPath(); ctx.moveTo(cx - span, y); ctx.lineTo(cx + span, y); ctx.stroke()
    }
    ctx.restore()
  })
}

function drawWallStars(ctx, _p, t, opts = {}) {
  const { width: w, height: h } = ctx.canvas
  const e = opts.energy || 0
  withWallClip(ctx, w, h, opts.holes, () => {
    ctx.save()
    for (let i = 0; i < 64; i++) {
      const x = noise(i * 7 + 1) * w
      const y = noise(i * 7 + 2) * h
      const tw = 0.28 + 0.72 * Math.abs(Math.sin(t * (0.7 + noise(i) * 1.4) + i * 2.1)) + e * 0.2
      const r = (i % 7 === 0 ? 4.2 : 1.6 + noise(i + 20) * 2.1) * (h / 720)
      ctx.fillStyle = i % 5 === 0 ? '#cfe6ff' : '#fff6dc'
      ctx.globalAlpha = clamp(tw, 0, 1)
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
      if (i % 7 === 0) {
        ctx.strokeStyle = '#fff6dc'; ctx.lineWidth = Math.max(1, r * 0.35)
        ctx.beginPath()
        ctx.moveTo(x - r * 2.4, y); ctx.lineTo(x + r * 2.4, y)
        ctx.moveTo(x, y - r * 2.4); ctx.lineTo(x, y + r * 2.4)
        ctx.stroke()
      }
    }
    ctx.restore()
  })
}

// =========================================================================
// 새 자유 모양(free: 3~12점 다각형) 장면들
// =========================================================================

function drawFreeStained(ctx, p, t, opts = {}) {
  if (p.length < 3) return
  const e = opts.energy || 0
  const cx = p.reduce((s, q) => s + q[0], 0) / p.length
  const cy = p.reduce((s, q) => s + q[1], 0) / p.length
  const palette = ['#f2b84b', '#3a9da3', '#d95b5b', '#fff0c4', '#4d65a8', '#e58f5c']
  ctx.save()
  poly(ctx, p); ctx.clip()
  // 중심에서 부채꼴 조각 + 안쪽 링으로 색유리 창처럼 나눔
  const midRing = p.map(q => lerp(q, [cx, cy], 0.48))
  for (let i = 0; i < p.length; i++) {
    const j = (i + 1) % p.length
    const shine = 0.8 + 0.2 * Math.sin(t * 0.9 + i * 1.4) + e * 0.15
    ctx.globalAlpha = clamp(shine, 0.65, 1)
    ctx.fillStyle = palette[i % palette.length]
    poly(ctx, [p[i], p[j], midRing[j], midRing[i]]); ctx.fill()
    ctx.fillStyle = palette[(i + 2) % palette.length]
    poly(ctx, [midRing[i], midRing[j], [cx, cy]]); ctx.fill()
  }
  // 굵은 납선
  ctx.globalAlpha = 1; ctx.strokeStyle = '#181415'; ctx.lineWidth = 3.5; ctx.lineJoin = 'round'
  for (let i = 0; i < p.length; i++) {
    const j = (i + 1) % p.length
    ctx.beginPath(); ctx.moveTo(...p[i]); ctx.lineTo(...p[j]); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(...p[i]); ctx.lineTo(cx, cy); ctx.stroke()
  }
  poly(ctx, midRing); ctx.stroke()
  poly(ctx, p); ctx.lineWidth = 5; ctx.stroke()
  ctx.restore()
}

function drawFreePaper(ctx, p, t, opts = {}) {
  if (p.length < 3) return
  const e = opts.energy || 0
  const xs = p.map(q => q[0]), ys = p.map(q => q[1])
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0
  const colors = ['#f3e9d6', '#33706e', '#d67d58', '#e8b96d']
  ctx.save()
  poly(ctx, p); ctx.clip()
  ctx.fillStyle = '#244746'
  ctx.fillRect(x0 - 2, y0 - 2, w + 4, h + 4)
  // 겹쳐 오린 종이 물결 띠
  const bands = 5
  const drift = Math.sin(t * (0.7 + e * 0.5)) * (w * 0.03)
  for (let i = 0; i < bands; i++) {
    const by = y0 + (i / bands) * h
    ctx.fillStyle = colors[i % colors.length]
    ctx.beginPath()
    ctx.moveTo(x0 - 10, y0 + h + 10)
    for (let k = 0; k <= 12; k++) {
      const px = x0 + (k / 12) * w
      const py = by + Math.sin(k * 0.9 + i * 1.4 + t * 0.6) * (h * 0.06) + drift * (i % 2 ? 0.4 : -0.4)
      ctx.lineTo(px, py)
    }
    ctx.lineTo(x0 + w + 10, y0 + h + 10)
    ctx.closePath(); ctx.fill()
    // 얇은 종이 그림자 선
    ctx.strokeStyle = 'rgba(20,16,14,0.28)'; ctx.lineWidth = 2; ctx.stroke()
  }
  ctx.restore()
}

function drawFreeGlow(ctx, p, t, opts = {}) {
  if (p.length < 3) return
  traceGlowLoop(ctx, p, t, opts.energy || 0)
}

// =========================================================================
// 새 둥근 것(round: 위, 오른쪽, 아래, 왼쪽 네 점 타원) 장면들
// =========================================================================

function drawRoundMoon(ctx, p, t, opts = {}) {
  if (p.length < 4) return
  const { map } = fitEllipse(p)
  const e = opts.energy || 0
  ctx.save()
  ellipsePath(ctx, map); ctx.clip()
  fill(ctx, map, rect(-1.1, -1.1, 2.2, 2.2), '#e8e0cc')
  // 왼쪽 위에서 비치는 빛 + 오른쪽 아래 은은한 그림자
  fill(ctx, map, oval(-0.22, -0.22, 0.9, 0.9), '#fff8e6', clamp(0.45 + 0.1 * Math.sin(t) + e * 0.2, 0, 0.8))
  fill(ctx, map, oval(0.45, 0.42, 0.82, 0.82), '#aba292', 0.32)
  // 분화구 무늬
  for (const [x, y, r] of [[-0.25, 0.18, 0.22], [0.22, -0.26, 0.18], [0.3, 0.22, 0.14], [-0.34, -0.32, 0.12], [0.02, 0.48, 0.15]]) {
    fill(ctx, map, oval(x, y, r, r), '#c2b8a5', 0.55)
    fill(ctx, map, oval(x + r * 0.18, y + r * 0.18, r * 0.72, r * 0.72), '#dfd6c2', 0.45)
  }
  ctx.restore()
}

function drawRoundClock(ctx, p, _t, opts = {}) {
  if (p.length < 4) return
  const { map, rx, ry } = fitEllipse(p)
  const rad = Math.min(rx, ry)
  const now = opts.now instanceof Date ? opts.now : new Date()
  const sec = now.getSeconds() + now.getMilliseconds() / 1000
  const min = now.getMinutes() + sec / 60
  const hr = (now.getHours() % 12) + min / 60

  ctx.save()
  ellipsePath(ctx, map); ctx.clip()
  fill(ctx, map, rect(-1.1, -1.1, 2.2, 2.2), '#f6efd9')
  // 눈금 12개 (글자 없음)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2
    const major = i % 3 === 0
    strokeLine(ctx, map, [Math.cos(a) * (major ? 0.72 : 0.80), Math.sin(a) * (major ? 0.72 : 0.80)],
      [Math.cos(a) * 0.90, Math.sin(a) * 0.90], '#2c2623', major ? Math.max(3, rad * 0.06) : Math.max(1.6, rad * 0.03))
  }
  // 시침 · 분침 · 초침
  const hand = (ang, len, col, w) => {
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(...map(-Math.cos(ang) * 0.08, -Math.sin(ang) * 0.08))
    ctx.lineTo(...map(Math.cos(ang) * len, Math.sin(ang) * len))
    ctx.stroke()
  }
  hand((hr / 12) * Math.PI * 2 - Math.PI / 2, 0.50, '#2c2623', Math.max(3.5, rad * 0.075))
  hand((min / 60) * Math.PI * 2 - Math.PI / 2, 0.74, '#2c2623', Math.max(2.5, rad * 0.05))
  hand((sec / 60) * Math.PI * 2 - Math.PI / 2, 0.82, '#c85c48', Math.max(1.5, rad * 0.025))
  fill(ctx, map, oval(0, 0, 0.07, 0.07), '#2c2623')
  // 바깥 테두리
  ellipsePath(ctx, map)
  ctx.strokeStyle = '#3c322b'; ctx.lineWidth = Math.max(3, rad * 0.08); ctx.stroke()
  ctx.restore()
}

function drawRoundVinyl(ctx, p, t, opts = {}) {
  if (p.length < 4) return
  const { map, rx, ry } = fitEllipse(p)
  const rad = Math.min(rx, ry)
  const spin = t * (1.2 + (opts.energy || 0) * 1.1)
  ctx.save()
  ellipsePath(ctx, map); ctx.clip()
  fill(ctx, map, rect(-1.1, -1.1, 2.2, 2.2), '#17171a')
  // 회전하는 빛 반사 쐐기
  for (const off of [0, Math.PI]) {
    const a0 = spin * 0.35 + off, a1 = a0 + 0.45
    fill(ctx, map, [[0, 0], [Math.cos(a0), Math.sin(a0)], [Math.cos((a0 + a1) / 2), Math.sin((a0 + a1) / 2)], [Math.cos(a1), Math.sin(a1)]], '#ffffff', 0.14)
  }
  // 동심원 소리 골
  ctx.strokeStyle = '#3a3a40'; ctx.lineWidth = Math.max(1, rad * 0.016)
  for (let r = 0.44; r <= 0.90; r += 0.10) {
    ellipsePath(ctx, (u, v) => map(u * r, v * r))
    ctx.stroke()
  }
  // 가운데 라벨 (글자 없음)
  fill(ctx, map, oval(0, 0, 0.34, 0.34), '#d96d4f')
  fill(ctx, map, [[Math.cos(spin) * -0.32, Math.sin(spin) * -0.32], [Math.cos(spin) * 0.32, Math.sin(spin) * 0.32], [Math.cos(spin + 0.35) * 0.32, Math.sin(spin + 0.35) * 0.32], [Math.cos(spin + 0.35) * -0.32, Math.sin(spin + 0.35) * -0.32]], '#f6ddb0', 0.72)
  fill(ctx, map, oval(0, 0, 0.06, 0.06), '#111113')
  ctx.restore()
}

// =========================================================================
// 약속.md 내보내기
// =========================================================================

export const SCENES = {
  box: [
    { id: 'house', name: '불 켜지는 집', draw: drawBoxHouse },
    { id: 'fireplace', name: '장작 타는 벽난로', draw: drawBoxFireplace },
    { id: 'aquarium', name: '물고기 어항', draw: drawBoxAquarium },
    { id: 'diorama', name: '작은 방', draw: drawBoxDiorama },
    { id: 'glow', name: '빛나는 테두리', draw: drawBoxGlow }
  ],
  frame: [
    { id: 'photo', name: '사진 액자', draw: drawFramePhoto },
    { id: 'landscape', name: '살아 움직이는 풍경화', draw: drawFrameLandscape },
    { id: 'nightsky', name: '밤하늘 창', draw: drawFrameNightsky }
  ],
  shelf: [
    { id: 'snow', name: '쌓이는 눈', draw: drawShelfSnow },
    { id: 'vine', name: '덩굴과 꽃', draw: drawShelfVine },
    { id: 'bulbs', name: '작은 전구 줄', draw: drawShelfBulbs }
  ],
  window: [
    { id: 'alley', name: '비 오는 골목', draw: drawWindowAlley },
    { id: 'ocean', name: '노을 바다', draw: drawWindowOcean },
    { id: 'planets', name: '천천히 도는 행성', draw: drawWindowPlanets }
  ],
  wall: [
    { id: 'leaves', name: '나뭇잎 그림자', draw: drawWallLeaves },
    { id: 'water', name: '물결 빛', draw: drawWallWater },
    { id: 'bricks', name: '벽돌 사이로 흐르는 빛', draw: drawWallBricks },
    { id: 'stars', name: '은은한 별', draw: drawWallStars }
  ],
  free: [
    { id: 'stained', name: '색유리', draw: drawFreeStained },
    { id: 'paper', name: '종이 무늬', draw: drawFreePaper },
    { id: 'glow', name: '빛나는 테두리', draw: drawFreeGlow }
  ],
  round: [
    { id: 'moon', name: '달', draw: drawRoundMoon },
    { id: 'clock', name: '시계', draw: drawRoundClock },
    { id: 'vinyl', name: '레코드판', draw: drawRoundVinyl }
  ]
}

export const MOODS = [
  {
    id: 'winter',
    name: '겨울밤',
    scenes: { box: 'fireplace', frame: 'nightsky', shelf: 'snow', window: 'alley', wall: 'stars', free: 'glow', round: 'moon' }
  },
  {
    id: 'forest',
    name: '숲속',
    scenes: { box: 'house', frame: 'landscape', shelf: 'vine', window: 'alley', wall: 'leaves', free: 'paper', round: 'clock' }
  },
  {
    id: 'ocean',
    name: '바닷속',
    scenes: { box: 'aquarium', frame: 'landscape', shelf: 'bulbs', window: 'ocean', wall: 'water', free: 'stained', round: 'moon' }
  },
  {
    id: 'attic',
    name: '다락방',
    scenes: { box: 'diorama', frame: 'photo', shelf: 'bulbs', window: 'planets', wall: 'bricks', free: 'stained', round: 'vinyl' }
  }
]
