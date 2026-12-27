export const info = { id: 'lights', name: '방에 불 켜기', line: '꺼진 전등을 모두 켜요.', keys: { r2: '줄 쏘기, 꾹 누르면 올라가기', r1: '빛을 던져 전등 켜기' } }
const CLIMB = '전등 아래에서 R2 / E로 줄을 쏘고, 꾹 누르고 있으면 올라가요'
export const LIGHT_HEIGHT = 0.09
const SPARK_REACH = 0.06 // 던진 빛이 전등에 이만큼 가까우면 닿은 것으로 본다(화면 높이 단위)

// 씨앗이 같으면 같은 차례의 수를 내는 작은 난수기 (mulberry32)
function makeRng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const FEW = 3, MANY = 7, GAP = 0.24 // 전등 수와 전등 사이 거리(화면 높이 단위)

// 물건 위에 하나씩 놓고 모자라면 벽에 건다. 선반 위와 높은 벽은 줄을 타고, 낮은 벽은 걷거나 뛰어 닿는다.
function place(lines, objects, aspect, rand) {
  const lights = [], any = () => rand ? rand() : 0.5
  const apart = (x, y) => Math.min(9, ...lights.map(l => Math.hypot((l.x - x) * aspect, l.y - y)))
  const atStart = (x, y) => y > 0.7 && Math.abs(x - 0.5) * aspect < 0.18 // 가만히 있어도 켜지는 자리
  const add = (x, y) => lights.push({ x, y, on: false })
  const tops = lines.filter(p => p.x2 > 0.03 && p.x1 < 0.97 && Math.min(p.y1, p.y2) > 0.04 && Math.max(p.y1, p.y2) <= 1)
  const count = Math.min(MANY, Math.max(FEW, tops.length + 2))
  if (rand) for (let i = tops.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [tops[i], tops[j]] = [tops[j], tops[i]] }
  for (const p of tops) {
    if (lights.length >= count) break
    const lo = Math.max(p.x1, 0.03), hi = Math.min(p.x2, 0.97)
    for (const k of [0.2 + 0.6 * any(), 0.5, 0.25, 0.75, 0.1, 0.9]) {
      const x = lo + (hi - lo) * k, y = Math.max(0.02, p.y1 + (p.y2 - p.y1) * (x - p.x1) / (p.x2 - p.x1) - LIGHT_HEIGHT)
      if (atStart(x, y) || apart(x, y) < GAP) continue
      add(x, y)
      break
    }
  }
  // 줄은 가장 가까운 곳에 걸린다. 바로 위보다 가까운 물건이 있으면 그리로 끌려가고, 물건 끝 바로 위는 설 자리가 좁으므로 높은 전등을 걸지 않는다.
  const clear = (x, y) => {
    if (lines.some(p => Math.min(Math.abs(p.x1 - x), Math.abs(p.x2 - x)) * aspect < 0.07)) return false
    const spots = lines.map(p => { const at = Math.min(p.x2, Math.max(p.x1, x)); return { dx: (at - x) * aspect, y: p.y1 + (p.y2 - p.y1) * (at - p.x1) / (p.x2 - p.x1) } })
    const column = spots.filter(p => !p.dx).map(p => p.y)
    const foot = Math.min(1, ...column.filter(v => v > y)), top = Math.max(0, ...column.filter(v => v <= y))
    return spots.every(p => !p.dx || p.y >= foot || Math.hypot(p.dx, foot - p.y) > foot - top + 0.03)
  }
  // 벽에 거는 전등: 바닥 가까이, 줄로 갈 높이, 뛰면 닿을 높이를 돌아가며 가장 빈 곳을 고른다
  const boxes = objects.filter(o => o?.kind !== 'wall' && o?.pts?.length > 2).map(o => [0, 1].flatMap(i => { const v = o.pts.map(p => p[i]); return [Math.min(...v), Math.max(...v)] }))
  for (let turn = 0; lights.length < count && turn < 30; turn++) {
    const gap = GAP * (turn < 12 ? 1 : 0.6), y = [1 - LIGHT_HEIGHT, 0.26 + 0.1 * any(), 0.72 + 0.06 * any()][turn % 3]
    let best = null, most = -9
    for (let i = 0; i < 15; i++) {
      const x = 0.08 + 0.06 * i + 0.03 * (any() - 0.5), room = apart(x, y)
      if (atStart(x, y) || room < gap || turn % 3 === 1 && !clear(x, y)) continue
      const over = boxes.some(([l, r, t, b]) => x > l && x < r && y > t && y < b)
      if (over && turn < 12) continue // 빈 벽이 모자랄 때만 물건 그림 위에 건다
      const score = Math.min(room, 0.7) + 0.15 * any()
      if (score > most) { most = score; best = x }
    }
    if (best !== null) add(best, y)
  }
  return lights
}

