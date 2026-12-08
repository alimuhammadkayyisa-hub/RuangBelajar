import React from 'react';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, Sparkles, XCircle, Zap } from 'lucide-react';
import { AiRequestLifecycleState } from '../types/ai';

interface AiLoadingIndicatorProps {
  state: AiRequestLifecycleState;
  customMessage?: string;
  compact?: boolean;
  onCancel?: () => void;
  onRetry?: () => void;
}

const STATE_CONFIG: Record<
  Exclude<AiRequestLifecycleState, 'idle'>,
  {
    label: string;
    subtext: string;
    badgeText: string;
    toneClass: string;
    dotClass: string;
  }
> = {
  connecting: {
    label: 'Menghubungkan ke AI Tutor...',
    subtext: 'Menyiapkan saluran respons akademik aman',
    badgeText: 'CONNECTING',
    toneClass: 'border-blue-200 bg-blue-50/90 text-blue-900',
    dotClass: 'bg-blue-600',
  },
  thinking: {
    label: 'AI Tutor sedang menganalisis materi...',
    subtext: 'Menyusun penjelasan terstruktur sesuai kurikulum Fasilkom UI',
    badgeText: 'THINKING',
    toneClass: 'border-indigo-200 bg-indigo-50/90 text-indigo-900',
    dotClass: 'bg-indigo-600',
  },
  streaming: {
    label: 'Menyusun penjelasan akademik...',
    subtext: 'Menerima paket jawaban secara bertahap',
    badgeText: 'STREAMING',
    toneClass: 'border-blue-200 bg-white text-slate-900',
    dotClass: 'bg-blue-600',
  },
  switching_provider: {
    label: 'Mengalihkan ke jalur AI cadangan karena antrean penuh...',
    subtext: 'Auto-failover aktif tanpa kehilangan konteks pertanyaanmu',
    badgeText: 'FAILOVER',
    toneClass: 'border-amber-300 bg-amber-50/95 text-amber-950',
    dotClass: 'bg-amber-500',
  },
  retrying: {
    label: 'Mencoba ulang koneksi ke AI Tutor...',
    subtext: 'Memastikan jawaban tetap akurat dan lengkap',
    badgeText: 'RETRYING',
    toneClass: 'border-amber-200 bg-amber-50/90 text-amber-900',
    dotClass: 'bg-amber-600',
  },
  success: {
    label: 'Respons AI Tutor siap',
    subtext: 'Penjelasan selesai disusun',
    badgeText: 'READY',
    toneClass: 'border-emerald-200 bg-emerald-50/90 text-emerald-900',
    dotClass: 'bg-emerald-600',
  },
  error: {
    label: 'Permintaan ke AI Tutor gagal diproses',
    subtext: 'Silakan coba kirim ulang pertanyaanmu',
    badgeText: 'ERROR',
    toneClass: 'border-rose-200 bg-rose-50/95 text-rose-900',
    dotClass: 'bg-rose-600',
  },
  cancelled: {
    label: 'Permintaan dibatalkan',
    subtext: 'Kamu dapat mengirim pertanyaan baru kapan saja',
    badgeText: 'CANCELLED',
    toneClass: 'border-slate-200 bg-slate-100 text-slate-700',
    dotClass: 'bg-slate-500',
  },
};

export const AiLoadingIndicator: React.FC<AiLoadingIndicatorProps> = ({
  state,
  customMessage,
  compact = false,
  onCancel,
  onRetry,
}) => {
  if (state === 'idle' || state === 'success') {
    return null;
  }

  const config = STATE_CONFIG[state];
  const isAnimated =
    state === 'connecting' ||
    state === 'thinking' ||
    state === 'streaming' ||
    state === 'switching_provider' ||
    state === 'retrying';

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="ai-loading-indicator"
      data-lifecycle-state={state}
      className={`rounded-2xl border shadow-sm transition-all duration-300 motion-reduce:transition-none ${config.toneClass} ${
        compact ? 'px-3.5 py-2.5' : 'p-4'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/90 shadow-xs border border-black/5">
            {state === 'switching_provider' || state === 'retrying' ? (
              <RefreshCw className="w-4 h-4 text-amber-600 animate-spin motion-reduce:animate-none" />
            ) : state === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-600" />
            ) : state === 'cancelled' ? (
              <XCircle className="w-4 h-4 text-slate-500" />
            ) : state === 'streaming' ? (
              <Zap className="w-4 h-4 text-blue-600 animate-pulse motion-reduce:animate-none" />
            ) : (
              <Loader2 className="w-4 h-4 text-blue-600 animate-spin motion-reduce:animate-none" />
            )}
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold tracking-tight">
                {customMessage || config.label}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-white/80 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border border-black/5">
                <Sparkles className="w-2.5 h-2.5 text-amber-500" />
                {config.badgeText}
              </span>
            </div>
            <p className="text-[11px] opacity-80 leading-relaxed">{config.subtext}</p>

            {isAnimated && (
              <div className="pt-1.5 flex items-center gap-2">
                <div className="flex items-center gap-1" aria-hidden="true">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${config.dotClass} animate-bounce motion-reduce:animate-none`}
                  />
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${config.dotClass} animate-bounce [animation-delay:150ms] motion-reduce:animate-none`}
                  />
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${config.dotClass} animate-bounce [animation-delay:300ms] motion-reduce:animate-none`}
                  />
                </div>
                {!compact && (
                  <div className="flex-1 max-w-[180px] h-1.5 rounded-full bg-black/5 overflow-hidden">
                    <div
                      className={`h-full w-2/3 rounded-full ${config.dotClass} animate-pulse motion-reduce:animate-none`}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isAnimated && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-2.5 py-1 rounded-lg bg-white/90 hover:bg-white text-slate-700 border border-slate-200 text-[11px] font-bold transition-colors cursor-pointer"
            >
              Batalkan
            </button>
          )}
          {(state === 'error' || state === 'cancelled') && onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-blue-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Coba Lagi
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
