// 흩어진 사진 맞추기 (퍼즐) 놀이 모드
// 약속.md의 모드 모양: info, create({ game, objects, photo, seed, options })

export const info = {
  id: 'puzzle',
  name: '흩어진 사진 맞추기',
  line: '액자에서 흩어진 조각을 주워 다시 맞춰요',
  keys: { triangle: '조각 줍기, 액자에 끼우기', l1: '든 조각 돌리기', r2: '줄 쏘기, 조각을 들면 액자로' }
}

const VALID_COUNTS = [4, 6, 9]
const SCATTER_TIME = 0.85
const BOUNCE_TIME = 0.36
const FLASH_TIME = 0.45
const CELEBRATE_TIME = 1.5
const BLEED = 0.14 // 찢어진 가장자리 여백 (칸 크기 대비)

// 벽에 그리는 단추 이름. 조이스틱이 이어져 있으면 그 이름, 아니면 자판 이름
const keyName = (pad, key) => typeof navigator !== 'undefined' && [...(navigator.getGamepads?.() || [])].some(Boolean) ? pad : key

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

// 씨앗 기반 난수기 (mulberry32). 전역 상태나 Math.random을 쓰지 않는다.
function makeRng(seed) {
  let a = (seed ?? 1) >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeCanvas(w, h) {
  if (typeof document !== 'undefined' && document.createElement) {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    return c
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h)
  return null
}

// objects에서 액자 하나를 찾고, 없으면 벽 가운데 빈 액자를 만든다.
function resolveFrame(objects, photo, aspect) {
  const list = Array.isArray(objects) ? objects : []
  const raw = list.find(o => o && o.kind === 'frame')
  if (raw) {
    let x, y, w, h
    if (Array.isArray(raw.pts) && raw.pts.length >= 4) {
      const xs = raw.pts.map(p => p[0])
      const ys = raw.pts.map(p => p[1])
      x = Math.min(...xs)
      y = Math.min(...ys)
      w = Math.max(...xs) - x
      h = Math.max(...ys) - y
      // decor.js 액자의 안쪽 여백(0.14 * min)과 맞춘다
      const inset = 0.14 * Math.min(w * aspect, h)
      const ix = inset / aspect
      x += ix; y += inset; w -= ix * 2; h -= inset * 2
    } else if ([raw.x, raw.y, raw.w, raw.h].every(Number.isFinite)) {
      ;({ x, y, w, h } = raw)
    }
    if (w > 0.04 && h > 0.04) {
      return { x, y, w, h, synthetic: false }
    }
  }
  // 빈 액자: 사진 비율을 지키되 화면에 맞게 벽 가운데 둔다
  const pAspect = photo?.width > 0 && photo?.height > 0
    ? clamp(photo.width / photo.height, 0.6, 1.9)
    : 0.8
  let h = 0.36
  let w = (h * pAspect) / aspect
  if (w > 0.42) {
    w = 0.42
    h = (w * aspect) / pAspect
  }
  return { x: 0.5 - w / 2, y: 0.38 - h / 2, w, h, synthetic: true }
}

function objectRects(objects) {
  const rects = []
  for (const o of Array.isArray(objects) ? objects : []) {
    if (!o || o.kind === 'wall' || o.kind === 'shelf') continue
    if (Array.isArray(o.pts) && o.pts.length >= 4) {
      const xs = o.pts.map(p => p[0])
      const ys = o.pts.map(p => p[1])
      rects.push({
        kind: o.kind,
        x: Math.min(...xs),
        y: Math.min(...ys),
        w: Math.max(...xs) - Math.min(...xs),
        h: Math.max(...ys) - Math.min(...ys)
      })
    }
  }
  return rects
}

function hitRect(px, py, r, padX = 0, padY = 0) {
  return px > r.x - padX && px < r.x + r.w + padX && py > r.y - padY && py < r.y + r.h + padY
}

function distToRect(px, py, r, aspect) {
  const cx = clamp(px, r.x, r.x + r.w)
  const cy = clamp(py, r.y, r.y + r.h)
  return Math.hypot((px - cx) * aspect, py - cy)
}

function gridFor(count, pixelAspect) {
  if (count === 9) return [3, 3]
  if (count === 6) return pixelAspect >= 1 ? [3, 2] : [2, 3]
  return [2, 2]
}

// 종이 찢은 가장자리 한 변 (0→1, 양 끝은 0)
function tearLine(rng, segs = 8, amp = 0.065) {
  const pts = [[0, 0]]
  for (let i = 1; i < segs; i++) {
    const t = i / segs + (rng() - 0.5) * (0.35 / segs)
    const offset = (rng() - 0.5) * 2 * amp
    pts.push([clamp(t, 0.04, 0.96), offset])
  }
  pts.push([1, 0])
  return pts
}

function buildCellPolygons(cols, rows, rng) {
  const hEdges = Array.from({ length: rows - 1 }, () =>
    Array.from({ length: cols }, () => tearLine(rng, 8, 0.07))
  )
  const vEdges = Array.from({ length: rows }, () =>
    Array.from({ length: cols - 1 }, () => tearLine(rng, 8, 0.07))
  )
  const rough = (x0, y0, x1, y1, edge) => {
    const dx = x1 - x0, dy = y1 - y0
    const nx = -dy, ny = dx
    return edge.map(([t, o]) => [x0 + dx * t + nx * o, y0 + dy * t + ny * o])
  }
  const straight = (x0, y0, x1, y1) => [[x0, y0], [x1, y1]]
  const polys = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // 칸 내부 좌표(0~1)에서 시계 방향
      const top = r === 0
        ? straight(0, 0, 1, 0)
        : rough(0, 0, 1, 0, hEdges[r - 1][c])
      const right = c === cols - 1
        ? straight(1, 0, 1, 1)
        : rough(1, 0, 1, 1, [...vEdges[r][c]].reverse().map(([t, o]) => [1 - t, -o]))
      const bottom = r === rows - 1
        ? straight(1, 1, 0, 1)
        : rough(1, 1, 0, 1, [...hEdges[r][c]].reverse().map(([t, o]) => [1 - t, -o]))
      const left = c === 0
        ? straight(0, 1, 0, 0)
        : rough(0, 1, 0, 0, vEdges[r][c - 1])
      polys.push([...top, ...right.slice(1), ...bottom.slice(1), ...left.slice(1)])
    }
  }
  return polys
}

