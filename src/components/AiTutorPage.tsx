import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  FileText,
  History,
  MessageSquarePlus,
  Paperclip,
  Pencil,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { FASILKOM_COURSES } from '../data/courses';
import { buildAuthenticatedHeaders } from '../lib/firebase';
import type {
  AiAttachmentInput,
  AiConversationRecord,
  AiRequestLifecycleState,
  AiTutorPublicStatus,
  LearningMode,
  TutorLanguage,
} from '../types/ai';
import { prepareChatAttachments } from '../utils/fileUpload';
import { formatFileSize } from '../utils/studyLogic';
import { AiLoadingIndicator } from './AiLoadingIndicator';
import { MarkdownRenderer } from './MarkdownRenderer';
import type { UserAccount } from './types';

interface AiTutorPageProps {
  user: UserAccount;
  onShowToast: (msg: string) => void;
}

const LEARNING_MODES: Array<{
  id: LearningMode;
  label: string;
  hint: string;
}> = [
  { id: 'EXPLAIN', label: 'Explain', hint: 'Konsep & intuisi langkah demi langkah' },
  { id: 'PRACTICE', label: 'Practice', hint: 'Latihan soal terbimbing' },
  { id: 'QUIZ', label: 'Quiz', hint: 'Kuis active recall + kunci' },
  { id: 'DEBUG', label: 'Debug', hint: 'Cari akar bug & perbaikan kode' },
  { id: 'SUMMARIZE', label: 'Summarize', hint: 'Ringkasan & peta konsep cepat' },
  { id: 'ASK_ANYTHING', label: 'Ask Anything', hint: 'Tanya bebas seputar kuliah' },
];

function createClientIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    });
  } catch {
    return '';
  }
}

