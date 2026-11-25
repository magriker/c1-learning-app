CREATE TABLE "VocabularyWord" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "term" TEXT NOT NULL,
  "normalizedTerm" TEXT NOT NULL,
  "generalJson" TEXT,
  "model" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);
CREATE UNIQUE INDEX "VocabularyWord_normalizedTerm_key" ON "VocabularyWord"("normalizedTerm");
CREATE TABLE "VocabularyContext" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "wordId" TEXT NOT NULL,
  "contextKey" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "explanationJson" TEXT,
  "model" TEXT,
  "passageId" TEXT,
  "sourceTitle" TEXT,
  "paragraphIndex" INTEGER,
  "startOffset" INTEGER,
  "endOffset" INTEGER,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VocabularyContext_wordId_fkey" FOREIGN KEY ("wordId") REFERENCES "VocabularyWord"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "VocabularyContext_passageId_fkey" FOREIGN KEY ("passageId") REFERENCES "Passage"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "VocabularyContext_wordId_contextKey_key" ON "VocabularyContext"("wordId", "contextKey");
CREATE INDEX "VocabularyContext_passageId_idx" ON "VocabularyContext"("passageId");
