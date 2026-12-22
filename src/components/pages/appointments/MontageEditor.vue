<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowLeft, ArrowRight, Crosshair, Download, Image as ImageIcon, LayoutGrid, Loader2, Minus, Plus, Trash2, Upload, X } from 'lucide-vue-next'
import { useToast } from 'vue-toastification'
import { useAuthStore } from '@/stores/auth'
import { IMAGE_ACCEPT, isSupportedPhoto, tooLargeHeif, HEIF_LIMIT_ERROR, isHeif, previewHeif } from '@/utils/imageUpload'
import { MONTAGE_GAP, MONTAGE_LAYOUTS, MONTAGE_RATIOS, cellRects, clamp, cropRect, layoutFor, montageCaption, panOffset, previewImageStyle } from '@/utils/montage'

// Criar montagem: escolhe layout e formato, preenche os espaços com fotos do
// atendimento ou do computador, enquadra arrastando/aproximando e salva como
// uma nova foto. Documentação: docs/galeria-pacientes.md#criar-montagem
const props = defineProps({
  visible: { type: Boolean, default: false },
  // Fotos já escolhidas (seleção da grade): [{ id, src, thumb, createdAt, tags }]
  initialImages: { type: Array, default: () => [] },
  // Fotos disponíveis para escolher (as do atendimento), no mesmo formato.
  sources: { type: Array, default: () => [] },
})
const emit = defineEmits(['close', 'save'])
const toast = useToast()
const authStore = useAuthStore()
const clinicLogoUrl = computed(() => authStore.user?.clinic?.logoUrl || '')

const layout = ref(MONTAGE_LAYOUTS[0])
const ratio = ref(MONTAGE_RATIOS[0])
const slots = ref([])
const active = ref(0)
const withGap = ref(true)
const withCaptions = ref(false)
const withLogo = ref(true)
const alsoDownload = ref(false)
const generating = ref(false)
const confirmingDiscard = ref(false)
const fileInput = ref(null)
const canvasEl = ref(null)
const canvasPx = ref(0)
const dropTarget = ref(-1)
const mobile = ref(false)
// Celular: o painel vira abas para a prévia ficar grande.
const MOBILE_TABS = [{ id: 'fotos', label: 'Fotos' }, { id: 'ajustar', label: 'Ajustar' }, { id: 'layout', label: 'Layout' }, { id: 'acabamento', label: 'Acabamento' }]
const mobileTab = ref('fotos')
const showSec = (id) => !mobile.value || mobileTab.value === id
let fileTarget = -1
let resizeObserver = null
let media = null

const gap = computed(() => (withGap.value ? MONTAGE_GAP : 0))
const rects = computed(() => cellRects(layout.value, ratio.value.width, ratio.value.height, gap.value))
const filled = computed(() => slots.value.filter(Boolean).length)
const canSave = computed(() => filled.value >= 2 && !generating.value)
const usedIds = computed(() => new Map(slots.value.map((s, i) => [s?.id, i]).filter(([id]) => id)))
const activeSlot = computed(() => slots.value[active.value] || null)
const scaleToScreen = computed(() => (canvasPx.value ? canvasPx.value / ratio.value.width : 0))
const summary = computed(() => {
  const total = layout.value.cells.length
  if (filled.value < 2) return `Escolha pelo menos 2 fotos · ${filled.value} de ${total} espaços`
  return `${filled.value} de ${total} espaços · ${ratio.value.width}×${ratio.value.height}`
})

function makeSlot(photo, extra = {}) {
  return { id: photo.id || null, src: photo.src, thumb: photo.thumb || photo.src, createdAt: photo.createdAt || null, tags: photo.tags || [], objectUrl: extra.objectUrl || '', width: 0, height: 0, offsetX: 0, offsetY: 0, scale: 1, failed: false }
}
function revoke(slot) { if (slot?.objectUrl) URL.revokeObjectURL(slot.objectUrl) }
function resetAll() {
  slots.value.forEach(revoke)
  const initial = props.initialImages.slice(0, 4)
  layout.value = initial.length >= 2 ? layoutFor(initial.length) : MONTAGE_LAYOUTS[0]
  ratio.value = MONTAGE_RATIOS[0]
  slots.value = layout.value.cells.map((_, i) => (initial[i] ? makeSlot(initial[i]) : null))
  active.value = Math.max(0, slots.value.findIndex((s) => !s))
  mobileTab.value = 'fotos'
  withGap.value = true
  withCaptions.value = false
  withLogo.value = true
  alsoDownload.value = false
  confirmingDiscard.value = false
}

watch(() => props.visible, async (visible) => {
  if (visible) {
    resetAll()
    window.addEventListener('keydown', onKeydown)
    await nextTick()
    observeCanvas()
  } else {
    window.removeEventListener('keydown', onKeydown)
    resizeObserver?.disconnect()
    slots.value.forEach(revoke)
    slots.value = []
  }
}, { immediate: true })

