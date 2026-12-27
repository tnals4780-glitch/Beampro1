// 놀이의 먼지, 종이 조각, 눌린 윗선, 종이 소리. game.js가 알리는 일(onEvent)만 보고 만든다.
// 화면 전체를 흔들거나 번쩍이지 않는다. 길이는 화면 높이 단위, x만 화면 너비의 비율이다.
const MAX_BITS = 40, MAX_PUFFS = 40
const PAPER = ['#f1dfbd', '#e9c49a', '#d8a77c']
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

export function createFx({ aspect = 16 / 9, platforms = [], sound = null, rumble = null } = {}) {
  let bits = [], puffs = [], dents = [], wind = 0
  const some = (a, b) => a + (b - a) * Math.random()
  function paper(n, x, y, vx = 0, vy = -0.2, spread = 0.35) {
    for (let i = 0; i < n; i++) bits.push({ x, y, vx: vx + some(-spread, spread), vy: vy + some(-spread, spread) * 0.6, a: some(0, 6), spin: some(-9, 9), r: some(0.004, 0.0075), t: 0, life: some(0.7, 1.2), color: PAPER[i % 3] })
    bits = bits.slice(-MAX_BITS)
  }
  function dust(n, x, y, vx = 0, vy = -0.12) {
    for (let i = 0; i < n; i++) puffs.push({ x: x + some(-0.012, 0.012), y: y - some(0, 0.012), vx: vx * some(0.5, 1.1), vy: vy * some(0.3, 1.2), r: some(0.007, 0.014), t: 0, life: some(0.22, 0.4) })
    puffs = puffs.slice(-MAX_PUFFS)
  }
  function press(e, depth) {
    const l = platforms[e.support]
    if (l) dents = [...dents.slice(-3), { l, x: e.x, depth, t: 0 }]
  }
  // 진동은 새것이 앞의 것을 덮으므로 한 일에 하나만 준다.
  const ACTS = {
    shot: (e, s) => ['shoot', 0.5, 0.12, 30],
    rope: e => { paper(4, e.x, e.y, 0, 0.1); return ['tap', 0.7, 0.35, 30] },
    bend: () => ['tap', 0.3],
    taut: e => ['taut', 0.5, 0.25, 50],
    release: (e, s) => { paper(2, e.x, e.y - 0.06, -s.vx * 0.3, 0.1); return ['leap', 0.4 + 0.4 * e.power, 0.2, 40] },
    burst: (e, s) => { dust(5, e.x, e.y - (s.onGround ? 0 : 0.05), -s.facing * 0.5); return ['leap', 0.6, 0.25, 40] },
    kick: (e, s) => { dust(4, e.x, e.y - 0.02, -s.facing * 0.5); paper(2, e.x, e.y - 0.05, -s.facing * 0.3, 0); return ['leap', 0.5, 0.25, 40] },
    leap: (e, s) => { dust(4, e.x, e.y, -s.facing * 0.4); return ['leap', 0.6, 0.15, 30] },
    spring: e => { dust(3, e.x, e.y, 0.35); dust(3, e.x, e.y, -0.35); return ['leap', 0.8, 0.3, 50] },
    charge: e => { dust(2, e.x, e.y, 0.2); dust(2, e.x, e.y, -0.2); return ['tap', 0.25, 0.15, 25] },
    wall: (e, s) => { paper(3, e.x, e.y - 0.05, s.facing * 0.3); return ['tap', 0.8, 0.3, 40] },
    bounce: (e, s) => { paper(3, e.x, e.y - 0.06, s.vx * 0.3, 0); return ['tap', 0.3 + 0.5 * e.power, 0.1 + 0.25 * e.power, 40] },
    tumble: (e, s) => { dust(4, e.x, e.y, s.facing * 0.2); return ['land', 0.5, 0.25, 50] },
    slam: e => { paper(10, e.x, e.y - 0.01, 0, -0.45, 0.5); dust(4, e.x, e.y, 0.6); dust(4, e.x, e.y, -0.6); press(e, 0.0105); return ['land', 1, 0.6, 90] },
    land: e => { if (e.power > 0.3) dust(2, e.x, e.y, some(-0.2, 0.2)); press(e, 0.004); return e.power > 0.2 && ['land', 0.6 * e.power, e.power > 0.35 ? 0.15 + 0.25 * e.power : 0, 60] },
    spark: () => ['tap', 0.4, 0.2, 40]
  }
  let hard = false
  return {
    get bits() { return bits }, get puffs() { return puffs }, get dents() { return dents },
    on(e, state) {
      if (e.type === 'land' && hard) { hard = false; return } // 구르거나 내려찍은 착지는 이미 알렸다
      hard = e.type === 'slam' || e.type === 'tumble'
      const act = ACTS[e.type]?.(e, state)
      if (!act) return
      sound?.play(act[0], act[1])
      if (act[2]) rumble?.(act[2], act[3])
    },
    step(dt, s) {
      // 빠르게 날면 뒤로 종이 먼지가 따라온다
      const fast = Math.hypot(s.vx, s.vy)
      if (!s.onGround && fast > 1 && (wind += dt) > 0.03) {
        wind = some(-0.02, 0.01)
        dust(1, s.x - s.vx * 0.04 / aspect, s.y - some(0.01, 0.11) - s.vy * 0.04, s.vx * 0.3, s.vy * 0.3)
        puffs.at(-1).r *= some(0.3, 0.7)
      }
      for (const b of bits) {
        b.t += dt
        b.vx *= 1 - 2.5 * dt
        b.vy = Math.min(0.24 + 0.05 * Math.sin(b.t * 9 + b.a), b.vy + 1.3 * dt)
        b.x += (b.vx + 0.05 * Math.sin(b.t * 7 + b.a)) * dt / aspect
        b.y = Math.min(0.997, b.y + b.vy * dt)
        b.a += b.spin * dt * (b.y < 0.997 ? 1 : 0)
      }
      for (const p of puffs) { p.t += dt; p.vx *= 1 - 4 * dt; p.x += p.vx * dt / aspect; p.y += p.vy * dt }
      for (const d of dents) d.t += dt
      bits = bits.filter(b => b.t < b.life); puffs = puffs.filter(p => p.t < p.life); dents = dents.filter(d => d.t < 0.25)
    },
    draw(ctx, w, h) {
      ctx.save()
      for (const d of dents) {
        // 밟은 자리의 윗선이 눌렸다 돌아온다
        const k = Math.sin(Math.PI * Math.min(1, d.t / 0.25 + 0.25)) * d.depth, y = x => d.l.y1 + (d.l.y2 - d.l.y1) * (x - d.l.x1) / (d.l.x2 - d.l.x1)
        const half = 0.06 / aspect, lo = Math.max(d.l.x1, d.x - half), hi = Math.min(d.l.x2, d.x + half)
        ctx.globalAlpha = 0.7 * (1 - d.t / 0.25)
        ctx.strokeStyle = '#e9c49a'
        ctx.lineWidth = Math.max(2, h * 0.0045)
        ctx.beginPath()
        for (let i = 0; i <= 12; i++) { const x = lo + (hi - lo) * i / 12, near = Math.max(0, 1 - Math.abs(x - d.x) / half); ctx[i ? 'lineTo' : 'moveTo'](x * w, (y(x) + k * near * near) * h) }
        ctx.stroke()
      }
      ctx.fillStyle = '#d9c3a0'
      for (const p of puffs) {
        const k = p.t / p.life
        ctx.globalAlpha = 0.55 * (1 - k)
        ctx.beginPath()
        ctx.arc(p.x * w, p.y * h, p.r * h * (0.7 + 0.8 * k), 0, Math.PI * 2)
        ctx.fill()
      }
      for (const b of bits) {
        const r = b.r * h, cs = Math.cos(b.a) * r, sn = Math.sin(b.a) * r, thin = 0.35 + 0.65 * Math.abs(Math.sin(b.t * 6 + b.a)), x = b.x * w, y = b.y * h
        ctx.globalAlpha = clamp((b.life - b.t) / 0.3, 0, 0.95)
        ctx.fillStyle = b.color
        ctx.beginPath()
        ctx.moveTo(x + cs, y + sn)
        ctx.lineTo(x - sn * thin, y + cs * thin)
        ctx.lineTo(x - cs, y - sn)
        ctx.lineTo(x + sn * thin, y - cs * thin)
        ctx.closePath()
        ctx.fill()
      }
      ctx.restore()
    }
  }
}

