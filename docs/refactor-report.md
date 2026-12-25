# Refactor report: Meal & Insulin Log

Date: 2026-12-25. Scope: all of `src/`, `tests/`, `supabase/migrations/`, build and CI configuration, at commit `35c1975`.

Method: I read every source file. I counted duplication with `grep`. I did not run the build or the tests (`node_modules` is empty in this checkout), so each defect in section 4 is read from the code and is not reproduced in a browser.

---

## 1. Summary

The layering is correct and worth keeping. The domain is pure, the ports are narrow in intent, and only the adapter knows Supabase. The problem is not the architecture on paper. The problem is that three things have no home, so they collected in the wrong places:

1. **Application state, routing and screen control have no layer.** All three live in one 1,847-line closure in `src/main.ts`. It holds 46 mutable variables.
2. **Shared primitives have no module.** Dates, number text, number parsing, sort order and food-name normalisation are copied into each file that needs them. Date parsing alone exists in 8 files.
3. **The UI has no component kit.** Each screen builds its DOM from 122 raw `document.createElement` calls and its own private helpers.

The cost shows in the history. `main.ts` and `theme.css` each changed in 31 of 143 commits. Almost every feature touched both.

**Recommended direction:** keep the hexagonal shape, add an application layer (state store, route codec, one controller per screen), merge the duplicated primitives, split the store port, and build a small UI kit. Do it in five phases behind the existing acceptance suite. A renderer change (lit-html) is optional and comes last.

**The numbers**

| Measure | Value |
|---|---|
| TypeScript in `src/` | 8,212 lines in 28 files (2,163 are comments, 26%) |
| `src/main.ts` | 1,847 lines, one function, 46 `let`, 52 `render()` calls |
| `src/ui/theme.css` | 1,808 lines, one file |
| Acceptance specs | 14 files, 8,079 lines |
| Unit tests | 0 (Vitest is installed, `test:unit` finds nothing) |
| Linter or formatter | none |
| CI | build and deploy only; no test runs before a publish |

---

## 2. What is good. Keep it.

Do not lose these in the refactor.

- **Dependency direction is correct.** `domain/` imports nothing outside itself. `ui/` and `main.ts` import ports, never the adapter internals. Only `adapters/supabase/` imports the SDK.
- **Outcomes are values, not exceptions.** Each port call returns a discriminated union (`loaded | retry | session-ended`). Callers cannot forget a failure case without the compiler saying so.
- **Drafts hold text; recordings hold numbers.** `MealDraft` → `mealRecording()` parses one time, at the boundary. A refused draft cannot become a recording.
- **Ownership is in Postgres only.** No `user_id` filter in the client. Row-level security decides.
- **Rules are published as data.** `data-change-band`, `data-level-band` and `data-entry` attributes make the rules testable without colour checks.
- **Accessibility is designed in.** Each control has an accessible name that says what it opens.
- **The acceptance suite tests the built bundle against real Postgres.** That is a strong safety net for a refactor.
- **Strict compiler settings.** `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`.

---

## 3. Findings

Severity: **High** = blocks new features or hides defects. **Medium** = slows each change. **Low** = hygiene.

### 3.1 Application layer: `src/main.ts` (High)

`start()` at `src/main.ts:98` is one closure that does five jobs:

| Job | Where |
|---|---|
| Composition root | `main.ts:99-102` |
| State store (46 `let` variables) | `main.ts:108-279` |
| Router: hash codec, history stack, scroll restore | `main.ts:606-898` |
| Controllers for 8 screens | `main.ts:281-556`, `900-1656` |
| Session lifecycle | `main.ts:1658-1844` |

**Problem A: the state permits impossible combinations.** `screen` is a string (`main.ts:117`) and each screen's data is a separate nullable variable. `signedInScreen()` (`main.ts:558`) must check `screen === 'meal' && mealDraft !== null`. When the pair does not agree, it falls through to Today with no message.

**Problem B: reset is a hand-kept list, in three copies.** `clearTransient` (`main.ts:714`), `endSession` (`main.ts:1658`) and `showAccount` (`main.ts:1745`) each list the variables to clear. `mealDraft = null` occurs 10 times. `formMessage = null` occurs 26 times. A new variable must be added to all three lists by memory. One is already missed: see defect D2.

**Problem C: the route is written and read by two separate functions.** `routeFor()` (`main.ts:625`) builds the hash. `applyRoute()` (`main.ts:748`) parses it. They share no definition. Four flags coordinate them: `replaceNextEntry`, `routeResolved`, `restoringRoute`, `pendingRoute`. A third place writes a route string by hand (`src/ui/day-log.ts:137`) and it is already wrong: see defect D3.

**Problem D: one failure policy, copied 12 times.** Each load function repeats `if (outcome.kind === 'session-ended') { await endSession(...); return; }`.

