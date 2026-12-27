const POSE_LABELS = {
  jump: '뛰기', fall: '떨어지기', wobble: '버티기',
  dash: '달리기', rope: '줄 쏘기', climb: '오르기', hang: '매달리기', glide: '날개', crouch: '웅크리기', greet: '인사',
  roll: '구르기', throw: '빛 던지기',
  flip: '공중제비', burst: '치고 나가기', slam: '내려찍기', kick: '벽 차기',
  watch: '함께 보기', 'watch-look': '돌아보기', 'watch-snack': '간식 먹기', 'watch-clap': '손뼉'
}
// 그림 한 장으로 그리는 동작과, 그림이 없을 때 코드가 몸을 움직여 흉내 내는 동작(같은 차례)
const SINGLE_POSES = Object.keys(POSE_LABELS)
// 새 동작의 그림이 없으면 닮은 동작의 그림을 빌린다. 그래도 없으면 서기 그림이다.
const BORROW = { flip: 'roll', burst: 'dash', slam: 'fall', kick: 'jump' }
const HAND_DEFAULT = [0.8, 0.45] // 손 자리: 그림 안 가로·세로 비율 (줄이 여기서 나온다)
const BACK_DEFAULT = [0.5, 0.35] // 등 자리: 날개가 여기서 자란다
const ROPE_COLOR_DEFAULT = '#f1dfbd'
const WING_COLOR_DEFAULT = '#fff1dc'
const WING_FOLD = '#d9b48a'

const HEX = /^#[0-9a-f]{6}$/i // 만드는 법.md가 정한 색 모양

function isBlob(v) { return typeof Blob !== 'undefined' && v instanceof Blob }
function isDrawable(v) {
  return !!v && typeof v === 'object' && Number.isFinite(v.width) && Number.isFinite(v.height) && v.width > 0 && v.height > 0
}
function isImage(v) {
  return (typeof v === 'string' && v.trim() !== '') || isBlob(v) || isDrawable(v)
}
function isSpot(v) {
  return Array.isArray(v) && v.length === 2 && v.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1)
}

function normalize(data) {
  if (typeof data === 'string') {
    try { data = JSON.parse(data) }
    catch { return { error: '캐릭터 자료를 읽지 못했어요. 중괄호와 쉼표, 따옴표가 맞는지 확인해 주세요.' } }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { error: '캐릭터 자료가 없어요. 이름, 키, 발 위치, 동작을 담은 상자 모양이어야 합니다.' }
  }
  if (typeof data.name !== 'string' || !data.name.trim()) {
    return { error: '캐릭터 이름이 비어 있어요. 이름을 한 가지 적어 주세요.' }
  }
  if (data.name.trim().length > 50) {
    return { error: '캐릭터 이름이 너무 길어요. 50자 안으로 줄여 주세요.' }
  }
  if (typeof data.height !== 'number' || !Number.isFinite(data.height) || data.height <= 0 || data.height > 1) {
    return { error: '키(height)는 0보다 크고 1 이하인 숫자여야 해요. 화면 높이에 대한 비율입니다.' }
  }
  const f = data.foot
  if (!Array.isArray(f) || f.length !== 2 || !f.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1)) {
    return { error: '발 위치(foot)는 0과 1 사이의 숫자 두 개 [가로, 세로]여야 해요.' }
  }
  if (data.hand !== undefined && data.hand !== null && !isSpot(data.hand)) {
    return { error: '손 위치(hand)는 0과 1 사이의 숫자 두 개 [가로, 세로]여야 해요.' }
  }
  if (data.back !== undefined && data.back !== null && !isSpot(data.back)) {
    return { error: '등 위치(back)는 0과 1 사이의 숫자 두 개 [가로, 세로]여야 해요.' }
  }
  if (data.ropeColor !== undefined && data.ropeColor !== null && !HEX.test(data.ropeColor)) {
    return { error: '줄 색(ropeColor)은 #FFE064처럼 # 뒤에 0~9, A~F 여섯 자리로 적어 주세요.' }
  }
  if (data.wingColor !== undefined && data.wingColor !== null && !HEX.test(data.wingColor)) {
    return { error: '날개 색(wingColor)은 #FFE064처럼 # 뒤에 0~9, A~F 여섯 자리로 적어 주세요.' }
  }
  const p = data.poses
  if (!p || typeof p !== 'object' || Array.isArray(p)) {
    return { error: '동작(poses)이 없어요. 서기(stand) 그림 한 장이 꼭 필요합니다.' }
  }
  if (p.stand === undefined || p.stand === null) {
    return { error: '서기(stand) 그림이 없어요. stand 한 장은 꼭 있어야 합니다.' }
  }
  if (Array.isArray(p.stand)) {
    return { error: '서기(stand) 그림은 한 장이어야 해요. 여러 장은 걷기(walk)에 넣어 주세요.' }
  }
  if (!isImage(p.stand)) {
    return { error: '서기(stand) 그림이 잘못됐어요. 그림 파일이나 그림 주소(data URL)여야 합니다.' }
  }
  const walk = p.walk
  if (walk !== undefined && walk !== null && !Array.isArray(walk)) {
    return { error: '걷기(walk)는 그림 목록이어야 해요. 예: [그림1, 그림2]' }
  }
  if (Array.isArray(walk)) {
    for (let i = 0; i < walk.length; i++) {
      if (!isImage(walk[i])) {
        return { error: `걷기(walk)의 ${i + 1}번째 그림이 잘못됐어요. 그림 파일이나 그림 주소여야 합니다.` }
      }
    }
  }
  const poses = { stand: p.stand, walk: Array.isArray(walk) ? walk.slice() : [] }
  for (const key of SINGLE_POSES) {
    const v = p[key]
    if (v === undefined || v === null) continue
    if (!isImage(v) || Array.isArray(v)) {
      return { error: `${POSE_LABELS[key]}(${key}) 그림은 한 장이어야 해요. 그림 파일이나 그림 주소여야 합니다.` }
    }
    poses[key] = v
  }
  const value = { name: data.name.trim(), height: data.height, foot: [f[0], f[1]], poses }
  if (isSpot(data.hand)) value.hand = [data.hand[0], data.hand[1]]
  if (isSpot(data.back)) value.back = [data.back[0], data.back[1]]
  if (data.ropeColor) value.ropeColor = data.ropeColor
  if (data.wingColor) value.wingColor = data.wingColor
  return { value }
}

