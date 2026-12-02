-- CreateTable
CREATE TABLE "AgenticAudit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "readinessScore" REAL NOT NULL,
    "automationScore" REAL NOT NULL,
    "result" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "AgenticAudit_shop_createdAt_idx" ON "AgenticAudit"("shop", "createdAt");