**Problem E: three different guards against a stale response, and some loads have none.** `readToken`, `lookupToken` and `historyToken` are counters. `openNight` and `logSlot` compare dates. `openMealDetail` (`main.ts:1303`) and `loadMealHistory` have no guard.

**Problem F: the same data is fetched and held four ways.** `logStore.mealHistory()` fills `mealHistory`, `lookupMeals` and `detailInstances` separately. `historyWindow` reads the same meals again in another shape. Each form open and each detail open reads the full history again.

**Problem G: names no longer say what the function does.** `editMealFromHistory` also serves Today and cold URLs. `backToDay`, `leaveForm` and `backToMeal` are all `window.history.back()`. The comment at `main.ts:919-924` describes `openNight` but sits above `loadHistory`.

**Cost of change today.** To add one screen you edit 10 places in `main.ts`: the `screen` union, new `let` variables, a screen builder, `signedInScreen`, `routeFor`, `applyRoute`, `clearTransient`, `endSession`, `showAccount`, `goTo`. That is the Open/Closed principle broken in its plainest form.

### 3.2 Domain: duplicated primitives (High)

The rules are correct and pure. The helpers under them are copied.

| Primitive | Copies | Where |
|---|---|---|
| Parse `'YYYY-MM-DD'` to a local `Date` | 8 files | `entry`, `meal-draft`, `night`, `meal-identity`, `history`, `food-lookup`, `ui/shell`, `ui/meal-form`; plus `localDateOf` in `main.ts:617`, a copy of `localToday` |
| "60 reads as 60, not 60.00" | 6 | `amountText` (`entry.ts:131`, `ui/meal-detail.ts:75`), `numberText` (`food-lookup.ts:58`), `doseText` (`number-entry.ts:46`), `fieldText` (`meal-draft.ts:102`, `night.ts:88`) |
| Parse typed text to a number / to whole mg/dL | 3 each | `meal-draft.ts:214`, `night.ts:121`, `expected-after.ts:86` |
| `TIME_PATTERN`, `atLocalTime` | 2 each | `meal-draft.ts`, `night.ts` |
| Change = after − before | 6 | `entry.ts:172`, `food-lookup.ts:146`, `nearest-lookup.ts:47` and `:218`, `meal-identity.ts:107`, `expected-after.ts:142` |
| Newest-first comparator | 3 identical, 2 variants | `meal-identity.ts:63`, `food-lookup.ts:112`, `expected-after.ts:115` |
| Food-name normalisation | 4 | `food-catalogue.ts:48`, `food-lookup.ts:93`, `history.ts:455`, `meal-identity.ts:44` |
| Weekday and month names | 3 tables | `night.ts:226`, `food-lookup.ts:30`, `history.ts:236` |

Two of these are more than tidiness:

- **Food-name normalisation is the product's identity rule.** "Same food" decides meal identity, catalogue ownership, lookup and search. It has four client copies and a fifth in SQL (`lower(btrim(name))`). If one copy changes, two screens disagree about which meals are the same.
- **Date text has two strategies for one format.** `lookupDateText` (`food-lookup.ts:52`) builds `'Thu 10 Sep'` from a fixed table. Its comment says `toLocaleDateString` must not be used because the result changes with the locale. `instanceDateText` (`meal-identity.ts:76`) builds the same text with `toLocaleDateString`. The expected-after panel uses the second one.

### 3.3 Domain: one row, four types (High)

One `meals` row maps to four domain types, each with its own mapper and `select` string in the adapter:

| Type | Has `eatenOn` | Dose | Foods | Note, exercise |
|---|---|---|---|---|
| `Meal` (`entry.ts:76`) | **no** | yes | portions | yes |
| `MealInstance` (`meal-identity.ts:30`) | yes | yes | portions | no |
| `RecentMeal` (`recent-readings.ts`) | yes | no | names only | no |
| `MorningMeal` (`night.ts:184`) | yes | no | none | no |

`Meal` drops `eaten_on` even though the query selects it (`log-store.ts:101`). That causes defect D5.

The same split repeats on the output side. `MealCard`, `InstanceRow`, `LookupResult` and `NearestResult` all carry `dose`, `before`, `after`, `change {text, band}`. Five functions build them (`mealCard`, `instanceRow`, `resultOf` ×2, `startResultOf`). They format `before` three different ways (`amountText`, `String`, `numberText`).

`nearest-lookup.ts` has "by change" and "by start" as two full copies of one algorithm. The file comment says so: "one idea asked of two quantities". A third lookup kind would be a third copy.

### 3.4 Domain: cohesion and leftovers (Medium)

