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
  ropeReach: 1.05, // 줄이 닿는 거리(길이는 모두 화면 높이 단위)
  ropeMin: 0.08, // 줄의 최소 길이(몸 높이보다 짧게는 못 줄인다)
  ropeSpeed: 0.7, // 위아래로 줄 길이를 바꾸는 속도
  climbSpeed: 0.9, // 줄을 감아 올라가는 속도
  // 쏘기: 몸을 젖히고(wind) 줄 끝이 날아가(fly) 박힌 뒤 잠깐 멈췄다(stick) 당겨진다(pull). 모두 더해 0.24초를 넘지 않는다.
  shotWind: 0.05, shotSpeed: 9, shotFly: 0.09, shotStick: 0.035, pullTime: 0.06,
  missOut: 0.11, missDrop: 0.08, missBack: 0.12, // 빗나간 줄이 뻗고, 처지고, 감기는 시간
  ropeAhead: 0.7, // 겨누지 않으면 가는 쪽으로 35도 앞(tan 35도)
  hangLift: 0.11, // 땅에서 줄이 박히면 이만큼 끌려 올라 매달린다
  hangPump: 2.4, // 매달려 좌우로 미는 힘
  hangDamp: 0.08, // 매달리기 흔들림 감쇠
  hangSpeed: 1.9, // 흔들리는 최고 속도(화면 높이/초)
  hangMax: 1.5, // 매달리기 최대 각도(라디안)
  bounce: 0.7, // 화면 끝과 천장에 튕기고 남는 속도
  holdClimb: 0.25, // 쏜 단추를 계속 누르고 있으면 매달리고 이만큼 뒤부터 오른다
  againWait: 0.8, againNear: 0.15, // 놓은 지 이 안에는 놓은 자리에서 이만큼 안에 다시 걸지 않는다
  tapTime: 0.15, reelSlow: 0.3, // 줄 단추를 이보다 짧게 누르면 '짧게'. 그동안은 천천히 감는다
  swing: 0.25, // 이보다 빠르면 '흔들리는 중'
  hop: 0.12, // 멈춰 있을 때 짧게 누르면 오르는 한 뼘
  leaveUp: 0.3, leaveMin: 1, // X로 뛰어 놓을 때 더하는 위쪽 속도와 적어도 이만큼
  airBrake: 2.6, // 날아가는 동안 반대로 밀 때 줄어드는 속도(초당)
  landRoll: 1, // 옆 속도가 이보다 빠르게 내리면 구른다
  charge: 0.45, chargeRise: 0.15, // 모으는 시간과 더 오르는 높이
  leap: 1.25, // 달리다 뛰는 멀리 뛰기의 옆 속도
  burst: 1.62, burstTime: 0.16, // 네모: 튀어 나가는 속도와 시간
  kick: 0.35, kickWait: 0.5, // 줄에서 네모: 더하는 속도와 다시 찰 수 있는 시간
  slamWait: 0.08, slamSpeed: 3, // 내려찍기: 멈칫하는 시간과 떨어지는 속도
  wallTime: 0.12, wallPush: 1.1, // 벽 차기: 닿고 이 안에 X, 튀어 나오는 옆 속도
  unbend: 0.0052, // 꺾인 줄은 이만큼(약 4픽셀) 되돌아가야 풀린다. 걸린 자리에서 떨지 않게 한다
  assist: 0.03, // 발이 이만큼 모자라면 올려 준다
  glideFall: 0.5, // 날개를 편 채 떨어지는 최대 속도
  glideDelay: 0.06, // 공중에서 X를 다시 누르고 이만큼 지나야 날개가 바람을 받는다
  greetTime: 0.9, // 인사하는 시간(초)
  roll: 2.3, // 구르기는 걷기의 이 배
  rollTime: 0.32, // 바닥에서 구르는 시간(초)
  airRollTime: 0.3, // 공중에서 도는 시간(초). 공중에서는 몸만 돌고 밀지 않는다
  sparkSpeed: 1.25, // 빛을 던지는 속도(화면 높이/초)
  sparkGravity: 1.6,
  sparkMax: 8, // 벽에 붙여 둘 수 있는 빛
  sparkFade: 0.6, // 빛이 스러지는 시간(초)
  throwTime: 0.22, // 던지는 자세를 보이는 시간(초)
  sizes: Object.freeze([0.6, 1, 1.6]), // 작게, 보통, 크게
  sitAfter: 8 // 이만큼 가만히 있으면 앉는다(초)
})

// 누른 순간 한 번만 참으로 오는 입력
const TAPS = ['rope', 'greet', 'roll', 'throw', 'size', 'runLock', 'hop']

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

