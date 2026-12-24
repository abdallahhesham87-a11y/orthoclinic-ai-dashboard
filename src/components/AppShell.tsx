import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  Database,
  FileSignature,
  FileText,
  Globe,
  LayoutDashboard,
  Lock,
  Menu,
  Moon,
  Pill,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCircle2,
  Users,
  WandSparkles,
  X,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { useLanguage } from '../context/LanguageContext';
import type { ClinicRole } from '../types/clinic';
import type { DashboardView } from '../types/ortho';
import { canAccessView, getRoleLabel } from '../utils/permissions';

export interface AppNotification {
  id: string;
  type: 'red-flag' | 'review' | 'followup' | 'system';
  title: string;
  detail: string;
  actionView: DashboardView;
  reportId?: string;
  patientId?: string;
  localPatientId?: string;
  severity?: string;
  eventDate?: string;
  deliverySummary?: string;
  canOpenPatient?: boolean;
  isPersistent?: boolean;
}

export interface SearchHit {
  id: string;
  group: 'patient' | 'report' | 'guideline' | 'prompt';
  title: string;
  subtitle: string;
  view: DashboardView;
  reportId?: string;
  patientId?: string;
  localPatientId?: string;
}

interface AppShellProps {
  view: DashboardView;
  onSelectView: (view: DashboardView) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  connected: boolean;
  loading: boolean;
  syncedAt?: string;
  onRefresh: () => void;
  notifications: AppNotification[];
  readNotificationIds: string[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: (ids: string[]) => void;
  onSelectNotification?: (notif: AppNotification) => void;
  searchHits: SearchHit[];
  onSelectSearchHit: (hit: SearchHit) => void;
  children: React.ReactNode;
}

interface NavGroupConfig {
  groupKey: 'clinical' | 'workflows' | 'intelligence' | 'governance';
  items: Array<{ id: DashboardView; icon: React.ComponentType<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroupConfig[] = [
  {
    groupKey: 'clinical',
    items: [
      { id: 'overview', icon: LayoutDashboard },
      { id: 'patients', icon: Users },
      { id: 'consultation', icon: Sparkles },
      { id: 'prescriptions', icon: FileSignature },
      { id: 'favourites', icon: Pill },
      { id: 'reports', icon: FileText },
    ],
  },
  {
    groupKey: 'workflows',
    items: [
      { id: 'intake', icon: ClipboardList },
      { id: 'scheduling', icon: CalendarDays },
      { id: 'followups', icon: CalendarClock },
    ],
  },
  {
    groupKey: 'intelligence',
    items: [
      { id: 'guidelines', icon: BookOpen },
      { id: 'prompts', icon: WandSparkles },
      { id: 'analytics', icon: BarChart3 },
    ],
  },
  {
    groupKey: 'governance',
    items: [
      { id: 'library', icon: Database },
      { id: 'staff', icon: ShieldCheck },
      { id: 'settings', icon: Settings },
    ],
  },
];

function formatSyncTime(iso: string | undefined, locale: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}

export function AppShell({
  view,
  onSelectView,
  theme,
  onToggleTheme,
  connected,
  loading,
  syncedAt,
  onRefresh,
  notifications,
  readNotificationIds,
  onMarkRead,
  onMarkAllRead,
  onSelectNotification,
  searchHits,
  onSelectSearchHit,
  children,
}: AppShellProps) {
  const { lang, dir, isAr, toggleLang, t } = useLanguage();
  const { ramadanMode, setRamadanMode, activeRole, setActiveRole } = useClinic();
  // Floating overlay left menu — never shifts or resizes the main page on desktop or mobile
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | AppNotification['type']>('all');
  const [profileOpen, setProfileOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Close drawer with Escape without touching main page layout
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !readNotificationIds.includes(n.id)).length,
    [notifications, readNotificationIds]
  );

  const filteredNotifs = useMemo(
    () => (notifFilter === 'all' ? notifications : notifications.filter((n) => n.type === notifFilter)),
    [notifications, notifFilter]
  );

  const filteredSearch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return searchHits
      .filter(
        (h) =>
          h.title.toLowerCase().includes(q) ||
          h.subtitle.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [searchHits, searchQuery]);

  const activeMeta = t.views[view];

  const handleNav = (id: DashboardView) => {
    onSelectView(id);
    setMenuOpen(false);
  };

  const closedTranslateClass = dir === 'rtl' ? 'translate-x-full' : '-translate-x-full';

  return (
    <div className="min-h-screen w-full bg-[#f3f6fa] text-slate-900 dark:bg-[#08111f] dark:text-slate-100">
      {/* Independent floating overlay backdrop (click outside to close) */}
      <div
        aria-hidden={!menuOpen}
        onClick={() => setMenuOpen(false)}
        className={`fixed inset-0 z-40 bg-slate-950/55 backdrop-blur-xs transition-opacity duration-200 print:hidden ${
          menuOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Independent floating overlay drawer — identical on desktop and mobile; never shifts main page */}
      <aside
        aria-hidden={!menuOpen}
        aria-label={isAr ? 'القائمة الجانبية' : 'Navigation drawer'}
        className={`fixed inset-y-0 start-0 z-50 flex h-full w-72 max-w-[85vw] flex-col border-e border-slate-800/80 bg-[#081526] text-slate-200 shadow-2xl transition-transform duration-200 ease-out dark:bg-[#060d18] print:hidden ${
          menuOpen ? 'translate-x-0 pointer-events-auto' : `${closedTranslateClass} pointer-events-none`
        }`}
      >
        {/* Brand mark & Close button */}
        <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-slate-800/80 px-4">
          <button
            type="button"
            onClick={() => handleNav('overview')}
            className="flex min-w-0 items-center gap-3 text-start"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
              <Activity className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-bold tracking-tight text-white">
                {t.brand}
              </div>
              <div className="truncate text-[10px] text-teal-300/80">
                {isAr ? 'ذكاء العظام السريري' : 'Orthopedic Platform'}
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen(false)}
            aria-label={t.topbar.closeMenu}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation groups */}
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Main navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.groupKey}>
              <div className="mb-1.5 px-3 text-[10px] font-semibold tracking-wider text-slate-400/90 uppercase">
                {t.groups[group.groupKey]}
              </div>
              <div className="space-y-0.5">
                {group.items.map(({ id, icon: Icon }) => {
                  const active = view === id;
                  const allowed = canAccessView(activeRole, id);
                  const label = t.views[id].nav;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleNav(id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs font-medium transition ${
                        !allowed
                          ? 'text-slate-500/75 hover:bg-slate-900/70 hover:text-slate-400'
                          : active
                            ? 'bg-teal-600/20 text-teal-200 ring-1 ring-teal-500/40'
                            : 'text-slate-300/90 hover:bg-slate-800/70 hover:text-white'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            !allowed ? 'text-slate-600' : active ? 'text-teal-300' : 'text-slate-400'
                          }`}
                        />
                        <span className="truncate">{label}</span>
                      </span>
                      {!allowed && <Lock className="h-3.5 w-3.5 shrink-0 text-amber-500/75" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom connection summary */}
        <div className="shrink-0 border-t border-slate-800/80 p-3">
          <div className="rounded-xl bg-slate-900/90 px-3 py-2.5 text-[11px] text-slate-300">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-white">
                {connected ? t.topbar.connected : t.topbar.offline}
              </span>
              <span
                className={`h-2 w-2 rounded-full ${connected ? 'bg-teal-400' : 'bg-amber-400'}`}
              />
            </div>
            <div className="mt-1 text-[10px] text-slate-400 tabular-nums">
              {t.topbar.lastUpdated}: {formatSyncTime(syncedAt, lang === 'ar' ? 'ar-EG' : 'en-US')}
            </div>
          </div>
        </div>
      </aside>

      {/* Main area — always 100% width and unaffected by drawer open/close state */}
      <div className="flex min-h-screen w-full min-w-0 flex-col">
        {/* Global Header */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm dark:border-slate-800 dark:bg-[#0a1628]/95 lg:px-6 print:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-label={t.topbar.toggleSidebar}
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
                menuOpen
                  ? 'border-teal-500 bg-teal-50 text-teal-700 dark:border-teal-500/60 dark:bg-teal-950/50 dark:text-teal-300'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => onSelectView('overview')}
              className="hidden shrink-0 items-center gap-2 sm:flex"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-white shadow-xs">
                <Activity className="h-4 w-4" />
              </div>
              <span className="hidden text-xs font-extrabold tracking-tight text-slate-900 dark:text-white xl:inline">
                {t.brand}
              </span>
            </button>

            <div className="hidden h-5 w-px bg-slate-200 dark:bg-slate-800 sm:block" />

            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-white sm:text-base">
                {activeMeta.title}
              </h1>
            </div>
          </div>

          {/* Global search */}
          <div className="relative hidden max-w-md flex-1 md:block">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchInputRef}
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => window.setTimeout(() => setSearchOpen(false), 180)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder={t.topbar.searchPlaceholder}
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 ps-9 pe-3 text-xs text-slate-800 outline-none transition focus:border-teal-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-100 dark:focus:border-teal-500 dark:focus:bg-slate-900"
            />
            {searchOpen && searchQuery.trim() && (
              <div className="absolute start-0 end-0 top-11 z-40 max-h-80 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-[#0d1829]">
                {filteredSearch.length === 0 ? (
                  <p className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    {t.topbar.searchEmpty}
                  </p>
                ) : (
                  filteredSearch.map((hit) => (
                    <button
                      key={hit.id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onSelectSearchHit(hit);
                        setSearchQuery('');
                        setSearchOpen(false);
                      }}
                      className="flex w-full items-start justify-between gap-3 rounded-xl px-3 py-2 text-start transition hover:bg-slate-50 dark:hover:bg-slate-800/70"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                          {hit.title}
                        </div>
                        <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {hit.subtitle}
                        </div>
                      </div>
                      <span className="shrink-0 text-[10px] font-medium text-teal-700 capitalize dark:text-teal-400">
                        {hit.group}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Right action cluster */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setRamadanMode(!ramadanMode)}
              title={isAr ? 'وضع رمضان' : 'Toggle Ramadan Mode'}
              className={`hidden h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition sm:inline-flex ${
                ramadanMode
                  ? 'border-indigo-500 bg-indigo-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">{isAr ? 'رمضان' : 'Ramadan'}</span>
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              title={loading ? t.topbar.updating : t.topbar.refresh}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:border-teal-500 hover:text-teal-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden xl:inline">{loading ? t.topbar.updating : t.topbar.refresh}</span>
            </button>

            <button
              type="button"
              onClick={toggleLang}
              aria-label="Toggle language"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Globe className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              <span>{lang === 'en' ? 'العربية' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                aria-label={t.topbar.notifications}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -end-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute end-0 top-11 z-40 w-80 max-w-[90vw] rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-[#0d1829]">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {t.topbar.notifications}
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onMarkAllRead(notifications.map((n) => n.id))}
                        className="text-[11px] font-medium text-teal-700 hover:underline dark:text-teal-400"
                      >
                        {t.topbar.markAllRead}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1 border-b border-slate-100 px-3 py-2 dark:border-slate-800">
                    {(
                      [
                        ['all', t.topbar.allTypes],
                        ['red-flag', isAr ? 'علامة حمراء' : 'Red flags'],
                        ['review', isAr ? 'مراجعة' : 'Reviews'],
                        ['followup', isAr ? 'متابعة' : 'Follow-ups'],
                        ['system', isAr ? 'نظام' : 'System'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setNotifFilter(k)}
                        className={`rounded-md px-2 py-1 text-[10px] font-medium transition ${
                          notifFilter === k
                            ? 'bg-teal-600 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                  <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                    {filteredNotifs.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                        {t.topbar.noNotifications}
                      </p>
                    ) : (
                      filteredNotifs.map((n) => {
                        const isRead = readNotificationIds.includes(n.id);
                        return (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              onMarkRead(n.id);
                              if (onSelectNotification) onSelectNotification(n);
                              else onSelectView(n.actionView);
                              setNotifOpen(false);
                            }}
                            className={`flex w-full items-start gap-2.5 px-4 py-3 text-start transition hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                              isRead ? 'opacity-65' : ''
                            }`}
                          >
                            <span
                              className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                                n.type === 'red-flag'
                                  ? 'bg-rose-500'
                                  : n.type === 'review'
                                    ? 'bg-amber-500'
                                    : n.type === 'followup'
                                      ? 'bg-blue-500'
                                      : 'bg-teal-500'
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                  {n.title}
                                </span>
                                {n.type === 'red-flag' && n.severity && (
                                  <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                                    {n.severity}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
                                {n.detail}
                              </div>
                              {(n.eventDate || n.deliverySummary) && (
                                <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-slate-400 dark:text-slate-500">
                                  {n.eventDate && <span>{n.eventDate}</span>}
                                  {n.deliverySummary && <span>{n.deliverySummary}</span>}
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                  <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2 dark:border-slate-800 dark:bg-slate-900/40">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectView('settings');
                        setNotifOpen(false);
                      }}
                      className="text-[11px] font-semibold text-teal-700 hover:underline dark:text-teal-400"
                    >
                      {isAr ? 'إدارة اشتراكات البريد الإلكتروني ←' : 'Manage email subscriptions →'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Profile menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                aria-label={t.topbar.profile}
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition hover:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <UserCircle2 className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                <span className="hidden capitalize xl:inline">{getRoleLabel(activeRole, isAr)}</span>
              </button>

              {profileOpen && (
                <div className="absolute end-0 top-11 z-40 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-[#0d1829]">
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    {t.topbar.profile}
                  </div>
                  <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                    {getRoleLabel(activeRole, isAr)} · {t.topbar.profileRole}
                  </div>
                  <div className="mt-3">
                    <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {isAr ? 'تبديل الدور التجريبي' : 'Switch Demo Session Role'}
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(['physician', 'receptionist', 'admin'] as ClinicRole[]).map((role) => (
                        <button
                          key={role}
                          type="button"
                          onClick={() => setActiveRole(role)}
                          className={`rounded-lg border px-2 py-1.5 text-[10.5px] font-bold capitalize transition ${
                            activeRole === role
                              ? 'border-teal-500 bg-teal-600 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                          }`}
                        >
                          {role === 'admin' ? 'Admin' : role === 'receptionist' ? 'Recep.' : 'Doctor'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="mt-2.5 text-[10.5px] leading-4 text-slate-500 dark:text-slate-400">
                    {activeRole === 'physician'
                      ? isAr
                        ? 'الطبيب فقط يمكنه رؤية أسماء المرضى والروشتات والاستشارات.'
                        : 'Physician sees full patient names, consultations, SOAP notes, and prescriptions.'
                      : isAr
                        ? 'تم إخفاء أسماء المرضى والوصول السريري لهذا الدور.'
                        : 'Patient names and physician-only modules are restricted for this role.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectView('staff');
                      setProfileOpen(false);
                    }}
                    className="mt-3 w-full rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 dark:bg-teal-700"
                  >
                    {isAr ? 'إدارة الصلاحيات وسجل التدقيق' : 'Permissions & Audit Log'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 px-4 py-5 lg:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-3 dark:border-slate-800/80 print:hidden">
            <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">
              {activeMeta.subtitle}
            </p>
            <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
              {t.common.syntheticBanner}
            </span>
          </div>

          <div key={view} className="animate-view-in">
            {children}
          </div>

          <footer className="flex flex-wrap justify-between gap-3 border-t border-slate-200 pt-5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400 print:hidden">
            <span>{t.common.footerLeft}</span>
            <span>{t.common.footerRight}</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
