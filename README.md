# 🪵 Mölkky – trening i mecze (PWA)

Aplikacja webowa do treningu i liczenia meczów w Mölkky. Działa na iPhonie i Androidzie, także offline. Dane zapisują się w telefonie.

## Co umie (v0.5)
**Mecze**
- Formaty 1 na 1, 2 na 2, 3 na 3, 4 na 4. Mecz do 1 wygranej albo Bo3 / Bo5 / Bo7.
- Wpisywanie rzutu jednym dotknięciem: przyciski **1–12** (tyle punktów wpadło), **PUDŁO** i **FAUL** (faul liczy się jak pudło). Na każdym przycisku widać, ile będzie po rzucie („→ 43”, „WYGRANA”, „→ 25”).
- Zasady liczone automatycznie: wygrywa dokładnie 50, ponad 50 → spadek na 25, trzy pudła z rzędu → odpada (do wyboru: 0 pkt albo bez kary).
- Drużyny rzucają na zmianę, a w drużynie gracze po kolei. W każdej grze zaczyna kolejny gracz, a kolejne gry na zmianę zaczyna A i B.
- **Decydująca gra** (np. przy 1:1 w Bo3, 2:2 w Bo5): zaczyna drużyna z większą sumą małych punktów z poprzednich gier. Przy remisie aplikacja o tym informuje i prosi o wybór, kto zaczyna (albo losuje).
- Kropki pudeł i ostrzeżenie przy 2 pudłach. Gdy do 50 brakuje 12 lub mniej, przycisk z brakującą liczbą świeci się na złoto.
- ⏱ Licznik czasu na rzut (włączany w Ustawieniach, domyślnie 1 minuta, od 10 s do 5 min co 10 s). Po wpisaniu wyniku startuje od nowa dla przeciwnika. Ostatnie 10 s jest żółte, po czasie licznik jest czerwony i liczy na minusie. Dotknięcie licznika zaczyna odliczanie od nowa.
- 🎲 Losowanie drużyn, cofanie rzutu (także między grami i po końcu meczu), rewanż ze zmianą stron.
- Lektor po polsku: wynik rzutu, stan drużyny, „Ola, brakuje 7”.

**Trening** (odległości 3,5 m, 5 m, 7 m, 10 m; serie 10, 20, 30 albo bez limitu rzutów)
- **Kręgiel solo**: trafiony albo pudło.
- **Kołnierz**: cel stoi za innym kręglem. Wyniki: czysto, cel + inne, tylko inne, pudło.
- **Rzut pionowy**: strącenie jednego kręgla z grupy rzutem pionowym.
- **Losowy kręgiel**: ustawiasz kręgle po swojemu, aplikacja losuje numer 1–12, a lektor go odczytuje. Strącasz tylko wylosowany. Statystyka pokazuje skuteczność dla każdego numeru.
- Podsumowanie serii i porównanie ze średnią z wcześniejszych serii.

**Statystyki**
- Z meczów: punkty na rzut, skuteczność, pudła, faule, rzuty za 10–12 pkt, średni czas rzutu i rzuty po czasie (gdy licznik jest włączony), zamknięcia na 50, przekroczenia, odpadnięcia, rozkład punktów (ile razy wpadło 1, 2, … 12), wykres formy, bilans 1 na 1, ostatnie mecze.
- Z treningu: tabela celności „ćwiczenie × odległość”, a dla wybranego pola najlepsza seria, wykres postępu i rozkład wyników.

Ekran nie gaśnie w trakcie gry. Kopia danych: eksport i import pliku JSON (Ustawienia).

## Instalacja na telefonie
Aplikacja musi być pod adresem **https** (wymaga tego tryb offline), np. przez GitHub Pages:
1. Wrzuć zawartość folderu do repozytorium `molkky-training`.
2. Settings → Pages → Source: *Deploy from a branch*, gałąź `main`, folder `/ (root)`.
3. Adres: `https://<twoj-login>.github.io/molkky-training/`.

**iPhone:** Safari → Udostępnij → „Do ekranu początkowego”.
**Android:** Chrome → menu ⋮ → „Dodaj do ekranu głównego”.

## Aktualizacje
Po zmianie plików podbij `VERSION` w `sw.js`.

## Test lokalny
```
python -m http.server 8766 --directory .
```
i otwórz http://localhost:8766 (na localhost service worker jest wyłączony, żeby nie trzymał starych plików).

Na komputerze: punkty klawiszami 1–9, 0 = 10, - = 11, = = 12, spacja = pudło, Ctrl+Z = cofnij. W treningu klawisze 1–4 to kolejne wyniki.
