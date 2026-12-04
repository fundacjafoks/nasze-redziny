#!/usr/bin/env python3
"""Discover official Gmina Redziny schedule PDFs and archive new files in private Supabase Storage."""
import hashlib
import html.parser
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

PAGES = {
    "gzk": "https://redziny.pl/dla-mieszkancow/gminny-zaklad-komunikacji/rozklad-jazdy-caloroczny/",
    "waste": "https://redziny.pl/dla-mieszkancow/odpady/",
}
MAX_BYTES = 20 * 1024 * 1024
UA = "NaszeRedzinyScheduleBot/1.0 (+https://redziny.pl)"
class Links(html.parser.HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
    def handle_starttag(self, tag, attrs):
        if tag.lower() == "a":
            a = dict(attrs)
            href = a.get("href")
            if href:
                self.links.append((href, a.get("title", "")))

def request(url, data=None, headers=None, method=None, timeout=60):
    h = {"User-Agent": UA}
    h.update(headers or {})
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as response:
            return response.read(), response.headers
    except urllib.error.HTTPError as e:
        # Include the server's diagnostic response, but never print request headers or secrets.
        detail = e.read(1200).decode("utf-8", "replace").replace("\\n", " ") if e.fp else ""
        host_path = urllib.parse.urlparse(url)
        safe_target = host_path.netloc + host_path.path
        raise RuntimeError(
            f"HTTP {e.code} from {safe_target}: {detail[:1200] or e.reason}"
        ) from None

def page_links(url):
    body, _ = request(url)
    parser = Links()
    parser.feed(body.decode("utf-8", "replace"))
    found = []
    for href, title in parser.links:
        full = urllib.parse.urljoin(url, href)
        if urllib.parse.urlparse(full).hostname not in ("redziny.pl", "www.redziny.pl"):
            continue
        if re.search(r"\.pdf(?:$|[?#])", full, re.I):
            found.append((full.split("#")[0], title))
    return list(dict.fromkeys(found))

def discover():
    gzk = page_links(PAGES["gzk"])
    waste_all = page_links(PAGES["waste"])
    # The municipality publishes waste schedules in dated WordPress upload folders.
    folders = {}
    for url, title in waste_all:
        m = re.search(r"/uploads/(\d{4}/\d{2})/[^/]+\.pdf$", urllib.parse.urlparse(url).path, re.I)
        if m:
            folders.setdefault(m.group(1), []).append((url, title))
    candidates = [(folder, items) for folder, items in folders.items() if len(set(u for u, _ in items)) >= 10]
    waste = []
    if candidates:
        latest, items = sorted(candidates, key=lambda x: x[0])[-1]
        waste = list(dict.fromkeys(items))
        print("Latest waste PDF folder:", latest, "documents:", len(waste))
    else:
        print("No complete dated waste schedule folder found; waste PDFs skipped.")
    return [("gzk", u, t or "Rozkład GZK Rędziny") for u, t in gzk] + [
        ("waste", u, t or "Harmonogram odpadów") for u, t in waste
    ]

def supabase(method, path, body=None, extra=None):
    base = os.environ["SUPABASE_URL"].rstrip("/")
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    # New Supabase sb_secret_* keys are opaque API keys, not JWTs:
    # send them only via apikey. Legacy service_role JWTs also use Bearer.
    headers = {"apikey": key}
    if not key.startswith("sb_secret_"):
        headers["Authorization"] = "Bearer " + key
    headers.update(extra or {})
    data = None if body is None else (body if isinstance(body, bytes) else json.dumps(body).encode())
    if data is not None and not isinstance(body, bytes):
        headers["Content-Type"] = "application/json"
    return request(base + path, data=data, headers=headers, method=method)[0]

def find_archived(url):
    query = urllib.parse.urlencode({
        "select": "id,kind,storage_path,file_name,sha256",
        "source_url": "eq." + url,
        "limit": "1"
    })
    rows = json.loads(supabase("GET", "/rest/v1/schedule_documents?" + query))
    return rows[0] if rows else None

def storage_object_path(storage_path):
    return "/storage/v1/object/schedule-pdfs/" + "/".join(
        urllib.parse.quote(part, safe="") for part in storage_path.split("/")
    )

def archive_history(doc, action, message, details):
    supabase("POST", "/rest/v1/schedule_import_history", {
        "document_id": doc["id"], "kind": doc["kind"], "action": action,
        "status": "success", "message": message, "details": details
    }, {"Prefer": "return=minimal"})

def archive(kind, url, title):
    existing = find_archived(url)
    repair_existing = False
    if existing:
        try:
            stored = supabase("GET", storage_object_path(existing["storage_path"]))
            if stored.startswith(b"%PDF-"):
                print("Already archived:", url)
                return
            repair_existing = True
        except RuntimeError as error:
            if "NoSuchKey" not in str(error) and '"404"' not in str(error) and "not_found" not in str(error):
                raise
            repair_existing = True
            print("ARCHIVE_REPAIR needed: missing Storage object for", existing["file_name"])
    try:
        pdf, _ = request(url, timeout=90)
    except RuntimeError as e:
        if "HTTP 403 from redziny.pl/" in str(e) or "HTTP 403 from www.redziny.pl/" in str(e):
            print("SOURCE_BLOCKED (403), skipping this PDF:", url)
            return
        raise
    if len(pdf) > MAX_BYTES:
        print("SKIP over 20 MB:", url)
        return
    if not pdf.startswith(b"%PDF-"):
        print("SKIP not a valid PDF:", url)
        return
    digest = hashlib.sha256(pdf).hexdigest()
    parsed = urllib.parse.urlparse(url)
    filename = urllib.parse.unquote(parsed.path.rsplit("/", 1)[-1]) or (digest + ".pdf")
    filename = re.sub(r"[^A-Za-z0-9._-]+", "_", filename)[:120]
    stamp = datetime.now(timezone.utc).strftime("%Y/%m")
    storage_path = existing["storage_path"] if repair_existing else f"{kind}/{stamp}/{digest[:16]}_{filename}"
    object_path = storage_object_path(storage_path)
    supabase("POST", object_path, pdf,
             {"Content-Type": "application/pdf", "x-upsert": "true" if repair_existing else "false"})
    if repair_existing:
        archive_history(existing, "storage_repair",
                        "Brakujący plik PDF odtworzono z oficjalnego źródła. Dokument pozostaje nieopublikowany.",
                        {"source_url": url, "sha256": digest, "file_size": len(pdf)})
        print("REPAIRED", kind, filename, len(pdf), "bytes")
        return
    record = {
        "kind": kind, "title": title[:250], "source_url": url,
        "storage_path": storage_path, "file_name": filename,
        "mime_type": "application/pdf", "file_size": len(pdf),
        "sha256": digest, "status": "uploaded",
        "notes": "Automatycznie pobrano z oficjalnej strony Gminy Rędziny. Oczekuje na odczyt i weryfikację administratora."
    }
    try:
        raw = supabase("POST", "/rest/v1/schedule_documents", record,
                       {"Prefer": "return=representation"})
        rows = json.loads(raw or b"[]")
        if not rows:
            raise RuntimeError("Supabase did not return inserted document")
        doc = rows[0]
        supabase("POST", "/rest/v1/schedule_import_history", {
            "document_id": doc["id"], "kind": kind, "action": "automatic_discovery",
            "status": "success", "message": "Nowy oficjalny PDF zapisany w prywatnym archiwum; nie został opublikowany.",
            "details": {"source_url": url, "sha256": digest, "file_size": len(pdf)}
        }, {"Prefer": "return=minimal"})
        print("ARCHIVED", kind, filename, len(pdf), "bytes")
    except Exception:
        try:
            supabase("DELETE", "/storage/v1/object/schedule-pdfs/" + encoded_path)
        except Exception as cleanup_error:
            print("WARNING orphan cleanup failed:", cleanup_error)
        raise

def main():
    if not os.environ.get("SUPABASE_URL") or not os.environ.get("SUPABASE_SERVICE_ROLE_KEY"):
        raise RuntimeError("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY secret")
    items = discover()
    print("Discovered PDFs:", len(items))
    for kind, url, title in items:
        try:
            archive(kind, url, title)
        except Exception as e:
            print("ERROR while archiving", url, ":", str(e), file=sys.stderr)
            raise
        time.sleep(1)

if __name__ == "__main__":
    main()
