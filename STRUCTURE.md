# Project structure

## At a glance

```text
korean-learning-tool/
├── .github/
│   └── workflows/
│       └── pages.yml
├── .gitignore
├── README.md
├── STRUCTURE.md
├── TODO.md
├── index.html
├── package.json
├── package-lock.json
├── tsconfig.json
├── vite.config.ts
├── src/
│   ├── main.tsx
│   ├── style.css
│   ├── data/
│   │   ├── grammar.ts
│   │   ├── libraryGroups.ts
│   │   ├── intro.ts
│   │   ├── model.ts
│   │   └── words.ts
│   ├── engine/
│   │   ├── exercises.ts
│   │   ├── korean.ts
│   │   ├── mastery.ts
│   │   ├── pronunciation.ts
│   │   ├── registry.ts
│   │   └── storage.ts
│   └── views/
│       ├── App.tsx
│       ├── Intro.tsx
│       ├── Library.tsx
│       ├── Practice.tsx
│       ├── Pronunciation.tsx
│       ├── Recall.tsx
│       ├── Settings.tsx
│       └── shared.tsx
└── tests/
    ├── browser.e2e.mjs
    └── unit.test.ts
```

## Detailed reference

| Path | Responsibility |
| --- | --- |
| `.github/workflows/pages.yml` | Tests the project and deploys a verified build from the main branch. |
| `.gitignore` | Excludes local dependencies and generated test/build files. |
| `README.md` | Documents operation, curriculum editing, testing, and deployment. |
| `STRUCTURE.md` | Maps the source tree and its boundaries. |
| `TODO.md` | Tracks potential improvements to the curriculum and generator. |
| `index.html` | Provides the mount point and static page metadata. |
| `package.json` / `package-lock.json` | Define and lock tooling and runtime dependencies. |
| `tsconfig.json` / `vite.config.ts` | Set strict checking and repository-relative build assets. |
| `src/main.tsx` / `src/style.css` | Mount the app and define the grayscale palette and responsive layout. |
| `src/data/grammar.ts` | Owns the catalog of particle and conjugation rules, explanations, and examples. |
| `src/data/intro.ts` | Holds the Intro’s glossary examples and word-category tables. |
| `src/data/model.ts` | Defines shared data contracts. |
| `src/data/libraryGroups.ts` | Defines the semantic groups and reading order for library lists. |
| `src/data/words.ts` | Owns starter lexical vocabulary and semantic tags. |
| `src/engine/exercises.ts` | Generates study exercises from active decks and evaluates known alternatives. |
| `src/engine/grammarFeedback.ts` | Explains forms and translates the finished particle or conjugation card. |
| `src/engine/korean.ts` | Applies phonological variants and stems/endings to known word classes. |
| `src/engine/mastery.ts` | Weights vocabulary cards using recent typed answers. |
| `scripts/build-hangul-audio.py` | Renders Korean audio for the alphabet and all listening prompts listed by scripts/korean-prompts.mjs. |
| `src/engine/pronunciation.ts` | Defines the vowel and consonant decks and their pronunciation cues. |
| `src/engine/registry.ts` | Resolves active decks from the bundled catalog and looks up grammar rules. |
| `src/engine/storage.ts` | Saves browser study data atomically and validates full backups. |
| `src/views/App.tsx` | Owns navigation, active selections, and study-state lifecycle. |
| `src/views/Intro.tsx` | Guides learners through word categories and a worked sentence, with an interactive glossary. |
| `src/views/Library.tsx` | Displays bundled vocabulary decks in a compact searchable table. |
| `src/views/VideoResources.tsx` | Lists Korean input and dialogue videos for the two resource pages. |
| `src/views/Practice.tsx` | Houses grammar and sentence interactions. |
| `src/views/Pronunciation.tsx` | Presents the two Pronouncing Hangul decks with playback and self-rating. |
| `src/views/Recall.tsx` | Houses mental flashcards and adaptive typing practice. |
| `src/views/Settings.tsx` | Houses list configuration, preferences, resets, and backups. |
| `src/views/shared.tsx` | Provides reusable accessible study and file controls. |
| `tests/browser.e2e.mjs` | Covers the published-bundle workflow in a real browser. |
| `tests/unit.test.ts` | Covers morphology, generation, stable IDs, backup validation, and scheduling. |
