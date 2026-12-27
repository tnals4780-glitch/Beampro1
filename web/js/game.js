export const PHYSICS = Object.freeze({
  step: 1 / 120,
  walk: 0.6,
  jumpSpeed: 1.2,
  gravity: 3.4,
  maxFall: 3,
  hold: 0.4,
  grace: 0.1,
  // 새 동작: 달리기·줄·매달리기·오르기·날개·인사
  dash: 1.6, // 달리기(날기)는 걷기의 이 배
  ropeReach: 1.05, // 줄이 닿는 화면 높이 단위 거리
  ropeMin: 0.08, // 줄의 최소 길이(몸 높이보다 짧게는 못 줄인다)
  ropeShoot: 0.28, // 빗나간 줄이 나갔다 돌아오는 시간(초)
  ropeSpeed: 0.7, // 위아래로 줄 길이를 바꾸는 속도(화면 높이/초)
  climbSpeed: 0.9, // 줄을 감아 올라가는 속도(화면 높이/초)
  hangLift: 0.16, // 땅에서 줄을 걸고 뛰면 이만큼 줄을 줄이고 매달린다
  hangPump: 1.2, // 매달려 좌우로 미는 힘
  hangDamp: 0.08, // 매달리기 흔들림 감쇠
  hangSpin: 2.2, // 매달리기 최대 각속도(라디안/초)
  hangMax: 1.25, // 매달리기 최대 각도(라디안)
  glideFall: 0.5, // 날개를 편 채 떨어지는 최대 속도
  glideDelay: 0.06, // 공중에서 X를 다시 누르고 이만큼 지나야 날개가 바람을 받는다
  greetTime: 0.9, // 인사하는 시간(초)
  roll: 2.3, // 구르기는 걷기의 이 배
  rollTime: 0.32, // 바닥에서 구르는 시간(초)
  airRollTime: 0.18, // 공중에서 앞으로 나가는 시간(초)
  sparkSpeed: 1.25, // 빛을 던지는 속도(화면 높이/초)
  sparkGravity: 1.6,
  sparkMax: 8, // 벽에 붙여 둘 수 있는 빛
  sparkFade: 0.6, // 빛이 스러지는 시간(초)
  throwTime: 0.22, // 던지는 자세를 보이는 시간(초)
  sizes: Object.freeze([0.6, 1, 1.6]), // 작게, 보통, 크게
  sitAfter: 8 // 이만큼 가만히 있으면 앉는다(초)
})

// 누른 순간 한 번만 참으로 오는 입력
const TAPS = ['rope', 'greet', 'roll', 'throw', 'size', 'runLock']

const GROUND = { x1: 0, y1: 1, x2: 1, y2: 1 }
const APEX = PHYSICS.jumpSpeed ** 2 / (2 * PHYSICS.gravity)
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

function lineY(l, x) {
  return l.y1 + (l.y2 - l.y1) * (x - l.x1) / (l.x2 - l.x1)
}

function lineTilt(l, aspect) {
  return Math.atan2(l.y2 - l.y1, (l.x2 - l.x1) * aspect)
}

function normalizePlatforms(list) {
  const out = []
  for (const p of Array.isArray(list) ? list : []) {
    if (!p) continue
    let { x1, y1, x2, y2 } = p
    if (![x1, y1, x2, y2].every(n => typeof n === 'number' && Number.isFinite(n))) continue
    if (Math.abs(x2 - x1) < 1e-6) continue
    if (x1 > x2) { [x1, x2] = [x2, x1]; [y1, y2] = [y2, y1] }
    out.push({ x1, y1, x2, y2 })
  }
  return out
}

const span = l => [Math.max(l.x1, 0), Math.min(l.x2, 1)]

// 선 from에서 뛰어 가로 pad만큼 여유를 두고 선 to에 발을 댈 수 있는지. 날개는 가장 높은 곳에서 편다고 본다.
function canJump(from, to, aspect, wings, pad = 0) {
  const [fl, fh] = span(from), [tl, th] = span(to)
  if (fh - fl < 1e-6 || th < tl) return false
  for (let i = 0; i <= 8; i++) {
    const xs = fl + (fh - fl) * i / 8, ys = lineY(from, xs)
    for (let j = 0; j <= 8; j++) {
      const xt = tl + (th - tl) * j / 8, yt = th > tl ? lineY(to, xt) : to.y1
      const dy = ys - yt
      if (dy > APEX * 0.9) continue
      const up = PHYSICS.jumpSpeed / PHYSICS.gravity
      const far = wings
        ? PHYSICS.walk * (up + PHYSICS.dash * (APEX - dy) / PHYSICS.glideFall)
        : PHYSICS.walk * (up + Math.sqrt(up * up - 2 * dy / PHYSICS.gravity))
      if (Math.abs(xt - xs) * aspect - pad <= far * 0.85) return true
    }
  }
  return false
}

