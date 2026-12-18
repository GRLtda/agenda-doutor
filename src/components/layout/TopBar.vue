<script setup>
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Search, Menu, User, Settings, PanelLeftClose, PanelLeftOpen, ChevronDown, ChevronRight, UserPlus, CalendarPlus, CalendarOff, X } from 'lucide-vue-next'
import UserDropdown from '@/components/global/UserDropdown.vue'
import NotificationsDropdown from '@/components/layout/NotificationsDropdown.vue'
import SecurityAlertDot from '@/components/auth/SecurityAlertDot.vue'
import RetrospectiveShortcut from '@/features/retrospective/components/RetrospectiveShortcut.vue'
import { useAuthStore } from '@/stores/auth'
import { useLiaStore } from '@/stores/lia'

import { usePatientsStore } from '@/stores/patients'

defineProps({
  isSidebarCollapsed: {
    type: Boolean,
    default: false
  }
})

// Emite eventos para o DefaultLayout.vue
const emit = defineEmits(['toggle-sidebar', 'open-schedule-modal', 'toggle-collapse'])
const router = useRouter()
const route = useRoute()

const openSettingsModal = () => {
  router.replace({
    query: {
      ...route.query,
      settings: '1',
      tab: 'identidade',
    },
  })
}

const searchQuery = ref('')
const isSearchFocused = ref(false)

const patientsStore = usePatientsStore()
const authStore = useAuthStore()
const liaStore = useLiaStore()

const isUserDropdownOpen = ref(false)

const allShortcuts = ref([
  { name: 'Novo paciente', icon: UserPlus, path: '/pacientes/novo' },
  { name: 'Novo agendamento', icon: CalendarPlus, action: () => emit('open-schedule-modal') },
  { name: 'Novo bloqueio na agenda', icon: CalendarOff, path: '/calendario?newBlock=1' },
  { name: 'Configurações', icon: Settings, action: openSettingsModal },
])

// Estado de seleção com teclado
const selectedIndex = ref(0)
const searchInputRef = ref(null)

// Computed para filtrar atalhos
const filteredShortcuts = computed(() => {
  if (!searchQuery.value) {
    return allShortcuts.value
  }
  const query = searchQuery.value.toLowerCase()
  return allShortcuts.value.filter(s =>
    s.name.toLowerCase().includes(query)
  )
})

// Computed para pacientes recentes (mostra últimos 5 mesmo sem busca)
const recentPatients = computed(() => {
  const patients = patientsStore.patients || []
  if (!searchQuery.value) {
    return patients.slice(0, 5)
  }
  const query = searchQuery.value.toLowerCase()
  return patients.filter(p =>
    p.name?.toLowerCase().includes(query) ||
    p.phone?.includes(query) ||
    p.email?.toLowerCase().includes(query)
  ).slice(0, 5)
})

// Lista combinada para navegação
const allItems = computed(() => {
  const items = []
  filteredShortcuts.value.forEach((s, i) => items.push({ type: 'shortcut', data: s, index: i }))
  recentPatients.value.forEach((p, i) => items.push({ type: 'patient', data: p, index: filteredShortcuts.value.length + i }))
  if (liaStore.isAvailable) items.push({ type: 'lia' })
  return items
})

const showPatients = computed(() => recentPatients.value.length > 0)
const showShortcuts = computed(() => filteredShortcuts.value.length > 0)
const hasNoResults = computed(() => searchQuery.value && !showPatients.value && !showShortcuts.value && !liaStore.isAvailable)
// Reset selection quando busca muda
watch(searchQuery, () => {
  selectedIndex.value = 0
})

function executeShortcut(shortcut) {
  closeCommandPalette()
  if (shortcut.action) {
    shortcut.action()
  } else if (shortcut.path) {
    router.push(shortcut.path)
  }
}

function goToPatient(patient) {
  closeCommandPalette()
  router.push(`/pacientes/${patient._id}`)
}

function closeCommandPalette() {
  isSearchFocused.value = false
  searchQuery.value = ''
  selectedIndex.value = 0
}

function handleSearchSubmit() {
  const item = allItems.value[selectedIndex.value]
  if (item) {
    if (item.type === 'shortcut') {
      executeShortcut(item.data)
    } else if (item.type === 'lia') {
      askLia()
    } else {
      goToPatient(item.data)
    }
  }
}
function askLia() {
  if (liaStore.openWithPrompt(searchQuery.value)) closeCommandPalette()
}

function handleKeyNavigation(e) {
  if (!isSearchFocused.value) return

  if (e.key === 'ArrowDown') {
    e.preventDefault()
    selectedIndex.value = Math.min(selectedIndex.value + 1, allItems.value.length - 1)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    selectedIndex.value = Math.max(selectedIndex.value - 1, 0)
  }
}