export function characterError(data) {
  return normalize(data).error || ''
}

async function resolveImage(src, label) {
  if (isDrawable(src)) return src
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    throw new Error(`${label} 그림은 브라우저에서만 불러올 수 있어요.`)
  }
  const objectUrl = isBlob(src)
  const url = objectUrl ? URL.createObjectURL(src) : src
  try {
    const img = new Image()
    img.src = url
    if (img.decode) await img.decode()
    else await new Promise((ok, bad) => { img.onload = ok; img.onerror = bad })
    if (!img.naturalWidth) throw new Error('empty')
    return img
  } catch {
    throw new Error(`${label} 그림을 불러오지 못했어요. 그림 파일이 맞는지 확인해 주세요.`)
  } finally {
    if (objectUrl) URL.revokeObjectURL(url)
  }
}

// 그림과 몸(발·손·등)의 자리로 손, 등이 화면 어디에 오는지 계산한다. pivot은 발이 닿는 화면 좌표.
function placeOf(image, dw, dh, fx, fy, facing, sx, sy, tilt, sway, px, py) {
  const a = tilt + sway
  const cs = Math.cos(a), sn = Math.sin(a)
  return (u, w) => {
    const lx = (u - fx) * dw * facing * sx
    const ly = (w - fy) * dh * sy
    return [px + cs * lx - sn * ly, py + sn * lx + cs * ly]
  }
}

// 날개: 등에 단 작고 귀여운 접은 종이 두 장. World 좌표에 그린다(몸 위에 펼쳐진 모양).
export function paintWings(ctx, bx, by, w, time, color, fold) {
  const flap = Math.sin(time * 12) * w * 0.12
  for (const side of [-1, 1]) {
    const tipX = bx + side * w, tipY = by - w * 0.3 + flap
    const midX = bx + side * w * 0.5, midY = by + w * 0.26 + flap * 0.3
    ctx.beginPath()
    ctx.moveTo(bx, by)
    ctx.lineTo(midX, midY)
    ctx.lineTo(tipX, tipY)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(bx, by)
    ctx.lineTo(midX, midY)
    ctx.lineTo(tipX, tipY)
    ctx.lineTo(bx, by)
    ctx.strokeStyle = fold
    ctx.lineWidth = Math.max(1, w * 0.05)
    ctx.lineCap = 'round'
    ctx.stroke()
  }
}

// 줄: 손에서 닻까지. 팽팽하면 곧게, 느슨하면 살짝 아래로 휘어 처진다. World 좌표.
export function paintRope(ctx, x1, y1, x2, y2, taut, color, width = 2.5) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  if (taut) {
    ctx.lineTo(x2, y2)
  } else {
    const sag = Math.hypot(x2 - x1, y2 - y1) * 0.14
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2 + sag
    const n = 8
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t
      ctx.lineTo(u * u * x1 + 2 * u * t * cx + t * t * x2, u * u * y1 + 2 * u * t * cy + t * t * y2)
    }
  }
  ctx.stroke()
}

// 날아가는 줄: 굽이가 손에서 끝으로 달리고 줄 끝에는 종이 매듭이 있다. 빗나가면 처진다.
export function paintShot(ctx, x1, y1, shot, x2, y2, color, viewH) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len
  const amp = Math.min(viewH * 0.022, len * 0.16) * (shot.stuck ? 0.25 : 1 - 0.8 * shot.sag), droop = len * 0.35 * shot.sag
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(3, viewH * 0.0055)
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  const n = 24
  for (let i = 1; i <= n; i++) {
    const t = i / n, bend = amp * Math.sin(Math.PI * t) * Math.sin(Math.PI * (3.2 * t - shot.t * 26))
    ctx.lineTo(x1 + dx * t + nx * bend, y1 + dy * t + ny * bend + droop * Math.sin(Math.PI * t))
  }
  ctx.stroke()
  paintKnot(ctx, x2, y2, Math.atan2(dy, dx), viewH, color, shot.stuck ? 1 : 0)
}

