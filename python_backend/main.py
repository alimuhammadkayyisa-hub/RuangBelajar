"""
RuangBareng Fasilkom UI — FastAPI Main Application & WebSocket Hub
Terintegrasi langsung dengan modul `python_backend.engine` dan database SQLite `ruangbareng.db`.
Mendukung eksekusi baik melalui Uvicorn/FastAPI (`uvicorn python_backend.main:app --port 8000`)
maupun Python Standard Library Microservice (`python3 -m python_backend.engine --serve --port 8000`).
"""
from __future__ import annotations

from typing import Any
from python_backend.engine import (
    init_and_seed_sqlite_db,
    verify_ui_email,
    format_student_name,
    sanitize_online_meeting_url,
    calculate_campus_spot_status,
    calculate_program_mandatory_credits,
    query_curriculum_from_sqlite,
    create_session_in_sqlite,
    join_session_in_sqlite,
    cancel_session_in_sqlite,
    generate_ics_calendar,
    get_python_engine_status,
)

try:
    from fastapi import FastAPI, HTTPException, Query, Header, Response
    from pydantic import BaseModel, Field

    app = FastAPI(
        title="RuangBareng Fasilkom UI — Python Backend API",
        description="Backend Kolaborasi Belajar Mahasiswa SI, IK, dan KA Fasilkom UI",
        version="2.0.0",
    )

    class LoginPayload(BaseModel):
        email: str
        uid: str | None = None
        nama: str | None = None

    class CreateSessionPayload(BaseModel):
        hostId: str = "user-nina"
        hostNama: str = "Mahasiswa Fasilkom UI"
        courseKode: str = "CSGE602040"
        courseNama: str = "Struktur Data & Algoritma"
        jurusan: str = Field("SI", pattern="^(SI|IK|AI)$")
        mode: str = Field("offline", pattern="^(online|offline)$")
        tanggal: str = "2026-12-06"
        jamMulai: str = "14:00"
        durasiMenit: int = Field(90, ge=30, le=480)
        kapasitasMax: int = Field(5, ge=2, le=20)
        deskripsi: str = "Belajar bersama dan diskusi soal."
        vibes: str = Field("diskusi", pattern="^(lagu|mute|diskusi)$")
        lokasi: str = "Gedung Baru Fasilkom UI"
        tagAkademik: str = "Review Materi"
        isDropIn: bool = False

    class JoinSessionPayload(BaseModel):
        userId: str
        userName: str = "Partner Belajar"

    @app.on_event("startup")
    def on_startup() -> None:
        init_and_seed_sqlite_db()

    @app.get("/py/status")
    async def api_python_status() -> dict[str, Any]:
        return get_python_engine_status()

    @app.post("/api/auth/google-ui-login")
    async def api_google_ui_login(payload: LoginPayload) -> dict[str, Any]:
        if not verify_ui_email(payload.email):
            raise HTTPException(
                status_code=403,
                detail="Hanya akun Google @ui.ac.id yang diizinkan masuk ke RuangBareng.",
            )
        nama = payload.nama or format_student_name(payload.email)
        return {
            "ok": True,
            "user": {
                "uid": payload.uid or f"ui-{payload.email}",
                "email": payload.email.lower().strip(),
                "nama": nama,
            },
        }

    @app.get("/api/curriculum")
    async def api_get_curriculum(
        program: str = Query("SI"),
        q: str = Query(""),
        status: str = Query("ALL"),
        group: str = Query("ALL"),
        lab: str = Query("ALL"),
    ) -> dict[str, Any]:
        courses = query_curriculum_from_sqlite(
            program_id=program,
            search_query=q,
            status_filter=status,
            group_filter=group,
            laboratory_filter=lab,
        )
        return {
            "programId": program.upper(),
            "creditCalculations": {
                "individu": calculate_program_mandatory_credits(program, "INDIVIDU"),
                "kelompok": calculate_program_mandatory_credits(program, "KELOMPOK"),
            },
            "courses": courses,
            "total": len(courses),
        }

    @app.post("/api/sessions", status_code=201)
    async def api_create_session(payload: CreateSessionPayload) -> dict[str, Any]:
        code, result = create_session_in_sqlite(payload.model_dump())
        if code >= 400:
            raise HTTPException(status_code=code, detail=result.get("error"))
        return result

    @app.post("/api/sessions/{session_id}/join")
    async def api_join_session(session_id: str, payload: JoinSessionPayload) -> dict[str, Any]:
        code, result = join_session_in_sqlite(session_id, payload.userId, payload.userName)
        if code >= 400:
            raise HTTPException(status_code=code, detail=result.get("error"))
        return result

    @app.delete("/api/sessions/{session_id}")
    async def api_cancel_session(
        session_id: str,
        userId: str = Query(""),
        x_ruangbareng_uid: str | None = Header(default=None),
    ) -> dict[str, Any]:
        requester = x_ruangbareng_uid or userId
        code, result = cancel_session_in_sqlite(session_id, requester)
        if code >= 400:
            raise HTTPException(status_code=code, detail=result.get("error"))
        return result

    @app.get("/api/sessions/{session_id}/ics")
    async def api_export_ics(session_id: str) -> Response:
        ics_content = generate_ics_calendar({"id": session_id})
        return Response(content=ics_content, media_type="text/calendar")

except ImportError:
    app = None