- **`entry.ts` is the domain's "utils".** It holds vocabularies, entities, text formatting, date arithmetic and the Today view model (`dayCards`).
- **Presentation copy lives in the domain.** Accessible names, captions and headings (`OPEN_NIGHT_LABEL`, `LEVEL_CAPTION`, `VIEWING_MARK`, `LOOKUP_INVITATION`) sit beside rules. `history.ts` is 566 lines because it is a rule module and a view model at once.
- **The legend repeats the band thresholds as text.** `history.ts:542-559` says `'70 ~ 140'`. `band.ts` says `<= 140`. The architecture brief records that these thresholds already changed once. The next change must edit both by hand.
- **Dead code from the removed number pad.** `number-entry.ts` exports `appendDigit`, `deleteLastDigit`, `chipValue`, `CLEARED`, `DIGITS`, `MAX_GLUCOSE_DIGITS`. Nothing imports them. `recent-readings.ts` is named for the removed chips and now holds a History type.
- **Other unused exports.** `emptyDayLog`, `emptyHistoryWindow`, `foodDraftRefusal`, `NO_FOOD_TYPE_REFUSAL`, `earliestRecordedDate` (used only in its own file). `nightColumnHeader(_view)` ignores its parameter. The `ready` flag in `ui/lookup.ts:73-75` is always `true`. `RecentMeal` is imported and unused in `ports/log-store.ts:5`.
- **Primitive types.** `IsoDate` is an alias of `string`, so any string is a date. Ids, mg/dL and units are bare `string` and `number`. `applyRoute` puts an unchecked URL segment into `date` (`main.ts:858`).
- **Two ways to say "absent".** `NightInsulin.foods?` (absent means empty) and `MealDraft.copiedFrom?: … | null` (absent means null).

### 3.5 Port and adapter (High)

- **`LogStore` is one interface with 9 methods** for meals, nights, the catalogue and the History read (`ports/log-store.ts:109`). Interface Segregation: the food screen depends on night writes it never calls.
- **Eight identical failure mappers.** `toFailure`, `toSaveFailure`, `toNightFailure`, `toWindowFailure`, `toHistoryFailure`, `toHistoryWindowFailure`, `toMealFailure`, `toCatalogueFailure` have the same body. Only the return type differs. Nine methods repeat the same `try { … } catch { return retry }`.
- **Rows are typed `unknown` and cast by hand.** `String(row.slot) as MealSlot`. A renamed column compiles and fails at run time. Supabase can generate these types.
- **Writes are not atomic.** A new meal is 2 requests with a manual undo (`log-store.ts:221`). An update is 4 (`log-store.ts:244`). A night save has 5 branches (`log-store.ts:547`). See defect D6.
- **User-facing sentences are chosen in the adapter.** Outcomes carry `message: string`. `UNREACHABLE_SERVER` and `SESSION_ENDED` live in `ports/identity.ts` but the log store uses them too.
- **No clock port.** `localToday()` reads `new Date()` inside UI code (`ui/meal-form.ts:258`) and in 17 places in `main.ts`.

### 3.6 UI (Medium)

- **No shared kit.** `element()` is defined 3 times (`history`, `lookup`, `meal-detail`). `recorded()` is defined 3 times with 3 signatures. The "notice + Try again" block is written 3 times. A labelled input is built about 8 ways. A pressed-state chip is built 4 ways (`chooser`, `slotPills`, `windowChips`, `tabStrip`). The `before → after change` line is built 4 times.
- **`meal-form.ts` is also the field library.** `night-form.ts` and `food-form.ts` import `numberField`, `choiceGroup`, `notice`, `formScreen` and `foodList` from a sibling screen.
- **Two render mechanisms and two sources of truth.** `render()` replaces the whole tree. That destroys focus, so typing handlers change state and do not render. Screens then keep shadow state to stay live: `live` in `meal-form.ts:414`, `typed` in `food-form.ts`, and four hand-written panel repaints in `lookup.ts` and `history.ts`. This rule ("structural changes render, typing does not") is the source of most comments in `main.ts`.
- **`ShellState` encodes its mode in optional fields.** `form?`, `heading?`, `tab?` and optional handlers select one of three frames (`shell.ts:214-219`). It should be a union: `day | section | form`.
- **One stylesheet.** 1,808 lines. The tokens at the top are good (266 `var()` uses). The rest is one section per screen, with chip styles repeated per screen. `index.html` links it by source path.
- **`index.html` loads fonts from Google's CDN.** That is a third-party request from a health log, and the app needs the network for its typeface. Self-hosting removes both.

### 3.7 Tests and tooling (High)

