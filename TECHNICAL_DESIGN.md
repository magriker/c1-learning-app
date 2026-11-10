# Technical Design --- C1 English Learning App

-   Version: 1.0
-   Status: Draft
-   Scope: Local personal MVP
-   Related document: `DATABASE_SCHEMA.md`

## 1. Goals

Build a small local learning application for Cambridge C1 Advanced
preparation.

The MVP supports **Reading and Use of English Part 5 only**. It lets the
user register passages and questions, answer them, see deterministic
grading and explanations, and review learning history and category-level
performance.

The design should leave a straightforward path to adding other skills
later, without implementing speculative abstractions now.

## 2. Non-goals for the MVP

-   AI question generation, AI tutor, AI grading, or AI explanations
-   PDF import, OCR, or automatic question extraction
-   Writing, Listening, or Speaking workflows
-   Authentication, multiple users, cloud synchronization, or public
    deployment
-   Vector databases, RAG, or multi-agent architecture

Keep future AI integration separate from the current answer/grading
flow. Do not add AI-specific tables or services yet.

## 3. Technology

  Area                    Choice
  ----------------------- --------------------------------------
  Frontend                Vue 3 + TypeScript
  Application framework   Nuxt
  Backend                 Nuxt server routes (Nitro / Node.js)
  Database                SQLite
  ORM                     Prisma
  Styling                 Tailwind CSS
  Unit/component tests    Vitest
  Browser tests           Playwright

Run the application locally. Keep the database file in a predictable
local location and exclude it from Git if it contains personally
registered material or learning history.

## 4. High-level architecture

Use one Nuxt project. The browser UI calls server API routes; server
routes validate input and call server-side services/repositories;
repositories use Prisma to access SQLite.

``` text
Browser (Vue pages/components)
        |
        | HTTP request (/api/...)
        v
Nuxt server routes
        |
        | validate request / call use-case
        v
Server services
        |
        | query or persist data
        v
Prisma Client
        |
        v
SQLite
```

Responsibilities:

-   **Pages/components:** render screens and handle user interaction.
-   **Server routes:** define HTTP endpoints, parse and validate input,
    return response data.
-   **Services:** implement use cases such as submitting an answer and
    calculating progress.
-   **Prisma:** database access and schema migrations.
-   **SQLite:** persist passages, questions, options, and attempts.

Do not put grading rules directly in Vue components or duplicate them in
multiple API routes.

## 5. Suggested project structure

Nuxt's `server/` directory is at the project root by default.

``` text
c1-learning-app/
├─ app/
│  ├─ pages/
│  │  ├─ index.vue
│  │  ├─ reading/
│  │  │  ├─ index.vue
│  │  │  └─ [passageId].vue
│  │  ├─ history/
│  │  │  └─ index.vue
│  │  └─ questions/
│  │     ├─ index.vue
│  │     └─ [passageId].vue
│  └─ components/
│     ├─ dashboard/
│     └─ reading/
├─ server/
│  ├─ api/
│  │  ├─ passages/
│  │  ├─ questions/
│  │  ├─ attempts/
│  │  └─ analytics/
│  ├─ services/
│  ├─ repositories/
│  └─ utils/
├─ prisma/
│  └─ schema.prisma
├─ tests/
│  ├─ unit/
│  └─ e2e/
├─ public/
├─ nuxt.config.ts
└─ package.json
```

Start with only the files needed for the first vertical slice. This
structure is a guide, not a requirement to create every folder
immediately.

## 6. Main screens

### Dashboard

-   Number of completed answers
-   Overall accuracy
-   Recent practice history
-   Accuracy by category
-   Entry point to Reading Part 5 practice

### Reading practice

-   Show one passage and its six questions.
-   Each question has four options (A--D).
-   The user selects an answer and submits it.
-   The screen shows whether the answer is correct and provides an
    explanation/evidence.

For the first implementation, it is acceptable to show one question at a
time while keeping the passage visible.

### Question management

