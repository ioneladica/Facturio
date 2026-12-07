# Laboratorul 10 - Business Layer si Dependency Injection

## 1. Obiective

In acest laborator am avut de implementat un nivel de servicii (Business Layer), de folosit Dependency Injection pentru gestionarea dependentelor si de testat cele trei moduri de creare si reutilizare a obiectelor: Singleton, Scoped si Transient, pe proiectul in curs de dezvoltare.


## 2. Implementarea Business Layer

Pentru aceasta cerinta am ales partea de abonamente a aplicatiei, deoarece aici aveam deja mai multe operatii si validari.

Am creat clasa `UserSubscriptionsService`, in care am mutat logica pentru crearea si actualizarea abonamentelor din `UserSubscriptionsController`.

Serviciul se ocupa de verificarea utilizatorului si a planului de abonament, validarea datelor, calcularea datei de sfarsit a abonamentului si apelarea metodelor de salvare.

Controllerul a ramas responsabil de preluarea datelor, apelarea metodelor necesare si pregatirea rezultatelor. Operatiile asupra bazei de date sunt realizate in continuare prin clasele Accessor, folosind Prisma.

In acest fel, logica de business este separata de controller si de accesul la baza de date.

## 3. Implementarea Dependency Injection

Pentru Dependency Injection am folosit injectarea prin constructor, fara sa instalez o biblioteca suplimentara.

Am creat fisierul `lib/serverComposition.ts`, care se ocupa de construirea obiectelor si transmiterea dependentelor necesare.

Astfel, `UserSubscriptionsController` primeste prin constructor serviciul si accessorii de care are nevoie, in loc sa ii creeze singur.

Fluxul pentru crearea si actualizarea abonamentelor este:

```text
API Route -> Controller -> Service -> Accessor -> Prisma -> PostgreSQL
```

Rutele API folosesc functia din `serverComposition.ts` pentru a obtine controllerul. La fiecare cerere se creeaza un nou set de obiecte, iar controllerul este reutilizat in cadrul aceluiasi handler.

Am pastrat functionalitatile existente pentru abonamente si am verificat ca operatiile din interfata functioneaza in continuare.

## 4. Singleton, Scoped si Transient

Pentru ultima cerinta am testat cele trei moduri de gestionare a instantelor.

| Lifetime | Descriere |
|---|---|
| Singleton | Se foloseste aceeasi instanta la rezolvarile facute prin acelasi resolver. |
| Scoped | Se foloseste aceeasi instanta in cadrul unui scope, dar se creeaza alta pentru un scope diferit. |
| Transient | Se creeaza o instanta noua la fiecare rezolvare. |

Pentru a observa diferentele, am creat fisierul `tests/di-lifetimes.ts`. Acesta foloseste acelasi tip de obiect, `UserSubscriptionsController`, pentru toate cele trei variante.

Testele sunt separate de functionalitatile aplicatiei si nu modifica datele din baza de date.

### Rularea testelor

Pentru a schimba modul de creare a instantelor, se transmite tipul dorit ca argument la executarea scriptului:

**Singleton**

```bash
npx tsx tests/di-lifetimes.ts singleton
```

**Scoped**

```bash
npx tsx tests/di-lifetimes.ts scoped
```

**Transient**

```bash
npx tsx tests/di-lifetimes.ts transient
```

Se pot rula si toate cele trei teste folosind:

```bash
npx tsx tests/di-lifetimes.ts
```

### Rezultatele obtinute

| Lifetime | Aceeasi instanta in acelasi scope | Aceeasi instanta intre scope-uri |
|---|---|---|
| Singleton | Da | Da |
| Scoped | Da | Nu |
| Transient | Nu | Nu |

Toate cele trei teste au trecut.

Pentru Singleton, obiectul a fost reutilizat atat in acelasi scope, cat si intre scope-uri diferite.

Pentru Scoped, am obtinut aceeasi instanta in interiorul unui scope, dar instante diferite atunci cand am creat scope-uri noi.

Pentru Transient, fiecare rezolvare a returnat un obiect nou.

Comutarea intre aceste moduri este realizata doar in scriptul de test. Aplicatia foloseste in continuare modul de construire a dependentelor implementat in `serverComposition.ts`.

## 5. Concluzii

Prin acest laborator am separat o parte din logica abonamentelor intr-un nivel de servicii si am folosit Dependency Injection pentru a transmite dependentele catre controller.

Am testat si diferentele dintre Singleton, Scoped si Transient, observand cand sunt reutilizate obiectele si cand sunt create instante noi.

Modificarile au fost facute fara sa schimb functionalitatile existente ale aplicatiei.