// 짧은 종이 소리. 파일 없이 잡음과 낮은 음으로 만든다. on()이 거짓이면 내지 않고, quiet()가 참이면 작게 낸다.
export function createSound({ on = () => true, quiet = () => false } = {}) {
  let c = null, noise = null
  function open() {
    if (c) return c
    const Ctx = globalThis.AudioContext
    if (!Ctx) return null
    c = new Ctx()
    noise = c.createBuffer(1, c.sampleRate * 0.4, c.sampleRate)
    const d = noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    return c
  }
  // 종이 스치는 소리: 거른 잡음
  function hiss(type, from, to, sec, gain, q = 1) {
    const t = c.currentTime, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
    n.buffer = noise
    f.type = type; f.Q.value = q
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + sec)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.012, sec / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + sec)
    n.connect(f).connect(g).connect(c.destination)
    n.start(t, Math.random() * 0.1); n.stop(t + sec)
  }
  function tone(from, to, sec, gain, type = 'sine') {
    const t = c.currentTime, o = c.createOscillator(), g = c.createGain()
    o.type = type
    o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + sec)
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + sec)
    o.connect(g).connect(c.destination)
    o.start(t); o.stop(t + sec)
  }
  const MAKE = {
    shoot: v => hiss('bandpass', 700, 3200, 0.12, 0.5 * v, 1.4),
    tap: v => { hiss('lowpass', 2600, 500, 0.04, 0.6 * v); tone(340, 180, 0.05, 0.22 * v) },
    taut: v => { tone(520, 700, 0.13, 0.12 * v, 'triangle'); hiss('highpass', 3000, 4000, 0.03, 0.12 * v) },
    leap: v => hiss('bandpass', 500, 1700, 0.16, 0.4 * v, 0.9),
    land: v => { hiss('lowpass', 700, 120, 0.1, 0.7 * v); tone(120, 60, 0.09, 0.3 * v) }
  }
  return {
    play(name, power = 1) {
      if (!on() || !MAKE[name]) return
      try {
        if (!open()) return
        if (c.state === 'suspended') { c.resume().catch(() => {}); return } // 크롬이 소리를 막아 둔 동안 밀린 소리를 한꺼번에 내지 않는다
        MAKE[name](clamp(power, 0, 1) * (quiet() ? 0.12 : 0.45))
      } catch { /* 소리는 없어도 된다 */ }
    },
    close() { c?.close?.().catch?.(() => {}); c = null }
  }
}
