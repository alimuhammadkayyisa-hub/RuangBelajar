import React, { useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Link2,
  Paperclip,
  Presentation,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  deleteSessionMaterialFromFirestore,
  saveSessionMaterialToFirestore,
} from '../lib/firebase';
import type { AiAttachmentInput, AiRequestLifecycleState } from '../types/ai';
import {
  ALL_DOCUMENT_ACCEPT,
  fileToBase64 as sharedFileToBase64,
  prepareChatAttachments,
} from '../utils/fileUpload';
import {
  detectFileCategory,
  detectMaterialLinkCategory,
  formatFileSize,
  sanitizeMaterialUrl,
  type SharedMaterialCategory,
  type SharedMaterialRecord,
} from '../utils/studyLogic';
import type { RoomRealtimeState } from './types';
import { AiLoadingIndicator } from './AiLoadingIndicator';
import { MarkdownRenderer } from './MarkdownRenderer';

interface GeminiStudyAssistantProps {
  sessionId: string;
  courseKode: string;
  courseNama: string;
  currentUserId: string;
  currentUserName: string;
  sessionHostId: string;
  sharedMaterials: SharedMaterialRecord[];
  onRoomStateSync: (nextState: RoomRealtimeState) => void;
  onShowToast: (msg: string) => void;
  onApplyGeneratedPoll: (pollData: {
    pollQuestion: string;
    pollCodeSnippet?: string;
    pollOptions: string[];
    correctIndex: number;
  }) => void;
}

interface AiChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timeLabel: string;
  attachmentNames?: Array<{ fileName: string; fileSizeBytes?: number }>;
}

type AssistantTab = 'chatbot' | 'materials' | 'doc';
type MaterialFilter = 'all' | 'files' | 'scele' | 'github' | 'youtube' | 'links';

const ALLOWED_ACCEPT_EXTENSIONS =
  '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.csv,.zip,.rar,.7z,.png,.jpg,.jpeg,.webp,.py,.java,.ts,.tsx,.js,.jsx,.c,.cpp,.sql,.json,.ipynb';

const QUICK_DOC_INSTRUCTIONS = [
  'Rangkum inti materi dokumen ini secara terstruktur dan jelas.',
  'Kerjakan dan jawab semua soal atau instruksi yang ada di dalam dokumen ini.',
  'Buatkan 3 soal latihan setara UTS/UAS dari dokumen ini beserta kunci jawaban & pembahasannya.',
  'Jelaskan bagian atau konsep paling sulit dari dokumen ini dengan bahasa yang mudah dipahami.',
];

const LINK_PRESETS: Array<{ label: string; placeholderUrl: string }> = [
  { label: 'SCELE UI', placeholderUrl: 'https://scele.cs.ui.ac.id/course/view.php?id=' },
  { label: 'GitHub', placeholderUrl: 'https://github.com/' },
  { label: 'YouTube', placeholderUrl: 'https://www.youtube.com/watch?v=' },
  { label: 'Google Docs', placeholderUrl: 'https://docs.google.com/document/d/' },
];

const CATEGORY_LABEL_MAP: Record<SharedMaterialCategory, string> = {
  pdf: 'PDF',
  docs: 'Dokumen',
  slide: 'Slide',
  spreadsheet: 'Spreadsheet',
  image: 'Gambar',
  code: 'Kode',
  archive: 'Arsip',
  scele: 'SCELE UI',
  github: 'GitHub',
  youtube: 'YouTube',
  gdocs: 'Google Docs',
  other: 'Tautan',
};

function renderCategoryIcon(category: SharedMaterialCategory) {
  switch (category) {
    case 'pdf':
    case 'docs':
      return <FileText className="w-4 h-4 text-navy shrink-0" aria-hidden="true" />;
    case 'slide':
      return <Presentation className="w-4 h-4 text-strawberry shrink-0" aria-hidden="true" />;
    case 'spreadsheet':
      return <FileSpreadsheet className="w-4 h-4 text-light-success shrink-0" aria-hidden="true" />;
    case 'image':
      return <ImageIcon className="w-4 h-4 text-navy shrink-0" aria-hidden="true" />;
    case 'code':
    case 'github':
      return <FileCode2 className="w-4 h-4 text-navy shrink-0" aria-hidden="true" />;
    case 'archive':
      return <FileArchive className="w-4 h-4 text-navy shrink-0" aria-hidden="true" />;
    case 'youtube':
      return <Video className="w-4 h-4 text-strawberry shrink-0" aria-hidden="true" />;
    case 'scele':
    case 'gdocs':
    case 'other':
    default:
      return <Globe className="w-4 h-4 text-navy shrink-0" aria-hidden="true" />;
  }
}

function nowWibLabel(): string {
  return (
    new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    }) + ' WIB'
  );
}

