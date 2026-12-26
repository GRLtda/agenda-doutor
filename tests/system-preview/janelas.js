// Abre uma janela (gaveta) direto, por cima do sistema, para revisar uma por uma:
// http://127.0.0.1:5191/janelas.html?janela=agendar&estado=cheio#/calendario
// estado: cheio (padrão), vazio, erro (tudo que a janela pede falha), erroEnviar (só falha ao salvar) ou ocupado (horário com outro paciente).
// `window.enviados` guarda o que cada janela mandou para a API e `window.eventos` o que ela avisou à tela.
import { h, render } from 'vue'
import './main.js'
import apiClient from '@/api'
import { answerFor, windows as people } from './janelas-dados.js'
import { answerForSystem, systemWindows } from './janelas-sistema.js'

const windows = { ...people, ...systemWindows }

const params = new URLSearchParams(location.search)
const state = params.get('estado') || 'cheio'
const host = document.body.appendChild(document.createElement('div'))
const appContext = document.querySelector('#app').__vue_app__._context

const normal = apiClient.defaults.adapter
const pause = time => new Promise(done => setTimeout(done, time))
const failure = config => Object.assign(new Error('Falha (prévia)'), { config, response: { status: 503, headers: {}, config, data: { success: false, error: { code: 'UNAVAILABLE', message: 'O servidor não respondeu. Tente de novo em alguns segundos.' } } } })
window.enviados = []
window.eventos = []
apiClient.defaults.adapter = async config => {
  const isWrite = config.method !== 'get'
  if (isWrite) window.enviados.push({ method: config.method, url: config.url, data: config.data && JSON.parse(config.data) })
  if (state === 'erro' || (state === 'erroEnviar' && isWrite)) { await pause(600); throw failure(config) }
  const own = answerForSystem(config, state) || answerFor(config, state)
  if (!own) return normal(config)
  await pause(window.espera)
  const data = structuredClone(own)
  return { data: { ...data, success: true, data }, status: 200, statusText: 'OK', headers: {}, config }
}

const EVENTS = ['saved', 'applied', 'save', 'confirm', 'imported', 'resolved', 'edit', 'return', 'reschedule', 'previous', 'next', 'resolve-before-save', 'schedule-return', 'dismiss-error', 'retry', 'created', 'changed', 'open']
window.abrir = async name => {
  const { load, props, on = {}, before } = windows[name]
  const { default: view } = await load()
  await before?.()
  const own = { ...props?.(state) }
  const note = (event, value) => window.eventos.push([event, value === undefined ? null : JSON.parse(JSON.stringify(value))])
  function draw() {
    const listeners = Object.fromEntries(EVENTS.map(event => [`on${event.replace(/(^|-)(\w)/g, (_, dash, letter) => letter.toUpperCase())}`, value => { note(event, value); on[event]?.(own, value, state, draw); draw() }]))
    const node = h(view, { ...own, ...listeners, onClose: () => { note('close'); render(null, host) } })
    node.appContext = appContext
    render(node, host)
  }
  draw()
}
if (params.get('janela')) setTimeout(() => window.abrir(params.get('janela')), 1500)

/** Amplia a página para conferir de perto: lupa(2) mostra o topo, lupa(2, 50, 50) desloca (em % da tela). */
window.lupa = (scale = 1, x = 0, y = 0) => Object.assign(document.body.style, { transformOrigin: '0 0', transform: scale === 1 ? '' : `scale(${scale}) translate(${-x}vw, ${-y}vh)` })
