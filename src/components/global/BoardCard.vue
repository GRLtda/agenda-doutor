<script setup>
// Cartão do quadro (Atendimentos e Funil): destaque na cor da coluna, nome, detalhe e a ação no pé ("footer").
// Com `ghost-at`, é a cópia que segue o mouse no arraste. Quem usa dá o `data-id`, que o voo (useCardFlight) procura.
defineProps({
  name: { type: String, required: true },
  lead: { type: String, required: true }, // o que se lê primeiro: horário, tempo de espera
  hint: { type: String, default: '' }, // complemento do destaque, em cinza
  color: { type: String, required: true },
  isDraggable: Boolean,
  isDragSource: Boolean,
  isPending: Boolean,
  ghostAt: { type: Object, default: null }, // { x, y }
})
</script>

<template>
  <div
    :class="ghostAt ? 'drag-ghost-card' : ['board-card', { 'is-draggable': isDraggable, 'is-drag-source': isDragSource, 'is-status-pending': isPending }]"
    :style="{ '--card-color': color, transform: ghostAt ? `translate3d(${ghostAt.x + 14}px, ${ghostAt.y + 14}px, 0)` : undefined }"
  >
    <div class="card-lead"><strong>{{ lead }}</strong><span v-if="hint">{{ hint }}</span></div>
    <div class="card-who">
      <span class="card-name" :title="name">{{ name }}</span>
      <slot />
    </div>
    <div v-if="$slots.footer" class="card-footer"><slot name="footer" /></div>
  </div>
</template>

<style scoped>
.board-card { display: flex; flex-direction: column; gap: 0.4rem; padding: 0.6rem; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background-color: var(--ds-surface); transition: all 0.2s ease; cursor: pointer; touch-action: manipulation; user-select: none; }
.board-card:hover { transform: translateY(-1px); border-color: var(--ds-slate-300); box-shadow: 0 2px 8px color-mix(in srgb, var(--ds-black) 8%, transparent); }
.is-draggable { cursor: grab; }
.is-draggable:active { cursor: grabbing; }
:global(body.is-kanban-card-dragging), :global(body.is-kanban-card-dragging *) { cursor: grabbing !important; }
.board-card.is-drag-source { opacity: 0.35; transform: scale(0.98); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ds-blue-500) 18%, transparent); }
.board-card.is-status-pending { opacity: 0.74; }

.card-lead { display: flex; align-items: baseline; gap: 6px; min-width: 0; font-size: var(--ds-font-xs); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
/* Mesma cor do ícone da coluna, a pedido do produto. */
.card-lead strong { flex-shrink: 0; font-size: var(--ds-font-lg); font-weight: 600; line-height: 1.2; color: var(--card-color); }
.card-lead span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.card-who { display: flex; flex-direction: column; min-width: 0; }
.card-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--ds-font-base); font-weight: 500; line-height: 1.2; color: var(--ds-text); }

/* Uma linha só: a ação ocupa o espaço; um segundo botão entra como ícone. */
.card-footer { display: flex; gap: 6px; margin-top: auto; padding-top: 0.4rem; }
.board-card .card-footer > :slotted(*) { flex: 1 1 0; min-width: 0; padding: 0 6px; font-size: var(--ds-font-sm); }
.board-card .card-footer > :slotted(.is-icon) { flex: 0 0 var(--ds-control-height-sm); padding: 0; }

.drag-ghost-card { position: fixed; z-index: 3000; top: 0; left: 0; width: min(260px, calc(100vw - 32px)); padding: 0.65rem; border: 1px solid color-mix(in srgb, var(--ds-slate-400) 35%, transparent); border-top-color: color-mix(in srgb, var(--card-color) 45%, var(--branco)); border-radius: 14px; background: color-mix(in srgb, var(--branco) 94%, transparent); box-shadow: 0 18px 44px color-mix(in srgb, var(--ds-slate-900) 18%, transparent), 0 0 0 4px color-mix(in srgb, var(--branco) 35%, transparent); backdrop-filter: blur(10px); pointer-events: none; animation: ghost-in 0.16s cubic-bezier(0.2, 0.9, 0.2, 1.2); will-change: transform; }
@keyframes ghost-in { from { opacity: 0; } }

/* Entrada, saída e troca de lugar dentro da coluna (TransitionGroup "card" do BoardColumn). */
.card-enter-active, .card-leave-active { transition: opacity 0.24s ease, transform 0.34s cubic-bezier(0.18, 0.89, 0.32, 1.16); }
.card-enter-from { opacity: 0; transform: translateY(-10px) scale(0.98); }
.card-leave-to { opacity: 0; transform: translateX(18px) scale(0.98); }
.card-move { transition: transform 0.34s cubic-bezier(0.18, 0.89, 0.32, 1.16); }

/* Voo entre colunas (useCardFlight): a cópia vai no body; o cartão guarda o lugar, invisível. */
.board-card[data-flight] { opacity: 0; pointer-events: none; transition: none; transform: none; }
.board-card[data-flight].card-leave-active { position: absolute; }
.board-card.is-flying { position: fixed; z-index: 900; margin: 0; pointer-events: none; border-color: var(--ds-slate-300); box-shadow: var(--ds-shadow-xl); transition: none; animation: card-lift 200ms var(--ds-ease-out); }
@keyframes card-lift { from { box-shadow: 0 0 0 transparent; } }
:global(.card-stamp) { display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%; height: var(--ds-control-height-sm); border-radius: var(--ds-radius-control); background: linear-gradient(180deg, color-mix(in srgb, var(--stamp) 78%, var(--branco)), var(--stamp)); color: var(--branco); font-size: 0.875rem; font-weight: 600; animation: card-stamp 320ms cubic-bezier(0.34, 1.5, 0.5, 1); }
:global(.card-stamp svg) { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
:global(.card-stamp path) { stroke-dasharray: 1; animation: card-check 260ms 100ms ease-out both; }
@keyframes card-stamp { from { transform: scale(0.94); } }
@keyframes card-check { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@media (prefers-reduced-motion: reduce) {
  .board-card, .card-enter-active, .card-leave-active, .card-move { transition: none; }
  .board-card:hover { transform: none; }
}
</style>
