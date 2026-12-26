// Ícone animado para os botões do StepDrawer (`finish-icon`) e do StepDrawerAction (`icon`), que recebem um componente.
// Documentação: docs/sidebar-etapas.md
import { h } from 'vue'
import AnimatedIcon from './AnimatedIcon.vue'

const made = {}
export const stepIcon = name => (made[name] ||= ({ size }) => h(AnimatedIcon, { name, size }))
