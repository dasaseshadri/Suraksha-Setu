"""Issues single-use Gemini Live ephemeral tokens for the browser practice app (spec section 2).

Throwaway practice code. The API key stays in this process: it is never logged, echoed or returned.
Run: uvicorn app:app --host 127.0.0.1 --port 8787
"""
import logging
import os
import threading
import time
from collections import deque
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Annotated, Literal

from agent import ui_gen
from agent.live_config import MODEL, config_ladder_for
from backend import auth, documents, families
from dotenv import load_dotenv
from fastapi import Body, FastAPI
from fastapi.responses import JSONResponse
from google import genai
from google.genai import errors as genai_errors
from pydantic import BaseModel, Field, ValidationError

logging.basicConfig(level=logging.INFO, format="%(levelname)s:     %(name)s %(message)s")  # uvicorn only configures its own loggers
log = logging.getLogger("live.token")

DEFAULT_ENV_FILE = str(Path(__file__).resolve().parent.parent / ".env")  # repo-root .env (gitignored); SURAKSHA_ENV_FILE overrides
MAX_TOKENS_PER_MINUTE = 6

app = FastAPI(title="didi live token server")
app.include_router(auth.router)  # volunteer sign-in (dummy) + scoping; the local database is created on first use
app.include_router(families.router)
app.include_router(documents.router)

_hits: deque[float] = deque()
_hits_lock = threading.Lock()


def _load_env_once() -> None:
    load_dotenv(os.environ.get("SURAKSHA_ENV_FILE", DEFAULT_ENV_FILE), override=False)


def get_key() -> str | None:
    """GEMINI_API_KEY from the environment, else from SURAKSHA_ENV_FILE / the default .env. Never logged."""
    if not os.environ.get("GEMINI_API_KEY"):
        _load_env_once()
    return os.environ.get("GEMINI_API_KEY") or None


def get_groq_key() -> str | None:
    """GROQ_API_KEY from the environment, else from SURAKSHA_ENV_FILE / the default .env. Never logged."""
    if not os.environ.get("GROQ_API_KEY"):
        _load_env_once()
    return os.environ.get("GROQ_API_KEY") or None


def _allow_request() -> bool:
    """Sliding window: at most MAX_TOKENS_PER_MINUTE requests in any 60 s."""
    now = time.monotonic()
    with _hits_lock:
        while _hits and now - _hits[0] >= 60:
            _hits.popleft()
        if len(_hits) >= MAX_TOKENS_PER_MINUTE:
            return False
        _hits.append(now)
        return True


def _is_constraint_rejection(exc: Exception) -> bool:
    """SDK-side validation failure, or Google answering 400 to the constraints."""
    return isinstance(exc, ValidationError) or (
        isinstance(exc, genai_errors.ClientError) and getattr(exc, "code", None) == 400
    )


class TokenRequest(BaseModel):
    lang: Literal["te", "en"] = "te"


class UiRequest(BaseModel):
    what: str = Field(min_length=1, max_length=300)
    facts: list[Annotated[str, Field(max_length=300)]] = Field(default_factory=list, max_length=8)
    lang: Literal["te", "en"] = "te"


_ui_hits: deque[float] = deque()


@app.post("/live/ui")
def create_ui(req: UiRequest):
    """A2UI panel: Didi's show_ui request -> validated A2UI surface (Groq primary, Gemini fallback)."""
    groq_key = get_groq_key()
    gemini_key = None if groq_key else get_key()
    if groq_key is None and gemini_key is None:
        return JSONResponse({"error": "no_key"}, status_code=503)
    now = time.monotonic()
    with _hits_lock:
        while _ui_hits and now - _ui_hits[0] >= 60:
            _ui_hits.popleft()
        if len(_ui_hits) >= 20:
            return JSONResponse({"error": "rate_limited"}, status_code=429, headers={"Retry-After": "60"})
        _ui_hits.append(now)
    try:
        if groq_key:
            return ui_gen.generate_groq(groq_key, req.what, req.facts, req.lang)
        return ui_gen.generate_gemini(genai.Client(api_key=gemini_key), req.what, req.facts, req.lang)
    except ui_gen.UiGenError:
        return JSONResponse({"error": "invalid_ui"}, status_code=422)
    except Exception as exc:  # noqa: BLE001 - type name only, as in create_token
        log.error("ui generation failed: %s", type(exc).__name__)
        return JSONResponse({"error": "upstream"}, status_code=502)


@app.get("/live/health")
def health():
    return {"ok": True, "hasKey": get_key() is not None}


@app.post("/live/token")
def create_token(req: TokenRequest | None = Body(default=None)):
    key = get_key()
    if key is None:
        return JSONResponse({"error": "no_key"}, status_code=503)
    if not _allow_request():
        return JSONResponse({"error": "rate_limited"}, status_code=429, headers={"Retry-After": "60"})

    lang = req.lang if req else "te"
    ladder = config_ladder_for(lang)
    now = datetime.now(UTC)
    expire = now + timedelta(minutes=15)  # one ~10 min connection plus a resume
    try:
        client = genai.Client(api_key=key, http_options={"api_version": "v1beta"})
        token = None
        for i, (label, config) in enumerate(ladder):
            try:
                token = client.auth_tokens.create(config={
                    "uses": 1,
                    "expire_time": expire,
                    "new_session_expire_time": now + timedelta(minutes=1),
                    "live_connect_constraints": {"model": MODEL, "config": config},
                })
                break
            except Exception as exc:  # noqa: BLE001
                if i == len(ladder) - 1 or not _is_constraint_rejection(exc):
                    raise
                log.warning("constraints '%s' rejected (%s); trying '%s'",
                            label, type(exc).__name__, ladder[i + 1][0])
        log.info("token issued (%s) with constraints '%s'", lang, label)
        return {"token": token.name, "expiresAt": expire.isoformat(), "model": MODEL}
    except Exception as exc:  # noqa: BLE001 - type name only: messages may echo request details
        log.error("token creation failed: %s", type(exc).__name__)
        return JSONResponse({"error": "upstream"}, status_code=502)