// 선마다 바닥에서 뛰어(이어 뛰어) 올라설 수 있는지. 전등 놀이도 이것으로 자리를 고른다.
export function reachableLines(lines, aspect, wings = false) {
  const reach = lines.map(() => false)
  const can = (from, to) => to.x2 > 0 && to.x1 < 1 && canJump(from, to, aspect, wings)
  let changed = true
  while (changed) {
    changed = false
    for (let i = 0; i < lines.length; i++) {
      if (reach[i]) continue
      if (can(GROUND, lines[i]) || lines.some((l, j) => reach[j] && can(l, lines[i]))) reach[i] = changed = true
    }
  }
  return reach
}

export function createGame({ platforms, character, aspect: givenAspect } = {}) {
  if (!character || typeof character.draw !== 'function') throw new Error('캐릭터를 먼저 불러와 주세요.')
  const validAspect = a => typeof a === 'number' && Number.isFinite(a) && a > 0
  let lines = normalizePlatforms(platforms)
  let fixedAspect = validAspect(givenAspect) ? givenAspect : null
  let aspectNow = fixedAspect || 16 / 9
  let adopted = fixedAspect !== null

  const state = {
    x: 0.5, y: 1, vx: 0, vy: 0,
    onGround: true, support: -1, facing: 1,
    pose: 'stand', tilt: 0, phase: 0, time: 0,
    holding: false, holdDir: 0, holdTime: 0, edgeX: 0,
    rope: null, gliding: false,
    respawns: 0, paused: false, sparks: [],
    size: 1, runLock: false, aim: null, turn: 0,
    ropeTo: null, // 놀이가 정하는 줄 걸 곳. { plat } 그 선 먼저, { x1, x2 } 그 사이에 서 있으면 화면 맨 위 먼저
    aspect: aspectNow, platforms: lines
  }
  const heightOf = c => Number.isFinite(c.height) && c.height > 0 ? c.height : 0.125
  let bodyH, ropeMin
  function measure() {
    bodyH = heightOf(character) * state.size
    // 줄은 몸이 화면 위로 나가지 않을 만큼은 짧게 줄 수 있다(천장에 매달릴 때 머리가 화면 안에).
    ropeMin = Math.max(PHYSICS.ropeMin, bodyH + 0.03)
  }
  measure()
  let lastSafe = { x: state.x, y: state.y, support: -1 }
  let acc = 0
  let prevJump = false
  let prevCrouch = false
  let glideHold = 0 // 공중에서 X를 다시 누르고 있은 시간
  let coyote = 0
  let buffer = 0
  let dropFrom = -1
  let greetTime = 0
  let rollTime = 0
  let rollDir = 0
  let airRolled = false // 공중 구르기는 땅을 다시 밟을 때까지 한 번
  let throwTime = 0
  let idleTime = 0
  let was = {} // 지난 걸음에 눌려 있던 한 번 누름 단추
  let taps = {} // 계산할 걸음이 없던 장에 누른 것을 다음 걸음까지 간직한다
  let runTime = 0 // 달리는 동안 알림을 띄엄띄엄 보내는 시계
  let reachKey = '' // 갈 수 있는 선 계산을 물건과 비율이 그대로인 동안 다시 쓴다
  let reachMemo = {}
  const listeners = new Set()
  const tell = (type, support, power, x = state.x, y = state.y) => {
    for (const cb of listeners) cb({ type, support, x, y, power })
  }

  // 처음이나 비율·물건이 바뀌었을 때 처음부터 다시 시작한다.
  function reset(next = {}) {
    const opt = next || {}
    if (opt.platforms !== undefined) {
      lines = normalizePlatforms(opt.platforms)
      reachKey = ''
      state.platforms = lines
    }
    if (validAspect(opt.aspect)) {
      aspectNow = opt.aspect
      adopted = true
    } else if (fixedAspect !== null) {
      aspectNow = fixedAspect
      adopted = true
    } else {
      adopted = false
    }
    state.aspect = aspectNow
    state.x = 0.5
    state.y = 1
    state.vx = 0
    state.vy = 0
    state.onGround = true
    state.support = -1
    state.facing = 1
    state.pose = 'stand'
    state.tilt = 0
    state.phase = 0
    state.time = 0
    state.holding = false
    state.holdDir = 0
    state.holdTime = 0
    state.edgeX = 0
    state.rope = null
    state.gliding = false
    state.respawns = 0
    state.sparks.length = 0
    state.size = 1
    state.runLock = false
    state.aim = null
    state.ropeTo = null
    measure()
    rollTime = 0
    airRolled = false
    throwTime = 0
    idleTime = 0
    was = {}
    taps = {}
    state.paused = false
    lastSafe = { x: 0.5, y: 1, support: -1 }
    acc = 0
    prevJump = false
    prevCrouch = false
    glideHold = -1
    coyote = 0
    buffer = 0
    runTime = 0
    dropFrom = -1
    greetTime = 0
  }
  reset()

  function pause(on) {
    state.paused = typeof on === 'boolean' ? on : !state.paused
    return state.paused
  }

  function body() {
    const w = 0.72 * bodyH / aspectNow
    return { x: state.x - w / 2, y: state.y - bodyH, w, h: bodyH }
  }

  // 그림의 손 자리. 손을 모르는 캐릭터는 몸 앞쪽 가운데로 본다.
  function hand() {
    if (typeof character.handAt === 'function') {
      const [x, y] = character.handAt(aspectNow, 1, state)
      return [x / aspectNow, y]
    }
    return [state.x + state.facing * 0.3 * bodyH / aspectNow, state.y - bodyH * 0.5]
  }

  function rope() {
    const r = state.rope
    return r && { x: r.x, y: r.y, attached: r.mode !== 'shoot' }
  }

  function takeSpark(i) {
    return state.sparks.splice(i, 1)[0] || null
  }

  // 몸이 그 점에 닿을 수 있는지. 줄이 있으면 화면 맨 위에 걸고 매달려 어디든 가므로 머리 위 틈만 뺀다.
  function canReach(point, { rope = false, wings = false } = {}) {
    if (!point || !(point.x >= 0 && point.x <= 1 && point.y <= 1)) return false
    if (rope) return point.y >= ropeMin - bodyH
    const key = aspectNow + ':' + lines.length
    if (key !== reachKey) { reachKey = key; reachMemo = {} }
    const reach = reachMemo[wings] ||= reachableLines(lines, aspectNow, wings)
    const y = Math.min(1, point.y + bodyH * 0.9)
    const spot = { x1: point.x, y1: y, x2: point.x, y2: y }
    return [GROUND, ...lines.filter((_, i) => reach[i])].some(l => canJump(l, spot, aspectNow, wings, 0.3 * bodyH))
  }

  // 놀던 자리와 진행은 그대로 두고 모습과 키만 바꾼다.
  function setCharacter(next) {
    if (!next || typeof next.draw !== 'function') throw new Error('캐릭터를 먼저 불러와 주세요.')
    character = next
    measure()
  }

  // 작게, 보통, 크게를 돌아간다. 커진 머리가 화면 위나 다른 물건에 끼면 그대로 둔다.
  function changeSize() {
    const s = state, list = PHYSICS.sizes
    const size = list[(list.indexOf(s.size) + 1) % list.length]
    const top = s.y - heightOf(character) * size
    if (size > s.size) {
      const half = 0.36 * heightOf(character) * size / aspectNow
      if (top < 0) return
      for (const l of lines) {
        if (l.x2 < s.x - half || l.x1 > s.x + half) continue
        const y = lineY(l, clamp(s.x, l.x1, l.x2))
        if (y > top && y < s.y - bodyH) return
      }
    }
    s.size = size
    measure()
  }

  function throwSpark(aimX, aimY, alen) {
    const s = state
    if (s.sparks.some(p => !p.stuck)) return // 한 번에 하나만 날아간다
    const [x, y] = hand()
    const dx = alen > 0.3 ? aimX / alen : 0.85 * s.facing, dy = alen > 0.3 ? aimY / alen : -0.53
    s.sparks.push({
      x: clamp(x, 0, 1), y: clamp(y, 0, 1), age: 0, glow: 1, stuck: false, clear: false,
      vx: dx * PHYSICS.sparkSpeed, vy: dy * PHYSICS.sparkSpeed
    })
    const live = s.sparks.filter(p => p.glow === 1)
    if (live.length > PHYSICS.sparkMax) live[0].glow = 0.999 // 가장 오래된 것부터 스러진다
    throwTime = PHYSICS.throwTime
  }

  function stepSparks(dt) {
    const list = state.sparks
    const b = body()
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]
      p.age += dt
      if (p.glow < 1 && (p.glow -= dt / PHYSICS.sparkFade) <= 0) { list.splice(i, 1); continue }
      if (p.stuck) {
        // 붙은 자리에서 몸이 한 번 떨어졌다가 다시 닿으면 꺼진다
        const touch = p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h
        if (!touch) p.clear = true
        else if (p.clear && p.glow === 1) p.glow = 0.999
        continue
      }
      p.vy += PHYSICS.sparkGravity * dt
      const nx = p.x + p.vx / aspectNow * dt, ny = p.y + p.vy * dt
      let hit = -1, t = 1
      lines.forEach((l, k) => {
        const d0 = p.y - lineY(l, p.x), d1 = ny - lineY(l, nx)
        if (d0 * d1 > 0 || d0 === d1) return
        const at = d0 / (d0 - d1), x = p.x + (nx - p.x) * at
        if (at <= t && x >= l.x1 && x <= l.x2) { t = at; hit = k }
      })
      p.x += (nx - p.x) * t
      p.y += (ny - p.y) * t
      if (hit < 0 && p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1) continue
      p.x = clamp(p.x, 0, 1)
      p.y = clamp(p.y, 0, 1)
      p.vx = p.vy = 0
      p.stuck = true
      tell('spark', hit, 1, p.x, p.y)
    }
  }

  function onEvent(cb) {
    listeners.add(cb)
    return () => listeners.delete(cb)
  }

  // 줄을 댈 곳: 위쪽 선반의 윗선 양 끝·아랫면(밟는 곳), 그리고 화면 맨 위.
  // 겨누면(오른쪽 스틱) 겨눈 방향 가까이에 있는 것을, 아니면 보는 앞 위쪽과 몸 위쪽에 있는 것을 고른다.
  function findAnchor(aimX, aimY, alen) {
    const s = state
    const cands = []
    const add = (x, y, plat) => {
      if (!(x >= 0 && x <= 1)) return
      if (!(y - s.y <= -0.02)) return // 발보다 위여야 한다
      const dx = (x - s.x) * aspectNow, dy = y - s.y
      const d = Math.hypot(dx, dy)
      if (d < 1e-3 || d > PHYSICS.ropeReach) return
      cands.push({ x, y, plat, dx: dx / d, dy: dy / d, d })
    }
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]
      add(l.x1, l.y1, i)
      add(l.x2, l.y2, i)
      const lo = Math.max(l.x1, 0), hi = Math.min(l.x2, 1)
      if (hi >= lo) {
        const cx = clamp(s.x, lo, hi)
        add(cx, lineY(l, cx), i)
      }
    }
    // 화면 맨 위
    if (alen > 0.3) {
      if (aimY < -0.05) {
        const t = (0 - s.y) / aimY
        add(clamp(s.x + aimX * t, 0, 1), 0, -1)
      }
    } else {
      add(clamp(s.x, 0.02, 0.98), 0, -1)
    }
    if (!cands.length) return null
    const to = s.ropeTo
    if (to && alen <= 0.3) {
      const own = cands.filter(c => to.plat >= 0 ? c.plat === to.plat : c.plat < 0 && s.x >= to.x1 && s.x <= to.x2)
      if (own.length) return own.reduce((a, b) => b.d < a.d ? b : a)
    }
    let dirX, dirY, cone
    if (alen > 0.3) {
      dirX = aimX / alen
      dirY = aimY / alen
      cone = 0.5 // 겨눈 곳: 대체로 그쪽에 있는 것만
    } else {
      dirX = s.facing * 0.6
      dirY = -0.8
      cone = 0.3 // 저절로: 앞·위쪽 원뿔 안에서 가장 가까운 것
    }
    let best = null, bestD = Infinity
    for (const c of cands) {
      if (c.dx * dirX + c.dy * dirY < cone) continue
      if (c.d < bestD) { best = c; bestD = c.d }
    }
    if (!best && alen <= 0.3) {
      // 원뿔 안에 없으면 저절로 걸 곳은 그냥 가장 가까운 곳
      for (const c of cands) if (c.d < bestD) { best = c; bestD = c.d }
    }
    return best
  }

  function detachRope() {
    state.rope = null
  }

  // 줄에 매달리기 시작. 땅에서 뛰며 걸었으면 오르는 기세를, 공중이면 지금 속도를 이어받는다.
  function hangOn(dir) {
    const s = state, r = s.rope
    const AX = r.x * aspectNow, AY = r.y
    const dxp = (s.x - r.x) * aspectNow
    const th0 = Math.atan2(dxp, s.y - AY)
    let L, vx0, vy0
    if (s.onGround) {
      L = Math.max(ropeMin, Math.hypot(dxp, s.y - AY) - PHYSICS.hangLift)
      vx0 = dir * PHYSICS.walk
      vy0 = -PHYSICS.jumpSpeed
    } else {
      L = clamp(Math.hypot(dxp, s.y - AY), ropeMin, PHYSICS.ropeReach)
      vx0 = s.vx
      vy0 = s.vy
    }
    let om = (vx0 * aspectNow * Math.cos(th0) - vy0 * Math.sin(th0)) / L
    om = clamp(om, -PHYSICS.hangSpin, PHYSICS.hangSpin)
    const th = clamp(th0, -PHYSICS.hangMax, PHYSICS.hangMax)
    r.mode = 'hang'
    r.len = L
    r.th = th
    r.om = om
    r.taut = true
    s.onGround = false
    s.support = -1
    s.holding = false
    s.holdTime = 0
    s.gliding = false
    greetTime = 0
    coyote = 0
    buffer = 0
    dropFrom = -1
    s.gliding = false
    glideHold = -1
    s.x = (AX + L * Math.sin(th)) / aspectNow
    s.y = AY + L * Math.cos(th)
    s.vx = L * Math.cos(th) * om / aspectNow
    s.vy = -L * Math.sin(th) * om
  }

  // 진자: 줄 길이를 바꾸고 좌우로 밀면 점점 크게 흔들리되 한도와 화면 안을 지킨다.
  function stepHang(dt, dir, upHeld, downHeld) {
    const s = state, r = s.rope
    const AX = r.x * aspectNow, AY = r.y
    let L = r.len
    if (upHeld) L = Math.max(ropeMin, L - PHYSICS.ropeSpeed * dt)
    if (downHeld) L = Math.min(PHYSICS.ropeReach, L + PHYSICS.ropeSpeed * dt)
    let th = r.th
    let om = r.om
    om += (-(PHYSICS.gravity / L) * Math.sin(th) + dir * PHYSICS.hangPump / L) * dt
    om -= om * PHYSICS.hangDamp * dt
    om = clamp(om, -PHYSICS.hangSpin, PHYSICS.hangSpin)
    th += om * dt
    // 화면 밖으로 나가지 않는 각도와 최대 각도 사이에 둔다
    const lo = Math.max(-PHYSICS.hangMax, Math.asin(clamp((0 - AX) / L, -1, 1)))
    const hi = Math.min(PHYSICS.hangMax, Math.asin(clamp((aspectNow - AX) / L, -1, 1)))
    if (th < lo) { th = lo; om = -om * 0.2 } else if (th > hi) { th = hi; om = -om * 0.2 }
    const X = AX + L * Math.sin(th)
    const Y = AY + L * Math.cos(th)
    r.len = L
    r.th = th
    r.om = om
    if (Y >= 1) {
      // 바닥에 내려앉았다: 줄은 걸린 채로 서 있다
      s.x = clamp(X / aspectNow, 0, 1)
      s.y = 1
      s.onGround = true
      s.support = -1
      s.vx = 0
      s.vy = 0
      s.gliding = false
      glideHold = -1
      greetTime = 0
      dropFrom = -1
      r.mode = 'attach'
      r.taut = true
      r.th = 0
      r.om = 0
      r.len = Math.hypot((s.x - r.x) * aspectNow, 1 - AY)
      return
    }
    s.x = X / aspectNow
    s.y = Y
    s.vx = L * Math.cos(th) * om / aspectNow
    s.vy = -L * Math.sin(th) * om
  }

  // 줄을 감아 오르기: 선반이면 그 위(안전한 자리)로, 화면 맨 위(천장)면 줄을 최소까지 줄여 매달린다.
  function stepClimb(dt) {
    const s = state, r = s.rope
    if (r.plat < 0) {
      const AX = r.x * aspectNow, AY = r.y
      const th = r.th
      const L = Math.max(ropeMin, r.len - PHYSICS.climbSpeed * dt)
      r.len = L
      s.x = (AX + L * Math.sin(th)) / aspectNow
      s.y = AY + L * Math.cos(th)
      s.vx = 0
      s.vy = 0
      if (L <= ropeMin + 1e-9) {
        r.mode = 'hang'
        r.om = 0
        r.th = th
        r.len = L
      }
      return
    }
    const tx = r.tx, ty = r.ty
    const dxp = (tx - s.x) * aspectNow, dyp = ty - s.y
    const dist = Math.hypot(dxp, dyp)
    const stepD = PHYSICS.climbSpeed * dt
    if (dist <= stepD || dist < 1e-9) {
      s.x = tx
      s.y = ty
      s.onGround = true
      s.support = r.plat
      s.vx = 0
      s.vy = 0
      s.holding = false
      s.holdTime = 0
      s.gliding = false
      glideHold = -1
      s.rope = null
      coyote = 0
      buffer = 0
      dropFrom = -1
      greetTime = 0
      return
    }
    s.x += dxp / dist * stepD / aspectNow
    s.y += dyp / dist * stepD
    s.vx = 0
    s.vy = 0
    r.len = Math.hypot((s.x - r.x) * aspectNow, s.y - r.y)
    r.taut = true
  }

  function step(dt, inp) {
    const s = state
    const wasGround = s.onGround, wasSupport = s.support, impact = s.vy
    const press = {}
    for (const k of TAPS) press[k] = !!inp[k] && !was[k]
    for (const k of TAPS) was[k] = !!inp[k]
    let dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0)
    const jumpHeld = !!inp.jump
    const downHeld = !!inp.down
    const upHeld = !!inp.up
    const crouchHeld = !!inp.crouch
    if (press.runLock) s.runLock = !s.runLock
    const dashHeld = !!inp.dash || s.runLock
    const ropePressed = press.rope
    const greetPressed = press.greet
    const jumpPressed = jumpHeld && !prevJump
    const crouchPressed = crouchHeld && !prevCrouch
    prevJump = jumpHeld
    prevCrouch = crouchHeld
    const aimX = Number.isFinite(inp.aimX) ? inp.aimX : 0, aimY = Number.isFinite(inp.aimY) ? inp.aimY : 0
    const alen = Math.hypot(aimX, aimY)
    s.time += dt
    const busy = dir || jumpHeld || downHeld || upHeld || crouchHeld || inp.dash || inp.aim || alen > 0.3 || TAPS.some(k => press[k])
    idleTime = busy || !s.onGround || s.rope ? 0 : idleTime + dt
    if (throwTime > 0) throwTime -= dt
    if (press.size) changeSize()

    // 구르기: 바닥에서는 짧게 구르고 공중에서는 한 번 앞으로 나간다. 매달리거나 버티는 중에는 하지 않는다.
    if (s.onGround) airRolled = false
    const swinging = s.rope && (s.rope.mode === 'hang' || s.rope.mode === 'climb')
    if (press.roll && rollTime <= 0 && !swinging && !s.holding && !airRolled) {
      rollDir = dir || s.facing
      rollTime = s.onGround ? PHYSICS.rollTime : PHYSICS.airRollTime
      airRolled = !s.onGround
    }
    const rolling = rollTime > 0
    if (rolling) {
      const whole = airRolled ? PHYSICS.airRollTime : PHYSICS.rollTime
      s.turn = clamp(1 - rollTime / whole, 0, 1) // 구르며 돈 만큼(0~1). 그림이 쓴다
      rollTime -= dt
      dir = s.facing = rollDir
    }
    if (greetTime > 0) greetTime = Math.max(0, greetTime - dt)

    if (buffer > 0) buffer = Math.max(0, buffer - dt)
    if (coyote > 0) coyote = Math.max(0, coyote - dt)
    if (jumpPressed && !s.onGround && !s.rope) buffer = PHYSICS.grace

    // 줄 단추: 걸 곳에 걸거나(빗나가면 나갔다 온다), 걸린 줄을 감아 오른다.
    if (ropePressed) {
      if (!s.rope) {
        const a = findAnchor(aimX, aimY, alen)
        if (a) {
          const dxp = (a.x - s.x) * aspectNow
          rollTime = 0
          s.rope = {
            mode: 'attach', x: a.x, y: a.y, plat: a.plat, len: a.d, taut: true,
            th: Math.atan2(dxp, s.y - a.y), om: 0, t: 0,
            ax: 0, ay: 0, sx: 0, sy: 0, tx: a.x, ty: a.y
          }
          tell('rope', a.plat, 0.5, a.x, a.y)
        } else {
          // 갈 곳이 없다: 앞·위쪽(겨누면 그쪽)으로 나갔다가 돌아온다
          let dx, dy
          if (alen > 0.3) { dx = aimX / alen; dy = aimY / alen }
          else { dx = s.facing * 0.6; dy = -0.8 }
          const sx = s.x, sy = s.y - bodyH * 0.5
          s.rope = {
            mode: 'shoot', x: sx, y: sy, sx, sy, ax: sx + dx * 0.5, ay: sy + dy * 0.5,
            plat: -1, len: 0, taut: false, th: 0, om: 0, t: 0, tx: sx, ty: sy
          }
        }
      } else if (s.rope.mode === 'attach' || s.rope.mode === 'hang') {
        // 걸린 줄을 감아 오른다
        const r = s.rope
        if (r.plat >= 0) {
          const l = lines[r.plat]
          const lo = Math.max(l.x1, 0), hi = Math.min(l.x2, 1)
          r.tx = clamp(r.x, lo, hi)
          r.ty = lineY(l, r.tx)
        } else {
          r.tx = r.x
          r.ty = 0
        }
        r.mode = 'climb'
        r.taut = true
        s.onGround = false
        s.support = -1
        s.holding = false
        s.holdTime = 0
        s.vx = 0
        s.vy = 0
        s.gliding = false
        greetTime = 0
        coyote = 0
        buffer = 0
        dropFrom = -1
      }
    }
    if (ropePressed) { s.gliding = false; glideHold = -1 }
    if (s.rope && s.rope.mode === 'shoot') {
      s.rope.t += dt
      if (s.rope.t >= PHYSICS.ropeShoot) s.rope = null
      else {
        const k = Math.sin(Math.PI * s.rope.t / PHYSICS.ropeShoot)
        s.rope.x = s.rope.sx + (s.rope.ax - s.rope.sx) * k
        s.rope.y = s.rope.sy + (s.rope.ay - s.rope.sy) * k
      }
    }

    const jump = () => {
      tell('jump', s.onGround ? s.support : -1, 0.3)
      s.onGround = false
      s.support = -1
      s.holding = false
      s.holdTime = 0
      s.vy = -PHYSICS.jumpSpeed
      s.vx = dir * PHYSICS.walk
      rollTime = 0
      s.gliding = false
      glideHold = -1
      greetTime = 0
      coyote = 0
      buffer = 0
      dropFrom = -1
    }

    let released = false // 매달리다 방금 놓은 프레임: 좌우 속도를 그대로 이어 간다
    if (s.onGround) {
      const isGround = s.support < 0
      const line = isGround ? GROUND : lines[s.support]
      const attached = s.rope && s.rope.mode === 'attach'
      if (attached && jumpPressed) {
        hangOn(dir)
        stepHang(dt, dir, upHeld, downHeld)
      } else if (jumpPressed || buffer > 0) {
        jump()
      } else if (downHeld && !isGround) {
        // 밟고 있던 선반만 지나쳐 아래로 내려간다
        dropFrom = s.support
        s.onGround = false
        s.support = -1
        s.holding = false
        s.holdTime = 0
        s.vx = 0
        s.vy = 0
        s.gliding = false
        coyote = 0
        buffer = 0
      } else {
        if (attached && crouchPressed) detachRope()
        if (s.holding) {
          if (dir === s.holdDir) {
            s.holdTime += dt
            if (s.holdTime >= PHYSICS.hold) {
              s.holding = false
              s.onGround = false
              s.support = -1
              s.vy = 0
              s.vx = s.holdDir * PHYSICS.walk * (dashHeld ? PHYSICS.dash : 1)
              s.x = s.edgeX + s.holdDir * 0.002
              s.y = lineY(line, s.edgeX)
              coyote = PHYSICS.grace
            }
          } else {
            s.holding = false
            s.holdTime = 0
          }
        }
        if (s.onGround && !s.holding) {
          if (crouchHeld && !s.rope && !rolling) {
            // 웅크리기: 제자리에 낮게 앉는다
            s.holding = false
            s.holdTime = 0
            s.vx = 0
            s.y = lineY(line, s.x)
          } else {
            const sp = PHYSICS.walk * (rolling ? PHYSICS.roll : dashHeld ? PHYSICS.dash : 1)
            if (dir) s.facing = dir
            s.vx = dir * sp
            if (dir) {
              const lo = isGround ? 0 : Math.max(line.x1, 0)
              const hi = isGround ? 1 : Math.min(line.x2, 1)
              const nx = s.x + dir * sp / aspectNow * dt
              if (nx < lo || nx > hi) {
                const edge = nx < lo ? lo : hi
                s.x = edge
                s.y = lineY(line, edge)
                if (isGround || edge <= 0 || edge >= 1) {
                  // 화면 끝: 밖으로 나가지 않고 그 자리에 선다
                  s.vx = 0
                } else {
                  s.holding = true
                  rollTime = 0
                  s.holdDir = dir
                  s.holdTime = 0
                  s.edgeX = edge
                }
              } else {
                s.x = nx
                s.y = lineY(line, nx)
              }
            } else {
              s.y = lineY(line, s.x)
            }
          }
        }
      }
    } else {
      // 공중: 걸린 줄이 있으면 매달리기로 돌아간다
      if (s.rope && s.rope.mode === 'attach') hangOn(0)
      if (jumpPressed && coyote > 0 && !(s.rope && s.rope.mode === 'hang')) {
        jump()
      } else {
        let handled = false
        if (s.rope && s.rope.mode === 'hang') {
          if (jumpPressed || crouchPressed) {
            // 매달리던 힘 그대로 놓여 나간다
            detachRope()
            s.gliding = false
            released = true
          } else {
            stepHang(dt, dir, upHeld, downHeld)
            handled = true
          }
        } else if (s.rope && s.rope.mode === 'climb') {
          if (crouchPressed) {
            // 오르다 말고 줄을 놓으면 그대로 떨어진다
            detachRope()
            s.vx = 0
            s.vy = 0
            s.gliding = false
            glideHold = -1
            released = false
          } else {
            stepClimb(dt)
            handled = true
          }
        }
        if (!handled) {
          // 날개: 공중에서 X를 한 번 더 누르고 있으면 천천히 내려오며 멀리 간다
          if (!jumpHeld || s.rope) { s.gliding = false; glideHold = -1 }
          else if (!released) {
            if (jumpPressed) glideHold = 0
            if (glideHold >= 0) {
              glideHold += dt
              if (glideHold >= PHYSICS.glideDelay) s.gliding = true
            }
          }
          if (s.onGround) {
            // (오르다 말고 놓은 프레임에 이미 바닥이면 아래 착지 처리를 건너뛴다)
          } else {
            if (!released) s.vx = dir * PHYSICS.walk * (rolling ? PHYSICS.roll : dashHeld || s.gliding ? PHYSICS.dash : 1)
            const cap = s.gliding ? PHYSICS.glideFall : PHYSICS.maxFall
            s.vy = Math.min(s.vy + PHYSICS.gravity * dt, cap)
            const px = s.x, py = s.y
            const nx = Math.min(1, Math.max(0, px + s.vx / aspectNow * dt))
            const ny = py + s.vy * dt
            let landed = null
            if (s.vy > 0) {
              const all = [GROUND, ...lines]
              for (let i = 0; i < all.length; i++) {
                if (dropFrom >= 0 && i === dropFrom + 1) continue
                const L = all[i]
                const d0 = py - lineY(L, px)
                const d1 = ny - lineY(L, nx)
                if (d0 <= 1e-9 && d1 >= 0) {
                  const t = Math.max(0, Math.min(1, -d0 / (d1 - d0)))
                  const xc = px + (nx - px) * t
                  const lo = L.x1, hi = L.x2
                  if (xc >= lo - 1e-9 && xc <= hi + 1e-9) {
                    const xcl = Math.min(hi, Math.max(lo, xc))
                    const yc = lineY(L, xcl)
                    if (!landed || yc < landed.y) landed = { x: xcl, y: yc, support: i === 0 ? -1 : i - 1 }
                  }
                }
              }
            }
            if (landed) {
              s.x = landed.x
              s.y = landed.y
              s.vx = 0
              s.vy = 0
              s.onGround = true
              s.support = landed.support
              s.holding = false
              s.holdTime = 0
              s.gliding = false
              glideHold = -1
              greetTime = 0
              coyote = 0
              dropFrom = -1
            } else {
              s.x = nx
              s.y = ny
              if (s.x < -0.15 || s.x > 1.15 || s.y > 1.15) {
                s.x = lastSafe.x
                s.y = lastSafe.y
                s.support = lastSafe.support
                s.vx = 0
                s.vy = 0
                s.onGround = true
                s.holding = false
                s.holdTime = 0
                s.gliding = false
                glideHold = -1
                s.rope = null
                s.respawns++
                greetTime = 0
                coyote = 0
                buffer = 0
              }
            }
          }
        }
      }
    }

    if (buffer > 0 && s.onGround && !(s.rope && s.rope.mode === 'attach')) jump()

    if (s.onGround && s.x >= 0 && s.x <= 1 && s.y <= 1 + 1e-9) {
      lastSafe = { x: s.x, y: s.y, support: s.support }
    }

    // 인사: 가만히 서 있을 때만 시작하고, 걷거나 뛰거나 줄을 쓰면 그만둔다
    if (dir || jumpHeld || !s.onGround || s.rope || crouchHeld || s.holding) greetTime = 0
    if (greetPressed && s.onGround && !s.rope && !crouchHeld && !s.holding && !dir && !jumpHeld && greetTime <= 0) {
      greetTime = PHYSICS.greetTime
    }

    if (s.onGround) {
      if (s.holding) {
        s.pose = 'wobble'
      } else if (rolling) {
        s.pose = 'roll'
      } else if (crouchHeld && !s.rope) {
        s.pose = 'crouch'
      } else if (greetTime > 0) {
        s.pose = 'greet'
      } else if (s.rope) {
        s.pose = 'rope'
      } else if (dir) {
        s.pose = dashHeld ? 'dash' : 'walk'
        s.phase += dt * 7
      } else {
        s.pose = idleTime >= PHYSICS.sitAfter ? 'sit' : 'stand'
      }
      s.tilt = s.support >= 0 ? lineTilt(lines[s.support], aspectNow) : 0
    } else if (s.rope && s.rope.mode === 'climb') {
      s.pose = 'climb'
      s.tilt = 0
    } else if (s.rope && s.rope.mode === 'hang') {
      s.pose = 'hang'
      s.tilt = -s.rope.th
    } else if (s.rope && s.rope.mode === 'shoot') {
      s.pose = 'rope'
      s.tilt = 0
    } else if (rolling) {
      s.pose = 'roll'
      s.tilt = 0
    } else if (s.gliding) {
      s.pose = 'glide'
      s.tilt = 0
    } else {
      s.pose = s.vy < 0 ? 'jump' : 'fall'
      s.tilt = 0
    }

    if (press.throw) throwSpark(aimX, aimY, alen)
    if (throwTime > 0 && ['stand', 'walk', 'dash', 'jump', 'fall'].includes(s.pose)) s.pose = 'throw'
    stepSparks(dt)

    // 겨누기: 지금 R2를 누르면 줄이 걸릴 자리
    const spot = inp.aim && !s.rope ? findAnchor(aimX, aimY, alen) : null
    s.aim = spot && { x: spot.x, y: spot.y }

    const moved = wasGround !== s.onGround || wasSupport !== s.support
    if (moved && wasGround) tell('leave', wasSupport, 0)
    if (moved && s.onGround) tell('land', s.support, clamp(impact / PHYSICS.maxFall, 0.1, 1))
    if (s.onGround && dashHeld && dir && !rolling) {
      if (runTime <= 0) { runTime = 0.2; tell('run', s.support, 1) }
      runTime -= dt
    } else runTime = 0
  }

  function update(dt, input = {}) {
    if (!(dt > 0) || state.paused) return
    const inp = input || {}
    for (const k of TAPS) if (inp[k]) taps[k] = true
    acc += Math.min(dt, 0.25)
    let n = 0
    while (acc >= PHYSICS.step && n < 300) {
      step(PHYSICS.step, n ? inp : { ...inp, ...taps })
      taps = {}
      acc -= PHYSICS.step
      n++
    }
    if (n === 300) acc = 0
  }

  // options.background: 배경 칠하기, options.lines: 밟는 선(물건 윗선과 바닥) 그리기. 둘 다 기본은 끔.
  function draw(ctx, w, h, options) {
    const opt = options || {}
    if (!adopted) {
      adopted = true
      aspectNow = w / h
      state.aspect = aspectNow
    }
    if (opt.background) {
      ctx.fillStyle = '#1c2030'
      ctx.fillRect(0, 0, w, h)
    }
    if (opt.lines) {
      ctx.strokeStyle = '#8a7f6a'
      ctx.lineWidth = Math.max(2, h * 0.006)
      for (const p of lines) {
        ctx.beginPath()
        ctx.moveTo(p.x1 * w, p.y1 * h)
        ctx.lineTo(p.x2 * w, p.y2 * h)
        ctx.stroke()
      }
      ctx.beginPath()
      ctx.moveTo(0, h - 1)
      ctx.lineTo(w, h - 1)
      ctx.stroke()
    }
    character.draw(ctx, w, h, state)
  }

  return {
    update, draw, reset, pause, setCharacter, state, body, hand, rope, takeSpark, canReach, onEvent,
    get platforms() { return lines },
    sparks: state.sparks
  }
}
