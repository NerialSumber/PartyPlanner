-- Replace the fixed Friday/Saturday/Sunday enum with dates chosen per event.
ALTER TABLE "eventos" ADD COLUMN "dias" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

UPDATE "eventos"
SET "dias" = ARRAY[
  to_char((date_trunc('week', "createdAt")::date + 4), 'YYYY-MM-DD'),
  to_char((date_trunc('week', "createdAt")::date + 5), 'YYYY-MM-DD'),
  to_char((date_trunc('week', "createdAt")::date + 6), 'YYYY-MM-DD')
];

ALTER TABLE "pessoas" ADD COLUMN "diaChegadaData" TEXT;
ALTER TABLE "pessoas" ADD COLUMN "diaSaidaData" TEXT;
ALTER TABLE "carros" ADD COLUMN "saidaDiaData" TEXT;
ALTER TABLE "refeicoes" ADD COLUMN "diaData" TEXT;

UPDATE "pessoas" p
SET
  "diaChegadaData" = (
    SELECT e."dias"[CASE p."diaChegada"::text WHEN 'SEXTA' THEN 1 WHEN 'SABADO' THEN 2 ELSE 3 END]
    FROM "eventos" e
    WHERE e.id = p."eventoId"
  ),
  "diaSaidaData" = (
    SELECT e."dias"[CASE p."diaSaida"::text WHEN 'SEXTA' THEN 1 WHEN 'SABADO' THEN 2 ELSE 3 END]
    FROM "eventos" e
    WHERE e.id = p."eventoId"
  );

UPDATE "pessoas"
SET
  "diaChegadaData" = COALESCE(
    "diaChegadaData",
    CASE "diaChegada"::text WHEN 'SEXTA' THEN '2026-12-11' WHEN 'SABADO' THEN '2026-12-12' ELSE '2026-12-13' END
  ),
  "diaSaidaData" = COALESCE(
    "diaSaidaData",
    CASE "diaSaida"::text WHEN 'SEXTA' THEN '2026-12-11' WHEN 'SABADO' THEN '2026-12-12' ELSE '2026-12-13' END
  );

UPDATE "carros" c
SET "saidaDiaData" = (
  SELECT e."dias"[CASE c."saidaDia"::text WHEN 'SEXTA' THEN 1 WHEN 'SABADO' THEN 2 ELSE 3 END]
  FROM "eventos" e
  WHERE e.id = c."eventoId"
);

UPDATE "carros"
SET "saidaDiaData" = COALESCE(
  "saidaDiaData",
  CASE "saidaDia"::text WHEN 'SEXTA' THEN '2026-12-11' WHEN 'SABADO' THEN '2026-12-12' ELSE '2026-12-13' END
);

UPDATE "refeicoes" r
SET "diaData" = (
  SELECT e."dias"[CASE r."dia"::text WHEN 'SEXTA' THEN 1 WHEN 'SABADO' THEN 2 ELSE 3 END]
  FROM "eventos" e
  WHERE e.id = r."eventoId"
);

UPDATE "refeicoes"
SET "diaData" = COALESCE(
  "diaData",
  CASE "dia"::text WHEN 'SEXTA' THEN '2026-12-11' WHEN 'SABADO' THEN '2026-12-12' ELSE '2026-12-13' END
);

ALTER TABLE "pessoas" DROP COLUMN "diaChegada";
ALTER TABLE "pessoas" DROP COLUMN "diaSaida";
ALTER TABLE "pessoas" RENAME COLUMN "diaChegadaData" TO "diaChegada";
ALTER TABLE "pessoas" RENAME COLUMN "diaSaidaData" TO "diaSaida";
ALTER TABLE "pessoas" ALTER COLUMN "diaChegada" SET NOT NULL;
ALTER TABLE "pessoas" ALTER COLUMN "diaSaida" SET NOT NULL;

ALTER TABLE "carros" DROP COLUMN "saidaDia";
ALTER TABLE "carros" RENAME COLUMN "saidaDiaData" TO "saidaDia";
ALTER TABLE "carros" ALTER COLUMN "saidaDia" SET NOT NULL;

ALTER TABLE "refeicoes" DROP COLUMN "dia";
ALTER TABLE "refeicoes" RENAME COLUMN "diaData" TO "dia";
ALTER TABLE "refeicoes" ALTER COLUMN "dia" SET NOT NULL;

DROP TYPE "DiaEvento";
