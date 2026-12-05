"""
Seed script untuk seluruh mata kuliah wajib & pilihan Fasilkom UI (SI, IK, AI).
Jalankan dengan: python -m python_backend.seed_courses
"""
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from .models import Base, Course

COURSES_DATA = [
    # Sistem Informasi (SI)
    ("CSGE601020", "Dasar-Dasar Pemrograman 1", "SI"),
    ("CSGE601021", "Dasar-Dasar Pemrograman 2", "SI"),
    ("CSGE601010", "Matematika Diskret 1", "SI"),
    ("CSGE601011", "Matematika Diskret 2", "SI"),
    ("CSGE601012", "Kalkulus 1", "SI"),
    ("CSGE601015", "Aljabar Linier", "SI"),
    ("CSIE601030", "Prinsip-Prinsip Sistem Informasi", "SI"),
    ("CSGE602040", "Struktur Data & Algoritma", "SI"),
    ("CSGE602022", "Pemrograman Berbasis Platform", "SI"),
    ("CSGE602070", "Basis Data", "SI"),
    ("CSIE602050", "Analisis & Perancangan Sistem Informasi", "SI"),
    ("CSIE602060", "Manajemen Proyek TI", "SI"),
    ("CSGE602013", "Statistika & Probabilitas", "SI"),
    ("CSIE602080", "Administrasi Bisnis", "SI"),
    ("CSIE603051", "Rekayasa Perangkat Lunak", "SI"),
    ("CSIE603071", "Arsitektur & Pemrograman Aplikasi Perusahaan", "SI"),
    ("CSIE603081", "Tata Kelola TI", "SI"),
    ("CSGE602090", "Sistem Interaksi", "SI"),
    ("CSIE603090", "Keamanan Informasi", "SI"),
    ("CSIE603032", "E-Business & E-Commerce", "SI"),
    ("CSIE604072", "Business Intelligence & Data Warehousing", "SI"),
    ("CSIE604082", "Enterprise Resource Planning (ERP)", "SI"),
    ("CSIE604085", "Audit Sistem Informasi", "SI"),
    ("CSIE604091", "UI/UX Design & Research", "SI"),
    ("CSIE604095", "Manajemen Layanan TI (ITSM)", "SI"),
    ("CSIE604098", "Knowledge Management", "SI"),
    ("CSIE604099", "Digital Marketing & Analytics", "SI"),
    # Ilmu Komputer (IK)
    ("CSGE601020", "Dasar-Dasar Pemrograman 1", "IK"),
    ("CSGE601021", "Dasar-Dasar Pemrograman 2", "IK"),
    ("CSGE601010", "Matematika Diskret 1", "IK"),
    ("CSGE601011", "Matematika Diskret 2", "IK"),
    ("CSGE601012", "Kalkulus 1", "IK"),
    ("CSCM601013", "Kalkulus 2", "IK"),
    ("CSGE601015", "Aljabar Linier", "IK"),
    ("CSCM601150", "Pengantar Organisasi Komputer", "IK"),
    ("CSGE602040", "Struktur Data & Algoritma", "IK"),
    ("CSCM602041", "Desain & Analisis Algoritma", "IK"),
    ("CSGE602055", "Sistem Operasi", "IK"),
    ("CSCM602065", "Jaringan Komputer", "IK"),
    ("CSGE602070", "Basis Data", "IK"),
    ("CSCM603125", "Pemrograman Lanjut", "IK"),
    ("CSCM603018", "Teori Bahasa & Automata", "IK"),
    ("CSGE602013", "Statistika & Probabilitas", "IK"),
    ("CSCM603019", "Analisis Numerik", "IK"),
    ("CSCM603052", "Rekayasa Perangkat Lunak", "IK"),
    ("CSCM604160", "Kriptografi & Keamanan Informasi", "IK"),
    ("CSCM604155", "Pemrograman Sistem & Konkurensi", "IK"),
    ("CSCM604170", "Komputasi Awan & Terdistribusi", "IK"),
    ("CSCM604180", "Grafika Komputer", "IK"),
    ("CSCM604142", "Teknik Kompilasi", "IK"),
    ("CSCM604190", "Pengembangan Game", "IK"),
    ("CSCM604168", "Keamanan Jaringan & Pentesting", "IK"),
    ("CSCM604175", "Internet of Things (IoT)", "IK"),
    # Kecerdasan Buatan (AI)
    ("CSGE601020", "Dasar-Dasar Pemrograman 1", "AI"),
    ("CSGE601021", "Dasar-Dasar Pemrograman 2", "AI"),
    ("CSGE601012", "Kalkulus 1", "AI"),
    ("CSAI601013", "Kalkulus 2", "AI"),
    ("CSGE601015", "Aljabar Linier", "AI"),
    ("CSGE601010", "Matematika Diskret 1", "AI"),
    ("CSGE602013", "Statistika & Probabilitas", "AI"),
    ("CSGE602040", "Struktur Data & Algoritma", "AI"),
    ("CSAI602200", "Pengantar Kecerdasan Buatan & Sains Data", "AI"),
    ("CSAI603210", "Pembelajaran Mesin (Machine Learning)", "AI"),
    ("CSAI603220", "Pembelajaran Mendalam (Deep Learning)", "AI"),
    ("CSAI603230", "Pemrosesan Bahasa Alami (NLP)", "AI"),
    ("CSAI603240", "Visi Komputer (Computer Vision)", "AI"),
    ("CSAI603250", "Representasi Pengetahuan & Penalaran", "AI"),
    ("CSAI602018", "Optimisasi untuk AI", "AI"),
    ("CSAI603290", "Etika & Tata Kelola AI", "AI"),
    ("CSAI604260", "Pembelajaran Penguatan (Reinforcement Learning)", "AI"),
    ("CSAI604270", "Generative AI & Large Language Models", "AI"),
    ("CSAI604280", "Robotika & Sistem Otonom", "AI"),
    ("CSAI604235", "Information Retrieval & Search Engines", "AI"),
    ("CSAI604245", "Pemrosesan Suara & Audio", "AI"),
    ("CSAI604255", "Bioinformatika & AI Kesehatan", "AI"),
    ("CSAI604295", "MLOps & Deployment Sistem AI", "AI"),
]


def seed_database(db_url: str = "sqlite:///./ruangbareng.db") -> None:
    engine = create_engine(db_url, connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(bind=engine)
    session = SessionLocal()
    try:
        if session.query(Course).count() == 0:
            for kode, nama, jurusan in COURSES_DATA:
                session.add(Course(kode=kode, nama=nama, jurusan=jurusan))
            session.commit()
            print(f"Berhasil melakukan seed {len(COURSES_DATA)} mata kuliah Fasilkom UI.")
    finally:
        session.close()


if __name__ == "__main__":
    seed_database()
