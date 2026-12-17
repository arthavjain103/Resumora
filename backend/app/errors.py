"""Consistent API errors.

Every failure leaves the API as {"code": ..., "message": ...} with a sensible
HTTP status. Raise ApiError anywhere in the pipeline; main.py installs the
exception handler that renders it.
"""

from fastapi import HTTPException


class ApiError(Exception):
    def __init__(self, code: str, message: str, status: int = 422):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status

    def to_dict(self) -> dict:
        return {"code": self.code, "message": self.message}


# --- Factory helpers (one per failure mode the spec calls out) ---


def invalid_file_type(reason: str = "Please upload a PDF file.") -> ApiError:
    return ApiError("INVALID_FILE_TYPE", reason, status=415)


def empty_file() -> ApiError:
    return ApiError("EMPTY_FILE", "That file is empty. Please choose a resume PDF with content.")


def file_too_large(max_mb: float) -> ApiError:
    return ApiError(
        "FILE_TOO_LARGE",
        f"That file is larger than {max_mb:g} MB. Please upload a smaller PDF.",
        status=413,
    )


def corrupted_pdf() -> ApiError:
    return ApiError(
        "CORRUPTED_PDF",
        "We couldn't read that PDF — it may be corrupted. Please export it again and try.",
    )


def password_protected() -> ApiError:
    return ApiError(
        "PASSWORD_PROTECTED",
        "That PDF is password-protected. Please remove the password and try again.",
    )


def scanned_pdf() -> ApiError:
    return ApiError(
        "SCANNED_PDF_NO_TEXT",
        "We couldn't find any text in that PDF. If it's a scanned image, please upload the original file instead.",
    )


def not_a_resume() -> ApiError:
    return ApiError(
        "NOT_A_RESUME",
        "That document doesn't look like a resume. Please upload a resume PDF.",
    )


def llm_timeout() -> ApiError:
    return ApiError(
        "LLM_TIMEOUT",
        "Reading your resume took too long. Please try again in a moment.",
        status=504,
    )


def llm_rate_limited() -> ApiError:
    return ApiError(
        "LLM_RATE_LIMITED",
        "Our reader is busy right now. Please wait a few seconds and try again.",
        status=429,
    )


def llm_invalid_response() -> ApiError:
    return ApiError(
        "LLM_INVALID_RESPONSE",
        "We couldn't structure that resume. Please try again.",
        status=502,
    )


def llm_error() -> ApiError:
    return ApiError(
        "LLM_ERROR",
        "Something went wrong while reading your resume. Please try again.",
        status=502,
    )


def internal_error() -> ApiError:
    return ApiError("INTERNAL_ERROR", "Something went wrong on our side. Please try again.", status=500)


def as_http_exception(err: ApiError) -> HTTPException:
    """For FastAPI-native rejection paths (e.g. validation) if ever needed."""
    return HTTPException(status_code=err.status, detail=err.to_dict())
