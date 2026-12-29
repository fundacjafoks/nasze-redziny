#!/usr/bin/env python3
"""Build native, offline-ready GZK 2027 timetable data from official stop PDFs."""
from __future__ import annotations
import json
import re
from pathlib import Path
import pymupdf

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "gzk-2027.json"
OUTPUT = ROOT / "gzk-2027-timetable.json"
COLUMN_IDS = ("school", "saturday", "sunday", "summer")
COLUMN_META = [
    {"id": "school", "label": "Dni robocze szkolne", "period": "01.IX–30.VI"},
    {"id": "saturday", "label": "Soboty", "period": "Cały rok"},
    {"id": "sunday", "label": "Niedziele i święta", "period": "Cały rok"},
    {"id": "summer", "label": "Dni robocze wakacyjne", "period": "01.VII–31.VIII"},
]

def center(words):
    return (min(w[0] for w in words) + max(w[2] for w in words)) / 2

def build_stop(stop):
    pdf_path = ROOT / stop["pdf"].removeprefix("./")
    if not pdf_path.is_file():
        raise ValueError(f"Brak pliku źródłowego: {stop['pdf']}")
    with pymupdf.open(pdf_path) as doc:
        if doc.page_count != 1:
            raise ValueError(f"{stop['name']}: oczekiwano 1 strony, jest {doc.page_count}")
        page = doc[0]
        words = page.get_text("words", sort=True)
        text = page.get_text("text", sort=True)

    def find(predicate):
        return [w for w in words if predicate(w[4])]

    ix = find(lambda t: t == "01.IX")
    school = find(lambda t: "SZKOLNY" in t)
    saturday = find(lambda t: t == "SOBOTY")
    sunday = find(lambda t: t == "NIEDZIELE")
    july = find(lambda t: t == "01.VII")
    summer = find(lambda t: "WAKACYJNY" in t)
    if not all((ix, school, saturday, sunday, july, summer)):
        raise ValueError(f"{stop['name']}: nie rozpoznano wszystkich czterech nagłówków tabeli")

    anchors = [center(ix + school), center(saturday), center(sunday), center(july + summer)]
    if not all(anchors[i] < anchors[i + 1] for i in range(3)):
        raise ValueError(f"{stop['name']}: nieprawidłowa kolejność kolumn")
    boundaries = [(anchors[i] + anchors[i + 1]) / 2 for i in range(3)]
    header_bottom = max(w[1] for w in ix + school)
    hour_words = [
        w for w in words
        if w[0] < 90 and re.fullmatch(r"\d{1,2}", w[4])
        and 4 <= int(w[4]) <= 23 and w[1] > header_bottom + 5
    ]
    if len(hour_words) < 10:
        raise ValueError(f"{stop['name']}: za mało rozpoznanych wierszy godzin ({len(hour_words)})")

    departures = {key: [] for key in COLUMN_IDS}
    review = []
    seen_hours = set()
    for hour_word in sorted(hour_words, key=lambda w: w[1]):
        hour = int(hour_word[4])
        if hour in seen_hours:
            raise ValueError(f"{stop['name']}: powtórzony wiersz godziny {hour}")
        seen_hours.add(hour)
        row_words = [
            w for w in words
            if abs(w[1] - hour_word[1]) < 6.0 and w[0] > hour_word[2] + 1
        ]
        cells = [[] for _ in range(4)]
        for word in row_words:
            x_center = (word[0] + word[2]) / 2
            column = sum(x_center > boundary for boundary in boundaries)
            cells[column].append(word)

        for column, cell in enumerate(cells):
            for word in sorted(cell, key=lambda w: w[0]):
                token = word[4].strip().rstrip(";")
                match = re.match(r"^(\d{1,2})(.*)$", token)
                if not match:
                    raise ValueError(f"{stop['name']} {hour}: nieznany zapis godziny {word[4]!r}")
                minute = int(match.group(1))
                route = match.group(2)
                if minute > 59:
                    raise ValueError(f"{stop['name']} {hour}: minuty poza zakresem w {word[4]!r}")
                entry = {"hour": hour, "minute": minute, "time": f"{hour:02d}:{minute:02d}", "route": route}
                departures[COLUMN_IDS[column]].append(entry)
                if ";" in route:
                    review.append({
                        "column": COLUMN_IDS[column],
                        "time": entry["time"],
                        "sourceToken": word[4],
                        "reason": "Nietypowy zapis oznaczenia w źródłowej tablicy",
                    })

    if not any(departures.values()):
        raise ValueError(f"{stop['name']}: nie odczytano żadnych odjazdów")

    legend = []
    started = False
    for line in text.splitlines():
        line = line.strip()
        if re.match(r"^(?:R|RL|Rk|RkC|Rm|R-Rm|/Rm|/Rk)\s+-", line):
            started = True
        if started and line and not line.startswith(("Zakłócenia", "Rozkład ważny")):
            legend.append(line)
        if line.startswith("Zakłócenia"):
            break

    result = {
        "number": stop["number"],
        "name": stop["name"],
        "departures": departures,
        "legend": legend,
        "sourcePdf": stop["pdf"],
    }
    if review:
        result["review"] = review
    return result

def build():
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    result = {
        "schemaVersion": 1,
        "validFrom": manifest["validFrom"],
        "source": "Oficjalne całoroczne tablice GZK w Rędzinach obowiązujące od 01.01.2027",
        "columns": COLUMN_META,
        "directions": [],
    }
    total_stops = 0
    total_departures = 0
    for direction in manifest["directions"]:
        group = {"id": direction["id"], "label": direction["label"], "stops": []}
        for stop in direction["stops"]:
            built = build_stop(stop)
            group["stops"].append(built)
            total_stops += 1
            total_departures += sum(len(items) for items in built["departures"].values())
        result["directions"].append(group)
    if total_stops != 87:
        raise ValueError(f"Oczekiwano 87 przystanków, zbudowano {total_stops}")
    return result, total_stops, total_departures

if __name__ == "__main__":
    data, stops, departures = build()
    OUTPUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Zbudowano tabele GZK 2027: {stops} przystanków, {departures} odjazdów, {OUTPUT.stat().st_size} B")
