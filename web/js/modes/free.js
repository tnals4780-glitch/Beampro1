// 자유롭게 돌아다니기. 목표도 끝도 없어서 할 일이 없다. 움직임은 game.js, 방의 반응은 화면이 맡는다.
export const info = { id: 'free', name: '자유롭게 돌아다니기', line: '마음 가는 대로 방을 돌아다녀요.', keys: {} }

export function create() {
  return { update() {}, draw() {}, onEvent() {}, hud: () => ({ text: '' }), done: () => null, dispose() {} }
}
