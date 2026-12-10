-- The example nicknames Ana, Bruno and Carla are no longer seeded.
-- Events they created cannot keep a creator, so those events are removed with them.
DELETE FROM "eventos"
WHERE "criadoPorId" IN (
  SELECT "id" FROM "usuarios"
  WHERE "apelido" IN ('Ana', 'Bruno', 'Carla')
);

DELETE FROM "usuarios"
WHERE "apelido" IN ('Ana', 'Bruno', 'Carla');
