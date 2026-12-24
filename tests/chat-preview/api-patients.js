// O resto da API vem do arquivo real só para as telas carregarem: sem servidor na prévia, essas chamadas falham sem sair do PC.
export * from '../../src/api/patients.js'
const wait = v => new Promise(r => setTimeout(() => r(v), 300))
const all = [
  { _id: 'p1', name: 'Maria Souza', phone: '11912345678' },
  { _id: 'p2', name: 'Mariana Alves', phone: '11988887777' },
  { _id: 'p3', name: 'Marcos Pereira', phone: '' },
]
export const searchPatients = q => wait({ data: { data: all.filter(p => p.name.toLowerCase().includes(String(q).toLowerCase())) } })
export const getAllPatients = () => wait({ data: all })
