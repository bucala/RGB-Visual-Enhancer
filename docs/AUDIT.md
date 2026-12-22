# Audit aplikácie (verzia 0.3.0)

Kontrola prešla ovládače, správu zariadení, nastavenia, profily, rozhranie a prístupnosť. Pracovalo sa s kódom, automatickými testami a virtuálnymi zariadeniami. **Na skutočnom hardvéri ani vo Windows sa opravy zatiaľ neskúšali.**

## Nájdené a opravené

| # | Oblasť | Problém | Oprava |
|---|---|---|---|
| 1 | Zariadenia | Po odpojení a pripojení alebo po uspaní PC zostalo zariadenie nefunkčné až do reštartu aplikácie. | Nové vyhľadanie zariadenie v chybe zatvorí a otvorí znova. Po strate spojenia sa spustí samo, najviac raz za minútu. |
| 2 | Logitech G560 | Reproduktory sa nenašli a v logu o tom nič nebolo. | Skúša sa aj náhradné HID rozhranie a neúspech sa zapíše do logu. Treba overiť na zariadení. |
| 3 | Nastavenia | Pád počas ukladania mohol súbor poškodiť a poškodený súbor znamenal stratu všetkých profilov. | Zápis cez dočasný súbor, záloha `settings.damaged.json` a záchrana čitateľných častí. |
| 4 | Profily | Po ukončení hry zostalo svietiť osvetlenie hry. | Vráti sa predvolený profil alebo stav pred hrou. |
| 5 | Profily | Zariadenia, ktoré sa pripojili neskôr, profil nedostali. | Aktívny profil sa použije aj na ne. |
| 6 | Profily | Úprava aktívneho profilu sa neprejavila; zmazaný profil zostal označený ako aktívny. | Úprava sa použije hneď, zmazanie označenie zruší. |
| 7 | Zóny | Aplikácia si nepamätala farbu jednotlivých zón. | Farby zón sú súčasťou stavu zariadenia a vidno ich v rozhraní. |
| 8 | Prístupnosť | Výber farby a kontextové menu sa nedali ovládať klávesnicou. | Šípky, Esc, viditeľný fokus; animácie rešpektujú nastavenie „obmedziť pohyb“. |
| 9 | Rozhranie | Niektoré chyby sa stratili bez hlásenia a udalosti sa mohli zaregistrovať dvakrát. | Chyby sa zobrazia, odber udalostí sa správne ruší. |
| 10 | Vyhľadávanie hier | Extrémne vnorený súbor Steam knižnice zhodil aplikáciu (našiel to test nového kódu). | Obmedzená hĺbka vnorenia. |

## Známe obmedzenia

- Profil ukladá jednu farbu a farby kláves. Zóny a efekty zatiaľ nie.
- Svetelné efekty priamo z hier vyžadujú softvér výrobcu, napr. G HUB. Ten zároveň môže prepísať farby tejto aplikácie.
- Inštalátory nie sú digitálne podpísané.
- Katalóg hier vychádza z verejných zdrojov; časť titulov má len záznam v komunitnom zozname bez opisu efektov.

## Čo treba overiť na reálnom PC

- [ ] G560 sa nájde a reaguje na farby
- [ ] Znak „G910“ na klávesnici mení farbu
- [ ] Zóny G502, G733 a základnej dosky zodpovedajú skutočným svetlám
- [ ] Zariadenie sa po odpojení a pripojení samo obnoví
- [ ] Po ukončení hry sa vráti pôvodné osvetlenie
- [ ] Nájdu sa hry zo Steam a EA app; formáty GOG a Ubisoft neboli overené na reálnej inštalácii
