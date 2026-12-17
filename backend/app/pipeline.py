"""Generation pipeline: parse -> regex -> resume check -> structure -> guard.

Routes stay thin (upload validation only); all real work lives here so it can
be unit-tested without HTTP. CPU-bound steps (PDF parsing) run in a thread
via asyncio.to_thread so the event loop stays responsive under load.
"""

import asyncio
import logging
import re

from app import errors, llm_service
from app.config import get_settings
from app.heuristic_extractor import extract_heuristic
from app.pdf_parser import parse_pdf
from app.regex_extractor import extract_contact, label_for_url
from app.schemas import LinkItem, PortfolioOut

logger = logging.getLogger(__name__)

_RESUME_KEYWORDS = ("experience", "education", "skills", "employment", "projects", "certifications")


def assert_resume_like(text: str, has_contact: bool) -> None:
    """Reject obvious non-resumes before spending an LLM call on them."""
    lowered = text.lower()
    hits = sum(1 for kw in _RESUME_KEYWORDS if kw in lowered)
    if len(text.strip()) < 200 or (not has_contact and hits < 2):
        raise errors.not_a_resume()


def _apply_regex_contact_priority(portfolio: PortfolioOut, regex_contact, source_text: str) -> PortfolioOut:
    """Heuristic path: regex email/phone + all found URLs still win."""
    links: list[LinkItem] = []
    seen: set[str] = set()
    for url in regex_contact.urls:
        if url not in seen:
            seen.add(url)
            links.append(LinkItem(label=label_for_url(url), url=url))
    for link in portfolio.contact.links:
        if link.url not in seen:
            seen.add(link.url)
            links.append(link)
    if regex_contact.email:
        portfolio.contact.email = regex_contact.email
    if regex_contact.phone:
        portfolio.contact.phone = regex_contact.phone
    portfolio.contact.links = links
    return portfolio


async def generate_portfolio(data: bytes) -> PortfolioOut:
    settings = get_settings()

    parsed = await asyncio.to_thread(parse_pdf, data)
    regex_contact = extract_contact(parsed.text, parsed.links)
    assert_resume_like(
        parsed.text,
        has_contact=bool(regex_contact.email or regex_contact.phone),
    )

    if settings.llm_enabled:
        logger.info("Structuring resume with %s", settings.groq_model)
        try:
            portfolio = await asyncio.wait_for(
                asyncio.to_thread(llm_service.extract_with_llm, parsed.text),
                timeout=settings.llm_timeout_seconds + 5,
            )
        except asyncio.TimeoutError:
            raise errors.llm_timeout() from None
        portfolio = llm_service.finalize(portfolio, parsed.text, regex_contact)
    else:
        logger.info("No GROQ_API_KEY configured — using offline heuristic extraction")
        portfolio = extract_heuristic(parsed.text)
        portfolio = _apply_regex_contact_priority(portfolio, regex_contact, parsed.text)

    # Final tidy: strip whitespace-only strings the LLM may return.
    for attr in ("name", "headline", "about"):
        value = getattr(portfolio, attr)
        if isinstance(value, str) and not value.strip():
            setattr(portfolio, attr, None)
    portfolio.skills = [g for g in portfolio.skills if g.items]
    return portfolio
