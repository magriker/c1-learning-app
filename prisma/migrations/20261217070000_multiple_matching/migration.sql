BEGIN TRANSACTION;
ALTER TABLE "Passage" ADD COLUMN "newPart" INTEGER NOT NULL DEFAULT 5 CHECK ("newPart" IN (1, 2, 3, 4, 5, 6, 7, 8));
UPDATE "Passage" SET "newPart" = "part";
ALTER TABLE "Passage" DROP COLUMN "part";
ALTER TABLE "Passage" RENAME COLUMN "newPart" TO "part";
COMMIT;