- **The pyramid is upside down.** The domain was written as pure functions "testable without a browser". No unit test exists. `median`, the band limits, the identity key and the expected-after rule are checked only through a browser, Docker and Postgres.
- **Spec helpers are copied.** `signIn`, `openPhone`, `scrollsHorizontally` and `PHONE_VIEWPORT` appear in all 14 specs. `localTime` and `localDateOnly` in 13. `textOf` in 12. `seedMeals` in 6. `history-grid.spec.ts` is 1,923 lines.
- **CI does not test.** `.github/workflows/pages.yml` builds and publishes on each push to `main`. Nothing runs the suite first.
- **No linter, no formatter, no dead-code check.** `noUnusedLocals` and `noUnusedParameters` are off. That is why the unused import and exports in 3.4 exist.
- **The layer rule is a convention.** Nothing stops `domain/` from importing `ui/`.

### 3.8 Documentation (Low)

- `docs/product/architecture/brief.md` is 1,300 lines, append-only, and the most-changed file in the repository (49 commits). Earlier sections are overruled by later "Revised" notes. Value 5 describes a number pad in full, then a note removes it. A reader cannot learn the current design from it without reading all of it.
- Code comments carry delivery history ("value 4", "Measured otherwise", "revised 2026-09-30"). 28% of `main.ts` is comment. Much of it explains state coordination that a better structure would make unnecessary.

---

## 4. Defects found on the way

Each one comes from a structural finding above. I read them in the code. I did not reproduce them.

| # | Defect | Evidence | Structural cause |
|---|---|---|---|
| D1 | `meal_foods.food_id` is never written by the app. The catalogue's "last eaten" comes from that link, so the offer order does not follow what you eat after migration 0003. | `foodLines` (`log-store.ts:190`) sends no `food_id`. `FOOD_SELECT` (`log-store.ts:408`) reads uses through it. `grep food_id src/` finds nothing. | The draft and recording types carry a food's name, not its catalogue id. |
| D2 | The History food search text stays when the account changes. Account B sees account A's search word. | `historyQuery` (`main.ts:163`) is absent from `endSession` and `showAccount`. | Hand-kept reset lists (3.1 B). |
| D3 | The Today card link points at the edit form. A tap opens the detail, but "open in new tab" or a copied link opens Edit. | `day-log.ts:137` writes `#meal/<id>`. `routeFor` uses `#meal/<id>` for the edit form and `#detail/<id>` for the detail (`main.ts:631-646`). | Route strings written by hand in three places (3.1 C). |
| D4 | A lost response on save says "Cannot reach the server. Try again." The brief requires "Could not confirm the save. Check Today before saving again." and no retry prompt, because a second save duplicates the meal. | `log-store.ts:540-544`. `grep "Could not confirm" src/` finds nothing. | One generic `retry` outcome for read and write failures. |
| D5 | Editing a meal from its own URL records it against the local date of its timestamp, not its stored `eaten_on`. If the device timezone changed since the meal was recorded, the edit can move the meal to another day. | `main.ts:1133` uses `localDateOf(found.meal.eatenAt)`. The brief's rule: select on the date column, never the timestamp. | `Meal` has no `eatenOn` (3.3). |
| D6 | A meal update can leave doubled foods. New foods are inserted, then old ones deleted. If the delete fails, both sets remain and the outcome is `retry`. A second save inserts a third set. | `log-store.ts:257-264`. | Multi-request writes with no transaction (3.5). |
| D7 | Two quick taps on two meals can show the wrong detail: the slower response wins. A hand-typed `#today/<text>` goes to the database unchecked and reports "Cannot reach the server". `#today/<future date>` is accepted although the stepper refuses the future. | `openMealDetail` (`main.ts:1303`) has no token. `main.ts:856-861`. | Inconsistent guards (3.1 E), unvalidated route segments (3.4). |

---

## 5. SOLID and DRY, mapped

| Principle | State | Main breaches |
|---|---|---|
| **S**ingle responsibility | Broken at the centre | `main.ts` (5 jobs). `entry.ts` (5 concerns). `meal-form.ts` (a screen and the field kit). `history.ts` (rules and view model). |
| **O**pen/closed | Broken | A new screen edits 10 places in `main.ts`. A new lookup kind adds 2 state fields, 2 handlers, 3 reset lines and a copied algorithm. |
| **L**iskov | Not applicable | No inheritance. The related risk is optional fields that change meaning (3.4, 3.6). |
| **I**nterface segregation | Broken | `LogStore` (9 methods). `ShellHandlers` and `ShellState` with mode-selecting optionals. |
| **D**ependency inversion | **Good** | Keep. Add a clock port. Move user copy out of the adapter. |
| **DRY** | Broken in helpers | See the table in 3.2, the four meal types in 3.3, the 8 failure mappers in 3.5, the UI helpers in 3.6, the spec helpers in 3.7. |

---

## 6. Target architecture

Same four rings. One new layer (`app/`). Shared primitives get a home.

