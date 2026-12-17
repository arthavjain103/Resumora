"""LLM service unit tests with a stub client (no network, no key needed).

Covers: invalid-JSON retry-once, giving up with LLM_INVALID_RESPONSE,
timeout / rate-limit mapping, and anti-hallucination verification.
"""

import pytest

from app import errors, llm_service
from app.schemas import PortfolioOut


class _Msg:
    def __init__(self, content):
        self.content = content


class _Choice:
    def __init__(self, content):
        self.message = _Msg(content)


class _Resp:
    def __init__(self, content):
        self.choices = [_Choice(content)]


class _Completions:
    """Stub Groq completions endpoint playing back a scripted list."""

    def __init__(self, script):
        self.script = list(script)
        self.calls = 0

    def create(self, **_kwargs):
        self.calls += 1
        item = self.script.pop(0)
        if isinstance(item, Exception):
            raise item
        return _Resp(item)


class _StubClient:
    def __init__(self, script):
        self.chat = type("Chat", (), {"completions": _Completions(script)})()
        self.completions = self.chat.completions


VALID_JSON = """{
  "name": "Aarav Mehta",
  "headline": "Product Engineer",
  "about": "Software engineer.",
  "contact": {"email": "invented@evil.com", "phone": null, "location": "Bengaluru, India", "links": []},
  "skills": [{"category": "Frontend", "items": ["React", "Docker", "Telekinesis"]}],
  "experience": [{"role": "Senior Software Engineer", "company": "Northwind Labs", "location": null,
                   "startDate": "2022", "endDate": "Present", "description": null, "bullets": ["Led things"]},
                  {"role": "Wizard", "company": "Hogwarts", "location": null,
                   "startDate": null, "endDate": null, "description": null, "bullets": []}],
  "education": [{"degree": "B.Tech", "institution": "Institute of Technology, Pune", "field": "Computer Science",
                  "startDate": "2016", "endDate": "2020", "description": null}],
  "projects": [{"name": "PaperTrail", "description": "Reading app", "technologies": ["React"], "links": []},
               {"name": "Death Ray", "description": "Invented", "technologies": [], "links": []}],
  "certifications": [{"name": "AWS Certified Solutions Architect", "detail": "Amazon Web Services", "date": "2023"}],
  "achievements": []
}"""

SOURCE = """Aarav Mehta aarav.mehta@example.com Bengaluru India
Senior Software Engineer Northwind Labs 2022 Present Led things React Docker
B.Tech Computer Science Institute of Technology Pune 2016 2020
PaperTrail React reading app
AWS Certified Solutions Architect Amazon Web Services 2023
"""


def test_invalid_json_retried_once_then_succeeds():
    client = _StubClient(["not json at all", VALID_JSON])
    out = llm_service.extract_with_llm(SOURCE, client=client)
    assert client.completions.calls == 2
    assert out.name == "Aarav Mehta"


def test_invalid_json_twice_gives_up():
    client = _StubClient(["nope", "still nope"])
    with pytest.raises(errors.ApiError) as exc:
        llm_service.extract_with_llm(SOURCE, client=client)
    assert exc.value.code == "LLM_INVALID_RESPONSE"
    assert client.completions.calls == 2  # exactly one retry


class RateLimitError(Exception):
    status_code = 429


class APITimeoutError(Exception):
    pass


def test_rate_limit_mapped_no_retry():
    client = _StubClient([RateLimitError("slow down"), VALID_JSON])
    with pytest.raises(errors.ApiError) as exc:
        llm_service.extract_with_llm(SOURCE, client=client)
    assert exc.value.code == "LLM_RATE_LIMITED"
    assert exc.value.status == 429
    assert client.completions.calls == 1


def test_timeout_mapped():
    client = _StubClient([APITimeoutError("too slow")])
    with pytest.raises(errors.ApiError) as exc:
        llm_service.extract_with_llm(SOURCE, client=client)
    assert exc.value.code == "LLM_TIMEOUT"
    assert exc.value.status == 504


def test_verify_drops_invented_values():
    portfolio = PortfolioOut.model_validate_json(VALID_JSON)
    out = llm_service.verify_against_source(portfolio, SOURCE)
    # Invented company/project/skill dropped; real ones kept.
    assert [e.company for e in out.experience] == ["Northwind Labs"]
    assert [p.name for p in out.projects] == ["PaperTrail"]
    assert out.skills[0].items == ["React", "Docker"]
    assert out.education[0].institution == "Institute of Technology, Pune"


def test_regex_contact_wins_over_llm():
    portfolio = PortfolioOut.model_validate_json(VALID_JSON)
    out = llm_service.merge_contact(
        portfolio,
        regex_email="aarav.mehta@example.com",
        regex_phone="+91 98200 00000",
        regex_urls=["https://github.com/aaravmehta"],
        source_text=SOURCE + " github.com/aaravmehta",
    )
    assert out.contact.email == "aarav.mehta@example.com"  # not invented@evil.com
    assert out.contact.phone == "+91 98200 00000"
    assert out.contact.links[0].url == "https://github.com/aaravmehta"
    assert out.contact.links[0].label == "GitHub"
