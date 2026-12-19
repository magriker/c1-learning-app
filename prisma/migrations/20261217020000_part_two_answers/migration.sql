BEGIN TRANSACTION;

-- Replace the part constraint without rebuilding the table that owns the learning data.
ALTER TABLE "Passage" ADD COLUMN "newPart" INTEGER NOT NULL DEFAULT 5 CHECK ("newPart" IN (1, 2, 5));
UPDATE "Passage" SET "newPart" = "part";
ALTER TABLE "Passage" DROP COLUMN "part";
ALTER TABLE "Passage" RENAME COLUMN "newPart" TO "part";

ALTER TABLE "Question" ADD COLUMN "acceptedWordsJson" TEXT;

CREATE TABLE "new_Attempt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "questionId" TEXT NOT NULL,
    "selectedOptionLabel" TEXT,
    "enteredWord" TEXT,
    "isCorrect" BOOLEAN NOT NULL,
    "categorySnapshot" TEXT NOT NULL,
    "answeredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Attempt_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CHECK (("selectedOptionLabel" IS NULL) <> ("enteredWord" IS NULL))
);
INSERT INTO "new_Attempt" ("id", "questionId", "selectedOptionLabel", "isCorrect", "categorySnapshot", "answeredAt")
SELECT "id", "questionId", "selectedOptionLabel", "isCorrect", "categorySnapshot", "answeredAt" FROM "Attempt";
DROP TABLE "Attempt";
ALTER TABLE "new_Attempt" RENAME TO "Attempt";
CREATE INDEX "Attempt_questionId_idx" ON "Attempt"("questionId");
CREATE INDEX "Attempt_answeredAt_idx" ON "Attempt"("answeredAt");
CREATE INDEX "Attempt_categorySnapshot_idx" ON "Attempt"("categorySnapshot");

COMMIT;
