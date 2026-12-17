"""Regex extraction of contact facts.

Regex + embedded-link results take priority over LLM output for contact
fields (they are deterministic and can't hallucinate). The LLM may add a
location and extra links, but never override an email/phone found here.
"""

import re
from dataclasses import dataclass, field
from urllib.parse import urlparse

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
# International-ish: optional +, digits with spaces/dashes/parens between.
PHONE_RE = re.compile(r"\+?\d[\d\s\-()]{7,}\d")
# http(s) URLs, www. URLs, and bare domain/path links like github.com/user.
URL_RE = re.compile(
    r"(?:https?://|www\.)[^\s<>\]\)\"']+"
    r"|[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+\.(?:com|dev|io|org|net|in|ai|co)(?:/[^\s<>\]\)\"']*)?"
)

_KNOWN_LABELS = {
    "github": "GitHub",
    "linkedin": "LinkedIn",
    "twitter": "Twitter",
    "x": "X",
    "youtube": "YouTube",
    "instagram": "Instagram",
    "gitlab": "GitLab",
    "stackoverflow": "Stack Overflow",
    "kaggle": "Kaggle",
    "medium": "Medium",
    "dev": "Dev.to",
}


@dataclass
class RegexContact:
    email: str | None = None
    phone: str | None = None
    urls: list[str] = field(default_factory=list)  # normalized hrefs found in text


def _normalize_phone(raw: str) -> str | None:
    digits = re.sub(r"\D", "", raw)
    if not (10 <= len(digits) <= 15):
        return None
    return raw.strip()


def extract_contact(text: str, embedded_links: list[str]) -> RegexContact:
    """Email + phone + URLs from text, merged with PDF link annotations."""
    email_match = EMAIL_RE.search(text)
    email = email_match.group(0) if email_match else None

    phone = None
    for match in PHONE_RE.finditer(text):
        candidate = _clean_trailing(match.group(0))
        phone = _normalize_phone(candidate)
        if phone:
            break

    urls: list[str] = []
    seen: set[str] = set()
    for raw in embedded_links + [m.group(0) for m in URL_RE.finditer(text)]:
        href = normalize_url(raw)
        if href and href not in seen and not _looks_like_email_domain(href, email):
            seen.add(href)
            urls.append(href)

    return RegexContact(email=email, phone=phone, urls=_dedupe_by_host(urls))


def _dedupe_by_host(urls: list[str]) -> list[str]:
    """Keep one URL per host — the shortest (profile URL beats a repo URL
    that happens to appear in a project line) — so contact pills don't repeat."""
    best: dict[str, str] = {}
    order: list[str] = []
    for url in urls:
        host = (urlparse(url).hostname or "").replace("www.", "").lower()
        if host not in best:
            best[host] = url
            order.append(host)
        elif len(url) < len(best[host]):
            best[host] = url
    return [best[h] for h in order]


def _clean_trailing(value: str) -> str:
    return value.strip().rstrip(".,;:)")


def _looks_like_email_domain(href: str, email: str | None) -> bool:
    # Avoid turning "name@example.com" fragments into links.
    if not email or "@" not in email:
        return False
    domain = email.rsplit("@", 1)[-1].lower()
    return href.rstrip("/").lower().endswith("@" + domain)


def normalize_url(raw: str) -> str | None:
    url = _clean_trailing(raw.strip())
    if not url or " " in url:
        return None
    if url.startswith(("http://", "https://", "mailto:", "tel:")):
        return url
    if url.startswith("www."):
        return "https://" + url
    # Bare domain/path, e.g. github.com/user
    if re.match(r"^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+\.[A-Za-z]{2,}", url):
        return "https://" + url
    return None


def label_for_url(url: str) -> str:
    host = urlparse(url).hostname or ""
    host = host.replace("www.", "")
    first = host.split(".")[0].lower()
    if first in _KNOWN_LABELS:
        return _KNOWN_LABELS[first]
    return first.capitalize() if first else url
