"""
RuangBareng Fasilkom UI — Core Python 3.11 Backend & SQLite Relational Engine
Menyediakan:
1. Database Relasional SQLite (ruangbareng.db) dengan 7 tabel utama:
   - users
   - laboratories
   - courses
   - course_laboratories (Many-to-Many tanpa duplikasi entitas mata kuliah)
   - study_sessions
   - session_participants
   - notifications
2. Logika Bisnis & Algoritma Akademik Fasilkom UI dalam Bahasa Python:
   - verify_ui_email() & format_student_name()
   - sanitize_online_meeting_url()
   - calculate_campus_spot_status()
   - calculate_program_mandatory_credits()
   - query_curriculum_from_sqlite()
   - generate_ics_calendar()
3. Eksekusi RPC langsung dari gateway maupun mode HTTP Microservice (--serve).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sqlite3
import sys
import time
from datetime import datetime, timezone, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse, parse_qs

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
DEFAULT_DB_PATH = PROJECT_ROOT / "ruangbareng.db"
CURRICULUM_JSON_PATH = BASE_DIR / "curriculum_data.json"

WIB_TZ = timezone(timedelta(hours=7))

FASILKOM_CAMPUS_SPOTS = [
    {
        "id": "gedung-baru-fasilkom",
        "nama": "Gedung Baru Fasilkom UI",
        "gedung": "Kampus Fasilkom UI Depok",
        "lat": -6.370312086661003,
        "lng": 106.82706152254565,
    },
    {
        "id": "gedung-lama-fasilkom",
        "nama": "Gedung Lama Fasilkom UI",
        "gedung": "Kampus Fasilkom UI Depok",
        "lat": -6.36445435415899,
        "lng": 106.82873451735023,
    },
    {
        "id": "perpustakaan-ui",
        "nama": "Perpustakaan UI",
        "gedung": "The Crystal of Knowledge UI",
        "lat": -6.365012620895642,
        "lng": 106.82934887966377,
    },
    {
        "id": "kylau-common-space",
        "nama": "Kylau Common Space",
        "gedung": "Area Sekitar Kampus UI",
        "lat": -6.368425867319048,
        "lng": 106.81856399481192,
    },
    {
        "id": "pndar-all-day",
        "nama": "Pndar All Day",
        "gedung": "Area Sekitar Kampus UI",
        "lat": -6.367541253906704,
        "lng": 106.81891452549657,
    },
]

SPECIAL_ALLOWED_EMAILS = {
    "sophiecaprianti@gmail.com",
    "alimuhammadkayyisa@gmail.com",
}


# ============================================================================
# 1. PURE PYTHON DOMAIN & SECURITY FUNCTIONS
# ============================================================================

def verify_ui_email(email: str) -> bool:
    """
    Memvalidasi bahwa email adalah akun resmi Universitas Indonesia (@ui.ac.id
    atau subdomain *.ui.ac.id) tanpa batasan kuota user.
    """
    normalized = (email or "").strip().lower()
    if not normalized or " " in normalized:
        return False
    if normalized in SPECIAL_ALLOWED_EMAILS:
        return True
    if "@" not in normalized:
        return False
    local_part, domain_part = normalized.rsplit("@", 1)
    if not local_part or "@" in local_part:
        return False
    return domain_part == "ui.ac.id" or domain_part.endswith(".ui.ac.id")


def format_student_name(email: str) -> str:
    """
    Mengekstrak nama mahasiswa yang rapi dari alamat email @ui.ac.id.
    Contoh: 'muhammad.rizal63@ui.ac.id' -> 'Muhammad Rizal'
    """
    normalized = (email or "").strip().lower()
    if "@" not in normalized:
        return "Mahasiswa Fasilkom UI"
    local_part = normalized.split("@", 1)[0]
    cleaned = re.sub(r"\d+$", "", local_part)
    tokens = [t for t in re.split(r"[._\-]+", cleaned) if t]
    if not tokens:
        return "Mahasiswa Fasilkom UI"
    return " ".join(token.capitalize() for token in tokens)


def sanitize_online_meeting_url(raw_url: str) -> str:
    """
    Memastikan tautan sesi online hanya menggunakan protokol http:// atau https://
    untuk mencegah serangan injeksi skema URI seperti javascript: atau data:.
    """
    trimmed = (raw_url or "").strip()
    if not trimmed:
        return "https://meet.google.com"
    try:
        parsed = urlparse(trimmed)
        if parsed.scheme in ("http", "https") and parsed.netloc:
            return trimmed
    except Exception:
        pass
    return "https://meet.google.com"


def calculate_campus_spot_status(sessions: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """
    Menghitung tingkat kepadatan real-time di 5 titik belajar kampus UI Depok & sekitarnya
    berdasarkan jumlah sesi tatap muka (offline) yang sedang aktif.
    """
    active_offline = [
        s for s in sessions
        if s.get("status") == "aktif" and s.get("mode") == "offline"
    ]
    results: list[dict[str, Any]] = []

    for spot in FASILKOM_CAMPUS_SPOTS:
        spot_id = spot["id"]
        matching = []
        for s in active_offline:
            loc = str(s.get("lokasi", "")).lower()
            if spot_id == "gedung-baru-fasilkom" and ("gedung baru fasilkom" in loc or "gedung baru" in loc):
                matching.append(s)
            elif spot_id == "gedung-lama-fasilkom" and ("gedung lama fasilkom" in loc or "gedung lama" in loc):
                matching.append(s)
            elif spot_id == "perpustakaan-ui" and ("perpustakaan ui" in loc or "perpus ui" in loc or "perpustakaan" in loc):
                matching.append(s)
            elif spot_id == "kylau-common-space" and "kylau" in loc:
                matching.append(s)
            elif spot_id == "pndar-all-day" and "pndar" in loc:
                matching.append(s)

        active_session_count = len(matching)
        active_student_count = sum(int(s.get("pesertaCount", 1)) for s in matching)

        if spot_id == "perpustakaan-ui" and active_session_count <= 2:
            status_label = "Tenang"
            badge_type = "primary"
        elif active_session_count >= 3 or active_student_count >= 10:
            status_label = "Ramai"
            badge_type = "warning"
        elif active_session_count >= 2:
            status_label = "Tenang"
            badge_type = "primary"
        else:
            status_label = "Lega"
            badge_type = "success"

        results.append({
            "spotId": spot_id,
            "nama": spot["nama"],
            "gedung": spot["gedung"],
            "lat": spot["lat"],
            "lng": spot["lng"],
            "activeSessionCount": active_session_count,
            "activeStudentCount": active_student_count,
            "statusLabel": status_label,
            "badgeType": badge_type,
        })

    return results


def calculate_program_mandatory_credits(
    program_id: str,
    thesis_track: str = "INDIVIDU"
) -> dict[str, Any]:
    """
    Menghitung komposisi SKS wajib & pilihan untuk masing-masing program studi:
    - SI: MKWU (10) + MKWF (60/58) + MKWPS (46) + Pilihan (28/30) = 144 SKS
    - IK: MKWU (10) + MKWF (60/58) + MKWPS (45) + Pilihan (29/31) = 144 SKS
    - KA: 5 Rumpun Wajib Khusus (18 + 12 + 25 + 30 + 29 = 114 SKS Wajib)
    """
    prog = (program_id or "SI").upper()
    track = (thesis_track or "INDIVIDU").upper()

    if prog == "SI":
        mkwu = 10
        mkwf = 60 if track == "INDIVIDU" else 58
        mkwps = 46
        total_mandatory = mkwu + mkwf + mkwps
        pilihan = 144 - total_mandatory
        return {
            "programId": "SI",
            "thesisTrack": track,
            "mkwu": mkwu,
            "mkwf": mkwf,
            "mkwps": mkwps,
            "pilihanRequired": pilihan,
            "totalMandatoryCredits": total_mandatory,
            "totalGraduationCredits": 144,
        }

    if prog == "IK":
        mkwu = 10
        mkwf = 60 if track == "INDIVIDU" else 58
        mkwps = 45
        total_mandatory = mkwu + mkwf + mkwps
        pilihan = 144 - total_mandatory
        return {
            "programId": "IK",
            "thesisTrack": track,
            "mkwu": mkwu,
            "mkwf": mkwf,
            "mkwps": mkwps,
            "pilihanRequired": pilihan,
            "totalMandatoryCredits": total_mandatory,
            "totalGraduationCredits": 144,
        }

    # Program Studi Kecerdasan Artifisial (KA) - 5 Rumpun Khusus
    ka_clusters = {
        "MATHEMATICAL_FOUNDATIONS": 18,
        "PROGRAMMING_FOUNDATIONS": 12,
        "GENERAL_REQUIREMENTS_RESEARCH": 25,
        "AI_MODELING_ETHICS": 30,
        "DATA_SYSTEMS_SOLUTION": 29,
    }
    return {
        "programId": "KA",
        "thesisTrack": "INDIVIDU",
        "kaClusters": ka_clusters,
        "totalMandatoryCredits": sum(ka_clusters.values()),
        "totalGraduationCredits": 144,
    }


def generate_ics_calendar(session: dict[str, Any]) -> str:
    """
    Menghasilkan payload kalender standar RFC 5545 (.ics) menggunakan Python.
    """
    tanggal = str(session.get("tanggal") or datetime.now(WIB_TZ).strftime("%Y-%m-%d"))
    jam_mulai = str(session.get("jamMulai") or "13:00").replace(" WIB", "").strip()
    durasi = int(session.get("durasiMenit") or 90)

    parts = jam_mulai.split(":")
    hh = int(parts[0]) if parts and parts[0].isdigit() else 13
    mm = int(parts[1]) if len(parts) > 1 and parts[1].isdigit() else 0

    try:
        year, month, day = [int(x) for x in tanggal.split("-")]
        start_dt = datetime(year, month, day, hh, mm, 0, tzinfo=WIB_TZ)
    except Exception:
        start_dt = datetime.now(WIB_TZ)

    end_dt = start_dt + timedelta(minutes=durasi)
    compact_start = start_dt.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    compact_end = end_dt.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")

    course_nama = session.get("courseNama", "Sesi Belajar")
    course_kode = session.get("courseKode", "CSGE602040")
    deskripsi = str(session.get("deskripsi", "")).replace("\n", "\\n")
    host_nama = session.get("hostNama", "Mahasiswa Fasilkom UI")
    lokasi = session.get("lokasi", "Fasilkom UI Depok")
    session_id = session.get("id", "sesi-1")

    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//RuangBareng Fasilkom UI Python Engine//ID",
        "BEGIN:VEVENT",
        f"UID:ruangbareng-{session_id}@ui.ac.id",
        f"DTSTAMP:{compact_start}",
        f"DTSTART:{compact_start}",
        f"DTEND:{compact_end}",
        f"SUMMARY:[RuangBareng] {course_nama} ({course_kode})",
        f"DESCRIPTION:{deskripsi} (Host: {host_nama})",
        f"LOCATION:{lokasi}",
        "END:VEVENT",
        "END:VCALENDAR",
    ]
    return "\r\n".join(lines)


# ============================================================================
# 2. SQLITE RELATIONAL DATABASE ENGINE (ruangbareng.db)
# ============================================================================

def get_db_connection(db_path: Path | str = DEFAULT_DB_PATH) -> sqlite3.Connection:
    conn = sqlite3.connect(str(db_path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def init_and_seed_sqlite_db(db_path: Path | str = DEFAULT_DB_PATH) -> dict[str, int]:
    """
    Membuat skema tabel relasional SQLite dan melakukan auto-seeding
    seluruh mata kuliah Kurikulum Fasilkom UI (SI, IK, KA) beserta relasi
    Many-to-Many Laboratorium Riset.
    """
    conn = get_db_connection(db_path)
    try:
        with conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    uid TEXT PRIMARY KEY,
                    email TEXT UNIQUE NOT NULL,
                    nama TEXT NOT NULL,
                    prodi TEXT NOT NULL DEFAULT 'SI',
                    angkatan INTEGER NOT NULL DEFAULT 2023,
                    mode_terakhir TEXT NOT NULL DEFAULT 'offline',
                    streak_hari INTEGER NOT NULL DEFAULT 0,
                    total_jam_belajar REAL NOT NULL DEFAULT 0.0,
                    helpful_count INTEGER NOT NULL DEFAULT 0,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS laboratories (
                    code TEXT NOT NULL,
                    program_id TEXT NOT NULL,
                    name TEXT NOT NULL,
                    PRIMARY KEY (code, program_id)
                );

                CREATE TABLE IF NOT EXISTS courses (
                    course_id TEXT PRIMARY KEY,
                    program_id TEXT NOT NULL,
                    program_name TEXT NOT NULL,
                    course_code TEXT,
                    course_name TEXT NOT NULL,
                    credits INTEGER,
                    course_status TEXT NOT NULL,
                    course_group TEXT NOT NULL,
                    course_group_label TEXT NOT NULL,
                    semester INTEGER,
                    thesis_option TEXT,
                    source_reference TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS course_laboratories (
                    course_id TEXT NOT NULL,
                    laboratory_code TEXT NOT NULL,
                    PRIMARY KEY (course_id, laboratory_code),
                    FOREIGN KEY (course_id) REFERENCES courses(course_id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS study_sessions (
                    id TEXT PRIMARY KEY,
                    host_id TEXT NOT NULL,
                    host_nama TEXT NOT NULL,
                    course_kode TEXT NOT NULL,
                    course_nama TEXT NOT NULL,
                    jurusan TEXT NOT NULL,
                    mode TEXT NOT NULL,
                    tanggal TEXT NOT NULL,
                    jam_mulai TEXT NOT NULL,
                    durasi_menit INTEGER NOT NULL,
                    kapasitas_max INTEGER NOT NULL,
                    peserta_count INTEGER NOT NULL DEFAULT 1,
                    peserta_ids_json TEXT NOT NULL DEFAULT '[]',
                    deskripsi TEXT NOT NULL,
                    vibes TEXT NOT NULL,
                    lokasi TEXT NOT NULL,
                    lokasi_lat REAL,
                    lokasi_lng REAL,
                    lokasi_maps_url TEXT,
                    tag_akademik TEXT NOT NULL,
                    is_drop_in INTEGER NOT NULL DEFAULT 0,
                    status TEXT NOT NULL DEFAULT 'aktif',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS session_participants (
                    session_id TEXT NOT NULL,
                    user_id TEXT NOT NULL,
                    user_name TEXT NOT NULL,
                    joined_at TEXT NOT NULL,
                    PRIMARY KEY (session_id, user_id),
                    FOREIGN KEY (session_id) REFERENCES study_sessions(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS notifications (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    message TEXT NOT NULL,
                    notification_type TEXT NOT NULL,
                    related_session_id TEXT,
                    is_read INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL
                );
                """
            )

            existing_course_count = conn.execute("SELECT COUNT(*) FROM courses").fetchone()[0]
            if existing_course_count == 0 and CURRICULUM_JSON_PATH.exists():
                raw_data = json.loads(CURRICULUM_JSON_PATH.read_text(encoding="utf-8"))
                labs_by_prog = raw_data.get("laboratories", {})
                for prog_id, lab_list in labs_by_prog.items():
                    for lab in lab_list:
                        conn.execute(
                            """
                            INSERT OR IGNORE INTO laboratories (code, program_id, name)
                            VALUES (?, ?, ?)
                            """,
                            (lab["code"], lab["program_id"], lab["name"]),
                        )

                for c in raw_data.get("courses", []):
                    conn.execute(
                        """
                        INSERT OR REPLACE INTO courses (
                            course_id, program_id, program_name, course_code,
                            course_name, credits, course_status, course_group,
                            course_group_label, semester, thesis_option, source_reference
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            c["course_id"],
                            c["program_id"],
                            c["program_name"],
                            c.get("course_code"),
                            c["course_name"],
                            c.get("credits"),
                            c["course_status"],
                            c["course_group"],
                            c["course_group_label"],
                            c.get("semester"),
                            c.get("thesis_option"),
                            c.get("source_reference", "Kurikulum Resmi Fasilkom UI"),
                        ),
                    )
                    for lab_code in c.get("laboratories", []):
                        conn.execute(
                            """
                            INSERT OR IGNORE INTO course_laboratories (course_id, laboratory_code)
                            VALUES (?, ?)
                            """,
                            (c["course_id"], lab_code),
                        )

            courses_total = conn.execute("SELECT COUNT(*) FROM courses").fetchone()[0]
            labs_total = conn.execute("SELECT COUNT(*) FROM laboratories").fetchone()[0]
            links_total = conn.execute("SELECT COUNT(*) FROM course_laboratories").fetchone()[0]
            sessions_total = conn.execute("SELECT COUNT(*) FROM study_sessions").fetchone()[0]
            users_total = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]

            return {
                "courses": courses_total,
                "laboratories": labs_total,
                "course_laboratory_links": links_total,
                "sessions": sessions_total,
                "users": users_total,
            }
    finally:
        conn.close()


def query_curriculum_from_sqlite(
    program_id: str = "SI",
    search_query: str = "",
    status_filter: str = "ALL",
    group_filter: str = "ALL",
    laboratory_filter: str = "ALL",
    db_path: Path | str = DEFAULT_DB_PATH,
) -> list[dict[str, Any]]:
    """
    Menjalankan query SQL relasional dengan JOIN pada tabel courses dan
    course_laboratories di SQLite.
    """
    init_and_seed_sqlite_db(db_path)
    conn = get_db_connection(db_path)
    try:
        prog = (program_id or "SI").upper()
        if prog not in ("SI", "IK", "KA"):
            prog = "SI"

        sql = """
            SELECT
                c.course_id,
                c.program_id,
                c.program_name,
                c.course_code,
                c.course_name,
                c.credits,
                c.course_status,
                c.course_group,
                c.course_group_label,
                c.semester,
                c.thesis_option,
                c.source_reference,
                GROUP_CONCAT(cl.laboratory_code) AS lab_codes
            FROM courses c
            LEFT JOIN course_laboratories cl ON c.course_id = cl.course_id
            WHERE c.program_id = ?
        """
        params: list[Any] = [prog]

        if status_filter and status_filter != "ALL":
            sql += " AND c.course_status = ?"
            params.append(status_filter)

        if group_filter and group_filter != "ALL":
            sql += " AND c.course_group = ?"
            params.append(group_filter)

        if search_query and search_query.strip():
            q = f"%{search_query.strip().lower()}%"
            sql += " AND (LOWER(c.course_name) LIKE ? OR LOWER(COALESCE(c.course_code, '')) LIKE ? OR LOWER(c.course_group_label) LIKE ?)"
            params.extend([q, q, q])

        sql += " GROUP BY c.course_id ORDER BY c.rowid ASC"
        rows = conn.execute(sql, params).fetchall()

        results: list[dict[str, Any]] = []
        for r in rows:
            labs = [x for x in (r["lab_codes"] or "").split(",") if x]
            if laboratory_filter and laboratory_filter != "ALL":
                if laboratory_filter not in labs:
                    continue
            results.append({
                "course_id": r["course_id"],
                "program_id": r["program_id"],
                "program_name": r["program_name"],
                "course_code": r["course_code"],
                "course_name": r["course_name"],
                "credits": r["credits"],
                "course_status": r["course_status"],
                "course_group": r["course_group"],
                "course_group_label": r["course_group_label"],
                "laboratories": labs,
                "semester": r["semester"],
                "thesis_option": r["thesis_option"],
                "source_reference": r["source_reference"],
            })
        return results
    finally:
        conn.close()


def _row_to_session_dict(row: sqlite3.Row) -> dict[str, Any]:
    peserta_ids = json.loads(row["peserta_ids_json"] or "[]")
    item: dict[str, Any] = {
        "id": row["id"],
        "hostId": row["host_id"],
        "hostNama": row["host_nama"],
        "courseKode": row["course_kode"],
        "courseNama": row["course_nama"],
        "jurusan": row["jurusan"],
        "mode": row["mode"],
        "tanggal": row["tanggal"],
        "jamMulai": row["jam_mulai"],
        "durasiMenit": int(row["durasi_menit"]),
        "kapasitasMax": int(row["kapasitas_max"]),
        "pesertaCount": int(row["peserta_count"]),
        "pesertaIds": peserta_ids,
        "deskripsi": row["deskripsi"],
        "vibes": row["vibes"],
        "lokasi": row["lokasi"],
        "tagAkademik": row["tag_akademik"],
        "isDropIn": bool(row["is_drop_in"]),
        "status": row["status"],
    }
    if row["lokasi_lat"] is not None:
        item["lokasiLat"] = float(row["lokasi_lat"])
    if row["lokasi_lng"] is not None:
        item["lokasiLng"] = float(row["lokasi_lng"])
    if row["lokasi_maps_url"] is not None:
        item["lokasiMapsUrl"] = str(row["lokasi_maps_url"])
    return item


def push_sqlite_notification(
    conn: sqlite3.Connection,
    title: str,
    message: str,
    notification_type: str,
    related_session_id: str | None = None,
) -> None:
    notif_id = f"notif-{int(time.time() * 1000)}-{os.urandom(2).hex()}"
    created_at = datetime.now(WIB_TZ).strftime("%H:%M") + " WIB"
    conn.execute(
        """
        INSERT INTO notifications (id, title, message, notification_type, related_session_id, is_read, created_at)
        VALUES (?, ?, ?, ?, ?, 0, ?)
        """,
        (notif_id, title, message, notification_type, related_session_id, created_at),
    )


def get_sqlite_notifications(
    conn: sqlite3.Connection,
    limit: int = 100
) -> list[dict[str, Any]]:
    rows = conn.execute(
        """
        SELECT id, title, message, notification_type, related_session_id, is_read, created_at
        FROM notifications
        ORDER BY rowid DESC
        LIMIT ?
        """,
        (limit,),
    ).fetchall()
    return [
        {
            "id": r["id"],
            "title": r["title"],
            "message": r["message"],
            "notificationType": r["notification_type"],
            "relatedSessionId": r["related_session_id"],
            "isRead": bool(r["is_read"]),
            "createdAt": r["created_at"],
        }
        for r in rows
    ]


def record_login_in_sqlite(
    payload: dict[str, Any],
    db_path: Path | str = DEFAULT_DB_PATH
) -> tuple[int, dict[str, Any]]:
    init_and_seed_sqlite_db(db_path)
    raw_email = str(payload.get("email") or "").strip().lower()
    if not verify_ui_email(raw_email):
        return 403, {"error": "Hanya akun Google @ui.ac.id yang diizinkan masuk ke RuangBareng."}

    uid = str(payload.get("uid") or "").strip() or f"ui-{re.sub(r'[^a-z0-9]', '-', raw_email)[:96]}"
    nama = str(payload.get("nama") or "").strip() or format_student_name(raw_email)
    now_iso = datetime.now(WIB_TZ).isoformat()

    conn = get_db_connection(db_path)
    try:
        with conn:
            conn.execute(
                """
                INSERT INTO users (uid, email, nama, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(email) DO UPDATE SET
                    nama = excluded.nama,
                    updated_at = excluded.updated_at
                """,
                (uid, raw_email, nama, now_iso),
            )
            push_sqlite_notification(
                conn,
                "Login Google @ui.ac.id Berhasil",
                f"{nama} ({raw_email}) telah masuk ke RuangBareng Fasilkom UI.",
                "profile",
            )
            notifs = get_sqlite_notifications(conn)
        return 200, {
            "ok": True,
            "engine": "python3-sqlite",
            "user": {"uid": uid, "email": raw_email, "nama": nama},
            "notifications": notifs,
        }
    finally:
        conn.close()


def create_session_in_sqlite(
    payload: dict[str, Any],
    db_path: Path | str = DEFAULT_DB_PATH
) -> tuple[int, dict[str, Any]]:
    """
    Validasi dan simpan sesi belajar baru ke dalam tabel study_sessions di SQLite.
    """
    init_and_seed_sqlite_db(db_path)
    durasi = int(payload.get("durasiMenit") or 60)
    kapasitas = int(payload.get("kapasitasMax") or 5)
    if durasi < 30:
        return 400, {"error": "Durasi sesi minimal 30 menit."}
    if kapasitas < 2 or kapasitas > 20:
        return 400, {"error": "Kapasitas sesi harus antara 2 sampai 20 orang."}

    session_id = str(payload.get("id") or f"sesi-{int(time.time() * 1000)}")
    host_id = str(payload.get("hostId") or "anonymous-host").strip()[:128]
    host_nama = str(payload.get("hostNama") or "Mahasiswa Fasilkom UI").strip()[:100]
    course_kode = str(payload.get("courseKode") or "CSGE602040").strip()[:32]
    course_nama = str(payload.get("courseNama") or "Struktur Data & Algoritma").strip()[:150]
    jurusan = payload.get("jurusan") if payload.get("jurusan") in ("SI", "IK", "AI") else "SI"
    mode = "online" if payload.get("mode") == "online" else "offline"
    tanggal = str(payload.get("tanggal") or datetime.now(WIB_TZ).strftime("%Y-%m-%d")).strip()[:10]
    jam_mulai = str(payload.get("jamMulai") or "14:00").strip()[:10]
    deskripsi = str(payload.get("deskripsi") or "Belajar bersama dan diskusi soal.").strip()[:500]
    vibes = payload.get("vibes") if payload.get("vibes") in ("lagu", "mute", "diskusi") else "diskusi"
    raw_lokasi = str(payload.get("lokasi") or "Gedung Baru Fasilkom UI").strip()[:200]
    safe_lokasi = sanitize_online_meeting_url(raw_lokasi) if mode == "online" else (raw_lokasi or "Gedung Baru Fasilkom UI")
    lokasi_lat = payload.get("lokasiLat") if isinstance(payload.get("lokasiLat"), (int, float)) else None
    lokasi_lng = payload.get("lokasiLng") if isinstance(payload.get("lokasiLng"), (int, float)) else None
    lokasi_maps_url = str(payload.get("lokasiMapsUrl")) if isinstance(payload.get("lokasiMapsUrl"), str) else None
    tag_akademik = str(payload.get("tagAkademik") or "Review Materi")
    is_drop_in = 1 if payload.get("isDropIn") else 0
    peserta_ids_json = json.dumps([host_id])
    now_iso = datetime.now(WIB_TZ).isoformat()

    conn = get_db_connection(db_path)
    try:
        with conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO study_sessions (
                    id, host_id, host_nama, course_kode, course_nama, jurusan,
                    mode, tanggal, jam_mulai, durasi_menit, kapasitas_max,
                    peserta_count, peserta_ids_json, deskripsi, vibes, lokasi,
                    lokasi_lat, lokasi_lng, lokasi_maps_url, tag_akademik,
                    is_drop_in, status, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'aktif', ?)
                """,
                (
                    session_id, host_id, host_nama, course_kode, course_nama, jurusan,
                    mode, tanggal, jam_mulai, durasi, kapasitas,
                    peserta_ids_json, deskripsi, vibes, safe_lokasi,
                    lokasi_lat, lokasi_lng, lokasi_maps_url, tag_akademik,
                    is_drop_in, now_iso,
                ),
            )
            conn.execute(
                """
                INSERT OR IGNORE INTO session_participants (session_id, user_id, user_name, joined_at)
                VALUES (?, ?, ?, ?)
                """,
                (session_id, host_id, host_nama, now_iso),
            )
            push_sqlite_notification(
                conn,
                f"Sesi Baru: {course_nama}",
                f"{host_nama} membuka sesi {tag_akademik} ({safe_lokasi if mode == 'offline' else 'Online'}).",
                "session",
                session_id,
            )
            row = conn.execute("SELECT * FROM study_sessions WHERE id = ?", (session_id,)).fetchone()
            notifs = get_sqlite_notifications(conn)
            return 201, {
                "ok": True,
                "engine": "python3-sqlite",
                "session": _row_to_session_dict(row),
                "notifications": notifs,
            }
    finally:
        conn.close()


def join_session_in_sqlite(
    session_id: str,
    user_id: str,
    user_name: str,
    db_path: Path | str = DEFAULT_DB_PATH
) -> tuple[int, dict[str, Any]]:
    """
    Transaksi atomik penambahan peserta sesi di SQLite dengan deduplikasi user_id
    dan pengecekan batas kapasitas.
    """
    init_and_seed_sqlite_db(db_path)
    conn = get_db_connection(db_path)
    try:
        with conn:
            row = conn.execute(
                "SELECT * FROM study_sessions WHERE id = ? AND status = 'aktif'",
                (session_id,),
            ).fetchone()
            if not row:
                return 404, {"error": "Sesi tidak ditemukan atau sudah tidak aktif."}

            peserta_ids: list[str] = json.loads(row["peserta_ids_json"] or "[]")
            clean_uid = (user_id or "").strip()
            clean_name = (user_name or "Partner Belajar").strip()

            if clean_uid and clean_uid in peserta_ids:
                return 200, {
                    "ok": True,
                    "alreadyJoined": True,
                    "session": _row_to_session_dict(row),
                }

            current_count = int(row["peserta_count"])
            max_cap = int(row["kapasitas_max"])
            if current_count >= max_cap:
                return 400, {"error": "Kapasitas sesi sudah penuh."}

            new_count = current_count + 1
            if clean_uid:
                peserta_ids.append(clean_uid)

            conn.execute(
                """
                UPDATE study_sessions
                SET peserta_count = ?, peserta_ids_json = ?
                WHERE id = ?
                """,
                (new_count, json.dumps(peserta_ids), session_id),
            )
            if clean_uid:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO session_participants (session_id, user_id, user_name, joined_at)
                    VALUES (?, ?, ?, ?)
                    """,
                    (session_id, clean_uid, clean_name, datetime.now(WIB_TZ).isoformat()),
                )

            push_sqlite_notification(
                conn,
                "Partner Baru Bergabung",
                f"{clean_name} bergabung ke sesi {row['course_nama']} ({new_count}/{max_cap} slot).",
                "join",
                session_id,
            )
            updated_row = conn.execute("SELECT * FROM study_sessions WHERE id = ?", (session_id,)).fetchone()
            return 200, {
                "ok": True,
                "session": _row_to_session_dict(updated_row),
                "notifications": get_sqlite_notifications(conn),
            }
    finally:
        conn.close()


def cancel_session_in_sqlite(
    session_id: str,
    requester_id: str,
    db_path: Path | str = DEFAULT_DB_PATH
) -> tuple[int, dict[str, Any]]:
    """
    Soft-delete / pembatalan sesi di SQLite dengan verifikasi kepemilikan host_id.
    """
    init_and_seed_sqlite_db(db_path)
    conn = get_db_connection(db_path)
    try:
        with conn:
            row = conn.execute("SELECT * FROM study_sessions WHERE id = ?", (session_id,)).fetchone()
            if not row:
                return 404, {"error": "Sesi tidak ditemukan."}

            clean_req = (requester_id or "").strip()
            if not clean_req or clean_req != row["host_id"]:
                return 403, {
                    "error": "Hanya host pembuat sesi yang memiliki izin untuk membatalkan sesi ini."
                }

            conn.execute(
                "UPDATE study_sessions SET status = 'dibatalkan' WHERE id = ?",
                (session_id,),
            )
            push_sqlite_notification(
                conn,
                f"Sesi Dibatalkan: {row['course_nama']}",
                f"Sesi {row['course_kode']} telah diubah statusnya menjadi dibatalkan.",
                "cancel",
                session_id,
            )
            return 200, {
                "ok": True,
                "notifications": get_sqlite_notifications(conn),
            }
    finally:
        conn.close()


def get_python_engine_status(db_path: Path | str = DEFAULT_DB_PATH) -> dict[str, Any]:
    """
    Mengembalikan statistik real-time dari proses Python 3 dan database SQLite ruangbareng.db.
    """
    init_and_seed_sqlite_db(db_path)
    conn = get_db_connection(db_path)
    try:
        courses_by_prog = {}
        for prog in ("SI", "IK", "KA"):
            cnt = conn.execute(
                "SELECT COUNT(*) FROM courses WHERE program_id = ?", (prog,)
            ).fetchone()[0]
            courses_by_prog[prog] = cnt

        total_courses = conn.execute("SELECT COUNT(*) FROM courses").fetchone()[0]
        total_labs = conn.execute("SELECT COUNT(*) FROM laboratories").fetchone()[0]
        total_links = conn.execute("SELECT COUNT(*) FROM course_laboratories").fetchone()[0]
        active_sessions = conn.execute(
            "SELECT COUNT(*) FROM study_sessions WHERE status = 'aktif'"
        ).fetchone()[0]
        registered_users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]

        py_ver = sys.version.split()[0]
        sq_ver = sqlite3.sqlite_version
        return {
            "status": "active",
            "engine": f"Python {py_ver} + SQLite {sq_ver} Relational Engine",
            "pythonVersion": py_ver,
            "sqliteVersion": sq_ver,
            "databasePath": "ruangbareng.db",
            "runtime": f"Python {py_ver}",
            "databaseEngine": f"SQLite {sq_ver} (WAL Mode, Relational Foreign Keys ON)",
            "databaseFile": "ruangbareng.db",
            "tables": [
                "users",
                "laboratories",
                "courses",
                "course_laboratories",
                "study_sessions",
                "session_participants",
                "notifications",
            ],
            "stats": {
                "totalCourses": total_courses,
                "coursesByProgram": courses_by_prog,
                "totalLaboratories": total_labs,
                "courseLaboratoryM2MLinks": total_links,
                "activeSessionsInSqlite": active_sessions,
                "registeredUsersInSqlite": registered_users,
            },
            "statistics": {
                "totalCurriculumCourses": total_courses,
                "coursesByProgram": courses_by_prog,
                "totalCourseLabRelations": total_links,
                "registeredUsersCount": registered_users,
                "activeStudySessionsCount": active_sessions,
            },
            "modules": [
                "python_backend/engine.py (Core Python 3.11 Backend & SQLite Relational Engine)",
                "python_backend/main.py (FastAPI + WebSocket Hub Application)",
                "python_backend/models.py (SQLAlchemy 2.0 ORM Relational Schema)",
                "python_backend/seed_courses.py (Auto-Seeder 173 Mata Kuliah SI, IK, KA & 13 Lab Prodi)",
                "python_backend/test_backend.py (Python Unittest Suite)",
            ],
            "architectureFiles": [
                "/python_backend/engine.py",
                "/python_backend/models.py",
                "/python_backend/seed_courses.py",
                "/python_backend/main.py",
                "/python_backend/test_backend.py",
            ],
            "timestamp": datetime.now(WIB_TZ).isoformat(),
        }
    finally:
        conn.close()


# ============================================================================
# 3. CLI RPC & STANDALONE HTTP SERVER ENTRYPOINT
# ============================================================================

class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True


class RuangBarengPythonHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args: Any) -> None:
        pass

    def _send_json(self, status_code: int, data: dict[str, Any]) -> None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Powered-By", f"Python/{sys.version.split()[0]}-SQLite/{sqlite3.sqlite_version}")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/py/status":
            self._send_json(200, get_python_engine_status())
            return
        if parsed.path == "/py/curriculum":
            qs = parse_qs(parsed.query)
            prog = (qs.get("program", ["SI"])[0] or "SI").upper()
            courses = query_curriculum_from_sqlite(program_id=prog)
            self._send_json(200, {
                "ok": True,
                "engine": "python3-sqlite",
                "programId": prog,
                "courses": courses,
                "count": len(courses),
                "totalCount": len(courses),
            })
            return
        self._send_json(404, {"error": "Endpoint Python tidak ditemukan."})


def run_python_server(host: str = "127.0.0.1", port: int = 8000) -> None:
    stats = init_and_seed_sqlite_db()
    server = ReusableThreadingHTTPServer((host, port), RuangBarengPythonHandler)
    print(
        f"[Python 3 Backend] Running on http://{host}:{port} | "
        f"SQLite ruangbareng.db seeded: {stats['courses']} courses",
        flush=True,
    )
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="RuangBareng Fasilkom UI Python 3 Backend Engine")
    parser.add_argument(
        "--action",
        default="status",
        choices=["status", "curriculum", "login", "create_session", "join_session", "cancel_session", "generate_ics", "seed"],
    )
    parser.add_argument("--payload", default="{}")
    parser.add_argument("--serve", action="store_true")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()

    if args.serve:
        run_python_server(args.host, args.port)
        sys.exit(0)

    payload_obj = json.loads(args.payload or "{}")
    if args.action == "seed":
        print(json.dumps(init_and_seed_sqlite_db()))
    elif args.action == "status":
        print(json.dumps(get_python_engine_status()))
    elif args.action == "curriculum":
        prog = str(payload_obj.get("program", "SI")).upper()
        courses = query_curriculum_from_sqlite(
            program_id=prog,
            search_query=str(payload_obj.get("q", "")),
            status_filter=str(payload_obj.get("status", "ALL")),
            group_filter=str(payload_obj.get("group", "ALL")),
            laboratory_filter=str(payload_obj.get("lab", "ALL")),
        )
        print(json.dumps({
            "ok": True,
            "engine": "python3-sqlite",
            "programId": prog,
            "creditCalculations": {
                "individu": calculate_program_mandatory_credits(prog, "INDIVIDU"),
                "kelompok": calculate_program_mandatory_credits(prog, "KELOMPOK"),
            },
            "courses": courses,
            "count": len(courses),
            "totalCount": len(courses),
        }))
    elif args.action == "login":
        _, res = record_login_in_sqlite(payload_obj)
        print(json.dumps(res))
    elif args.action == "create_session":
        _, res = create_session_in_sqlite(payload_obj)
        print(json.dumps(res))
    elif args.action == "join_session":
        _, res = join_session_in_sqlite(
            str(payload_obj.get("sessionId", "")),
            str(payload_obj.get("userId", "")),
            str(payload_obj.get("userName", "Partner Belajar")),
        )
        print(json.dumps(res))
    elif args.action == "cancel_session":
        _, res = cancel_session_in_sqlite(
            str(payload_obj.get("sessionId", "")),
            str(payload_obj.get("userId", "")),
        )
        print(json.dumps(res))
    elif args.action == "generate_ics":
        print(json.dumps({
            "ok": True,
            "engine": "python3-rfc5545",
            "ics": generate_ics_calendar(payload_obj),
        }))
