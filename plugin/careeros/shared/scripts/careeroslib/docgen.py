"""Deterministic Word and PDF writers for a plain, single-column resume.

Standard library only. Input is a list of blocks: ("h1"|"h2"|"p"|"bullet"|"meta", text).
No tables, columns, text boxes or icons, so parsers read the text in order.
"""
from __future__ import annotations

import textwrap
import zipfile
from xml.sax.saxutils import escape

STYLE = {"h1": (18, True), "h2": (12, True), "p": (10.5, False), "bullet": (10.5, False), "meta": (10.5, False),
         "role": (10.5, True)}


# ---------------------------------------------------------------- Word (.docx)
def write_docx(blocks: list[tuple[str, str]], path: str) -> None:
    paras = []
    for kind, text in blocks:
        size, bold = STYLE.get(kind, STYLE["p"])
        rpr = f'<w:rPr>{"<w:b/>" if bold else ""}<w:sz w:val="{int(size * 2)}"/></w:rPr>'
        ppr = '<w:pPr><w:spacing w:after="60"/>' + ('<w:ind w:left="360" w:hanging="200"/>' if kind == "bullet" else "") + "</w:pPr>"
        body = ("• " if kind == "bullet" else "") + text
        paras.append(f'<w:p>{ppr}<w:r>{rpr}<w:t xml:space="preserve">{escape(body)}</w:t></w:r></w:p>')
    document = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
                + "".join(paras) +
                '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" '
                'w:left="1080" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>')
    content_types = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                     '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                     '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                     '<Default Extension="xml" ContentType="application/xml"/>'
                     '<Override PartName="/word/document.xml" '
                     'ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
                     '</Types>')
    rels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
            'Target="word/document.xml"/></Relationships>')
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", content_types)
        z.writestr("_rels/.rels", rels)
        z.writestr("word/document.xml", document)


# ---------------------------------------------------------------- PDF
def _pdf_text(s: str) -> bytes:
    raw = s.encode("cp1252", errors="replace")
    return raw.replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")


def write_pdf(blocks: list[tuple[str, str]], path: str) -> None:
    width, height, margin = 612, 792, 54
    pages, lines, y = [], [], height - margin

    def emit(font, size, x, text):
        nonlocal y, lines
        if y < margin + size:
            pages.append(lines)
            lines, y = [], height - margin
        lines.append(b"BT /%s %g Tf %g %g Td (%s) Tj ET" % (font.encode(), size, x, y, _pdf_text(text)))
        y -= size * 1.35

    for kind, text in blocks:
        size, bold = STYLE.get(kind, STYLE["p"])
        font = "F2" if bold else "F1"
        indent = margin + (14 if kind == "bullet" else 0)
        chars = int((width - indent - margin) / (size * 0.5))
        wrapped = textwrap.wrap(text, chars) or [""]
        for i, part in enumerate(wrapped):
            if kind == "bullet" and i == 0:
                part = "- " + part
            elif kind == "bullet":
                part = "  " + part
            emit(font, size, indent, part)
        if kind in ("h1", "h2"):
            y -= 2
    pages.append(lines)

    objs: list[bytes] = []
    def add(obj: bytes) -> int:
        objs.append(obj)
        return len(objs)

    f1 = add(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
    f2 = add(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>")
    pages_id = len(objs) + 1 + 2 * len(pages)
    kids = []
    for pl in pages:
        stream = b"\n".join(pl)
        c = add(b"<< /Length %d >>\nstream\n%s\nendstream" % (len(stream), stream))
        p = add(b"<< /Type /Page /Parent %d 0 R /MediaBox [0 0 %d %d] /Contents %d 0 R "
                b"/Resources << /Font << /F1 %d 0 R /F2 %d 0 R >> >> >>" % (pages_id, width, height, c, f1, f2))
        kids.append(p)
    assert add(b"<< /Type /Pages /Kids [%s] /Count %d >>" % (b" ".join(b"%d 0 R" % k for k in kids), len(kids))) == pages_id
    catalog = add(b"<< /Type /Catalog /Pages %d 0 R >>" % pages_id)
    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = []
    for i, o in enumerate(objs, 1):
        offsets.append(len(out))
        out += b"%d 0 obj\n%s\nendobj\n" % (i, o)
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1)
    for off in offsets:
        out += b"%010d 00000 n \n" % off
    out += b"trailer\n<< /Size %d /Root %d 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, catalog, xref)
    with open(path, "wb") as f:
        f.write(bytes(out))
