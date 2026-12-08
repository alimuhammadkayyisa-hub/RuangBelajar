import React from 'react';
import {
  Activity,
  Bell,
  BookOpen,
  Calendar,
  Home,
  Pencil,
  PlusCircle,
  Search,
  Sparkles,
  User,
} from 'lucide-react';
import { JURUSAN_MAP } from '../data/courses';
import type { SessionMode } from '../utils/studyLogic';
import { MakaraWatermark, RuangBarengLogoSvg } from './BrandMark';
import {
  getUserInitials,
  type AppNotification,
  type RoutePath,
  type UserAccount,
} from './types';

interface AppShellProps {
  route: RoutePath;
  user: UserAccount;
  mySessionsCount: number;
  notifications: AppNotification[];
  isNotifOpen: boolean;
  onToggleNotif: () => void;
  onMarkNotificationsRead: () => void;
  onNavigate: (nextRoute: RoutePath) => void;
  onSwitchMode: (mode: SessionMode) => void;
  onOpenEditProfile: () => void;
  children: React.ReactNode;
}

export function AppShell({
  route,
  user,
  mySessionsCount,
  notifications,
  isNotifOpen,
  onToggleNotif,
  onMarkNotificationsRead,
  onNavigate,
  onSwitchMode,
  onOpenEditProfile,
  children,
}: AppShellProps) {
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const initials = getUserInitials(user.nama);
  const isDetailSession = route.startsWith('/sesi/');
  const shortYear = String(user.angkatan || 2024).slice(-2);

  const desktopNavItems: Array<{
    path: RoutePath;
    label: string;
    icon: React.ReactNode;
    active: boolean;
    badge?: number;
  }> = [
    {
      path: '/dashboard',
      label: 'Dashboard',
      icon: <Home className="w-5 h-5 shrink-0" aria-hidden="true" />,
      active: route === '/dashboard',
    },
    {
      path: '/ai-tutor',
      label: 'AI Tutor',
      icon: <Sparkles className="w-5 h-5 shrink-0" aria-hidden="true" />,
      active: route === '/ai-tutor',
    },
    {
      path: '/join-sesi',
      label: 'Cari Teman',
      icon: <Search className="w-5 h-5 shrink-0" aria-hidden="true" />,
      active: route === '/join-sesi' || isDetailSession,
    },
    {
      path: '/buat-sesi',
      label: 'Buat Sesi',
      icon: <PlusCircle className="w-5 h-5 shrink-0" aria-hidden="true" />,
      active: route === '/buat-sesi',
    },
    {
      path: '/sesi-saya',
      label: 'Sesi Saya',
      icon: <Calendar className="w-5 h-5 shrink-0" aria-hidden="true" />,
      active: route === '/sesi-saya',
      badge: mySessionsCount,
    },
    {
      path: '/kurikulum',
      label: 'Kurikulum',
      icon: <BookOpen className="w-5 h-5 shrink-0" aria-hidden="true" />,
      active: route === '/kurikulum',
    },
    {
      path: '/profil',
      label: 'Profil',
      icon: <User className="w-5 h-5 shrink-0" aria-hidden="true" />,
      active: route === '/profil',
    },
    {
      path: '/admin-ai',
      label: 'Monitor AI',
      icon: <Activity className="w-5 h-5 shrink-0" aria-hidden="true" />,
      active: route === '/admin-ai',
    },
  ];

  const renderNotifPopover = () => {
    if (!isNotifOpen) return null;
    return (
      <div
        role="region"
        aria-label="Pusat Notifikasi Akademik"
        className="bg-light-surface-container-lowest text-light-on-surface border-2 border-navy/25 rounded-xl shadow-xl p-4 z-50 animate-modal-spring"
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-light-outline-variant">
          <div className="min-w-0">
            <p className="font-headline font-semibold text-sm text-navy">
              Notifikasi Akademik
            </p>
            <p className="font-mono text-[11px] text-light-on-surface-variant">
              Update sesi &amp; partner
            </p>
          </div>
          {notifications.length > 0 && (
            <button
              type="button"
              onClick={onMarkNotificationsRead}
              className="text-xs font-label font-semibold text-navy hover:text-strawberry hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              Tandai dibaca
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <div className="py-5 text-center">
            <p className="font-title text-sm text-navy mb-1">
              Belum Ada Notifikasi Baru
            </p>
            <p className="font-body text-xs text-light-on-surface-variant">
              Aktivitas sesi belajar dan teman yang bergabung akan tampil di sini.
            </p>
          </div>
        ) : (
          <div className="max-h-64 overflow-y-auto divide-y divide-light-outline-variant/60 mt-2">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`py-2.5 px-2.5 rounded-lg ${
                  n.isRead ? 'opacity-75' : 'bg-pale-shell/35'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-xs font-semibold text-navy">
                    {n.title}
                  </span>
                  <span className="font-mono text-[10px] text-light-on-surface-variant shrink-0">
                    {n.createdAt}
                  </span>
                </div>
                <p className="font-body text-xs text-light-on-surface-variant mt-0.5 leading-relaxed">
                  {n.message}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-ivory text-light-on-surface font-body">
      {/* Playful Navy Sidebar (Desktop) */}
      <aside className="hidden lg:flex lg:flex-col lg:justify-between lg:w-64 lg:shrink-0 min-h-screen bg-navy text-ivory p-6 sticky top-0 self-start">
        <div className="flex flex-col gap-7">
          {/* Ivory Brand Pill */}
          <button
            type="button"
            onClick={() => onNavigate('/dashboard')}
            className="flex items-center gap-2.5 bg-ivory text-navy rounded-xl px-3.5 py-2.5 text-left cursor-pointer hover:opacity-95 transition-opacity"
          >
            <RuangBarengLogoSvg className="w-9 h-7 shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="font-headline text-headline-sm leading-none">
                <span className="text-navy">Ruang</span>
                <span className="text-strawberry">Bareng</span>
              </span>
              <span className="font-label text-label-md text-light-on-surface-variant">
                Fasilkom UI
              </span>
            </div>
          </button>

          {/* Navigation with Playful Dandelion Active State */}
          <nav className="flex flex-col gap-1.5" aria-label="Navigasi utama">
            {desktopNavItems.map((item) => (
              <button
                key={item.path}
                type="button"
                onClick={() => onNavigate(item.path)}
                aria-current={item.active ? 'page' : undefined}
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 min-h-[44px] font-label text-label-lg transition-colors duration-state-change cursor-pointer text-left ${
                  item.active
                    ? 'rounded-xl bg-dandelion text-on-dandelion'
                    : 'rounded-lg text-ivory/90 hover:bg-ivory/10'
                }`}
              >
                <span className="inline-flex items-center gap-3 min-w-0">
                  {item.icon}
                  <span className="whitespace-nowrap truncate">{item.label}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span
                      className={`inline-flex items-center justify-center min-w-6 h-5 px-1.5 rounded-full font-mono text-[11px] font-semibold tabular-nums ${
                        item.active
                          ? 'bg-strawberry text-ivory'
                          : 'bg-ivory/20 text-ivory'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                  {item.active && (
                    <span className="w-2 h-2 rounded-full bg-strawberry" aria-hidden="true" />
                  )}
                </span>
              </button>
            ))}
          </nav>
        </div>

        {/* Mode Switcher, Notifications, Edit Profile & User Profile Footer */}
        <div className="flex flex-col gap-3.5 pt-5 border-t border-ivory/20">
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-ivory/80">
              Mode Belajar Aktif
            </span>
            <div
              className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-ivory/15"
              role="group"
              aria-label="Pilih mode belajar"
            >
              <button
                type="button"
                onClick={() => onSwitchMode('offline')}
                className={`px-2.5 py-1.5 rounded-md font-label text-label-md transition-colors cursor-pointer ${
                  user.mode_terakhir === 'offline'
                    ? 'bg-dandelion text-on-dandelion'
                    : 'text-ivory hover:bg-ivory/10'
                }`}
              >
                Offline
              </button>
              <button
                type="button"
                onClick={() => onSwitchMode('online')}
                className={`px-2.5 py-1.5 rounded-md font-label text-label-md transition-colors cursor-pointer ${
                  user.mode_terakhir === 'online'
                    ? 'bg-dandelion text-on-dandelion'
                    : 'text-ivory hover:bg-ivory/10'
                }`}
              >
                Online
              </button>
            </div>
          </div>

          <div className="relative flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleNotif}
              aria-label="Pusat Notifikasi"
              aria-expanded={isNotifOpen}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-ivory/10 hover:bg-ivory/15 text-ivory font-label text-label-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Bell className="w-4 h-4 text-dandelion shrink-0" aria-hidden="true" />
              <span>Notifikasi</span>
              {unreadCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-strawberry text-ivory font-mono text-[10px] font-bold tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={onOpenEditProfile}
              aria-label="Edit Profil Mahasiswa"
              title="Edit Profil (Nama, Jurusan & Angkatan)"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-ivory/10 hover:bg-ivory/15 text-ivory transition-colors cursor-pointer shrink-0"
            >
              <Pencil className="w-4 h-4 text-dandelion" aria-hidden="true" />
            </button>

            {isNotifOpen && (
              <div className="hidden lg:block absolute left-0 bottom-12 w-80 z-50">
                {renderNotifPopover()}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('/profil')}
            className="flex items-center gap-3 p-2.5 rounded-xl bg-ivory/10 hover:bg-ivory/15 transition-colors duration-state-change text-left cursor-pointer"
          >
            <div className="w-9 h-9 rounded-full bg-dandelion text-on-dandelion border-2 border-dandelion font-headline font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden">
              {user.photoUrl ? (
                <img
                  src={user.photoUrl}
                  alt={user.nama}
                  className="w-full h-full object-cover"
                />
              ) : (
                initials
              )}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-label text-label-lg text-ivory truncate">
                {user.nama}
              </span>
              <span className="font-body text-body-md text-ivory/85 truncate">
                {JURUSAN_MAP[user.prodi]} &apos;{shortYear}
              </span>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Area + Faint Centered Makara Watermark */}
      <div className="flex-1 flex flex-col min-w-0 relative overflow-x-clip">
        <MakaraWatermark />

        {/* Mobile/Tablet Top Header */}
        <header className="lg:hidden sticky top-0 z-30 bg-navy text-ivory px-3 py-2.5 flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => onNavigate('/dashboard')}
            className="inline-flex items-center gap-1.5 bg-ivory text-navy px-2 py-1 rounded-lg cursor-pointer shrink-0"
          >
            <RuangBarengLogoSvg className="w-6 h-5 shrink-0" />
            <span className="font-headline text-base sm:text-headline-sm">
              <span className="text-navy">Ruang</span>
              <span className="text-strawberry">Bareng</span>
            </span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0 relative">
            <button
              type="button"
              onClick={() => onNavigate('/kurikulum')}
              aria-label="Kurikulum Fasilkom UI"
              className={`inline-flex items-center justify-center w-8 h-8 sm:w-auto sm:px-2.5 rounded-lg font-label text-label-md whitespace-nowrap cursor-pointer ${
                route === '/kurikulum'
                  ? 'bg-dandelion text-on-dandelion'
                  : 'bg-ivory/15 text-ivory hover:bg-ivory/20'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 sm:mr-1 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Kurikulum</span>
            </button>

            <button
              type="button"
              onClick={onToggleNotif}
              aria-label="Notifikasi Mobile"
              className="relative inline-flex items-center justify-center w-8 h-8 rounded-lg bg-ivory/15 text-ivory hover:bg-ivory/20 cursor-pointer"
            >
              <Bell className="w-4 h-4 text-dandelion" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-strawberry text-ivory font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            <div
              className="grid grid-cols-2 gap-0.5 p-0.5 rounded-lg bg-ivory/15"
              role="group"
              aria-label="Pilih mode belajar"
            >
              <button
                type="button"
                onClick={() => onSwitchMode('offline')}
                className={`px-2 py-1 rounded-md font-label text-[11px] sm:text-label-md cursor-pointer ${
                  user.mode_terakhir === 'offline'
                    ? 'bg-dandelion text-on-dandelion'
                    : 'text-ivory'
                }`}
              >
                Offline
              </button>
              <button
                type="button"
                onClick={() => onSwitchMode('online')}
                className={`px-2 py-1 rounded-md font-label text-[11px] sm:text-label-md cursor-pointer ${
                  user.mode_terakhir === 'online'
                    ? 'bg-dandelion text-on-dandelion'
                    : 'text-ivory'
                }`}
              >
                Online
              </button>
            </div>

            {isNotifOpen && (
              <div className="lg:hidden absolute right-0 top-10 w-72 sm:w-80 z-50">
                {renderNotifPopover()}
              </div>
            )}
          </div>
        </header>

        {/* Main Content */}
        <main className="relative z-10 flex-1 px-4 py-6 sm:px-8 lg:px-10 lg:py-8 pb-24 lg:pb-12 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-light-surface-container-lowest border-t border-light-outline-variant px-2 py-1.5 grid grid-cols-5 gap-1"
        aria-label="Navigasi seluler"
      >
        {(
          [
            {
              path: '/dashboard' as const,
              label: 'Dashboard',
              active: route === '/dashboard',
              icon: <Home className="w-5 h-5" aria-hidden="true" />,
            },
            {
              path: '/ai-tutor' as const,
              label: 'AI Tutor',
              active: route === '/ai-tutor',
              icon: <Sparkles className="w-5 h-5" aria-hidden="true" />,
            },
            {
              path: '/join-sesi' as const,
              label: 'Cari',
              active: route === '/join-sesi' || isDetailSession,
              icon: <Search className="w-5 h-5" aria-hidden="true" />,
            },
            {
              path: '/buat-sesi' as const,
              label: 'Buat',
              active: route === '/buat-sesi',
              icon: <PlusCircle className="w-5 h-5" aria-hidden="true" />,
            },
            {
              path: '/profil' as const,
              label: 'Profil',
              active: route === '/profil' || route === '/admin-ai',
              icon: <User className="w-5 h-5" aria-hidden="true" />,
            },
          ]
        ).map((tab) => (
          <button
            key={tab.path}
            type="button"
            onClick={() => onNavigate(tab.path)}
            aria-current={tab.active ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 min-h-[44px] rounded-md font-label text-[11px] font-semibold cursor-pointer transition-colors ${
              tab.active
                ? 'text-navy bg-pale-shell/35'
                : 'text-light-on-surface-variant'
            }`}
          >
            {tab.icon}
            <span className="whitespace-nowrap">{tab.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
