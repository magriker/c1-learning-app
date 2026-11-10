# C1 English Learning App — Product Requirements Document (PRD)

- **Version:** 1.1
- **Status:** Draft / MVP baseline
- **Intended use:** Personal, local-only learning application
- **Related documents:** `TECHNICAL_DESIGN.md`, `DATABASE_SCHEMA.md`

## 1. Purpose

Build a personal application to prepare for Cambridge C1 Advanced. The app will provide reading exercises, deterministic grading, answer explanations, learning history, and a simple dashboard to help identify weaker question categories.

The long-term goal is to support Reading, Writing, Listening, and Speaking, potentially with AI-assisted learning. The initial release must remain small and independently useful **without AI**.

## 2. Target user and operating assumptions

- One user: the developer, studying for Cambridge C1 Advanced.
- Runs locally on the developer's computer; no public deployment is planned.
- No login, user accounts, cloud sync, or multi-user features.
- Learning materials are registered manually in the MVP.

## 3. MVP scope

**Only Reading and Use of English — Part 5 (multiple-choice reading comprehension).**

A practice passage contains a reading text and normally six questions with four options (A–D) each.

### In scope

1. Create, view, edit, and archive passages and their questions.
2. Register four answer options and one correct answer for each question.
3. Register explanations, evidence, difficulty, question category, and source metadata.
4. Read a passage and answer its questions.
5. Grade answers deterministically against stored correct options.
6. Show correctness, correct answer, explanation, and evidence after submission.
7. Save each answer attempt and its timestamp.
8. Review recent attempts and overall progress.
9. Show accuracy by question category as a simple weakness indicator.

### Out of scope

- AI-generated questions, AI tutor, AI grading, and AI-based analysis.
- PDF upload/import, OCR, or automatic question extraction.
- Other Reading/Use of English parts; Writing, Listening, and Speaking.
- Audio recording, transcription, speech synthesis, and essay assessment.
- Authentication, public hosting, cloud synchronization, collaboration.
- Vector databases, RAG, agents, and complex personalization.

## 4. Core user journeys

### 4.1 Register a passage

1. Open question management.
2. Enter passage text and optional title/source information.
3. Add questions with prompts, four options, correct option, category, difficulty, explanation, and evidence.
4. Save the passage and questions.
5. The content becomes available for practice.

For initial development, one sample passage with six questions may be inserted as seed data before building the management UI.

### 4.2 Practice Reading Part 5

1. Open Reading practice from the dashboard.
2. Select an available passage.
3. Read the passage and choose an answer to a question.
4. Submit the answer.
5. See whether it was correct, the correct option, and the explanation/evidence.
6. Continue through the remaining questions.

The MVP may show one question at a time while keeping the passage accessible. A timed exam mode is not required.

### 4.3 Review learning history

1. Open the dashboard or history page.
2. Review number of attempts, number correct, and overall accuracy.
3. Review recent attempts and accuracy by category.
4. Identify categories with relatively low accuracy for further practice.

## 5. Functional requirements

### FR-01 Dashboard

- Show total submitted answers, correct answers, and overall accuracy.
- Show recent practice history.
- Show category-level accuracy with attempt counts.
- Provide a clear entry point to Reading Part 5 practice.
- Keep the interface simple and readable; no complex analytics is required.

### FR-02 Reading practice

- Display a passage and its questions in a stable order.
- Each question presents exactly four choices labelled A–D.
- Allow the user to select and submit one choice.
- Prevent accidental duplicate submissions from a single click.
- Do not expose correct-answer flags in the pre-submission API response.

### FR-03 Grading and explanations

- Determine correctness on the server using the stored correct option.
- Return correctness, correct answer, explanation, and evidence after submission.
- Show an explanation for the correct answer. Optional explanations for individual distractors may be included in later iterations.
- Do not require an LLM for grading or explanation display.

### FR-04 Attempt history

- Store question reference, selected answer, calculated correctness, category at the time of answering, and submission time.
- Allow repeated attempts on the same question.
- Display recent attempts in reverse chronological order.