```
src/
  main.ts                      # ~40 lines: build adapters, store, router; mount
  app/
    state.ts                   # AppState union, Async<T>
    store.ts                   # get / update / subscribe
    session.ts                 # account change replaces the whole signed-in state
    run.ts                     # one place that handles session-ended and stale replies
    router/
      route.ts                 # Route union + parse() + format()   <- one codec
      navigator.ts             # push / replace / back / popstate / scroll state
    screens/                   # one controller per screen
      today.ts  meal-form.ts  food-form.ts  night-form.ts
      meal-detail.ts  history.ts  lookup.ts
      index.ts                 # the registry: route name -> screen module
  domain/
    shared/
      iso-date.ts              # parse, format parts, shift, today(clock), atLocalTime
      numbers.ts               # parseNumber, parseGlucose, numberText
      food-name.ts             # normalise(): the one identity rule
      order.ts                 # newestFirst, byClockTime
    model/
      meal.ts                  # ONE Meal type (with eatenOn), FoodPortion, vocabularies
      night.ts  food.ts
    drafts/
      meal-draft.ts  night-draft.ts  food-draft.ts
    rules/
      band.ts                  # thresholds as data; legend derives from them
      readings.ts              # change(), one MealReadings view model
      meal-identity.ts  expected-after.ts  night-mornings.ts
      history-grid.ts  lookup-by-food.ts  lookup-nearest.ts
  ports/
    failure.ts                 # Failure union with reason codes
    meal-store.ts  night-store.ts  food-catalogue.ts  identity.ts  clock.ts
  adapters/supabase/
    client.ts  database.types.ts (generated)  guard.ts  rows.ts
    meal-store.ts  night-store.ts  food-catalogue.ts  identity.ts
  ui/
    kit/                       # el, field, chips, notice, async-section, readings, card
    copy.ts                    # user-facing sentences, keyed by reason code
    shell.ts
    screens/                   # pure views: (state, handlers) -> DOM
    styles/                    # tokens.css, base.css, one file per component
```

### 6.1 State: make wrong states impossible

```ts
type Async<T, E = string> =
  | { kind: 'loading' }
  | { kind: 'loaded'; value: T }
  | { kind: 'failed'; message: E };

type AppState =
  | { kind: 'signed-out'; signIn: SignInState; asked: Route | null }
  | { kind: 'signed-in'; account: Account; records: Records; screen: Screen };

type Screen =
  | { kind: 'today'; date: IsoDate; log: Async<DayLog> }
  | { kind: 'meal-form'; origin: Origin; draft: MealDraft; food: FoodEditor | null;
      history: Async<readonly Meal[]>; message: string | null; saving: boolean }
  | { kind: 'night-form'; origin: Origin; draft: NightDraft; /* … */ }
  | { kind: 'detail'; origin: Origin; meal: Async<Meal>; instances: Async<readonly InstanceRow[]> }
  | { kind: 'history'; view: HistoryView; query: string; scroll: number; grid: Async<HistoryWindow> }
  | { kind: 'lookup'; question: LookupQuestion; meals: Async<readonly Meal[]> };
```

What this removes:

- `screen === 'meal' && mealDraft !== null` checks. A meal-form screen always has its draft.
- `clearTransient`, and the reset blocks in `endSession` and `showAccount`. Moving to another screen drops the old screen's data. Signing out drops the whole signed-in object. Defect D2 cannot occur.
- `DayLogState`, `HistoryState`, `LookupState`, `NightHistory`. They are four copies of `Async<T>`.
- `formSection` and `detailSection`. `origin` belongs to the screen that needs it.

### 6.2 Route: one codec

```ts
type Route =
  | { name: 'today'; date: IsoDate }
  | { name: 'meal-new'; date: IsoDate; slot: MealSlot }
  | { name: 'meal-edit'; id: MealId }
  | { name: 'meal-detail'; id: MealId; origin?: 'history' | 'lookup' }
  | { name: 'night'; date: IsoDate }
  | { name: 'history' }
  | { name: 'lookup'; tab: LookupTab };

export const parse  = (hash: string): Route | null => /* validates each segment */;
export const format = (route: Route): string      => /* the only writer of '#…' */;
```

One unit test covers the pair: `parse(format(r))` equals `r` for each route. Links use `format()`, so D3 cannot occur. `parse()` rejects a bad date, so the unchecked segment in D7 cannot occur.

### 6.3 Screens: a registry, not a switch

```ts
type ScreenModule<R extends Route, S extends Screen> = {
  open:  (route: R, ctx: Ctx) => Promise<S>;        // read what the screen needs
  frame: (state: S) => Frame;                        // day | section | form
  view:  (state: S, act: Actions<S>) => HTMLElement; // pure
  route: (state: S) => R;
};
```

