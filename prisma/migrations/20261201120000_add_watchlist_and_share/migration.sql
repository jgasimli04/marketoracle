-- AlterTable
ALTER TABLE "Analysis" ADD COLUMN "shareToken" TEXT;

-- CreateTable
CREATE TABLE "WatchedKeyword" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "keyword" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "Analysis_shareToken_key" ON "Analysis"("shareToken");

-- CreateIndex
CREATE INDEX "WatchedKeyword_shop_createdAt_idx" ON "WatchedKeyword"("shop", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "WatchedKeyword_shop_keyword_country_key" ON "WatchedKeyword"("shop", "keyword", "country");
