# Database Schema --- C1 English Learning App

-   Version: 1.0
-   Status: Draft
-   Database: SQLite
-   ORM: Prisma
-   Scope: Reading and Use of English Part 5 MVP

## 1. Design principles

The MVP needs to store four kinds of information:

1.  A **Passage**: the shared reading text.
2.  A **Question**: one question associated with a passage.
3.  A **QuestionOption**: one of the four answer choices (A--D).
4.  An **Attempt**: one answer submitted by the learner.

A Part 5 passage normally has multiple questions. Therefore, store the
passage once and connect its questions to it. Do not repeat the same
passage text in every question row.

There is no need for separate tables for AI prompts, generated
questions, tutors, weaknesses, or other exam skills in this MVP.

## 2. Entity relationship

``` text
Passage 1 ─────── * Question 1 ─────── * QuestionOption
                         |
                         |
                         1
                         |
                         *
                      Attempt
```

-   One Passage has many Questions.
-   One Question has four QuestionOptions.
-   One Question has many Attempts over time.
-   Each Attempt refers to the question answered.

## 3. Tables

### Passage

Stores the reading text shared by the questions.

  -------------------------------------------------------------------------
  Column            Type                          Required Description
  ----------------- ---------------- --------------------- ----------------
  id                String                             Yes Primary key

  title             String?                             No Optional title
                                                           for identifying
                                                           the passage

  text              String                             Yes Full reading
                                                           passage

  sourceType        String                             Yes For example
                                                           `official`,
                                                           `custom`, or
                                                           `other`

  sourceTitle       String?                             No Book, website,
                                                           or material name

  sourceReference   String?                             No Page, URL, or
                                                           other locator

  createdAt         DateTime                           Yes Creation time

  updatedAt         DateTime                           Yes Last update time

  isArchived        Boolean                            Yes Whether it is
                                                           hidden from new
                                                           practice
  -------------------------------------------------------------------------

### Question

Stores one question about a passage.

  ----------------------------------------------------------------------------
  Column           Type                          Required Description
  ---------------- ---------------- --------------------- --------------------
  id               String                             Yes Primary key

  passageId        String                             Yes Foreign key to
                                                          Passage

  order            Int                                Yes Display order within
                                                          the passage

  prompt           String                             Yes Question wording

  explanation      String                             Yes Explanation of the
                                                          correct answer

  evidence         String?                             No Relevant
                                                          sentence/paragraph
                                                          or evidence note

  difficulty       String                             Yes For example `easy`,
                                                          `medium`, `hard`

  category         String                             Yes For example
                                                          `inference`,
                                                          `main_idea`,
                                                          `attitude`

  createdAt        DateTime                           Yes Creation time

  updatedAt        DateTime                           Yes Last update time

  isArchived       Boolean                            Yes Whether it is hidden
                                                          from new practice
  ----------------------------------------------------------------------------

Suggested initial category values:

-   `inference`
-   `main_idea`
-   `author_attitude`
-   `vocabulary`
-   `paraphrasing`
-   `text_structure`

Keep these as simple strings initially. A separate Category table is
unnecessary until categories need their own descriptions, ordering, or
management UI.

### QuestionOption

Stores the four options for a question.

  Column       Type        Required Description
  ------------ --------- ---------- ------------------------------------
  id           String           Yes Primary key
  questionId   String           Yes Foreign key to Question
  label        String           Yes `A`, `B`, `C`, or `D`
  text         String           Yes Option text
  order        Int              Yes Display order
  isCorrect    Boolean          Yes Whether this is the correct answer

Application validation must ensure each question has exactly four
options and exactly one correct option.

### Attempt

Stores one submitted answer. Multiple attempts for the same question are
allowed.

  Column                Type         Required Description
  --------------------- ---------- ---------- -----------------------------------
  id                    String            Yes Primary key
  questionId            String            Yes Foreign key to Question
  selectedOptionLabel   String            Yes Selected label (`A`--`D`)
  isCorrect             Boolean           Yes Result calculated by the server
  categorySnapshot      String            Yes Category at the time of answering
  answeredAt            DateTime          Yes Submission time

`categorySnapshot` keeps historical category analytics stable if the
question's category is later changed. The attempt stores the answer
label rather than depending on a mutable option row.

## 4. Example data

Imagine one passage with two questions (the real Part 5 set can contain
six):

**Passage** - id: `passage-001` - title: `Urban green spaces` - text:
`...reading passage...` - sourceType: `custom`

**Question** - id: `question-001` - passageId: `passage-001` - order:
`1` - prompt: `What does the writer imply about ...?` - category:
`inference`

