// Texto das anotações: guardado em markdown, mostrado como HTML limpo. A lista usa só a primeira linha.
import { Marked } from 'marked'
import { sanitizeRecordHtml } from './recordHtml'

const marked = new Marked()

export const noteHtml = content => sanitizeRecordHtml(marked.parse(content || ''))

export function noteTitle(content, max = 64) {
  const element = document.createElement('div')
  element.innerHTML = noteHtml(content).replace(/<(br|\/(p|h[1-6]|li|blockquote|pre|tr))>/g, '$&\n')
  const line = element.textContent.split('\n').map(text => text.trim()).find(Boolean) || 'Anotação'
  return line.length > max ? `${line.slice(0, max).trimEnd()}…` : line
}
