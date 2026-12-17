import os
import sys
from pathlib import Path

# Make `app` importable when running pytest from anywhere.
BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

# Force offline heuristic mode for deterministic tests (no network, no key).
os.environ.pop("GROQ_API_KEY", None)

import fitz  # noqa: E402
import pytest  # noqa: E402


@pytest.fixture(scope="session")
def demo_pdf_bytes() -> bytes:
    from scripts.make_demo_pdf import TEXT, LINKS

    doc = fitz.open()
    page = doc.new_page(width=612, height=792)
    page.insert_textbox(fitz.Rect(48, 48, 564, 744), TEXT, fontsize=10.5, fontname="helv", lineheight=1.35)
    for label, uri in LINKS.items():
        for hit in page.search_for(label):
            page.insert_link({"kind": fitz.LINK_URI, "from": hit, "uri": uri})
    data = doc.tobytes()
    doc.close()
    return data


@pytest.fixture()
def blank_pdf_bytes() -> bytes:
    doc = fitz.open()
    doc.new_page(width=612, height=792)  # scanned-style page: no text layer
    data = doc.tobytes()
    doc.close()
    return data


@pytest.fixture()
def encrypted_pdf_bytes() -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text(fitz.Point(40, 40), "Aarav Mehta aarav@example.com Experience Education Skills")
    data = doc.tobytes(encryption=fitz.PDF_ENCRYPT_AES_256, user_pw="secret", owner_pw="secret")
    doc.close()
    return data
