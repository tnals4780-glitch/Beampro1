// 자판·게임패드 입력. 놀이 안에서는 read(), 메뉴에서는 pad()/onPad()/pressed()/used()를 쓴다.
//
// 창 두 개(조종 창과 비추기 창)에서 각각 createInput을 만들어도 한 번 누름이 두 번으로 세어지지 않게:
// - read()는 "지금 눌려 있는가"라는 상태만 읽으므로 두 창에서 각각 불러도 된다.
// - pressed()는 "누름의 처음"을 세는 값이라 메뉴를 가진 조종 창에서만 부른다. 비추기 창은 read()만 쓴다.
//   비추기 창에도 누름이 필요하면 조종 창에서 pressed()를 한 번 읽어 BroadcastChannel로 넘긴다.
//   (두 창에서 각각 pressed()를 부르면 창마다 자기 기준으로 처음 누름을 세므로 두 번이 된다.)
// 단추를 한 번 누르면 한 번만 일어나는 동작(줄·인사)도 read()에서만 센다. 비추기 창은 read()를 부르지 않는다.
//
// 단추 표: 왼쪽 스틱·십자키/←→ = 걷기, X·Space = 뛰기, 네모·Shift = 앞으로 힘주기(누르고 있으면 달리기),
// 동그라미·S = 아래로(웅크려 모으기, 내려찍기, 줄 놓기), 세모·F = 인사, R2·E = 줄,
// 왼쪽 스틱 위·십자키 위·↑·W = 뛰기(hop, 넘는 순간 한 번), 줄에서는 오르기(up). 어느 쪽인지는 game.js가 정한다.
// 오른쪽 스틱 = 줄 방향(멈춤), L2·Q = 겨누기(누르고 있기. Q를 누른 채 ←→는 걷지 않고 겨눌 쪽을 고른다), L1·C = 구르기, R1·R = 빛 던지기, L3·Shift 두 번 = 달리기 고정,
// R3·Z = 크기, Options·Esc = 잠깐 멈춤, ↓·왼쪽 스틱 아래 = 내려가기.
//
// 크롬이 mapping을 "standard"로 주지 않는 DualShock 4·DualSense의 원시 배치(출처: Chromium
// device/gamepad/dualshock4_controller.cc의 ProcessAxisButtonData, device/gamepad/gamepad_standard_mappings_win.cc의
// MapperDualshock4/MapperDualSense, 십자키 문턱은 gamepad_standard_mappings.cc의 DpadFromAxis):
//   buttons 0..3 = 네모, X, 동그라미, 세모, buttons[5] = R1, buttons[7] = R2, buttons[9] = Options,
//   buttons[4] = L1, [6] = L2, [8] = SHARE, [10] = L3, [11] = R3, [13] = 터치패드(standard는 17), axes[3] = L2 눌림,
//   axes[0,1] = 왼쪽 스틱 x,y, axes[2,5] = 오른쪽 스틱 x,y, axes[4] = R2 눌림(-1..1), axes[9] = 십자키(hat 0..7, 뗌 8을 -1..1로 폄).
//   표에 있는 소니 제품(054c: 05c4·09cc·0ba0·0ce6·0df2·0e5f)일 때만 이 배치로 읽는다.
const LEFT = ['ArrowLeft', 'KeyA']
const RIGHT = ['ArrowRight', 'KeyD']
const JUMP = ['Space']
const DOWN = ['ArrowDown']
const CROUCH = ['KeyS']
const DASH = ['ShiftLeft', 'ShiftRight']
const UP = ['KeyW', 'ArrowUp']
const GREET = ['KeyF']
const ROPE = ['KeyE']
const PAUSE = ['Escape']
const AIMING = ['KeyQ']
const ROLL = ['KeyC']
const THROW = ['KeyR']
const SIZE = ['KeyZ']
const DOUBLE = 300 // Shift를 이 안에(밀리초) 두 번 누르면 달리기 고정
const HANDLED = new Set([...LEFT, ...RIGHT, ...JUMP, ...DOWN, ...CROUCH, ...DASH, ...UP, ...GREET, ...ROPE, ...PAUSE,
  ...AIMING, ...ROLL, ...THROW, ...SIZE])