function observeCanvas() {
  resizeObserver?.disconnect()
  if (!canvasEl.value || typeof ResizeObserver === 'undefined') return
  resizeObserver = new ResizeObserver(([entry]) => { canvasPx.value = entry.contentRect.width })
  resizeObserver.observe(canvasEl.value)
}

// Layout: as fotos ficam na mesma ordem; as que não cabem saem.
function chooseLayout(next) {
  if (next.id === layout.value.id) return
  const kept = slots.value.filter(Boolean)
  kept.slice(next.cells.length).forEach(revoke)
  layout.value = next
  slots.value = next.cells.map((_, i) => kept[i] || null)
  active.value = Math.min(active.value, next.cells.length - 1)
  const empty = slots.value.findIndex((s) => !s)
  if (empty >= 0) active.value = empty
}

function placeAt(index, slot) {
  const list = [...slots.value]
  revoke(list[index])
  list[index] = slot
  slots.value = list
  const empty = list.findIndex((s, i) => !s && i > index)
  const firstEmpty = list.findIndex((s) => !s)
  active.value = empty >= 0 ? empty : firstEmpty >= 0 ? firstEmpty : index
}
function targetIndex() {
  if (!slots.value[active.value]) return active.value
  const empty = slots.value.findIndex((s) => !s)
  return empty >= 0 ? empty : active.value
}
// Foto do atendimento: já usada sai do espaço; senão entra no espaço ativo.
function toggleSource(photo) {
  const used = usedIds.value.get(photo.id)
  if (used !== undefined) {
    removeSlot(used)
    return
  }
  placeAt(targetIndex(), makeSlot(photo))
}
function pickFromComputer(index = targetIndex()) {
  fileTarget = index
  fileInput.value?.click()
}
function onFile(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  if (!isSupportedPhoto(file)) {
    toast.error('Use uma foto PNG, JPG, WebP, HEIC ou HEIF.')
    return
  }
  placeFile(file, fileTarget >= 0 ? fileTarget : targetIndex())
}
async function placeFile(file, i) {
  if (tooLargeHeif(file)) return toast.error(HEIF_LIMIT_ERROR)
  const previous = slots.value[i]
  let blob = file
  if (isHeif(file)) {
    try {
      blob = await previewHeif(file)
    } catch {
      toast.error('Não foi possível abrir a foto HEIC/HEIF. Tente outra foto.')
      return
    }
    if (!props.visible || slots.value[i] !== previous) return
  }
  const url = URL.createObjectURL(blob)
  placeAt(i, makeSlot({ src: url, thumb: url, createdAt: new Date(file.lastModified || Date.now()).toISOString() }, { objectUrl: url }))
}
function removeSlot(index) {
  const list = [...slots.value]
  revoke(list[index])
  list[index] = null
  slots.value = list
  active.value = index
}
function moveSlot(index, direction) {
  const target = index + direction
  if (target < 0 || target >= slots.value.length) return
  const list = [...slots.value]
  ;[list[index], list[target]] = [list[target], list[index]]
  slots.value = list
  active.value = target
}
function updateSlot(index, patch) {
  const list = [...slots.value]
  if (!list[index]) return
  list[index] = { ...list[index], ...patch }
  slots.value = list
}
function setZoom(index, value) {
  updateSlot(index, { scale: clamp(Math.round(value * 100) / 100, 1, 3) })
}
function onSlotImage(index, event) {
  updateSlot(index, { width: event.target.naturalWidth, height: event.target.naturalHeight, failed: false })
}
function onSlotError(index) { updateSlot(index, { failed: true }) }

function slotStyle(i) {
  const r = rects.value[i]
  const { width, height } = ratio.value
  return { left: `${(r.x / width) * 100}%`, top: `${(r.y / height) * 100}%`, width: `${(r.w / width) * 100}%`, height: `${(r.h / height) * 100}%` }
}
function imageStyle(i) {
  const slot = slots.value[i]
  const r = rects.value[i]
  if (!slot?.width) return { width: '100%', height: '100%', left: 0, top: 0, objectFit: 'cover' }
  return previewImageStyle(slot.width, slot.height, cropRect(slot.width, slot.height, r.w, r.h, slot.offsetX, slot.offsetY, slot.scale))
}
// Legenda e logo com o mesmo tamanho relativo da imagem final.
const captionStyle = computed(() => {
  const k = scaleToScreen.value
  return { fontSize: `${30 * k}px`, padding: `${8 * k}px ${14 * k}px`, borderRadius: `${10 * k}px`, left: `${20 * k}px`, bottom: `${20 * k}px` }
})
const logoStyle = computed(() => {
  const size = Math.min(ratio.value.width, ratio.value.height) * 0.2 * scaleToScreen.value
  return { width: `${size}px`, height: `${size}px`, borderRadius: `${size * 0.15}px` }
})

