// Generates fixtures/jordan/resume.docx, resume.pdf and scanned.pdf from resume.txt.
// Run with `npm run fixtures`. Output is deterministic so regenerating changes nothing.
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'
import JSZip from 'jszip'
import { Document, Packer, Paragraph, TextRun } from 'docx'
import { PDFDocument, StandardFonts } from 'pdf-lib'

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'jordan')
const fixed = new Date('2026-11-26T00:00:00Z')
const lines = readFileSync(join(dir, 'resume.txt'), 'utf8').replace(/\r/g, '').split('\n')

// docx: one paragraph per line (blank lines stay as empty paragraphs)
const doc = new Document({
  creator: 'CareerOS fixtures',
  sections: [{ children: lines.map((l) => new Paragraph({ children: l ? [new TextRun(l)] : [] })) }]
})
// docx stamps the current time into the zip and core.xml; pin both so output is byte-stable
const loaded = await JSZip.loadAsync(await Packer.toBuffer(doc))
const pinned = new JSZip()
for (const name of Object.keys(loaded.files).sort()) {
  if (loaded.files[name].dir) continue
  let data = await loaded.files[name].async('nodebuffer')
  if (name === 'docProps/core.xml') {
    data = Buffer.from(
      data.toString('utf8').replace(/(<dcterms:(?:created|modified)[^>]*>)[^<]*/g, '$12026-11-26T00:00:00Z')
    )
  }
  pinned.file(name, data, { date: fixed })
}
writeFileSync(join(dir, 'resume.docx'), await pinned.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }))

// pdf: Helvetica, 11pt, wrapped to the page width, as many pages as needed
async function newPdf() {
  const pdf = await PDFDocument.create()
  pdf.setCreationDate(fixed)
  pdf.setModificationDate(fixed)
  pdf.setProducer('CareerOS fixtures')
  pdf.setCreator('CareerOS fixtures')
  return pdf
}
const pdf = await newPdf()
const font = await pdf.embedFont(StandardFonts.Helvetica)
const size = 11,
  lead = 15,
  margin = 54,
  width = 612 - margin * 2
const wrapped = []
for (const l of lines) {
  if (!l) {
    wrapped.push('')
    continue
  }
  let cur = ''
  for (const w of l.split(' ')) {
    const next = cur ? cur + ' ' + w : w
    if (font.widthOfTextAtSize(next, size) > width && cur) {
      wrapped.push(cur)
      cur = w
    } else cur = next
  }
  wrapped.push(cur)
}
let page = pdf.addPage([612, 792]),
  y = 792 - margin
for (const l of wrapped) {
  if (y < margin) {
    page = pdf.addPage([612, 792])
    y = 792 - margin
  }
  if (l) page.drawText(l, { x: margin, y, size, font })
  y -= lead
}
writeFileSync(join(dir, 'resume.pdf'), await pdf.save({ useObjectStreams: false }))

// scanned.pdf: one page holding only an image (a grey PNG), no text
function crc32(buf) {
  let c,
    crc = 0xffffffff
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}
const w = 64,
  h = 80
const raw = Buffer.alloc((w + 1) * h, 0xe0)
for (let r = 0; r < h; r++) raw[r * (w + 1)] = 0 // filter byte
const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(w, 0)
ihdr.writeUInt32BE(h, 4)
ihdr[8] = 8
ihdr[9] = 0
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw)),
  chunk('IEND', Buffer.alloc(0))
])
const scan = await newPdf()
const img = await scan.embedPng(png)
scan.addPage([612, 792]).drawImage(img, { x: 0, y: 0, width: 612, height: 792 })
writeFileSync(join(dir, 'scanned.pdf'), await scan.save({ useObjectStreams: false }))
console.log('fixtures written to', dir)
