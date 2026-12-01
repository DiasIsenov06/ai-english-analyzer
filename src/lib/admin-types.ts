export type AdminAccount = {
  id: string; email: string; displayName: string; handle: string | null;
  role: 'user' | 'admin'; isSuspended: boolean; suspensionReason: string | null;
  createdAt: string; totalXp: number; weeklyXp: number; completedLessons: number;
  loginStreak: number; crystals: number; freezes: number;
};
export type AdminAuditEntry = {
  id: string; action: string; reason: string; createdAt: string;
  actor: string; targetUserId: string | null; targetName: string | null;
};
export type AdminOverview = {
  generatedAt: string; weekStart: string; timezone: string;
  stats: { users: number; admins: number; suspended: number; active7Days: number; totalXp: number;
    weeklyXp: number; completedLessons: number; crystalsInCirculation: number; weekGroups: number };
  system: { database: 'ok'; aiEnabled: boolean; externalAiConfigured: boolean };
  curriculum: { level: string; lessons: number; exercises: number; items: { id: string; title: string; exercises: number }[] }[];
  audit: AdminAuditEntry[];
};
export type AdminUsers = { users: AdminAccount[]; total: number; page: number; pageSize: number; pages: number };
export type AdminUserDetail = {
  user: AdminAccount;
  learning: { accuracy: number | null; practiceDays: number; levels: { level: string; completed: number; total: number }[];
    recentAttempts: { title: string; level: string; accuracy: number; xpEarned: number; completedAt: string }[] };
  wallet: { id: string; reason: string; amount: number; balanceAfter: number; createdAt: string }[];
  leagues: { weekStart: string; groupNumber: number; finalRank: number | null; finalXp: number | null; prize: number }[];
  audit: AdminAuditEntry[];
};
