import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Lock,
  PlugZap,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { buildAuthenticatedHeaders } from '../lib/firebase';
import type {
  AdminAiOverviewResponse,
  LiveProbeStatus,
  ProviderHealthStatus,
  ProviderId,
  ProviderLiveProbeResult,
  ProviderRuntimeStatus,
} from '../types/ai';

interface AiAdminMonitoringPageProps {
  onShowToast: (msg: string) => void;
}

type AdminTab = 'live' | 'discovery' | 'logs';

function healthBadgeStyle(health: ProviderHealthStatus): string {
  switch (health) {
    case 'HEALTHY':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'DEGRADED':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'COOLDOWN':
      return 'bg-dandelion/30 text-on-dandelion border-dandelion';
    case 'CONFIGURATION_ERROR':
      return 'bg-light-error-container text-light-on-error-container border-strawberry/30';
    case 'DISCONTINUED':
    case 'DISABLED':
    case 'UNAVAILABLE':
    default:
      return 'bg-light-surface-container text-light-on-surface-variant border-light-outline-variant';
  }
}

function probeBadgeStyle(status: LiveProbeStatus): string {
  switch (status) {
    case 'VERIFIED_OK':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'UNCONFIGURED':
      return 'bg-light-surface-container text-light-on-surface-variant border-light-outline-variant';
    case 'RATE_LIMIT':
    case 'QUOTA_EXHAUSTED':
    case 'TIMEOUT':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    default:
      return 'bg-light-error-container text-light-on-error-container border-strawberry/30';
  }
}

