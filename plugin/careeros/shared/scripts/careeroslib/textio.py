"""Plain text from saved sources, and the normalization used to ground quotes.

Supported: .txt .md .csv .json .html/.htm .docx .pdf. A quote is grounded
when, after normalization (case, whitespace, dashes, quotes, bullets), it
occurs in the source's text.
"""
from __future__ import annotations

import html
import re
import unicodedata
import zipfile
from pathlib import Path


class UnreadableSource(Exception):
    pass


def extract_text(path: str | Path) -> str:
    p = Path(path)
    if p.is_dir():
        return "\n".join(extract_text(f) for f in sorted(p.iterdir()) if f.is_file())
    suffix = p.suffix.lower()
    if suffix in (".txt", ".md", ".csv", ".json", ".tsv"):
        return p.read_text(encoding="utf-8", errors="replace")
    if suffix in (".html", ".htm"):
        raw = p.read_text(encoding="utf-8", errors="replace")
        raw = re.sub(r"(?is)<(script|style)[^>]*>.*?</\1>", " ", raw)
        raw = re.sub(r"(?i)<br\s*/?>|</(p|div|li|h[1-6]|tr)>", "\n", raw)
        return html.unescape(re.sub(r"<[^>]+>", " ", raw))
    if suffix == ".docx":
        with zipfile.ZipFile(p) as z:
            xml = z.read("word/document.xml").decode("utf-8", errors="replace")
        xml = re.sub(r"</w:p>", "\n", xml)
        xml = re.sub(r"<w:tab/>", "\t", xml)
        return html.unescape(re.sub(r"<[^>]+>", "", xml))
    if suffix == ".pdf":
        try:
            from pypdf import PdfReader
        except ImportError as exc:  # pragma: no cover - vendored
            raise UnreadableSource("pypdf is not available to read PDF files") from exc
        reader = PdfReader(str(p))
        return "\n".join(page.extract_text() or "" for page in reader.pages)
    raise UnreadableSource(f"Cannot read text from {p.name}: unsupported type {suffix or '(none)'}")


_DASHES = dict.fromkeys(map(ord, "‐‑‒–—―−"), "-")
_QUOTES = {ord("‘"): "'", ord("’"): "'", ord("“"): '"', ord("”"): '"'}


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).translate(_DASHES).translate(_QUOTES)
    text = re.sub(r"[•●▪‣·]", " ", text)
    return re.sub(r"\s+", " ", text).strip().lower()


def grounded(quote: str, source_text: str) -> bool:
    q = normalize(quote)
    return bool(q) and q in normalize(source_text)
