<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'

const props = defineProps({
  question: { type: Object, required: true },
  modelValue: { type: [String, Number, Boolean, Array, null], default: null },
  qId: { type: String, required: true },
  disabled: { type: Boolean, default: false },
  invalid: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])

// Helper para v-model local, especialmente para radio/checkbox
const localValue = computed({
  get() {
    return props.modelValue
  },
  set(value) {
    emit('update:modelValue', value)
  },
})

// Sim/Não grava true/false; "Não sei" grava o próprio texto (é o que o PDF mostra).
const yesNoOptions = computed(() => {
  if (!['yes_no', 'yes_no_dontknow'].includes(props.question.questionType)) return []
  const options = [{ id: 'sim', value: true, label: 'Sim' }, { id: 'nao', value: false, label: 'Não' }]
  return props.question.questionType === 'yes_no' ? options : [...options, { id: 'nao-sei', value: 'Não sei', label: 'Não sei' }]
})

// Texto longo cresce sozinho com o conteúdo (a pessoa nunca redimensiona o campo).
const textareaRef = ref(null)
function autoGrowTextarea() {
  const el = textareaRef.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight}px`
}
onMounted(autoGrowTextarea)
watch(() => props.modelValue, () => nextTick(autoGrowTextarea))

// Handler específico para checkboxes (multiple_choice)
function handleCheckboxChange(e, option) {
  const checked = e.target.checked
  const current = Array.isArray(props.modelValue) ? props.modelValue : []
  const withoutOption = current.filter((item) => item !== option)
  emit('update:modelValue', checked ? [...withoutOption, option] : withoutOption)
}
</script>

<template>
  <div v-if="question.questionType === 'text'">
    <input
      type="text"
      v-model="localValue"
      class="form-input"
      :class="{ 'is-invalid': invalid }"
      :id="'q-' + qId"
      :disabled="disabled"
      :aria-labelledby="'qt-' + qId"
      :aria-invalid="invalid || undefined"
      :aria-describedby="invalid ? 'qe-' + qId : undefined"
    />
  </div>

  <textarea
    v-if="question.questionType === 'long_text'"
    ref="textareaRef"
    v-model="localValue"
    class="form-textarea"
    :class="{ 'is-invalid': invalid }"
    :id="'q-' + qId"
    :disabled="disabled"
    :aria-labelledby="'qt-' + qId"
    :aria-invalid="invalid || undefined"
    :aria-describedby="invalid ? 'qe-' + qId : undefined"
  ></textarea>

  <div v-if="yesNoOptions.length" class="choice-group is-pair" role="radiogroup" :aria-labelledby="'qt-' + qId">
    <div v-for="option in yesNoOptions" :key="option.id" class="choice-item">
      <input
        type="radio"
        :id="'q-' + qId + '-' + option.id"
        :name="'q-' + qId"
        :value="option.value"
        v-model="localValue"
        :disabled="disabled"
      />
      <label :for="'q-' + qId + '-' + option.id">{{ option.label }}</label>
    </div>
  </div>

  <div v-if="question.questionType === 'single_choice'" class="choice-group" role="radiogroup" :aria-labelledby="'qt-' + qId">
    <div v-for="option in question.options" :key="option" class="choice-item">
      <input
        type="radio"
        :id="'q-' + qId + '-' + option"
        :name="'q-' + qId"
        :value="option"
        v-model="localValue"
        :disabled="disabled"
      />
      <label :for="'q-' + qId + '-' + option">{{ option }}</label>
    </div>
  </div>

  <div v-if="question.questionType === 'multiple_choice'" class="choice-group is-grid" role="group" :aria-labelledby="'qt-' + qId">
    <div v-for="option in question.options" :key="option" class="choice-item">
      <input
        type="checkbox"
        :id="'q-' + qId + '-' + option"
        :value="option"
        :checked="Array.isArray(modelValue) && modelValue.includes(option)"
        @change="(e) => handleCheckboxChange(e, option)"
        :disabled="disabled"
      />
      <label :for="'q-' + qId + '-' + option">{{ option }}</label>
    </div>
  </div>
</template>

<style scoped>
.form-input,
.form-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 0.75rem 0.875rem;
  border: 1px solid var(--ds-border-control);
  border-radius: var(--ds-radius-control);
  background: var(--ds-control-bg);
  color: var(--ds-text);
  font: inherit;
  font-size: 1rem; /* 16px: o iPhone não dá zoom ao focar */
  line-height: 1.5;
  transition: border-color 0.2s, box-shadow 0.2s;
}
.form-input { min-height: var(--ds-control-height-lg); }
.form-input:hover:not(:disabled),
.form-textarea:hover:not(:disabled) { border-color: var(--ds-border-control-hover); }
.form-input:focus,
.form-textarea:focus {
  outline: none;
  border-color: var(--ds-border-focus);
  box-shadow: var(--ds-ring);
}
.form-input.is-invalid,
.form-textarea.is-invalid {
  border-color: var(--ds-border-danger);
  box-shadow: var(--ds-ring-danger);
}
.form-textarea { min-height: 96px; resize: none; overflow: hidden; }
.form-input:disabled,
.form-textarea:disabled { background: var(--ds-surface-subtle); color: var(--ds-text-muted); cursor: default; }

.choice-group { display: flex; flex-direction: column; gap: 10px; }
.choice-group.is-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.choice-group.is-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
.choice-item { min-width: 0; }
.choice-item input[type='radio'],
.choice-item input[type='checkbox'] {
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
  pointer-events: none;
}
.choice-item label {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: var(--ds-control-height-lg);
  box-sizing: border-box;
  height: 100%;
  padding: 10px 16px;
  font-size: 0.9375rem;
  line-height: 1.4;
  color: var(--ds-text);
  text-align: left;
  overflow-wrap: anywhere;
  background: var(--ds-surface);
  border: 1px solid var(--ds-border-control);
  border-radius: var(--ds-radius-control);
  cursor: pointer;
  transition: border-color 0.15s, background-color 0.15s;
}
.choice-item label:hover:not(:has(input:disabled)) { border-color: var(--ds-border-control-hover); background: var(--ds-surface-subtle); }
.choice-item input:focus-visible + label { box-shadow: var(--ds-ring); border-color: var(--ds-border-focus); }
.choice-item input:disabled + label,
.choice-item input:disabled + label:hover { cursor: default; background: var(--ds-surface-subtle); color: var(--ds-text-muted); border-color: var(--ds-border); }
.choice-item label::before {
  content: '';
  width: 18px;
  height: 18px;
  flex: none;
  border: 2px solid var(--ds-slate-300);
  background: var(--ds-surface);
  transition: border-color 0.15s, background-color 0.15s, box-shadow 0.15s;
}
.choice-item input[type='radio'] + label::before { border-radius: 50%; }
.choice-item input[type='checkbox'] + label::before { border-radius: 5px; }
.choice-item input:checked + label { border-color: var(--azul-principal); background: var(--ds-blue-50); font-weight: 500; }
.choice-item input:checked + label::before {
  background: var(--azul-principal);
  border-color: var(--azul-principal);
  box-shadow: inset 0 0 0 3px var(--ds-surface);
}
.choice-item input[type='checkbox']:checked + label::before { box-shadow: none; }

@media (max-width: 380px) {
  .choice-group.is-pair { grid-template-columns: minmax(0, 1fr); }
}
</style>