// Enquadrar: arrastar move, roda/pinça aproxima.
const pointers = new Map()
let panning = null
let pinchStart = null
function onPointerDown(i, event) {
  active.value = i
  if (slots.value[i]) mobileTab.value = 'ajustar'
  const slot = slots.value[i]
  if (!slot?.width) return
  event.currentTarget.setPointerCapture?.(event.pointerId)
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()]
    pinchStart = { distance: Math.hypot(a.x - b.x, a.y - b.y), scale: slot.scale }
    panning = null
  } else {
    panning = { index: i, x: event.clientX, y: event.clientY, width: event.currentTarget.getBoundingClientRect().width }
  }
}
function onPointerMove(i, event) {
  if (!pointers.has(event.pointerId)) return
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  if (pinchStart && pointers.size === 2) {
    const [a, b] = [...pointers.values()]
    setZoom(i, pinchStart.scale * (Math.hypot(a.x - b.x, a.y - b.y) / pinchStart.distance))
    return
  }
  if (!panning || panning.index !== i) return
  const slot = slots.value[i]
  const r = rects.value[i]
  const next = panOffset(slot, r.w, r.h, panning.width, event.clientX - panning.x, event.clientY - panning.y)
  panning.x = event.clientX
  panning.y = event.clientY
  updateSlot(i, next)
}
function onPointerUp(event) {
  pointers.delete(event.pointerId)
  if (pointers.size < 2) pinchStart = null
  if (!pointers.size) panning = null
}
function onWheel(i, event) {
  const slot = slots.value[i]
  if (!slot?.width) return
  active.value = i
  setZoom(i, slot.scale + (event.deltaY > 0 ? -0.1 : 0.1))
}

// Arrastar uma foto do painel para um espaço (computador).
function onSourceDrag(photo, event) {
  event.dataTransfer.effectAllowed = 'copy'
  event.dataTransfer.setData('text/plain', String(photo.id))
}
function onSlotDrop(i, event) {
  dropTarget.value = -1
  const id = event.dataTransfer.getData('text/plain')
  const photo = props.sources.find((p) => String(p.id) === id)
  if (photo) {
    const used = usedIds.value.get(photo.id)
    if (used !== undefined && used !== i) removeSlot(used)
    placeAt(i, makeSlot(photo))
    return
  }
  const file = [...(event.dataTransfer.files || [])].find(isSupportedPhoto)
  if (file) placeFile(file, i)
}

// Fechar sem perder o trabalho por engano.
function requestClose() {
  if (generating.value) return
  if (filled.value) confirmingDiscard.value = true
  else emit('close')
}
function onKeydown(event) {
  if (!props.visible || event.key !== 'Escape') return
  if (confirmingDiscard.value) confirmingDiscard.value = false
  else requestClose()
}

// Imagem final
async function loadForCanvas(src) {
  // Baixa como blob para não "sujar" o canvas com imagem de outro domínio.
  let url = src
  let temporary = false
  if (/^https?:/i.test(src)) {
    try {
      const response = await fetch(src, { mode: 'cors', credentials: 'omit' })
      if (response.ok) {
        url = URL.createObjectURL(await response.blob())
        temporary = true
      }
    } catch {
      // Tenta abaixo pelo próprio elemento de imagem.
    }
  }
  try {
    return await new Promise((resolve, reject) => {
      const image = new Image()
      if (!temporary && /^https?:/i.test(url)) image.crossOrigin = 'anonymous'
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('Foto indisponível.'))
      image.src = url
    })
  } finally {
    if (temporary) setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}
function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}
async function save() {
  if (!canSave.value) return
  generating.value = true
  try {
    const { width, height } = ratio.value
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    const images = await Promise.all(slots.value.map((s) => (s ? loadForCanvas(s.src) : null)))
    images.forEach((image, i) => {
      if (!image) return
      const slot = slots.value[i]
      const r = rects.value[i]
      const crop = cropRect(image.naturalWidth, image.naturalHeight, r.w, r.h, slot.offsetX, slot.offsetY, slot.scale)
      ctx.drawImage(image, crop.sx, crop.sy, crop.sw, crop.sh, r.x, r.y, r.w, r.h)
      const caption = withCaptions.value ? montageCaption(slot) : ''
      if (caption) {
        ctx.font = '600 30px Inter, Arial, sans-serif'
        const textW = ctx.measureText(caption).width
        const boxH = 30 + 16
        roundedRect(ctx, r.x + 20, r.y + r.h - 20 - boxH, textW + 28, boxH, 10)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)'
        ctx.fill()
        ctx.fillStyle = '#0f172a'
        ctx.textBaseline = 'middle'
        ctx.fillText(caption, r.x + 34, r.y + r.h - 20 - boxH / 2)
      }
    })
    if (withLogo.value && clinicLogoUrl.value) {
      try {
        const logo = await loadForCanvas(clinicLogoUrl.value)
        const size = Math.min(width, height) * 0.2
        const x = (width - size) / 2
        const y = (height - size) / 2
        ctx.save()
        ctx.globalAlpha = 0.4
        roundedRect(ctx, x, y, size, size, size * 0.15)
        ctx.clip()
        ctx.drawImage(logo, x, y, size, size)
        ctx.restore()
      } catch {
        // Sem a logo a montagem continua.
      }
    }
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92))
    if (!blob) throw new Error('blob')
    const name = `montagem-${Date.now()}.jpg`
    const file = new File([blob], name, { type: 'image/jpeg' })
    if (alsoDownload.value) {
      const url = URL.createObjectURL(blob)
      const link = Object.assign(document.createElement('a'), { href: url, download: name })
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 0)
    }
    emit('save', file)
  } catch {
    toast.error('Não foi possível gerar a montagem. Confira se as fotos abrem e tente de novo.')
  } finally {
    generating.value = false
  }
}

