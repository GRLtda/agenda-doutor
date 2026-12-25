// Antes e depois: as duas versões ficam abertas juntas e andam juntas (mesma tela, mesma rolagem).
// Teclas: 1 antes, 2 depois, 3 comparar, H esconde a barra (para gravar).
const origins = { antes: 'http://127.0.0.1:5192', depois: location.origin }
const frames = { antes: document.getElementById('antes'), depois: document.getElementById('depois') }
const divider = document.getElementById('divisor')
const cut = { antes: 100, depois: 0, comparar: 50 }

function setCut(value) {
  const percent = Math.min(100, Math.max(0, value))
  document.body.style.setProperty('--corte', `${percent}%`)
  divider.setAttribute('aria-valuenow', Math.round(percent))
}
function setMode(mode) {
  document.body.dataset.modo = mode
  for (const button of document.querySelectorAll('[data-modo][title]')) button.setAttribute('aria-pressed', button.dataset.modo === mode)
  setCut(cut[mode])
}
function key(name) {
  const mode = { 1: 'antes', 2: 'depois', 3: 'comparar' }[name]
  if (mode) setMode(mode)
  if (name.toLowerCase() === 'h') toggleBar()
}
// Tela limpa para tirar print. O aviso some sozinho em 2 segundos.
function toggleBar() {
  document.body.classList.toggle('sem-barra')
  document.activeElement?.blur()
}
document.getElementById('esconder').addEventListener('click', toggleBar)

let route = location.hash || '#/atendimentos'
for (const name in frames) frames[name].src = `${origins[name]}/app.html${route}`
setMode('depois')

// Variações da tela em discussão: os botões só aparecem nela.
const options = document.querySelector('[data-tela]')
const showOptions = () => { if (options) options.hidden = !route.startsWith(options.dataset.tela) }
showOptions()
options?.addEventListener('click', ({ target }) => {
  if (!target.dataset.variacao) return
  for (const button of options.children) button.setAttribute('aria-pressed', button === target)
  frames.depois.contentWindow.postMessage({ type: 'variacao', value: target.dataset.variacao }, origins.depois)
  setMode('depois')
})

// Celular: a mesma prévia numa tela de 390px. Em Comparar, uma ao lado da outra.
const phone = document.getElementById('celular')
phone.addEventListener('click', () => phone.setAttribute('aria-pressed', document.body.classList.toggle('no-celular')))
// Recarrega a versão nova com a internet lenta, para dar tempo de ver o skeleton.
document.getElementById('carregamento').addEventListener('click', () => {
  setMode('depois')
  frames.depois.contentWindow.postMessage({ type: 'carregamento' }, origins.depois)
})

document.getElementById('barra').addEventListener('click', event => { if (event.target.dataset.modo) setMode(event.target.dataset.modo) })
addEventListener('keydown', event => {
  if (event.target === divider && event.key.startsWith('Arrow')) setCut(+divider.getAttribute('aria-valuenow') + (event.key === 'ArrowLeft' ? -2 : 2))
  else key(event.key)
})
divider.addEventListener('pointerdown', event => { divider.setPointerCapture(event.pointerId); document.body.classList.add('arrastando') })
divider.addEventListener('pointermove', event => { if (divider.hasPointerCapture(event.pointerId)) setCut(event.clientX / innerWidth * 100) })
for (const end of ['pointerup', 'pointercancel']) divider.addEventListener(end, () => document.body.classList.remove('arrastando'))

addEventListener('message', event => {
  const from = Object.keys(frames).find(name => event.source === frames[name].contentWindow && event.origin === origins[name])
  if (!from) return
  const { type, value } = event.data
  if (type === 'tecla') return key(value)
  if (type === 'rota') {
    if (value === route) return
    route = value
    history.replaceState(null, '', value)
    showOptions()
  }
  const other = from === 'antes' ? 'depois' : 'antes'
  frames[other].contentWindow.postMessage({ type, value }, origins[other])
})
addEventListener('hashchange', () => {
  route = location.hash
  showOptions()
  for (const name in frames) frames[name].contentWindow.postMessage({ type: 'rota', value: route }, origins[name])
})
