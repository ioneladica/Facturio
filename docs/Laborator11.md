# Laboratorul 11 - Memory Cache si Logging

## 1. Obiective

In acest laborator am implementat un mecanism de cache in memorie pentru a reduce numarul de interogari repetate catre baza de date si un sistem de logging pentru a urmari operatiile importante din aplicatie.

Am folosit proiectul Facturio, dezvoltat cu Next.js, TypeScript, Prisma si PostgreSQL.

## 2. Implementarea MemoryCache

Pentru prima cerinta am creat fisierul `lib/memoryCache.ts`, unde am implementat un cache folosind `Map`.

Acesta contine urmatoarele metode:
- `get` - obtine o valoare din cache;
- `set` - salveaza o valoare in cache;
- `isSet` - verifica daca o valoare exista;
- `remove` - elimina o anumita intrare;
- `removeByPattern` - elimina intrarile care incep cu un anumit prefix;
- `clear` - goleste cache-ul.

Datele sunt pastrate implicit timp de 60 de secunde (TTL), dupa care sunt considerate expirate.

Am integrat cache-ul in serviciile `SubscriptionPlansService` si `CreditPacksService`, folosind Dependency Injection. Ambele servicii primesc instanta de cache prin `serverComposition.ts`.

Functionarea cache-ului se bazeaza pe doua situatii:

- **Cache HIT:** datele exista deja in cache si sunt returnate fara o noua interogare a bazei de date.
- **Cache MISS:** datele nu exista in cache sau au expirat, asa ca sunt preluate din baza de date si salvate pentru utilizarile urmatoare.

Pentru a evita afisarea datelor vechi, am implementat si invalidarea cache-ului. Dupa crearea, actualizarea sau stergerea unei inregistrari, intrarile corespunzatoare sunt eliminate. Urmatoarea citire va prelua datele actualizate.

Cache-ul este pastrat in memoria procesului aplicatiei, deci nu este partajat automat intre mai multe procese sau servere.

## 3. Testarea cache-ului

Pentru verificare am creat teste separate, in care am folosit accessori simulati, astfel incat sa nu modific datele reale din baza de date.

Am testat:
- Prima citire si reutilizarea datelor din cache.
- Expirarea datelor dupa TTL.
- Invalidarea cache-ului dupa operatiile de creare, actualizare si stergere.
- Comportamentul in cazul unei operatii esuate.
- Cautarea unor inregistrari inexistente.

Comenzile folosite:

```bash
npx tsx tests/memoryCache.ts
npx tsx tests/subscriptionPlansCache.ts
npx tsx tests/creditPacksCache.ts
```

Toate testele au trecut.

La prima citire, accessorul a fost apelat pentru a obtine datele. La a doua citire, datele au fost returnate din cache, fara un apel suplimentar.

Am verificat si ca, dupa expirarea sau invalidarea cache-ului, datele sunt citite din nou.

## 4. Implementarea Logging

Pentru a doua cerinta am creat fisierul `lib/logger.ts`, care permite inregistrarea evenimentelor din aplicatie.

Am folosit trei niveluri de logging:

| Nivel | Utilizare |
|---|---|
| INFO | Operatii executate cu succes |
| WARN | Probleme asteptate, cum ar fi anumite conflicte in baza de date |
| ERROR | Erori neasteptate |

Logurile sunt afisate in terminalul serverului, in format JSON, si contin data, ora, nivelul si numele evenimentului.

Am integrat logging-ul in `SubscriptionPlansService` si `CreditPacksService`, pentru operatiile de creare, actualizare si stergere.

De asemenea, am adaugat loguri pentru situatiile in care aceste operatii esueaza. Am evitat includerea parolelor, a datelor personale si a altor informatii sensibile.

## 5. Testarea Logging

Am verificat mai intai loggerul prin testul:

```bash
npx tsx tests/logger.ts
```

Testul a verificat nivelurile de logging, formatul JSON, timestamp-ul si metadatele permise.

Pentru a verifica functionarea in aplicatie, am pornit serverul local:

```bash
npm run dev
```

Am accesat interfata de administrare Facturio si am creat un pachet de credite de test, apoi l-am editat si l-am sters.

In terminal au aparut urmatoarele evenimente:

```text
credit_pack.created
credit_pack.updated
credit_pack.deleted
```

Toate cele trei evenimente au fost inregistrate cu nivelul `info`, confirmand ca operatiile au fost executate cu succes.

**Captura de ecran:** rezultatele operatiilor de creare, actualizare si stergere afisate in terminal.

## 6. Concluzii

Prin acest laborator am implementat un sistem de cache care permite reutilizarea datelor si reduce interogarile repetate catre baza de date.

Am adaugat si un mecanism de logging pentru a putea urmari operatiile efectuate si eventualele erori.

Am testat ambele mecanisme si am verificat ca functioneaza fara sa afecteze functionalitatile existente ale aplicatiei.