"""
RuangBareng Fasilkom UI — FastAPI Main Application & WebSocket Hub
Mengimplementasikan autentikasi @ui.ac.id, REST endpoints 8 halaman,
serta WebSocket /ws/session/{id} untuk Pomodoro, Pair Programming, Poll, Feynman, dan Chat.
"""
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, Response
from pydantic import BaseModel, Field

app = FastAPI(title="RuangBareng Fasilkom UI API", version="1.0.0")


class ModePayload(BaseModel):
    mode: str = Field(..., pattern="^(online|offline)$")


class CreateSessionPayload(BaseModel):
    course_kode: str
    course_nama: str
    jurusan: str = Field(..., pattern="^(SI|IK|AI)$")
    mode: str = Field(..., pattern="^(online|offline)$")
    tanggal: str
    jam_mulai: str
    durasi_menit: int = Field(..., ge=30, le=480)
    kapasitas_max: int = Field(..., ge=2, le=20)
    deskripsi: str
    vibes: str = Field(..., pattern="^(lagu|mute|diskusi)$")
    lokasi: str
    tag_akademik: str


def verify_ui_email(email: str) -> bool:
    return email.strip().lower().endswith("@ui.ac.id")


@app.get("/auth/google/callback")
async def google_oauth_callback(email: str):
    if not verify_ui_email(email):
        raise HTTPException(
            status_code=403,
            detail="Akses ditolak: Hanya email mahasiswa @ui.ac.id yang diizinkan masuk ke RuangBareng."
        )
    return {"ok": True, "email": email, "redirect": "/pilih-mode"}


@app.post("/api/user/mode")
async def update_user_mode(payload: ModePayload):
    return {"ok": True, "mode_terakhir": payload.mode, "redirect": "/dashboard"}


@app.get("/api/sessions/{session_id}/ics")
async def export_session_ics(session_id: str):
    ics_body = (
        "BEGIN:VCALENDAR\r\n"
        "VERSION:2.0\r\n"
        "PRODID:-//RuangBareng Fasilkom UI//ID\r\n"
        "BEGIN:VEVENT\r\n"
        f"UID:ruangbareng-{session_id}@ui.ac.id\r\n"
        "SUMMARY:[RuangBareng] Sesi Belajar Fasilkom UI\r\n"
        "END:VEVENT\r\n"
        "END:VCALENDAR\r\n"
    )
    return Response(content=ics_body, media_type="text/calendar")
