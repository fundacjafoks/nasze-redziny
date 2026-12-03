# Nasze Rędziny

Prosta aplikacja mieszkańca gminy Rędziny: kiedy odbierane są odpady, co nowego w gminie, telefony do urzędu i przydatne linki w jednym miejscu.

**[Otwórz stronę](https://fundacjafoks.github.io/nasze-redziny/)** · **[Pobierz aplikację na Androida (APK)](../../releases/tag/apk-latest)**

## Co znajdziesz w aplikacji

- najbliższy odbiór odpadów dla Twojej ulicy
- aktualności ze strony gminy
- telefony i godziny urzędu, zgłoszenie problemu
- rozkład jazdy, BIP, wnioski, mapa gminy, GOPS
- porady bezpieczeństwa w internecie (CERT Polska)
- kurs „Senior w cyfrowym świecie" Fundacji FOKS
- Standardy Ochrony Małoletnich
- większy tekst i ciemny motyw, a podstawowe informacje działają także bez internetu

## Instalacja na Androidzie

1. Pobierz plik `app-debug.apk` z [wydania apk-latest](../../releases/tag/apk-latest).
2. Otwórz go na telefonie i zezwól na instalację z nieznanych źródeł.

## O projekcie

Projekt Fundacji Oświatowo-Kulturalno-Sportowej „FOKS". Aplikacja korzysta z publicznych informacji, głównie ze strony [redziny.pl](https://redziny.pl), i nie jest oficjalną aplikacją Urzędu Gminy.

Uwagi i pomysły: fundacja.foks@gmail.com



## Autobusy GZK Rędziny

Aplikacja zawiera lokalny plik `gzk-data.json` z tabelami odjazdów dla 74 dokumentów/przystanków, przepisanymi z materiałów GZK ważnych od 1 lipca 2026 r. Wybór przystanku i tabeli działa bez połączenia z internetem. Funkcja lokalizacji autobusu otwiera zewnętrzny serwis KiedyPrzyjedzie i wymaga internetu. Dane należy aktualizować po każdej zmianie rozkładu przez przewoźnika.


## Zdrowie i firmy lokalne

Aplikacja zawiera kafelki „Zdrowie” oraz „Firmy i usługi”. Listy placówek i firm są dołączone do APK jako dane awaryjne, a aplikacja próbuje pobrać nowsze pliki JSON z GitHub Pages. Interaktywna mapa w obu działach działa wyłącznie online i korzysta z biblioteki Leaflet oraz kafelków OpenStreetMap; mapa nie jest pobierana do trybu offline. Na mapie pojawiają się wpisy, dla których baza zawiera współrzędne GPS. Wpisy bez współrzędnych nadal mają przycisk otwarcia wyszukiwania lokalizacji w OpenStreetMap. Workflow `sync_osm.yml` aktualizuje bazę z OpenStreetMap raz w tygodniu; po zmianie plików danych workflow APK buduje nową wersję aplikacji. Ręcznie zweryfikowane wpisy aptek są dodatkowo przechowywane w `apteki_zweryfikowane.json`, a początkowa lista firm w `partnerzy_biznes_startowe.json` i jest zachowywana przy aktualizacji.
