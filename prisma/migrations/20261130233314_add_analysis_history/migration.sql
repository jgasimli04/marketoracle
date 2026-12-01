-- CreateTable
CREATE TABLE "Query" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT
);

-- CreateTable
CREATE TABLE "MarketSignal" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "keyword" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "dataType" TEXT NOT NULL,
    "rawValue" REAL,
    "normalizedValue" REAL,
    "confidence" REAL,
    "country" TEXT NOT NULL,
    "metadata" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Analysis" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "keyword" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "riskLevel" TEXT NOT NULL,
    "overallScore" REAL NOT NULL,
    "avgPrice" REAL,
    "currency" TEXT,
    "result" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "MarketSignal_keyword_idx" ON "MarketSignal"("keyword");

-- CreateIndex
CREATE INDEX "MarketSignal_source_idx" ON "MarketSignal"("source");

-- CreateIndex
CREATE INDEX "MarketSignal_country_idx" ON "MarketSignal"("country");

-- CreateIndex
CREATE INDEX "MarketSignal_createdAt_idx" ON "MarketSignal"("createdAt");

-- CreateIndex
CREATE INDEX "Analysis_shop_createdAt_idx" ON "Analysis"("shop", "createdAt");