Adding a screen becomes: one file in `app/screens/`, one view in `ui/screens/`, one line in the registry, one case in `Route`. Nothing in the existing screens changes.

### 6.4 One failure policy

```ts
// ports/failure.ts
type Failure =
  | { kind: 'unreachable' }      // nothing was sent or nothing came back: safe to repeat a READ
  | { kind: 'unconfirmed' }      // a WRITE was sent and the reply was lost: do not repeat blindly
  | { kind: 'session-ended' }
  | { kind: 'refused'; reason: 'meal-not-saved' | 'food-already-owned' | /* … */ };

// app/run.ts — every controller call goes through this
const run = async <T>(call: Promise<Result<T>>, ticket: Ticket): Promise<T | Stopped> => /* … */;
```

`run` handles `session-ended` once (12 copies become 1) and discards a reply whose screen is no longer current (3 token counters become 1, and every load is covered). The adapter gets one `guard()` wrapper in place of 8 mappers and 9 `try/catch` blocks. `ui/copy.ts` maps reason codes to sentences. `unconfirmed` implements the brief's Indeterminate outcome (D4).

### 6.5 One meal, one readings view

- One `Meal` type with `eatenOn`. One `select`, one mapper. History and the night list read the fields they need from it. D5 cannot occur.
- One `MealReadings` view model: `{ dose, before, after, change: { text, band } | null }` from one function. The Today card, the instance row and the three lookup results all use it. One `ui/kit/readings.ts` draws it.
- One `nearestBy(quantity, windows)` for "by change" and "by start".
- Band thresholds as data in `band.ts`. `changeBand`, `levelBand` and the legend text all derive from that table.
- Branded types: `IsoDate`, `MealId`, `Mgdl`, `Units`. Each has one constructor that validates.

### 6.6 Ports and writes

- Split `LogStore` into `MealStore`, `NightStore`, `FoodCatalogue`. Each screen controller receives only what it calls.
- A `Records` cache in the signed-in state holds the meal history once. A save invalidates it. Forms, detail, lookup and History stop reading the whole record on each open.
- Generate `database.types.ts` with `supabase gen types typescript`. Type the client as `SupabaseClient<Database>`. Row casts go away.
- Atomic writes: two Postgres functions, `save_meal(jsonb)` and `save_night(jsonb)`, declared `security invoker` so row-level security still applies. One request, one transaction. The night save uses the existing `unique (user_id, night_on)` with `on conflict`. D6 cannot occur, and about 150 lines of compensation code leave the adapter.
- Carry `foodId` on `FoodDraft` and `FoodRecording`, and write `food_id` (D1).

### 6.7 UI kit

```ts
// ui/kit/el.ts
el('p', { class: 'card__dose', entry: true, text: dose });
el('button', { class: 'chip', pressed: on, label: 'Window', onClick });

// ui/kit: field(), chips(), notice(), retry(), asyncSection(), readings(), card()
```

`asyncSection(state, { loaded })` draws Loading, the failure with "Try again", or the content. That block exists 3 times now. `chips()` replaces the 4 pressed-button builders. CSS moves beside each kit part and each screen, imported from TypeScript so Vite bundles it. `tokens.css` stays as it is.

---

## 7. Roadmap

Each phase leaves the app working and the acceptance suite green. Each phase is one or more Requests. Under your nWave rules, a structural change with no change to what the oracle asserts is a new Request through the spine that binds the committed oracles. A defect in section 4 is `/nw-bugfix`.

### Phase 0: Safety net and tooling. Effort: small. Risk: none.

1. Add `ci.yml`: typecheck, lint and unit tests on each push; the acceptance suite on pull requests. Make `pages.yml` depend on it.
2. Add Biome (or ESLint + Prettier). Turn on `noUnusedLocals` and `noUnusedParameters`.
3. Add `knip` for unused exports and `dependency-cruiser` with one rule set: `domain` imports only `domain`; `ports` imports `domain`; `ui` never imports `adapters`.
4. Delete the dead code in 3.4.
5. Write Vitest unit tests for the domain as it is now: `band`, `meal-identity`, `expected-after`, `food-lookup` (`median`, `meanOf`), `nearest-lookup`, `night` (`morningReading`), `history` (`historyDates`, cells), `meal-draft`. These pin behaviour before anything moves. They run in seconds.
6. Move the copied spec helpers into `tests/support/` as Playwright fixtures (`test.extend`) and page objects (`TodayPage`, `MealFormPage`, `HistoryPage`).

### Phase 1: Domain consolidation. Effort: medium. Risk: low.

