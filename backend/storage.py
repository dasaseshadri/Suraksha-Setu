"""Local file store for uploaded PDFs and images.

Bytes live at <files_dir>/<sha256[:2]>/<sha256>: content-addressed, so a re-upload of the same file is stored once and
the on-disk name never depends on anything the client sent. The type comes from the file's magic bytes, never from the
filename or the client's Content-Type. Metadata (display name, owner, policy) lives in the `documents` table.
Files are only ever served through an endpoint that checks the volunteer's scope, never as static files.
"""
import hashlib
import os
import re
from dataclasses import dataclass
from pathlib import Path

MAX_BYTES = 10 * 1024 * 1024

_MAGIC = (
    (b"%PDF-", "application/pdf"),
    (b"\xff\xd8\xff", "image/jpeg"),
    (b"\x89PNG\r\n\x1a\n", "image/png"),
)
_SHA256 = re.compile(r"[0-9a-f]{64}")
_UNSAFE_NAME = re.compile(r"[\x00-\x1f\x7f\"\\/:*?<>|]+")


class StorageError(ValueError):
    """The upload was refused: empty, too large, or not a PDF/JPEG/PNG."""


@dataclass(frozen=True)
class StoredFile:
    sha256: str
    size_bytes: int
    mime_type: str


def sniff_mime(data: bytes) -> str | None:
    return next((mime for magic, mime in _MAGIC if data.startswith(magic)), None)


def path_for(files_dir: Path, sha256: str) -> Path:
    """Where a stored file lives. Rejects anything that is not a lowercase hex SHA-256 (no path traversal)."""
    if not _SHA256.fullmatch(sha256):
        raise ValueError("invalid sha256")
    return files_dir / sha256[:2] / sha256


def store(files_dir: Path, data: bytes) -> StoredFile:
    if not data:
        raise StorageError("empty file")
    if len(data) > MAX_BYTES:
        raise StorageError("file too large")
    mime = sniff_mime(data)
    if mime is None:
        raise StorageError("only PDF, JPEG and PNG files are accepted")
    digest = hashlib.sha256(data).hexdigest()
    target = path_for(files_dir, digest)
    if not target.exists():
        target.parent.mkdir(parents=True, exist_ok=True)
        tmp = target.with_name(f"{digest}.{os.getpid()}.tmp")
        tmp.write_bytes(data)
        os.replace(tmp, target)  # atomic: a reader never sees a half-written file
    return StoredFile(digest, len(data), mime)


def read(files_dir: Path, sha256: str) -> bytes:
    return path_for(files_dir, sha256).read_bytes()


def safe_filename(name: str | None, fallback: str = "document") -> str:
    """A display / download name: no directories, no control or reserved characters, at most 120 characters."""
    base = (name or "").replace("\\", "/").rsplit("/", 1)[-1]
    cleaned = _UNSAFE_NAME.sub("_", base).strip(" .")
    return cleaned[:120] or fallback
