import { readFileSync, statSync } from 'node:fs'
import path from 'node:path'

type Index = { version: 1; codes: Record<string, number[]> }

const indices = new Map<string, { stat: string; index: Index }>()
const video = /\.(mp4|mkv|avi|mov|m4v|wmv|webm|rmvb|mpg|mpeg|ts|m2ts|flv)$/i
const candidate =
  /(?<![a-z0-9])(?:FC2(?:[-_ .－–—]*PPV)?[-_ .－–—]*([0-9]{5,8})|([a-z]{2,12})[-_ .－–—]+([0-9]{3,6}))(?![a-z0-9])/gi
const noise =
  /^(IMG|DSC|DSCF|DSCN|PHOTO|ISHOT|VIDEO|VID|PIC|CLIP|SCREEN|SCREENSHOT|PXL|DJI|SNIPASTE|PIXPIN|COMFYUI|MOV|MEITU|PETAL|MVIMG|HDR|CAPTURE|COPY|AAC|HEVC|AVC|MPEG|PART|DISC)$/i

function readIndex(file: string) {
  const stat = statSync(file)
  const signature = `${stat.ino}:${stat.mtimeMs}:${stat.size}`
  const cached = indices.get(file)
  if (cached?.stat === signature) return cached.index
  const index: Index = JSON.parse(readFileSync(file, 'utf8'))
  if (index.version !== 1 || !index.codes || !Object.keys(index.codes).length) {
    throw new Error('离线番号索引无效')
  }
  indices.set(file, { stat: signature, index })
  return index
}

function contains(values: number[], value: number) {
  let left = 0
  let right = values.length - 1
  while (left <= right) {
    const mid = (left + right) >>> 1
    if (values[mid] === value) return true
    if (values[mid] < value) left = mid + 1
    else right = mid - 1
  }
  return false
}

function extract(text: string) {
  return [...text.matchAll(candidate)].filter(
    (match) => !noise.test(match[2] ?? '')
  )
}

export default function compileJavCatalog(file: string) {
  const { codes } = readIndex(file)
  return (fullPath: string, root: string) => {
    if (!video.test(fullPath)) return false
    const name = path.basename(fullPath, path.extname(fullPath))
    const named = extract(name)
    const dir = path.dirname(path.relative(root, fullPath))
    const matches = named.length ? named : extract(path.basename(dir))
    return matches.some((m) => {
      const prefix = m[1] ? 'FC2-PPV' : m[2].toUpperCase()
      return contains(codes[prefix] ?? [], Number(m[1] ?? m[3]))
    })
  }
}
