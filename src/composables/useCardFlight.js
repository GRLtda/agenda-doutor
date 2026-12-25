import { nextTick, onBeforeUnmount } from 'vue'

/**
 * Leva um cartão de uma coluna para outra: uma cópia mostra o resultado no lugar do botão,
 * levanta e pousa no lugar novo. O cartão de verdade fica escondido (`data-flight`) até ela chegar.
 * Sem animação disponível, só faz a troca. Ver docs/atendimento.md#quadro-de-atendimentos.
 */
const STAMP = 380
const wait = ms => new Promise(done => setTimeout(done, ms))
// Aba escondida ou aparelho engasgado para a animação: a tela não fica esperando por ela.
const settle = (animation, duration) => Promise.race([animation.finished, wait(duration + 300)])
const MARKS = { check: 'M5 12.5l4.5 4.5L19 7.5', x: 'M6.5 6.5l11 11M17.5 6.5l-11 11' }

function buildStamp({ label, color, icon = 'check' }) {
  const stamp = document.createElement('div')
  stamp.className = 'card-stamp'
  stamp.style.setProperty('--stamp', color)
  stamp.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="${MARKS[icon]}"/></svg>`
  stamp.append(label)
  return stamp
}

export function useCardFlight(find) {
  const ghosts = new Set()
  onBeforeUnmount(() => { for (const ghost of ghosts) ghost.remove() })

  /**
   * @param {string} id cartão que vai mudar
   * @param {() => void} change faz a troca de coluna
   * @param {{ stamp?: object, from?: { x: number, y: number } }} options `from`: onde a pessoa soltou o cartão
   */
  return async function fly(id, change, { stamp, from } = {}) {
    const card = find(id)
    if (!card?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { change(); return }

    const start = card.getBoundingClientRect()
    const origin = from ?? { x: start.left, y: start.top }
    const ghost = card.cloneNode(true)
    ghost.classList.remove('is-status-pending', 'is-drag-source')
    ghost.classList.add('is-flying')
    ghost.inert = true
    ghost.setAttribute('aria-hidden', 'true')
    Object.assign(ghost.style, { left: `${origin.x}px`, top: `${origin.y}px`, width: `${start.width}px`, fontFamily: getComputedStyle(card).fontFamily })
    ghosts.add(document.body.appendChild(ghost))
    card.dataset.flight = ''

    let landed
    try {
      const footer = stamp && ghost.querySelector('.card-footer')
      if (footer) {
        footer.replaceChildren(buildStamp(stamp))
        await wait(STAMP)
      }
      change()
      await nextTick()
      landed = find(id)
      if (!landed || landed === card) return
      landed.dataset.flight = ''
      // Só a coluna rola para mostrar o lugar novo; a página fica onde está.
      const column = landed.closest('.column-content')
      if (column) {
        const box = column.getBoundingClientRect()
        const place = landed.getBoundingClientRect()
        if (place.bottom > box.bottom) column.scrollTop += place.bottom - box.bottom + 8
        else if (place.top < box.top) column.scrollTop -= box.top - place.top + 8
      }
      const end = landed.getBoundingClientRect()
      const x = end.left - origin.x
      const y = end.top - origin.y
      const tilt = Math.sign(x) * 2
      const duration = Math.min(760, 440 + Math.hypot(x, y) * 0.3)
      await settle(ghost.animate([
        { transform: 'none' },
        { transform: `translate(${x * 0.45}px, ${y * 0.45 - 18}px) rotate(${tilt}deg) scale(1.04)`, offset: 0.45 },
        { transform: `translate(${x}px, ${y}px)` },
      ], { duration, easing: 'cubic-bezier(0.45, 0.05, 0.2, 1)', fill: 'forwards' }), duration)
      const count = landed.closest('[data-kanban-status]')?.querySelector('.column-count')
      count?.animate([{ transform: 'none' }, { transform: 'scale(1.5)', color: stamp?.color }, { transform: 'none' }], { duration: 380, easing: 'ease-out' })
    } catch {
      // A animação foi interrompida (saiu da tela): o cartão já está no lugar.
    } finally {
      delete card.dataset.flight
      if (landed) delete landed.dataset.flight
      ghosts.delete(ghost)
      const fade = ghost.animate({ opacity: [1, 0] }, { duration: 160, fill: 'forwards' })
      settle(fade, 160).catch(() => {}).finally(() => ghost.remove())
    }
  }
}