// decor.js의 '내 사진'(sunset)과 같은 톤의 기본 그림
function drawDefaultSunset(ctx, w, h) {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65)
  sky.addColorStop(0, '#ee8c5c')
  sky.addColorStop(1, '#fac48c')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h * 0.66)

  // 은은한 수평 띠 (decor.js 계조 느낌)
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,240,196,0.06)' : 'rgba(180,90,72,0.05)'
    ctx.fillRect(0, (i / 10) * h * 0.62, w, h * 0.055)
  }

  // 해와 빛번짐
  const sx = w * 0.68, sy = h * 0.28, sr = Math.min(w, h) * 0.135
  const glow = ctx.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 2.1)
  glow.addColorStop(0, 'rgba(255,240,196,0.45)')
  glow.addColorStop(1, 'rgba(255,240,196,0)')
  ctx.fillStyle = glow
  ctx.beginPath(); ctx.arc(sx, sy, sr * 2.1, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#fff0c4'
  ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill()

  // 먼 산 / 앞 산 능선
  ctx.fillStyle = '#756689'
  ctx.beginPath()
  ctx.moveTo(0, h * 0.63)
  ctx.lineTo(w * 0.16, h * 0.45)
  ctx.lineTo(w * 0.36, h * 0.56)
  ctx.lineTo(w * 0.56, h * 0.42)
  ctx.lineTo(w * 0.82, h * 0.54)
  ctx.lineTo(w, h * 0.48)
  ctx.lineTo(w, h * 0.66)
  ctx.lineTo(0, h * 0.66)
  ctx.closePath(); ctx.fill()

  ctx.fillStyle = '#5b5478'
  ctx.beginPath()
  ctx.moveTo(0, h * 0.64)
  ctx.lineTo(w * 0.26, h * 0.41)
  ctx.lineTo(w * 0.46, h * 0.56)
  ctx.lineTo(w * 0.7, h * 0.39)
  ctx.lineTo(w, h * 0.61)
  ctx.lineTo(w, h * 0.7)
  ctx.lineTo(0, h * 0.7)
  ctx.closePath(); ctx.fill()

  // 바다와 윤슬
  const sea = ctx.createLinearGradient(0, h * 0.62, 0, h)
  sea.addColorStop(0, '#d67a6c')
  sea.addColorStop(1, '#964e5c')
  ctx.fillStyle = sea
  ctx.fillRect(0, h * 0.62, w, h * 0.38)

  ctx.fillStyle = 'rgba(255,240,196,0.72)'
  const widths = [0.22, 0.17, 0.26, 0.13, 0.2, 0.11, 0.16]
  for (let i = 0; i < widths.length; i++) {
    const bw = w * widths[i]
    const bx = sx - bw / 2 + (i % 2 ? 4 : -3)
    const by = h * (0.665 + i * 0.044)
    ctx.globalAlpha = 0.82 - i * 0.08
    ctx.fillRect(bx, by, bw, Math.max(2, h * 0.015))
  }
  ctx.globalAlpha = 1
}

