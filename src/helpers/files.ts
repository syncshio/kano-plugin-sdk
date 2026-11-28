const sizeUnits = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB']
const decimal = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 })
const MAX_METADATA_SIZE = 16 * 1024 * 1024

export function formatFileSize(bytes: number): string {
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < sizeUnits.length - 1) {
    value /= 1024
    unit++
  }
  return `${decimal.format(value)} ${sizeUnits[unit]}`
}

async function inflate(data: Uint8Array<ArrayBuffer>): Promise<string> {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'))
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let length = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      length += value.length
      if (length > MAX_METADATA_SIZE) throw new Error('PNG 工作流元数据过大')
      chunks.push(value)
    }
  } finally {
    await reader.cancel()
  }
  const result = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) {
    result.set(chunk, offset)
    offset += chunk.length
  }
  return new TextDecoder().decode(result)
}

export async function readPngMetadata(buffer: ArrayBuffer): Promise<Record<string, string>> {
  const bytes = new Uint8Array(buffer)
  const signature = [137, 80, 78, 71, 13, 10, 26, 10]
  if (!signature.every((value, index) => bytes[index] === value)) throw new Error('无效的 PNG 文件')
  const view = new DataView(buffer)
  const decoder = new TextDecoder()
  const metadata: Record<string, string> = {}
  let ended = false
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const length = view.getUint32(offset)
    if (offset + length + 12 > bytes.length) throw new Error('PNG 数据不完整')
    const type = decoder.decode(bytes.subarray(offset + 4, offset + 8))
    const data = bytes.subarray(offset + 8, offset + 8 + length)
    offset += length + 12
    if (type === 'IEND') {
      ended = true
      break
    }
    if (!['tEXt', 'iTXt', 'zTXt'].includes(type)) continue
    const separator = data.indexOf(0)
    if (separator < 0) continue
    const key = decoder.decode(data.subarray(0, separator))
    if (
      key !== 'workflow' &&
      key !== 'prompt' &&
      key !== 'parameters' &&
      key !== 'Comment' &&
      key !== 'Description' &&
      key !== 'Software' &&
      key !== 'Source'
    )
      continue
    if (length > MAX_METADATA_SIZE) throw new Error('PNG 工作流元数据过大')
    let text = data.subarray(separator + 1)
    let compressed = false
    if (type === 'zTXt') {
      if (text[0] !== 0) throw new Error('不支持的 PNG 压缩方式')
      compressed = true
      text = text.subarray(1)
    } else if (type === 'iTXt') {
      if (text.length < 4 || text[0] > 1 || text[1] !== 0) throw new Error('无效的 PNG 文本块')
      compressed = text[0] === 1
      text = text.subarray(2)
      for (let i = 0; i < 2; i++) {
        const end = text.indexOf(0)
        if (end < 0) throw new Error('无效的 PNG 文本块')
        text = text.subarray(end + 1)
      }
    }
    metadata[key] = compressed ? await inflate(text) : decoder.decode(text)
  }
  if (!ended) throw new Error('PNG 数据不完整')
  return metadata
}
