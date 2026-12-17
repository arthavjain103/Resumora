"""API tests: health, upload validation, PDF failure modes, happy path.

Runs offline (GROQ_API_KEY unset -> heuristic extraction), which also
proves the extractive-only guarantee: every value returned came from the
demo resume text.
"""

from fastapi.testclient import TestClient

from app.main import create_app

client = TestClient(create_app())


def _post(name: str, data: bytes, content_type: str = "application/pdf"):
    return client.post("/api/generate", files={"file": (name, data, content_type)})


def test_health():
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok", "llmEnabled": False}


def test_demo_resume_happy_path(demo_pdf_bytes):
    r = _post("resume.pdf", demo_pdf_bytes)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["name"] == "Aarav Mehta"
    assert body["contact"]["email"] == "aarav.mehta@example.com"
    assert body["contact"]["phone"] == "+91 98200 00000"
    assert body["contact"]["location"] == "Bengaluru, India"
    link_urls = [l["url"] for l in body["contact"]["links"]]
    assert "https://github.com/aaravmehta" in link_urls  # embedded annotation / regex
    assert "https://github.com/aaravmehta/papertrail" not in link_urls  # per-host dedupe: profile wins
    assert len(link_urls) == 2
    assert body["experience"][0]["company"] == "Northwind Labs"
    assert body["experience"][0]["startDate"] == "2022"
    assert body["projects"][0]["name"] == "PaperTrail"
    assert body["projects"][0]["technologies"] == ["React", "FastAPI", "PostgreSQL"]
    assert body["education"][0]["institution"] == "Institute of Technology, Pune"
    assert [g["category"] for g in body["skills"]] == ["Frontend", "Backend", "Tools"]
    assert body["certifications"][0]["date"] == "2023"


def test_non_pdf_extension_rejected():
    r = _post("resume.docx", b"%PDF-1.4 fake", "application/pdf")
    assert r.status_code == 415
    assert r.json()["code"] == "INVALID_FILE_TYPE"


def test_non_pdf_bytes_rejected():
    r = _post("resume.pdf", b"this is plain text, not a pdf", "application/pdf")
    assert r.status_code == 415
    assert r.json()["code"] == "INVALID_FILE_TYPE"


def test_empty_file_rejected():
    r = _post("resume.pdf", b"", "application/pdf")
    assert r.status_code == 422
    assert r.json()["code"] == "EMPTY_FILE"


def test_corrupted_pdf_rejected():
    r = _post("resume.pdf", b"%PDF-1.4\nthis is not really a pdf at all {{{", "application/pdf")
    assert r.status_code == 422
    assert r.json()["code"] == "CORRUPTED_PDF"


def test_scanned_pdf_without_text_rejected(blank_pdf_bytes):
    r = _post("scan.pdf", blank_pdf_bytes)
    assert r.status_code == 422
    assert r.json()["code"] == "SCANNED_PDF_NO_TEXT"


def test_password_protected_rejected(encrypted_pdf_bytes):
    r = _post("locked.pdf", encrypted_pdf_bytes)
    assert r.status_code == 422
    assert r.json()["code"] == "PASSWORD_PROTECTED"


def test_non_resume_rejected():
    import fitz

    doc = fitz.open()
    page = doc.new_page()
    page.insert_textbox(
        fitz.Rect(40, 40, 560, 760),
        "Grocery list\nMilk\nEggs\nBread\nCoffee\nRice\nPasta\nTomatoes\nCheese\nApples\nBananas",
        fontsize=11,
    )
    data = doc.tobytes()
    doc.close()
    r = _post("list.pdf", data)
    assert r.status_code == 422
    assert r.json()["code"] == "NOT_A_RESUME"


def test_error_shape_is_code_and_message():
    r = _post("resume.txt", b"hello", "text/plain")
    body = r.json()
    assert set(body.keys()) == {"code", "message"}
    assert isinstance(body["message"], str) and body["message"]