const THRESHOLD = 0.35 // 이 이상 움직였거나 단추가 눌리면 "가운데가 아니다"
const START = 0.5 // 스틱 위아래 시작 문턱. 옆으로는 민 세기에서 옆이 차지하는 몫이다(위로 밀며 조금 기운 것은 걷기가 아니다)
const STOP = 0.25 // 멈춤 문턱 (시작보다 낮아서 가운데 근처 떨림에는 혼자 걷지 않는다)
const WALK = 0.2 // 옆으로 이만큼 밀면 천천히 걷기 시작하고
const REST = 0.16 // 이 아래면 선다. 0.12까지 쏠린 낡은 스틱도 놓으면 선다
const FULL = 0.85 // 이만큼 밀면 제 속도다. 끝까지 밀어도 1에 못 미치는 스틱이 있다
const AGAIN = 400 // 메뉴에서 누르고 있으면 이만큼(밀리초) 뒤부터 이어서 움직인다
const WAYS = ['up', 'down', 'left', 'right']
const HOP = 0.7 // 스틱을 위로 이만큼 밀면 뛴다. 옆보다 HOP_LEAD만큼은 커야 하고
const HOP_LEAD = 0.1
const HOP_REARM = 0.4 // 이 아래로 돌아와야 다시 뛴다
const AIM = 0.35 // 오른쪽 스틱을 이만큼 넘게 기울여야 겨눈다
const TRIGGER = 0.5 // 원시 배치에서 L2, R2를 누른 것으로 치는 축 문턱
const SONY = /054c/i
const PS_PRODUCT = /(05c4|09cc|0ba0|0ce6|0df2|0e5f)/i
const NO_PRESS = { confirm: false, back: false, options: false, up: false, down: false, left: false, right: false, share: false, touch: false }
const TAPS = ['rope', 'greet', 'roll', 'throw', 'size', 'runLock', 'hop'] // 누른 순간 한 번만 참

function isPlayStation(p) {
  const id = String(p?.id || '')
  return SONY.test(id) && PS_PRODUCT.test(id)
}

// 크로미움 DpadFromAxis와 같은 문턱. 시작 직후 0이 오는 수가 있어 0은 아무 방향도 아니다.
function dpadFromHat(d) {
  return {
    up: (d >= -1 && d < -0.7) || (d >= 0.95 && d <= 1),
    right: d >= -0.75 && d < -0.1,
    down: d >= -0.2 && d < 0.45,
    left: d >= 0.4 && d <= 1
  }
}

function controlsOf(p) {
  const b = i => !!p.buttons?.[i]?.pressed
  const ax = p.axes || []
  const raw = p.mapping !== 'standard' && isPlayStation(p)
  const none = { up: false, down: false, left: false, right: false }
  const dpad = raw
    ? (typeof ax[9] === 'number' ? dpadFromHat(ax[9]) : none)
    : { up: b(12), down: b(13), left: b(14), right: b(15) }
  return {
    stick: ax[0] || 0,
    stickY: ax[1] || 0,
    aimX: raw ? (ax[2] || 0) : (ax[2] || 0),
    aimY: raw ? (ax[5] || 0) : (ax[3] || 0),
    cross: raw ? b(1) : b(0),
    circle: raw ? b(2) : b(1),
    square: raw ? b(0) : b(2),
    greet: b(3),
    rope: b(7) || (raw && (ax[4] || 0) > TRIGGER),
    options: b(9),
    roll: b(4),
    throw: b(5),
    aim: b(6) || (raw && (ax[3] || 0) > TRIGGER),
    share: b(8),
    runLock: b(10),
    size: b(11),
    touch: raw ? b(13) : b(17),
    dpad,
    anyButton: (p.buttons || []).some(x => x && x.pressed),
    anyDpad: dpad.up || dpad.down || dpad.left || dpad.right
  }
}

// X를 메뉴 확인으로 누른 것이 다음 놀이의 뛰기로 이어지지 않게 하는 표시. 같은 창의 input들이 함께 본다.
let jumpConsumed = false