### FR-05 Question management

- Create and edit passage text, title, and source metadata.
- Create and edit question prompts, options, correct answer, category, difficulty, explanation, and evidence.
- Validate four options and exactly one correct answer per question.
- Archive passages/questions to exclude them from new practice without losing history.
- To preserve the meaning of existing attempts, substantial changes to answered questions should be handled by creating a new question and archiving the original.

### FR-06 Category analysis

Initial categories:

- Inference
- Main Idea
- Author's Attitude
- Vocabulary
- Paraphrasing
- Text Structure

Compute counts and accuracy from attempts; a dedicated weakness table is not required. Categories with few attempts should not be presented as definitive weaknesses.

## 6. Data requirements

The initial database contains four primary entities:

- **Passage:** shared reading text and source information.
- **Question:** question prompt, category, difficulty, explanation, and evidence; belongs to a Passage.
- **QuestionOption:** four choices for a Question, with one marked correct.
- **Attempt:** one submitted answer and its grading result; belongs to a Question.

Refer to `DATABASE_SCHEMA.md` for field definitions and relationships.

## 7. Technical direction

- **Frontend:** Vue 3, TypeScript, Nuxt.
- **Backend:** Nuxt server routes running on Node.js/Nitro.
- **Database:** SQLite.
- **ORM:** Prisma.
- **Styling:** Tailwind CSS.
- **Testing:** Vitest and Playwright.

Use a single Nuxt project for the MVP. Separate UI code, server-side business logic, and database access where useful, without adding unnecessary layers or services.

Refer to `TECHNICAL_DESIGN.md` for architecture, API endpoints, and implementation sequence.

## 8. Non-functional requirements

- **Maintainability:** TypeScript; small, understandable modules; clear naming.
- **Reliability:** Persist attempts in SQLite and avoid deleting historical attempts when content is archived.
- **Validation:** Validate incoming API data on the server; do not trust client-supplied grading results.
- **Privacy:** Keep the app and learning records local; do not commit personal DB files or secrets.
- **Backup:** Allow simple backup of the SQLite database file.
- **Extensibility:** Future skills and AI capabilities should be addable without rewriting the Reading MVP, but should not be implemented prematurely.
- **Usability:** Prioritize a clear dashboard and readable passage/question layout over visual complexity.

## 9. MVP acceptance criteria

The MVP is complete when all of the following are demonstrated locally:

1. The Nuxt application starts successfully.
2. At least one Part 5 passage and its questions can be registered or loaded from seed data.
3. The passage and four-choice questions display correctly.
4. An answer can be submitted and graded on the server.
5. The result displays the correct option, explanation, and evidence.
6. An attempt is saved in SQLite and remains after restarting the app.
7. History displays saved attempts.
8. Dashboard displays total attempts, accuracy, and category-level performance.
9. Question management supports creating/editing content and archiving it without deleting history.
10. Core grading and persistence behavior is covered by automated tests.

## 10. Future roadmap (not MVP commitments)

- Reading and Use of English Parts 1–4 and 6–8.
- Writing practice and feedback.
- Listening practice with audio and transcripts.
- Speaking practice with recording and feedback.
- AI Tutor, personalized explanations, and generated practice questions via OpenAI API.
- Assisted import of user-provided learning materials.

Each future capability should be scoped and designed only when implementation begins.

## 11. Development approach

1. Confirm PRD, technical design, and DB schema are consistent.
2. Initialize Nuxt and configure local development.
3. Set up Prisma/SQLite and migrations.
4. Seed a sample passage and six questions.
5. Implement reading API and practice UI.
6. Implement answer submission, grading, and attempt persistence.
7. Add result explanations and history.
8. Add dashboard summaries.
9. Add question management.
10. Add validation, tests, and refinements.

Work with Codex in small, reviewable tasks. For each task, confirm the intended behavior, inspect code changes, and run relevant checks before moving on.
