# Laboratorul 13 - Evenimente si cozi de mesaje (RabbitMQ)

## 1. Obiective

In acest laborator am facut ca partile aplicatiei Facturio sa comunice prin mesaje, in loc de apeluri directe:

- **Exercitiul 1:** un eveniment publicat in interiorul aplicatiei, cu mai multi consumatori.
- **Exercitiul 2:** o comanda trimisa printr-o coada RabbitMQ si procesata de un program separat (Worker).
- **Exercitiul 3:** evenimentul de la exercitiul 1, trimis prin RabbitMQ catre toate instantele aplicatiei.

Exemplele din laborator sunt in .NET. Le-am adaptat la Next.js si TypeScript, folosind biblioteca `amqplib` in loc de `RabbitMQ.Client`.

## 2. Evenimentul si comanda alese

### Evenimentul `SubscriptionPlanUpdated`

Se publica in `SubscriptionPlansService.update`, dupa ce un plan de abonament a fost salvat.

**De ce este eveniment:** descrie un fapt deja petrecut, de aceea numele este la trecut. Serviciul nu stie cine reactioneaza si nu asteapta un rezultat de la consumatori. Pot exista mai multi consumatori sau niciunul.

Evenimentul contine doar `planId`, pentru ca atat le trebuie consumatorilor.

### Comanda `SendWelcomeEmail`

Se trimite din `UsersController.createPost`, dupa ce un utilizator a fost salvat.

**De ce este comanda:** cere sa se faca ceva, de aceea numele este la imperativ. Trebuie executata o singura data, de un singur Worker, altfel utilizatorul ar primi mai multe emailuri.

Am ales emailul de bun venit pentru ca trimiterea lui dureaza, iar administratorul nu trebuie sa o astepte. Trimiterea este simulata printr-o pauza de 2 secunde. Mesajul contine id-ul, numele si emailul, niciodata parola.

## 3. Exercitiul 1 - Publish/Subscribe in proces

| Din laborator (.NET) | In proiect |
|---|---|
| `IConsumer<T>` | `Consumer<T>` din `events/EventPublisher.ts` |
| `IConsumerService` | `ConsumerService` |
| `IEventPublisher` | `EventPublisher` |
| `ContainerConfigurer` | `lib/serverComposition.ts` |

La acest exercitiu evenimentul avea doi consumatori, fiecare cu o singura responsabilitate:

- `SubscriptionPlanCacheConsumer` goleste cache-ul planurilor;
- `SubscriptionPlanAuditConsumer` scrie in log ce plan a fost modificat.

`EventPublisher` ii ruleaza in ordinea prioritatii. Fiecare apel are propriul `try/catch`, deci eroarea unui consumator este scrisa in log si nu ii opreste pe ceilalti.

**Verificare:** testul `tests/eventPublisher.ts` a afisat ordinea `first:basic, second:basic`, desi consumatorii au fost inregistrati invers.

Am aruncat apoi intentionat o eroare in consumatorul de cache. In log a aparut `event_consumer.subscription_plan_cache_failed`, iar consumatorul de audit a rulat in continuare si a scris `subscription_plan.updated`. Planul a fost salvat (`PUT ... 200`).

![Un consumator da eroare, celalalt ruleaza](images/lab13/ex1-consumator-cu-eroare.png)

## 4. Exercitiul 2 - Coada de mesaje

Aplicatia pune comanda in coada `commands.email`, iar `worker/emailWorker.ts` o preia si o proceseaza.

Coada este durabila si mesajele sunt persistente, ca sa nu se piarda la o repornire a RabbitMQ. Workerul primeste un singur mesaj odata (`prefetch(1)`) si il confirma doar dupa ce l-a procesat.

Daca RabbitMQ este oprit, utilizatorul se creeaza normal, iar eroarea ajunge in log:

![Utilizator creat cu RabbitMQ oprit](images/lab13/ex2-rabbitmq-oprit.png)

Cu RabbitMQ si Workerul pornite, emailul este procesat dupa crearea utilizatorului din aplicatie:

![Workerul proceseaza comanda trimisa de aplicatie](images/lab13/ex2-email-din-aplicatie.png)

### Coada pentru mesaje esuate (DLQ)

Un mesaj pe care Workerul nu il poate procesa este respins fara sa fie pus inapoi in coada, iar RabbitMQ il muta in `commands.email.dlq`. Altfel, mesajul s-ar intoarce si ar esua la nesfarsit. In DLQ ramane pastrat, ca sa poata fi analizat.

Am trimis o comanda fara adresa de email. Workerul a respins-o, iar in DLQ a aparut un mesaj:

![Mesajul respins a ajuns in DLQ](images/lab13/ex2-dlq.png)

### Raspunsuri la intrebari

**Cum se impart mesajele intre doua instante ale Workerului?**

Fiecare mesaj ajunge la un singur Worker. Din 6 comenzi, un Worker a procesat 2, 4 si 6, iar celalalt 1, 3 si 5. Acesta este modelul competing consumers: Workerii concureaza pentru mesajele din aceeasi coada. Daca adaug Workeri, coada se goleste mai repede.

![Doi Workeri impart 6 comenzi](images/lab13/ex2-doi-workeri.png)

**Ce se vede in RabbitMQ cand ambele instante sunt oprite? Ce se intampla la repornire?**

Cele 6 comenzi au ramas in `commands.email`, la coloana Ready. Aplicatia le poate trimite chiar daca niciun Worker nu este pornit. La repornire, Workerul le-a preluat in ordine.

![6 mesaje asteapta in coada](images/lab13/ex2-coada-6-mesaje.png)

**Ce se intampla cu mesajul daca Workerul se opreste in timpul procesarii?**

Mesajul nu se pierde. Am oprit Workerul in timp ce procesa `test-3`, inainte de confirmare (ack). RabbitMQ l-a pus inapoi in coada, iar dupa repornire a aparut din nou, marcat "(livrat din nou)". Au urmat `test-4`, `test-5` si `test-6`.

![test-3 este livrat din nou](images/lab13/ex2-mesaj-livrat-din-nou.png)

## 5. Exercitiul 3 - Publish/Subscribe prin RabbitMQ

Cache-ul este in memoria procesului, deci fiecare instanta a aplicatiei are cache-ul ei. Fara broker, o modificare facuta pe o instanta nu ar fi vazuta de cealalta pana la expirarea cache-ului (60 de secunde).

Fluxul este:

```text
update -> SubscriptionPlanUpdated -> SubscriptionPlanUpdatedForwarder
       -> exchange fanout "events.subscription-plans"
       -> cate o coada temporara pentru fiecare instanta
       -> fiecare instanta isi goleste cache-ul
```

- `SubscriptionPlanUpdatedForwarder` este un consumator in proces care trimite evenimentul la RabbitMQ. Metoda `update` nu a fost modificata.
- `PlanEventsSubscriber` creeaza coada instantei si asculta evenimentele. Este pornit din `instrumentation.ts`, echivalentul lui `Application_Start`.
- Consumatorul de cache nu mai este inregistrat in proces. Este folosit acum de `PlanEventsSubscriber`, cand vine evenimentul de la broker.
- In Next.js, codul de pornire si rutele API sunt incarcate separat. Am pastrat cache-ul in `globalThis`, ca ambele sa foloseasca acelasi cache.

**Verificare:** am pornit aplicatia pe porturile 3000 si 3001. Exchange-ul are doua cozi legate, cate una pentru fiecare instanta:

![Exchange-ul fanout cu doua cozi](images/lab13/ex3-bindings.png)

Am modificat un plan pe instanta de la portul 3000. `subscription_plan.cache_invalidated` a aparut in ambele terminale, la aceeasi ora (13:26:09.431), iar `subscription_plan.updated` doar pe 3000, unde s-a facut modificarea.

![Ambele instante isi golesc cache-ul](images/lab13/ex3-doua-instante.png)