// seed가 없으면 늘 같은 자리에 놓인다. options.best는 지금까지 가장 빠른 시간(초)이고 저장은 화면이 한다.
export function create({ game, objects, seed, options } = {}) {
  const best = Number(options?.best) || 0
  const rand = Number.isFinite(seed) ? makeRng(seed) : null
  const lights = place(game.platforms, objects || [], game.state.aspect, rand)
  const state = { lights, remaining: lights.length, seconds: 0, won: false }
  let started = false, glow = 0, since = 0, last = game.body()
  let misses = 0, prevJump = false, stood = true // 전등을 켜지 못하고 땅에서 뛴 횟수

  function update(dt, input = {}) {
    if (!(dt > 0)) return
    const time = Math.min(dt, 0.25) // game.js도 한 번에 이보다 많이 움직이지 않는다
    const lit = (1 - state.remaining / lights.length) * 0.6 + (state.won ? 0.4 : 0)
    glow += (lit - glow) * Math.min(1, time * 1.6)
    if (state.won) { since += time; return }
    started ||= !!(input.left || input.right || input.jump || input.hop || input.down || input.rope || input.roll || input.throw)
    if (started) state.seconds += time
    const jump = !!(input.jump || input.hop)
    if (jump && !prevJump && stood) misses++
    prevJump = jump
    stood = game.state.onGround
    // 느린 PC에서도 한 장 사이에 전등을 지나치지 않게 지난 자리부터 훑는다.
    const now = game.body(), n = Math.max(1, Math.ceil(time * 60)), aspect = game.state.aspect
    for (const l of lights) {
      for (let i = 1; i <= n && !l.on; i++) {
        const x = last.x + (now.x - last.x) * i / n, y = last.y + (now.y - last.y) * i / n
        l.on = l.x >= x && l.x <= x + now.w && l.y >= y && l.y <= y + now.h
      }
      const k = l.on ? -1 : game.sparks.findIndex(s => Math.hypot((s.x - l.x) * aspect, s.y - l.y) < SPARK_REACH)
      if (k >= 0) { game.takeSpark(k); l.on = true }
    }
    last = now
    const left = lights.filter(l => !l.on).length
    if (left < state.remaining) misses = 0
    state.remaining = left
    state.won = !state.remaining
    // 높은 전등 바로 아래에서는 줄이 곧장 위로 간다
    const above = lights.find(l => !l.on && l.y < now.y && l.x > now.x && l.x < now.x + now.w)
    game.state.ropeTo = above ? { x1: now.x, x2: now.x + now.w } : null
  }

  // 뒤에는 어둠과 전등을 그린다. 켤수록 밝아지고 다 켜면 전등에서 빛이 번진다.
  function draw(ctx, w, h, layer) {
    if (layer !== 'back') return
    ctx.save()
    ctx.fillStyle = `rgba(0,0,0,${0.68 * (1 - glow)})`
    ctx.fillRect(-w, -h, 3 * w, 3 * h) // 놀이 자리 밖의 벽도 함께 어두워진다
    if (state.won) {
      ctx.globalCompositeOperation = 'lighter'
      const pools = lights.map(l => [l.x * w, l.y * h]).sort((a, b) => a[0] - b[0])
      pools.forEach(([x, y], i) => {
        const k = Math.min(1, (since - 0.25 * i) / 1.1)
        if (k > 0) halo(ctx, x, y, h * (0.06 + 0.4 * (1 - (1 - k) ** 3)), 0, 0.3 * k)
      })
      ctx.globalCompositeOperation = 'source-over'
    }
    for (const l of lights) lamp(ctx, l.x * w, l.y * h, h * 0.032, l.on)
    ctx.restore()
  }

  // 높은 전등만 남았거나, 높은 전등을 두고 세 번 헛뛰었으면 줄 타는 법을 알려 준다
  const needRope = () => lights.every(l => l.on || !game.canReach(l)) || misses >= 3 && lights.some(l => !l.on && l.y < 0.7)

  return {
    state, update, draw, onEvent() {}, dispose() { game.state.ropeTo = null },
    hud: () => ({
      text: state.won ? '전등을 다 켰어요' : needRope() ? CLIMB : `전등 ${state.remaining}개를 켜세요`,
      count: `${lights.length - state.remaining}/${lights.length}`,
      time: state.seconds,
      say: state.won ? '' : needRope() ? CLIMB : `전등 ${lights.length}개를 모두 켜세요` // 벽에 잠깐 띄울 말
    }),
    done() {
      if (!state.won) return null
      const seconds = Math.round(state.seconds * 10) / 10
      const record = best > 0 && seconds < best
      return { title: record ? '가장 빨리 켰어요' : '전등을 다 켰어요', line: `${seconds.toFixed(1)}초 걸렸어요.`, seconds, record }
    }
  }
}

function halo(ctx, x, y, r, inner, alpha) {
  const g = ctx.createRadialGradient(x, y, inner, x, y, r)
  g.addColorStop(0, `rgba(255,214,136,${alpha})`)
  g.addColorStop(1, 'rgba(255,200,110,0)')
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
}

function lamp(ctx, x, y, r, on) {
  if (on) halo(ctx, x, y, r * 5, r * 0.5, 0.75)
  ctx.lineWidth = r * 0.16
  ctx.strokeStyle = on ? '#fff6dc' : '#f0dcae'
  ctx.fillStyle = on ? '#ffeec6' : '#6e6043'
  ctx.beginPath()
  ctx.arc(x, y, r, 0.75 * Math.PI, 0.25 * Math.PI)
  ctx.lineTo(x + r * 0.42, y + r * 1.15)
  ctx.lineTo(x - r * 0.42, y + r * 1.15)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = ctx.strokeStyle
  ctx.fillRect(x - r * 0.42, y + r * 1.3, r * 0.84, r * 0.2)
  ctx.fillRect(x - r * 0.28, y + r * 1.62, r * 0.56, r * 0.18)
}
