"""Session config locked into the ephemeral token (spec section 2/4/5).

Plain dicts: google-genai validates them into pydantic models inside auth_tokens.create(),
so a bad field fails at construction time (see FALLBACK_CONFIG below).
"""
import copy
import re
from pathlib import Path

MODEL = "gemini-4-live"

_HTML_COMMENT = re.compile(r"<!--.*?-->", re.DOTALL)


def load_system_instruction(path: Path | None = None) -> str:
    """Telugu text only: HTML comments (draft banner, English gloss) are stripped."""
    raw = (path or Path(__file__).parent / "prompts" / "prompt_te.md").read_text(encoding="utf-8")
    return _HTML_COMMENT.sub("", raw).strip()


def _fn(name, description, behavior=None, properties=None):
    decl = {"name": name, "description": description}
    if behavior:
        decl["behavior"] = behavior
    if properties:
        decl["parameters"] = {
            "type": "OBJECT",
            "properties": properties,
            "required": list(properties),
        }
    return decl


def _enum(description, values):
    return {"type": "STRING", "description": description, "enum": values}


TOOLS = [{
    "function_declarations": [
        _fn(
            "set_emotion",
            "Set Didi's facial expression. Call at the start of every reply.",
            "NON_BLOCKING",
            {"name": _enum("Emotion", ["neutral", "happy", "reassure", "think", "concern", "sorry", "listening"])},
        ),
        _fn(
            "get_family_policies",
            "List this family's policies: kind, scheme, status and a card token for the cover. No amounts or dates.",
            "BLOCKING",
        ),
        _fn(
            "get_claim_checklist",
            "List the documents a claim form needs for an event, plus a deadline card token.",
            "BLOCKING",
            {"event": _enum("Claim event", ["crop_loss", "hospital", "death", "livestock"])},
        ),
        _fn(
            "show_card",
            "Show a card on screen. Pass a card token returned by a tool in this session.",
            "NON_BLOCKING",
            {"card": {"type": "STRING", "description": "A card token issued by a tool in this session"}},
        ),
        _fn(  # A2UI spike: the panel is drawn by a separate text model (ui_gen.py), so keep talking.
            "show_ui",
            "Draw a detailed, interactive side panel beside you for what you are explaining right now: documents to "
            "gather, step-by-step actions, what is covered vs excluded, or who to contact. Call it once per topic, "
            "while you keep speaking, and pass rich concrete facts. Never put money, dates or numbers in it.",
            "NON_BLOCKING",
            {
                "what": {"type": "STRING", "description": "In English, what the panel should show, e.g. 'documents and steps for a hospital claim'"},
                "facts": {"type": "ARRAY", "items": {"type": "STRING"}, "description": "Concrete points: documents, action steps, covered/excluded items, or who to contact"},
            },
        ),
        _fn(
            "open_page",
            "Switch the right-hand column to a page.",
            "NON_BLOCKING",
            {"page": _enum("Page", ["policies", "covered", "dates", "sos"])},
        ),
    ]
}]

LIVE_CONFIG = {
    "response_modalities": ["AUDIO"],
    "speech_config": {
        "voice_config": {"prebuilt_voice_config": {"voice_name": "Kore"}},
        "language_code": "te-IN",
    },
    "system_instruction": load_system_instruction(),
    "tools": TOOLS,
    "input_audio_transcription": {},
    "output_audio_transcription": {},
    "realtime_input_config": {
        "automatic_activity_detection": {"silence_duration_ms": 400, "prefix_padding_ms": 40}
    },
    "thinking_config": {"thinking_level": "MINIMAL"},  # gemini-4-live rejects thinking_budget (WS close 1007)
    "session_resumption": {},
    "context_window_compression": {"sliding_window": {}},
}


def _without_language_code(base: dict | None = None) -> dict:
    cfg = copy.deepcopy(base or LIVE_CONFIG)
    cfg["speech_config"].pop("language_code", None)
    return cfg


def _build_ladder(base: dict) -> list[tuple[str, dict]]:
    return [
        ("full", base),
        ("no_language_code", _without_language_code(base)),
        ("minimal", {k: base[k] for k in ("response_modalities", "system_instruction")}),
    ]


# Tried in order when the constraints are rejected (spec section 1 warning, section 2 language_code warning).
# Fallback 2 locks only model + response_modalities + system_instruction; the client must send the rest itself.
CONFIG_LADDER = _build_ladder(LIVE_CONFIG)

_EN_CONFIG = copy.deepcopy(LIVE_CONFIG)
_EN_CONFIG["speech_config"]["language_code"] = "en-IN"
_EN_CONFIG["system_instruction"] = load_system_instruction(Path(__file__).parent / "prompts" / "prompt_en.md")
CONFIG_LADDER_EN = _build_ladder(_EN_CONFIG)


def config_ladder_for(lang: str = "te") -> list[tuple[str, dict]]:
    """Return the token constraint ladder for the requested session language ('te' or 'en')."""
    return CONFIG_LADDER_EN if lang == "en" else CONFIG_LADDER