function syncMedia() { mobile.value = !!media?.matches }
onMounted(() => {
  media = window.matchMedia?.('(max-width: 768px)') || null
  syncMedia()
  media?.addEventListener?.('change', syncMedia)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  media?.removeEventListener?.('change', syncMedia)
  resizeObserver?.disconnect()
  slots.value.forEach(revoke)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="me-fade">
      <div v-if="visible" class="me-layer" @click.self="requestClose">
        <div class="me" role="dialog" aria-modal="true" aria-label="Criar montagem">
          <header class="me-head">
            <span class="me-head-icon"><LayoutGrid :size="18" /></span>
            <div class="me-head-text">
              <strong>Criar montagem</strong>
              <span>Junte de 2 a 4 fotos em uma imagem</span>
            </div>
            <button type="button" class="me-close" aria-label="Fechar" @click="requestClose"><X :size="20" /></button>
          </header>

          <div class="me-body">
            <div class="me-left">
              <div class="me-stage">
                <div ref="canvasEl" class="me-canvas" :class="{ 'no-gap': !withGap }" :style="{ aspectRatio: `${ratio.width} / ${ratio.height}`, width: `min(100cqw, calc(100cqh * ${ratio.width / ratio.height}))` }">
                  <div
                    v-for="(slot, i) in slots"
                    :key="i"
                    class="me-slot"
                    :class="{ 'is-active': active === i, 'is-empty': !slot, 'is-drop': dropTarget === i }"
                    :style="slotStyle(i)"
                    @dragover.prevent="dropTarget = i"
                    @dragleave="dropTarget = -1"
                    @drop.prevent="onSlotDrop(i, $event)"
                  >
                    <template v-if="slot">
                      <div
                        class="me-frame"
                        @pointerdown="onPointerDown(i, $event)"
                        @pointermove="onPointerMove(i, $event)"
                        @pointerup="onPointerUp"
                        @pointercancel="onPointerUp"
                        @wheel.prevent="onWheel(i, $event)"
                      >
                        <img :src="slot.src" :alt="`Foto do espaço ${i + 1}`" :style="imageStyle(i)" draggable="false" @load="onSlotImage(i, $event)" @error="onSlotError(i)" />
                        <span v-if="slot.failed" class="me-slot-error">Foto indisponível</span>
                        <span v-if="withCaptions && montageCaption(slot)" class="me-caption" :style="captionStyle">{{ montageCaption(slot) }}</span>
                      </div>
                      <span class="me-slot-num">{{ i + 1 }}</span>
                    </template>
                    <button v-else type="button" class="me-slot-add" @click="active = i; mobileTab = 'fotos'; sources.length ? null : pickFromComputer(i)">
                      <Plus :size="22" />
                      <span>{{ active === i && sources.length ? (mobile ? 'Escolha uma foto abaixo' : 'Escolha uma foto ao lado') : 'Escolher foto' }}</span>
                    </button>
                  </div>
                  <img v-if="withLogo && clinicLogoUrl" :src="clinicLogoUrl" alt="" class="me-logo" :style="logoStyle" />
                </div>
              </div>
              <p class="me-hint">Arraste a foto para enquadrar. {{ mobile ? 'Use dois dedos para aproximar.' : 'Role para aproximar.' }}</p>
            </div>

            <aside class="me-panel">
              <div v-if="mobile" class="me-tabs" role="tablist" aria-label="Ajustes da montagem">
                <button v-for="t in MOBILE_TABS" :key="t.id" type="button" role="tab" :aria-selected="mobileTab === t.id ? 'true' : 'false'" :class="{ 'is-on': mobileTab === t.id }" @click="mobileTab = t.id">{{ t.label }}</button>
              </div>
              <section v-show="showSec('layout')" class="me-sec">
                <span class="me-label">Layout</span>
                <div class="me-layouts">
                  <button v-for="l in MONTAGE_LAYOUTS" :key="l.id" type="button" class="me-layout" :class="{ 'is-on': layout.id === l.id }" :aria-pressed="layout.id === l.id ? 'true' : 'false'" :aria-label="l.name" :title="l.name" @click="chooseLayout(l)">
                    <span class="me-layout-art" :style="{ gridTemplateColumns: `repeat(${l.cols}, 1fr)`, gridTemplateRows: `repeat(${l.rows}, 1fr)` }">
                      <span v-for="(c, n) in l.cells" :key="n" :style="{ gridColumn: `${c[0] + 1} / span ${c[2]}`, gridRow: `${c[1] + 1} / span ${c[3]}` }"></span>
                    </span>
                    <small>{{ l.cells.length }} fotos</small>
                  </button>
                </div>
              </section>

              <section v-show="showSec('layout')" class="me-sec">
                <span class="me-label">Formato</span>
                <div class="me-seg" role="group" aria-label="Formato">
                  <button v-for="r in MONTAGE_RATIOS" :key="r.id" type="button" :class="{ 'is-on': ratio.id === r.id }" :aria-pressed="ratio.id === r.id ? 'true' : 'false'" @click="ratio = r">
                    <strong>{{ r.name }}</strong><small>{{ r.id }}</small>
                  </button>
                </div>
              </section>

              <div v-if="!mobile" class="me-divider"></div>

              <section v-show="showSec('fotos')" class="me-sec">
                <div class="me-label-row"><span class="me-label">Fotos</span><span class="me-aside">{{ sources.length ? 'toque para pôr ou tirar' : '' }}</span></div>
                <div class="me-sources">
                  <button
                    v-for="photo in sources"
                    :key="photo.id"
                    type="button"
                    class="me-source"
                    :class="{ 'is-used': usedIds.has(photo.id) }"
                    :aria-pressed="usedIds.has(photo.id) ? 'true' : 'false'"
                    :aria-label="usedIds.has(photo.id) ? `Tirar a foto do espaço ${usedIds.get(photo.id) + 1}` : 'Pôr na montagem'"
                    draggable="true"
                    @dragstart="onSourceDrag(photo, $event)"
                    @click="toggleSource(photo)"
                  >
                    <img :src="photo.thumb || photo.src" alt="" loading="lazy" />
                    <span v-if="usedIds.has(photo.id)" class="me-source-num">{{ usedIds.get(photo.id) + 1 }}</span>
                  </button>
                  <button type="button" class="me-source is-device" @click="pickFromComputer()"><Upload :size="18" /><span>Do computador</span></button>
                </div>
                <p v-if="!sources.length" class="me-note">As fotos deste atendimento aparecem aqui. Você também pode usar fotos do computador.</p>
              </section>

              <p v-if="mobile && mobileTab === 'ajustar' && !activeSlot" class="me-note">Toque numa foto da montagem para ajustar.</p>
              <section v-if="activeSlot" v-show="showSec('ajustar')" class="me-sec me-adjust">
                <div class="me-label-row"><span class="me-label">Foto {{ active + 1 }}</span><span class="me-aside">{{ Math.round(activeSlot.scale * 100) }}%</span></div>
                <div class="me-zoom">
                  <button type="button" class="me-icon-btn" aria-label="Afastar" :disabled="activeSlot.scale <= 1" @click="setZoom(active, activeSlot.scale - 0.1)"><Minus :size="16" /></button>
                  <input type="range" min="1" max="3" step="0.05" :value="activeSlot.scale" aria-label="Aproximar a foto" @input="setZoom(active, Number($event.target.value))" />
                  <button type="button" class="me-icon-btn" aria-label="Aproximar" :disabled="activeSlot.scale >= 3" @click="setZoom(active, activeSlot.scale + 0.1)"><Plus :size="16" /></button>
                </div>
                <div class="me-actions">
                  <button type="button" class="me-mini" @click="updateSlot(active, { offsetX: 0, offsetY: 0, scale: 1 })"><Crosshair :size="14" />Centralizar</button>
                  <button type="button" class="me-mini is-icon" aria-label="Trocar com o espaço anterior" :disabled="active === 0" @click="moveSlot(active, -1)"><ArrowLeft :size="14" /></button>
                  <button type="button" class="me-mini is-icon" aria-label="Trocar com o próximo espaço" :disabled="active === slots.length - 1" @click="moveSlot(active, 1)"><ArrowRight :size="14" /></button>
                  <span class="me-spacer"></span>
                  <button type="button" class="me-mini is-danger" @click="removeSlot(active)"><Trash2 :size="14" />Tirar</button>
                </div>
              </section>

              <div v-if="!mobile" class="me-divider"></div>

              <section v-show="showSec('acabamento')" class="me-sec me-toggles">
                <span class="me-label">Acabamento</span>
                <button type="button" class="me-switch-row" role="switch" :aria-checked="withGap ? 'true' : 'false'" @click="withGap = !withGap">
                  <span class="me-switch" :class="{ 'is-on': withGap }"><span></span></span><span>Espaço branco entre as fotos</span>
                </button>
                <button type="button" class="me-switch-row" role="switch" :aria-checked="withCaptions ? 'true' : 'false'" @click="withCaptions = !withCaptions">
                  <span class="me-switch" :class="{ 'is-on': withCaptions }"><span></span></span><span>Data e momento em cada foto</span>
                </button>
                <button v-if="clinicLogoUrl" type="button" class="me-switch-row" role="switch" :aria-checked="withLogo ? 'true' : 'false'" @click="withLogo = !withLogo">
                  <span class="me-switch" :class="{ 'is-on': withLogo }"><span></span></span><span>Logo da clínica</span>
                </button>
                <button type="button" class="me-switch-row" role="switch" :aria-checked="alsoDownload ? 'true' : 'false'" @click="alsoDownload = !alsoDownload">
                  <span class="me-switch" :class="{ 'is-on': alsoDownload }"><span></span></span><span>Também baixar neste aparelho</span>
                </button>
              </section>
            </aside>
          </div>
          <input ref="fileInput" type="file" :accept="IMAGE_ACCEPT" hidden @change="onFile" />

          <footer class="me-foot">
            <template v-if="confirmingDiscard">
              <span class="me-discard"><strong>Descartar a montagem?</strong> Nada foi salvo ainda.</span>
              <span class="me-spacer"></span>
              <button type="button" class="me-btn me-btn-outline is-grow" @click="confirmingDiscard = false">Continuar editando</button>
              <button type="button" class="me-btn me-btn-danger is-grow" @click="emit('close')">Descartar</button>
            </template>
            <template v-else>
              <span class="me-summary" :class="{ 'is-warn': filled < 2 }"><ImageIcon :size="16" />{{ summary }}</span>
              <span class="me-spacer"></span>
              <button type="button" class="me-btn me-btn-outline" :disabled="generating" @click="requestClose">Cancelar</button>
              <button type="button" class="me-btn me-btn-primary" :disabled="!canSave" @click="save">
                <Loader2 v-if="generating" :size="16" class="me-spin" /><Download v-else-if="alsoDownload" :size="16" /><LayoutGrid v-else :size="16" />
                {{ generating ? 'Gerando…' : 'Salvar montagem' }}
              </button>
            </template>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.me-layer { position: fixed; inset: 0; z-index: 9999; background: rgba(15, 23, 42, 0.42); display: flex; padding: 28px 40px; box-sizing: border-box; }
.me { flex: 1; min-width: 0; background: var(--branco); border-radius: 20px; box-shadow: 0 30px 80px rgba(15, 23, 42, 0.28); display: flex; flex-direction: column; overflow: hidden; color: var(--ds-slate-900); font-size: 14px; animation: me-up 220ms cubic-bezier(0.16, 1, 0.3, 1) both; }
@keyframes me-up { from { transform: translateY(24px); opacity: 0; } to { transform: none; opacity: 1; } }
.me button { font-family: inherit; }
.me button:focus-visible, .me input:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: 2px; }

.me-head { height: 68px; flex-shrink: 0; display: flex; align-items: center; gap: 14px; padding: 0 20px 0 24px; border-bottom: 1px solid var(--ds-border-subtle); }
.me-head-icon { width: 38px; height: 38px; border-radius: 11px; background: var(--ds-indigo-50); color: var(--azul-principal); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.me-head-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.me-head-text strong { font-size: 17px; font-weight: 600; }
.me-head-text span { font-size: 13px; color: var(--ds-slate-500); }
.me-close { width: 38px; height: 38px; border: none; border-radius: 10px; background: transparent; color: var(--ds-slate-500); display: flex; align-items: center; justify-content: center; cursor: pointer; }
.me-close:hover { background: var(--ds-slate-100); }

.me-body { flex: 1; min-height: 0; display: flex; }
.me-left { flex: 1; min-width: 0; display: flex; flex-direction: column; background: var(--ds-slate-50); }
.me-stage { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; padding: 28px 40px 12px; container-type: size; }
.me-canvas { position: relative; flex-shrink: 0; background: var(--branco); border-radius: 6px; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.14); overflow: hidden; }
.me-slot { position: absolute; box-sizing: border-box; background: var(--ds-slate-100); overflow: hidden; }
.me-slot::after { content: ''; position: absolute; inset: 0; pointer-events: none; border: 2px solid transparent; transition: border-color 150ms ease; }
.me-slot.is-active::after { border-color: var(--azul-principal); }
.me-slot.is-drop::after { border-color: var(--azul-principal); background: rgba(0, 87, 255, 0.08); }
.me-frame { position: absolute; inset: 0; cursor: grab; touch-action: none; }
.me-frame:active { cursor: grabbing; }
.me-frame img { position: absolute; max-width: none; user-select: none; pointer-events: none; }
.me-slot-num { position: absolute; top: 8px; left: 8px; min-width: 22px; height: 22px; padding: 0 6px; box-sizing: border-box; border-radius: 999px; background: rgba(15, 23, 42, 0.6); color: var(--branco); font-size: 12px; font-weight: 600; display: flex; align-items: center; justify-content: center; pointer-events: none; opacity: 0; transition: opacity 150ms ease; }
.me-slot:hover .me-slot-num, .me-slot.is-active .me-slot-num { opacity: 1; }
.me-slot-error { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 12px; color: var(--ds-red-700); background: var(--ds-red-50); }
.me-slot-add { position: absolute; inset: 0; width: 100%; border: none; background: transparent; color: var(--ds-slate-500); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; font-size: 13px; font-weight: 500; cursor: pointer; padding: 8px; text-align: center; }
.me-slot-add:hover { background: var(--ds-slate-200); color: var(--ds-slate-700); }
.me-slot.is-active .me-slot-add { color: var(--ds-brand-700); background: var(--ds-indigo-50); }
.me-caption { position: absolute; background: rgba(255, 255, 255, 0.92); color: var(--ds-slate-900); font-weight: 600; line-height: 1; white-space: nowrap; pointer-events: none; }
.me-logo { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); opacity: 0.4; object-fit: cover; pointer-events: none; }
.me-hint { margin: 0; padding: 4px 24px 16px; text-align: center; font-size: 12px; color: var(--ds-slate-400); flex-shrink: 0; }

