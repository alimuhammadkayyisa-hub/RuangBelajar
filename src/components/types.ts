import type { JurusanCode } from '../data/courses';
import type { SessionMode, SharedMaterialRecord } from '../utils/studyLogic';

export type RoutePath =
  | '/login'
  | '/pilih-mode'
  | '/dashboard'
  | '/buat-sesi'
  | '/join-sesi'
  | '/detail-sesi'
  | '/sesi-saya'
  | '/profil'
  | '/kurikulum'
  | '/ai-tutor'
  | '/admin-ai'
  | `/sesi/${string}`;

export interface UserAccount {
  uid: string;
  email: string;
  nama: string;
  prodi: JurusanCode;
  angkatan: number;
  mode_terakhir: SessionMode;
  streak_hari: number;
  total_jam_belajar: number;
  helpful_count: number;
  photoUrl?: string;
  onboarded?: boolean;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  isRead: boolean;
  sessionId?: string;
}

export interface FavoritePartnerItem {
  id: string;
  nama: string;
  initials: string;
  prodiLabel: string;
  matkulCocok?: string;
  frekuensiBareng?: number;
}

export interface GoalItem {
  id: string;
  userId: string;
  userName: string;
  teksTarget: string;
  isDone: boolean;
}

export interface RoomPollState {
  question: string;
  codeSnippet?: string;
  options: string[];
  correctIndex?: number;
  revealed?: boolean;
  votesByUser: Record<string, number>;
}

export interface FeynmanQueueItem {
  id: string;
  userName: string;
  topik: string;
  status: 'menunggu' | 'menjelaskan' | 'selesai';
}

export interface RoomChatMessage {
  id: string;
  userId: string;
  userName: string;
  userInitials?: string;
  pesan: string;
  waktu: string;
}

export interface RoomRealtimeState {
  sessionId: string;
  timerSeconds: number;
  timerRunning: boolean;
  pomodoroPhase: string;
  pairProgramming: {
    driver: string;
    navigator: string;
  };
  poll: RoomPollState | null;
  feynmanQueue: FeynmanQueueItem[];
  chatMessages: RoomChatMessage[];
  sharedMaterials: SharedMaterialRecord[];
}

export function getUserInitials(name: string): string {
  const cleaned = (name || '').trim();
  if (!cleaned) return 'RB';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