-   List registered passages.
-   Create and edit a passage and its questions.
-   Add four options to each question.
-   Set the correct option, explanation, evidence, difficulty, category,
    and source metadata.
-   Archive content that should no longer appear in practice.

### History

-   Show past answers, timestamps, and correctness.
-   Show simple aggregate performance by category.

## 7. Backend API outline

Use REST-style Nuxt server routes. Exact filenames can follow Nuxt's
file-based routing conventions.

  --------------------------------------------------------------------------
  Method                  Endpoint                   Purpose
  ----------------------- -------------------------- -----------------------
  GET                     `/api/passages`            List passages

  GET                     `/api/passages/:id`        Get a passage with its
                                                     questions and options

  POST                    `/api/passages`            Create a passage and
                                                     its questions

  PATCH                   `/api/passages/:id`        Update passage/question
                                                     content when allowed

  DELETE                  `/api/passages/:id`        Archive a passage
                                                     rather than physically
                                                     deleting learning
                                                     history

  POST                    `/api/attempts`            Submit an answer and
                                                     save the result

  GET                     `/api/attempts`            Get recent answer
                                                     history

  GET                     `/api/analytics/summary`   Get overall and
                                                     category-level progress
  --------------------------------------------------------------------------

Keep endpoints small. For example, the attempt endpoint should accept a
question ID and selected option ID; it should **not** trust a
correctness value sent by the browser.

## 8. Answer submission flow

1.  The user chooses an option in the Vue page.
2.  The page sends `questionId` and `selectedOptionId` to
    `POST /api/attempts`.
3.  The server validates that the question and option exist and that the
    option belongs to that question.
4.  The server reads the correct option from SQLite.
5.  The server compares the selected option with the correct option.
6.  The server saves an Attempt containing the selected answer,
    correctness, category snapshot, and timestamp.
7.  The server returns the result and the explanation/evidence needed by
    the UI.
8.  The UI displays the result.

The server is the source of truth for grading. Never accept `isCorrect`
from the browser.

## 9. Analytics

For the MVP, calculate analytics from saved attempts and question
categories:

-   Total attempts
-   Correct attempts
-   Overall accuracy
-   Attempts and accuracy by category
-   Recent attempts

No separate analytics or weakness table is needed initially. Aggregate
the data when the dashboard requests it. If performance later becomes a
real issue, optimize based on measurement.

## 10. Validation and error handling

Validate all incoming server requests. At minimum:

-   Required text fields are not empty.
-   A question belongs to the specified passage.
-   Each question has exactly four options labelled A--D.
-   Exactly one option is marked correct.
-   The selected option belongs to the submitted question.
-   Difficulty and category values are from the supported set, or are
    deliberately accepted as user-defined strings.

Return useful HTTP status codes and messages. Do not expose stack traces
or database internals to the browser.

## 11. Testing strategy

Start with tests for business rules, then add browser-level tests.

-   Unit: answer comparison / grading.
-   Unit: category accuracy calculation.
-   API: reject an option that belongs to another question.
-   API: save a valid attempt.
-   E2E: register a small passage, answer a question, and see the
    result.
-   E2E: verify that the attempt appears in history and dashboard
    totals.

## 12. Implementation order

Build one complete vertical slice at a time:

1.  Create the Nuxt project and confirm it runs locally.
2.  Configure Prisma + SQLite and create the first migration.
3.  Seed one sample passage with six questions.
4.  Implement the passage-reading API and practice screen.
5.  Implement answer submission and server-side grading.
6.  Save attempts and show result explanations.
7.  Add history.
8.  Add dashboard aggregates.
9.  Add question management.
10. Add tests and improve validation.

Do not ask Codex to build the whole application in one prompt. Give it
one bounded task, inspect the changes, run tests, and then proceed.

## 13. Future extension points

When the MVP is working, possible next steps are:

-   More Reading and Use of English parts
-   Writing, Listening, and Speaking modules
-   AI-generated practice material or AI tutoring
-   PDF-assisted material registration

Before adding each capability, define its user workflow and data
requirements. Do not build generic interfaces or database tables for
these future features in advance.