export function GeminiStudyAssistant({
  sessionId,
  courseKode,
  courseNama,
  currentUserId,
  currentUserName,
  sessionHostId,
  sharedMaterials,
  onRoomStateSync,
  onShowToast,
  onApplyGeneratedPoll,
}: GeminiStudyAssistantProps) {
  const [activeTab, setActiveTab] = useState<AssistantTab>('chatbot');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Tab 1: Multi-turn AI Chatbot & Tanya Dokumen
  const [chatMessages, setChatMessages] = useState<AiChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatLifecycleState, setChatLifecycleState] = useState<AiRequestLifecycleState>('idle');
  const [chatAttachments, setChatAttachments] = useState<AiAttachmentInput[]>([]);
  const [shareChatUploadToRoom, setShareChatUploadToRoom] = useState(true);
  const [isDraggingChatFiles, setIsDraggingChatFiles] = useState(false);
  const [chatExtractedDocs, setChatExtractedDocs] = useState<
    Array<{ fileName: string; categoryLabel: string; extractedText: string }>
  >([]);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatFileInputRef = useRef<HTMLInputElement | null>(null);

  // Tab 2: Shared Materials & Resources Hub
  const [resourceInputMode, setResourceInputMode] = useState<'link' | 'file'>('file');
  const [materialFilter, setMaterialFilter] = useState<MaterialFilter>('all');
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [linkTitleInput, setLinkTitleInput] = useState('');
  const [fileTitleInput, setFileTitleInput] = useState('');
  const [fileInstructionInput, setFileInstructionInput] = useState('');
  const [autoAnalyzeUploadedFile, setAutoAnalyzeUploadedFile] = useState(true);
  const [isUploadingMaterial, setIsUploadingMaterial] = useState(false);
  const [copiedMaterialId, setCopiedMaterialId] = useState<string | null>(null);
  const linkInputRef = useRef<HTMLInputElement | null>(null);

  // Tab 3: Document Analysis & Poll Generator
  const [docSummary, setDocSummary] = useState<string[] | null>(null);
  const [generatedPoll, setGeneratedPoll] = useState<{
    pollQuestion: string;
    pollCodeSnippet?: string;
    pollOptions: string[];
    correctIndex: number;
  } | null>(null);
  const [docFileName, setDocFileName] = useState<string>('');

  const fileToBase64 = sharedFileToBase64;

  const sharedMaterialsSummary = useMemo(() => {
    if (!sharedMaterials.length) return '';
    return sharedMaterials
      .slice(0, 15)
      .map((m) =>
        m.type === 'file'
          ? `- [File ${CATEGORY_LABEL_MAP[m.category] || 'Dokumen'}] ${m.title} (${m.fileName || 'dokumen'}) oleh ${m.uploaderName}`
          : `- [Link ${CATEGORY_LABEL_MAP[m.category] || 'Tautan'}] ${m.title}: ${m.externalUrl || ''} oleh ${m.uploaderName}`
      )
      .join('\n');
  }, [sharedMaterials]);

  const filteredMaterials = useMemo(() => {
    return sharedMaterials.filter((m) => {
      if (materialFilter === 'all') return true;
      if (materialFilter === 'files') return m.type === 'file';
      if (materialFilter === 'scele') return m.category === 'scele';
      if (materialFilter === 'github') return m.category === 'github';
      if (materialFilter === 'youtube') return m.category === 'youtube';
      if (materialFilter === 'links') return m.type === 'link';
      return true;
    });
  }, [sharedMaterials, materialFilter]);

  const starterPrompts = useMemo(
    () => [
      `Jelaskan konsep paling penting di ${courseNama} dengan analogi sederhana.`,
      `Berikan 2 contoh soal latihan ${courseNama} beserta langkah penyelesaiannya.`,
      sharedMaterials.length > 0
        ? `Bedah dan rangkum inti dari ${sharedMaterials.length} materi yang diunggah di ruangan ini.`
        : `Susun agenda diskusi 45 menit untuk belajar bareng ${courseNama}.`,
    ],
    [courseNama, sharedMaterials.length]
  );

  const handleChatFilesSelected = async (files: FileList | File[]) => {
    setErrorMsg(null);
    try {
      const { attachments, warnings } = await prepareChatAttachments(
        files,
        chatAttachments.length
      );
      if (warnings.length > 0) {
        setErrorMsg(warnings[0]);
      }
      if (attachments.length > 0) {
        setChatAttachments((prev) => [...prev, ...attachments].slice(0, 5));
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca dokumen.');
    }
  };

  const sendChatbotPrompt = async (
    promptText: string,
    options?: {
      targetMaterialId?: string;
      overrideAttachments?: AiAttachmentInput[];
      displayAttachmentName?: string;
    }
  ) => {
    const attachmentsToSend = options?.overrideAttachments ?? chatAttachments;
    const trimmed =
      promptText.trim() ||
      (attachmentsToSend.length > 0 || options?.targetMaterialId
        ? 'Tolong pelajari, olah isi dokumen terlampir ini, rangkum poin utamanya, dan jawab pertanyaan/soal yang ada di dalamnya.'
        : '');
    if (!trimmed || chatLoading) return;

    setErrorMsg(null);
    const userMsg: AiChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timeLabel: nowWibLabel(),
      ...(attachmentsToSend.length > 0
        ? {
            attachmentNames: attachmentsToSend.map((a) => ({
              fileName: a.fileName,
              fileSizeBytes: a.fileSizeBytes,
            })),
          }
        : options?.displayAttachmentName
        ? {
            attachmentNames: [{ fileName: options.displayAttachmentName }],
          }
        : {}),
    };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    setChatInput('');
    if (!options?.overrideAttachments) {
      setChatAttachments([]);
    }
    setChatLoading(true);
    setChatLifecycleState('connecting');

    const thinkingTimer = setTimeout(() => {
      setChatLifecycleState((prev) => (prev === 'connecting' ? 'thinking' : prev));
    }, 300);
    const streamingTimer = setTimeout(() => {
      setChatLifecycleState((prev) => (prev === 'thinking' ? 'streaming' : prev));
    }, 1200);

    setTimeout(() => {
      if (chatScrollRef.current) {
        chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
      }
    }, 30);

    try {
      // Optional: also share attached docs into the Study Room's Shared Materials hub
      if (
        shareChatUploadToRoom &&
        attachmentsToSend.length > 0 &&
        !options?.overrideAttachments
      ) {
        for (const att of attachmentsToSend) {
          try {
            const uploadRes = await fetch(
              `/api/sessions/${encodeURIComponent(sessionId)}/materials/upload`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'X-RuangBareng-Uid': currentUserId,
                },
                body: JSON.stringify({
                  fileName: att.fileName,
                  mimeType: att.mimeType,
                  base64Data: att.base64Data,
                  title: att.fileName,
                  uploaderId: currentUserId,
                  uploaderName: currentUserName,
                }),
              }
            );
            const uploadData = await uploadRes.json().catch(() => ({}));
            if (uploadRes.ok && uploadData.state) {
              onRoomStateSync(uploadData.state);
            }
            if (uploadRes.ok && uploadData.material) {
              void saveSessionMaterialToFirestore(uploadData.material);
            }
          } catch {
            // Non-fatal if room upload fails while AI chat still proceeds
          }
        }
      }

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          targetMaterialId: options?.targetMaterialId,
          courseNama: `${courseKode} ${courseNama}`,
          sharedMaterialsSummary,
          attachments: attachmentsToSend.length > 0 ? attachmentsToSend : undefined,
          priorDocuments: chatExtractedDocs.length > 0 ? chatExtractedDocs : undefined,
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menghubungi AI Chatbot.');
      }

      if (data.failoverApplied) {
        setChatLifecycleState('switching_provider');
      }

      if (Array.isArray(data.extractedDocs)) {
        setChatExtractedDocs(data.extractedDocs);
      }

      const aiMsg: AiChatMessage = {
        id: `msg-m-${Date.now()}`,
        role: 'model',
        text: String(data.reply || '').trim() || 'Maaf, belum ada jawaban yang dihasilkan.',
        timeLabel: nowWibLabel(),
      };
      setChatMessages((prev) => [...prev, aiMsg]);
      setChatLifecycleState('success');
      setTimeout(() => {
        if (chatScrollRef.current) {
          chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
        }
      }, 30);
    } catch (err: unknown) {
      setChatLifecycleState('error');
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghubungi AI Chatbot.');
      if (attachmentsToSend.length > 0 && !options?.overrideAttachments) {
        setChatAttachments(attachmentsToSend);
      }
    } finally {
      clearTimeout(thinkingTimer);
      clearTimeout(streamingTimer);
      setChatLoading(false);
    }
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendChatbotPrompt(chatInput);
  };

  const handleAnalyzeRoomMaterialWithAi = (
    material: SharedMaterialRecord,
    customInstruction?: string
  ) => {
    setActiveTab('chatbot');
    const instruction =
      customInstruction?.trim() ||
      `Bedah dan jelaskan isi dokumen materi "${material.title}" (${material.fileName || 'dokumen'}) secara lengkap, serta jawab soal atau poin penting di dalamnya.`;
    void sendChatbotPrompt(instruction, {
      targetMaterialId: material.id,
      displayAttachmentName: material.fileName || material.title,
    });
  };

  const handleShareLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const safeUrl = sanitizeMaterialUrl(linkUrlInput);
    if (!safeUrl) {
      setErrorMsg(
        'Masukkan tautan HTTP/HTTPS yang valid (contoh: https://scele.cs.ui.ac.id/... atau https://github.com/...).'
      );
      return;
    }

    setIsUploadingMaterial(true);
    try {
      const detected = detectMaterialLinkCategory(safeUrl);
      const res = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/materials/link`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-RuangBareng-Uid': currentUserId,
        },
        body: JSON.stringify({
          url: safeUrl,
          title: linkTitleInput.trim() || `${detected.sourceLabel} · ${courseKode}`,
          uploaderId: currentUserId,
          uploaderName: currentUserName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gagal membagikan tautan materi.');
      }
      if (data.state) {
        onRoomStateSync(data.state);
      }
      if (data.material) {
        void saveSessionMaterialToFirestore(data.material);
      }
      setLinkUrlInput('');
      setLinkTitleInput('');
      onShowToast('Tautan materi berhasil dibagikan ke seluruh peserta sesi!');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membagikan tautan materi.');
    } finally {
      setIsUploadingMaterial(false);
    }
  };

  const handleShareFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    if (file.size > 15 * 1024 * 1024) {
      setErrorMsg('Ukuran dokumen maksimal 15 MB per file.');
      return;
    }

    setIsUploadingMaterial(true);
    try {
      const base64Data = await fileToBase64(file);
      const res = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/materials/upload`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-RuangBareng-Uid': currentUserId,
        },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Data,
          title: fileTitleInput.trim() || file.name,
          uploaderId: currentUserId,
          uploaderName: currentUserName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengunggah dokumen materi.');
      }
      if (data.state) {
        onRoomStateSync(data.state);
      }
      if (data.material) {
        void saveSessionMaterialToFirestore(data.material);
      }
      const instructionToRun =
        fileInstructionInput.trim() ||
        `Olah dan jelaskan isi dokumen "${file.name}" ini secara mendalam, rangkum konsep utamanya, dan jawab soal/instruksi di dalamnya.`;
      setFileTitleInput('');
      setFileInstructionInput('');
      onShowToast(`Dokumen "${file.name}" berhasil diunggah!`);

      if (autoAnalyzeUploadedFile) {
        setActiveTab('chatbot');
        void sendChatbotPrompt(instructionToRun, {
          targetMaterialId: data.material?.id,
          overrideAttachments: [
            {
              fileName: file.name,
              mimeType: file.type || 'application/octet-stream',
              base64Data,
              fileSizeBytes: file.size,
            },
          ],
        });
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunggah dokumen materi.');
    } finally {
      setIsUploadingMaterial(false);
    }
  };

  const handleDeleteMaterial = async (material: SharedMaterialRecord) => {
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/sessions/${encodeURIComponent(sessionId)}/materials/${encodeURIComponent(material.id)}?userId=${encodeURIComponent(currentUserId)}`,
        {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            'X-RuangBareng-Uid': currentUserId,
          },
          body: JSON.stringify({ userId: currentUserId }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menghapus materi.');
      }
      if (data.state) {
        onRoomStateSync(data.state);
      }
      void deleteSessionMaterialFromFirestore(sessionId, material.id);
      onShowToast(`Materi "${material.title}" dihapus dari ruangan.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus materi.');
    }
  };

  const handleCopyLink = async (material: SharedMaterialRecord) => {
    if (!material.externalUrl) return;
    try {
      await navigator.clipboard.writeText(material.externalUrl);
      setCopiedMaterialId(material.id);
      onShowToast('Tautan materi disalin ke clipboard.');
      setTimeout(() => {
        setCopiedMaterialId((prev) => (prev === material.id ? null : prev));
      }, 2000);
    } catch {
      onShowToast('Gunakan tombol Buka untuk mengakses tautan ini.');
    }
  };

  const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocFileName(file.name);
    setLoading(true);
    setErrorMsg(null);
    try {
      const base64Data = await fileToBase64(file);
      const res = await fetch('/api/ai/analyze-doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base64Data,
          mimeType: file.type || 'application/pdf',
          fileName: file.name,
          courseNama: `${courseKode} ${courseNama}`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Gagal menganalisis dokumen');
      setDocSummary(data.analysis?.ringkasan || []);
      if (data.analysis?.pollQuestion && Array.isArray(data.analysis?.pollOptions)) {
        setGeneratedPoll({
          pollQuestion: data.analysis.pollQuestion,
          pollCodeSnippet: data.analysis.pollCodeSnippet || '',
          pollOptions: data.analysis.pollOptions,
          correctIndex: Number(data.analysis.correctIndex || 0),
        });
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menganalisis dokumen');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      aria-label="Asisten Belajar Kolaboratif, Chatbot AI, dan Hub Materi Sesi"
      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 shadow-xs flex flex-col gap-4"
    >
      {/* Header & Single-Line Segmented Tabs */}
      <div className="flex flex-col gap-3">
        <div>
          <span className="font-label text-label-md text-navy block">
            Asisten Belajar Kolaboratif
          </span>
          <h3 className="font-headline font-bold text-base sm:text-lg text-navy">
            AI Chatbot Dokumen &amp; Hub Materi Sesi
          </h3>
        </div>

        <div
          role="tablist"
          aria-label="Fitur Asisten Belajar"
          className="flex flex-wrap items-center gap-1 bg-ivory p-1 rounded-lg border border-light-outline-variant"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'chatbot'}
            onClick={() => {
              setErrorMsg(null);
              setActiveTab('chatbot');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-label text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'chatbot'
                ? 'bg-navy text-ivory'
                : 'text-light-on-surface-variant hover:text-navy'
            }`}
          >
            <Bot className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>AI Chatbot &amp; Tanya Dokumen</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'materials'}
            onClick={() => {
              setErrorMsg(null);
              setActiveTab('materials');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-label text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'materials'
                ? 'bg-navy text-ivory'
                : 'text-light-on-surface-variant hover:text-navy'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Upload Materi &amp; Resource ({sharedMaterials.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'doc'}
            onClick={() => {
              setErrorMsg(null);
              setActiveTab('doc');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-label text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'doc'
                ? 'bg-navy text-ivory'
                : 'text-light-on-surface-variant hover:text-navy'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Ekstrak Slide ke Poll</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-light-error-container text-light-on-error-container text-xs font-medium"
        >
          {errorMsg}
        </div>
      )}

      {/* TAB 1: MULTI-TURN AI CHATBOT & DOCUMENT QA */}
      {activeTab === 'chatbot' && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingChatFiles(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setIsDraggingChatFiles(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingChatFiles(false);
            if (e.dataTransfer?.files?.length) {
              void handleChatFilesSelected(e.dataTransfer.files);
            }
          }}
          className="flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
            <p className="font-body text-xs text-light-on-surface-variant">
              Olah dokumen &amp; tanya jawab cepat untuk <strong className="text-navy">{courseNama}</strong>
              {sharedMaterials.length > 0
                ? ` · Terhubung dengan ${sharedMaterials.length} materi sesi`
                : ''}
              {chatExtractedDocs.length > 0
                ? ` · ${chatExtractedDocs.length} dokumen aktif di memori AI`
                : ''}
            </p>
            {(chatMessages.length > 0 || chatExtractedDocs.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setChatMessages([]);
                  setChatExtractedDocs([]);
                  setChatAttachments([]);
                  setErrorMsg(null);
                }}
                className="inline-flex items-center gap-1 font-label text-xs font-semibold text-navy hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Reset Chat</span>
              </button>
            )}
          </div>

          <div
            ref={chatScrollRef}
            className={`min-h-[220px] max-h-[420px] overflow-y-auto p-3.5 rounded-lg border flex flex-col gap-3 transition-colors ${
              isDraggingChatFiles
                ? 'bg-pale-shell/20 border-navy border-2'
                : 'bg-light-surface border-light-outline-variant'
            }`}
          >
            {chatMessages.length === 0 ? (
              <div className="flex flex-col gap-3 my-auto">
                <p className="font-body text-xs text-light-on-surface-variant">
                  Unggah dokumen materi kuliah (.pdf, .docx, .pptx, .xlsx, kode, gambar, ZIP) lalu berikan instruksi apa pun — AI akan langsung membaca isi dokumen dan menjawab dengan cepat.
                </p>
                <div className="flex flex-col gap-1.5">
                  {starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendChatbotPrompt(prompt)}
                      className="text-left px-3 py-2 rounded-lg bg-light-surface-container-lowest hover:bg-pale-shell/35 border border-light-outline-variant text-xs font-body text-navy transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col gap-1 max-w-[90%] ${
                    msg.role === 'user' ? 'self-end items-end' : 'self-start items-start'
                  }`}
                >
                  <span className="font-mono text-[11px] text-light-on-surface-variant">
                    {msg.role === 'user' ? 'Kamu' : 'AI Tutor'} · {msg.timeLabel}
                  </span>
                  <div
                    className={`px-3.5 py-2.5 rounded-xl text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-navy text-ivory rounded-tr-xs'
                        : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface rounded-tl-xs w-full'
                    }`}
                  >
                    {msg.attachmentNames && msg.attachmentNames.length > 0 && (
                      <div className="flex flex-col gap-1 pb-1.5 mb-1.5 border-b border-current/15">
                        {msg.attachmentNames.map((att, i) => (
                          <div
                            key={`${att.fileName}-${i}`}
                            className="flex items-center gap-1.5 text-[11px] font-mono opacity-90"
                          >
                            <FileText className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">{att.fileName}</span>
                            {typeof att.fileSizeBytes === 'number' && (
                              <span className="shrink-0">
                                · {formatFileSize(att.fileSizeBytes)}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    <MarkdownRenderer
                      content={msg.text}
                      variant={msg.role === 'user' ? 'inverted' : 'auto'}
                    />
                  </div>
                </div>
              ))
            )}
            {chatLifecycleState !== 'idle' && chatLifecycleState !== 'success' && (
              <div className="self-start w-full max-w-[90%]">
                <AiLoadingIndicator
                  state={chatLifecycleState}
                  compact
                  customMessage={
                    chatLifecycleState === 'thinking'
                      ? 'Sedang mengolah dokumen & menyusun jawaban cepat...'
                      : undefined
                  }
                />
              </div>
            )}
          </div>

          <form onSubmit={handleChatSubmit} className="flex flex-col gap-2">
            {chatAttachments.length > 0 && (
              <div className="p-2.5 rounded-lg bg-pale-shell/25 border border-navy/20 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-label text-[11px] font-semibold text-navy">
                    Dokumen siap diolah AI ({chatAttachments.length}/5):
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-body text-light-on-surface-variant cursor-pointer">
                    <input
                      type="checkbox"
                      checked={shareChatUploadToRoom}
                      onChange={(e) => setShareChatUploadToRoom(e.target.checked)}
                      className="rounded border-light-outline-variant accent-navy"
                    />
                    <span>Simpan juga ke daftar Materi Sesi</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {chatAttachments.map((att, idx) => (
                    <div
                      key={`${att.fileName}-${idx}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-[11px] text-navy max-w-[240px]"
                    >
                      <FileText className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span className="truncate font-medium">{att.fileName}</span>
                      <span className="font-mono text-light-on-surface-variant shrink-0">
                        {formatFileSize(att.fileSizeBytes)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setChatAttachments((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Hapus lampiran ${att.fileName}`}
                        className="text-light-on-surface-variant hover:text-strawberry cursor-pointer shrink-0"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="font-label text-[11px] text-light-on-surface-variant">
                    Instruksi cepat:
                  </span>
                  {QUICK_DOC_INSTRUCTIONS.map((inst) => (
                    <button
                      key={inst}
                      type="button"
                      disabled={chatLoading}
                      onClick={() => void sendChatbotPrompt(inst)}
                      className="px-2.5 py-1 rounded-md bg-navy text-ivory font-label text-[11px] font-semibold hover:opacity-90 cursor-pointer transition-opacity"
                    >
                      {inst.split(' ').slice(0, 4).join(' ')}...
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                ref={chatFileInputRef}
                type="file"
                multiple
                accept={ALLOWED_ACCEPT_EXTENSIONS}
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleChatFilesSelected(e.target.files);
                  }
                  e.target.value = '';
                }}
                className="hidden"
              />
              <button
                type="button"
                disabled={chatLoading || chatAttachments.length >= 5}
                onClick={() => chatFileInputRef.current?.click()}
                title="Upload semua jenis dokumen materi (.pdf, .docx, .pptx, .xlsx, .txt, .md, .ipynb, .zip, kode, gambar)"
                aria-label="Upload dokumen materi ke AI Chatbot"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[42px] rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-navy font-label text-xs font-semibold hover:bg-pale-shell/35 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Paperclip className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Upload Dokumen</span>
              </button>

              <label htmlFor="ai-chatbot-input" className="sr-only">
                Instruksi atau pertanyaan untuk AI Chatbot belajar
              </label>
              <input
                id="ai-chatbot-input"
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={
                  chatAttachments.length > 0
                    ? 'Tulis instruksi untuk dokumen terlampir (mis. Jawab soal nomor 1-3, rangkum bab 2)...'
                    : `Tanya AI atau unggah dokumen materi ${courseKode} untuk diolah...`
                }
                className="flex-1 min-h-[42px] px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-xs font-body text-light-on-surface focus:outline-hidden focus:border-navy"
              />
              <button
                type="submit"
                disabled={chatLoading || (!chatInput.trim() && chatAttachments.length === 0)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[42px] rounded-md bg-navy text-ivory font-label text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{chatLoading ? 'Mengolah...' : 'Kirim & Olah'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: SHARED STUDY MATERIALS & RESOURCE HUB */}
      {activeTab === 'materials' && (
        <div className="flex flex-col gap-4">
          {/* Sub-mode switcher: Upload File vs Share Link */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 bg-light-surface p-1 rounded-lg border border-light-outline-variant">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setResourceInputMode('file');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-label text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  resourceInputMode === 'file'
                    ? 'bg-navy text-ivory'
                    : 'text-light-on-surface-variant hover:text-navy'
                }`}
              >
                <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Upload Dokumen</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setResourceInputMode('link');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-label text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  resourceInputMode === 'link'
                    ? 'bg-navy text-ivory'
                    : 'text-light-on-surface-variant hover:text-navy'
                }`}
              >
                <Link2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Bagikan Link</span>
              </button>
            </div>
            <span className="font-mono text-[11px] text-light-on-surface-variant">
              Dokumen langsung bisa diunduh peserta &amp; diolah oleh AI
            </span>
          </div>

          {resourceInputMode === 'file' ? (
            <div className="p-4 rounded-lg bg-light-surface border border-dashed border-light-outline-variant flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-navy">
                    Unggah Dokumen Materi (.pdf, .docx, .pptx, .xlsx, .txt, .md, .zip, gambar, kode)
                  </p>
                  <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                    Maksimal 15 MB per file · Otomatis diekstrak dan dijawab oleh AI sesuai instruksimu.
                  </p>
                </div>
                <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-md bg-navy text-ivory font-label text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap shrink-0">
                  <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{isUploadingMaterial ? 'Mengunggah & Mengolah...' : 'Pilih & Unggah File'}</span>
                  <input
                    type="file"
                    accept={ALLOWED_ACCEPT_EXTENSIONS}
                    disabled={isUploadingMaterial}
                    onChange={handleShareFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label htmlFor="material-file-title" className="sr-only">
                    Judul dokumen (opsional)
                  </label>
                  <input
                    id="material-file-title"
                    type="text"
                    value={fileTitleInput}
                    onChange={(e) => setFileTitleInput(e.target.value)}
                    placeholder="Judul materi (opsional, mis. Modul Praktikum 4)..."
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-xs font-body text-light-on-surface focus:outline-hidden focus:border-navy"
                  />
                </div>
                <div>
                  <label htmlFor="material-file-instruction" className="sr-only">
                    Instruksi AI saat dokumen diunggah
                  </label>
                  <input
                    id="material-file-instruction"
                    type="text"
                    value={fileInstructionInput}
                    onChange={(e) => setFileInstructionInput(e.target.value)}
                    placeholder="Instruksi AI (opsional, mis. Jawab semua soal latihan di file ini)..."
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-xs font-body text-light-on-surface focus:outline-hidden focus:border-navy"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-[11px] font-body text-navy cursor-pointer self-start">
                <input
                  type="checkbox"
                  checked={autoAnalyzeUploadedFile}
                  onChange={(e) => setAutoAnalyzeUploadedFile(e.target.checked)}
                  className="rounded border-light-outline-variant accent-navy"
                />
                <span>Langsung olah dan tampilkan jawaban AI setelah dokumen diunggah</span>
              </label>
            </div>
          ) : (
            <form
              onSubmit={handleShareLinkSubmit}
              className="p-4 rounded-lg bg-light-surface border border-light-outline-variant flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-label text-[11px] text-light-on-surface-variant mr-1">
                  Sumber cepat:
                </span>
                {LINK_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setLinkUrlInput(preset.placeholderUrl);
                      if (!linkTitleInput.trim()) {
                        setLinkTitleInput(`${preset.label} · ${courseNama}`);
                      }
                      linkInputRef.current?.focus();
                    }}
                    className="px-2.5 py-1 rounded-md bg-light-surface-container-lowest hover:bg-pale-shell/40 border border-light-outline-variant font-label text-[11px] font-semibold text-navy cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <div className="sm:col-span-7">
                  <label htmlFor="material-link-url" className="sr-only">
                    Tautan materi (SCELE, GitHub, YouTube, Google Docs)
                  </label>
                  <input
                    id="material-link-url"
                    ref={linkInputRef}
                    type="url"
                    value={linkUrlInput}
                    onChange={(e) => setLinkUrlInput(e.target.value)}
                    placeholder="https://scele.cs.ui.ac.id/... / github.com/... / youtube.com/..."
                    className="w-full min-h-[40px] px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-xs font-body text-light-on-surface focus:outline-hidden focus:border-navy"
                  />
                </div>
                <div className="sm:col-span-5">
                  <label htmlFor="material-link-title" className="sr-only">
                    Judul tautan materi (opsional)
                  </label>
                  <input
                    id="material-link-title"
                    type="text"
                    value={linkTitleInput}
                    onChange={(e) => setLinkTitleInput(e.target.value)}
                    placeholder="Judul materi (opsional)..."
                    className="w-full min-h-[40px] px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-xs font-body text-light-on-surface focus:outline-hidden focus:border-navy"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end">
                <button
                  type="submit"
                  disabled={isUploadingMaterial || !linkUrlInput.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-md bg-navy text-ivory font-label text-xs font-semibold hover:opacity-95 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Link2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{isUploadingMaterial ? 'Menyimpan...' : 'Bagikan Link'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Filter Bar */}
          {sharedMaterials.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', `Semua (${sharedMaterials.length})`],
                  ['files', 'Dokumen'],
                  ['scele', 'SCELE'],
                  ['github', 'GitHub'],
                  ['youtube', 'YouTube'],
                  ['links', 'Semua Link'],
                ] as Array<[MaterialFilter, string]>
              ).map(([filterKey, label]) => (
                <button
                  key={filterKey}
                  type="button"
                  onClick={() => setMaterialFilter(filterKey)}
                  className={`px-2.5 py-1 rounded-md font-label text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    materialFilter === filterKey
                      ? 'bg-pale-shell text-navy border border-navy/25'
                      : 'text-light-on-surface-variant hover:text-navy border border-transparent'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {/* Materials List */}
          {filteredMaterials.length === 0 ? (
            <div className="p-4 rounded-lg bg-light-surface-container-low border border-dashed border-light-outline-variant text-center">
              <p className="font-body text-xs text-light-on-surface-variant">
                {sharedMaterials.length === 0
                  ? 'Belum ada materi atau tautan yang dibagikan di ruangan ini. Unggah slide, modul PDF, atau bagikan link SCELE/GitHub di atas.'
                  : 'Tidak ada materi yang sesuai dengan filter ini.'}
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {filteredMaterials.map((mat) => {
                const canDelete =
                  mat.uploaderId === currentUserId || sessionHostId === currentUserId;
                const categoryLabel =
                  mat.type === 'file'
                    ? CATEGORY_LABEL_MAP[detectFileCategory(mat.fileName || mat.title, mat.mimeType)] || 'Dokumen'
                    : CATEGORY_LABEL_MAP[mat.category] || 'Tautan';

                return (
                  <li
                    key={mat.id}
                    className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-md bg-light-surface-container-lowest border border-light-outline-variant inline-flex items-center justify-center shrink-0 mt-0.5">
                        {renderCategoryIcon(mat.category)}
                      </span>
                      <div className="min-w-0 flex flex-col gap-0.5">
                        <span className="font-label text-xs font-semibold text-navy truncate">
                          {mat.title}
                        </span>
                        <span className="font-body text-[11px] text-light-on-surface-variant truncate">
                          {categoryLabel}
                          {mat.type === 'file' && typeof mat.fileSizeBytes === 'number'
                            ? ` · ${formatFileSize(mat.fileSizeBytes)}`
                            : ''}
                          {' · '}diunggah {mat.uploaderName} · {mat.createdAt}
                        </span>
                        {mat.type === 'link' && mat.externalUrl && (
                          <span className="font-mono text-[11px] text-navy/80 truncate">
                            {mat.externalUrl}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-end sm:self-center">
                      {mat.type === 'file' && (
                        <button
                          type="button"
                          onClick={() => handleAnalyzeRoomMaterialWithAi(mat)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-dandelion text-on-dandelion font-label text-xs font-semibold hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Bedah dengan AI</span>
                        </button>
                      )}

                      {mat.type === 'file' && mat.downloadUrl && (
                        <a
                          href={mat.downloadUrl}
                          download={mat.fileName || mat.title}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy text-ivory font-label text-xs font-semibold hover:opacity-95 whitespace-nowrap shrink-0"
                        >
                          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Unduh</span>
                        </a>
                      )}

                      {mat.type === 'link' && mat.externalUrl && (
                        <>
                          <a
                            href={mat.externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy text-ivory font-label text-xs font-semibold hover:opacity-95 whitespace-nowrap shrink-0"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Buka</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => void handleCopyLink(mat)}
                            aria-label={`Salin tautan ${mat.title}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-navy hover:bg-pale-shell/40 cursor-pointer shrink-0"
                          >
                            {copiedMaterialId === mat.id ? (
                              <Check className="w-3.5 h-3.5 text-light-success" aria-hidden="true" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </>
                      )}

                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteMaterial(mat)}
                          aria-label={`Hapus materi ${mat.title}`}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-light-error-container text-light-on-error-container hover:bg-strawberry hover:text-ivory transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* TAB 3: DOCUMENT ANALYSIS TO POLL */}
      {activeTab === 'doc' && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-light-surface border border-dashed border-light-outline-variant">
            <div>
              <p className="text-xs font-semibold text-light-on-surface">
                Unggah Slide Kuliah / Modul Praktikum (Semua Dokumen: .pdf, .docx, .pptx, .xlsx, .txt, .md, .ipynb, .zip, gambar)
              </p>
              <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                Otomatis merangkum 3 poin inti &amp; membuat soal Concept Poll untuk ruang belajar ini.
              </p>
              {docFileName && (
                <p className="font-mono text-[11px] text-light-primary mt-1">
                  File: {docFileName}
                </p>
              )}
            </div>
            <label className="px-3.5 py-2 rounded-md bg-navy text-ivory font-label text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap shrink-0">
              {loading ? 'Memproses...' : 'Pilih Dokumen'}
              <input
                type="file"
                accept={ALL_DOCUMENT_ACCEPT}
                onChange={handleDocUpload}
                className="hidden"
              />
            </label>
          </div>

          {docSummary && docSummary.length > 0 && (
            <div className="mt-3 p-3.5 rounded-lg bg-light-surface border border-light-surface-high">
              <p className="font-bold text-xs text-light-on-surface mb-1.5">
                Ringkasan Materi:
              </p>
              <ul className="list-disc pl-4 space-y-1 text-xs text-light-on-surface-variant">
                {docSummary.map((pt, idx) => (
                  <li key={idx}>
                    <MarkdownRenderer content={pt} />
                  </li>
                ))}
              </ul>
              {generatedPoll && (
                <div className="mt-3 pt-3 border-t border-light-outline-variant flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-light-primary">
                    Soal Poll Terbuat: &ldquo;{generatedPoll.pollQuestion}&rdquo;
                  </span>
                  <button
                    type="button"
                    onClick={() => onApplyGeneratedPoll(generatedPoll)}
                    className="px-3 py-1.5 rounded-lg bg-semantic-success text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Terapkan ke Concept Poll Live
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
