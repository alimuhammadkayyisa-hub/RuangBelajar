"""
RuangBareng Fasilkom UI — SQLAlchemy 2.0 Relational Models
Mencakup 10 model inti: User, Course, StudySession, SessionParticipant,
SessionGoal, ConceptPoll, PollVote, FeynmanQueue, ChatMessage, FavoritePartner, StudyLog.
"""
from datetime import datetime, date
from sqlalchemy import (
    Column, Integer, String, Boolean, Float, DateTime, Date, ForeignKey, Text, UniqueConstraint
)
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(120), unique=True, nullable=False, index=True)  # wajib @ui.ac.id
    nama = Column(String(100), nullable=False)
    prodi = Column(String(10), nullable=False, default="SI")  # SI / IK / AI
    angkatan = Column(Integer, nullable=False, default=2023)
    avatar_url = Column(String(255), nullable=True)
    mode_terakhir = Column(String(16), nullable=False, default="offline")  # online / offline
    streak_hari = Column(Integer, nullable=False, default=5)
    total_jam_belajar = Column(Float, nullable=False, default=18.5)
    helpful_count = Column(Integer, nullable=False, default=14)
    created_at = Column(DateTime, default=datetime.utcnow)


class Laboratory(Base):
    __tablename__ = "laboratories"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(24), nullable=False, index=True)  # E-GOV, IM, IR, CSL, DL2, CCSC, MLCV, RSE, IRNLP, IROS
    name = Column(String(120), nullable=False)
    program_id = Column(String(10), nullable=False, index=True)  # SI / IK


class CourseLaboratory(Base):
    """Tabel relasi Many-to-Many antara Course dan Laboratory (tanpa duplikasi entitas mata kuliah)."""
    __tablename__ = "course_laboratories"
    __table_args__ = (UniqueConstraint("course_id", "laboratory_code", name="uq_course_lab"),)

    id = Column(Integer, primary_key=True, index=True)
    course_id = Column(String(48), ForeignKey("courses.course_id"), nullable=False, index=True)
    laboratory_code = Column(String(24), nullable=False, index=True)


class Course(Base):
    __tablename__ = "courses"

    id = Column(Integer, primary_key=True, index=True)
    course_id = Column(String(48), unique=True, nullable=False, index=True)
    program_id = Column(String(10), nullable=False, index=True)  # SI / IK / KA
    program_name = Column(String(64), nullable=False)
    curriculum_year = Column(Integer, nullable=False, default=2024)
    course_code = Column(String(24), nullable=True, index=True)
    course_name = Column(String(160), nullable=False)
    credits = Column(Integer, nullable=True)
    course_status = Column(String(16), nullable=False)  # Wajib / Pilihan
    course_group = Column(String(48), nullable=False, index=True)  # MKWU, MKWF, MKWPS, PILIHAN_LAB, atau 5 rumpun KA
    semester = Column(Integer, nullable=True)
    thesis_option = Column(String(16), nullable=True)  # INDIVIDU / KELOMPOK / null
    source_reference = Column(String(255), nullable=False)


class StudySession(Base):
    __tablename__ = "study_sessions"

    id = Column(Integer, primary_key=True, index=True)
    host_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    course_id = Column(Integer, ForeignKey("courses.id"), nullable=False)
    mode = Column(String(16), nullable=False)  # online / offline
    waktu_mulai = Column(DateTime, nullable=False)
    durasi_menit = Column(Integer, nullable=False, default=90)  # min 30
    kapasitas_max = Column(Integer, nullable=False, default=6)
    deskripsi = Column(Text, nullable=False)
    vibes = Column(String(20), nullable=False, default="diskusi")  # lagu / mute / diskusi
    lokasi = Column(String(200), nullable=False)
    tag_akademik = Column(String(40), nullable=False, default="Persiapan Quiz")
    is_drop_in = Column(Boolean, nullable=False, default=False)
    status = Column(String(20), nullable=False, default="aktif")  # aktif / selesai / dibatalkan

    host = relationship("User")
    course = relationship("Course")


class SessionParticipant(Base):
    __tablename__ = "session_participants"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("study_sessions.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    role_pair = Column(String(20), nullable=True)  # driver / navigator / null
    joined_at = Column(DateTime, default=datetime.utcnow)


class SessionGoal(Base):
    __tablename__ = "session_goals"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("study_sessions.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    teks_target = Column(String(250), nullable=False)
    is_done = Column(Boolean, nullable=False, default=False)


class ConceptPoll(Base):
    __tablename__ = "concept_polls"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("study_sessions.id"), nullable=False)
    pertanyaan = Column(Text, nullable=False)
    opsi_json = Column(Text, nullable=False)
    jawaban_benar = Column(Integer, nullable=False, default=1)


class PollVote(Base):
    __tablename__ = "poll_votes"

    id = Column(Integer, primary_key=True, index=True)
    poll_id = Column(Integer, ForeignKey("concept_polls.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    opsi_dipilih = Column(Integer, nullable=False)


class FeynmanQueue(Base):
    __tablename__ = "feynman_queues"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("study_sessions.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    topik = Column(String(200), nullable=False)
    status = Column(String(20), nullable=False, default="menunggu")  # menunggu / menjelaskan / selesai


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("study_sessions.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    pesan = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class FavoritePartner(Base):
    __tablename__ = "favorite_partners"
    __table_args__ = (UniqueConstraint("user_id", "partner_id", name="uq_user_partner"),)

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    partner_id = Column(Integer, ForeignKey("users.id"), nullable=False)


class StudyLog(Base):
    __tablename__ = "study_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    course_id = Column(Integer, ForeignKey("courses.id"), nullable=False)
    tanggal = Column(Date, default=date.today, nullable=False)
    menit_fokus = Column(Integer, nullable=False, default=60)
