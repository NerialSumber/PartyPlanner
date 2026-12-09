-- AlterTable
ALTER TABLE "carros" ADD COLUMN     "alteradoPor" TEXT,
ADD COLUMN     "eventoId" TEXT;

-- AlterTable
ALTER TABLE "itens" ADD COLUMN     "alteradoPor" TEXT,
ADD COLUMN     "eventoId" TEXT;

-- AlterTable
ALTER TABLE "pessoas" ADD COLUMN     "alteradoPor" TEXT,
ADD COLUMN     "eventoId" TEXT;

-- AlterTable
ALTER TABLE "refeicoes" ADD COLUMN     "alteradoPor" TEXT,
ADD COLUMN     "eventoId" TEXT;

-- CreateTable
CREATE TABLE "usuarios" (
    "id" TEXT NOT NULL,
    "apelido" TEXT NOT NULL,
    "senhaHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "eventos" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "criadoPorId" TEXT NOT NULL,
    "alteradoPor" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "eventos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_GestoresEvento" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_GestoresEvento_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_apelido_key" ON "usuarios"("apelido");

-- CreateIndex
CREATE INDEX "_GestoresEvento_B_index" ON "_GestoresEvento"("B");

-- CreateIndex
CREATE INDEX "carros_eventoId_idx" ON "carros"("eventoId");

-- CreateIndex
CREATE INDEX "itens_eventoId_idx" ON "itens"("eventoId");

-- CreateIndex
CREATE INDEX "pessoas_eventoId_idx" ON "pessoas"("eventoId");

-- CreateIndex
CREATE INDEX "refeicoes_eventoId_idx" ON "refeicoes"("eventoId");

-- AddForeignKey
ALTER TABLE "eventos" ADD CONSTRAINT "eventos_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "itens" ADD CONSTRAINT "itens_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "eventos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pessoas" ADD CONSTRAINT "pessoas_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "eventos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "carros" ADD CONSTRAINT "carros_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "eventos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refeicoes" ADD CONSTRAINT "refeicoes_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "eventos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_GestoresEvento" ADD CONSTRAINT "_GestoresEvento_A_fkey" FOREIGN KEY ("A") REFERENCES "eventos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_GestoresEvento" ADD CONSTRAINT "_GestoresEvento_B_fkey" FOREIGN KEY ("B") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
