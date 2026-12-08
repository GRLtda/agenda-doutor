// Axios simulado só para a Galeria (rotas /gallery/patient/:id/...). ?vazio=1 devolve tudo vazio.
const empty = new URLSearchParams(window.location.search).get('vazio') === '1'
const wait = (data) => new Promise((resolve) => setTimeout(() => resolve({ data }), 250))
const svg = (color) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="${color}"/><circle cx="100" cy="80" r="34" fill="#fff" opacity=".8"/><path d="M30 200c6-48 40-60 70-60s64 12 70 60z" fill="#fff" opacity=".8"/></svg>`)}`
const colors = ['#93c5fd', '#a5b4fc', '#fcd34d', '#86efac', '#fca5a5', '#c4b5fd']
const files = empty ? [] : colors.map((color, i) => ({
  _id: `f${i}`,
  fileType: 'image',
  metadata: { originalName: `foto-${i + 1}.png`, tags: i % 2 ? ['antes'] : ['depois'] },
  createdAt: `2026-11-0${i + 1}T12:00:00Z`,
  thumbnailUrl: svg(color),
  originalUrl: svg(color),
}))
const folders = empty ? [] : [
  { _id: 'p1', name: 'Evolução', fileCount: 4 },
  { _id: 'p2', name: 'Antes e depois', fileCount: 2 },
]

const api = {
  get(url) {
    if (url.endsWith('/files')) return wait({ files, pagination: { total: files.length, page: 1, limit: 20, totalPages: 1 } })
    if (url.endsWith('/custom-folders')) return wait({ folders })
    if (url.endsWith('/folders')) return wait([])
    if (url.endsWith('/tags')) return wait({ tags: empty ? [] : ['antes', 'depois'] })
    return wait({})
  },
  post: (url, body) => wait({ folder: { _id: `p${Date.now()}`, name: body?.name, fileCount: 0 } }),
  patch: () => wait({}),
  delete: () => wait({}),
}
export default api
