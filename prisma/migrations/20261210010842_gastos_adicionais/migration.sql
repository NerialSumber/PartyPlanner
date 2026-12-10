-- CreateTable
CREATE TABLE "gastos_adicionais" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "valor" DECIMAL(10,2) NOT NULL,
    "eventoId" TEXT NOT NULL,
    "alteradoPor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gastos_adicionais_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_GastoAdicionalPessoa" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_GastoAdicionalPessoa_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "gastos_adicionais_eventoId_idx" ON "gastos_adicionais"("eventoId");

-- CreateIndex
CREATE INDEX "_GastoAdicionalPessoa_B_index" ON "_GastoAdicionalPessoa"("B");

-- AddForeignKey
ALTER TABLE "gastos_adicionais" ADD CONSTRAINT "gastos_adicionais_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "eventos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_GastoAdicionalPessoa" ADD CONSTRAINT "_GastoAdicionalPessoa_A_fkey" FOREIGN KEY ("A") REFERENCES "gastos_adicionais"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_GastoAdicionalPessoa" ADD CONSTRAINT "_GastoAdicionalPessoa_B_fkey" FOREIGN KEY ("B") REFERENCES "pessoas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
