/** Nome que a API deu ao arquivo ("Orçamento - Olheiras - Ana Prado.pdf"). */
export function serverFileName(response) {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(response?.headers?.['content-disposition'] || '')?.[1]
  try {
    return encoded ? decodeURIComponent(encoded) : ''
  } catch {
    return ''
  }
}

/** Baixa a resposta de um pedido com `responseType: 'blob'`. `fallback`: nome usado se a API não mandar um. */
export function saveResponse(response, fallback) {
  const url = URL.createObjectURL(response.data)
  const link = document.createElement('a')
  link.href = url
  link.download = serverFileName(response) || fallback
  document.body.appendChild(link)
  link.click()
  link.remove()
  // O Safari ainda lê o arquivo depois do clique.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
