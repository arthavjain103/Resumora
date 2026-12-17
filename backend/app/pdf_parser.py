"""PDF text + embedded-link extraction with PyMuPDF.

PyMuPDF (`fitz`) is a heavy native library, so it is imported inside
parse_pdf() rather than at module import time: the app boots fast, /api/health
answers even if the native lib misbehaves, and the cost lands only on
requests that actually parse a file. Callers should run this in a thread
(asyncio.to_thread) — parsing is CPU-bound.
"""

import logging
from dataclasses import dataclass, field

from app import errors

logger = logging.getLogger(__name__)


@dataclass
class ParsedPdf:
    text: str
    links: list[str] = field(default_factory=list)  # URIs from link annotations


def parse_pdf(data: bytes) -> ParsedPdf:
    """Extract text and embedded hyperlink URIs from PDF bytes."""
    try:
        import pymupdf as fitz  # modern name (PyMuPDF >= 1.24)
    except ImportError:  # pragma: no cover - older installs expose `fitz`
        import fitz

    try:
        doc = fitz.open(stream=data, filetype="pdf")
    except Exception:
        logger.exception("PyMuPDF could not open the uploaded file")
        raise errors.corrupted_pdf() from None

    try:
        if doc.needs_pass:
            raise errors.password_protected()

        text_parts: list[str] = []
        links: list[str] = []
        seen: set[str] = set()
        for page in doc:
            text_parts.append(page.get_text("text"))
            for link in page.get_links():
                uri = link.get("uri")
                if uri and uri not in seen:
                    seen.add(uri)
                    links.append(uri)
        text = "\n".join(text_parts)
    except errors.ApiError:
        raise
    except Exception:
        logger.exception("PyMuPDF failed while reading pages")
        raise errors.corrupted_pdf() from None
    finally:
        doc.close()

    if not text.strip():
        # A scanned/photographed resume has pages but no text layer.
        raise errors.scanned_pdf()

    return ParsedPdf(text=text, links=links)
