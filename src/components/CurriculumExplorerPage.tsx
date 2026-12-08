import React, { useState, useMemo } from 'react';
import {
  PROGRAM_CURRICULUM_SUMMARIES,
  getCoursesByProgram,
  getLaboratoriesByProgram,
  filterCurriculumCourses,
  calculateProgramMandatoryCredits,
  type ProgramId,
  type CourseStatus,
  type CourseGroupCode,
  type CurriculumCourseEntity,
} from '../data/curriculum2024';

interface CurriculumExplorerPageProps {
  onCreateSessionForCourse?: (courseName: string, programId: ProgramId) => void;
  onOpenPythonInspector?: () => void;
}

export function CurriculumExplorerPage({
  onCreateSessionForCourse,
  onOpenPythonInspector,
}: CurriculumExplorerPageProps) {
  const [selectedProgram, setSelectedProgram] = useState<ProgramId>('SI');
  const [thesisTrack, setThesisTrack] = useState<'INDIVIDU' | 'KELOMPOK'>('INDIVIDU');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | CourseStatus>('ALL');
  const [groupFilter, setGroupFilter] = useState<'ALL' | CourseGroupCode>('ALL');
  const [labFilter, setLabFilter] = useState<'ALL' | string>('ALL');
  const [semesterFilter, setSemesterFilter] = useState<'ALL' | number>('ALL');
  const [creditsFilter, setCreditsFilter] = useState<'ALL' | number>('ALL');
  const [showComparisonMatrix, setShowComparisonMatrix] = useState<boolean>(false);

  // Accordion expand/collapse state keyed by section ID
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});

  const summary = PROGRAM_CURRICULUM_SUMMARIES[selectedProgram];
  const programLabs = useMemo(
    () => getLaboratoriesByProgram(selectedProgram),
    [selectedProgram]
  );

  const handleSelectProgram = (prog: ProgramId) => {
    setSelectedProgram(prog);
    setGroupFilter('ALL');
    setLabFilter('ALL');
    setSemesterFilter('ALL');
    setCreditsFilter('ALL');
    setStatusFilter('ALL');
    setCollapsedSections({});
  };

  const filteredCourses = useMemo(
    () =>
      filterCurriculumCourses({
        programId: selectedProgram,
        searchQuery,
        statusFilter,
        groupFilter,
        laboratoryFilter: labFilter,
        semesterFilter,
        creditsFilter,
      }),
    [
      selectedProgram,
      searchQuery,
      statusFilter,
      groupFilter,
      labFilter,
      semesterFilter,
      creditsFilter,
    ]
  );

  const allProgramCourses = useMemo(
    () => getCoursesByProgram(selectedProgram),
    [selectedProgram]
  );

  const creditStats = useMemo(
    () => calculateProgramMandatoryCredits(selectedProgram, thesisTrack),
    [selectedProgram, thesisTrack]
  );

  // Build structured sections for the active program (strictly preserving each program's distinct structure)
  const structuredSections = useMemo(() => {
    if (selectedProgram === 'KA') {
      const kaGroups: Array<{
        id: string;
        code: CourseGroupCode;
        title: string;
        categoryType: 'Wajib' | 'Pilihan';
        subtitle: string;
        courses: CurriculumCourseEntity[];
      }> = [
        {
          id: 'ka-math',
          code: 'MATHEMATICAL_FOUNDATIONS',
          title: '1. Mathematical Foundations',
          categoryType: 'Wajib',
          subtitle: 'Fondasi logika diskret, kalkulus univariat & multivariat, aljabar linier, serta probabilitas (18 SKS)',
          courses: filteredCourses.filter((c) => c.course_group === 'MATHEMATICAL_FOUNDATIONS'),
        },
        {
          id: 'ka-prog',
          code: 'PROGRAMMING_FOUNDATIONS',
          title: '2. Programming Foundations',
          categoryType: 'Wajib',
          subtitle: 'Fondasi pemrograman komputasional serta struktur data dan algoritma (12 SKS)',
          courses: filteredCourses.filter((c) => c.course_group === 'PROGRAMMING_FOUNDATIONS'),
        },
        {
          id: 'ka-gen',
          code: 'GENERAL_REQUIREMENTS_RESEARCH',
          title: '3. General Requirements & Undergraduate Research',
          categoryType: 'Wajib',
          subtitle: 'Karakter terintegrasi, bahasa, magang industri, metodologi riset, dan skripsi sarjana (25 SKS)',
          courses: filteredCourses.filter(
            (c) => c.course_group === 'GENERAL_REQUIREMENTS_RESEARCH'
          ),
        },
        {
          id: 'ka-aim',
          code: 'AI_MODELING_ETHICS',
          title: '4. AI Modeling and Ethics',
          categoryType: 'Wajib',
          subtitle: 'Etika AI, machine learning, penalaran pengetahuan, optimisasi, deep learning, CV, NLP, dan Generative AI (30 SKS)',
          courses: filteredCourses.filter((c) => c.course_group === 'AI_MODELING_ETHICS'),
        },
        {
          id: 'ka-dss',
          code: 'DATA_SYSTEMS_SOLUTION',
          title: '5. Data, Systems, and Solution Development',
          categoryType: 'Wajib',
          subtitle: 'Basis data, data engineering, arsitektur & operasi aplikasi AI, jaringan, serta desain & proyek produk AI (29 SKS)',
          courses: filteredCourses.filter((c) => c.course_group === 'DATA_SYSTEMS_SOLUTION'),
        },
        {
          id: 'ka-pilihan',
          code: 'PILIHAN_KA',
          title: 'Mata Kuliah Pilihan Kecerdasan Artifisial',
          categoryType: 'Pilihan',
          subtitle: 'Daftar mata kuliah pilihan spesialis riset dan rekayasa Kecerdasan Artifisial (15 Mata Kuliah)',
          courses: filteredCourses.filter((c) => c.course_group === 'PILIHAN_KA'),
        },
      ];
      return kaGroups.filter((g) => g.courses.length > 0);
    }

    // SI and IK use MKWU, MKWF, MKWPS + Laboratory-grouped Electives (many-to-many)
    const mandatorySections: Array<{
      id: string;
      code: string;
      title: string;
      categoryType: 'Wajib' | 'Pilihan';
      subtitle: string;
      courses: CurriculumCourseEntity[];
    }> = [
      {
        id: `${selectedProgram}-mkwu`,
        code: 'MKWU',
        title: 'A. Mata Kuliah Wajib Universitas (MKWU)',
        categoryType: 'Wajib',
        subtitle: 'Total: 10 SKS · Pembentukan karakter, agama, bahasa Inggris, dan MPK Terintegrasi',
        courses: filteredCourses.filter((c) => c.course_group === 'MKWU'),
      },
      {
        id: `${selectedProgram}-mkwf`,
        code: 'MKWF',
        title: 'B. Mata Kuliah Wajib Fakultas (MKWF)',
        categoryType: 'Wajib',
        subtitle:
          'Total: 60 SKS untuk Tugas Akhir Individu (6 SKS) atau 58 SKS untuk Tugas Akhir Proyek Kelompok (4 SKS)',
        courses: filteredCourses.filter((c) => c.course_group === 'MKWF'),
      },
      {
        id: `${selectedProgram}-mkwps`,
        code: 'MKWPS',
        title: `C. Mata Kuliah Wajib Program Studi (MKWPS) ${selectedProgram}`,
        categoryType: 'Wajib',
        subtitle:
          selectedProgram === 'SI'
            ? 'Total: 46 SKS · Kompetensi inti rekayasa dan manajemen Sistem Informasi'
            : 'Total: 45 SKS · Kompetensi inti sistem komputer, algoritma, dan rekayasa perangkat lunak',
        courses: filteredCourses.filter((c) => c.course_group === 'MKWPS'),
      },
    ];

    const electiveCourses = filteredCourses.filter((c) => c.course_status === 'Pilihan');
    const labSections = programLabs
      .map((lab) => ({
        id: `${selectedProgram}-lab-${lab.code}`,
        code: `LAB_${lab.code}`,
        title: `Laboratorium ${lab.code} / ${lab.name}`,
        categoryType: 'Pilihan' as const,
        subtitle: lab.description,
        courses: electiveCourses.filter((c) => c.laboratories.includes(lab.code)),
      }))
      .filter((sec) => sec.courses.length > 0);

    return [...mandatorySections.filter((s) => s.courses.length > 0), ...labSections];
  }, [selectedProgram, filteredCourses, programLabs]);

  const toggleSection = (secId: string) => {
    setCollapsedSections((prev) => ({
      ...prev,
      [secId]: !prev[secId],
    }));
  };

  const expandAllSections = () => {
    setCollapsedSections({});
  };

  const collapseAllSections = () => {
    const next: Record<string, boolean> = {};
    for (const sec of structuredSections) {
      next[sec.id] = true;
    }
    setCollapsedSections(next);
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setGroupFilter('ALL');
    setLabFilter('ALL');
    setSemesterFilter('ALL');
    setCreditsFilter('ALL');
  };

  // Unique count of filtered courses (never double-counting multi-lab electives!)
  const uniqueFilteredMandatoryCount = filteredCourses.filter(
    (c) => c.course_status === 'Wajib'
  ).length;
  const uniqueFilteredElectiveCount = filteredCourses.filter(
    (c) => c.course_status === 'Pilihan'
  ).length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8 animate-entrance">
      {/* 1. HEADER & PROGRAM STUDI SELECTOR */}
      <section className="bg-pale-shell/60 border-2 border-navy/20 rounded-xl p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-navy/15">
          <div className="max-w-2xl">
            <p className="font-label text-label-md text-navy mb-1.5">
              Kurikulum Akademik · Fasilkom Universitas Indonesia
            </p>
            <h1
              className="font-display font-bold text-2xl sm:text-3xl text-navy tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              Kurikulum Tiga Program Studi Sarjana Fasilkom UI
            </h1>
            <p className="font-body text-sm text-light-on-primary-container mt-2 leading-relaxed">
              Eksplorasi struktur mata kuliah wajib dan pilihan resmi untuk Sistem Informasi (SI), Ilmu Komputer (IK), dan Kecerdasan Artifisial (KA) sesuai dokumen kurikulum resmi Fasilkom UI.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowComparisonMatrix((prev) => !prev)}
              className={`px-4 py-2.5 rounded-xl font-label text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                showComparisonMatrix
                  ? 'bg-navy text-ivory border-navy'
                  : 'bg-ivory text-navy border-navy/25 hover:bg-light-surface-container-lowest'
              }`}
            >
              {showComparisonMatrix
                ? 'Tutup Perbandingan 3 Jurusan'
                : 'Bandingkan Kurikulum 3 Jurusan'}
            </button>
          </div>
        </div>

        {/* 3 Program Studi Tabs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-6">
          {(
            [
              {
                id: 'SI' as const,
                title: 'Sistem Informasi (SI)',
                meta: 'MKWU · MKWF · MKWPS · 6 Lab Pilihan · 144 SKS',
              },
              {
                id: 'IK' as const,
                title: 'Ilmu Komputer (IK)',
                meta: 'MKWU · MKWF · MKWPS · 7 Lab Pilihan · 144 SKS',
              },
              {
                id: 'KA' as const,
                title: 'Kecerdasan Artifisial (KA)',
                meta: '5 Rumpun Wajib Khusus · 15 Pilihan Riset KA',
              },
            ]
          ).map((prog) => {
            const active = selectedProgram === prog.id;
            return (
              <button
                key={prog.id}
                type="button"
                onClick={() => handleSelectProgram(prog.id)}
                className={`text-left p-4 rounded-xl border-2 transition-all cursor-pointer ${
                  active
                    ? 'bg-navy text-ivory border-navy shadow-xs'
                    : 'bg-ivory text-light-on-surface border-light-outline-variant hover:bg-light-surface-container-lowest'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-headline font-bold text-base">
                    {prog.title}
                  </span>
                  <span
                    className={`font-mono text-xs font-bold tabular-nums px-2 py-0.5 rounded-md ${
                      active
                        ? 'bg-dandelion text-on-dandelion'
                        : 'bg-pale-shell/60 text-navy'
                    }`}
                  >
                    {prog.id}
                  </span>
                </div>
                <p
                  className={`font-mono text-xs mt-1.5 ${
                    active ? 'text-pale-shell' : 'text-light-on-surface-variant'
                  }`}
                >
                  {prog.meta}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. PERBANDINGAN KURIKULUM ANTARTIGA JURUSAN (Collapsible Matrix) */}
      {showComparisonMatrix && (
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 sm:p-8 shadow-xs">
          <div className="mb-5">
            <p className="font-label text-label-md text-navy mb-1">
              Perbandingan Struktur Kurikulum
            </p>
            <h2 className="font-headline font-bold text-xl text-navy">
              Perbandingan Kurikulum SI, IK, dan KA
            </h2>
            <p className="text-xs text-light-on-surface-variant mt-1">
              Setiap program studi memiliki struktur pembagian mata kuliah wajib dan pilihan yang berbeda sesuai profil lulusan masing-masing.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-light-outline-variant text-light-on-surface-variant font-mono">
                  <th className="py-3 pr-4 font-semibold">Dimensi Kurikulum</th>
                  <th className="py-3 px-4 font-semibold">Sistem Informasi (SI)</th>
                  <th className="py-3 px-4 font-semibold">Ilmu Komputer (IK)</th>
                  <th className="py-3 pl-4 font-semibold">Kecerdasan Artifisial (KA)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-surface-high text-light-on-surface">
                <tr>
                  <td className="py-3.5 pr-4 font-semibold">Struktur Pembagian Wajib</td>
                  <td className="py-3.5 px-4">3 Kategori: MKWU, MKWF, MKWPS</td>
                  <td className="py-3.5 px-4">3 Kategori: MKWU, MKWF, MKWPS</td>
                  <td className="py-3.5 pl-4 font-medium text-light-primary">
                    5 Rumpun Khusus (Tanpa MKWU/MKWF/MKWPS)
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 font-semibold">Komposisi SKS (Jalur TA Individu)</td>
                  <td className="py-3.5 px-4 font-mono tabular-nums">
                    MKWU 10 · MKWF 60 · MKWPS 46 · Pilihan 28 (Total 144 SKS)
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums">
                    MKWU 10 · MKWF 60 · MKWPS 45 · Pilihan 29 (Total 144 SKS)
                  </td>
                  <td className="py-3.5 pl-4 font-mono tabular-nums">
                    Math 18 · Prog 12 · Gen &amp; Research 25 · AI Modeling 30 · Data &amp; Systems 29 (114 SKS Wajib)
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 font-semibold">Komposisi SKS (Jalur TA Proyek Kelompok)</td>
                  <td className="py-3.5 px-4 font-mono tabular-nums">
                    MKWU 10 · MKWF 58 · MKWPS 46 · Pilihan 30 (Total 144 SKS)
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums">
                    MKWU 10 · MKWF 58 · MKWPS 45 · Pilihan 31 (Total 144 SKS)
                  </td>
                  <td className="py-3.5 pl-4 font-mono tabular-nums">
                    Undergraduate Thesis (6 SKS) dalam rumpun General Requirements &amp; Undergraduate Research
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 font-semibold">Pengelompokan Mata Kuliah Pilihan</td>
                  <td className="py-3.5 px-4">
                    6 Laboratorium: E-GOV, IM, IR, CSL, DL2, CCSC (28 mata kuliah pilihan)
                  </td>
                  <td className="py-3.5 px-4">
                    7 Laboratorium: MLCV, RSE, CSL, CCSC, IRNLP, IROS, DL2 (36 mata kuliah pilihan)
                  </td>
                  <td className="py-3.5 pl-4">
                    15 Mata Kuliah Pilihan Spesialis AI (AI Databases, Edge AI, Graph ML, Reinforcement Learning, dll.)
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 font-semibold">Proyek Capstone Wajib Prodi</td>
                  <td className="py-3.5 px-4">Proyek Pengembangan Sistem Informasi (6 SKS)</td>
                  <td className="py-3.5 px-4">Proyek Perangkat Lunak (6 SKS)</td>
                  <td className="py-3.5 pl-4">AI Product Development Project (6 SKS)</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 3. ACTIVE PROGRAM OVERVIEW & OFFICIAL SKS COMPOSITION */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 sm:p-8 space-y-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono text-light-on-surface-variant mb-1.5">
              <span className="whitespace-nowrap">Program Studi {summary.program_name}</span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">Kurikulum Resmi Fasilkom UI</span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">{summary.study_duration}</span>
            </div>
            <h2 className="font-headline font-bold text-xl sm:text-2xl text-navy">
              Ringkasan &amp; Komposisi Kurikulum {summary.program_name} ({summary.program_id})
            </h2>
            <p className="font-body text-sm text-light-on-surface-variant mt-2 leading-relaxed">
              {summary.description}
            </p>
          </div>

          {/* Thesis Track Switcher for SI & IK */}
          {selectedProgram !== 'KA' && (
            <div className="bg-ivory p-1.5 rounded-xl border border-light-outline-variant flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setThesisTrack('INDIVIDU')}
                className={`px-3.5 py-2 rounded-lg font-label text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  thesisTrack === 'INDIVIDU'
                    ? 'bg-navy text-ivory'
                    : 'text-light-on-surface-variant hover:text-navy'
                }`}
              >
                Jalur TA Individu (6 SKS)
              </button>
              <button
                type="button"
                onClick={() => setThesisTrack('KELOMPOK')}
                className={`px-3.5 py-2 rounded-lg font-label text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  thesisTrack === 'KELOMPOK'
                    ? 'bg-navy text-ivory'
                    : 'text-light-on-surface-variant hover:text-navy'
                }`}
              >
                Jalur TA Proyek Kelompok (4 SKS)
              </button>
            </div>
          )}
        </div>

        {/* SKS Summary Cards: Distinct Layout for SI/IK vs KA */}
        {selectedProgram !== 'KA' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Card 1: Tugas Akhir Individu Composition */}
            <div
              className={`p-5 rounded-xl border transition-colors ${
                thesisTrack === 'INDIVIDU'
                  ? 'bg-light-primary-container/25 border-light-primary'
                  : 'bg-light-surface border-light-outline-variant'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="font-headline font-bold text-sm text-light-on-surface">
                  Komposisi Jalur Tugas Akhir Individu (6 SKS)
                </span>
                <span className="font-mono text-xs font-bold text-light-primary tabular-nums">
                  TOTAL 144 SKS
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2.5 rounded-lg bg-light-surface-lowest border border-light-surface-high">
                  <span className="font-mono text-[11px] text-light-on-surface-variant block">
                    MKWU
                  </span>
                  <span className="font-mono font-bold text-base text-light-on-surface tabular-nums">
                    {summary.credit_composition.individual_thesis?.mkwu} SKS
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-light-surface-lowest border border-light-surface-high">
                  <span className="font-mono text-[11px] text-light-on-surface-variant block">
                    MKWF
                  </span>
                  <span className="font-mono font-bold text-base text-light-on-surface tabular-nums">
                    {summary.credit_composition.individual_thesis?.mkwf} SKS
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-light-surface-lowest border border-light-surface-high">
                  <span className="font-mono text-[11px] text-light-on-surface-variant block">
                    MKWPS
                  </span>
                  <span className="font-mono font-bold text-base text-light-on-surface tabular-nums">
                    {summary.credit_composition.individual_thesis?.mkwps} SKS
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-light-surface-lowest border border-light-surface-high">
                  <span className="font-mono text-[11px] text-light-on-surface-variant block">
                    Pilihan
                  </span>
                  <span className="font-mono font-bold text-base text-light-primary tabular-nums">
                    {summary.credit_composition.individual_thesis?.pilihan} SKS
                  </span>
                </div>
              </div>
            </div>

            {/* Card 2: Tugas Akhir Proyek Kelompok Composition */}
            <div
              className={`p-5 rounded-xl border transition-colors ${
                thesisTrack === 'KELOMPOK'
                  ? 'bg-light-primary-container/25 border-light-primary'
                  : 'bg-light-surface border-light-outline-variant'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="font-headline font-bold text-sm text-light-on-surface">
                  Komposisi Jalur Tugas Akhir Proyek Kelompok (4 SKS)
                </span>
                <span className="font-mono text-xs font-bold text-light-primary tabular-nums">
                  TOTAL 144 SKS
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2.5 rounded-lg bg-light-surface-lowest border border-light-surface-high">
                  <span className="font-mono text-[11px] text-light-on-surface-variant block">
                    MKWU
                  </span>
                  <span className="font-mono font-bold text-base text-light-on-surface tabular-nums">
                    {summary.credit_composition.group_project_thesis?.mkwu} SKS
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-light-surface-lowest border border-light-surface-high">
                  <span className="font-mono text-[11px] text-light-on-surface-variant block">
                    MKWF
                  </span>
                  <span className="font-mono font-bold text-base text-light-on-surface tabular-nums">
                    {summary.credit_composition.group_project_thesis?.mkwf} SKS
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-light-surface-lowest border border-light-surface-high">
                  <span className="font-mono text-[11px] text-light-on-surface-variant block">
                    MKWPS
                  </span>
                  <span className="font-mono font-bold text-base text-light-on-surface tabular-nums">
                    {summary.credit_composition.group_project_thesis?.mkwps} SKS
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-light-surface-lowest border border-light-surface-high">
                  <span className="font-mono text-[11px] text-light-on-surface-variant block">
                    Pilihan
                  </span>
                  <span className="font-mono font-bold text-base text-light-primary tabular-nums">
                    {summary.credit_composition.group_project_thesis?.pilihan} SKS
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* KA 5 Mandatory Course Clusters Summary (Strictly NO MKWU/MKWF/MKWPS) */
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {summary.credit_composition.ka_clusters?.map((cluster) => (
                <div
                  key={cluster.group_code}
                  className="p-4 rounded-xl bg-light-surface border border-light-outline-variant flex flex-col justify-between"
                >
                  <span className="font-headline font-bold text-xs text-light-on-surface leading-snug">
                    {cluster.group_label}
                  </span>
                  <div className="mt-3 pt-2.5 border-t border-light-surface-high flex items-baseline justify-between font-mono tabular-nums">
                    <span className="text-base font-bold text-light-primary">
                      {cluster.total_credits} SKS
                    </span>
                    <span className="text-[11px] text-light-on-surface-variant">
                      {cluster.course_count} Matkul Wajib
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-light-on-surface-variant pt-2 border-t border-light-surface-high font-mono tabular-nums">
              <span>
                Total Mata Kuliah Wajib 5 Rumpun KA: {creditStats.totalMandatoryCredits} SKS (29 Mata Kuliah Wajib)
              </span>
              <span>
                Daftar Mata Kuliah Pilihan KA: {summary.credit_composition.ka_elective_count} Mata Kuliah Pilihan Resmi
              </span>
            </div>
          </div>
        )}

        {/* Structural Tree Navigation Preview & Official Reference Links */}
        <div className="pt-4 border-t border-light-surface-high flex flex-wrap items-center justify-between gap-3 text-xs text-light-on-surface-variant">
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="font-semibold text-light-on-surface">Referensi Resmi:</span>
            {summary.source_urls.map((url, idx) => (
              <React.Fragment key={url}>
                {idx > 0 && <span aria-hidden="true">·</span>}
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-light-primary hover:underline"
                >
                  {url.includes('.pdf')
                    ? `Buku Panduan Kurikulum ${summary.program_id} (PDF)`
                    : `Halaman Resmi Sarjana ${summary.program_name} UI`}
                </a>
              </React.Fragment>
            ))}
          </div>
          <div className="font-mono tabular-nums">
            Total Entitas Mata Kuliah Unik {summary.program_id}: {allProgramCourses.length} mata kuliah
          </div>
        </div>
      </section>

      {/* 4. INTERACTIVE SEARCH, FILTER & ACCORDION CONTROLS */}
      <section className="bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search Input */}
          <div className="md:col-span-4">
            <label
              htmlFor="curriculum-search-input"
              className="block font-label font-semibold text-xs text-light-on-surface mb-1.5"
            >
              Cari Mata Kuliah
            </label>
            <input
              id="curriculum-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Cari nama mata kuliah ${selectedProgram}, rumpun, atau lab...`}
              className="w-full px-3.5 py-2 rounded-xl bg-light-surface border border-light-outline-variant text-xs text-light-on-surface focus:outline-hidden focus:border-light-primary"
            />
          </div>

          {/* Filter Status: Wajib / Pilihan */}
          <div className="md:col-span-2">
            <label
              htmlFor="curriculum-status-select"
              className="block font-label font-semibold text-xs text-light-on-surface mb-1.5"
            >
              Status Mata Kuliah
            </label>
            <select
              id="curriculum-status-select"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | CourseStatus)
              }
              className="w-full px-3 py-2 rounded-xl bg-light-surface border border-light-outline-variant text-xs text-light-on-surface focus:outline-hidden focus:border-light-primary"
            >
              <option value="ALL">Semua Status</option>
              <option value="Wajib">Wajib</option>
              <option value="Pilihan">Pilihan</option>
            </select>
          </div>

          {/* Filter Kategori / Rumpun */}
          <div className="md:col-span-3">
            <label
              htmlFor="curriculum-group-select"
              className="block font-label font-semibold text-xs text-light-on-surface mb-1.5"
            >
              {selectedProgram === 'KA' ? 'Rumpun Kurikulum KA' : 'Kategori Kurikulum'}
            </label>
            <select
              id="curriculum-group-select"
              value={groupFilter}
              onChange={(e) =>
                setGroupFilter(e.target.value as 'ALL' | CourseGroupCode)
              }
              className="w-full px-3 py-2 rounded-xl bg-light-surface border border-light-outline-variant text-xs text-light-on-surface focus:outline-hidden focus:border-light-primary"
            >
              <option value="ALL">Semua Kategori / Rumpun</option>
              {selectedProgram !== 'KA' ? (
                <>
                  <option value="MKWU">Wajib Universitas (MKWU)</option>
                  <option value="MKWF">Wajib Fakultas (MKWF)</option>
                  <option value="MKWPS">Wajib Program Studi (MKWPS)</option>
                  <option value="PILIHAN_LAB">Mata Kuliah Pilihan</option>
                </>
              ) : (
                <>
                  <option value="MATHEMATICAL_FOUNDATIONS">
                    1. Mathematical Foundations
                  </option>
                  <option value="PROGRAMMING_FOUNDATIONS">
                    2. Programming Foundations
                  </option>
                  <option value="GENERAL_REQUIREMENTS_RESEARCH">
                    3. General Requirements &amp; Research
                  </option>
                  <option value="AI_MODELING_ETHICS">
                    4. AI Modeling and Ethics
                  </option>
                  <option value="DATA_SYSTEMS_SOLUTION">
                    5. Data, Systems, and Solution Development
                  </option>
                  <option value="PILIHAN_KA">Mata Kuliah Pilihan KA</option>
                </>
              )}
            </select>
          </div>

          {/* Filter Semester & SKS */}
          <div className="md:col-span-3 grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="curriculum-semester-select"
                className="block font-label font-semibold text-xs text-light-on-surface mb-1.5"
              >
                Semester
              </label>
              <select
                id="curriculum-semester-select"
                value={semesterFilter}
                onChange={(e) =>
                  setSemesterFilter(
                    e.target.value === 'ALL' ? 'ALL' : Number(e.target.value)
                  )
                }
                className="w-full px-2.5 py-2 rounded-xl bg-light-surface border border-light-outline-variant text-xs text-light-on-surface focus:outline-hidden focus:border-light-primary"
              >
                <option value="ALL">Semua</option>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                  <option key={s} value={s}>
                    Semester {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="curriculum-sks-select"
                className="block font-label font-semibold text-xs text-light-on-surface mb-1.5"
              >
                Beban SKS
              </label>
              <select
                id="curriculum-sks-select"
                value={creditsFilter}
                onChange={(e) =>
                  setCreditsFilter(
                    e.target.value === 'ALL' ? 'ALL' : Number(e.target.value)
                  )
                }
                className="w-full px-2.5 py-2 rounded-xl bg-light-surface border border-light-outline-variant text-xs text-light-on-surface focus:outline-hidden focus:border-light-primary"
              >
                <option value="ALL">Semua</option>
                {[2, 3, 4, 6].map((sks) => (
                  <option key={sks} value={sks}>
                    {sks} SKS
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Laboratory Filter Bar for SI & IK */}
        {selectedProgram !== 'KA' && programLabs.length > 0 && (
          <div className="pt-3 border-t border-light-surface-high flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xs font-semibold text-light-on-surface-variant mr-1">
                Filter Laboratorium Pilihan:
              </span>
              <button
                type="button"
                onClick={() => setLabFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg font-mono text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  labFilter === 'ALL'
                    ? 'bg-light-primary text-white'
                    : 'bg-light-surface text-light-on-surface-variant hover:text-light-on-surface border border-light-outline-variant'
                }`}
              >
                Semua Lab ({programLabs.length})
              </button>
              {programLabs.map((lab) => (
                <button
                  key={lab.code}
                  type="button"
                  onClick={() => {
                    setLabFilter(lab.code);
                    setStatusFilter('Pilihan');
                  }}
                  className={`px-3 py-1.5 rounded-lg font-mono text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    labFilter === lab.code
                      ? 'bg-light-primary text-white'
                      : 'bg-light-surface text-light-on-surface-variant hover:text-light-on-surface border border-light-outline-variant'
                  }`}
                  title={lab.name}
                >
                  {lab.code}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Active Count & Expand/Collapse Bar */}
        <div className="pt-3 border-t border-light-surface-high flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 font-mono text-light-on-surface-variant tabular-nums">
            <span className="font-semibold text-light-on-surface">
              Menampilkan {filteredCourses.length} mata kuliah
            </span>
            <span aria-hidden="true">·</span>
            <span>{uniqueFilteredMandatoryCount} Wajib</span>
            <span aria-hidden="true">·</span>
            <span>{uniqueFilteredElectiveCount} Pilihan</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={expandAllSections}
              className="px-3 py-1.5 rounded-lg bg-light-surface hover:bg-light-surface-high border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface cursor-pointer whitespace-nowrap"
            >
              Buka Semua Kategori
            </button>
            <button
              type="button"
              onClick={collapseAllSections}
              className="px-3 py-1.5 rounded-lg bg-light-surface hover:bg-light-surface-high border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface cursor-pointer whitespace-nowrap"
            >
              Tutup Semua Kategori
            </button>
            {(searchQuery ||
              statusFilter !== 'ALL' ||
              groupFilter !== 'ALL' ||
              labFilter !== 'ALL' ||
              semesterFilter !== 'ALL' ||
              creditsFilter !== 'ALL') && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="px-3 py-1.5 rounded-lg bg-light-secondary-container text-light-on-secondary-container font-label text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Reset Filter
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 5. ACCORDION SECTIONS OF COURSES */}
      {structuredSections.length === 0 ? (
        <div className="bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-10 text-center">
          <h3 className="font-headline font-bold text-base text-light-on-surface">
            Tidak Ada Mata Kuliah yang Cocok dengan Filter
          </h3>
          <p className="text-xs text-light-on-surface-variant mt-1 mb-4">
            Coba ubah kata kunci pencarian atau reset filter kategori, semester, dan SKS.
          </p>
          <button
            type="button"
            onClick={resetAllFilters}
            className="px-4 py-2 rounded-xl bg-light-primary text-white text-xs font-semibold cursor-pointer"
          >
            Tampilkan Seluruh Mata Kuliah {selectedProgram}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {structuredSections.map((section) => {
            const isCollapsed = Boolean(collapsedSections[section.id]);
            const sectionCreditsSum = section.courses.reduce((acc, c) => {
              // Avoid summing both thesis alternatives simultaneously in the header badge
              if (c.thesis_option && c.thesis_option !== thesisTrack) return acc;
              return acc + (c.credits || 0);
            }, 0);

            return (
              <section
                key={section.id}
                className="bg-light-surface-lowest border border-light-outline-variant rounded-2xl overflow-hidden"
              >
                {/* Accordion Header */}
                <button
                  type="button"
                  onClick={() => toggleSection(section.id)}
                  className="w-full px-6 py-4 bg-light-surface hover:bg-light-surface-low transition-colors flex flex-wrap items-center justify-between gap-4 text-left cursor-pointer"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs font-mono text-light-primary font-semibold">
                      <span>{section.categoryType}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {section.courses.length} Mata Kuliah
                      </span>
                      {sectionCreditsSum > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{sectionCreditsSum} SKS</span>
                        </>
                      )}
                    </div>
                    <h3 className="font-headline font-bold text-base sm:text-lg text-light-on-surface mt-0.5">
                      {section.title}
                    </h3>
                    <p className="text-xs text-light-on-surface-variant mt-0.5">
                      {section.subtitle}
                    </p>
                  </div>

                  <span className="font-mono text-xs font-semibold text-light-primary shrink-0">
                    {isCollapsed ? '+ Buka Daftar' : '- Tutup Daftar'}
                  </span>
                </button>

                {/* Accordion Content: Course Grid */}
                {!isCollapsed && (
                  <div className="p-6 border-t border-light-surface-high grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {section.courses.map((course) => {
                      const isOtherThesisOption =
                        course.thesis_option && course.thesis_option !== thesisTrack;

                      return (
                        <article
                          key={`${section.id}-${course.course_id}`}
                          className={`p-4 rounded-xl border transition-all flex flex-col justify-between ${
                            isOtherThesisOption
                              ? 'bg-light-surface/60 border-dashed border-light-outline-variant opacity-80'
                              : 'bg-light-surface border-light-outline-variant hover:border-light-primary/50'
                          }`}
                        >
                          <div>
                            {/* Quiet Unboxed Metadata Line (Zero-Pill Compliance) */}
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-light-on-surface-variant tabular-nums mb-1.5">
                              <div>
                                <span className="font-semibold text-light-primary">
                                  {course.course_status}
                                </span>
                                {course.semester && (
                                  <>
                                    <span aria-hidden="true"> · </span>
                                    <span>Sem {course.semester}</span>
                                  </>
                                )}
                                {course.course_code && (
                                  <>
                                    <span aria-hidden="true"> · </span>
                                    <span>{course.course_code}</span>
                                  </>
                                )}
                              </div>
                              {course.credits !== null && (
                                <span className="font-bold text-light-on-surface">
                                  {course.credits} SKS
                                </span>
                              )}
                            </div>

                            {/* Course Name */}
                            <h4 className="font-headline font-bold text-sm text-light-on-surface leading-snug">
                              {course.course_name}
                            </h4>

                            {/* Category & Many-to-Many Laboratory Relation Info */}
                            <p className="text-xs text-light-on-surface-variant mt-1.5">
                              {course.course_group_label}
                            </p>

                            {course.laboratories.length > 0 && (
                              <p className="font-mono text-[11px] text-light-primary mt-1">
                                Lab: {course.laboratories.join(' · ')}
                                {course.laboratories.length > 1 &&
                                  ' (Lintas Laboratorium)'}
                              </p>
                            )}

                            {course.thesis_option && (
                              <p className="font-mono text-[11px] text-light-secondary font-medium mt-1">
                                Alternatif Tugas Akhir:{' '}
                                {course.thesis_option === 'INDIVIDU'
                                  ? 'Jalur Individu (6 SKS)'
                                  : 'Jalur Proyek Kelompok (4 SKS)'}
                              </p>
                            )}
                          </div>

                          {onCreateSessionForCourse && (
                            <div className="mt-3.5 pt-2.5 border-t border-light-surface-high flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] text-light-on-surface-variant">
                                Program Studi {course.program_id}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onCreateSessionForCourse(
                                    course.course_name,
                                    course.program_id
                                  )
                                }
                                className="text-xs font-label font-semibold text-light-primary hover:underline cursor-pointer whitespace-nowrap"
                              >
                                Buat Sesi Belajar
                              </button>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
