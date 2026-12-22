/*
  Warnings:

  - A unique constraint covering the columns `[id,companyId]` on the table `item_variants` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[id,companyId]` on the table `sites` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateTable
CREATE TABLE "movements" (
    "id" SERIAL NOT NULL,
    "companyId" INTEGER NOT NULL,
    "siteId" INTEGER NOT NULL,
    "variantId" INTEGER NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "actor" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "movements_companyId_siteId_variantId_idx" ON "movements"("companyId", "siteId", "variantId");

-- CreateIndex
CREATE UNIQUE INDEX "item_variants_id_companyId_key" ON "item_variants"("id", "companyId");

-- CreateIndex
CREATE UNIQUE INDEX "sites_id_companyId_key" ON "sites"("id", "companyId");

-- AddForeignKey
ALTER TABLE "movements" ADD CONSTRAINT "movements_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movements" ADD CONSTRAINT "movements_siteId_companyId_fkey" FOREIGN KEY ("siteId", "companyId") REFERENCES "sites"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movements" ADD CONSTRAINT "movements_variantId_companyId_fkey" FOREIGN KEY ("variantId", "companyId") REFERENCES "item_variants"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
