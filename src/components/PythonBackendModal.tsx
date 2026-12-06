import { useEffect, useState } from 'react';

interface PythonBackendModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface PythonEngineStatus {
  status: string;
  engine: string;
  pythonVersion: string;
  sqliteVersion: string;
  databasePath: string;
  statistics: {
    totalCurriculumCourses: number;
    coursesByProgram: Record<string, number>;
    totalCourseLabRelations: number;
    registeredUsersCount: number;
    activeStudySessionsCount: number;
  };
  architectureFiles: string[];
}

interface SqliteCourseRow {
  course_id: string;
  course_code: string | null;
  course_name: string;
  credits: number | null;
  program_id: string;
  course_status: string;
  course_group: string;
  course_group_label: string;
  semester: number | null;
  laboratories: string[];
}

export function PythonBackendModal({ isOpen, onClose }: PythonBackendModalProps) {
  const [engineStatus, setEngineStatus] = useState<PythonEngineStatus | null>(null);
  const [selectedProdi, setSelectedProdi] = useState<'SI' | 'IK' | 'KA'>('SI');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [sqliteCourses, setSqliteCourses] = useState<SqliteCourseRow[]>([]);
  const [totalMatched, setTotalMatched] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    const qParam = encodeURIComponent(searchKeyword.trim());
    Promise.all([
      fetch('/api/python/status').then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/python/curriculum?program=${selectedProdi}&q=${qParam}`).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([statusData, currData]) => {
        if (statusData && statusData.status === 'active') {
          setEngineStatus(statusData as PythonEngineStatus);
        }
        if (currData && Array.isArray(currData.courses)) {
          setTotalMatched(Number(currData.totalCount ?? currData.courses.length));
          setSqliteCourses((currData.courses as SqliteCourseRow[]).slice(0, 10));
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [isOpen, selectedProdi, searchKeyword]);

  if (!isOpen) return null;

  const stats = engineStatus?.statistics;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="python-backend-modal-title"
    >
      <div className="bg-white border border-light-outline-variant rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col shadow-xl overflow-hidden">
        <div className="p-5 border-b border-light-surface-high flex items-center justify-between bg-slate-900 text-white">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-mono text-[11px] font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                {engineStatus ? 'PYTHON 3.11 + SQLITE LIVE' : 'PYTHON BACKEND ENGINE'}
              </span>
              <span className="font-mono text-xs text-slate-300">
                {engineStatus
                  ? `Python ${engineStatus.pythonVersion} • SQLite ${engineStatus.sqliteVersion}`
                  : 'FastAPI + SQLite3 + SQLAlchemy'}
              </span>
            </div>
            <h2
              id="python-backend-modal-title"
              className="font-headline font-bold text-lg text-white"
            >
              Arsitektur Backend Python Fasilkom UI (FastAPI, SQLite3 &amp; Domain Engine)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer border border-slate-700"
          >
            Tutup ✕
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 text-xs text-light-on-surface leading-relaxed">
          {/* Live Telemetry from Python 3.11 + SQLite */}
          {engineStatus && stats && (
            <div className="p-4 rounded-xl bg-emerald-950 text-emerald-50 border border-emerald-700/50 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-mono text-[11px] uppercase text-emerald-300 font-bold">
                    TELEMETRI RUNTIME PYTHON 3 AKTIF (/api/python/status)
                  </div>
                  <div className="text-sm font-bold text-white">
                    {engineStatus.engine} — Database:{' '}
                    <code className="font-mono text-amber-300">
                      {engineStatus.databasePath}
                    </code>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-md bg-emerald-800/70 font-mono text-[11px] text-emerald-200">
                  100% Terhubung ke Server Port 3000
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                <div className="p-2.5 rounded-lg bg-emerald-900/60 border border-emerald-700/50">
                  <div className="font-mono text-[10px] text-emerald-300">
                    TOTAL MATA KULIAH SQLITE
                  </div>
                  <div className="font-headline font-bold text-lg text-white">
                    {stats.totalCurriculumCourses} MK
                  </div>
                  <div className="font-mono text-[10px] text-emerald-200">
                    SI: {stats.coursesByProgram?.SI || 0} • IK:{' '}
                    {stats.coursesByProgram?.IK || 0} • KA:{' '}
                    {stats.coursesByProgram?.KA || 0}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-900/60 border border-emerald-700/50">
                  <div className="font-mono text-[10px] text-emerald-300">
                    RELASI LAB / KLASTER (M:N)
                  </div>
                  <div className="font-headline font-bold text-lg text-white">
                    {stats.totalCourseLabRelations} Relasi
                  </div>
                  <div className="font-mono text-[10px] text-emerald-200">
                    JOIN course_laboratories
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-900/60 border border-emerald-700/50">
                  <div className="font-mono text-[10px] text-emerald-300">
                    SESI BELAJAR TERSIMPAN
                  </div>
                  <div className="font-headline font-bold text-lg text-white">
                    {stats.activeStudySessionsCount} Sesi
                  </div>
                  <div className="font-mono text-[10px] text-emerald-200">
                    Tabel study_sessions
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-900/60 border border-emerald-700/50">
                  <div className="font-mono text-[10px] text-emerald-300">
                    MAHASISWA @UI.AC.ID
                  </div>
                  <div className="font-headline font-bold text-lg text-white">
                    {stats.registeredUsersCount} Akun
                  </div>
                  <div className="font-mono text-[10px] text-emerald-200">
                    Tabel users (Unlimited SSO)
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Interactive SQLite Query Preview */}
          <div className="p-4 rounded-xl bg-light-surface-low border border-light-outline-variant space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-headline font-bold text-sm text-light-on-surface">
                  Live Query SQLite Relational Database (<code>/api/python/curriculum</code>)
                </h3>
                <p className="text-[11px] text-light-on-surface-variant">
                  Dieksekusi langsung oleh modul Python <code>python_backend/engine.py</code> pada{' '}
                  <code>ruangbareng.db</code> ({totalMatched} baris ditemukan untuk Prodi{' '}
                  <strong>{selectedProdi}</strong>):
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {(['SI', 'IK', 'KA'] as const).map((prodi) => (
                  <button
                    key={prodi}
                    type="button"
                    onClick={() => setSelectedProdi(prodi)}
                    className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold cursor-pointer transition-colors ${
                      selectedProdi === prodi
                        ? 'bg-light-primary text-white'
                        : 'bg-white border border-light-outline-variant text-light-on-surface hover:bg-light-surface-high'
                    }`}
                  >
                    SELECT {prodi}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="Ketik nama mata kuliah untuk menguji WHERE LIKE di SQLite..."
                className="flex-1 px-3 py-1.5 rounded-lg bg-white border border-light-outline-variant font-mono text-xs text-light-on-surface"
              />
              <code className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-emerald-300 font-mono text-[10px] whitespace-nowrap">
                {`SELECT * FROM courses LEFT JOIN course_laboratories WHERE program_id='${selectedProdi}'`}
              </code>
            </div>

            {loading ? (
              <div className="py-4 text-center font-mono text-xs text-light-on-surface-variant">
                Menjalankan query SQLite via Python 3.11...
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-light-outline-variant bg-white">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b border-light-outline-variant font-mono text-[10px] text-slate-600 uppercase">
                      <th className="py-2 px-3">ID SQLite</th>
                      <th className="py-2 px-3">Mata Kuliah (Tabel courses)</th>
                      <th className="py-2 px-3">Prodi</th>
                      <th className="py-2 px-3">Kategori / Rumpun</th>
                      <th className="py-2 px-3">SKS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                    {sqliteCourses.map((c) => (
                      <tr key={c.course_id} className="hover:bg-slate-50">
                        <td className="py-1.5 px-3 font-bold text-light-primary">
                          {c.course_code || c.course_id.toUpperCase()}
                        </td>
                        <td className="py-1.5 px-3 font-sans font-medium text-light-on-surface">
                          {c.course_name}
                        </td>
                        <td className="py-1.5 px-3">{c.program_id}</td>
                        <td className="py-1.5 px-3">{c.course_group}</td>
                        <td className="py-1.5 px-3 font-bold">
                          {c.credits !== null ? `${c.credits} SKS` : 'Variabel'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-light-primary-container/50 border border-light-primary/20">
            <p className="font-bold text-light-on-primary-container mb-1.5">
              Struktur Modul Python Lengkap di Direktori{' '}
              <code className="font-mono">/python_backend/</code>:
            </p>
            <ul className="list-disc pl-4 space-y-1 font-mono text-[11px] text-light-on-primary-container">
              <li>
                <strong>/python_backend/engine.py</strong>: Core Python 3.11 Academic Engine &amp;
                SQLite3 Relational Database Engine (verifikasi SSO @ui.ac.id, sanitasi anti-XSS URL
                meeting, kalkulasi SKS 3 Prodi SI/IK/KA, generator RFC 5545 .ics, &amp; query
                relasional SQLite).
              </li>
              <li>
                <strong>/python_backend/models.py</strong>: Skema SQLAlchemy 2.0 ORM (11 Tabel
                Relasional: Course, CourseLaboratoryAssociation, User, StudySession,
                SessionParticipant, SessionGoal, ConceptPoll, PollVote, FeynmanQueue, ChatMessage,
                StudyLog).
              </li>
              <li>
                <strong>/python_backend/seed_courses.py</strong>: Seeder otomatis database SQLite{' '}
                <code>ruangbareng.db</code> untuk 173 mata kuliah Fasilkom UI (SI, IK, KA) beserta
                83 relasi laboratorium.
              </li>
              <li>
                <strong>/python_backend/main.py</strong>: Aplikasi FastAPI + WebSocket Hub untuk
                kebutuhan deployment standalone uvicorn maupun integrasi gateway.
              </li>
              <li>
                <strong>/python_backend/test_backend.py</strong>: Unit testing Python{' '}
                <code>unittest</code> untuk menguji validasi domain @ui.ac.id, anti-XSS, kurikulum
                SQLite, dan kepemilikan host sesi.
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-headline font-bold text-sm mb-1.5">
              Perintah Eksekusi &amp; Pengujian Python untuk Evaluasi Dosen / Asdos:
            </h3>
            <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto">
{`# 1. Jalankan Seeder Database SQLite (173 Mata Kuliah SI, IK, KA -> ruangbareng.db)
python3 -m python_backend.seed_courses

# 2. Jalankan Unit Test Python (unittest: SSO @ui.ac.id, Anti-XSS, Kurikulum SQLite, RBAC Sesi)
python3 -m unittest python_backend.test_backend -v

# 3. Jalankan Query / Status Engine Python via CLI
python3 -m python_backend.engine --action status

# 4. (Opsional) Jalankan Server FastAPI Standalone
uvicorn python_backend.main:app --reload --port 8000`}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