export function AiTutorPage({ user, onShowToast }: AiTutorPageProps) {
  const [conversations, setConversations] = useState<AiConversationRecord[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [loadingList, setLoadingList] = useState(true);

  const [mode, setMode] = useState<LearningMode>('EXPLAIN');
  const [language, setLanguage] = useState<TutorLanguage>('id');
  const [selectedCourseKode, setSelectedCourseKode] = useState<string>('CSGE602040');

  const [draftPrompt, setDraftPrompt] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<AiAttachmentInput[]>([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [sending, setSending] = useState(false);
  const [lifecycleState, setLifecycleState] = useState<AiRequestLifecycleState>('idle');
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [lastFailedAttachments, setLastFailedAttachments] = useState<AiAttachmentInput[]>([]);

  const [publicStatus, setPublicStatus] = useState<AiTutorPublicStatus | null>(null);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [historyFilter, setHistoryFilter] = useState('');
  const [renamingConvId, setRenamingConvId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeIdempotencyKeyRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const handleCancelActiveRequest = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setSending(false);
    setLifecycleState('cancelled');
  };

  const authHeaders = () =>
    buildAuthenticatedHeaders({
      'X-RuangBareng-Uid': user.uid,
    });

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId]
  );

  const uniqueCourses = useMemo(() => {
    const map = new Map<string, (typeof FASILKOM_COURSES)[number]>();
    for (const c of FASILKOM_COURSES) {
      if (!map.has(c.kode)) {
        map.set(c.kode, c);
      }
    }
    return Array.from(map.values());
  }, []);

  const selectedCourseObj = useMemo(() => {
    if (selectedCourseKode === 'UMUM') {
      return { kode: 'UMUM', nama: 'Ilmu Komputer & Sistem Informasi' };
    }
    return (
      uniqueCourses.find((c) => c.kode === selectedCourseKode) || uniqueCourses[0]
    );
  }, [selectedCourseKode, uniqueCourses]);

  const scrollToBottom = () => {
    setTimeout(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
      }
    }, 30);
  };

  const fetchPublicStatus = async () => {
    try {
      const res = await fetch('/api/ai/tutor/status');
      if (res.ok) {
        const data = (await res.json()) as AiTutorPublicStatus;
        setPublicStatus(data);
      }
    } catch {
      // Keep current status gracefully
    }
  };

  const loadConversations = async () => {
    setLoadingList(true);
    try {
      const res = await fetch('/api/ai/tutor/conversations', {
        headers: authHeaders(),
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.conversations)) {
        setConversations(data.conversations);
        if (data.conversations.length > 0 && !activeConvId) {
          const first = data.conversations[0] as AiConversationRecord;
          setActiveConvId(first.id);
          setMode(first.mode);
          setLanguage(first.language);
          setSelectedCourseKode(first.courseKode || 'CSGE602040');
        }
      }
    } catch {
      // Offline / transient network issue
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    void fetchPublicStatus();
    void loadConversations();
  }, [user.uid]);

  useEffect(() => {
    if (activeConversation) {
      setMode(activeConversation.mode);
      setLanguage(activeConversation.language);
      setSelectedCourseKode(activeConversation.courseKode || 'CSGE602040');
      scrollToBottom();
    }
  }, [activeConvId]);

  const handleCreateNewConversation = async (customCourseKode?: string) => {
    setErrorBanner(null);
    const kode = customCourseKode || selectedCourseKode;
    const course =
      kode === 'UMUM'
        ? { kode: 'UMUM', nama: 'Ilmu Komputer & Sistem Informasi' }
        : FASILKOM_COURSES.find((c) => c.kode === kode) || FASILKOM_COURSES[0];

    try {
      const res = await fetch('/api/ai/tutor/conversations', {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          courseKode: course.kode,
          courseNama: course.nama,
          mode,
          language,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.conversation) {
        throw new Error(data.error || 'Gagal membuat sesi percakapan baru.');
      }
      const created = data.conversation as AiConversationRecord;
      setConversations((prev) => [created, ...prev]);
      setActiveConvId(created.id);
      setMobileHistoryOpen(false);
      return created;
    } catch (err: unknown) {
      onShowToast(
        err instanceof Error ? err.message : 'Gagal membuat sesi percakapan AI baru.'
      );
      return null;
    }
  };

  const handleRenameSubmit = async (convId: string) => {
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setRenamingConvId(null);
      return;
    }
    try {
      const res = await fetch(`/api/ai/tutor/conversations/${encodeURIComponent(convId)}`, {
        method: 'PATCH',
        headers: authHeaders(),
        credentials: 'include',
        body: JSON.stringify({ title: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.conversation) {
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? (data.conversation as AiConversationRecord) : c))
        );
      }
    } catch {
      onShowToast('Gagal mengganti judul percakapan.');
    } finally {
      setRenamingConvId(null);
    }
  };

  const handleDeleteConversation = async (convId: string) => {
    try {
      const res = await fetch(`/api/ai/tutor/conversations/${encodeURIComponent(convId)}`, {
        method: 'DELETE',
        headers: authHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        setConversations((prev) => {
          const next = prev.filter((c) => c.id !== convId);
          if (activeConvId === convId) {
            setActiveConvId(next[0]?.id || null);
          }
          return next;
        });
        onShowToast('Riwayat percakapan dihapus.');
      }
    } catch {
      onShowToast('Gagal menghapus percakapan.');
    }
  };

  const handleChangeCourse = async (nextKode: string) => {
    setSelectedCourseKode(nextKode);
    const course =
      nextKode === 'UMUM'
        ? { kode: 'UMUM', nama: 'Ilmu Komputer & Sistem Informasi' }
        : FASILKOM_COURSES.find((c) => c.kode === nextKode) || FASILKOM_COURSES[0];

    if (activeConvId) {
      try {
        const res = await fetch(
          `/api/ai/tutor/conversations/${encodeURIComponent(activeConvId)}`,
          {
            method: 'PATCH',
            headers: authHeaders(),
            credentials: 'include',
            body: JSON.stringify({ courseKode: course.kode, courseNama: course.nama }),
          }
        );
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.conversation) {
          setConversations((prev) =>
            prev.map((c) =>
              c.id === activeConvId ? (data.conversation as AiConversationRecord) : c
            )
          );
        }
      } catch {
        // Keep local state
      }
    }
  };

  const handleFilesSelected = async (files: FileList | File[]) => {
    try {
      const { attachments, warnings } = await prepareChatAttachments(
        files,
        pendingAttachments.length
      );
      if (warnings.length > 0) {
        onShowToast(warnings[0]);
      }
      if (attachments.length > 0) {
        setPendingAttachments((prev) => [...prev, ...attachments].slice(0, 5));
        setErrorBanner(null);
      }
    } catch (err: unknown) {
      onShowToast(err instanceof Error ? err.message : 'Gagal membaca dokumen.');
    }
  };

  const handleRemovePendingAttachment = (idx: number) => {
    setPendingAttachments((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleRemoveConversationDocument = async (docId: string) => {
    if (!activeConvId) return;
    try {
      const res = await fetch(
        `/api/ai/tutor/conversations/${encodeURIComponent(activeConvId)}/documents/${encodeURIComponent(docId)}`,
        {
          method: 'DELETE',
          headers: authHeaders(),
          credentials: 'include',
        }
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.conversation) {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeConvId ? (data.conversation as AiConversationRecord) : c
          )
        );
        onShowToast('Dokumen dilepas dari konteks percakapan.');
      }
    } catch {
      onShowToast('Gagal menghapus dokumen dari konteks.');
    }
  };

  const sendMessage = async (
    rawText: string,
    reuseIdempotency = false,
    overrideAttachments?: AiAttachmentInput[]
  ) => {
    const attachmentsToSend = overrideAttachments ?? pendingAttachments;
    const trimmed = rawText.trim();
    if ((!trimmed && attachmentsToSend.length === 0) || sending) return;

    setErrorBanner(null);
    setLastFailedPrompt(null);
    setLastFailedAttachments([]);
    setSending(true);
    setLifecycleState(reuseIdempotency ? 'retrying' : 'connecting');
    setStreamingText(null);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const thinkingTimer = setTimeout(() => {
      setLifecycleState((prev) =>
        prev === 'connecting' || prev === 'retrying' ? 'thinking' : prev
      );
    }, 350);
    const streamingTimer = setTimeout(() => {
      setLifecycleState((prev) => (prev === 'thinking' ? 'streaming' : prev));
    }, 1400);
    const failoverTimer = setTimeout(() => {
      setLifecycleState((prev) => (prev === 'streaming' ? 'switching_provider' : prev));
    }, 3500);

    if (!reuseIdempotency || !activeIdempotencyKeyRef.current) {
      activeIdempotencyKeyRef.current = createClientIdempotencyKey();
    }

    try {
      let targetConvId = activeConvId;
      if (!targetConvId) {
        const created = await handleCreateNewConversation();
        if (!created) {
          setSending(false);
          setLifecycleState('error');
          return;
        }
        targetConvId = created.id;
      }

      const res = await fetch(
        `/api/ai/tutor/conversations/${encodeURIComponent(targetConvId)}/messages`,
        {
          method: 'POST',
          headers: authHeaders(),
          credentials: 'include',
          signal: controller.signal,
          body: JSON.stringify({
            content: trimmed,
            mode,
            language,
            idempotencyKey: activeIdempotencyKeyRef.current,
            attachments: attachmentsToSend.length > 0 ? attachmentsToSend : undefined,
          }),
        }
      );

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.status) setPublicStatus(data.status as AiTutorPublicStatus);
        throw new Error(
          data.error ||
            'Penyedia AI sedang sibuk sementara. Pertanyaanmu tetap aman tersimpan.'
        );
      }

      activeIdempotencyKeyRef.current = null;
      setDraftPrompt('');
      setPendingAttachments([]);

      if (data.conversation) {
        const updatedConv = data.conversation as AiConversationRecord;
        setConversations((prev) => {
          const exists = prev.some((c) => c.id === updatedConv.id);
          const list = exists
            ? prev.map((c) => (c.id === updatedConv.id ? updatedConv : c))
            : [updatedConv, ...prev];
          return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        });
      }
      if (data.status) {
        setPublicStatus(data.status as AiTutorPublicStatus);
      }
      setLifecycleState('success');
      scrollToBottom();
    } catch (err: unknown) {
      if ((err as Error)?.name === 'AbortError') {
        setLifecycleState('cancelled');
        return;
      }
      const msg =
        err instanceof Error
          ? err.message
          : 'Layanan AI sedang sibuk sementara. Coba kirim ulang sebentar lagi.';
      setErrorBanner(msg);
      setLifecycleState('error');
      setLastFailedPrompt(trimmed);
      setLastFailedAttachments(attachmentsToSend);
      setDraftPrompt(trimmed);
      if (attachmentsToSend.length > 0) {
        setPendingAttachments(attachmentsToSend);
      }
    } finally {
      clearTimeout(thinkingTimer);
      clearTimeout(streamingTimer);
      clearTimeout(failoverTimer);
      setSending(false);
      abortControllerRef.current = null;
    }
  };

  const handleRegenerateLast = async () => {
    if (!activeConvId || sending) return;
    setErrorBanner(null);
    setSending(true);
    setLifecycleState('retrying');
    try {
      const res = await fetch(
        `/api/ai/tutor/conversations/${encodeURIComponent(activeConvId)}/regenerate`,
        {
          method: 'POST',
          headers: authHeaders(),
          credentials: 'include',
          body: JSON.stringify({ mode, language }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyusun ulang jawaban.');
      }
      if (data.conversation) {
        const updatedConv = data.conversation as AiConversationRecord;
        setConversations((prev) =>
          prev.map((c) => (c.id === updatedConv.id ? updatedConv : c))
        );
      }
      if (data.status) setPublicStatus(data.status as AiTutorPublicStatus);
      setLifecycleState('success');
      scrollToBottom();
    } catch (err: unknown) {
      setLifecycleState('error');
      setErrorBanner(
        err instanceof Error ? err.message : 'Gagal menyusun ulang jawaban.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleCopyMessage = async (msgId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMsgId(msgId);
      onShowToast('Penjelasan AI disalin ke clipboard.');
      setTimeout(() => {
        setCopiedMsgId((prev) => (prev === msgId ? null : prev));
      }, 2000);
    } catch {
      onShowToast('Tidak dapat mengakses clipboard browser.');
    }
  };

  const suggestedPrompts = useMemo(() => {
    const courseLabel = selectedCourseObj.nama;
    switch (mode) {
      case 'PRACTICE':
        return [
          `Berikan 2 latihan soal bertingkat untuk ${courseLabel} lengkap dengan petunjuk langkahnya.`,
          `Uji pemahaman saya tentang analisis kompleksitas waktu menggunakan notasi Big-O.`,
        ];
      case 'QUIZ':
        return [
          `Buat 3 soal kuis Active Recall untuk ${courseLabel} beserta pembahasan singkat di akhir.`,
          `Berikan kuis diagnostik tentang edge-case dan jebakan umum di ${courseLabel}.`,
        ];
      case 'DEBUG':
        return [
          `Bantu saya menganalisis bug rekursi atau infinite loop dan cara memverifikasi base case-nya.`,
          `Mengapa query SQL atau algoritma saya lambat untuk input besar n = 10^5?`,
        ];
      case 'SUMMARIZE':
        return [
          `Rangkum konsep inti, rumus utama, dan checklist ujian untuk ${courseLabel}.`,
          `Buat peta konsep singkat menghubungkan teori dasar dan penerapan di ${courseLabel}.`,
        ];
      default:
        return [
          `Jelaskan konsep inti paling krusial di ${courseLabel} mulai dari intuisi hingga contoh nyata.`,
          `Buktikan kompleksitas waktu T(n) = 2T(n/2) + n dan tuliskan langkah perhitungannya.`,
          `Jelaskan perbedaan konsep beserta trade-off penerapannya dengan tabel perbandingan.`,
        ];
    }
  }, [mode, selectedCourseObj.nama]);

  const filteredConversations = useMemo(() => {
    const q = historyFilter.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) =>
      `${c.title} ${c.courseKode} ${c.courseNama}`.toLowerCase().includes(q)
    );
  }, [conversations, historyFilter]);

  const statusBadgeClass =
    publicStatus?.statusCode === 'READY'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : publicStatus?.statusCode === 'DEGRADED'
      ? 'bg-dandelion/25 text-on-dandelion border-dandelion'
      : 'bg-light-error-container text-light-on-error-container border-strawberry/30';

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full gap-3">
      <button
        type="button"
        onClick={() => void handleCreateNewConversation()}
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-navy text-ivory font-label text-label-lg hover:opacity-95 transition-opacity cursor-pointer"
      >
        <MessageSquarePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Percakapan Baru</span>
      </button>

      <input
        type="search"
        value={historyFilter}
        onChange={(e) => setHistoryFilter(e.target.value)}
        placeholder="Cari riwayat topik..."
        aria-label="Cari riwayat percakapan AI Tutor"
        className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-light-surface border border-light-outline-variant text-xs font-body text-light-on-surface focus:outline-hidden focus:border-navy"
      />

      <div className="flex-1 overflow-y-auto flex flex-col gap-1.5 pr-0.5">
        {loadingList ? (
          <p className="text-xs text-light-on-surface-variant p-3 text-center">
            Memuat riwayat belajar...
          </p>
        ) : filteredConversations.length === 0 ? (
          <div className="p-4 rounded-xl bg-light-surface border border-dashed border-light-outline-variant text-center">
            <p className="font-title text-xs text-navy mb-1">Belum Ada Riwayat</p>
            <p className="font-body text-[11px] text-light-on-surface-variant">
              Mulai bertanya di panel chat untuk menyimpan catatan belajarmu.
            </p>
          </div>
        ) : (
          filteredConversations.map((conv) => {
            const isActive = conv.id === activeConvId;
            const isRenaming = renamingConvId === conv.id;

            return (
              <div
                key={conv.id}
                className={`group rounded-xl p-2.5 border transition-colors ${
                  isActive
                    ? 'bg-pale-shell/45 border-navy/35'
                    : 'bg-light-surface-container-lowest border-light-outline-variant hover:bg-light-surface'
                }`}
              >
                {isRenaming ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleRenameSubmit(conv.id);
                    }}
                    className="flex items-center gap-1"
                  >
                    <input
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      autoFocus
                      className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-navy bg-white"
                    />
                    <button
                      type="submit"
                      aria-label="Simpan judul"
                      className="p-1 text-navy hover:bg-pale-shell/40 rounded cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </form>
                ) : (
                  <div className="flex items-start justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveConvId(conv.id);
                        setErrorBanner(null);
                        setMobileHistoryOpen(false);
                      }}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <p className="font-label text-xs font-semibold text-navy truncate">
                        {conv.title}
                      </p>
                      <p className="font-mono text-[10px] text-light-on-surface-variant truncate mt-0.5">
                        {conv.courseKode} · {conv.messages.length} pesan
                      </p>
                    </button>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingConvId(conv.id);
                          setRenameDraft(conv.title);
                        }}
                        aria-label={`Ubah judul ${conv.title}`}
                        className="p-1 rounded text-light-on-surface-variant hover:text-navy hover:bg-pale-shell/40 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteConversation(conv.id)}
                        aria-label={`Hapus ${conv.title}`}
                        className="p-1 rounded text-light-on-surface-variant hover:text-strawberry hover:bg-light-error-container cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  const activeMessages = activeConversation?.messages || [];

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-headline text-headline-lg text-navy">
              RuangBareng AI Tutor
            </h1>
            {publicStatus && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border font-label text-[11px] font-semibold whitespace-nowrap shrink-0 ${statusBadgeClass}`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    publicStatus.statusCode === 'READY'
                      ? 'bg-emerald-600'
                      : publicStatus.statusCode === 'DEGRADED'
                      ? 'bg-amber-600'
                      : 'bg-strawberry'
                  }`}
                  aria-hidden="true"
                />
                <span>{publicStatus.statusLabel}</span>
              </span>
            )}
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant mt-0.5">
            Tutor belajar adaptif berbasis pedagogi (Bloom &amp; Active Recall) dengan dukungan rumus matematika &amp; kode.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileHistoryOpen(true)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 min-h-[42px] rounded-lg bg-light-surface-container-lowest border border-light-outline-variant font-label text-xs font-semibold text-navy cursor-pointer"
          >
            <History className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Riwayat ({conversations.length})</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCreateNewConversation()}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 min-h-[42px] rounded-lg bg-navy text-ivory font-label text-xs font-semibold cursor-pointer"
          >
            <MessageSquarePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Baru</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Desktop Conversation Sidebar */}
        <aside
          aria-label="Riwayat percakapan AI Tutor"
          className="hidden lg:flex lg:col-span-3 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 flex-col h-[680px] shadow-xs"
        >
          {renderSidebarContent()}
        </aside>

        {/* Mobile History Drawer */}
        {mobileHistoryOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Riwayat percakapan AI Tutor"
            className="lg:hidden fixed inset-0 z-50 bg-on-dandelion/50 backdrop-blur-xs flex"
          >
            <div className="w-80 max-w-[85vw] bg-ivory h-full p-4 flex flex-col gap-3 shadow-xl border-r border-light-outline-variant">
              <div className="flex items-center justify-between pb-2 border-b border-light-outline-variant">
                <span className="font-headline text-base text-navy font-bold">
                  Riwayat Belajar AI
                </span>
                <button
                  type="button"
                  onClick={() => setMobileHistoryOpen(false)}
                  aria-label="Tutup riwayat"
                  className="p-2 rounded-lg text-navy hover:bg-pale-shell/30 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <div className="flex-1 min-h-0">{renderSidebarContent()}</div>
            </div>
          </div>
        )}

        {/* Chat & Pedagogy Workspace */}
        <section
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFiles(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setIsDraggingFiles(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingFiles(false);
            if (e.dataTransfer?.files?.length) {
              void handleFilesSelected(e.dataTransfer.files);
            }
          }}
          className={`lg:col-span-9 bg-light-surface-container-lowest border rounded-xl p-4 sm:p-5 flex flex-col gap-3.5 min-h-[540px] lg:h-[680px] shadow-xs transition-colors ${
            isDraggingFiles
              ? 'border-navy border-2 bg-pale-shell/20'
              : 'border-light-outline-variant'
          }`}
        >
          {/* Context Controls: Course + Language + Modes */}
          <div className="flex flex-col gap-2.5 pb-3 border-b border-light-outline-variant">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1 w-full">
                <BookOpen className="w-4 h-4 text-navy shrink-0" aria-hidden="true" />
                <label htmlFor="ai-tutor-course-select" className="sr-only">
                  Pilih Mata Kuliah Konteks
                </label>
                <select
                  id="ai-tutor-course-select"
                  value={selectedCourseKode}
                  onChange={(e) => void handleChangeCourse(e.target.value)}
                  className="min-h-[38px] w-full sm:w-auto sm:max-w-sm min-w-0 px-2.5 py-1.5 rounded-lg bg-ivory border border-light-outline-variant font-label text-xs font-semibold text-navy focus:outline-hidden focus:border-navy truncate"
                >
                  <option value="UMUM">UMUM — Ilmu Komputer &amp; SI (Umum)</option>
                  {uniqueCourses.map((c) => (
                    <option key={c.kode} value={c.kode}>
                      {c.kode} — {c.nama}
                    </option>
                  ))}
                </select>
              </div>

              <div
                role="group"
                aria-label="Bahasa penjelasan AI Tutor"
                className="flex items-center gap-1 p-0.5 rounded-lg bg-ivory border border-light-outline-variant self-start sm:self-auto shrink-0"
              >
                <button
                  type="button"
                  onClick={() => setLanguage('id')}
                  className={`px-2.5 py-1 rounded-md font-label text-xs font-semibold cursor-pointer ${
                    language === 'id'
                      ? 'bg-navy text-ivory'
                      : 'text-light-on-surface-variant hover:text-navy'
                  }`}
                >
                  Indonesia
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`px-2.5 py-1 rounded-md font-label text-xs font-semibold cursor-pointer ${
                    language === 'en'
                      ? 'bg-navy text-ivory'
                      : 'text-light-on-surface-variant hover:text-navy'
                  }`}
                >
                  English
                </button>
              </div>
            </div>

            {/* 6 Learning Modes */}
            <div
              role="tablist"
              aria-label="Mode Belajar AI Tutor"
              className="flex flex-wrap items-center gap-1.5"
            >
              {LEARNING_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={mode === m.id}
                  title={m.hint}
                  onClick={() => setMode(m.id)}
                  className={`px-3 py-1.5 rounded-lg font-label text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    mode === m.id
                      ? 'bg-dandelion text-on-dandelion border border-navy/20'
                      : 'bg-ivory text-light-on-surface-variant hover:text-navy border border-light-outline-variant'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {/* Active Uploaded Documents Strip */}
            {activeConversation?.documents && activeConversation.documents.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="font-label text-[11px] font-semibold text-navy">
                  Materi aktif ({activeConversation.documents.length}):
                </span>
                {activeConversation.documents.map((doc) => (
                  <span
                    key={doc.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-ivory border border-light-outline-variant text-[11px] font-body text-navy max-w-[230px]"
                  >
                    <FileText className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{doc.fileName}</span>
                    <button
                      type="button"
                      onClick={() => void handleRemoveConversationDocument(doc.id)}
                      aria-label={`Lepas dokumen ${doc.fileName}`}
                      className="text-light-on-surface-variant hover:text-strawberry cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Messages Feed */}
          <div
            ref={scrollContainerRef}
            className="flex-1 overflow-y-auto px-1 sm:px-2 flex flex-col gap-4"
          >
            {activeMessages.length === 0 ? (
              <div className="my-auto max-w-xl mx-auto w-full flex flex-col gap-4 py-4">
                <div className="p-4 rounded-xl bg-pale-shell/35 border border-navy/15 flex items-start gap-3">
                  <Sparkles className="w-5 h-5 text-navy shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h2 className="font-headline text-sm font-bold text-navy">
                      Siap Belajar {selectedCourseObj.nama}?
                    </h2>
                    <p className="font-body text-xs text-light-on-surface-variant mt-1 leading-relaxed">
                      Mode aktif: <strong className="text-navy">{mode}</strong> ·{' '}
                      {LEARNING_MODES.find((m) => m.id === mode)?.hint}. Rumus matematika
                      (LaTeX) dan potongan kode akan ditampilkan rapi.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <span className="font-label text-xs font-semibold text-navy">
                    Contoh Pertanyaan Cepat:
                  </span>
                  {suggestedPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="text-left px-3.5 py-2.5 rounded-xl bg-ivory hover:bg-pale-shell/35 border border-light-outline-variant text-xs font-body text-navy transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              activeMessages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const isLastAssistant =
                  !isUser && idx === activeMessages.length - 1;

                return (
                  <article
                    key={msg.id}
                    className={`flex flex-col gap-1.5 max-w-[92%] sm:max-w-[85%] ${
                      isUser ? 'self-end items-end' : 'self-start items-start'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-light-on-surface-variant">
                      <span>
                        {isUser ? user.nama : 'AI Tutor'} · {formatShortTime(msg.createdAt)}
                      </span>
                      {!isUser && (
                        <span className="text-navy/80 font-label font-semibold">
                          Mode {msg.mode}
                        </span>
                      )}
                      {!isUser && msg.failoverApplied && (
                        <span className="text-[10px] font-label text-amber-800 bg-dandelion/30 px-1.5 py-0.5 rounded">
                          Dialihkan otomatis
                        </span>
                      )}
                    </div>

                    <div
                      className={`px-4 py-3 rounded-2xl text-xs sm:text-sm leading-relaxed w-full ${
                        isUser
                          ? 'bg-navy text-ivory rounded-tr-xs'
                          : 'bg-ivory border border-light-outline-variant text-light-on-surface rounded-tl-xs'
                      }`}
                    >
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="flex flex-col gap-1 pb-2 mb-2 border-b border-current/15">
                          {msg.attachments.map((att) => (
                            <div
                              key={att.id}
                              className="flex items-center gap-1.5 text-[11px] font-mono opacity-90"
                            >
                              <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{att.fileName}</span>
                              <span aria-hidden="true">·</span>
                              <span className="shrink-0">
                                {att.categoryLabel} · {formatFileSize(att.fileSizeBytes)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                      <MarkdownRenderer
                        content={msg.content}
                        variant={isUser ? 'inverted' : 'auto'}
                      />
                    </div>

                    {!isUser && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyMessage(msg.id, msg.content)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-label font-semibold text-navy hover:bg-pale-shell/35 cursor-pointer"
                        >
                          {copiedMsgId === msg.id ? (
                            <Check className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>{copiedMsgId === msg.id ? 'Tersalin' : 'Salin'}</span>
                        </button>
                        {isLastAssistant && (
                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => void handleRegenerateLast()}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-label font-semibold text-navy hover:bg-pale-shell/35 cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" aria-hidden="true" />
                            <span>Buat Ulang</span>
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })
            )}

            {streamingText && (
              <div className="self-start max-w-[85%] px-4 py-3 rounded-2xl rounded-tl-xs bg-ivory border border-light-outline-variant text-xs sm:text-sm">
                <MarkdownRenderer content={streamingText} />
              </div>
            )}

            {lifecycleState !== 'idle' && lifecycleState !== 'success' && !streamingText && (
              <div className="self-start w-full max-w-[85%]">
                <AiLoadingIndicator
                  state={lifecycleState}
                  customMessage={
                    lifecycleState === 'thinking'
                      ? `Menyusun penjelasan dengan pendekatan ${mode}...`
                      : undefined
                  }
                  onCancel={sending ? handleCancelActiveRequest : undefined}
                  onRetry={
                    (lifecycleState === 'error' || lifecycleState === 'cancelled') &&
                    (lastFailedPrompt !== null || lastFailedAttachments.length > 0)
                      ? () =>
                          void sendMessage(
                            lastFailedPrompt || draftPrompt || '',
                            true,
                            lastFailedAttachments
                          )
                      : undefined
                  }
                />
              </div>
            )}
          </div>

          {/* Graceful Error Banner Preserving Prompt */}
          {errorBanner && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-light-error-container text-light-on-error-container text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorBanner}</span>
              </div>
              {(lastFailedPrompt !== null || lastFailedAttachments.length > 0) && (
                <button
                  type="button"
                  disabled={sending}
                  onClick={() =>
                    void sendMessage(lastFailedPrompt || '', true, lastFailedAttachments)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-strawberry text-ivory font-label text-xs font-semibold hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Coba Lagi</span>
                </button>
              )}
            </div>
          )}

          {/* Composer Input + Universal Document Upload */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(draftPrompt);
            }}
            className="pt-2 border-t border-light-outline-variant flex flex-col gap-2"
          >
            {pendingAttachments.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {pendingAttachments.map((att, idx) => (
                  <div
                    key={`${att.fileName}-${idx}`}
                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-ivory border border-light-outline-variant text-xs text-navy max-w-[260px]"
                  >
                    <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate font-medium">{att.fileName}</span>
                    <span className="text-[11px] font-mono text-light-on-surface-variant shrink-0">
                      {formatFileSize(att.fileSizeBytes)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemovePendingAttachment(idx)}
                      aria-label={`Hapus lampiran ${att.fileName}`}
                      className="text-light-on-surface-variant hover:text-strawberry cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-end gap-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleFilesSelected(e.target.files);
                  }
                  e.target.value = '';
                }}
                className="hidden"
              />
              <button
                type="button"
                disabled={sending || pendingAttachments.length >= 5}
                onClick={() => fileInputRef.current?.click()}
                title="Upload semua jenis dokumen materi (.pdf, .docx, .pptx, .xlsx, .txt, .md, .ipynb, .zip, kode, gambar)"
                aria-label="Upload dokumen atau materi kuliah"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-3 min-h-[48px] rounded-xl bg-ivory border border-light-outline-variant text-navy font-label text-xs font-semibold hover:bg-pale-shell/40 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Paperclip className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Upload Materi</span>
              </button>

              <label htmlFor="ai-tutor-composer" className="sr-only">
                Tulis pertanyaan untuk RuangBareng AI Tutor
              </label>
              <textarea
                id="ai-tutor-composer"
                rows={2}
                value={draftPrompt}
                onChange={(e) => setDraftPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage(draftPrompt);
                  }
                }}
                placeholder={`Tanya seputar ${selectedCourseObj.kode} (${mode}) atau tarik dokumen ke sini...`}
                className="flex-1 min-h-[48px] max-h-36 px-3.5 py-2.5 rounded-xl bg-ivory border border-light-outline-variant text-xs sm:text-sm font-body text-light-on-surface focus:outline-hidden focus:border-navy resize-y"
              />
              <button
                type="submit"
                disabled={sending || (!draftPrompt.trim() && pendingAttachments.length === 0)}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] rounded-xl bg-navy text-ivory font-label text-xs sm:text-sm font-semibold hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{sending ? 'Mengirim...' : 'Kirim'}</span>
              </button>
            </div>
            <p className="font-body text-[11px] text-light-on-surface-variant">
              Mendukung semua dokumen: PDF, Word (.docx/.doc), PowerPoint (.pptx/.ppt), Excel (.xlsx/.csv), Kode &amp; Notebook (.ipynb), ZIP, TXT/MD, serta Foto Papan Tulis (maks 15 MB/file).
            </p>
          </form>
        </section>
      </div>
    </div>
  );
}