1. Create `domain/shared/` (`iso-date`, `numbers`, `food-name`, `order`). Replace the copies one module at a time.
2. One date-text module with the fixed tables. Decide per label whether it is fixed or locale-driven, and write that down once.
3. One `Meal` type. Remove `MealInstance`, `RecentMeal`, `MorningMeal`. (Fixes D5 on the way: route that part as a bugfix.)
4. One `MealReadings` view model. One `nearestBy`.
5. Band thresholds as data; derive the legend.
6. Split `entry.ts` into `model/`, `shared/` and the Today view model.

### Phase 2: Ports and adapter. Effort: medium. Risk: medium (touches writes).

1. `Failure` union, `guard()` wrapper, reason codes, `ui/copy.ts`. (D4.)
2. Generated database types.
3. Split `LogStore` into three ports. Add `Clock`.
4. `save_meal` and `save_night` as SQL functions in a new migration. (D6.) This changes the brief's "no API layer of our own" only in letter: it is still PostgREST and row-level security. It needs your decision: see section 8.
5. Write `food_id`. (D1.)

### Phase 3: Application layer. Effort: large. Risk: medium. Highest value.

Use the strangler method. `main.ts` shrinks one piece at a time and stays in charge until the last piece moves.

1. Extract `router/route.ts` (pure codec) with its round-trip test. Make `routeFor`, `applyRoute` and the Today card link use it. (D3, part of D7.)
2. Extract `navigator.ts`: the four flags and the scroll state become one small state machine with unit tests for "first screen replaces", "Back after sign-out", "reload on a meal URL".
3. Add `Async<T>` and `run()`. Convert the load functions. (Rest of D7.)
4. Introduce `AppState` and the store. Move screens in this order, simplest first: Lookup, History, Today, meal detail, night form, meal form with the food editor.
5. Move the session logic to `session.ts`. Delete `clearTransient` and the two reset blocks. (D2.)
6. Add the `Records` cache.

`main.ts` ends near 40 lines.

### Phase 4: UI kit and styles. Effort: medium. Risk: low.

1. Build `ui/kit/`. Convert one screen at a time. The DOM output must stay the same, so the oracles do not change.
2. Make the shell frame a union: `day | section | form`.
3. Split `theme.css`. Self-host the two fonts.

### Phase 5 (optional): Declarative renderer. Effort: large. Risk: medium.

Replace hand-built DOM and `replaceChildren` with lit-html. See decision 1 below.

### Order and gain

| Phase | Removes | Unlocks |
|---|---|---|
| 0 | dead code, copied spec helpers | safe refactoring; fast feedback |
| 1 | about 25 copied helpers, 3 meal types | one place per rule |
| 2 | 8 mappers, about 150 lines of write compensation | atomic saves; typed rows |
| 3 | 46 variables, 3 reset lists, 4 route flags | a new screen is 2 new files and 2 lines |
| 4 | about 100 `createElement` calls, repeated blocks | a new control is one kit call |

---

## 8. Decisions that are yours

These change a recorded decision in the brief, or trade one cost for another.

### Decision 1: the renderer

**Context.** The brief says "No UI framework. A screen is a pure function from state to a DOM subtree, so every rule stays testable without a renderer." The rules are all in `domain/` now, so that reason is met with or without a renderer. The present cost is shadow state and two update paths (3.6).

**Recommendation.** Finish phases 0 to 4 first. Then adopt lit-html, and only if forms are still awkward.

| Option | Result | Risk |
|---|---|---|
| A. Stay vanilla, with the kit | No new dependency. Shadow state stays, but in fewer places. | You keep maintaining a small hand-made renderer. |
| B. lit-html (about 3 kB) | Screens stay pure functions that return a template. Re-render keeps focus, so shadow state and "typing does not render" both go away. | One dependency. Each screen is rewritten once. Oracles that check focus need care. |
| C. Preact with signals (about 5 kB) | Components with local state. The largest ecosystem and the most familiar model. | JSX build setup. The largest rewrite. More than this app needs today. |

### Decision 2: transactional saves in SQL

**Context.** A meal and its foods are written in 2 to 4 requests with manual undo. D6 follows from that.

**Recommendation.** Option A.

| Option | Result | Risk |
|---|---|---|
| A. `save_meal` / `save_night` SQL functions, `security invoker` | One request, one transaction. Less client code. | Some write logic moves to SQL. The local stack needs a new migration. |
| B. Keep multi-request writes, make them idempotent (client-made ids, delete-then-insert by meal id) | No SQL logic. | Still not atomic. A failure between requests can still leave a half-written meal. |

### Decision 3: where user-facing copy lives

**Context.** Labels and sentences are in `domain/`, `ports/` and `ui/`.

**Recommendation.** Option A. It is the cheaper one and it fixes the adapter problem.

