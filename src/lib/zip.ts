// ZIP ohne Fremdpaket: schreibt unkomprimiert, liest auch komprimierte Dateien (falls die Sicherung neu gepackt wurde).
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
export function crc32(b: Uint8Array): number {
  let c = 0xffffffff
  for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const LOCAL = 0x04034b50
const CENTRAL = 0x02014b50
const END = 0x06054b50
const UTF8 = 0x0800

const record = (size: number, name: Uint8Array, fill: (v: DataView) => void) => {
  const b = new Uint8Array(size + name.length)
  fill(new DataView(b.buffer))
  b.set(name, size)
  return b
}

export function zip(files: { name: string; text: string }[], at = new Date()): Blob {
  const enc = new TextEncoder()
  const time = (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1)
  const date = ((at.getFullYear() - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate()
  const out: Uint8Array<ArrayBuffer>[] = []
  const central: Uint8Array<ArrayBuffer>[] = []
  let pos = 0
  for (const f of files) {
    const name = enc.encode(f.name)
    const data = enc.encode(f.text)
    const crc = crc32(data)
    // Gemeinsamer Teil von lokalem und zentralem Eintrag ab "Version zum Entpacken"
    const common = (v: DataView, o: number) => {
      v.setUint16(o, 20, true)
      v.setUint16(o + 2, UTF8, true)
      v.setUint16(o + 6, time, true)
      v.setUint16(o + 8, date, true)
      v.setUint32(o + 10, crc, true)
      v.setUint32(o + 14, data.length, true)
      v.setUint32(o + 18, data.length, true)
      v.setUint16(o + 22, name.length, true)
    }
    const head = record(30, name, (v) => (v.setUint32(0, LOCAL, true), common(v, 4)))
    const start = pos
    central.push(record(46, name, (v) => (v.setUint32(0, CENTRAL, true), v.setUint16(4, 20, true), common(v, 6), v.setUint32(42, start, true))))
    out.push(head, data)
    pos += head.length + data.length
  }
  const size = central.reduce((a, c) => a + c.length, 0)
  const end = record(22, new Uint8Array(), (v) => {
    v.setUint32(0, END, true)
    v.setUint16(8, files.length, true)
    v.setUint16(10, files.length, true)
    v.setUint32(12, size, true)
    v.setUint32(16, pos, true)
  })
  return new Blob([...out, ...central, end], { type: 'application/zip' })
}

async function inflate(b: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const s = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(s).arrayBuffer())
}

export async function unzip(buf: ArrayBuffer): Promise<{ name: string; text: string }[]> {
  const v = new DataView(buf)
  let end = buf.byteLength - 22
  while (end >= 0 && v.getUint32(end, true) !== END) end--
  if (end < 0) throw new Error('Das ist keine ZIP-Datei')
  const out: { name: string; text: string }[] = []
  let p = v.getUint32(end + 16, true)
  for (let n = v.getUint16(end + 10, true); n > 0; n--) {
    if (v.getUint32(p, true) !== CENTRAL) throw new Error('Die ZIP-Datei ist beschädigt')
    const method = v.getUint16(p + 10, true)
    const crc = v.getUint32(p + 16, true)
    const size = v.getUint32(p + 20, true)
    const nameLen = v.getUint16(p + 28, true)
    const at = v.getUint32(p + 42, true)
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nameLen))
    p += 46 + nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true)
    if (name.endsWith('/')) continue
    const raw = new Uint8Array(buf, at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), size)
    if (method !== 0 && method !== 8) throw new Error(`${name}: unbekannte Kompression`)
    const data = method ? await inflate(raw) : raw
    if (crc32(data) !== crc) throw new Error(`${name} ist beschädigt`)
    out.push({ name, text: new TextDecoder().decode(data) })
  }
  return out
}