export function createInput(win = globalThis) {
  const held = new Set()
  const keyEdges = new Set() // 한 번 누름을 기다리는 자판 단추(줄·인사·멈춤)
  let padArmed = true
  let lastSig = null
  let connected = false
  let name = '게임패드'
  let prev = { ...NO_PRESS }
  let still = { way: '', at: 0 } // 메뉴에서 누르고 있는 쪽과 다음에 움직일 때
  const latch = new Map() // 패드마다 스틱 걷기 방향: -1 왼쪽, 1 오른쪽, 0 없음
  const latchY = new Map() // 패드마다 스틱 위아래: -1 위, 1 아래, 0 없음
  const pushed = new Map() // 패드마다 스틱을 위로 민 채인로 뛰었는지. 내려야 다시 센다
  const edges = new Map() // 패드마다 지난번에 눌려 있던 한 번 누름 단추
  const watchers = new Set()
  let shiftAt = -Infinity

  function onKeyDown(e) {
    if (!HANDLED.has(e.code)) return
    if (e.ctrlKey || e.altKey || e.metaKey) return // Ctrl+R 같은 브라우저 단축키는 그대로 둔다
    if (!held.has(e.code) && !e.repeat) {
      keyEdges.add(e.code)
      if (DASH.includes(e.code)) {
        const now = performance.now()
        if (now - shiftAt < DOUBLE) { keyEdges.add('runLock'); shiftAt = -Infinity } else shiftAt = now
      }
    }
    held.add(e.code)
    if (e.preventDefault) e.preventDefault()
  }
  function onKeyUp(e) {
    if (!HANDLED.has(e.code)) return
    held.delete(e.code)
    if (e.preventDefault) e.preventDefault()
  }
  function onBlur() {
    held.clear()
    keyEdges.clear()
    padArmed = false
    latch.clear()
    latchY.clear()
    pushed.clear()
  }
  function onPadEvent() { poll() }

  win.addEventListener('keydown', onKeyDown)
  win.addEventListener('keyup', onKeyUp)
  win.addEventListener('blur', onBlur)
  win.addEventListener('gamepadconnected', onPadEvent)
  win.addEventListener('gamepaddisconnected', onPadEvent)

  function getPads() {
    try { return (win.navigator?.getGamepads?.() || []).filter(Boolean) } catch { return [] }
  }

  // 메뉴에서는 왼쪽 스틱도 십자키처럼 쓴다. 확실히 민 쪽 하나만 받고, 놓기 전에는 다시 세지 않는다.
  function pressedState(pads) {
    const s = { ...NO_PRESS }
    const push = (v, other, was) => v > (was ? 0.4 : 0.6) && v > Math.abs(other)
    for (const p of pads) {
      const c = controlsOf(p)
      s.confirm = s.confirm || c.cross
      s.back = s.back || c.circle
      s.options = s.options || c.options
      s.share = s.share || c.share
      s.touch = s.touch || c.touch
      s.up = s.up || c.dpad.up || push(-c.stickY, c.stick, prev.up)
      s.down = s.down || c.dpad.down || push(c.stickY, c.stick, prev.down)
      s.left = s.left || c.dpad.left || push(-c.stick, c.stickY, prev.left)
      s.right = s.right || c.dpad.right || push(c.stick, c.stickY, prev.right)
    }
    return s
  }

  function notify() {
    for (const cb of watchers) cb({ connected, name })
  }

  // 패드를 읽고 연결 변화를 살핀다. 처음 보거나 꽂힘/빠짐이 바뀌면 아직 누르고 있던 것은 새 누름으로 치지 않는다.
  function poll() {
    const pads = getPads()
    const sig = pads.map(p => p.index ?? 0).join(',')
    if (sig !== lastSig) {
      const first = lastSig === null // 이미 꽂혀 있던 패드를 처음 본 것뿐이면 누름을 막지 않는다
      lastSig = sig
      latch.clear()
      latchY.clear()
      pushed.clear()
      edges.clear()
      if (!first) padArmed = false // 가운데로 돌아온 뒤에야 움직임·뛰기를 받는다
      prev = pads.length ? pressedState(pads) : { ...NO_PRESS }
    }
    if (!pads.some(p => { const c = controlsOf(p); return c.cross })) jumpConsumed = false
    const nextConnected = pads.length > 0
    const nextName = pads.some(isPlayStation) ? '플레이스테이션 조이스틱' : '게임패드'
    if (nextConnected !== connected || nextName !== name) {
      connected = nextConnected
      name = nextName
      notify()
    }
    return pads
  }

  function stickWalk(key, ax) {
    let dir = latch.get(key) || 0
    if (ax <= -START) dir = -1
    else if (ax >= START) dir = 1
    else if (dir < 0 && ax > -STOP) dir = 0
    else if (dir > 0 && ax < STOP) dir = 0
    latch.set(key, dir)
    return dir
  }

  // 옆으로 걷기. 방향은 -1, 0, 1이고 세기(0~1)는 스틱을 민 만큼이다.
  function stroll(key, x, y) {
    const far = Math.hypot(x, y), side = Math.abs(x), was = latch.get(key) || 0
    let dir = Math.sign(x)
    if (dir !== was ? side < WALK || side < far * START : side < REST || side < far * STOP) dir = 0
    latch.set(key, dir)
    return { dir, pace: dir && Math.min(1, 0.25 + 0.75 * Math.max(0, far - WALK) / (FULL - WALK)) }
  }

  // 스틱을 위로 확실히 밀면 한 번만 참. 걷다가 천천히 위로 돌려도 옆보다 커지는 때 뛴다.
  function stickHop(key, x, y) {
    if (y > -HOP_REARM) pushed.set(key, false)
    if (y > -HOP || pushed.get(key) || -y < Math.abs(x) + HOP_LEAD - 1e-9) return false
    pushed.set(key, true)
    return true
  }

  let keyAim = 0 // Q를 누르고 있는 동안 ←→로 고른 쪽. 화살표를 떼도 Q를 뗄 때까지 남는다
  const hasKey = codes => codes.some(c => held.has(c))
  const hasEdge = codes => codes.some(c => keyEdges.has(c))

  function read() {
    const pads = poll()
    let left = false, right = false, jump = false, down = false, up = false
    let crouch = false, dash = false, pause = false
    let aim = false, ropeHold = false
    const tap = {}
    let aimX = 0, aimY = 0, pace = 0
    let neutral = true
    for (const p of pads) {
      const c = controlsOf(p)
      const idx = p.index ?? 0
      const { dir, pace: push } = stroll(idx, c.stick, c.stickY)
      const dy = stickWalk('y' + idx, c.stickY)
      if (Math.abs(c.stick) > THRESHOLD || Math.abs(c.stickY) > THRESHOLD || c.anyButton || c.anyDpad) neutral = false
      // 누르고 있으면 한 번만: 지난번에 눌려 있지 않았을 때만 새 누름이다.
      const fresh = !edges.has(idx) // 처음 읽을 때 이미 위로 밀고 있던 것은 뛰기가 아니다
      const was = edges.get(idx) || {}
      edges.set(idx, c)
      if (fresh) pushed.set(idx, true)
      const hop = stickHop(idx, c.stick, c.stickY) || c.dpad.up && !fresh && !was.dpad.up
      if (!padArmed) continue
      pace = Math.max(pace, c.dpad.left || c.dpad.right ? 1 : push)
      left = left || dir < 0 || c.dpad.left
      right = right || dir > 0 || c.dpad.right
      up = up || dy < 0 || c.dpad.up
      down = down || dy > 0 || c.dpad.down
      jump = jump || (!jumpConsumed && c.cross)
      crouch = crouch || c.circle
      dash = dash || c.square
      pause = pause || c.options
      aim = aim || c.aim
      ropeHold = ropeHold || c.rope
      if (hop) tap.hop = true
      for (const k of TAPS) if (c[k] && !was[k]) tap[k] = true
      if (aimX === 0 && Math.abs(c.aimX) >= AIM) aimX = c.aimX
      if (aimY === 0 && Math.abs(c.aimY) >= AIM) aimY = c.aimY
    }
    if (!padArmed && neutral) padArmed = true
    const keyTap = { greet: GREET, rope: ROPE, roll: ROLL, throw: THROW, size: SIZE, runLock: ['runLock'], hop: UP }
    for (const k of TAPS) tap[k] = !!tap[k] || hasEdge(keyTap[k])
    dash = dash || hasEdge(DASH) // 아주 짧게 눌러도 튀어 나간다
    keyEdges.clear()
    let keyLeft = hasKey(LEFT), keyRight = hasKey(RIGHT)
    if (!hasKey(AIMING)) keyAim = 0
    else if (keyLeft !== keyRight) { keyAim = keyLeft ? -1 : 1; keyLeft = keyRight = false }
    if (keyAim && !aimX && !aimY) { aimX = 0.6 * keyAim; aimY = -0.8 }
    return {
      left: keyLeft || left,
      right: keyRight || right,
      jump: hasKey(JUMP) || jump,
      down: hasKey(DOWN) || down,
      up: hasKey(UP) || up,
      dash: hasKey(DASH) || dash,
      crouch: hasKey(CROUCH) || crouch,
      aim: hasKey(AIMING) || aim,
      ropeHold: hasKey(ROPE) || ropeHold,
      ...tap,
      pause: hasKey(PAUSE) || pause,
      pace: keyLeft || keyRight ? 1 : pace,
      aimX,
      aimY
    }
  }

  // 누르고 있어도 처음 한 번만 true. 화면 담당이 메뉴에서 쓴다.
  // every(밀리초)를 주면 한쪽을 누르고 있을 때 0.4초 뒤부터 그 간격으로 되풀이하고 again을 붙인다. X와 동그라미는 되풀이하지 않는다.
  function pressed(every = 0) {
    const pads = poll()
    const out = { ...NO_PRESS }
    if (!pads.length) return out
    const cur = pressedState(pads)
    for (const k of Object.keys(out)) out[k] = cur[k] && !prev[k]
    prev = cur
    const held = WAYS.filter(k => cur[k]), way = held.length === 1 ? held[0] : '', now = performance.now()
    // 놀다가 메뉴를 열 때 밀고 있던 스틱은 놓았다 다시 밀어야 이어진다
    if (way !== still.way || !every) still = { way, at: every ? now + AGAIN : Infinity }
    else if (way && now >= still.at) { out[way] = out.again = true; still.at = now + every }
    return out
  }

  // 메뉴가 방금 누른 X를 실제로 썼다고 알린다. 그 X는 뗄 때까지 뛰기가 아니다.
  // pressed()는 놀이 중에도 매 장면 불리므로 거기서 저절로 켜면 놀이의 X가 모두 먹힌다.
  function used() { jumpConsumed = true }

  // 지금 눌린 단추 이름. 조작 보기 그림을 밝히는 데 쓴다.
  function buttons() {
    const on = new Set()
    for (const p of poll()) {
      const c = controlsOf(p)
      const names = {
        cross: c.cross, circle: c.circle, square: c.square, triangle: c.greet, l1: c.roll, r1: c.throw, l2: c.aim, r2: c.rope,
        l3: c.runLock, r3: c.size, share: c.share, options: c.options, touch: c.touch, dpad: c.anyDpad,
        ls: Math.hypot(c.stick, c.stickY) > THRESHOLD, rs: Math.hypot(c.aimX, c.aimY) > THRESHOLD
      }
      for (const k in names) if (names[k]) on.add(k)
    }
    return [...on]
  }

  // 짧은 진동. 세기 0이면 멈춘다. 진동이 없는 조이스틱이나 브라우저에서는 조용히 넘어간다.
  function rumble(power, ms) {
    const strength = Math.min(1, Math.max(0, power || 0))
    for (const p of getPads()) {
      try {
        p.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength })?.catch?.(() => {})
      } catch { /* 진동은 없어도 된다 */ }
    }
  }

  function pad() {
    poll()
    return { connected, name }
  }

  function onPad(cb) {
    watchers.add(cb)
    cb({ ...pad() })
    return () => { watchers.delete(cb) }
  }

  function dispose() {
    win.removeEventListener('keydown', onKeyDown)
    win.removeEventListener('keyup', onKeyUp)
    win.removeEventListener('blur', onBlur)
    win.removeEventListener('gamepadconnected', onPadEvent)
    win.removeEventListener('gamepaddisconnected', onPadEvent)
    held.clear()
    keyEdges.clear()
    latch.clear()
    latchY.clear()
    pushed.clear()
    edges.clear()
    watchers.clear()
  }

  return { read, pad, onPad, pressed, used, buttons, rumble, dispose }
}