function bakeSourcePhoto(photo, pixelAspect) {
  const maxSide = 480
  const w = pixelAspect >= 1 ? maxSide : Math.max(180, Math.round(maxSide * pixelAspect))
  const h = pixelAspect >= 1 ? Math.max(180, Math.round(maxSide / pixelAspect)) : maxSide
  const c = makeCanvas(w, h)
  if (!c) return null
  const ctx = c.getContext('2d')
  const drawable = photo && photo.width > 0 && photo.height > 0 &&
    (typeof photo.getContext === 'function' || photo.tagName === 'IMG' ||
     photo.constructor?.name === 'ImageBitmap' || photo.constructor?.name === 'HTMLImageElement' ||
     photo.constructor?.name === 'HTMLCanvasElement' || photo.constructor?.name === 'OffscreenCanvas')
  if (drawable) {
    // 사진 비율을 지켜 가운데 맞춤(cover)으로 그린다
    const k = Math.min(photo.width / w, photo.height / h)
    const sw = k * w, sh = k * h
    const ox = (photo.width - sw) / 2, oy = (photo.height - sh) / 2
    ctx.drawImage(photo, ox, oy, sw, sh, 0, 0, w, h)
  } else {
    drawDefaultSunset(ctx, w, h)
  }
  return c
}