// Keyboard shortcuts globais
function handleGlobalKeydown(e) {
  // Ctrl+K ou Cmd+K para abrir busca
  if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
    e.preventDefault()
    isSearchFocused.value = true
    nextTick(() => searchInputRef.value?.focus())
  }

  // Escape para fechar
  if (e.key === 'Escape' && isSearchFocused.value) {
    closeCommandPalette()
  }

  // Arrow navigation
  handleKeyNavigation(e)
}

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleGlobalKeydown)
})

</script>

<template>
  <header class="top-bar">
    <div class="top-bar-left">
      <button @click="$emit('toggle-sidebar')" class="hamburger-button">
        <Menu :size="24" />
      </button>
      <button @click="$emit('toggle-collapse')" class="collapse-button">
        <PanelLeftClose v-if="!isSidebarCollapsed" :size="20" />
        <PanelLeftOpen v-else :size="20" />
      </button>
    </div>

    <div class="top-bar-center">
      <!-- Simple search trigger button -->
      <button class="search-trigger" @click="isSearchFocused = true">
        <Search :size="18" class="search-icon" />
        <span class="search-placeholder">Pesquisar...</span>
      </button>
    </div>

    <!-- Command Palette Modal (full overlay) -->
    <Teleport to="body">
      <Transition name="modal">
        <div v-if="isSearchFocused" class="command-overlay" @click.self="closeCommandPalette">
          <div class="command-palette">
            <!-- Search Header inside palette -->
            <div class="palette-header">
              <Search :size="18" class="palette-search-icon" />
              <input
                ref="searchInputRef"
                type="text"
                :placeholder="liaStore.isAvailable ? 'Pesquise ou pergunte à Lia' : 'Pesquise pacientes e atalhos'"
                v-model="searchQuery"
                @keydown.enter.prevent="handleSearchSubmit"
                class="palette-search-input"
                autofocus
              />
              <button class="close-btn" @click="closeCommandPalette">
                <X :size="18" />
              </button>
            </div>

            <div class="palette-content">
              <!-- Actions Section -->
              <div v-if="showShortcuts" class="palette-section">
                <div class="section-label">Ações</div>
                <ul class="palette-list">
                  <li
                    v-for="(shortcut, idx) in filteredShortcuts"
                    :key="shortcut.name"
                    @click="executeShortcut(shortcut)"
                    class="palette-item"
                    :class="{ 'is-selected': selectedIndex === idx }"
                  >
                    <div class="item-left">
                      <component :is="shortcut.icon" :size="18" class="item-icon" />
                      <span class="item-label">{{ shortcut.name }}</span>
                    </div>
                    <ChevronRight v-if="selectedIndex === idx" :size="16" class="item-arrow" />
                  </li>
                </ul>
              </div>

              <!-- Contacts/Patients Section -->
              <div v-if="showPatients" class="palette-section">
                <div class="section-label">Contatos</div>
                <ul class="palette-list">
                  <li
                    v-for="(patient, idx) in recentPatients"
                    :key="patient._id"
                    @click="goToPatient(patient)"
                    class="palette-item contact-item"
                    :class="{ 'is-selected': selectedIndex === filteredShortcuts.length + idx }"
                  >
                    <div class="item-left">
                      <div class="contact-avatar">
                        <User :size="14" />
                      </div>
                      <span class="contact-name">{{ patient.name }}</span>
                    </div>
                  </li>
                </ul>
              </div>

              <!-- No Results -->
              <div v-if="liaStore.isAvailable" class="palette-section">
                <button type="button" class="palette-item lia-search-action" :class="{ 'is-selected': selectedIndex === allItems.length - 1 }" :disabled="liaStore.isSending" @click="askLia">
                  <span class="item-left"><Search :size="18" class="item-icon" /><span class="item-label">Buscar com a Lia</span></span>
                  <ChevronRight :size="16" class="item-arrow" />
                </button>
              </div>
              <div v-if="hasNoResults" class="no-results">
                <span>Nenhum resultado para "{{ searchQuery }}"</span>
              </div>
            </div>

            <!-- Footer Hint -->
            <div class="palette-footer">
              <span><kbd class="kbd-small">↑</kbd></span>
              <span><kbd class="kbd-small">↓</kbd></span>
              <span class="footer-text">Navegue</span>
              <span><kbd class="kbd-small">ENTER</kbd></span>
              <span class="footer-text">Abrir</span>
              <span><kbd class="kbd-small">ESC</kbd></span>
              <span class="footer-text">Fechar</span>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <div class="top-bar-right">



      <!-- Atalho da Retrospectiva (depois de "Agora não" no banner) -->
      <RetrospectiveShortcut />

      <!-- Sino de notificações (componente próprio; ver docs/notificacoes.md) -->
      <NotificationsDropdown />

      <div class="separator"></div>

      <div
        class="user-profile"
        @click="isUserDropdownOpen = !isUserDropdownOpen"
        v-click-outside="() => (isUserDropdownOpen = false)"
      >
        <UserDropdown v-if="isUserDropdownOpen" direction="down" />
        <span class="avatar-wrap">
        <div class="user-avatar">
          <img
            v-if="authStore.user?.profilePhotoUrl"
            :src="authStore.user.profilePhotoUrl"
            alt="Foto de perfil"
            class="avatar-image"
          />
          <span v-else class="avatar-initials">{{ authStore.user?.name?.charAt(0) || 'U' }}</span>
        </div>
        <SecurityAlertDot :alerts="authStore.securityAlerts" class="avatar-alert-dot" />
        </span>
        <div class="user-details">
          <span class="user-name">{{ authStore.user?.name || 'Usuário' }}</span>
          <span class="user-email">{{ authStore.user?.email || 'email@exemplo.com' }}</span>
        </div>
        <ChevronDown :size="16" class="chevron-icon" :class="{ 'is-open': isUserDropdownOpen }" />
      </div>
    </div>
  </header>
