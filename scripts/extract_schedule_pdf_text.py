#!/usr/bin/env python3
"""Extract searchable text from archived schedule PDFs; never publishes schedule data."""
import json
import os
import time
import urllib.parse
import urllib.request
import urllib.error

UA = "NaszeRedzinyPdfTextExtractor/1.0"
MIN_TEXT_CHARS = 80
MAX_PDF_BYTES = 20 * 1024 * 1024
MAX_PAGES = 500
MAX_TEXT_CHARS = 500_000


def request(url, key, method="GET", body=None, headers=None, timeout=90):
    h = {"User-Agent": UA, "apikey": key}
    if not key.startswith("sb_secret_"):
        h["Authorization"] = "Bearer " + key
    h.update(headers or {})
    req = urllib.request.Request(url, data=body, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as response:
            return response.read()
    except urllib.error.HTTPError as exc:
        detail = exc.read(1000).decode("utf-8", "replace") if exc.fp else exc.reason
        parsed = urllib.parse.urlparse(url)
        raise RuntimeError(f"HTTP {exc.code} from {parsed.netloc}{parsed.path}: {detail[:1000]}") from None


def main():
    import fitz  # PyMuPDF

    base = os.environ["SUPABASE_URL"].rstrip("/")
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    query = urllib.parse.urlencode({
        "select": "id,kind,title,file_name,storage_path",
        "status": "eq.uploaded",
        "order": "discovered_at.asc",
        "limit": "200",
    })
    rows = json.loads(request(base + "/rest/v1/schedule_documents?" + query, key))
    print("Documents waiting for text extraction:", len(rows))

    for doc in rows:
        doc_id = doc["id"]
        path = "/".join(urllib.parse.quote(part, safe="") for part in doc["storage_path"].split("/"))
        try:
            pdf = request(base + "/storage/v1/object/schedule-pdfs/" + path, key)
            if not pdf.startswith(b"%PDF-"):
                raise RuntimeError("Storage returned data that is not a PDF")
            if len(pdf) > MAX_PDF_BYTES:
                raise RuntimeError("PDF exceeds the 20 MB processing limit")

            with fitz.open(stream=pdf, filetype="pdf") as source:
                page_count = source.page_count
                if page_count > MAX_PAGES:
                    raise RuntimeError(f"PDF has too many pages ({page_count}; limit {MAX_PAGES})")
                parts = []
                for number, page in enumerate(source, start=1):
                    page_text = page.get_text("text", sort=True).strip()
                    if page_text:
                        parts.append(f"--- STRONA {number} ---\n{page_text}")
                extracted = "\n\n".join(parts)[:MAX_TEXT_CHARS]

            enough_text = len(extracted.strip()) >= MIN_TEXT_CHARS
            status = "review" if enough_text else "failed"
            note = (
                "Odczyt tekstu zakończony. Dane wymagają sprawdzenia przez administratora; nic nie zostało opublikowane."
                if enough_text else
                "Nie znaleziono wystarczającej warstwy tekstowej. Dokument prawdopodobnie wymaga OCR; nic nie zostało opublikowane."
            )
            payload = {
                "status": status,
                "extracted_text": extracted,
                "extracted_data": {
                    "method": "pymupdf_text",
                    "parser_version": "1.0.0",
                    "page_count": page_count,
                    "char_count": len(extracted),
                    "ocr_required": not enough_text,
                },
                "notes": note,
            }
            encoded_id = urllib.parse.quote(doc_id, safe="")
            request(
                base + "/rest/v1/schedule_documents?id=eq." + encoded_id,
                key, method="PATCH", body=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
                headers={"Content-Type": "application/json", "Prefer": "return=minimal"},
            )
            history = {
                "document_id": doc_id,
                "kind": doc["kind"],
                "action": "text_extraction",
                "status": "success" if enough_text else "warning",
                "message": note,
                "details": {"file_name": doc["file_name"], "page_count": page_count, "char_count": len(extracted), "ocr_required": not enough_text},
            }
            request(base + "/rest/v1/schedule_import_history", key, method="POST",
                    body=json.dumps(history, ensure_ascii=False).encode("utf-8"),
                    headers={"Content-Type": "application/json", "Prefer": "return=minimal"})
            print(("REVIEW" if enough_text else "OCR_REQUIRED"), doc["kind"], doc["file_name"],
                  "pages=", page_count, "chars=", len(extracted))
        except Exception as exc:
            print("FAILED", doc.get("file_name", doc_id), str(exc))
            # Leave the document's current state unchanged on transient/network errors.
        time.sleep(0.5)


if __name__ == "__main__":
    main()