.me-panel { width: 380px; flex-shrink: 0; border-left: 1px solid var(--ds-border-subtle); overflow: auto; padding: 20px; box-sizing: border-box; display: flex; flex-direction: column; gap: 22px; }
.me-sec { display: flex; flex-direction: column; gap: 10px; }
.me-divider { height: 1px; background: var(--ds-border-subtle); margin: 0 -20px; flex-shrink: 0; }
.me-label-row { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.me-label { font-size: 13px; font-weight: 600; color: var(--ds-slate-700); }
.me-aside { font-size: 12px; color: var(--ds-slate-400); }
.me-note { margin: 0; font-size: 12px; color: var(--ds-slate-400); line-height: 1.45; }
.me-layouts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.me-layout { border: 1px solid var(--ds-slate-200); border-radius: 12px; background: var(--branco); padding: 10px 8px 8px; display: flex; flex-direction: column; align-items: center; gap: 6px; cursor: pointer; color: var(--ds-slate-500); transition: border-color 150ms ease, background 150ms ease; }
.me-layout:hover { background: var(--ds-slate-50); }
.me-layout.is-on { border-color: var(--azul-principal); background: var(--ds-brand-50); color: var(--ds-brand-700); box-shadow: 0 0 0 3px var(--ds-indigo-50); }
.me-layout-art { width: 44px; height: 44px; display: grid; gap: 3px; }
.me-layout-art span { background: var(--ds-slate-300); border-radius: 3px; }
.me-layout.is-on .me-layout-art span { background: var(--ds-brand-400); }
.me-layout small { font-size: 11px; font-weight: 500; }
.me-seg { display: grid; grid-template-columns: repeat(3, 1fr); padding: 3px; border-radius: 12px; background: var(--ds-slate-100); gap: 3px; }
.me-seg button { border: none; border-radius: 9px; background: transparent; padding: 7px 4px; display: flex; flex-direction: column; align-items: center; gap: 1px; cursor: pointer; color: var(--ds-slate-600); }
.me-seg button strong { font-size: 13px; font-weight: 600; }
.me-seg button small { font-size: 11px; color: var(--ds-slate-400); }
.me-seg button.is-on { background: var(--branco); color: var(--ds-slate-900); box-shadow: 0 1px 3px rgba(15, 23, 42, 0.12); }
.me-sources { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.me-source { position: relative; aspect-ratio: 1; padding: 0; border: 2px solid transparent; border-radius: 10px; overflow: hidden; background: var(--ds-slate-100); cursor: pointer; }
.me-source img { width: 100%; height: 100%; object-fit: cover; display: block; pointer-events: none; }
.me-source:hover { border-color: var(--ds-brand-200); }
.me-source.is-used { border-color: var(--azul-principal); }
.me-source-num { position: absolute; top: 4px; left: 4px; width: 20px; height: 20px; border-radius: 999px; background: var(--azul-principal); color: var(--branco); font-size: 11px; font-weight: 700; display: flex; align-items: center; justify-content: center; }
.me-source.is-device { border: 1.5px dashed var(--ds-slate-300); background: var(--branco); color: var(--ds-slate-500); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; font-size: 11px; font-weight: 500; line-height: 1.15; text-align: center; padding: 4px; }
.me-source.is-device:hover { background: var(--ds-slate-100); }
.me-adjust { padding: 12px; border: 1px solid var(--ds-border-subtle); border-radius: 12px; background: var(--ds-slate-50); }
.me-zoom { display: flex; align-items: center; gap: 8px; }
.me-zoom input { flex: 1; accent-color: var(--azul-principal); }
.me-icon-btn { width: 32px; height: 32px; border: 1px solid var(--ds-slate-200); border-radius: 8px; background: var(--branco); color: var(--ds-slate-700); display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; }
.me-icon-btn:disabled { opacity: 0.4; cursor: default; }
.me-actions { display: flex; align-items: center; gap: 6px; }
.me-mini { height: 30px; padding: 0 10px; border: 1px solid var(--ds-slate-200); border-radius: 8px; background: var(--branco); color: var(--ds-slate-700); font-size: 12px; font-weight: 500; display: flex; align-items: center; gap: 5px; cursor: pointer; }
.me-mini.is-icon { width: 30px; padding: 0; justify-content: center; }
.me-mini:hover:not(:disabled) { background: var(--ds-slate-100); }
.me-mini:disabled { opacity: 0.4; cursor: default; }
.me-mini.is-danger { color: var(--ds-red-700); }
.me-mini.is-danger:hover { background: var(--ds-red-50); }
.me-spacer { flex: 1; }
.me-toggles { gap: 4px; }
.me-toggles .me-label { margin-bottom: 6px; }
.me-switch-row { display: flex; align-items: center; gap: 10px; padding: 8px 0; border: none; background: none; cursor: pointer; text-align: left; font-size: 13px; color: var(--ds-slate-700); }
.me-switch { width: 36px; height: 20px; border-radius: 999px; flex-shrink: 0; position: relative; background: var(--ds-slate-300); transition: background 150ms ease; }
.me-switch span { position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 999px; background: var(--branco); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2); transition: left 150ms ease; }
.me-switch.is-on { background: var(--azul-principal); }
.me-switch.is-on span { left: 18px; }

.me-foot { min-height: 72px; flex-shrink: 0; display: flex; align-items: center; gap: 10px; padding: 0 20px 0 24px; border-top: 1px solid var(--ds-border-subtle); box-sizing: border-box; }
.me-summary { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--ds-slate-500); min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.me-summary svg { color: var(--ds-slate-400); flex-shrink: 0; }
.me-summary.is-warn { color: var(--ds-amber-800); }
.me-discard { color: var(--ds-red-900); font-size: 14px; }
.me-discard strong { font-weight: 600; }
.me-btn { height: 42px; padding: 0 16px; border-radius: 10px; font-size: 14px; display: flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer; white-space: nowrap; flex-shrink: 0; }
.me-btn:disabled { opacity: 0.5; cursor: default; }
.me-btn-outline { border: 1px solid var(--ds-slate-200); background: var(--branco); color: var(--ds-slate-700); font-weight: 500; }
.me-btn-outline:hover:not(:disabled) { background: var(--ds-slate-100); }
.me-btn-primary { padding: 0 18px; border: none; background: linear-gradient(180deg, var(--azul-escuro), var(--azul-principal)); color: var(--branco); font-weight: 600; }
.me-btn-danger { border: none; background: var(--ds-red-600); color: var(--branco); font-weight: 600; }
.me-spin { animation: me-spin 1s linear infinite; }
@keyframes me-spin { to { transform: rotate(360deg); } }

.me-fade-enter-active, .me-fade-leave-active { transition: opacity 200ms ease; }
.me-fade-enter-from, .me-fade-leave-to { opacity: 0; }

@media (max-width: 1080px) {
  .me-layer { padding: 16px; }
  .me-panel { width: 340px; }
  .me-stage { padding: 20px 24px 10px; }
}
@media (max-width: 768px) {
  .me-layer { padding: 0; }
  .me { border-radius: 0; animation: none; }
  .me-head { height: 56px; padding: 0 16px 0 4px; gap: 4px; }
  .me-head-icon, .me-head-text span { display: none; }
  .me-head-text strong { font-size: 16px; }
  .me-close { order: -1; width: 44px; height: 44px; color: var(--ds-slate-700); }
  .me-body { flex-direction: column; }
  /* Prévia ocupa o espaço que sobra; o painel em abas fica embaixo. */
  .me-left { flex: 1 1 auto; min-height: 0; }
  .me-stage { padding: 12px 12px 4px; }
  .me-hint { padding: 0 12px 8px; font-size: 11px; }
  .me-panel { flex: 0 0 auto; width: auto; max-height: 44%; border-left: none; border-top: 1px solid var(--ds-border-subtle); overflow-y: auto; padding: 0 16px 14px; gap: 12px; }
  .me-tabs { position: sticky; top: 0; z-index: 1; display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; margin: 0 -16px; padding: 8px 12px; background: var(--branco); border-bottom: 1px solid var(--ds-border-subtle); }
  .me-tabs button { height: 36px; border: none; border-radius: 10px; background: transparent; color: var(--ds-slate-600); font-size: 13px; font-weight: 500; cursor: pointer; }
  .me-tabs button.is-on { background: var(--ds-indigo-50); color: var(--ds-brand-700); font-weight: 600; }
  .me-layouts { grid-template-columns: repeat(6, 1fr); gap: 6px; }
  .me-layout { padding: 8px 4px 6px; }
  .me-layout-art { width: 32px; height: 32px; }
  .me-adjust { padding: 10px 0 0; border: none; background: none; }
  .me-zoom input { height: 32px; }
  .me-sources { grid-template-columns: repeat(5, 1fr); }
  .me-switch-row { padding: 10px 0; }
  .me-foot { padding: 10px 12px calc(10px + env(safe-area-inset-bottom)); flex-wrap: wrap; }
  .me-summary { display: none; }
  .me-discard { flex-basis: 100%; font-size: 13px; }
  .me-foot .me-spacer { display: none; }
  .me-btn { flex: 1; }
  .me-btn.is-grow { flex: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .me, .me-spin { animation: none; }
}
</style>
