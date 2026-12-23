// No download a resposta é pedida como arquivo, então o erro também chega assim.
// Devolve o erro com o corpo já lido, para `apiMessage`.
export async function readBlobError(error) {
  const data = error?.response?.data
  if (!(data instanceof Blob)) return error
  try {
    return { response: { status: error.response.status, data: JSON.parse(await data.text()) } }
  } catch {
    return error
  }
}
