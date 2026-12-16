const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')

// `zlib.crc32` no existe en las primeras versiones de Node 22.
const table = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n >>> 0
})
const crc32 = data => {
  let crc = 0xffffffff
  for (const byte of data) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

const dosDateTime = date => [
  (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
  ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
]

/** Rutas de los archivos de `dir`, relativas y con `/`, como van dentro del zip. */
function listFiles(dir, prefix = '') {
  return fs.readdirSync(path.join(dir, prefix), { withFileTypes: true }).flatMap(entry => {
    const name = prefix ? `${prefix}/${entry.name}` : entry.name
    return entry.isDirectory() ? listFiles(dir, name) : [name]
  }).sort()
}

/** Comprime el contenido de `dir` (sin la carpeta) en `file`. Devuelve cuántos archivos lleva y su tamaño. */
function zipDirectory(dir, file) {
  const names = listFiles(dir)
  if (names.length > 0xffff) throw new Error(`Demasiados archivos para un zip: ${names.length}`)
  const [time, date] = dosDateTime(new Date())
  const parts = []
  const directory = []
  let offset = 0
  for (const name of names) {
    const data = fs.readFileSync(path.join(dir, name))
    const compressed = zlib.deflateRawSync(data, { level: 9 })
    const nameBuffer = Buffer.from(name, 'utf-8')
    // Lo común a la cabecera local y a la del directorio: versión, marca UTF-8, deflate, fecha, CRC y tamaños.
    const common = Buffer.alloc(26)
    common.writeUInt16LE(20, 0)
    common.writeUInt16LE(0x0800, 2)
    common.writeUInt16LE(8, 4)
    common.writeUInt16LE(time, 6)
    common.writeUInt16LE(date, 8)
    common.writeUInt32LE(crc32(data), 10)
    common.writeUInt32LE(compressed.length, 14)
    common.writeUInt32LE(data.length, 18)
    common.writeUInt16LE(nameBuffer.length, 22)

    const local = Buffer.alloc(4)
    local.writeUInt32LE(0x04034b50)
    parts.push(local, common, nameBuffer, compressed)

    const central = Buffer.alloc(6)
    central.writeUInt32LE(0x02014b50)
    central.writeUInt16LE(20, 4)
    const tail = Buffer.alloc(14)
    tail.writeUInt32LE(offset, 10)
    directory.push(central, common, tail, nameBuffer)

    offset += 30 + nameBuffer.length + compressed.length
  }
  const directoryBuffer = Buffer.concat(directory)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(names.length, 8)
  end.writeUInt16LE(names.length, 10)
  end.writeUInt32LE(directoryBuffer.length, 12)
  end.writeUInt32LE(offset, 16)
  const zip = Buffer.concat([...parts, directoryBuffer, end])
  fs.writeFileSync(file, zip)
  return { files: names.length, bytes: zip.length }
}

module.exports = { zipDirectory }