| Option | Result | Risk |
|---|---|---|
| A. Reason codes in ports; sentences for failures in `ui/copy.ts`; rule-bound text (reasons in expected-after, legend words) stays in the domain view models | Small move. The adapter stops choosing words. | Copy is still in two layers. |
| B. All copy in one `copy.ts` | One file to translate or reword. | A large mechanical change. Domain view models then return keys, which makes their tests less readable. |

---

## 9. What not to change

- Do not add a state library, a router library or a data-fetching library. The store, the codec and the cache in section 6 are about 200 lines together.
- Do not add pagination or a server. The brief's choice to read one or two people's whole record is sound. Cache it; do not page it.
- Do not move rules into SQL beyond the two save functions. Meal identity and the lookups belong in the domain.
- Do not rewrite the acceptance specs. Move their helpers and leave their assertions.
- Do not combine phases. Phase 3 without phase 0 has no fast safety net.

---

## 10. Suggested first three Requests

1. **Phase 0, items 1 to 5.** CI, lint, dead-code removal and domain unit tests. No behaviour changes.
2. **Bugfix D1** (write `food_id`) and **bugfix D2** (reset the History search on account change). Both are small, and both are wrong for the user today.
3. **The installable app (section 11).** It is new behaviour and does not depend on phases 1 to 4, so it can ship before them.
4. **Phase 3, item 1.** The route codec with its round-trip test, used by `routeFor`, `applyRoute` and the Today link. It fixes D3 and is the first cut into `main.ts`.

---

## 11. Installable app (PWA)

Decided 2026-12-25: the app becomes an installable Progressive Web App. It stays a static bundle on GitHub Pages. No rewrite.

### 11.1 What you get

- **The browser's own install option.** Chrome on Android shows "Install app" (or "Add to Home screen") in its menu when the page has a valid manifest, 192 px and 512 px icons, a `standalone` display mode and HTTPS. GitHub Pages gives HTTPS. This is the acceptance criterion the user stated.
- An icon on the phone's home screen.
- Full-screen launch with no browser bar.
- Fast start: the app shell loads from the device, then reads data from Supabase.
- When the phone is offline the app still opens and shows the existing "Cannot reach the server. Try again." message.

### 11.2 What it does not include

**Offline recording is a separate, later step.** A meal saved with no network needs a write queue, ids made on the device, and a rule for a save whose reply was lost. That work depends on the `unconfirmed` failure (section 6.4) and atomic saves (decision 2). Do it after Phase 2.

### 11.3 The work

| Part | Detail |
|---|---|
| Manifest | `name`, `short_name`, `display: standalone`, `start_url` and `scope` relative to the Pages base path (`/<repo>/`), `theme_color` and `background_color` from the palette (light ground `#F6F3EC`, dark ground `#141311`). |
| Icons | 192 px, 512 px, one maskable 512 px, and a 180 px Apple touch icon. These must be drawn; none exist. |
| Service worker | `vite-plugin-pwa` (Workbox). Precache the built shell only: `index.html`, the hashed JS and CSS, the fonts. |
| Fonts | Self-host Fraunces and IBM Plex Sans so the worker can cache them. This moves Phase 4, item 3 (fonts) forward. |
| `index.html` | Link the manifest. Add `theme-color` for light and dark. `viewport-fit=cover` is already there. |
| Update flow | When a new bundle is published, the worker takes over and the page reloads at the next safe moment (not while a form is open). |

### 11.4 Rules the design must keep

1. **Never cache Supabase responses.** Requests to the Supabase origin go to the network only. A cached response could show one account's readings to the next account, and row-level security cannot protect a cache on the device.
2. **An old bundle must not outlive a schema change.** The worker serves the cached JavaScript first. After a migration, an old bundle can write the old shape. The update flow above is the control; publish the migration and the bundle together.
3. **Back must keep working.** A standalone app has no browser Back button, only the device gesture. The history routing already handles this (Back from the first screen closes the app). Phase 3's navigator tests must cover it.
4. **The 14 existing specs stay green.** They run against the built bundle, so the worker will be active in them. Each Playwright context starts clean, but the first run will show if the worker changes any timing.

### 11.5 The oracle (acceptance test)

A new spec against the built bundle:

- The page links a manifest with the name, icons, `standalone` display and a start URL inside the base path.
- A service worker registers and controls the page.
- With the network off, a reload still shows the app shell: the sign-in screen with no session, or the retry message with one.
- With the network off, no reading of any account appears from a cache.
- After a new bundle is served, the next load runs the new bundle.

### 11.6 Product questions for DISCUSS

1. The name under the icon (12 characters or fewer shows in full, for example "Meals").
2. The icon design.
3. Update behaviour: reload without asking, or show "New version. Reload".

### 11.7 Route

This is new behaviour, so it is a new Request through the spine: `/nw-discuss` for the three questions, then DISTILL for the oracle, then `/nw-deliver`. Do Phase 0 first, so CI runs the new spec.
