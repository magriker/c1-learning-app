CREATE TABLE "SyntaxEntry" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "sourceKey" TEXT NOT NULL,
  "sentence" TEXT NOT NULL,
  "contextText" TEXT NOT NULL,
  "passageId" TEXT NOT NULL,
  "sourceTitle" TEXT NOT NULL,
  "paragraphIndex" INTEGER NOT NULL,
  "startOffset" INTEGER NOT NULL,
  "endOffset" INTEGER NOT NULL,
  "analysisJson" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "SyntaxEntry_passageId_fkey" FOREIGN KEY ("passageId") REFERENCES "Passage"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "SyntaxEntry_sourceKey_key" ON "SyntaxEntry"("sourceKey");
CREATE INDEX "SyntaxEntry_passageId_idx" ON "SyntaxEntry"("passageId");
