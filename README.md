# Lexicon

English vocabulary trainer: 1000 B1–B2 words, Russian translations, IPA, contextual exercises and spaced repetition.

Website: https://vertigozz.github.io/lexicon-english/

These are the website files. Learning data is stored locally for guests and in a private Supabase account after sign-in. Personal progress, passwords, database credentials and service keys are never stored in this repository. The publishable project identifier in cloud-config.js is public; row-level security protects learning records.

Course attribution: [sources](data/sources.md).

## Module boundaries

`app.js` connects the modules and renders the selected page. It loads the exercise
and screen modules alongside the catalogs. Sign-in and authenticated direct visits to
`#speaking` can render before the learning data is ready. Authentication and
course hydration run concurrently on this route. Account writes still wait for
guest initialization. Keep the mounted media elements when updating the shell.
Settings load on demand, as does the overview after direct tutor entry. Feature modules should never import `app.js`.

- `navigation.js` manages routes, the page shell and dialogs. `events.js` delegates
  input and dispatches named actions. Register each action in one controller.
- `progress-sync.js` owns the current state, catalog startup, account changes,
  draft saves and coordination between local storage and the cloud client.
  Always read `store.state` again after a save or account change.
- `overview.js` renders the dashboard, today and roadmap. `materials.js` handles
  deck selection, catalog administration, export and restore. Shared catalog
  refresh reads IDs and revisions first. Only trust a cached revision if the
  account and the local deck sync stamp match. Call activity defers catalog
  refresh, while regular progress sync continues independently.
- `dictionary-controller.js` handles searches, filters, favorites and lookup dialogs.
- `study-controller.js` connects exercises to input, feedback and navigation.
  `speech.js` handles pronunciation, voice preferences and microphone attachment.
  Detach voice input before replacing a question.

- `learning-plan.js` reads the latest state via a getter and caches derived progress.
  Call `invalidatePlan()` after editing a deck in place.
- `study-session.js` builds tasks, records answers and finishes sessions.
  The caller saves the state and renders feedback. Scheduling stays in `core.js`.
- `vocabulary.js`, `statistics.js`, `settings.js` and `study-result.js` render
  supplied data using helpers from `ui.js`.
- `auth-session.js` handles link flags and per-tab guest and recovery state.
  The cloud client still owns sign-in and synchronization.

Run `node --test tests/*.test.mjs` with Node 22.18+ or 24+. For timing comparisons,
serve each revision locally and follow the instructions in `tests/browser.cjs`.
When changing a module, update its versioned imports, including the importing
modules up to the entry point, plus the asset list and cache name in `sw.js`.

## Progress storage

IndexedDB version 2 uses one transaction across three stores per save. The
`app` header keeps settings, the current session, sync metadata and references
to `decks` and `events`. Deck keys are [scope, deck ID]. Event keys are
[scope, position] so imported event order is preserved. An append normally
writes one new event. A reset or reordered merge can rewrite shifted positions.
Scope is either guest or the account ID.

The first read of each legacy profile replaces its full record atomically.
Close old tabs if the database upgrade is blocked. Do not downgrade the database
or clear it to roll back. Clients opening version 1 cannot read version 2.
The localStorage fallback and exported backups still use full v1 snapshots.
Use `node tests/storage-browser.cjs` with Playwright and Chromium to exercise
the migration, rollback and concurrent writes in an isolated browser context.

Treat loaded packages as immutable. To edit a package, replace it in
`state.decks` and invalidate the plan. Snapshots can reuse frozen packages
while keeping settings, sessions and learning history independent.

Automatic sync checks the server revision before downloading a document again.
A manual sync, conflict or account change reads the complete cloud record.
Uploads still use the existing versioned document and revision-checked RPC.

### Tutor startup regression check

Run `node tests/tutor-loading.cjs` with Playwright and Chromium installed.
Pass a directory containing a previous release to compare medians. The test
stubs authentication and delays the bundled word course by 1200 ms. It loads
the real local LiveKit module and checks that the call button becomes usable
before the course arrives. It never requests a microphone or starts a call.