</template>

<style scoped>
.top-bar {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  height: 60px;
  padding: 0 1rem;
  background-color: var(--branco);
  gap: 1rem;
  border-top-right-radius: 1rem;
}

.top-bar-left {
  display: flex;
  justify-content: flex-start;
  min-width: 40px; /* Espaço para o menu */
}
.top-bar-center {
  display: flex;
  justify-content: flex-end; /* Alinha a busca à direita */
}
.top-bar-right {
  display: flex;
  justify-content: flex-end;
  gap: 1rem;
  align-items: center;
}

.hamburger-button {
  display: none;
  background: none;
  border: none;
  cursor: pointer;
  padding: 0.5rem;
  margin-left: -0.5rem;
  color: var(--preto);
}

.collapse-button {
  display: flex;
  align-items: center;
  justify-content: center;
  background: none;
  border: none;
  cursor: pointer;
  padding: 0.5rem;
  margin-left: -0.5rem;
  color: var(--cinza-texto);
  border-radius: 0.5rem;
  transition: all 0.2s ease;
}

.collapse-button:hover {
  background-color: var(--ds-slate-100);
  color: var(--preto);
}

/* --- Search Trigger (Fake Input) --- */
.search-trigger {
  display: flex;
  align-items: center;
  width: 100%;
  max-width: 450px;
  height: 38px;
  padding: 0 12px;
  background-color: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.6rem;
  color: var(--ds-slate-500);
  cursor: text;
  transition: all 0.2s ease;
}

.search-trigger:hover {
  background-color: var(--ds-slate-100);
  border-color: var(--ds-slate-200);
}

.search-placeholder {
  flex: 1;
  text-align: left;
  font-size: 0.875rem;
  font-weight: 500;
  margin-left: 0.75rem;
}

/* --- Command Palette Overlay --- */
.command-overlay {
  position: fixed;
  inset: 0;
  background-color: rgba(0, 0, 0, 0.2);
  backdrop-filter: blur(4px);
  z-index: 9999;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding-top: 15vh;
}

.command-palette {
  width: 100%;
  max-width: 640px;
  background-color: var(--branco);
  border: 1px solid rgba(0, 0, 0, 0.1);
  border-radius: 1rem;
  box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

/* Modal Transition */
.modal-enter-active,
.modal-leave-active {
  transition: all 0.2s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

.modal-enter-from .command-palette,
.modal-leave-to .command-palette {
  transform: scale(0.95);
  opacity: 0;
}

.modal-enter-active .command-palette,
.modal-leave-active .command-palette {
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

/* Palette Header */
.palette-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 1rem;
  border-bottom: 1px solid var(--ds-slate-100);
}

.palette-search-icon {
  color: var(--ds-slate-400);
  flex-shrink: 0;
}

.palette-search-input {
  flex: 1;
  border: none;
  outline: none;
  font-size: 0.9375rem;
  color: var(--ds-slate-800);
  background: transparent;
}

.palette-search-input::placeholder {
  color: var(--ds-slate-400);
}

.close-btn {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.5rem;
  background: white;
  color: var(--ds-slate-500);
  cursor: pointer;
  transition: all 0.15s ease;
}

.close-btn:hover {
  background: var(--ds-slate-100);
  color: var(--ds-slate-800);
}

/* Palette Content */
.palette-content {
  max-height: 400px;
  overflow-y: auto;
}
.lia-search-action { width: 100%; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.lia-search-action:disabled { opacity: .5; cursor: default; }

.palette-section {
  padding: 0.5rem;
}

.palette-section + .palette-section {
  border-top: 1px solid var(--ds-slate-100);
}

.section-label {
  padding: 0.5rem 0.75rem 0.375rem;
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--ds-slate-500);
}

.palette-list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.palette-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem;
  border-radius: 0.5rem;
  cursor: pointer;
  transition: background-color 0.1s ease;
}

.palette-item:hover {
  background-color: var(--ds-slate-50);
}

.palette-item.is-selected {
  background-color: var(--ds-slate-100);
}

.item-left {
  display: flex;
  align-items: center;
  gap: 0.875rem;
}

.item-icon {
  color: var(--ds-slate-500);
}

.palette-item.is-selected .item-icon {
  color: var(--ds-slate-800);
}

.item-label {
  font-size: 0.9375rem;
  font-weight: 400;
  color: var(--ds-slate-800);
}

.item-arrow {
  color: var(--ds-slate-400);
}

/* Contact/Patient Item */
.contact-avatar {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, var(--ds-blue-500), var(--azul-principal));
  border-radius: 50%;
  color: white;
}