// 줄 끝의 접은 종이. 박히면 납작하게 펴진다.
function paintKnot(ctx, x, y, angle, viewH, color, flat) {
  const r = viewH * 0.0105, w = flat ? r * 1.5 : r, h = flat ? r * 0.55 : r * 0.9
  const a = flat ? 0 : angle, cs = Math.cos(a), sn = Math.sin(a)
  ctx.fillStyle = color
  ctx.beginPath()
  ;[[w, 0], [0, h], [-w, 0], [0, -h]].forEach(([u, v], i) => ctx[i ? 'lineTo' : 'moveTo'](x + cs * u - sn * v, y + sn * u + cs * v))
  ctx.closePath()
  ctx.fill()
}

// 간식: 앞에 놓인 종이 봉지에서 한 알씩 입으로 올라온다. r은 봉지 크기다.
function paintSnack(ctx, x, y, mouthX, mouthY, r, age) {
  ctx.fillStyle = '#fff1dc'
  for (const [dx, dy] of [[-0.45, -1.05], [0.05, -1.25], [0.5, -1.05]]) { ctx.beginPath(); ctx.arc(x + dx * r, y + dy * r, r * 0.36, 0, Math.PI * 2); ctx.fill() }
  for (let i = 0; i < 4; i++) {
    const a = -1 + i / 2, b = a + 0.5
    ctx.fillStyle = i % 2 ? '#fff1dc' : '#d9573f'
    ctx.beginPath(); ctx.moveTo(x + a * r * 0.85, y - r); ctx.lineTo(x + b * r * 0.85, y - r); ctx.lineTo(x + b * r * 0.6, y); ctx.lineTo(x + a * r * 0.6, y); ctx.fill()
  }
  const k = Math.min(1, (age % 1) / 0.6)
  if (age % 1 > 0.7) return // 입에 넣고 씹는 동안
  ctx.fillStyle = '#fff1dc'
  ctx.beginPath(); ctx.arc(x + (mouthX - x) * k, y - r + (mouthY - y + r) * k - r * Math.sin(Math.PI * k), r * 0.34, 0, Math.PI * 2); ctx.fill()
}
// 손뼉 소리 대신 튀는 짧은 선 세 개
function paintClap(ctx, x, y, r, dir, age) {
  if (Math.sin(age * 9) < 0.35) return
  ctx.strokeStyle = '#fff1dc'; ctx.lineWidth = r * 0.28; ctx.lineCap = 'round'
  for (const a of [-2.1, -1.4, -0.7]) {
    const c = Math.cos(a) * dir, s = Math.sin(a)
    ctx.beginPath(); ctx.moveTo(x + c * r, y + s * r); ctx.lineTo(x + c * r * 1.8, y + s * r * 1.8); ctx.stroke()
  }
}

