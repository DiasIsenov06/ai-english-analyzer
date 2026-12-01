BEGIN;

-- CreateTable
CREATE TABLE "CommunityProfile" (
    "userId" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "avatarColor" TEXT NOT NULL DEFAULT 'mint',
    "crystals" INTEGER NOT NULL DEFAULT 0,
    "freezes" INTEGER NOT NULL DEFAULT 0,
    "loginStreak" INTEGER NOT NULL DEFAULT 0,
    "longestLoginStreak" INTEGER NOT NULL DEFAULT 0,
    "totalCheckInDays" INTEGER NOT NULL DEFAULT 0,
    "lastCheckInDate" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CommunityProfile_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "DailyCheckIn" (
    "userId" TEXT NOT NULL,
    "dayKey" TEXT NOT NULL,
    "streakAfter" INTEGER NOT NULL,
    "crystalsAwarded" INTEGER NOT NULL DEFAULT 0,
    "freezesUsed" INTEGER NOT NULL DEFAULT 0,
    "streakReset" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DailyCheckIn_pkey" PRIMARY KEY ("userId","dayKey")
);

-- CreateTable
CREATE TABLE "CrystalTransaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CrystalTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Friendship" (
    "id" TEXT NOT NULL,
    "userAId" TEXT NOT NULL,
    "userBId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Friendship_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeagueGroup" (
    "id" TEXT NOT NULL,
    "weekStart" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeagueGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeagueMembership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "leagueId" TEXT NOT NULL,
    "weekStart" TEXT NOT NULL,
    "seat" INTEGER NOT NULL,
    "finalXp" INTEGER,
    "finalRank" INTEGER,
    "prize" INTEGER NOT NULL DEFAULT 0,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeagueMembership_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CommunityProfile_handle_key" ON "CommunityProfile"("handle");

-- CreateIndex
CREATE UNIQUE INDEX "CrystalTransaction_reference_key" ON "CrystalTransaction"("reference");

-- CreateIndex
CREATE INDEX "CrystalTransaction_userId_createdAt_idx" ON "CrystalTransaction"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Friendship_userAId_status_idx" ON "Friendship"("userAId", "status");

-- CreateIndex
CREATE INDEX "Friendship_userBId_status_idx" ON "Friendship"("userBId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Friendship_userAId_userBId_key" ON "Friendship"("userAId", "userBId");

-- CreateIndex
CREATE UNIQUE INDEX "LeagueGroup_weekStart_ordinal_key" ON "LeagueGroup"("weekStart", "ordinal");

-- CreateIndex
CREATE INDEX "LeagueMembership_leagueId_idx" ON "LeagueMembership"("leagueId");

-- CreateIndex
CREATE UNIQUE INDEX "LeagueMembership_userId_weekStart_key" ON "LeagueMembership"("userId", "weekStart");

-- CreateIndex
CREATE UNIQUE INDEX "LeagueMembership_leagueId_seat_key" ON "LeagueMembership"("leagueId", "seat");

-- AddForeignKey
ALTER TABLE "CommunityProfile" ADD CONSTRAINT "CommunityProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyCheckIn" ADD CONSTRAINT "DailyCheckIn_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrystalTransaction" ADD CONSTRAINT "CrystalTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_userAId_fkey" FOREIGN KEY ("userAId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_userBId_fkey" FOREIGN KEY ("userBId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeagueMembership" ADD CONSTRAINT "LeagueMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeagueMembership" ADD CONSTRAINT "LeagueMembership_leagueId_fkey" FOREIGN KEY ("leagueId") REFERENCES "LeagueGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- These protect invariants even when concurrent requests reach different workers.
ALTER TABLE "CommunityProfile" ADD CONSTRAINT "CommunityProfile_nonnegative_wallet" CHECK ("crystals" >= 0);
ALTER TABLE "CommunityProfile" ADD CONSTRAINT "CommunityProfile_freeze_capacity" CHECK ("freezes" BETWEEN 0 AND 2);
ALTER TABLE "CommunityProfile" ADD CONSTRAINT "CommunityProfile_streak_bounds" CHECK ("loginStreak" >= 0 AND "longestLoginStreak" >= "loginStreak" AND "totalCheckInDays" >= "loginStreak");
ALTER TABLE "CrystalTransaction" ADD CONSTRAINT "CrystalTransaction_valid_balance" CHECK ("amount" <> 0 AND "balanceAfter" >= 0);
ALTER TABLE "DailyCheckIn" ADD CONSTRAINT "DailyCheckIn_valid_rewards" CHECK ("streakAfter" > 0 AND "crystalsAwarded" >= 0 AND "freezesUsed" BETWEEN 0 AND 2);
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_valid_pair" CHECK ("userAId" <> "userBId" AND "requestedById" IN ("userAId", "userBId"));
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_valid_status" CHECK ("status" IN ('pending', 'accepted'));
ALTER TABLE "LeagueMembership" ADD CONSTRAINT "LeagueMembership_capacity" CHECK ("seat" BETWEEN 1 AND 20);
ALTER TABLE "LeagueMembership" ADD CONSTRAINT "LeagueMembership_valid_result" CHECK ("prize" >= 0 AND ("finalXp" IS NULL OR "finalXp" >= 0) AND ("finalRank" IS NULL OR "finalRank" BETWEEN 1 AND 20));

COMMIT;