.contact-name {
  font-size: 0.9375rem;
  font-weight: 400;
  color: var(--ds-slate-800);
}

/* No Results */
.no-results {
  padding: 2rem 1rem;
  text-align: center;
  font-size: 0.875rem;
  color: var(--ds-slate-400);
}

/* Palette Footer */
.palette-footer {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  background-color: var(--ds-slate-50);
  border-top: 1px solid var(--ds-slate-100);
}

.footer-text {
  font-size: 0.75rem;
  color: var(--ds-slate-500);
  margin-right: 0.75rem;
}

.kbd-small {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 0.375rem;
  font-size: 0.6875rem;
  font-weight: 500;
  font-family: inherit;
  color: var(--ds-slate-500);
  background-color: white;
  border: 1px solid var(--ds-slate-300);
  border-radius: 0.25rem;
}

/* --- Separator --- */
.separator {
  width: 1px;
  height: 20px;
  background-color: var(--ds-slate-200);
  margin: 0 0.5rem;
}

/* --- User Profile na TopBar --- */
.user-profile {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.625rem;
  padding: 0.25rem 0.5rem;
  border-radius: 0.75rem;
  cursor: pointer;
  transition: all 0.2s ease;
  margin-right: -0.5rem;
}

.user-profile:hover {
  background-color: var(--ds-slate-100);
}

.avatar-wrap {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
}
/* Centro da bolinha sobre a borda do avatar (45°); vale com foto, inicial e sidebar recolhida. */
.avatar-alert-dot {
  position: absolute;
  top: 0;
  right: 0;
  z-index: 1;
  pointer-events: none;
}

.user-avatar {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  border-radius: 50%;
  background-color: var(--ds-indigo-50);
  color: var(--azul-principal);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 0.75rem;
  border: 1px solid var(--ds-indigo-100);
  overflow: hidden;
}

.avatar-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.avatar-initials {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
}

.user-details {
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.user-name {
  font-weight: 700;
  font-size: 0.8125rem;
  color: var(--ds-slate-900);
  line-height: 1.2;
}

.user-email {
  font-size: 0.75rem;
  color: var(--ds-slate-400);
  line-height: 1.1;
  margin-top: 1px;
}

.chevron-icon {
  margin-left: 0.25rem;
  color: var(--ds-slate-400);
  transition: transform 0.2s ease;
}

.chevron-icon.is-open {
  transform: rotate(180deg);
}


/* --- Responsividade --- */
@media (max-width: 1024px) {
  .hamburger-button {
    display: block;
  }
  .collapse-button {
    display: none;
  }
  .top-bar-center {
    justify-content: center;
  }

  .separator {
    display: none;
  }
}

@media (max-width: 768px) {
  .top-bar {
    padding: 0 1rem;
    grid-template-columns: auto 1fr auto;
    gap: 0.75rem;
  }
  .search-container {
    max-width: none;
  }
  .search-input {
    height: 38px;
    font-size: 0.875rem;
    background-color: var(--ds-slate-100);
    border-color: var(--ds-slate-100);
  }
  .search-input:focus {
     background-color: var(--branco);
     border-color: var(--azul-principal);
     box-shadow: 0 0 0 2px var(--azul-principal);
  }

  /* Oculta a barra de pesquisa no mobile */
  .search-container {
    display: none;
  }

  /* Oculta o texto do botão no mobile */
  .button-text {
    display: none;
  }

  /* Oculta detalhes do usuário no mobile, mostra apenas avatar */
  .user-profile {
    display: none;
  }
}

</style>