function tracePoly(ctx, poly, ox, oy, cw, ch) {
  ctx.beginPath()
  for (let i = 0; i < poly.length; i++) {
    const px = ox + poly[i][0] * cw
    const py = oy + poly[i][1] * ch
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

function bakePieceCanvas(src, cols, rows, col, row, poly) {
  if (!src) return null
  const cw = src.width / cols
  const ch = src.height / rows
  const bx = cw * BLEED
  const by = ch * BLEED
  const pw = Math.ceil(cw + bx * 2)
  const ph = Math.ceil(ch + by * 2)
  const c = makeCanvas(pw, ph)
  if (!c) return null
  const ctx = c.getContext('2d')

  // 어두운 벽에서도 또렷하게 보이는 따뜻한 종이 찢은 테두리
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  tracePoly(ctx, poly, bx, by, cw, ch)
  ctx.strokeStyle = 'rgba(18, 12, 10, 0.55)'
  ctx.lineWidth = Math.max(4, Math.min(cw, ch) * 0.045)
  ctx.stroke()
  ctx.strokeStyle = '#f3e9d6'
  ctx.lineWidth = Math.max(2, Math.min(cw, ch) * 0.022)
  ctx.stroke()
  ctx.restore()

  // 찢은 윤곽 안쪽으로 원본 사진 조각을 잘라 그린다
  ctx.save()
  tracePoly(ctx, poly, bx, by, cw, ch)
  ctx.clip()
  ctx.drawImage(
    src,
    col * cw - bx,
    row * ch - by,
    cw + bx * 2,
    ch + by * 2,
    0,
    0,
    pw,
    ph
  )
  ctx.restore()

  return c
}

// 흩어 놓을 자리 고르기: 모두 canReach로 닿고, 서로 겹치지 않으며, 액자/물건 테두리에 안 가린다.
function pickScatterSpots({ count, frame, objects, platforms, pw, ph, aspect, canReach, rng }) {
  const halfW = pw * 0.52
  const halfH = ph * 0.52
  const pieceSize = Math.max(pw * aspect, ph)
  const outerBorder = 0.16 * Math.min(frame.w * aspect, frame.h)
  const framePadX = halfW * 1.18 + outerBorder / aspect
  const framePadY = halfH * 1.18 + outerBorder
  const bodyRects = objectRects(objects).filter(r => r.kind !== 'frame')
  const candidates = []

  // 1) 물건 윗선(선반·상자·창틀) 위 자리 (끝 모서리를 피해 안쪽에 앉힘)
  for (const p of platforms) {
    const lo = Math.max(0.06, Math.min(p.x1, p.x2))
    const hi = Math.min(0.94, Math.max(p.x1, p.x2))
    const span = hi - lo
    if (span < pw * 0.7) continue
    const pad = Math.min(span * 0.14, pw * 0.45)
    const inLo = lo + pad, inHi = hi - pad
    const inSpan = Math.max(0, inHi - inLo)
    const steps = Math.max(2, Math.floor(inSpan / (pw * 0.9)))
    for (let i = 0; i <= steps; i++) {
      const x = inSpan > 0 ? inLo + (inSpan * i) / steps : (lo + hi) / 2
      const t = (x - p.x1) / (p.x2 - p.x1 || 1)
      const ly = p.y1 + (p.y2 - p.y1) * t
      candidates.push({ x, y: ly - halfH - 0.005, onPlatform: true })
    }
  }

  // 2) 벽과 바닥 쪽 고른 격자 + 작은 무작위 흔들림
  const gx = 9, gy = 6
  for (let j = 0; j < gy; j++) {
    for (let i = 0; i < gx; i++) {
      const x = 0.08 + ((i + 0.5 + (rng() - 0.5) * 0.45) / gx) * 0.84
      const y = 0.16 + ((j + 0.5 + (rng() - 0.5) * 0.4) / gy) * 0.75
      candidates.push({ x, y, onPlatform: false })
    }
  }

  // 필터: 화면 안, 액자 밖, 물건 안쪽 아님, canReach(rope+wings) 가능
  const valid = candidates.filter(c => {
    if (c.x < 0.05 + halfW * 0.6 || c.x > 0.95 - halfW * 0.6) return false
    if (c.y < 0.10 + halfH * 0.6 || c.y > 0.95 - halfH * 0.6) return false
    if (hitRect(c.x, c.y, frame, framePadX, framePadY)) return false
    if (!c.onPlatform && bodyRects.some(r => hitRect(c.x, c.y, r, halfW * 0.45, halfH * 0.45))) return false
    if (canReach && !canReach({ x: c.x, y: c.y }, { rope: true, wings: true })) return false
    return true
  })

  // 섞기 (seed 난수)
  for (let i = valid.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[valid[i], valid[j]] = [valid[j], valid[i]]
  }

  // 높은 자리(줄/날개가 있어야 쉬운 곳)와 낮은 자리를 나눈다
  const isHigh = c => (canReach ? !canReach({ x: c.x, y: c.y }, { rope: false, wings: false }) : c.y < 0.52)
  const high = valid.filter(isHigh)
  const easy = valid.filter(c => !isHigh(c))
  const wantHigh = Math.min(high.length, count >= 6 ? Math.round(count * 0.4) : 1)

  const chosen = []
  const farEnough = (cand, minD) => chosen.every(p => Math.hypot((cand.x - p.x) * aspect, cand.y - p.y) >= minD)

  const fillFrom = (pool, limit, minD) => {
    for (const c of pool) {
      if (chosen.length >= limit) break
      if (farEnough(c, minD)) chosen.push(c)
    }
  }

  const scales = [1.22, 1.05, 0.92, 0.80, 0.68]
  for (const k of scales) {
    if (chosen.length >= count) break
    const minD = pieceSize * k
    // 먼저 높은 자리, 그다음 물건 위, 마지막으로 나머지 낮은 자리
    if (chosen.length < wantHigh) fillFrom(high, wantHigh, minD)
    fillFrom(easy.filter(c => c.onPlatform), count, minD)
    fillFrom(easy, count, minD)
    fillFrom(high, count, minD)
  }

  // 정말 좁은 방이라 부족하면 마지막 안전망: 바닥 좌우로 고르게 배치
  if (chosen.length < count) {
    for (let i = 0; chosen.length < count && i < 40; i++) {
      const x = 0.08 + ((i + 0.5) / Math.max(count, 6)) * 0.84
      const y = i % 2 === 0 ? 0.88 - halfH * 0.5 : 0.72
      const pt = { x: clamp(x, 0.06, 0.94), y }
      if (!hitRect(pt.x, pt.y, frame, halfW * 0.8, halfH * 0.8) &&
          (!canReach || canReach(pt, { rope: true, wings: true })) &&
          farEnough(pt, pieceSize * 0.55)) {
        chosen.push(pt)
      }
    }
  }

  return chosen.slice(0, count)
}

export function create({ game, objects = [], photo = null, seed = 1, options = {} } = {}) {
  const aspect = game?.state?.aspect > 0 ? game.state.aspect : 16 / 9
  const countRaw = Number(options?.count ?? options?.pieces)
  const count = VALID_COUNTS.includes(countRaw) ? countRaw : 4
  const rng = makeRng(seed)

  const frame = resolveFrame(objects, photo, aspect)
  const pixelAspect = (frame.w * aspect) / frame.h
  const [cols, rows] = gridFor(count, pixelAspect)
  const pw = frame.w / cols
  const ph = frame.h / rows
  const polys = buildCellPolygons(cols, rows, rng)
  const srcCanvas = bakeSourcePhoto(photo, pixelAspect)

  const canReach = typeof game?.canReach === 'function'
    ? (pt, opt) => game.canReach(pt, opt)
    : null
  const spots = pickScatterSpots({
    count,
    frame,
    objects,
    platforms: Array.isArray(game?.platforms) ? game.platforms : [],
    pw,
    ph,
    aspect,
    canReach,
    rng
  })

  // 초기 회전(0~3 × 90도). 4조각 이상이면 최소 한 조각은 돌아가 있어 L1(C) 회전을 바로 겪게 한다.
  const rots = Array.from({ length: count }, () => Math.floor(rng() * 4))
  if (count >= 4 && rots.every(r => r === 0)) rots[Math.floor(rng() * count)] = 1

  const pieces = []
  for (let i = 0; i < count; i++) {
    const col = i % cols
    const row = Math.floor(i / cols)
    const slotX = frame.x + (col + 0.5) * pw
    const slotY = frame.y + (row + 0.5) * ph
    const spot = spots[i] || { x: clamp(0.12 + (i / count) * 0.76, 0.08, 0.92), y: 0.85 }
    pieces.push({
      id: i,
      col,
      row,
      w: pw,
      h: ph,
      slotX,
      slotY,
      x: spot.x,
      y: spot.y,
      rot: rots[i],
      dispRot: rots[i] * (Math.PI / 2),
      placed: false,
      poly: polys[i],
      canvas: bakePieceCanvas(srcCanvas, cols, rows, col, row, polys[i]),
      snapFlash: 0,
      scatterFromX: slotX,
      scatterFromY: slotY,
      spinStart: (rng() - 0.5) * Math.PI * 1.4
    })
  }

  let carryingId = null
  let scatter = 0
  let clock = 0
  let bounce = 0
  let celebrate = 0
  let won = false
  let hint = ''
  let hintTimer = 0
  let disposed = false
  let prevGreet = false
  let prevRoll = false
  let eventTick = -1
  let tick = 0

  function getBody() {
    if (typeof game?.body === 'function') return game.body()
    const s = game?.state || { x: 0.5, y: 1 }
    const h = 0.125
    const w = (h * 0.68) / aspect
    return { x: s.x - w / 2, y: s.y - h, w, h }
  }

  function getHand() {
    if (typeof game?.hand === 'function') return game.hand()
    const b = getBody()
    const f = game?.state?.facing ?? 1
    return [b.x + b.w / 2 + f * b.w * 0.45, b.y + b.h * 0.45]
  }

  function grabCenter() {
    const b = getBody()
    const [hx, hy] = getHand()
    return [(b.x + b.w / 2 + hx) / 2, (b.y + b.h / 2 + hy) / 2]
  }

  // 조각을 들면 줄이 액자 윗변에 먼저 걸린다. 벽에 그린 액자는 윗변이 없으니 그 아래에서 화면 맨 위에 건다.
  const own = (Array.isArray(objects) ? objects : []).find(o => o?.kind === 'frame')?.pts
  const top = !frame.synthetic && own ? (game?.platforms || []).findIndex(l => [own[0], own[1]].every(([x, y]) => [[l.x1, l.y1], [l.x2, l.y2]].some(p => Math.hypot(p[0] - x, p[1] - y) < 1e-6))) : -1
  const ropeTo = top >= 0 ? { plat: top } : { x1: frame.x, x2: frame.x + frame.w }
  // 조각을 든 동안에는 L1이 조각만 돌린다. 몸은 구르지 않는다.
  const aimRope = on => { if (game?.state) { game.state.ropeTo = on ? ropeTo : null; game.state.busyHands = on } }

  const pieceSize = Math.max(pw * aspect, ph)
  const pickDist = Math.max(0.115, pieceSize * 0.92)
  const snapSlotDist = Math.max(0.12, pieceSize * 0.95)
  const snapFrameDist = Math.max(0.095, pieceSize * 0.65)

  function nearestLoose() {
    const [gx, gy] = grabCenter()
    let best = null, bestD = pickDist
    for (const p of pieces) {
      if (p.placed || p.id === carryingId) continue
      const d = Math.hypot((p.x - gx) * aspect, p.y - gy)
      if (d <= bestD) { best = p; bestD = d }
    }
    return best
  }

  function carriedPiece() {
    return carryingId === null ? null : pieces[carryingId]
  }

  function nearFrame(p) {
    const [gx, gy] = grabCenter()
    const dFrame = distToRect(gx, gy, frame, aspect)
    const dSlot = Math.hypot((p.slotX - gx) * aspect, p.slotY - gy)
    return dFrame <= snapFrameDist || dSlot <= snapSlotDist
  }

  function nearestSlotToGrab() {
    const [gx, gy] = grabCenter()
    let best = pieces[0], bestD = Infinity
    for (const p of pieces) {
      const d = Math.hypot((p.slotX - gx) * aspect, p.slotY - gy)
      if (d < bestD) { best = p; bestD = d }
    }
    return { slot: best, dist: bestD }
  }

  let wrong = false // 지금 안내가 잘못 끼웠다는 말인지
  function showHint(text, sec = 2.0, bad = false) {
    hint = text
    wrong = bad
    hintTimer = sec
  }

  function doRoll() {
    if (disposed || won) return
    const p = carriedPiece()
    if (!p) return
    p.rot = (p.rot + 1) % 4
    showHint(p.rot === 0 ? '바른 방향이에요. 액자에 끼워 보세요' : '', 1.6)
  }

  function doGreet() {
    if (disposed || won) return
    const held = carriedPiece()
    if (!held) {
      const target = nearestLoose()
      if (!target) return
      carryingId = target.id
      aimRope(true)
      target.dispRot = target.rot * (Math.PI / 2)
      showHint(target.rot === 0 ? '액자 앞에서 세모(F)로 끼우세요' : 'L1(C)로 돌려 액자 앞에서 끼우세요', 2.4)
      return
    }
    if (!nearFrame(held)) return

    if (held.rot !== 0) {
      bounce = BOUNCE_TIME
      showHint('방향이 안 맞아요. L1(C)로 돌려 보세요', 2.0, true)
      return
    }

    const { slot: closest } = nearestSlotToGrab()
    const [gx, gy] = grabCenter()
    const dMatch = Math.hypot((held.slotX - gx) * aspect, held.slotY - gy)
    const slotTol = Math.min(pw * aspect, ph) * 0.65
    if (closest.id !== held.id && dMatch > slotTol) {
      bounce = BOUNCE_TIME
      showHint('이 칸이 아니에요. 빛나는 칸으로 가세요', 2.0, true)
      return
    }

    held.placed = true
    held.snapFlash = FLASH_TIME
    carryingId = null
    aimRope(false)
    hint = ''
    hintTimer = 0
    if (pieces.every(p => p.placed)) {
      won = true
      celebrate = CELEBRATE_TIME
    }
  }

  function onEvent(e) {
    if (disposed || !e) return
    const type = typeof e === 'string' ? e : (e.type || e.action || '')
    if (type === 'greet' || type === 'pick' || type === 'interact' || type === 'triangle') {
      eventTick = tick
      doGreet()
    } else if (type === 'roll' || type === 'rotate' || type === 'l1') {
      eventTick = tick
      doRoll()
    }
  }

  function update(dt, input = {}) {
    if (disposed || !(dt > 0)) return
    tick++
    const step = Math.min(dt, 0.1)
    clock += step
    if (scatter < SCATTER_TIME) scatter = Math.min(SCATTER_TIME, scatter + step)
    if (bounce > 0) bounce = Math.max(0, bounce - step)
    if (celebrate > 0) celebrate = Math.max(0, celebrate - step)
    if (hintTimer > 0) {
      hintTimer -= step
      if (hintTimer <= 0) hint = ''
    }

    for (const p of pieces) {
      if (p.snapFlash > 0) p.snapFlash = Math.max(0, p.snapFlash - step)
      // 회전 애니메이션(항상 시계 방향으로 부드럽게)
      const target = p.rot * (Math.PI / 2)
      let diff = ((target - p.dispRot + Math.PI) % (Math.PI * 2)) - Math.PI
      if (diff < -Math.PI) diff += Math.PI * 2
      p.dispRot += diff * Math.min(1, step * 16)
    }

    // 머리 위에 조각이 있으면 줄이 곧장 위로 간다
    if (carryingId === null && game?.state) {
      const b = getBody()
      const above = pieces.some(p => !p.placed && p.y < b.y && Math.abs(p.x - b.x - b.w / 2) < b.w / 2)
      game.state.ropeTo = above ? { x1: b.x, x2: b.x + b.w } : null
    }

    const greetDown = !!(input?.greet)
    const rollDown = !!(input?.roll)
    if (greetDown && !prevGreet && eventTick !== tick) doGreet()
    if (rollDown && !prevRoll && eventTick !== tick) doRoll()
    prevGreet = greetDown
    prevRoll = rollDown
  }

  function drawPiece(ctx, p, cx, cy, w, h, angle, scale = 1, glow = 0) {
    const bw = p.w * w * (1 + BLEED * 2) * scale
    const bh = p.h * h * (1 + BLEED * 2) * scale
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(angle)
    if (p.canvas) {
      ctx.drawImage(p.canvas, -bw / 2, -bh / 2, bw, bh)
    } else {
      // 캔버스 없는 환경 안전망
      ctx.fillStyle = '#e3d8bd'
      ctx.fillRect(-p.w * w * 0.5, -p.h * h * 0.5, p.w * w, p.h * h)
    }
    if (glow > 0) {
      ctx.strokeStyle = `rgba(246, 221, 176, ${clamp(glow, 0, 1)})`
      ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.004)
      tracePoly(ctx, p.poly, -p.w * w * scale * 0.5, -p.h * h * scale * 0.5, p.w * w * scale, p.h * h * scale)
      ctx.stroke()
    }
    ctx.restore()
  }

  function drawBadge(ctx, cx, cy, text, scale = 1) {
    const fs = Math.max(12, Math.round(15 * scale))
    ctx.save()
    ctx.font = `${fs}px "Gowun Dodum", sans-serif`
    const tw = ctx.measureText(text).width
    const px = 8 * scale, py = 4 * scale
    ctx.fillStyle = 'rgba(18, 32, 32, 0.86)'
    ctx.beginPath()
    const rx = cx - tw / 2 - px, ry = cy - fs / 2 - py, rw = tw + px * 2, rh = fs + py * 2
    if (ctx.roundRect) ctx.roundRect(rx, ry, rw, rh, 4)
    else ctx.rect(rx, ry, rw, rh)
    ctx.fill()
    ctx.strokeStyle = '#f6ddb0'
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.fillStyle = '#f6ddb0'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, cx, cy + 0.5)
    ctx.restore()
  }

  function draw(ctx, w, h, layer = 'back') {
    if (disposed) return
    const fx = frame.x * w, fy = frame.y * h, fw = frame.w * w, fh = frame.h * h
    const uiScale = clamp(h / 720, 0.7, 1.8)
    const tScatter = 1 - (1 - scatter / SCATTER_TIME) ** 3

    if (layer === 'back') {
      // 빈 액자 틀(꾸민 액자가 없을 때만)과 어두운 속판
      if (frame.synthetic) {
        const outer = Math.min(fw, fh) * 0.14
        const mat = outer * 0.52
        ctx.fillStyle = 'rgba(0,0,0,0.34)'
        ctx.fillRect(fx - outer + 6 * uiScale, fy - outer + 10 * uiScale, fw + outer * 2, fh + outer * 2)
        ctx.fillStyle = '#1e1a19'
        ctx.fillRect(fx - outer, fy - outer, fw + outer * 2, fh + outer * 2)
        ctx.fillStyle = '#99908a'
        ctx.fillRect(fx - mat, fy - mat, fw + mat * 2, fh + mat * 2)
      }
      ctx.fillStyle = '#241f1e'
      ctx.fillRect(fx, fy, fw, fh)

      // 칸 자국 (찢은 선을 흐리게 보여 줌)
      if (!won) {
        ctx.save()
        ctx.strokeStyle = 'rgba(246, 221, 176, 0.22)'
        ctx.lineWidth = Math.max(1.2, h * 0.0022)
        for (const p of pieces) {
          tracePoly(ctx, p.poly, (p.slotX - p.w / 2) * w, (p.slotY - p.h / 2) * h, p.w * w, p.h * h)
          ctx.stroke()
        }
        ctx.restore()
      }

      // 든 조각을 들고 액자 가까이 오면 맞는 칸을 은은하게 밝힌다
      const held = carriedPiece()
      if (held && nearFrame(held)) {
        const pulse = 0.5 + 0.5 * Math.sin(clock * 4.5)
        const rightRot = held.rot === 0
        ctx.save()
        tracePoly(ctx, held.poly, (held.slotX - held.w / 2) * w, (held.slotY - held.h / 2) * h, held.w * w, held.h * h)
        ctx.fillStyle = rightRot
          ? `rgba(246, 221, 176, ${0.24 + 0.16 * pulse})`
          : `rgba(229, 143, 102, ${0.14 + 0.10 * pulse})`
        ctx.fill()
        ctx.strokeStyle = rightRot ? '#f6ddb0' : '#e58f66'
        ctx.lineWidth = Math.max(2, h * 0.0038)
        ctx.stroke()
        ctx.restore()
      }

      // 다 맞추면 이음새 없는 원본 사진을 걸어 둔다
      if (won && srcCanvas) {
        ctx.drawImage(srcCanvas, fx, fy, fw, fh)
      } else {
        // 끼워 둔 조각들
        for (const p of pieces) {
          if (!p.placed) continue
          drawPiece(ctx, p, p.slotX * w, p.slotY * h, w, h, 0, 1, p.snapFlash / FLASH_TIME)
        }
      }

      // 바닥·벽·물건 위에 흩어진 조각들
      const pickable = carryingId === null && scatter >= SCATTER_TIME * 0.6 ? nearestLoose() : null
      for (const p of pieces) {
        if (p.placed || p.id === carryingId) continue
        const px = (p.scatterFromX + (p.x - p.scatterFromX) * tScatter) * w
        const py = (p.scatterFromY + (p.y - p.scatterFromY) * tScatter - Math.sin(Math.PI * tScatter) * 0.06) * h
        const angle = p.dispRot + p.spinStart * (1 - tScatter)
        const highlight = pickable && pickable.id === p.id ? 0.65 + 0.35 * Math.sin(clock * 5) : 0
        drawPiece(ctx, p, px, py, w, h, angle, 1, highlight)
        if (pickable && pickable.id === p.id) {
          drawBadge(ctx, px, py - p.h * h * 0.68 - 10 * uiScale, keyName('△', 'F'), uiScale)
        }
      }
      return
    }

    // layer === 'front': 머리 위 들고 있는 조각 + 완성 빛 한 번
    const held = carriedPiece()
    if (held) {
      const b = getBody()
      const bob = Math.sin(clock * 3.8) * 3 * uiScale
      const hop = bounce > 0 ? Math.sin((bounce / BOUNCE_TIME) * Math.PI * 3) * 10 * uiScale * (bounce / BOUNCE_TIME) : 0
      const shakeX = bounce > 0 ? Math.sin((bounce / BOUNCE_TIME) * Math.PI * 5) * 7 * uiScale * (bounce / BOUNCE_TIME) : 0
      const scale = 0.88
      const cx = (b.x + b.w / 2) * w + shakeX
      const cy = b.y * h - held.h * h * scale * 0.62 - 8 * uiScale + bob - hop
      const ready = nearFrame(held) && held.rot === 0
      drawPiece(ctx, held, cx, cy, w, h, held.dispRot, scale, bounce > 0 ? 0.9 : ready ? 0.75 : 0.2)

      // 회전이 필요하면 작은 방향 안내 표시
      if (nearFrame(held)) {
        drawBadge(ctx, cx, cy - held.h * h * scale * 0.68 - 12 * uiScale, held.rot === 0 ? keyName('△', 'F') : keyName('L1', 'C') + ' ↻', uiScale)
      }
    }

    if (celebrate > 0) {
      const k = celebrate / CELEBRATE_TIME
      const alpha = Math.sin(k * Math.PI) * 0.72
      ctx.save()
      ctx.fillStyle = `rgba(255, 240, 196, ${alpha})`
      ctx.fillRect(fx, fy, fw, fh)
      ctx.strokeStyle = `rgba(255, 246, 220, ${clamp(k * 1.4, 0, 1)})`
      ctx.lineWidth = Math.max(4, h * 0.01)
      ctx.strokeRect(fx - 2, fy - 2, fw + 4, fh + 4)
      ctx.restore()
    }
  }

  // 벽에 잠깐 띄울 말. 할 일이 바뀔 때만 달라진다.
  function wallText(placed) {
    if (won) return {}
    if (hint && wrong) return { say: hint, now: true }
    if (carryingId !== null) return { say: carriedPiece().rot === 0 ? '빛나는 칸에 세모(F)로 끼우세요' : 'L1(C)로 조각을 바로 돌리세요' }
    return { say: placed ? `남은 조각 ${count - placed}개` : '흩어진 조각을 세모(F)로 주워 오세요' }
  }

  const hud = () => ({ ...task(), ...wallText(pieces.filter(p => p.placed).length) })
  function task() {
    const placed = pieces.filter(p => p.placed).length
    if (won) return { text: '사진을 다 맞췄어요', count: `${placed}/${count}` }
    if (hint) return { text: hint, count: `${placed}/${count}` }
    if (carryingId !== null) {
      const p = carriedPiece()
      return {
        text: p?.rot === 0 ? '액자의 빛나는 칸에 끼우세요' : '조각을 들고 있어요 · L1(C)로 돌리기',
        count: `${placed}/${count}`
      }
    }
    return { text: '흩어진 조각을 세모(F)로 주워 오세요', count: `${placed}/${count}` }
  }

  function done() {
    return won ? { title: '사진을 다 맞췄어요', line: '액자에 다시 걸렸어요' } : null
  }

  function dispose() {
    disposed = true
    carryingId = null
    aimRope(false)
    hint = ''
    for (const p of pieces) p.canvas = null
  }

  return {
    update,
    draw,
    onEvent,
    hud,
    done,
    dispose,
    get pieces() { return pieces },
    get frame() { return frame },
    get cols() { return cols },
    get rows() { return rows },
    get carrying() { return carryingId },
    get bounce() { return bounce }
  }
}
