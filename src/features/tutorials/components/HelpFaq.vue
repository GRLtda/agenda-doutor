<script setup>
import { computed, ref } from 'vue'
import { ChevronDown, Search } from 'lucide-vue-next'
import FormInput from '@/components/global/FormInput.vue'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import illustration from '@/assets/illustrations/tutorials-empty.svg?raw'
import { normalizeSearch } from '../catalog'

const query = ref('')
const faqs = [
  {
    title: 'Gerenciamento de pacientes',
    questions: [
      [
        'Como faço para cadastrar um novo paciente?',
        'Para cadastrar um novo paciente, vá para a seção "Pacientes" no menu lateral e clique no botão "Adicionar Paciente". Preencha os dados necessários e salve.',
      ],
      [
        'É possível editar as informações de um paciente?',
        'Sim. Acesse a lista de pacientes, clique no paciente desejado para abrir seu perfil e, em seguida, clique no botão "Editar Paciente".',
      ],
    ],
  },
  {
    title: 'Agenda e atendimentos',
    questions: [
      [
        'Como marcar um novo atendimento?',
        'Você pode marcar um novo atendimento diretamente da tela de "Calendário" ou da tela de "Atendimentos", clicando no botão de agendar. Preencha os detalhes do atendimento e salve.',
      ],
      [
        'Como funcionam os lembretes automáticos de consulta?',
        'Os lembretes são enviados pelo WhatsApp conforme as mensagens automáticas e os horários configurados pela sua clínica. Confira a configuração antes de ativar os envios.',
      ],
      [
        'Onde registro as informações do atendimento (prontuário)?',
        'Na tela de "Atendimentos", encontre o agendamento e inicie o atendimento. No prontuário, registre as informações clínicas, procedimentos e anexos.',
      ],
    ],
  },
  {
    title: 'Configurações da clínica',
    questions: [
      [
        'Como altero o horário de funcionamento da clínica?',
        'Abra as configurações da clínica e selecione "Horário de Funcionamento". Ajuste os dias e horários em que a clínica está aberta e salve as alterações.',
      ],
    ],
  },
]
const filtered = computed(() =>
  faqs
    .map((category) => ({
      ...category,
      questions: category.questions.filter((item) =>
        normalizeSearch(item.join(' ')).includes(normalizeSearch(query.value)),
      ),
    }))
    .filter((category) => category.questions.length),
)
</script>

<template>
  <section class="help-faq" aria-label="Perguntas frequentes">
    <div class="faq-search">
      <FormInput
        v-model="query"
        :icon="Search"
        placeholder="Buscar nas perguntas..."
        :input-attrs="{ 'aria-label': 'Buscar nas perguntas frequentes', type: 'search' }"
      />
    </div>
    <AppEmptyState
      v-if="!filtered.length"
      title="Não encontramos essa resposta"
      text="Tente outra palavra ou fale com o suporte."
      ><template #illustration
        ><div class="faq-illustration" aria-hidden="true" v-html="illustration" /></template
    ></AppEmptyState>
    <section v-for="category in filtered" :key="category.title" class="faq-category">
      <h2>{{ category.title }}</h2>
      <details v-for="item in category.questions" :key="item[0]">
        <summary>
          <span>{{ item[0] }}</span
          ><ChevronDown :size="17" aria-hidden="true" />
        </summary>
        <p>{{ item[1] }}</p>
      </details>
    </section>
  </section>
</template>

<style scoped>
.help-faq {
  margin-top: 28px;
  max-width: 960px;
}
.faq-search {
  max-width: 380px;
  margin-bottom: 24px;
}
.faq-category {
  margin-bottom: 28px;
}
h2 {
  margin: 0 0 16px;
  font-size: 1.0625rem;
  font-weight: 600;
  color: var(--ds-text);
}
details {
  background: var(--ds-surface);
  border-bottom: 1px solid var(--ds-border);
}
summary {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  padding: 20px 0;
  cursor: pointer;
  list-style: none;
  color: var(--ds-text-secondary);
  font-size: 0.9375rem;
  line-height: 1.6;
}
summary::-webkit-details-marker {
  display: none;
}
summary svg {
  flex-shrink: 0;
  transition: transform 200ms;
}
details[open] summary svg {
  transform: rotate(180deg);
}
details p {
  font-size: 0.875rem;
  color: var(--ds-text-muted);
  line-height: 1.8;
  margin: 0;
  padding: 0 32px 20px 0;
}
.faq-illustration {
  width: 180px;
  max-width: 100%;
  margin: auto;
}
.faq-illustration :deep(svg) {
  width: 100%;
  height: auto;
}
.help-faq :deep(.empty-state-title) {
  color: var(--ds-text);
}
.help-faq :deep(.empty-state-text) {
  color: var(--ds-text-muted);
}
summary:focus-visible {
  outline: 2px solid var(--ds-border-focus);
  outline-offset: 3px;
}
@media (prefers-reduced-motion: reduce) {
  summary svg {
    transition: none;
  }
}
</style>
