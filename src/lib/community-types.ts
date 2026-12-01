import type { LearningAchievement } from './learning-types';
import type { AvatarConfig } from './avatar';

export type FriendshipStatus = 'self' | 'none' | 'incoming' | 'outgoing' | 'friends';
export type AvatarColor = 'mint' | 'purple' | 'blue' | 'orange';
export type PublicLearner = {
  userId: string; handle: string; displayName: string; avatarColor: AvatarColor; avatar: AvatarConfig;
  totalXp: number; streak: number; friendship: FriendshipStatus;
};
export type PublicProfile = PublicLearner & {
  longestStreak: number; completedLessons: number; totalLessons: number;
  achievements: LearningAchievement[]; joinedAt: string;
};
export type CommunitySummary = {
  profile: PublicLearner; crystals: number; freezes: number; maxFreezes: number;
  streak: number; longestStreak: number; totalCheckInDays: number; checkedInToday: boolean;
  lastCheckInDate: string | null; nextBonusIn: number; bonusAmount: number; incomingRequests: number;
  timezone: string;
  needsProfileName: boolean;
};
export type CheckInResponse = {
  summary: CommunitySummary;
  checkIn: { alreadyCheckedIn: boolean; crystalsAwarded: number; freezesUsed: number; streakReset: boolean };
};
export type FriendsResponse = { friends: PublicLearner[]; incoming: PublicLearner[]; outgoing: PublicLearner[] };
export type FriendAction = 'send' | 'accept' | 'decline' | 'cancel' | 'remove';
export type CrystalEntry = { id: string; reason: string; amount: number; balanceAfter: number; createdAt: string };
export type ShopResponse = {
  summary: CommunitySummary;
  items: { id: 'streak-freeze'; name: string; description: string; price: number }[];
  transactions: CrystalEntry[];
};
export type LeagueRow = PublicLearner & { rank: number; weeklyXp: number; prize: number; isMe: boolean };
export type LeagueHistory = { leagueId: string; weekStart: string; rank: number; weeklyXp: number; prize: number; groupSize: number };
export type LeagueResponse = {
  leagueId: string; weekStart: string; endsAt: string; timezone: string; capacity: number;
  groupNumber: number; members: LeagueRow[]; myRank: number; myWeeklyXp: number;
  prizes: { rank: number; crystals: number }[]; history: LeagueHistory[];
};
