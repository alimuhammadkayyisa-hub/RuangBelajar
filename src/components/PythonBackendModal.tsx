interface PythonBackendModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function PythonBackendModal({ isOpen, onClose }: PythonBackendModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-light-outline-variant rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-xl overflow-hidden">
        <div className="p-5 border-b border-light-surface-high flex items-center justify-between">
          <div>
            <span className="font-mono text-xs font-semibold text-light-primary uppercase">
              DELIVERABLE ARSITEKTUR BACKEND & DATABASE
            </span>
            <h2 className="font-headline font-bold text-lg text-light-on-surface">
              Struktur Python FastAPI, SQLAlchemy ORM, WebSockets & Seed Fasilkom UI
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-light-surface-low hover:bg-light-surface-high text-xs font-semibold text-light-on-surface cursor-pointer"
          >
            Tutup ✕
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs text-light-on-surface leading-relaxed">
          <div className="p-3.5 rounded-xl bg-light-primary-container/50 border border-light-primary/20">
            <p className="font-bold text-light-on-primary-container mb-1">
              File Python Tersedia di Direktori <code className="font-mono">/python_backend/</code>:
            </p>
            <ul className="list-disc pl-4 space-y-1 font-mono text-[11px] text-light-on-primary-container">
              <li>/python_backend/requirements.txt — FastAPI, SQLAlchemy 2.0, Alembic, Authlib, WebSockets</li>
              <li>/python_backend/models.py — 10 Tabel Relasional (User, Course, StudySession, SessionParticipant, SessionGoal, ConceptPoll, PollVote, FeynmanQueue, ChatMessage, FavoritePartner, StudyLog)</li>
              <li>/python_backend/seed_courses.py — Auto-seeder 76 Mata Kuliah Wajib & Pilihan (SI, IK, AI)</li>
              <li>/python_backend/main.py — Endpoint OAuth @ui.ac.id, REST API, & WebSocket Hub</li>
            </ul>
          </div>

          <div>
            <h3 className="font-headline font-bold text-sm mb-1.5">
              Cara Menjalankan & Menguji Lokal:
            </h3>
            <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto">
{`# 1. Jalankan Full-Stack Server (Port 3000 + WebSocket /ws/session/:id + Firestore)
npm run dev

# 2. Jalankan Unit Test Logika Bisnis Fasilkom UI & Security Rules
npm test

# 3. (Opsional) Jalankan Seed & FastAPI Python Server
pip install -r python_backend/requirements.txt
python -m python_backend.seed_courses
uvicorn python_backend.main:app --reload --port 8000`}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
