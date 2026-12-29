#!/usr/bin/env python3
"""Audit the 2027 GZK PDF source layouts; emits extracted text for timetable parser work."""
import json
from pathlib import Path
import fitz

root=Path(".")
manifest=json.loads((root/"gzk-2027.json").read_text(encoding="utf-8"))
out={"validFrom":manifest["validFrom"],"directions":[]}
for direction in manifest["directions"]:
    d={"id":direction["id"],"label":direction["label"],"stops":[]}
    for stop in direction["stops"]:
        path=root/stop["pdf"].removeprefix("./")
        record={"number":stop["number"],"name":stop["name"],"pdf":stop["pdf"],"exists":path.exists()}
        if path.exists():
            try:
                doc=fitz.open(path)
                record["pageCount"]=doc.page_count
                pages=[]
                for pno,page in enumerate(doc):
                    words=page.get_text("words", sort=True)
                    pages.append({"page":pno+1,"width":page.rect.width,"height":page.rect.height,
                                  "text":page.get_text("text", sort=True),
                                  "words":[[round(w[0],1),round(w[1],1),round(w[2],1),round(w[3],1),w[4]] for w in words]})
                record["pages"]=pages
                record["textChars"]=sum(len(p["text"]) for p in pages)
                record["status"]="text" if record["textChars"]>=30 else "ocr-needed"
                doc.close()
            except Exception as e:
                record["status"]="error"; record["error"]=str(e)
        else:
            record["status"]="missing"
        d["stops"].append(record)
    out["directions"].append(d)
    print(f'{d["id"]}: {len(d["stops"])} stops; text={sum(s.get("status")=="text" for s in d["stops"])}; OCR={sum(s.get("status")=="ocr-needed" for s in d["stops"])}; missing={sum(s.get("status")=="missing" for s in d["stops"])}')
Path("gzk-2027-audit.json").write_text(json.dumps(out,ensure_ascii=False),encoding="utf-8")