function makeCharacter(v, images) {
  const poses = { stand: [images.stand], walk: images.walk }
  for (const key of SINGLE_POSES) poses[key] = images[key] ? [images[key]] : []
  // 앉기는 따로 만드는 그림이 아니다. 웅크리기 그림이 있으면 그것을 쓴다.
  poses.sit = images.sit ? [images.sit] : poses.crouch
  const [fx, fy] = v.foot
  const hand = v.hand || HAND_DEFAULT
  const back = v.back || BACK_DEFAULT
  const ropeColor = v.ropeColor || ROPE_COLOR_DEFAULT
  const wingColor = v.wingColor || WING_COLOR_DEFAULT
  // 지금 자세에서 쓸 그림과 기울임, 늘임, 자리를 정한다. 그리기와 손 자리 찾기가 함께 쓴다.
  function settle(viewW, viewH, s) {
    const pose = poses[s.pose] ? s.pose : 'stand'
    const own = poses[pose]
    const seated = pose.startsWith('watch') // 영상을 함께 보는 네 그림. 없으면 watch, 웅크리기, 서기 차례로 빌린다
    const list = own.length ? own : seated ? [pose === 'watch-look' ? [] : poses.watch, poses.crouch, poses.stand].find(l => l.length) : poses[BORROW[pose]]?.length ? poses[BORROW[pose]] : poses.stand
    const image = list.length > 1 ? list[Math.abs(Math.floor(s.phase || 0)) % list.length] : list[0]
    let facing = (s.facing ?? 1) < 0 ? -1 : 1
    const time = s.time || 0
    const phase = s.phase || 0
    let tilt = s.tilt || 0
    let sx = 1, sy = 1, sway = 0, spin = 0
    if (seated) {
      sy = 1 + 0.018 * Math.sin(time * 1.7) // 숨쉬기
      if (pose === 'watch-clap') sy += 0.05 * Math.abs(Math.sin((s.age || 0) * 9))
      if (list === poses.stand) { sx = 1.08; sy *= 0.8 }
      // 뒷모습이 없으면 뒤로 기대어 올려다보고, 이쪽을 볼 때는 몸을 돌린다
      if (!own.length && pose === 'watch-look') facing = -facing
      else if (list !== own && list !== poses.watch || pose === 'watch' && !own.length) tilt -= 0.17 * facing
      if (!own.length && pose === 'watch-snack') sway = 0.04 * Math.sin((s.age || 0) * 12)
    } else if (!own.length) {
      // 그림이 없는 동작: 서기 그림 하나를 접고 늘이고 흔들어 흉내 낸다.
      if (pose === 'walk') {
        tilt += 0.08 * facing
        sy = 1 + 0.04 * Math.sin(phase * Math.PI * 2)
      } else if (pose === 'jump') {
        sy = 1.12
        sx = 0.94
        tilt += 0.05 * facing
      } else if (pose === 'fall') {
        sy = 1.16
        sx = 0.92
        sway = 0.12 * Math.sin(time * 12)
      } else if (pose === 'wobble') {
        sway = 0.3 * Math.sin(time * 20)
      } else if (pose === 'dash') {
        tilt += 0.15 * facing
        sx = 1.06
        sy = 0.95
      } else if (pose === 'rope') {
        tilt += 0.04 * facing
        sy = 1.05
      } else if (pose === 'climb') {
        sway = 0.06 * Math.sin(time * 12)
        sy = 1.04
      } else if (pose === 'hang') {
        sway = 0.07 * Math.sin(time * 4)
        sy = 1.06
      } else if (pose === 'glide') {
        tilt += 0.12 * facing
        sx = 1.1
        sy = 0.94
      } else if (pose === 'crouch') {
        sx = 1.14
        sy = 0.72
      } else if (pose === 'greet') {
        sway = 0.26 * Math.sin(time * 10)
      } else if (pose === 'roll') {
        sx = sy = 0.8
        spin = facing * Math.PI * 2 * (s.turn || 0)
      } else if (pose === 'throw') {
        tilt += 0.16 * facing
        sx = 1.05
      } else if (pose === 'burst') {
        tilt += 0.3 * facing
        sx = 1.14
        sy = 0.88
      } else if (pose === 'kick') {
        tilt -= 0.3 * facing
        sx = 1.08
        sy = 0.92
      } else if (pose === 'flip') {
        sx = sy = 0.92
      } else if (pose === 'sit') {
        sx = 1.08
        sy = 0.82
        sway = 0.04 * Math.sin(time * 1.3)
        if (Math.sin(time * 0.9) < -0.5) facing = -facing // 이따금 뒤를 돌아본다
      }
    }
    if (pose === 'flip') spin = facing * Math.PI * 2 * (s.turn || 0) // 그림이 있어도 몸은 돈다
    if (pose === 'greet') { // 멀리서도 보이게 몸을 키우고 폴짝거린다
      sx *= 1.2
      sy *= 1.2 + 0.1 * Math.abs(Math.sin(time * 10))
    }
    // 쏘고 뛰고 내리는 순간의 기울임과 늘어남. 몸 넓이는 지킨다.
    tilt += s.lean || 0
    const stretch = s.stretch || 1
    sy *= stretch
    sx /= Math.sqrt(stretch)
    const viewHeight = v.height * viewH * (s.size || 1)
    const scale = viewHeight / image.height
    const dw = image.width * scale
    const dh = viewHeight
    const px = s.x * viewW, py = s.y * viewH
    const where = placeOf(image, dw, dh, fx, fy, facing, sx, sy, tilt, sway, px, py)
    return { pose, own, image, facing, time, tilt, sx, sy, sway, spin, scale, dw, dh, px, py, where }
  }
  // 줄이 나오는 손이 화면 어디에 있는지 (viewW, viewH 크기의 화면에서)
  function handAt(viewW, viewH, s = {}) {
    return settle(viewW, viewH, s).where(hand[0], hand[1])
  }
  function draw(ctx, viewW, viewH, s = {}) {
    const { pose, own, image, facing, time, tilt, sx, sy, sway, spin, scale, dw, dh, px, py, where } = settle(viewW, viewH, s)
    if (pose === 'glide' && !own.length) {
      const [bx, by] = where(back[0], back[1])
      // 몸 뒤에 그리므로 넓은 그림에서는 몸 밖으로 나올 만큼 크게 편다
      paintWings(ctx, bx, by, Math.max(dh * 0.5, Math.min(dh, dw * sx * 0.5 + dh * 0.3)), time, wingColor, WING_FOLD)
    }
    ctx.save()
    ctx.translate(px, py)
    ctx.rotate(tilt + sway)
    if (spin) {
      const cx = (0.5 - fx) * dw * facing * sx, cy = (0.5 - fy) * dh * sy
      ctx.translate(cx, cy)
      ctx.rotate(spin)
      ctx.translate(-cx, -cy)
    }
    if (typeof image.render === 'function') {
      ctx.scale(facing * sx, sy)
      ctx.translate(-fx * dw, -fy * dh)
      image.render(ctx, dw, dh, s)
    } else {
      ctx.scale(facing * sx * scale, sy * scale)
      ctx.drawImage(image, -fx * image.width, -fy * image.height, image.width, image.height)
    }
    ctx.restore()
    if (!own.length && (pose === 'watch-snack' || pose === 'watch-clap')) {
      const near = 0.3 * dh / dw, r = dh * 0.11, [mx, my] = where(fx + near * 0.5, fy - 0.62), age = s.age || 0
      if (pose === 'watch-snack') paintSnack(ctx, px + facing * dh * 0.42, py, mx, my, r, age)
      else paintClap(ctx, ...where(fx + near, fy - 0.66), r, facing, age)
    }
    const rope = s.rope
    if (rope && Number.isFinite(rope.x) && Number.isFinite(rope.y)) {
      const [hx, hy] = where(hand[0], hand[1])
      const color = rope.color || ropeColor, width = Math.max(2.5, viewH * 0.005), ax = rope.x * viewW, ay = rope.y * viewH
      if (rope.age < 0.16) {
        // 막 펴진 줄이 잠깐 떤다
        const k = 1 - rope.age / 0.16, dx = ax - hx, dy = ay - hy, len = Math.hypot(dx, dy) || 1, amp = viewH * 0.009 * k * Math.sin(rope.age * 150)
        ctx.strokeStyle = color
        ctx.lineWidth = width
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(hx, hy)
        for (let i = 1; i <= 12; i++) { const t = i / 12, b = amp * Math.sin(Math.PI * t); ctx.lineTo(hx + dx * t - dy / len * b, hy + dy * t + dx / len * b) }
        ctx.stroke()
      } else paintRope(ctx, hx, hy, ax, ay, !!rope.taut, color, width)
      let from = rope
      for (const b of rope.bends ? [...rope.bends].reverse() : []) { paintRope(ctx, from.x * viewW, from.y * viewH, b.x * viewW, b.y * viewH, true, color, width); from = b }
      if (rope.mode) paintKnot(ctx, from.x * viewW, from.y * viewH, 0, viewH, color, 1)
    }
    if (s.shot) {
      const [hx, hy] = where(hand[0], hand[1])
      paintShot(ctx, hx, hy, s.shot, s.shot.x * viewW, s.shot.y * viewH, ropeColor, viewH)
    }
    // 겨누기: 손에서 걸릴 자리까지 흐린 점선과 점. 걸릴 데가 없으면 점선만 짧게 나간다.
    if (s.aim) {
      const [hx, hy] = where(hand[0], hand[1]), r = viewH * 0.012
      const x = Math.min(viewW - r, Math.max(r, s.aim.x * viewW)), y = Math.max(r, s.aim.y * viewH)
      const n = Math.max(1, Math.floor(Math.hypot(x - hx, y - hy) / (viewH * 0.026)))
      ctx.save()
      ctx.fillStyle = ropeColor
      ctx.globalAlpha *= s.aim.miss ? 0.4 : 0.6
      for (let i = 1; i < n; i++) {
        ctx.beginPath()
        ctx.arc(hx + (x - hx) * i / n, hy + (y - hy) * i / n, viewH * 0.0042, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
      if (!s.aim.miss) {
        ctx.fillStyle = ropeColor
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
  return { name: v.name, height: v.height, foot: [fx, fy], hand: [hand[0], hand[1]], back: [back[0], back[1]], ropeColor, wingColor, poses, draw, handAt }
}

export async function loadCharacter(data) {
  const n = normalize(data)
  if (n.error) throw new Error(n.error)
  const v = n.value
  const images = {
    stand: await resolveImage(v.poses.stand, '서기(stand)'),
    walk: []
  }
  for (let i = 0; i < v.poses.walk.length; i++) {
    images.walk.push(await resolveImage(v.poses.walk[i], `걷기(walk) ${i + 1}번째`))
  }
  for (const key of SINGLE_POSES) {
    if (v.poses[key] !== undefined) images[key] = await resolveImage(v.poses[key], `${POSE_LABELS[key]}(${key})`)
  }
  return makeCharacter(v, images)
}

// 코드로 그리는 그림. 약속.md의 그림 자리(그림 파일 대신)에 그대로 넣을 수 있다.
function shape(width, height, render) {
  return { width, height, render }
}

// 기본 캐릭터 "모리". work/design/scene.js의 mori 함수를 그대로 옮겼다:
// 70x96 상자 안에 몸통(path 하나), 귀, 눈 두 개. 색도 시안과 같다.
// 시안의 몸통 path 하나를 몸통과 두 다리로 나눈 것이라, 서기 자세에서는 셋을 합치면 원래 path와 같다.
const MORI_W = 70
const MORI_H = 96
const MORI_SOLE = 95.5 // 두 다리 둥근 끝의 실제 발바닥 높이 (네모 상자 96 안)
const MORI_COLOR = { body: '#ffc9a1', back: '#eaa97e', ear: '#e58f66', eye: '#1b1512' }
const MORI_PATH = {
  torso: 'M8 13C20 7 32 8 45 3L66 25C64 40 69 53 66 71L54 73L38 75H29L14 73L3 70C6 52 2 30 8 13Z',
  legR: 'M54 70L54 73L55 91C55 97 39 97 39 91L38 75L38 71Z',
  legL: 'M14 70L14 73L13 91C13 97 29 97 29 91L29 75L29 71Z',
  ear: 'M45 3C44 12 42 19 41 27 49 27 58 27 66 25Z'
}
const MORI_EYES = [[25, 42], [46, 43]]
const MORI_EYE_R = [4.6, 6.6]
// 다리 관절: 왼다리는 (21.5, 75), 오른다리는 (46, 74) 근처에서 돈다.
const MORI_HIP = { legL: [21.5, 75], legR: [46, 74] }

function fillSvg(ctx, d, color) {
  ctx.fillStyle = color
  if (typeof Path2D === 'function') {
    ctx.fill(new Path2D(d))
    return
  }
  // Path2D가 없는 환경에서는 같은 길을 직접 따라 그린다.
  const tok = d.match(/[MLHVCZ]|-?\d*\.?\d+/g) || []
  let i = 0, x = 0, y = 0, cmd = ''
  const num = () => parseFloat(tok[i++])
  ctx.beginPath()
  while (i < tok.length) {
    if (/[A-Z]/.test(tok[i])) cmd = tok[i++]
    if (cmd === 'M') { x = num(); y = num(); ctx.moveTo(x, y); cmd = 'L' }
    else if (cmd === 'L') { x = num(); y = num(); ctx.lineTo(x, y) }
    else if (cmd === 'H') { x = num(); ctx.lineTo(x, y) }
    else if (cmd === 'V') { y = num(); ctx.lineTo(x, y) }
    else if (cmd === 'C') { const a = num(), b = num(), c = num(), e = num(), f = num(), g = num(); ctx.bezierCurveTo(a, b, c, e, f, g); x = f; y = g }
    else if (cmd === 'Z') ctx.closePath()
    else throw new Error('모리 그림 길을 읽지 못했어요.')
  }
  ctx.fill()
}

// 자세마다 다리 각도(라디안, +면 바깥/왼쪽)와 드는 높이, 몸 늘이기, 흔들기.
const MORI_POSE = {
  stand: { legL: [0, 0], legR: [0, 0] },
  walk: [
    { legL: [-0.42, 3], legR: [0.28, 0] },
    { legL: [0.28, 0], legR: [-0.42, 3] }
  ],
  jump: { legL: [0.08, 0], legR: [-0.08, 0], stretch: [0.94, 1.12] },
  fall: { legL: [0.55, 0], legR: [-0.55, 0] },
  wobble: { legL: [0, 0], legR: [0, 0], sway: 0.3 },
  dash: { legL: t => [0.65 * Math.cos(t * 22), 2], legR: t => [-0.65 * Math.cos(t * 22), 2], stretch: [1.06, 0.95], turn: 0.16 },
  rope: { legL: [-0.3, 1], legR: [0.35, 0], stretch: [0.98, 1.05], turn: 0.04 },
  // 오르기·매달리기: 두 다리가 시간에 따라 좌우로 대롱거린다.
  climb: {
    legL: t => [0.3 + 0.3 * Math.sin(t * 10), 3],
    legR: t => [-0.3 + 0.3 * Math.sin(t * 10 + Math.PI), 3],
    stretch: [1, 1.04]
  },
  hang: {
    legL: t => [0.25 + 0.28 * Math.sin(t * 4), 2],
    legR: t => [-0.25 + 0.28 * Math.sin(t * 4 + 1.3), 2],
    stretch: [1, 1.06]
  },
  glide: { legL: [0.35, 0], legR: [-0.35, 0], stretch: [1.1, 0.94], turn: 0.12, wings: true },
  crouch: { legL: [0.5, 0], legR: [-0.5, 0], stretch: [1.12, 0.72] },
  greet: {
    legL: [0, 0],
    legR: t => [-1.0 + 0.28 * Math.sin(t * 10), 6],
    stretch: [1, 1.02],
    swayF: t => 0.16 * Math.sin(t * 10)
  },
  roll: { legL: [-0.5, 14], legR: [0.5, 14], stretch: [0.92, 0.8], spin: true },
  throw: { legL: [0.45, 0], legR: [-0.5, 0], stretch: [1.04, 0.98], turn: 0.14 },
  // 공중제비: 다리를 감는다(도는 것은 settle이 한다). 치고 나가기: 두 다리를 뒤로 뻗는다.
  // 내려찍기: 두 발을 모아 아래로. 벽 차기: 두 발로 벽을 민다.
  flip: { legL: [-0.6, 12], legR: [0.5, 12], stretch: [0.98, 0.92] },
  burst: { legL: [1.0, 2], legR: [0.6, 2], stretch: [1.1, 0.92], turn: 0.3 },
  slam: { legL: [-0.2, 0], legR: [0.2, 0], stretch: [0.98, 1] },
  kick: { legL: [1.25, 0], legR: [0.95, 0], stretch: [1.04, 0.96], turn: -0.22 },
  // 앉기: 두 다리를 앞으로 뻗고 앉아 눈을 이리저리 굴린다
  sit: { legL: [-1.45, 0], legR: [-1.45, 0], drop: 18, legAt: [17, -7], look: t => 5 * Math.sin(t * 1.1) }
}

function moriShape(spec) {
  return shape(MORI_W, MORI_H, (ctx, w, h, s = {}) => {
    const pose = typeof spec === 'number' ? MORI_POSE.walk[spec] : MORI_POSE[spec]
    const time = s.time || 0
    ctx.save()
    ctx.scale(w / MORI_W, h / MORI_H)
    if (pose.stretch) {
      ctx.translate(35, MORI_SOLE)
      ctx.scale(pose.stretch[0], pose.stretch[1])
      ctx.translate(-35, -MORI_SOLE)
    }
    if (pose.turn) {
      ctx.translate(35, MORI_SOLE)
      ctx.rotate(pose.turn)
      ctx.translate(-35, -MORI_SOLE)
    }
    if (pose.spin) {
      ctx.translate(35, 55)
      ctx.rotate(Math.PI * 2 * (s.turn || 0))
      ctx.translate(-35, -55)
    }
    if (pose.drop) ctx.translate(0, pose.drop)
    const sway = pose.sway ? pose.sway * Math.sin(time * 20) : pose.swayF ? pose.swayF(time) : 0
    if (sway) {
      ctx.translate(35, MORI_SOLE)
      ctx.rotate(sway)
      ctx.translate(-35, -MORI_SOLE)
    }
    if (pose.wings) paintWings(ctx, 35, 40, 64, time, WING_COLOR_DEFAULT, '#e2b98a')
    for (const leg of ['legL', 'legR']) {
      const [angle, lift] = typeof pose[leg] === 'function' ? pose[leg](time) : pose[leg]
      const hip = MORI_HIP[leg]
      ctx.save()
      if (pose.legAt) ctx.translate(pose.legAt[0], pose.legAt[1])
      if (angle || lift) {
        ctx.translate(hip[0], hip[1])
        ctx.rotate(angle)
        ctx.translate(0, -lift)
        ctx.translate(-hip[0], -hip[1])
      }
      fillSvg(ctx, MORI_PATH[leg], MORI_COLOR.body)
      ctx.restore()
    }
    fillSvg(ctx, MORI_PATH.torso, MORI_COLOR.body)
    fillSvg(ctx, MORI_PATH.ear, MORI_COLOR.ear)
    ctx.fillStyle = MORI_COLOR.eye
    const look = pose.look ? pose.look(time) : 0
    for (const [ex, ey] of MORI_EYES) {
      ctx.beginPath()
      ctx.ellipse(ex + look, ey, MORI_EYE_R[0], MORI_EYE_R[1], 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  })
}

// 영상을 함께 보는 모리. 화면(오른쪽 위)을 올려다보는 비스듬한 뒷모습이고, 돌아볼 때만 두 눈이 보인다.
function moriWatch(kind) {
  return shape(MORI_W, MORI_H, (ctx, w, h, s = {}) => {
    const age = s.age || 0, time = s.time || 0, look = kind === 'watch-look', clap = kind === 'watch-clap', snack = kind === 'watch-snack'
    const line = (width, ...pts) => { ctx.lineWidth = width; ctx.beginPath(); pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](...p)); ctx.stroke() }
    ctx.save()
    ctx.scale(w / MORI_W, h / MORI_H)
    ctx.lineCap = ctx.lineJoin = 'round'
    for (const [x, y] of [[8, -7], [20, -4]]) { // 화면 쪽으로 뻗은 두 다리
      ctx.save(); ctx.translate(x + 35, y + 93); ctx.rotate(-1.45); ctx.translate(-21.5, -75); fillSvg(ctx, MORI_PATH.legL, MORI_COLOR.body); ctx.restore()
    }
    if (snack) paintSnack(ctx, 94, MORI_SOLE, 62, 65, 12, age) // 기울지 않은 바닥에 놓는다
    ctx.translate(35, 95); ctx.rotate(look ? 0 : -0.13); ctx.translate(-35, -77)
    fillSvg(ctx, MORI_PATH.torso, look ? MORI_COLOR.body : MORI_COLOR.back)
    if (!look) fillSvg(ctx, 'M45 3L66 25C64 40 69 53 66 71L54 73C57 55 49 40 52 24Z', MORI_COLOR.body) // 화면 빛을 받는 얼굴 쪽
    fillSvg(ctx, MORI_PATH.ear, MORI_COLOR.ear)
    ctx.fillStyle = ctx.strokeStyle = MORI_COLOR.eye
    const blink = time % 4.3 < 0.13 ? 0.12 : 1
    if (look) for (const [x, y] of MORI_EYES) { ctx.beginPath(); ctx.ellipse(x - 2, y, MORI_EYE_R[0], MORI_EYE_R[1] * blink, 0, 0, Math.PI * 2); ctx.fill() }
    else if (clap || snack && age % 1 > 0.7) line(3, [57, 40], [60, 36.5], [63, 40]) // 웃는 눈
    else { ctx.beginPath(); ctx.ellipse(60.5, 38, 2.9, 6.2 * blink, 0.08, 0, Math.PI * 2); ctx.fill() }
    ctx.strokeStyle = MORI_COLOR.body
    if (clap) {
      const gap = 9 * Math.max(0, -Math.sin(age * 9))
      line(8, [62, 62], [79, 54 + gap]); line(8, [60, 50], [79, 47 - gap])
      paintClap(ctx, 80, 48, 9, 1, age)
    }
    if (snack) {
      line(8, [58, 62], [72, age % 1 < 0.6 ? 66 - 20 * (age % 1) : 56])
    }
    ctx.restore()
  })
}

const moriPoses = {
  stand: moriShape('stand'),
  walk: [moriShape(0), moriShape(1)]
}
for (const key of [...SINGLE_POSES, 'sit']) moriPoses[key] = key.startsWith('watch') ? moriWatch(key) : moriShape(key)

export const defaultCharacterResource = {
  name: '모리',
  height: 1 / 8,
  foot: [35 / MORI_W, MORI_SOLE / MORI_H],
  hand: [64 / MORI_W, 24 / MORI_H], // 접힌 귀 끝으로 줄을 잡는다
  back: [35 / MORI_W, 44 / MORI_H],
  ropeColor: ROPE_COLOR_DEFAULT,
  wingColor: WING_COLOR_DEFAULT,
  poses: moriPoses
}

export const defaultCharacter = makeCharacter(
  {
    name: defaultCharacterResource.name,
    height: defaultCharacterResource.height,
    foot: defaultCharacterResource.foot,
    hand: defaultCharacterResource.hand,
    back: defaultCharacterResource.back,
    ropeColor: defaultCharacterResource.ropeColor,
    wingColor: defaultCharacterResource.wingColor
  },
  moriPoses
)

const DB_NAME = 'beamcontrol'
const STORE = 'characters'

function openDB() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error('이 브라우저에서는 저장소를 쓸 수 없어요.'))
      return
    }
    const req = globalThis.indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames?.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'name' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(new Error('브라우저 저장소를 열지 못했어요.'))
  })
}