export function AiAdminMonitoringPage({ onShowToast }: AiAdminMonitoringPageProps) {
  const [authChecking, setAuthChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [actorLabel, setActorLabel] = useState<string | null>(null);
  const [passcodeConfigured, setPasscodeConfigured] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminAiOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('live');
  const [savingConfig, setSavingConfig] = useState(false);
  const [testingAll, setTestingAll] = useState(false);
  const [testingProviderId, setTestingProviderId] = useState<ProviderId | null>(null);

  const adminHeaders = () => {
    const base = buildAuthenticatedHeaders();
    if (adminToken) {
      base['X-RuangBareng-Admin-Token'] = adminToken;
    }
    return base;
  };

  const checkAdminAuthStatus = async () => {
    setAuthChecking(true);
    try {
      const res = await fetch('/api/ai/admin/auth/status', {
        headers: adminHeaders(),
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      setAuthorized(Boolean(data.authenticated));
      setActorLabel(data.actor || null);
      setPasscodeConfigured(Boolean(data.passcodeConfigured));
    } catch {
      setAuthorized(false);
    } finally {
      setAuthChecking(false);
    }
  };

  const fetchOverview = async () => {
    setLoadingOverview(true);
    try {
      const res = await fetch('/api/ai/admin/overview', {
        headers: adminHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        const data = (await res.json()) as AdminAiOverviewResponse;
        setOverview(data);
      } else if (res.status === 403 || res.status === 401) {
        setAuthorized(false);
      }
    } catch {
      onShowToast('Gagal memuat metrik monitoring AI.');
    } finally {
      setLoadingOverview(false);
    }
  };

  useEffect(() => {
    void checkAdminAuthStatus();
  }, []);

  useEffect(() => {
    if (authorized) {
      void fetchOverview();
    }
  }, [authorized]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    try {
      const res = await fetch('/api/ai/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ passcode: passcodeInput }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Autentikasi admin gagal.');
      }
      setAdminToken(data.token || null);
      setAuthorized(true);
      setActorLabel(data.actor || 'Admin RuangBareng');
      setPasscodeInput('');
      onShowToast('Akses Konsol Monitoring AI diaktifkan.');
    } catch (err: unknown) {
      setLoginError(
        err instanceof Error ? err.message : 'Passcode admin tidak valid.'
      );
    }
  };

  const handleAdminLogout = async () => {
    await fetch('/api/ai/admin/auth/logout', {
      method: 'POST',
      headers: adminHeaders(),
      credentials: 'include',
    }).catch(() => {});
    setAdminToken(null);
    setAuthorized(false);
    setOverview(null);
    onShowToast('Sesi admin Monitoring AI dikunci kembali.');
  };

  const updateProviderConfig = async (
    providerId: ProviderId,
    patch: { enabled?: boolean; priority?: number; activeModel?: string }
  ) => {
    setSavingConfig(true);
    try {
      const res = await fetch('/api/ai/admin/config', {
        method: 'POST',
        headers: adminHeaders(),
        credentials: 'include',
        body: JSON.stringify({ providerId, ...patch }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memperbarui konfigurasi provider.');
      }
      if (data.overview) setOverview(data.overview as AdminAiOverviewResponse);
      onShowToast(`Konfigurasi ${providerId} diperbarui.`);
    } catch (err: unknown) {
      onShowToast(
        err instanceof Error ? err.message : 'Gagal memperbarui provider.'
      );
    } finally {
      setSavingConfig(false);
    }
  };

  const updateGlobalConfig = async (patch: {
    autoFallbackEnabled?: boolean;
    maxFailoverAttempts?: number;
    softQuotaThresholdRatio?: number;
  }) => {
    setSavingConfig(true);
    try {
      const res = await fetch('/api/ai/admin/config', {
        method: 'POST',
        headers: adminHeaders(),
        credentials: 'include',
        body: JSON.stringify({ global: patch }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memperbarui aturan orkestrator.');
      }
      if (data.overview) setOverview(data.overview as AdminAiOverviewResponse);
      onShowToast('Kebijakan orkestrator global diperbarui.');
    } catch (err: unknown) {
      onShowToast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleResetCooldown = async (providerId: ProviderId) => {
    try {
      const res = await fetch('/api/ai/admin/reset-cooldown', {
        method: 'POST',
        headers: adminHeaders(),
        credentials: 'include',
        body: JSON.stringify({ providerId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mereset cooldown.');
      }
      if (data.overview) setOverview(data.overview as AdminAiOverviewResponse);
      onShowToast(`Cooldown & circuit breaker ${providerId} direset.`);
    } catch (err: unknown) {
      onShowToast(err instanceof Error ? err.message : 'Gagal mereset cooldown.');
    }
  };

  const handleTestConnections = async (providerId?: ProviderId) => {
    if (providerId) {
      setTestingProviderId(providerId);
    } else {
      setTestingAll(true);
    }
    try {
      const res = await fetch('/api/ai/admin/test-connections', {
        method: 'POST',
        headers: adminHeaders(),
        credentials: 'include',
        body: JSON.stringify(providerId ? { providerId } : {}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menguji koneksi provider AI.');
      }
      if (data.overview) {
        setOverview(data.overview as AdminAiOverviewResponse);
      }
      const results = (data.results || []) as ProviderLiveProbeResult[];
      const okCount = results.filter((r) => r.ok).length;
      const unconfiguredCount = results.filter((r) => r.status === 'UNCONFIGURED').length;
      const failedCount = results.length - okCount - unconfiguredCount;
      if (providerId && results[0]) {
        onShowToast(`${results[0].displayName}: ${results[0].status} — ${results[0].detail}`);
      } else {
        onShowToast(
          `Uji koneksi selesai: ${okCount} OK, ${unconfiguredCount} belum dikonfigurasi, ${failedCount} gagal.`
        );
      }
    } catch (err: unknown) {
      onShowToast(
        err instanceof Error ? err.message : 'Gagal menjalankan uji koneksi API.'
      );
    } finally {
      setTestingAll(false);
      setTestingProviderId(null);
    }
  };

  if (authChecking) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center text-sm text-light-on-surface-variant">
        Memeriksa otorisasi Konsol Monitoring AI...
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="max-w-lg mx-auto py-6">
        <article className="bg-light-surface-container-lowest border-2 border-navy/20 rounded-xl p-6 sm:p-8 flex flex-col gap-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-navy text-ivory flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-headline text-headline-md text-navy">
                Admin AI Monitoring
              </h1>
              <p className="font-body text-xs text-light-on-surface-variant">
                Khusus administrator RuangBareng untuk mengawasi kuota &amp; failover multi-provider.
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-pale-shell/35 border border-navy/15 text-xs text-navy leading-relaxed">
            {passcodeConfigured
              ? 'Masukkan passcode admin server atau masuk dengan email admin @ui.ac.id yang terdaftar.'
              : 'Pengaturan awal: buat passcode admin (minimal 8 karakter) untuk mengamankan konsol monitoring AI di lingkungan ini.'}
          </div>

          {loginError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-light-error-container text-light-on-error-container text-xs font-medium"
            >
              {loginError}
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="flex flex-col gap-3">
            <div>
              <label
                htmlFor="admin-passcode-input"
                className="block font-label text-xs font-semibold text-navy mb-1"
              >
                {passcodeConfigured ? 'Passcode Admin' : 'Buat Passcode Admin (Min. 8 Karakter)'}
              </label>
              <input
                id="admin-passcode-input"
                type="password"
                minLength={8}
                required
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="Minimal 8 karakter..."
                className="w-full min-h-[44px] px-3.5 py-2 rounded-lg bg-ivory border border-light-outline-variant text-sm focus:outline-hidden focus:border-navy"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-navy text-ivory font-label text-label-lg hover:opacity-95 cursor-pointer"
            >
              {passcodeConfigured ? 'Buka Konsol Monitoring AI' : 'Tetapkan & Buka Konsol'}
            </button>
          </form>
        </article>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-headline text-headline-lg text-navy">
              Monitoring AI Multi-Provider
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-dandelion text-on-dandelion font-label text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>FREE TIER ONLY · NO PAID FALLBACK</span>
            </span>
          </div>
          <p className="font-body text-xs sm:text-sm text-light-on-surface-variant mt-1">
            Status kesehatan provider gratis, pelacakan kuota resmi vs estimasi lokal, circuit breaker, dan log failover · Actor: {actorLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={testingAll || loadingOverview}
            onClick={() => void handleTestConnections()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-dandelion text-on-dandelion font-label text-xs font-bold hover:opacity-95 cursor-pointer disabled:opacity-50"
          >
            <PlugZap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{testingAll ? 'Menguji API...' : 'Uji Koneksi API Nyata'}</span>
          </button>
          <button
            type="button"
            disabled={loadingOverview}
            onClick={() => void fetchOverview()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-navy text-ivory font-label text-xs font-semibold hover:opacity-95 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{loadingOverview ? 'Memuat...' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleAdminLogout()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-light-surface-container-lowest border border-light-outline-variant text-navy font-label text-xs font-semibold hover:bg-light-error-container hover:text-strawberry cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Kunci</span>
          </button>
        </div>
      </header>

      {/* Summary KPIs */}
      {overview && (
        <>
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4">
              <span className="font-label text-xs text-light-on-surface-variant">
                Provider Sehat
              </span>
              <p className="font-headline text-2xl font-bold text-navy mt-1 tabular-nums">
                {overview.summary.healthyCount}{' '}
                <span className="text-sm font-normal text-light-on-surface-variant">
                  / {overview.summary.configuredCount} terkonfigurasi
                </span>
              </p>
            </article>
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4">
              <span className="font-label text-xs text-light-on-surface-variant">
                Cooldown / Terdegradasi
              </span>
              <p className="font-headline text-2xl font-bold text-navy mt-1 tabular-nums">
                {overview.summary.degradedOrCooldownCount}
              </p>
            </article>
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4">
              <span className="font-label text-xs text-light-on-surface-variant">
                Total Permintaan / Failover
              </span>
              <p className="font-headline text-2xl font-bold text-navy mt-1 tabular-nums">
                {overview.summary.totalRequests}{' '}
                <span className="text-sm font-normal text-light-on-surface-variant">
                  ({overview.summary.totalFailovers} failover)
                </span>
              </p>
            </article>
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4">
              <span className="font-label text-xs text-light-on-surface-variant">
                Estimasi Token Dipakai
              </span>
              <p className="font-headline text-2xl font-bold text-navy mt-1 tabular-nums">
                {overview.summary.totalTokensEstimated.toLocaleString('id-ID')}
              </p>
            </article>
          </section>

          {/* Global Governance Controls */}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Sliders className="w-4 h-4 text-navy shrink-0" aria-hidden="true" />
              <div>
                <h2 className="font-headline text-sm font-bold text-navy">
                  Kontrol Orkestrator Global
                </h2>
                <p className="font-body text-xs text-light-on-surface-variant">
                  Semua kredensial API dibaca dari environment server / Settings &gt; Secrets. Tidak pernah disimpan di browser.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-label font-semibold text-navy cursor-pointer">
                <input
                  type="checkbox"
                  checked={overview.config.autoFallbackEnabled}
                  disabled={savingConfig}
                  onChange={(e) =>
                    void updateGlobalConfig({ autoFallbackEnabled: e.target.checked })
                  }
                  className="w-4 h-4 accent-navy"
                />
                <span>Auto-Fallback Aktif</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-label font-semibold text-navy">
                <span>Batas Soft-Throttle:</span>
                <select
                  value={String(Math.round(overview.config.softQuotaThresholdRatio * 100))}
                  disabled={savingConfig}
                  onChange={(e) =>
                    void updateGlobalConfig({
                      softQuotaThresholdRatio: Number(e.target.value) / 100,
                    })
                  }
                  className="px-2 py-1 rounded border border-light-outline-variant bg-ivory text-xs"
                >
                  <option value="70">70%</option>
                  <option value="80">80%</option>
                  <option value="85">85%</option>
                  <option value="95">95%</option>
                </select>
              </label>
            </div>
          </section>

          {/* Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 bg-light-surface-container-lowest p-1.5 rounded-xl border border-light-outline-variant w-fit">
            {(
              [
                ['live', 'Kesehatan & Kontrol Provider'],
                ['discovery', `Direktori Free LLM (${overview.providers.length})`],
                ['logs', `Log Error & Failover (${overview.errorLogs.length})`],
              ] as Array<[AdminTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`px-3.5 py-2 rounded-lg font-label text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === key
                    ? 'bg-navy text-ivory'
                    : 'text-light-on-surface-variant hover:text-navy'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* TAB 1: LIVE PROVIDERS */}
          {activeTab === 'live' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {overview.providers.map((p: ProviderRuntimeStatus) => (
                <article
                  key={p.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-5 flex flex-col gap-3 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-headline text-base font-bold text-navy">
                          {p.displayName}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded border font-mono text-[10px] font-bold ${healthBadgeStyle(
                            p.health
                          )}`}
                        >
                          {p.health}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-light-on-surface-variant mt-0.5">
                        Circuit: {p.circuitBreaker} · Priority #{p.priority} · Key:{' '}
                        {p.configured ? 'Terkonfigurasi' : 'Belum diisi'}
                      </p>
                    </div>

                    {p.autoFallbackEligible && (
                      <label className="inline-flex items-center gap-1.5 text-xs font-label font-semibold text-navy cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={p.enabled}
                          disabled={savingConfig}
                          onChange={(e) =>
                            void updateProviderConfig(p.id, { enabled: e.target.checked })
                          }
                          className="w-4 h-4 accent-navy"
                        />
                        <span>Aktif</span>
                      </label>
                    )}
                  </div>

                  {/* Metrics Grid */}
                  <div className="grid grid-cols-3 gap-2 text-center bg-ivory rounded-lg p-2.5 border border-light-outline-variant">
                    <div>
                      <span className="block font-mono text-[10px] text-light-on-surface-variant">
                        Sukses / Gagal
                      </span>
                      <span className="font-mono text-xs font-bold text-navy tabular-nums">
                        {p.usage.successCount} / {p.usage.failCount}
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-[10px] text-light-on-surface-variant">
                        RPM / RPD (Sesi)
                      </span>
                      <span className="font-mono text-xs font-bold text-navy tabular-nums">
                        {p.usage.rpmUsed} / {p.usage.rpdUsed}
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-[10px] text-light-on-surface-variant">
                        Latensi Rata2
                      </span>
                      <span className="font-mono text-xs font-bold text-navy tabular-nums">
                        {p.usage.avgLatencyMs ? `${p.usage.avgLatencyMs}ms` : '—'}
                      </span>
                    </div>
                  </div>

                  <div className="text-[11px] font-body text-light-on-surface-variant flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Sumber Kuota:{' '}
                      <strong className="text-navy font-mono">{p.usage.quotaSource}</strong>
                      {p.usage.officialRemainingRequests !== null
                        ? ` (Header sisa: ${p.usage.officialRemainingRequests} req)`
                        : ''}
                    </span>
                    {p.cooldownRemainingSeconds > 0 && (
                      <span className="font-mono text-strawberry font-semibold">
                        Cooldown: {p.cooldownRemainingSeconds}s
                      </span>
                    )}
                  </div>

                  {/* Environment Secrets Presence Badges (boolean-only, never secret values) */}
                  {p.envVars && p.envVars.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {p.envVars.map((ev) => (
                        <span
                          key={ev.name}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[10px] ${
                            ev.present
                              ? 'bg-emerald-50/80 text-emerald-800 border-emerald-200'
                              : 'bg-ivory text-light-on-surface-variant border-light-outline-variant'
                          }`}
                        >
                          <KeyRound className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                          <span>
                            {ev.name}
                            {ev.optional ? ' (opsional)' : ''}:{' '}
                            <strong>{ev.present ? 'Terpasang' : 'Kosong'}</strong>
                          </span>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Live API Connection Probe Result */}
                  {p.lastProbe && (
                    <div
                      className={`p-2.5 rounded-lg border text-[11px] flex flex-col gap-1 ${probeBadgeStyle(
                        p.lastProbe.status
                      )}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] font-bold">
                        <span>
                          Uji Koneksi: {p.lastProbe.status}
                          {p.lastProbe.modelTested ? ` (${p.lastProbe.modelTested})` : ''}
                        </span>
                        <span>
                          {p.lastProbe.latencyMs > 0 ? `${p.lastProbe.latencyMs}ms` : 'Dilewati'}
                        </span>
                      </div>
                      <p className="leading-snug">{p.lastProbe.detail}</p>
                    </div>
                  )}

                  {p.lastErrorMessage && (
                    <div className="p-2.5 rounded-lg bg-light-error-container/70 text-light-on-error-container text-[11px] flex items-start gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        <strong>{p.lastErrorCategory}:</strong> {p.lastErrorMessage}
                      </span>
                    </div>
                  )}

                  {/* Per-Provider Controls */}
                  {p.autoFallbackEligible ? (
                    <div className="pt-2 border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                        <select
                          aria-label={`Model aktif gratis ${p.displayName}`}
                          value={p.activeModel}
                          disabled={savingConfig}
                          onChange={(e) =>
                            void updateProviderConfig(p.id, { activeModel: e.target.value })
                          }
                          className="max-w-[190px] px-2 py-1 rounded border border-light-outline-variant bg-ivory font-mono text-[11px] text-navy"
                        >
                          {p.availableFreeModels.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                        <div className="inline-flex items-center gap-0.5">
                          <input
                            type="number"
                            min={1}
                            max={99}
                            aria-label={`Prioritas ${p.displayName}`}
                            value={p.priority}
                            disabled={savingConfig}
                            onChange={(e) =>
                              void updateProviderConfig(p.id, {
                                priority: Number(e.target.value || 1),
                              })
                            }
                            className="w-12 px-1.5 py-1 rounded border border-light-outline-variant bg-ivory font-mono text-[11px] text-navy tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={savingConfig || p.priority <= 1}
                            title="Naikkan prioritas (angka lebih kecil)"
                            aria-label={`Naikkan prioritas ${p.displayName}`}
                            onClick={() =>
                              void updateProviderConfig(p.id, {
                                priority: Math.max(1, p.priority - 1),
                              })
                            }
                            className="p-1 rounded border border-light-outline-variant bg-ivory text-navy hover:bg-pale-shell/50 disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowUp className="w-3 h-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={savingConfig || p.priority >= 99}
                            title="Turunkan prioritas (angka lebih besar)"
                            aria-label={`Turunkan prioritas ${p.displayName}`}
                            onClick={() =>
                              void updateProviderConfig(p.id, {
                                priority: Math.min(99, p.priority + 1),
                              })
                            }
                            className="p-1 rounded border border-light-outline-variant bg-ivory text-navy hover:bg-pale-shell/50 disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowDown className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={testingAll || testingProviderId === p.id}
                          onClick={() => void handleTestConnections(p.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-ivory border border-light-outline-variant text-navy font-label text-[11px] font-semibold hover:bg-pale-shell/50 cursor-pointer disabled:opacity-50"
                        >
                          <PlugZap className="w-3 h-3" aria-hidden="true" />
                          <span>{testingProviderId === p.id ? 'Menguji...' : 'Uji API'}</span>
                        </button>

                        {(p.cooldownRemainingSeconds > 0 ||
                          p.circuitBreaker !== 'CLOSED' ||
                          p.health === 'CONFIGURATION_ERROR') && (
                          <button
                            type="button"
                            onClick={() => void handleResetCooldown(p.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-pale-shell/50 text-navy font-label text-[11px] font-semibold hover:bg-navy hover:text-ivory cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" aria-hidden="true" />
                            <span>Reset Cooldown</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] font-body text-light-on-surface-variant pt-2 border-t border-light-outline-variant">
                      {p.discovery.quotaPolicySummary}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}

          {/* TAB 2: GLOBAL FREE LLM DISCOVERY REGISTRY */}
          {activeTab === 'discovery' && (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-ivory border-b border-light-outline-variant font-label text-navy">
                    <tr>
                      <th className="p-3.5">Provider</th>
                      <th className="p-3.5">Status Free Tier</th>
                      <th className="p-3.5">Kuota Terdokumentasi</th>
                      <th className="p-3.5">Env Vars (Secrets)</th>
                      <th className="p-3.5">Verifikasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {overview.providers.map((p) => {
                      const d = p.discovery;
                      return (
                        <tr key={d.id} className="align-top hover:bg-ivory/60">
                          <td className="p-3.5 min-w-[180px]">
                            <div className="font-headline font-bold text-navy">
                              {d.displayName}
                            </div>
                            <div className="text-[11px] text-light-on-surface-variant">
                              {d.ecosystem}
                            </div>
                            <a
                              href={d.officialDocsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-navy underline mt-1"
                            >
                              <span>Docs Resmi</span>
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                          </td>
                          <td className="p-3.5 min-w-[150px]">
                            <span className="inline-block font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-pale-shell/40 text-navy">
                              {d.freeTierStatus}
                            </span>
                            <div className="text-[11px] text-light-on-surface-variant mt-1">
                              Auto-Failover:{' '}
                              {d.autoFallbackEligible ? 'Ya (Gratis)' : 'Diblokir'}
                            </div>
                          </td>
                          <td className="p-3.5 min-w-[260px]">
                            <p className="text-light-on-surface leading-relaxed">
                              {d.quotaPolicySummary}
                            </p>
                            <p className="font-mono text-[10px] text-light-on-surface-variant mt-1">
                              RPM: {String(d.documentedCaps.rpm)} · RPD:{' '}
                              {String(d.documentedCaps.rpd)} · Context:{' '}
                              {d.capabilities.maxContextTokens.toLocaleString('id-ID')}
                            </p>
                          </td>
                          <td className="p-3.5 font-mono text-[11px] text-navy">
                            {p.envVars && p.envVars.length > 0 ? (
                              <div className="flex flex-col gap-1">
                                {p.envVars.map((ev) => (
                                  <span
                                    key={ev.name}
                                    className={`inline-flex items-center gap-1 ${
                                      ev.present ? 'text-emerald-800' : 'text-light-on-surface-variant'
                                    }`}
                                  >
                                    <span>{ev.name}</span>
                                    <span className="text-[10px]">
                                      ({ev.present ? 'Terpasang' : ev.optional ? 'Opsional' : 'Kosong'})
                                    </span>
                                  </span>
                                ))}
                              </div>
                            ) : d.requiredEnvVars.length > 0 ? (
                              d.requiredEnvVars.join(', ')
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="p-3.5 min-w-[150px]">
                            <div className="inline-flex items-center gap-1 font-label text-[11px] font-semibold text-navy">
                              {d.autoFallbackEligible ? (
                                <CheckCircle2
                                  className="w-3.5 h-3.5 text-emerald-700"
                                  aria-hidden="true"
                                />
                              ) : (
                                <ShieldAlert
                                  className="w-3.5 h-3.5 text-strawberry"
                                  aria-hidden="true"
                                />
                              )}
                              <span>{d.confidence.toUpperCase()}</span>
                            </div>
                            <div className="font-mono text-[10px] text-light-on-surface-variant mt-0.5">
                              {d.verifiedAt.slice(0, 10)}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: ERROR & FAILOVER LOGS */}
          {activeTab === 'logs' && (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-5 shadow-xs">
              {overview.errorLogs.length === 0 ? (
                <div className="py-8 text-center">
                  <Activity className="w-6 h-6 text-navy mx-auto mb-2" aria-hidden="true" />
                  <p className="font-headline text-sm text-navy font-bold">
                    Belum Ada Insiden Failover atau Error
                  </p>
                  <p className="font-body text-xs text-light-on-surface-variant mt-1">
                    Semua permintaan AI yang tercatat berjalan mulus tanpa kegagalan provider.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-light-outline-variant">
                  {overview.errorLogs.map((log) => (
                    <li key={log.id} className="py-3 flex flex-col gap-1 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-navy">
                          {log.providerId} ({log.model}) · {log.category}
                          {log.httpStatus ? ` · HTTP ${log.httpStatus}` : ''}
                        </span>
                        <span className="font-mono text-[11px] text-light-on-surface-variant">
                          {log.timestamp}
                        </span>
                      </div>
                      <p className="text-light-on-surface-variant">{log.message}</p>
                      {log.failedOverTo && (
                        <span className="font-label text-[11px] font-semibold text-navy">
                          Dialihkan otomatis ke: {log.failedOverTo}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
