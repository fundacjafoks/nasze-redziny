#!/usr/bin/env python3
"""Build the public waste collection calendar from official Gmina Redziny PDFs."""
import datetime
import html.parser
import json
import re
import time
import urllib.parse
import urllib.request

PAGE = "https://redziny.pl/dla-mieszkancow/odpady/"
NEWS = "https://redziny.pl/harmonogram-odbioru-odpadow-styczen-luty-2027/"
UA = "NaszeRedzinyScheduleBot/2.0"
MONTHS = {
    "styczeń": 1, "luty": 2, "marzec": 3, "kwiecień": 4,
    "maj": 5, "czerwiec": 6, "lipiec": 7, "sierpień": 8,
    "wrzesień": 9, "październik": 10, "listopad": 11, "grudzień": 12,
}
KEYS = ["z", "w", "s", "b", "p"]
MONTH_NAMES = list(MONTHS)


class LinkParser(html.parser.HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        if tag.lower() == "a":
            href = dict(attrs).get("href")
            if href:
                self.links.append(href)


def get(url, timeout=60):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    last_error = None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as response:
                return response.read()
        except Exception as exc:
            last_error = exc
            if attempt < 2:
                time.sleep(3 * (attempt + 1))
    raise last_error


def discover_pdfs():
    found = []
    # Najnowsze harmonogramy są publikowane jako osobny wpis aktualności;\n    # strona działu Odpady może nie zawierać jeszcze linków do nowych PDF-ów.\n    for page in (NEWS, PAGE):
        try:
            parser = LinkParser()
            parser.feed(get(page).decode("utf-8", "replace"))
            for href in parser.links:
                full = urllib.parse.urljoin(page, href)
                parsed = urllib.parse.urlparse(full)
                if parsed.hostname not in ("redziny.pl", "www.redziny.pl"):
                    continue
                path = parsed.path
                if re.search(r"/uploads/\d{4}/\d{2}/[^/]+\.pdf$", path, re.I):
                    found.append(urllib.parse.urlunparse(parsed._replace(query="", fragment="")))
        except Exception as exc:
            print("Nie udało się odczytać strony", page, str(exc))
    folders = {}
    for url in set(found):
        match = re.search(r"/uploads/(\d{4}/\d{2})/", urllib.parse.urlparse(url).path)
        if match:
            folders.setdefault(match.group(1), []).append(url)
    candidates = [(folder, sorted(urls)) for folder, urls in folders.items() if len(urls) >= 10]
    if not candidates:
        raise RuntimeError("Nie znaleziono kompletnego zestawu co najmniej 10 oficjalnych PDF-ów; schedule.json pozostaje bez zmian.")
    folder, urls = sorted(candidates, key=lambda item: item[0])[-1]
    print("Wybrany folder:", folder, "PDF-y:", len(urls))
    return folder, urls


def first_column(line):
    # The municipality PDFs place two identical copies of the schedule side by side.
    return re.split(r"\s{5,}", line.strip(), maxsplit=1)[0].strip()


def parse_pdf(url):
    import pymupdf

    raw = get(url)
    if not raw.startswith(b"%PDF-"):
        raise RuntimeError("Źródło nie zwróciło prawidłowego PDF: " + url)
    with pymupdf.open(stream=raw, filetype="pdf") as pdf:
        text = "\n".join(page.get_text("text", sort=True) for page in pdf)
    year_match = re.search(r"ROK\s*[-–]?\s*(\d{4})", text, re.I)
    if not year_match:
        raise RuntimeError("Brak roku w PDF: " + url)
    year = int(year_match.group(1))
    token = r"(?:\d{1,2}(?:\s+i\s+\d{1,2})*|-----)"
    row_re = re.compile(
        r"^\s*(" + "|".join(MONTHS) + r")\s+(" + token + r")\s+(" + token +
        r")\s+(" + token + r")\s+(" + token + r")\s+(" + token + r")",
        re.I,
    )
    dates = {key: [] for key in KEYS}
    seen_months = set()
    for line in text.splitlines():
        match = row_re.search(line)
        if not match:
            continue
        month_name = match.group(1).lower()
        month = MONTHS[month_name]
        if month in seen_months:
            continue
        seen_months.add(month)
        for key, cell in zip(KEYS, match.groups()[1:]):
            for day in re.findall(r"\d{1,2}", cell):
                dates[key].append(f"{year}-{month:02d}-{int(day):02d}")
    if not seen_months:
        raise RuntimeError("Nie udało się odczytać tabeli dat: " + url)

    lines = text.splitlines()
    streets = []
    start = next((i for i, line in enumerate(lines) if "Dotyczy:" in line), None)
    if start is not None:
        for index in range(start, min(start + 12, len(lines))):
            line = lines[index]
            if index > start and (not line.strip() or re.search(r"📌|OPŁATY|Gdzie i jak", line, re.I)):
                break
            value = first_column(line)
            value = re.sub(r"^Dotyczy:\s*", "", value, flags=re.I).strip()
            if value and not value.startswith(("📌", "OPŁATY")):
                streets.append(value)
    street_text = "; ".join(streets).strip()
    if not street_text:
        street_text = urllib.parse.unquote(urllib.parse.urlparse(url).path.rsplit("/", 1)[-1]).replace(".pdf", "").replace("-", " ")
    street_text = re.sub(r"\s+", " ", street_text)
    name = street_text if len(street_text) <= 58 else street_text[:57].rstrip(", ;") + "…"
    return {
        "name": name,
        "streets": street_text,
        "pdf": url,
        "dates": {key: sorted(set(values)) for key, values in dates.items()},
    }


def period_label(first, last):
    period = MONTH_NAMES[first.month - 1]
    if first.year != last.year or first.month != last.month:
        period += "–" + MONTH_NAMES[last.month - 1]
    period += " " + str(first.year) if first.year == last.year else " " + str(first.year) + "–" + str(last.year)
    return period


def schedule_months(item):
    months = item.get("months")
    if months:
        return tuple(months)
    values = [v for group in item.get("groups", [])
              for dates in group.get("dates", {}).values() for v in dates]
    return tuple(sorted({value[:7] for value in values}))


def main():
    folder, urls = discover_pdfs()
    parsed_groups = []
    for url in urls:
        try:
            group = parse_pdf(url)
            parsed_groups.append(group)
            print("OK:", group["name"])
        except Exception as exc:
            print("Pominięto PDF:", url, str(exc))
        time.sleep(0.3)
    if len(parsed_groups) != len(urls):
        raise RuntimeError(f"Odczytano {len(parsed_groups)} z {len(urls)} PDF-ów. Nie zmieniam zapisanych harmonogramów.")

    # Rozdziel zestawy z jednego folderu po miesiącach zapisanych w PDF-ach.
    # Dzięki temu dwa okresy opublikowane jednocześnie nie zostaną scalone.
    buckets = {}
    for group in parsed_groups:
        values = [value for dates in group["dates"].values() for value in dates]
        months = tuple(sorted({value[:7] for value in values}))
        if not months:
            raise RuntimeError("PDF nie zawiera dat odbioru; nie zmieniam zapisanych harmonogramów.")
        buckets.setdefault(months, []).append(group)
    if not buckets or any(len(items) < 10 for items in buckets.values()):
        summary = {", ".join(key): len(items) for key, items in buckets.items()}
        raise RuntimeError(f"Znaleziono niekompletne zestawy PDF: {summary}. Zachowuję poprzednie harmonogramy.")

    incoming_schedules = []
    for months, groups in sorted(buckets.items()):
        all_dates = [value for group in groups for dates in group["dates"].values() for value in dates]
        parsed_dates = sorted(datetime.date.fromisoformat(value) for value in all_dates)
        first, last = parsed_dates[0], parsed_dates[-1]
        incoming_schedules.append({
            "period": period_label(first, last),
            "start": first.isoformat(),
            "end": last.isoformat(),
            "months": list(months),
            "folder": folder,
            "pdfs": [group["pdf"] for group in groups],
            "groups": groups,
        })

    try:
        with open("schedule.json", encoding="utf-8") as file:
            previous = json.load(file)
    except (OSError, ValueError):
        previous = {}
    schedules = previous.get("schedules")
    if not isinstance(schedules, list):
        schedules = []
        if isinstance(previous.get("groups"), list) and previous["groups"]:
            old_dates = [v for g in previous["groups"] for values in g.get("dates", {}).values() for v in values]
            if old_dates:
                old_months = sorted({value[:7] for value in old_dates})
                schedules.append({
                    "period": previous.get("period", "Poprzedni harmonogram"),
                    "start": min(old_dates), "end": max(old_dates), "months": old_months,
                    "folder": previous.get("folder", ""), "pdfs": previous.get("pdfs", []),
                    "groups": previous["groups"],
                })

    for incoming in incoming_schedules:
        key = tuple(incoming["months"])
        existing_index = next((i for i, item in enumerate(schedules)
                               if schedule_months(item) == key), None)
        if existing_index is None:
            schedules.append(incoming)
            print("Dodano nowy okres:", incoming["period"])
        elif folder > str(schedules[existing_index].get("folder", "")):
            schedules[existing_index] = incoming
            print("Zaktualizowano oficjalne dane z nowszego folderu:", incoming["period"])
        else:
            print("Zachowuję już opublikowany okres i sprawdzone dane:", incoming["period"])

    schedules.sort(key=lambda item: (item.get("start", ""), item.get("end", "")))
    current = schedules[-1]
    output = {
        "updated": datetime.date.today().isoformat(),
        "source": PAGE,
        "schedules": schedules,
        # Pola legacy pozostają dla starszych klientów.
        "period": current.get("period", ""),
        "start": current.get("start", ""),
        "end": current.get("end", ""),
        "folder": current.get("folder", ""),
        "pdfs": current.get("pdfs", []),
        "groups": current.get("groups", []),
    }
    with open("schedule.json", "w", encoding="utf-8") as file:
        json.dump(output, file, ensure_ascii=False, indent=1)
        file.write("\n")
    print("Zapisano harmonogramów:", len(schedules), "| najnowszy:", current.get("period"))


if __name__ == "__main__":
    main()