async function store(mode, act) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    let tx
    try { tx = db.transaction(STORE, mode) } catch { db.close(); reject(new Error('브라우저 저장소를 쓰지 못했어요.')); return }
    const req = act(tx.objectStore(STORE))
    req.onsuccess = () => { if (db.close) db.close(); resolve(req.result) }
    req.onerror = () => { if (db.close) db.close(); reject(new Error('브라우저 저장소를 쓰지 못했어요.')) }
  })
}

function storableImage(src, label) {
  if (typeof src === 'string' || isBlob(src)) return src
  if (src && typeof src.src === 'string' && src.src) return src.src
  if (src && typeof src.toDataURL === 'function') {
    try { return src.toDataURL('image/png') } catch { /* 아래에서 안내 */ }
  }
  if (isDrawable(src)) return src
  throw new Error(`${label} 그림은 저장할 수 없어요. 파일이나 그림 주소(data URL)그림이어야 합니다.`)
}

export async function saveCharacter(data) {
  const n = normalize(data)
  if (n.error) throw new Error(n.error)
  const v = n.value
  const src = typeof data === 'string' ? JSON.parse(data) : data
  const poses = { stand: storableImage(src.poses.stand, '서기(stand)') }
  if (Array.isArray(src.poses.walk)) {
    poses.walk = src.poses.walk.map((im, i) => storableImage(im, `걷기(walk) ${i + 1}번째`))
  }
  for (const key of SINGLE_POSES) {
    if (src.poses[key] !== undefined && src.poses[key] !== null) poses[key] = storableImage(src.poses[key], `${POSE_LABELS[key]}(${key})`)
  }
  const record = { name: v.name, height: v.height, foot: [v.foot[0], v.foot[1]], poses }
  if (v.hand) record.hand = [v.hand[0], v.hand[1]]
  if (v.back) record.back = [v.back[0], v.back[1]]
  if (v.ropeColor) record.ropeColor = v.ropeColor
  if (v.wingColor) record.wingColor = v.wingColor
  await store('readwrite', os => os.put(record))
  return record
}

export async function loadSavedCharacter(name) {
  if (typeof name !== 'string' || !name) return null
  const got = await store('readonly', os => os.get(name))
  return got === undefined ? null : got
}

export async function listSavedCharacters() {
  const all = await store('readonly', os => os.getAll())
  return Array.isArray(all) ? all : []
}

export async function deleteSavedCharacter(name) {
  if (typeof name !== 'string' || !name) return
  await store('readwrite', os => os.delete(name))
}