// 겨눈 쪽과 이만큼(라디안) 안에 있는 물건을 천장보다 먼저 고르고, 이보다 벌어진 곳에는 걸지 않는다
const AIM_NEAR = 0.35, AIM_FAR = Math.PI / 3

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
    rope: null, // 매달린 줄 { mode: 'hang'|'climb', x, y, plat, len, th, om }
    shot: null, // 날아가는 줄. x, y가 줄 끝
    gliding: false,
    lean: 0, stretch: 1, charge: 0, // 그림이 쓰는 기울임, 늘어남, 모은 힘(0~1)
    respawns: 0, paused: false, sparks: [],
    size: 1, runLock: false, aim: null, turn: 0,
    busyHands: false, // 놀이가 L1을 다른 데 쓰는 동안 참. 몸은 구르지 않는다
    sparkMax: null, // 놀이가 정하는 빛의 수. 없으면 PHYSICS.sparkMax
    ropeTo: null, // 놀이가 정하는 줄 걸 곳. { plat } 그 선 먼저, { x1, x2 } 그 사이에 있으면 바로 위 천장, { point: {x, y} } 그 점을 낚아채고 돌아온다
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
  let rollFast = 0 // 0보다 크면 빠르게 내려 저절로 구르는 중이고 그 속도다
  let carry = false // 줄이나 멀리 뛰기의 기세로 날아가는 중. 걷는 속도로 덮지 않는다
  let flip = null // 공중제비 { t, time, turns }
  let shotHeld = false // 줄을 쏜 단추를 아직 떼지 않았다
  let lastHook = null // 마지막으로 매달린 물건 { plat, x, time }. 놓은 직후에는 거기에 다시 걸지 않는다
  let ropePress = null // 줄에 매달려 줄 단추를 누른 때 { t, swing, len }
  let burstTime = 0, burstDir = 1, airBurst = false
  let kickWait = 0, kickTime = 0, leapTime = 0
  let chargeTime = 0, chargeKeep = 0
  let slam = 0 // 내려찍기: 0 없음, 양수는 멈칫하며 남은 시간, -1은 떨어지는 중
  let slamTime = 0, squash = 0
  let wallTime = 0, wallSide = 0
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

  // 기세와 자세 시계를 모두 처음으로
  function calm() {
    state.shot = null
    state.lean = state.charge = state.turn = 0
    state.stretch = 1
    rollFast = burstTime = kickWait = kickTime = leapTime = chargeTime = chargeKeep = 0
    slam = slamTime = squash = wallTime = 0
    carry = airBurst = false
    flip = ropePress = lastHook = null
    shotHeld = false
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
    state.ropeTo = state.sparkMax = null
    state.busyHands = false
    measure()
    rollTime = 0
    airRolled = false
    throwTime = 0
    calm()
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

  // 몸이 화면 밖으로 잘리지 않게 양 끝에서 몸 너비의 반만큼 안쪽에 선다
  const side = () => Math.min(0.5, 0.36 * bodyH / aspectNow)
  // 그 선에서 설 수 있는 가로 자리. 화면 끝에 걸친 짧은 물건은 안쪽 끝 한 점이다.
  function standOn(l) {
    const m = side(), lo = Math.max(l.x1, m), hi = Math.min(l.x2, 1 - m)
    if (lo <= hi) return [lo, hi]
    const x = l.x2 < m ? l.x2 : l.x1 > 1 - m ? l.x1 : 0.5
    return [x, x]
  }
  // 키가 바뀌어 끝에서 잘리면 안으로 옮긴다
  function tuck() {
    const s = state, l = s.support < 0 ? GROUND : lines[s.support], [lo, hi] = s.onGround && l ? standOn(l) : [side(), 1 - side()]
    s.x = clamp(s.x, lo, hi)
    if (s.onGround && l) s.y = lineY(l, s.x)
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
    const r = state.shot || state.rope
    return r && { x: r.x, y: r.y, attached: r === state.rope || r.stuck }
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
    tuck()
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
    tuck()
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
    if (live.length > (s.sparkMax || PHYSICS.sparkMax)) live[0].glow = 0.999 // 가장 오래된 것부터 스러진다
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

  // 줄을 댈 곳. 놀이가 정한 곳이 먼저고, 겨누면(오른쪽 스틱) 그 방향 가까이에 있는 것을,
  // 아니면 가는 쪽 35도 앞으로 곧장 쏘아 먼저 닿는 물건 윗선이나 화면 맨 위를 고른다.
  function findAnchor(aimX, aimY, alen, dir) {
    const s = state, aimed = alen > 0.3, to = aimed ? null : s.ropeTo
    if (to?.point) return { x: to.point.x, y: to.point.y, plat: -1, point: true }
    const cands = []
    const add = (x, y, plat) => {
      if (!(x >= 0 && x <= 1)) return
      if (!(y - s.y <= -0.02)) return // 발보다 위여야 한다
      const dx = (x - s.x) * aspectNow, dy = y - s.y
      const d = Math.hypot(dx, dy)
      if (d < 1e-3 || d > PHYSICS.ropeReach) return
      cands.push({ x, y, plat, dx: dx / d, dy: dy / d, d })
    }
    // 겨눈 쪽(몸 가운데에서)과 벌어진 각도. 같은 쪽이면 가까운 것이 먼저다.
    const midY = s.y - bodyH / 2, push = Math.atan2(aimY, aimX)
    const off = c => { const a = Math.abs(Math.atan2(c.y - midY, (c.x - s.x) * aspectNow) - push); return Math.min(a, 2 * Math.PI - a) }
    const nearest = list => list.length ? list.reduce((a, b) => b.d < a.d ? b : a) : null
    const addLine = i => {
      const l = lines[i], lo = Math.max(l.x1, 0), hi = Math.min(l.x2, 1)
      add(l.x1, l.y1, i)
      add(l.x2, l.y2, i)
      if (hi >= lo) add(clamp(s.x, lo, hi), lineY(l, clamp(s.x, lo, hi)), i)
    }
    if (to) {
      if (to.plat >= 0) { if (lines[to.plat]) addLine(to.plat) }
      else if (s.x >= to.x1 && s.x <= to.x2) add(clamp(s.x, 0.02, 0.98), 0, -1)
      if (cands.length) return nearest(cands)
    }
    if (aimed) {
      lines.forEach((l, i) => {
        add(l.x1, l.y1, i)
        add(l.x2, l.y2, i)
        const slope = (l.y2 - l.y1) / (l.x2 - l.x1) / aspectNow, down = aimY - slope * aimX
        const t = (lineY(l, s.x) - midY) / down, x = s.x + aimX * t / aspectNow
        if (t > 0 && x >= l.x1 && x <= l.x2) add(x, lineY(l, x), i)
      })
      const best = list => list.reduce((a, b) => a && off(a) + 0.05 * a.d <= off(b) + 0.05 * b.d ? a : b, null)
      const thing = best(cands)
      if (thing && off(thing) <= AIM_NEAR) return thing
      cands.length = 0
      if (aimY < -0.05) add(s.x - aimX * midY / aimY / aspectNow, 0, -1)
      return cands[0] || (thing && off(thing) <= AIM_FAR ? thing : null)
    }
    // 35도 앞이 줄보다 멀면(바닥에서) 닿는 데까지만 앞에 건다
    const hy = s.y, ahead = Math.min(PHYSICS.ropeAhead * hy, Math.sqrt(Math.max(0, (PHYSICS.ropeReach - 0.002) ** 2 - hy * hy)))
    const tx = clamp(s.x + ahead * dir / aspectNow, 0.02, 0.98)
    let best = null
    lines.forEach((l, i) => {
      const d0 = hy - lineY(l, s.x), d1 = -lineY(l, tx)
      if (d0 <= 0.02 || d1 >= 0) return
      const t = d0 / (d0 - d1), x = s.x + (tx - s.x) * t
      if (lastHook?.plat === i && s.time - lastHook.time < PHYSICS.againWait && Math.abs(x - lastHook.x) * aspectNow < PHYSICS.againNear) return
      if (x >= l.x1 && x <= l.x2 && (!best || t < best.t)) best = { t, x, y: lineY(l, x), i }
    })
    if (best) add(best.x, best.y, best.i)
    else add(tx, 0, -1)
    return nearest(cands)
  }

  // 줄을 쏜다. 매달린 줄이 있으면 새 줄이 박힐 때까지 놓지 않는다.
  function shoot(aimX, aimY, alen, dir) {
    const s = state
    if (!dir) dir = Math.abs(s.vx) > 0.2 && !s.onGround ? Math.sign(s.vx) : s.facing
    if (!s.rope) s.facing = alen > 0.3 && Math.abs(aimX) > 0.2 ? Math.sign(aimX) : dir
    const a = findAnchor(aimX, aimY, alen, dir)
    const [x, y] = hand()
    s.shot = { x, y, t: 0, hit: !!a, stuck: false, point: !!a?.point, plat: a ? a.plat : -1, ax: 0, ay: 0, out: 0, sag: 0 }
    if (a) { s.shot.ax = a.x; s.shot.ay = a.y } else {
      const dx = alen > 0.3 ? aimX / alen : 0.6 * dir, dy = alen > 0.3 ? aimY / alen : -0.8
      s.shot.ax = x + dx * 0.5 / aspectNow
      s.shot.ay = y + dy * 0.5
    }
    shotHeld = true
    s.gliding = false
    glideHold = -1
    rollTime = rollFast = greetTime = burstTime = slam = leapTime = kickTime = 0
    flip = null
    tell('shot', -1, 0.4, x, y)
  }

  function stepShot(dt, dir) {
    const s = state, r = s.shot, [hx, hy] = hand()
    r.t += dt
    const t = r.t - PHYSICS.shotWind
    if (t <= 0) { r.x = hx; r.y = hy; return }
    if (r.point && !r.stuck && s.ropeTo?.point) { r.ax = s.ropeTo.point.x; r.ay = s.ropeTo.point.y }
    const at = k => { r.out = k; r.x = hx + (r.ax - hx) * k; r.y = hy + (r.ay - hy) * k }
    if (r.hit) {
      const time = clamp(Math.hypot((r.ax - hx) * aspectNow, r.ay - hy) / PHYSICS.shotSpeed, 0.05, PHYSICS.shotFly)
      if (!r.stuck && t < time) return at(t / time)
      at(1)
      if (!r.stuck) { r.stuck = true; r.t = PHYSICS.shotWind + PHYSICS.shotFly; tell('rope', r.plat, 0.6, r.x, r.y); return }
      if (t < PHYSICS.shotFly + PHYSICS.shotStick) return
      if (!r.point) return hangOn(dir)
      r.hit = false // 낚아챈 줄은 바로 감긴다
      r.t = PHYSICS.shotWind + PHYSICS.missOut + PHYSICS.missDrop
      return
    }
    const drop = t - PHYSICS.missOut, back = drop - PHYSICS.missDrop
    if (drop < 0) return at(t / PHYSICS.missOut)
    r.stuck = false
    r.sag = clamp(drop / PHYSICS.missDrop, 0, 1)
    at(back < 0 ? 1 : 1 - back / PHYSICS.missBack)
    r.y += 0.08 * r.sag * r.out
    if (back >= PHYSICS.missBack) s.shot = null
  }

  // 줄이 박혔다: 지금 속도를 이어받아 매달린다. 매달릴 틈이 없는 낮은 물건이면 바로 그 위로 오른다.
  function hangOn(dir) {
    const s = state, { ax, ay, plat } = s.shot, from = s.rope
    const dx = (s.x - ax) * aspectNow, dy = s.y - ay, len = Math.max(0.02, Math.hypot(dx, dy)), th = Math.atan2(dx, dy)
    const vx = s.onGround ? dir * PHYSICS.walk : s.vx, vy = s.onGround ? 0 : s.vy
    let v = vx * Math.cos(th) - vy * Math.sin(th)
    const speed = Math.hypot(vx, vy)
    if ((from || carry) && speed > 0.35) v = Math.sign(Math.abs(v) > 0.05 ? v : vx || 1) * Math.max(Math.abs(v), speed * 0.9)
    s.rope = {
      mode: 'hang', x: ax, y: ay, plat, len, th, om: v / len, taut: true, age: 0, reel: 0,
      pull: s.onGround ? PHYSICS.hangLift : 0.04, lim: Math.abs(th), take: true, bends: []
    }
    if (plat >= 0 && ay + ropeMin >= (s.onGround ? s.y : 1) - 0.01) mount(s.rope)
    if (s.shot.next) ropePress = { t: 0, way: 0, len }
    s.shot = null
    s.onGround = false
    s.support = -1
    s.holding = s.gliding = false
    s.holdTime = 0
    glideHold = dropFrom = -1
    greetTime = coyote = buffer = slam = rollTime = rollFast = burstTime = leapTime = kickTime = 0
    airBurst = airRolled = carry = false
    flip = null
    tell('taut', plat, 0.5)
  }

  // 감아 올린 끝: 매달린 물건 위로 올라선다
  function mount(r) {
    const l = lines[r.plat]
    r.mode = 'climb'
    r.tx = clamp(r.x, ...standOn(l))
    r.ty = lineY(l, r.tx)
    ropePress = null
  }

  // 줄 길이를 바꾼다. 감으면 팔을 오므린 것처럼 더 빨리 돈다.
  function resize(r, len) {
    r.om *= (r.len / len) ** 2
    r.len = len
  }

  // 진자: 줄 길이를 바꾸고 좌우로 밀면 점점 크게 흔들리되 한도와 화면 안을 지킨다.
  function stepHang(dt, dir, up, down) {
    const s = state, r = s.rope
    const AX = r.x * aspectNow, AY = r.y
    r.age += dt
    if (r.pull > 0) {
      const d = Math.min(r.pull, PHYSICS.hangLift / PHYSICS.pullTime * dt)
      r.pull -= d
      if (r.len - d > ropeMin) r.len -= d
    }
    if (down) r.take = false
    // 발이 바닥에 끌리지 않게 매달리는 동안 조금씩 감긴다. 아래로 밀면 그만둔다.
    const free = Math.max(ropeMin, 0.94 - AY)
    if (r.take && r.len > free) resize(r, Math.max(free, r.len - 0.5 * dt))
    const rate = r.reel ? r.reel : up ? PHYSICS.ropeSpeed : 0
    if (rate) {
      if (r.len > ropeMin) resize(r, Math.max(ropeMin, r.len - rate * dt))
      else if (r.plat >= 0) return mount(r)
    } else if (down) { // 줄이 눕다시피 하면 벽에 닿은 몸이 튀지 않게 천천히 늘인다
      const ease = clamp(2.5 * Math.cos(r.th), 0.1, 1)
      resize(r, Math.max(r.len, Math.min(PHYSICS.ropeReach, r.len + PHYSICS.ropeSpeed * ease * dt)))
    }
    if (r.len < ropeMin) r.len = Math.min(ropeMin, r.len + 1.2 * dt)
    const L = r.len
    r.om += (-PHYSICS.gravity * Math.sin(r.th) + dir * PHYSICS.hangPump) / L * dt
    r.om -= r.om * PHYSICS.hangDamp * dt
    const most = PHYSICS.hangSpeed / L
    r.om = clamp(r.om, -most, most)
    r.th += r.om * dt
    // 화면 양 끝과 천장(머리가 닿는 높이)에서 튕긴다
    r.lim = Math.max(0, r.lim - 2 * dt)
    const top = Math.acos(clamp((bodyH - AY) / L, -1, 0.98))
    const lim = Math.max(r.lim, Math.min(PHYSICS.hangMax, top))
    const X = AX + L * Math.sin(r.th), M = side() * aspectNow, wall = X < M ? (M - AX) / L : X > aspectNow - M ? (aspectNow - M - AX) / L : null
    if (wall !== null || Math.abs(r.th) > lim) {
      const a = Math.asin(clamp(wall ?? 0, -1, 1))
      if (wall !== null) r.th = Math.abs(r.th) > Math.PI / 2 ? Math.sign(r.th) * Math.PI - a : a
      r.th = clamp(r.th, -lim, lim)
      // 물건에 매달려 옆으로 다 올라간 것은 부딪힌 것이 아니라 꼭대기다: 튕기지 않고 멈췄다 내려온다
      if (wall === null && lim === PHYSICS.hangMax) r.om = 0
      if (Math.abs(r.om) * L > 0.5) tell('bounce', -1, Math.abs(r.om) * L / PHYSICS.hangSpeed)
      r.om *= -PHYSICS.bounce
    }
    const bx = s.x, by = s.y
    s.x = clamp((AX + L * Math.sin(r.th)) / aspectNow, side(), 1 - side())
    s.y = AY + L * Math.cos(r.th)
    if (r.pull <= 0) bend(r, bx * aspectNow, by)
    s.vx = r.len * Math.cos(r.th) * r.om
    s.vy = -r.len * Math.sin(r.th) * r.om
    if (dir) s.facing = dir
    else if (Math.abs(s.vx) > 0.5) s.facing = Math.sign(s.vx)
    if (s.y >= 1) { carry = true; touchDown(s.x, 1, -1) }
  }

  // 줄이 물건 윗선의 끝을 스치면 거기서 한 번 꺾이고, 되돌아오면 풀린다. (bx, by)는 한 걸음 전의 발.
  function bend(r, bx, by) {
    const s = state, ax = r.x * aspectNow, ay = r.y, x = s.x * aspectNow, y = s.y
    const cross = (ux, uy, vx, vy) => ux * vy - uy * vx
    const turn = (px, py, len) => { const v = r.om * r.len; r.x = px / aspectNow; r.y = py; r.len = len; r.om = v / len; r.th = Math.atan2(x - px, y - py) }
    const from = r.bends[0]
    if (from) {
      // 지금 축(물건 끝)에서 처음 고리 쪽으로 이은 곧은 줄을 되넘으면 푼다
      const fx = from.x * aspectNow, ux = ax - fx, uy = ay - from.y, d = Math.hypot(ux, uy)
      if (cross(ux, uy, x - ax, y - ay) / d * from.side < -PHYSICS.unbend && ux * (x - ax) + uy * (y - ay) > 0) {
        r.bends = []
        r.plat = from.plat
        turn(fx, from.y, Math.hypot(x - fx, y - from.y))
      }
      return
    }
    let best = null
    lines.forEach((l, i) => {
      if (i === r.plat) return
      for (const [ex, py, ox, oy] of [[l.x1, l.y1, l.x2, l.y2], [l.x2, l.y2, l.x1, l.y1]]) {
        if (ex <= 0 || ex >= 1) continue
        const px = ex * aspectNow, ux = px - ax, uy = py - ay, d = Math.hypot(ux, uy)
        const c0 = cross(ux, uy, bx - ax, by - ay), c1 = cross(ux, uy, x - ax, y - ay)
        if (c0 * c1 > 0 || c0 === c1 || d < 0.03 || r.len - d < ropeMin) continue
        const t = c0 / (c0 - c1), qx = bx + (x - bx) * t - ax, qy = by + (y - by) * t - ay
        if (ux * qx + uy * qy <= 0 || Math.hypot(qx, qy) <= d) continue // 끝이 고리와 발 사이에 있어야 한다
        // 발이 넘어간 쪽에 물건이 있어야(바깥에서 안쪽으로) 걸린다
        if (cross(ux, uy, ox * aspectNow - ax, oy - ay) * (c1 - c0) <= 0) continue
        if (!best || t < best.t) best = { t, px, py, d, i, side: Math.sign(c1 - c0) }
      }
    })
    if (!best) return
    r.bends = [{ x: r.x, y: r.y, plat: r.plat, side: best.side }]
    r.plat = best.i
    turn(best.px, best.py, r.len - best.d)
    tell('bend', best.i, 0.3, r.x, r.y)
  }

  // 물건 위로 올라서기
  function stepClimb(dt) {
    const s = state, r = s.rope
    const dx = (r.tx - s.x) * aspectNow, dy = r.ty - s.y, d = Math.hypot(dx, dy), go = PHYSICS.climbSpeed * 1.4 * dt
    s.vx = s.vy = 0
    if (d <= go) return touchDown(r.tx, r.ty, r.plat)
    s.x += dx / d * go / aspectNow
    s.y += dy / d * go
    r.len = Math.hypot((s.x - r.x) * aspectNow, s.y - r.y)
  }

  // 줄을 놓는다. X로 뛰어 놓으면 위로 더 솟으며 몸이 돈다.
  function letGo(leap, dir) {
    const s = state
    s.rope = s.shot = ropePress = null // 다음 줄을 쏘던 중이면 그것도 거둔다
    s.gliding = false
    glideHold = -1
    carry = true
    if (!leap) return
    if (dir && s.vx * dir < PHYSICS.walk) s.vx = dir * PHYSICS.walk
    s.vy = Math.min(s.vy - PHYSICS.leaveUp, -PHYSICS.leaveMin)
    if (Math.abs(s.vx) > 0.1) s.facing = Math.sign(s.vx)
    tumble(Math.abs(s.vx) >= 1.6 ? 2 : 1)
    tell('release', -1, clamp(Math.abs(s.vx) / PHYSICS.hangSpeed, 0.2, 1))
  }

  // 공중제비. 땅에 닿기 0.12초 전에는 바로 서도록 시간을 맞춘다.
  function tumble(turns) {
    const s = state, g = PHYSICS.gravity
    const air = (-s.vy + Math.sqrt(Math.max(0, s.vy * s.vy + 2 * g * (1 - s.y)))) / g - 0.12
    if (air < 0.7) turns = 1
    flip = { t: 0, turns, time: clamp(air, 0.25, 0.45 * turns) }
  }

  // 발이 닿았다. 빠르게 내리면 구르고, 내려찍었으면 납작해진다.
  function touchDown(x, y, support) {
    const s = state, speed = Math.abs(s.vx), hard = slam < 0
    s.x = x
    s.y = y
    s.onGround = true
    s.support = support
    s.holding = s.gliding = false
    s.holdTime = 0
    s.rope = ropePress = null
    if (carry && !hard && speed >= PHYSICS.landRoll) {
      rollFast = Math.min(speed, PHYSICS.hangSpeed)
      rollDir = Math.sign(s.vx)
      rollTime = PHYSICS.rollTime
      airRolled = false
      tell('tumble', support, rollFast / PHYSICS.hangSpeed)
    }
    if (hard) { slamTime = 0.18; tell('slam', support, 1) }
    squash = hard ? 0.4 : clamp((s.vy - 0.8) * 0.12, 0, 0.16)
    s.vx = s.vy = 0
    glideHold = dropFrom = -1
    greetTime = coyote = slam = leapTime = kickTime = 0
    if (burstTime > 0) burstTime = 0
    carry = airBurst = false
    flip = null
  }

  function step(dt, inp) {
    const s = state
    const wasGround = s.onGround, wasSupport = s.support, impact = s.vy
    const press = {}
    for (const k of TAPS) press[k] = !!inp[k] && !was[k]
    for (const k of TAPS) was[k] = !!inp[k]
    let dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0)
    const stick = dir
    const pace = Number.isFinite(inp.pace) && dir ? inp.pace : 1 // 스틱을 민 만큼. 그냥 걷기에만 곱한다
    const jumpHeld = !!inp.jump
    const downHeld = !!inp.down
    const upHeld = !!inp.up
    const crouchHeld = !!inp.crouch
    if (press.runLock) s.runLock = !s.runLock
    const dashHeld = !!inp.dash || s.runLock
    const burstPressed = !!inp.dash && !was.dash
    was.dash = !!inp.dash
    const crossPressed = jumpHeld && !prevJump
    // 위로 뛰기(스틱, 십자키, ↑)는 줄이 있거나 겨누는 동안에는 뛰기가 아니다
    const jumpPressed = crossPressed || press.hop && !s.rope && !s.shot && !inp.aim
    const crouchPressed = crouchHeld && !prevCrouch
    prevJump = jumpHeld
    prevCrouch = crouchHeld
    const aimX = Number.isFinite(inp.aimX) ? inp.aimX : 0, aimY = Number.isFinite(inp.aimY) ? inp.aimY : 0
    const alen = Math.hypot(aimX, aimY)
    s.time += dt
    const busy = dir || jumpHeld || downHeld || upHeld || crouchHeld || inp.dash || inp.aim || alen > 0.3 || TAPS.some(k => press[k])
    idleTime = busy || !s.onGround || s.rope || s.shot ? 0 : idleTime + dt
    const ease = v => Math.max(0, v - dt)
    throwTime = ease(throwTime); greetTime = ease(greetTime); buffer = ease(buffer); coyote = ease(coyote)
    kickWait = ease(kickWait); kickTime = ease(kickTime); leapTime = ease(leapTime); chargeKeep = ease(chargeKeep)
    slamTime = ease(slamTime); wallTime = ease(wallTime)
    squash = Math.max(0, squash - dt * 1.6)
    if (press.size) changeSize()

    // 네모는 언제나 앞으로 힘주기
    const outranked = !s.onGround && !s.rope && (crouchPressed || jumpPressed && coyote > 0)
    if (burstPressed && !outranked) {
      if (s.rope) {
        if (s.rope.mode === 'hang' && kickWait <= 0) {
          const way = Math.abs(s.rope.om) * s.rope.len > 0.15 ? Math.sign(s.rope.om) : dir || s.facing
          s.rope.om += way * PHYSICS.kick / s.rope.len
          s.facing = way
          kickWait = PHYSICS.kickWait
          kickTime = 0.2
          tell('kick', -1, 0.6)
        }
      } else if (s.onGround || !airBurst) {
        burstDir = dir || (carry && Math.abs(s.vx) > 0.2 ? Math.sign(s.vx) : s.facing)
        burstTime = PHYSICS.burstTime
        rollTime = rollFast = slam = greetTime = 0
        flip = null
        s.gliding = false
        glideHold = -1
        s.facing = burstDir
        s.holding = false
        if (!s.onGround) { airBurst = carry = true; s.vy = Math.min(s.vy, -0.25) }
        tell('burst', s.support, 0.7)
      }
    }

    // 구르기: 바닥에서는 짧게 구르고 공중에서는 한 번 앞으로 나간다. 매달리거나 버티는 중에는 하지 않는다.
    if (s.onGround) airRolled = false
    if (press.roll && !s.busyHands && rollTime <= 0 && !s.rope && !s.holding && !airRolled && burstTime <= 0 && !slam) {
      rollDir = dir || s.facing
      rollTime = s.onGround ? PHYSICS.rollTime : PHYSICS.airRollTime
      rollFast = 0
      airRolled = !s.onGround
      flip = null
    }
    if (rollFast && (stick === -rollDir || rollTime <= 0)) rollTime = rollFast = 0 // 저절로 구르는 것은 반대로 밀면 그친다
    const rolling = rollTime > 0, bursting = burstTime > 0
    if (rolling) {
      const whole = airRolled ? PHYSICS.airRollTime : PHYSICS.rollTime
      s.turn = clamp(1 - rollTime / whole, 0, 1) // 구르며 돈 만큼(0~1). 그림이 쓴다
      rollTime -= dt
      if (!airRolled) dir = rollDir
      s.facing = rollDir
    } else if (bursting) {
      dir = burstDir
    } else if (s.onGround && inp.dash && !crouchHeld && !s.shot) dir ||= s.facing // 네모를 누르고 있으면 스틱이 가운데여도 달린다
    if (jumpPressed && !s.onGround && !s.rope) buffer = PHYSICS.grace

    // 줄 단추. 매달려 있으면 누르는 즉시 감고, 짧게 뗐으면 흔들리던 때는 다음 줄, 멈춰 있던 때는 한 뼘만 오른다.
    if (press.rope) {
      if (s.shot && s.shot.hit) s.shot.next = true
      else if (!s.rope) shoot(aimX, aimY, alen, stick)
      else if (s.rope.mode === 'hang') {
        // 흔들리는 중인지, 어느 쪽인지는 누른 순간에 정한다. 되돌아서는 꼭대기에서는 스틱이 가리키는 쪽으로 친다.
        const v = s.rope.om * s.rope.len, turning = Math.abs(v) < PHYSICS.swing && Math.abs(s.rope.th) > 0.25
        ropePress = { t: 0, way: turning ? stick : Math.abs(v) >= PHYSICS.swing ? Math.sign(v) : 0, len: s.rope.len }
      }
    }
    // 쏜 단추를 떼지 않고 있으면 매달린 뒤 이어서 오른다
    if (!inp.ropeHold && !press.rope) shotHeld = false
    if (shotHeld && s.rope?.mode === 'hang' && !s.shot && !ropePress && s.rope.age >= PHYSICS.holdClimb) ropePress = { t: PHYSICS.tapTime, way: 0, len: s.rope.len }
    if (ropePress && s.rope) {
      const p = ropePress
      p.t += dt
      if (!p.up && !inp.ropeHold && !press.rope) {
        p.up = true
        if (p.t >= PHYSICS.tapTime) ropePress = null
        else if (p.way) { ropePress = null; shoot(aimX, aimY, alen, p.way) }
      }
      if (p.up && s.rope.len <= p.len - PHYSICS.hop) ropePress = null
    }
    if (s.rope) s.rope.reel = !ropePress ? 0 : ropePress.t < PHYSICS.tapTime && !ropePress.up ? PHYSICS.reelSlow : PHYSICS.climbSpeed
    if (s.shot) stepShot(dt, stick)
    if (s.rope?.plat >= 0) lastHook = { plat: s.rope.plat, x: s.rope.x, time: s.time }

    // 모으기: 웅크린 동안 찬다. 단추를 뗀 직후에 뛰어도 쳐 준다.
    if (s.onGround && crouchHeld && !rolling && !bursting && !s.shot) {
      const full = chargeTime >= PHYSICS.charge
      chargeTime = Math.min(PHYSICS.charge, chargeTime + dt)
      chargeKeep = 0.12
      if (!full && chargeTime >= PHYSICS.charge) tell('charge', s.support, 0.3)
    } else if (chargeKeep <= 0 || !s.onGround) chargeTime = 0
    s.charge = chargeTime / PHYSICS.charge

    const jump = () => {
      const power = s.charge, far = dashHeld && dir && !power
      tell(far ? 'leap' : power > 0.5 ? 'spring' : 'jump', s.onGround ? s.support : -1, 0.3 + 0.4 * power)
      s.onGround = false
      s.support = -1
      s.holding = false
      s.holdTime = 0
      s.vy = power ? -Math.sqrt(2 * PHYSICS.gravity * (APEX + PHYSICS.chargeRise * power)) : -PHYSICS.jumpSpeed
      carry = far || rollFast > 0
      s.vx = carry ? dir * Math.max(rollFast * 0.9, far ? PHYSICS.leap : 0) : dir * PHYSICS.walk * (dashHeld ? 1 : pace)
      if (far) leapTime = 0.3
      rollTime = rollFast = burstTime = chargeTime = chargeKeep = 0
      s.gliding = false
      glideHold = -1
      greetTime = 0
      coyote = 0
      buffer = 0
      dropFrom = -1
      squash = 0
      if (power > 0.8) tumble(1)
    }

    let fresh = false // 줄을 방금 놓은 걸음: X를 누른 채여도 날개를 펴지 않는다
    if (s.rope && (crossPressed || crouchPressed)) {
      if (s.rope.mode === 'climb' && crossPressed) { /* 다 오를 때까지 기다린다 */ } else { letGo(crossPressed, stick); fresh = true }
      buffer = 0
    }
    if (s.rope) {
      if (s.rope.mode === 'hang') stepHang(dt, stick, upHeld, downHeld)
      else stepClimb(dt)
    } else if (s.onGround) {
      const isGround = s.support < 0
      const line = isGround ? GROUND : lines[s.support]
      if (jumpPressed || buffer > 0) {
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
        rollFast = burstTime = 0
      } else {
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
          if (crouchHeld && !s.shot && !rolling && !bursting) {
            // 웅크리기: 제자리에 낮게 앉는다
            s.vx = 0
            s.y = lineY(line, s.x)
          } else {
            const sp = rolling && rollFast ? rollFast * (1 - 0.3 * s.turn) : bursting ? PHYSICS.burst
              : PHYSICS.walk * (rolling ? PHYSICS.roll : dashHeld ? PHYSICS.dash : pace)
            if (dir) s.facing = dir
            s.vx = dir * sp
            if (dir) {
              const [lo, hi] = standOn(line), m = side()
              const nx = s.x + dir * sp / aspectNow * dt
              if (nx < lo || nx > hi) {
                const edge = nx < lo ? lo : hi
                s.x = edge
                s.y = lineY(line, edge)
                if (isGround || edge <= m || edge >= 1 - m || (rollFast || bursting) && stick !== dir) {
                  // 화면 끝, 또는 저절로 구르거나 튀어 나가다 만난 선반 끝: 그 자리에 선다
                  s.vx = 0
                  if (rollFast || bursting) rollTime = rollFast = burstTime = 0
                } else {
                  s.holding = true
                  rollTime = rollFast = burstTime = 0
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
    } else if (jumpPressed && coyote > 0) {
      jump()
    } else {
      fly(dt, dir, { stick, pace, jumpHeld: jumpHeld && !fresh, crossPressed: crossPressed && !fresh, crouchPressed: crouchPressed && !fresh, downHeld, dashHeld, bursting })
    }
    if (bursting && burstTime > 0) {
      burstTime = ease(burstTime)
      if (burstTime <= 0 && !s.onGround) s.vx = burstDir * 1 // 치고 나간 뒤에는 달리는 것보다 조금 빠르게 이어 간다
    }

    if (buffer > 0 && s.onGround && !wasGround && !s.shot) { dir = stick; jump() }

    if (s.onGround && s.x >= 0 && s.x <= 1 && s.y <= 1 + 1e-9) {
      lastSafe = { x: s.x, y: s.y, support: s.support }
    }

    // 인사: 가만히 서 있을 때만 시작하고, 걷거나 뛰거나 줄을 쓰면 그만둔다
    const still = s.onGround && !s.shot && !crouchHeld && !s.holding && !dir && !jumpHeld
    if (!still) greetTime = 0
    else if (press.greet && greetTime <= 0) greetTime = PHYSICS.greetTime

    if (flip && !s.onGround) {
      flip.t += dt
      const k = clamp(flip.t / flip.time, 0, 1)
      s.turn = flip.turns * k
      if (k >= 1) flip = null
    }
    pose(dir, crouchHeld, dashHeld, dt, downHeld, pace)

    if (press.throw) throwSpark(aimX, aimY, alen)
    if (throwTime > 0 && ['stand', 'walk', 'dash', 'jump', 'fall'].includes(s.pose)) s.pose = 'throw'
    stepSparks(dt)

    // 겨누기: 지금 R2를 누르면 줄이 걸릴 자리
    const spot = inp.aim && !s.shot && !s.rope ? findAnchor(aimX, aimY, alen, stick || s.facing) : null
    s.aim = spot && { x: spot.x, y: spot.y }
    if (inp.aim && !spot && !s.shot && !s.rope) { // 걸릴 데가 없으면 빗나갈 자리까지만 보인다
      const [hx, hy] = hand(), dx = alen > 0.3 ? aimX / alen : 0.6 * s.facing, dy = alen > 0.3 ? aimY / alen : -0.8
      s.aim = { x: hx + dx * 0.5 / aspectNow, y: hy + dy * 0.5, miss: true }
    }

    const moved = wasGround !== s.onGround || wasSupport !== s.support
    if (moved && wasGround) tell('leave', wasSupport, 0)
    if (moved && s.onGround) tell('land', s.support, clamp(impact / PHYSICS.maxFall, 0.1, 1))
    if (s.onGround && dashHeld && dir && !rolling) {
      if (runTime <= 0) { runTime = 0.2; tell('run', s.support, 1) }
      runTime -= dt
    } else runTime = 0
  }

  // 줄 없이 공중에 있는 한 걸음
  function fly(dt, dir, { stick, pace, jumpHeld, crossPressed, crouchPressed, downHeld, dashHeld, bursting }) {
    const s = state
    // 벽 차기: 화면 끝에 닿은 직후 X
    if (crossPressed && wallTime > 0) {
      s.vx = -wallSide * PHYSICS.wallPush
      s.vy = -PHYSICS.jumpSpeed
      s.facing = -wallSide
      carry = true
      airBurst = airRolled = false
      flip = null
      wallTime = buffer = slam = leapTime = 0
      kickTime = 0.22
      jumpHeld = false
      tell('wall', -1, 0.6)
    }
    // 내려찍기: 멈칫했다가 곧장 떨어진다
    if (crouchPressed && !slam) {
      slam = PHYSICS.slamWait
      s.vx = 0
      s.shot = flip = null
      carry = false
      rollTime = burstTime = leapTime = kickTime = 0
    }
    // 날개: 공중에서 X를 한 번 더 누르고 있으면 천천히 내려오며 멀리 간다
    if (!jumpHeld || slam) { s.gliding = false; glideHold = -1 } else {
      if (crossPressed) glideHold = 0
      if (glideHold >= 0) {
        glideHold += dt
        if (glideHold >= PHYSICS.glideDelay) { s.gliding = true; flip = null }
      }
    }
    const rising = s.vy < 0
    if (slam) {
      s.vx = 0
      if (slam > 0) { slam -= dt; s.vy = 0; if (slam > 0) return; slam = -1 }
      s.vy = PHYSICS.slamSpeed
    } else {
      if (bursting && burstTime > 0) s.vx = burstDir * Math.max(PHYSICS.burst, Math.abs(s.vx))
      else if (carry) {
        const with_ = s.vx * stick
        if (with_ < 0) {
          s.vx += stick * PHYSICS.airBrake * dt
          if (s.vx * stick >= 0) carry = false
        } else if (stick && with_ < PHYSICS.walk) s.vx = stick * PHYSICS.walk
        if (s.gliding && Math.abs(s.vx) > PHYSICS.walk * PHYSICS.dash) s.vx -= Math.sign(s.vx) * dt
      } else s.vx = dir * PHYSICS.walk * (dashHeld || s.gliding ? PHYSICS.dash : pace)
      s.vy = Math.min(s.vy + PHYSICS.gravity * dt, s.gliding ? PHYSICS.glideFall : PHYSICS.maxFall)
    }
    const px = s.x, py = s.y
    const wantX = px + s.vx / aspectNow * dt, nx = clamp(wantX, side(), 1 - side())
    let ny = py + s.vy * dt
    if (wantX !== nx) {
      wallSide = wantX > nx ? 1 : -1
      wallTime = PHYSICS.wallTime
      if (carry) {
        if (Math.abs(s.vx) > 0.5) tell('bounce', -1, Math.abs(s.vx) / PHYSICS.hangSpeed)
        s.vx *= -PHYSICS.bounce
        burstTime = 0
        s.facing = -wallSide
      }
    }
    // 머리가 천장에 닿으면 멈추고, 기세로 솟던 중이면 튕긴다. 꼭대기에 선반이 있으면 그 위까지는 갈 수 있다.
    const top = Math.min(bodyH, ...lines.map(l => Math.min(l.y1, l.y2) - 0.03))
    if (s.vy < 0 && ny < top) {
      ny = Math.max(ny, Math.min(py, top))
      if (carry && s.vy < -0.5) tell('bounce', -1, -s.vy / PHYSICS.hangSpeed)
      s.vy *= carry ? -PHYSICS.bounce : 0
    }
    let landed = null
    const keep = (x, y, support) => { if (!landed || y < landed.y) landed = { x, y, support } }
    if (s.vy > 0) {
      const all = [GROUND, ...lines]
      for (let i = 0; i < all.length; i++) {
        if (dropFrom >= 0 && i === dropFrom + 1) continue
        const L = all[i]
        const d0 = py - lineY(L, px)
        const d1 = ny - lineY(L, nx)
        if (d0 <= 1e-9 && d1 >= 0) {
          const xc = px + (nx - px) * clamp(-d0 / (d1 - d0), 0, 1)
          // 물건 끝에 발이 조금 모자라면 그쪽으로 가던 때만 올려 준다
          const near = i ? PHYSICS.assist / aspectNow : 0
          const lo = L.x1 - (s.vx > 0 ? near : 0), hi = L.x2 + (s.vx < 0 ? near : 0)
          if (xc >= lo - 1e-9 && xc <= hi + 1e-9) {
            const x = i ? clamp(xc, L.x1, L.x2) : xc
            keep(x, lineY(L, x), i - 1)
          }
        }
      }
      // 가장 높이 오른 순간 발이 조금 모자라면 올려 준다
      if (!landed && rising && !downHeld && !slam) lines.forEach((l, i) => {
        if (i === dropFrom || nx < l.x1 || nx > l.x2) return
        const short = ny - lineY(l, nx)
        if (short > 0 && short <= PHYSICS.assist) keep(nx, lineY(l, nx), i)
      })
    }
    if (landed) return touchDown(landed.x, landed.y, landed.support)
    s.x = nx
    s.y = ny
    if (s.y > 1.15) {
      s.x = lastSafe.x
      s.y = lastSafe.y
      s.support = lastSafe.support
      s.vx = s.vy = 0
      s.onGround = true
      s.gliding = false
      glideHold = -1
      s.respawns++
      buffer = coyote = 0
      calm()
    }
  }

  // 지금 하는 일에 맞는 자세와 기울임, 늘어남. 움직임에는 영향을 주지 않는다.
  function pose(dir, crouchHeld, dashHeld, dt, downHeld, pace) {
    const s = state, f = s.facing
    s.tilt = 0
    s.lean = 0
    s.stretch = 1 - squash
    if (s.rope) {
      s.tilt = s.rope.mode === 'hang' ? -s.rope.th : 0
      s.pose = s.rope.mode === 'climb' ? 'climb' : kickTime > 0 ? 'kick' : 'hang'
      if (s.rope.age < 0.2) s.stretch = 1 + 0.15 * Math.sin(Math.PI * s.rope.age / 0.2)
    } else if (s.shot) {
      s.pose = 'rope'
      const t = s.shot.t
      s.lean = t < PHYSICS.shotWind ? -0.16 * f : s.shot.hit ? 0.2 * f : 0.08 * f
      s.stretch = t < PHYSICS.shotWind ? 0.88 : 1.06
    } else if (s.onGround) {
      if (s.holding) s.pose = 'wobble'
      else if (rollTime > 0) s.pose = 'roll'
      else if (burstTime > 0) { s.pose = 'burst' }
      else if (slamTime > 0) s.pose = 'slam'
      else if (crouchHeld) { s.pose = 'crouch'; s.stretch -= 0.22 * s.charge }
      else if (greetTime > 0) s.pose = 'greet'
      else if (dir) {
        s.pose = dashHeld ? 'dash' : 'walk'
        s.phase += dt * 7 * (dashHeld ? 1 : Math.sqrt(pace)) // 천천히 걸으면 발도 천천히 나간다
      } else {
        s.pose = idleTime >= PHYSICS.sitAfter ? 'sit' : 'stand'
        if (downHeld) s.stretch -= 0.14 // 더 내려갈 데가 없다: 몸만 살짝 낮춘다
      }
      s.tilt = s.support >= 0 ? lineTilt(lines[s.support], aspectNow) : 0
    } else if (slam) {
      s.pose = 'slam'
      s.stretch = slam > 0 ? 0.85 : 1.2
    } else if (rollTime > 0) s.pose = 'roll'
    else if (burstTime > 0) s.pose = 'burst'
    else if (s.gliding) s.pose = 'glide'
    else if (kickTime > 0) s.pose = 'kick'
    else if (flip) s.pose = 'flip'
    else if (leapTime > 0) s.pose = 'burst'
    else {
      s.pose = s.vy < 0 ? 'jump' : 'fall'
      if (carry) s.lean = clamp(s.vx * 0.14, -0.3, 0.3)
    }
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
