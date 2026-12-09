"""Document files for a family: upload, attach to an existing record, and download. Thin routes over backend/ops.py.

The upload body is the raw file (not multipart), so the browser just PUTs/POSTs the `File`; the name and type travel in
the query string. The body is read with a hard cap, the type is decided from the file's magic bytes (backend/storage.py),
and the file is served back inline with its detected type and `nosniff`.
"""
from typing import Annotated, Literal
from urllib.parse import quote

from backend import config, ops, storage
from backend.auth import CurrentVolunteer, Db, ScopedBeneficiary
from backend.families import http_errors
from fastapi import APIRouter, HTTPException, Query, Request, Response

router = APIRouter(prefix="/api/families/{beneficiary_id}/documents", tags=["documents"])

DocumentType = Literal["policy_copy", "supporting_record", "other"]
FileName = Annotated[str, Query(min_length=1, max_length=200)]


async def _read_capped(request: Request) -> bytes:
    declared = request.headers.get("content-length", "")
    if declared.isdigit() and int(declared) > storage.MAX_BYTES:
        raise HTTPException(413, "file_too_large")
    chunks, size = [], 0
    async for chunk in request.stream():
        size += len(chunk)
        if size > storage.MAX_BYTES:
            raise HTTPException(413, "file_too_large")
        chunks.append(chunk)
    return b"".join(chunks)


@router.post("", status_code=201)
async def upload_document(request: Request, family: ScopedBeneficiary, volunteer: CurrentVolunteer, db: Db,
                          policy_id: Annotated[int, Query()], document_type: DocumentType, filename: FileName):
    data = await _read_capped(request)
    with http_errors():
        result = ops.add_document(db, config.files_dir(), volunteer["id"], family["id"], policy_id, document_type, filename, data)
    return {k: result[k] for k in ("id", "mime_type", "size_bytes")}


@router.put("/{document_id}/file")
async def attach_file(document_id: int, request: Request, family: ScopedBeneficiary, volunteer: CurrentVolunteer, db: Db):
    """Attach a file to a record that exists without one (or replace its file)."""
    data = await _read_capped(request)
    with http_errors():
        result = ops.attach_file(db, config.files_dir(), volunteer["id"], family["id"], document_id, data)
    return {k: result[k] for k in ("id", "mime_type", "size_bytes")}


@router.get("/{document_id}/file")
def download_file(document_id: int, family: ScopedBeneficiary, volunteer: CurrentVolunteer, db: Db):
    with http_errors():
        data, row = ops.read_document(db, config.files_dir(), volunteer["id"], family["id"], document_id)
    name = storage.safe_filename(row["filename"])
    ascii_name = name.encode("ascii", "ignore").decode().replace('"', "") or "document"
    return Response(data, media_type=row["mime_type"], headers={
        "Content-Disposition": f"inline; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(name)}",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
    })