**QuestionOption** - questionId: `question-001` - A: `...` - B: `...` -
C: `...` - D: `...` - one option has `isCorrect = true`

**Attempt** - questionId: `question-001` - selectedOptionLabel: `B` -
isCorrect: `false` - categorySnapshot: `inference`

## 5. Prisma schema draft

This is a starting point. Let Prisma generate and validate the final
migration against the installed Prisma version.

``` prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}

model Passage {
  id              String     @id @default(cuid())
  title           String?
  text            String
  sourceType      String     @default("custom")
  sourceTitle     String?
  sourceReference String?
  isArchived      Boolean    @default(false)
  createdAt       DateTime   @default(now())
  updatedAt       DateTime   @updatedAt

  questions       Question[]
}

model Question {
  id          String           @id @default(cuid())
  passageId   String
  order       Int
  prompt      String
  explanation String
  evidence    String?
  difficulty  String           @default("medium")
  category    String
  isArchived  Boolean          @default(false)
  createdAt   DateTime         @default(now())
  updatedAt   DateTime         @updatedAt

  passage     Passage          @relation(fields: [passageId], references: [id], onDelete: Restrict)
  options     QuestionOption[]
  attempts    Attempt[]

  @@unique([passageId, order])
  @@index([passageId])
  @@index([category])
}

model QuestionOption {
  id         String   @id @default(cuid())
  questionId String
  label      String
  text       String
  order      Int
  isCorrect  Boolean  @default(false)

  question   Question @relation(fields: [questionId], references: [id], onDelete: Cascade)

  @@unique([questionId, label])
  @@unique([questionId, order])
}

model Attempt {
  id                  String   @id @default(cuid())
  questionId          String
  selectedOptionLabel String
  isCorrect           Boolean
  categorySnapshot    String
  answeredAt          DateTime @default(now())

  question            Question @relation(fields: [questionId], references: [id], onDelete: Restrict)

  @@index([questionId])
  @@index([answeredAt])
  @@index([categorySnapshot])
}
```

## 6. Important data rules

Enforce these rules in server-side validation and service logic:

-   A passage must have at least one question before it can be used for
    practice.
-   Each question must have exactly four options labelled A--D.
-   Exactly one option must be correct.
-   A selected option must belong to the question being answered.
-   The server calculates `isCorrect`; the browser must not submit it.
-   Archived passages/questions are excluded from new practice but
    remain available for history.

SQLite constraints alone do not conveniently enforce "exactly four child
rows and exactly one correct child row" at all times. Validate this when
creating/updating a question or passage, ideally in a database
transaction.

## 7. Editing and deletion policy

Attempts are learning records, so avoid silently changing their meaning.

For the MVP:

-   If a question has no attempts, it can be edited normally.
-   If a question already has attempts, do not physically delete it.
-   Prefer archiving it. If its wording, options, or correct answer need
    substantial changes, create a new question and archive the old one.
-   Do not cascade-delete attempts when archiving a passage or question.

This keeps historical accuracy and avoids adding a full
question-versioning system too early.

## 8. How the backend uses the schema

### Registering content

1.  Receive passage text, source metadata, and question data.
2.  Validate the passage and all its questions/options.
3.  In one Prisma transaction, create the Passage, its Questions, and
    each Question's four options.
4.  Return the created passage with its questions and options.

### Loading a practice

1.  Query a non-archived Passage.
2.  Include its non-archived Questions.
3.  Include each question's options.
4.  Return the content to the frontend.
5.  Do not expose internal correctness fields such as `isCorrect` in the
    practice response. The correct answer should be revealed only after
    submission.

### Submitting an answer

1.  Receive `questionId` and `selectedOptionId`.
2.  Load the question and its options from the database.
3.  Verify that the selected option belongs to that question.
4.  Compare it with the correct option on the server.
5.  Create an Attempt with the selected label, result, and category
    snapshot.
6.  Return correctness, explanation, evidence, and the correct option to
    the frontend.

### Building the dashboard

Query Attempts and group them by `categorySnapshot` to calculate
category-level totals and accuracy. No separate weakness table is
required.

## 9. Deliberately postponed

Do not add these until an actual feature requires them:

-   User table and authentication
-   Separate Skill, ExamPart, or generic Activity tables
-   Writing submissions and essay feedback
-   Listening audio files and transcripts
-   Speaking recordings and transcripts
-   AI-generated content metadata
-   PDF files, OCR results, or extraction jobs
-   Vector embeddings or RAG tables
-   Precomputed weakness/analytics tables

When adding another skill, first design the data model around its actual
content and workflow. The MVP schema is intentionally optimized for the
current Reading Part 5 use case.
