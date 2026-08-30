const REQUEST_TIMEOUT_MS = 10_000
const MAX_RESPONSE_BYTES = 20 * 1024 * 1024

async function loadImageFromUrl(url: string): Promise<Buffer> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { 'User-Agent': 'curl/8.4.0' }
    })
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`)
    const contentLength = response.headers.get('content-length')
    if (contentLength && parseInt(contentLength) > MAX_RESPONSE_BYTES) {
      throw new Error(`Response exceeded ${MAX_RESPONSE_BYTES} bytes for ${url}`)
    }
    const buffer = await response.arrayBuffer()
    return Buffer.from(buffer)
  } finally {
    clearTimeout(timeout)
  }
}

export default loadImageFromUrl
