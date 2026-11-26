BEGIN TRANSACTION;

-- Stop rather than discard unexpected non-object data during the move.
CREATE TABLE "_translation_json_guard" ("valid" INTEGER NOT NULL CHECK ("valid" = 1));
INSERT INTO "_translation_json_guard" ("valid")
SELECT CASE
  WHEN "translationJson" IS NULL THEN 1
  WHEN NOT json_valid("translationJson") THEN 0
  WHEN json_type("translationJson") = 'object' THEN 1
  ELSE 0
END FROM "Passage";
DROP TABLE "_translation_json_guard";

UPDATE "Passage"
SET "translationJson" = json_set(COALESCE("translationJson", '{}'), '$.model', "translationModel")
WHERE "translationJson" IS NOT NULL OR "translationModel" IS NOT NULL;

ALTER TABLE "Passage" DROP COLUMN "translationModel";
COMMIT;