Dupa reincarcarea paginii de pe portul 3001, pretul nou a aparut imediat.

### Raspunsuri la intrebari

**Ce se intampla daca ambele instante folosesc aceeasi coada, cu nume fix? Care este legatura cu Exercitiul 2?**

Fiecare eveniment ar ajunge la o singura instanta, nu la amandoua. Cealalta ar pastra datele vechi pana la expirarea cache-ului. Ar fi exact situatia de la Exercitiul 2, competing consumers: consumatorii aceleiasi cozi isi impart mesajele. Acolo este ce ne dorim, pentru ca emailul trebuie trimis o singura data. Aici fiecare instanta trebuie sa afle, deci are nevoie de coada ei. Exchange-ul fanout copiaza mesajul in cozi diferite, nu intre consumatorii aceleiasi cozi.

**De ce autoAck este true aici si false la Exercitiul 2? Ce garantie de livrare obtinem?**

In `amqplib`, optiunea se numeste `noAck`.

- **Exercitiul 2, `noAck: false`, at-least-once:** mesajul este sters din coada doar dupa confirmare. Daca Workerul se opreste, mesajul este livrat din nou, cum s-a vazut la `test-3`. Nu se pierde, dar poate fi procesat de doua ori, de exemplu daca Workerul se opreste dupa trimiterea emailului, dar inainte de ack.
- **Exercitiul 3, `noAck: true`, at-most-once:** mesajul este considerat livrat imediat ce a fost trimis. Daca instanta se opreste atunci, mesajul se pierde. Este acceptabil, pentru ca odata cu instanta dispare si cache-ul ei, iar in rest datele vechi expira dupa cel mult 60 de secunde.

Garantia at-least-once incepe dupa ce mesajul a ajuns in coada. Daca RabbitMQ este oprit cand se trimite comanda, emailul se pierde. Solutia ar fi modelul Transactional Outbox din bibliografia laboratorului, pe care nu l-am implementat.

## 6. Message Queue vs. Publish/Subscribe

| | Message Queue (Exercitiul 2) | Publish/Subscribe (Exercitiul 3) |
|---|---|---|
| Mesajul | comanda: `SendWelcomeEmail` | eveniment: `SubscriptionPlanUpdated` |
| Cine il primeste | un singur Worker | toate instantele abonate |
| Ce am observat | 6 comenzi impartite 3 si 3 | un eveniment, cache golit pe 3000 si 3001 |
| Cozi | una comuna, durabila, cu nume fix | cate una temporara pentru fiecare instanta |
| Daca nu asculta nimeni | mesajele asteapta (6 la Ready) | mesajul se pierde |
| Confirmare | manuala, dupa procesare | automata, la livrare |
| Garantie | at-least-once | at-most-once |
| Mesaje esuate | ajung in DLQ | se scriu in log |
| Potrivit pentru | o treaba care trebuie facuta o data | anuntarea tuturor celor interesati |

## 7. Testare

Pentru testele marcate cu * trebuie sa fie pornit RabbitMQ:

```bash
npx tsx tests/eventPublisher.ts
npx tsx tests/subscriptionPlanConsumers.ts
npx tsx tests/usersController.ts
npx tsx tests/commandSender.ts                     # *
npx tsx tests/subscriptionPlanUpdatedForwarder.ts  # *
npx tsx tests/planEventsSubscriber.ts              # *
```

## 8. Concluzii

Dupa acest laborator, serviciul de planuri doar anunta ca un plan s-a modificat, iar reactiile sunt separate de el. Astfel am putut trimite evenimentul prin RabbitMQ fara sa modific metoda `update`.

Coada este potrivita pentru o operatie care trebuie executata o singura data, iar exchange-ul fanout pentru un anunt care trebuie sa ajunga la toate instantele.

O limitare este ca aplicatia depinde acum de RabbitMQ pentru golirea cache-ului la modificarea unui plan. Daca brokerul este oprit, planul se salveaza, dar lista poate arata datele vechi cel mult 60 de secunde.
