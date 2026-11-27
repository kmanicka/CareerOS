import { loadDocx } from '../libs'
import type { ResumePage } from './resumeModel'

const FONT = 'Georgia'
const MARGIN = 1080 // 0.75 inch, in twentieths of a point
const BULLETS = 'bullets'

/**
 * Word: Letter, one column, real heading paragraphs, a real bullet list for experience lines, one serif font.
 * No tables, text boxes, columns, images, headers or footers: applicant systems misread them.
 */
export async function toDocx(page: ResumePage): Promise<Blob> {
  const { AlignmentType, Document, HeadingLevel, LevelFormat, Packer, Paragraph, TextRun } = await loadDocx()
  const clean = (s: string) => s.replace(/\s+/g, ' ').trim()
  const para = (text: string, after = 80) => new Paragraph({ spacing: { after }, children: [new TextRun(clean(text))] })

  const children: InstanceType<typeof Paragraph>[] = [
    new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(clean(page.name))] })
  ]
  if (page.contact) children.push(para(page.contact, 160))
  for (const s of page.sections) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(s.title)] }))
    for (const g of s.groups) {
      if (g.heading)
        children.push(new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(clean(g.heading))] }))
      if (s.style === 'inline') {
        if (g.lines.length > 0) children.push(para(g.lines.join(', ')))
      } else if (s.style === 'bullets') {
        for (const l of g.lines)
          children.push(
            new Paragraph({
              numbering: { reference: BULLETS, level: 0 },
              spacing: { after: 40 },
              children: [new TextRun(clean(l))]
            })
          )
      } else {
        for (const l of g.lines) children.push(para(l))
      }
    }
  }

  const heading = (id: string, name: string, size: number, before: number, after: number) => ({
    id,
    name,
    basedOn: 'Normal',
    next: 'Normal',
    quickFormat: true,
    run: { font: FONT, size, bold: true, color: '000000' },
    paragraph: { spacing: { before, after }, keepNext: true }
  })
  const doc = new Document({
    title: `${clean(page.name)} resume`,
    creator: clean(page.name) || 'Resume',
    styles: {
      default: { document: { run: { font: FONT, size: 21 } } },
      paragraphStyles: [
        heading('Heading1', 'Heading 1', 34, 0, 60),
        heading('Heading2', 'Heading 2', 24, 220, 80),
        heading('Heading3', 'Heading 3', 21, 120, 40)
      ]
    },
    numbering: {
      config: [
        {
          reference: BULLETS,
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: '•',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 360, hanging: 260 } } }
            }
          ]
        }
      ]
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 12240, height: 15840 },
            margin: { top: MARGIN, right: MARGIN, bottom: MARGIN, left: MARGIN }
          }
        },
        children
      }
    ]
  })
  return Packer.toBlob(doc)
}
