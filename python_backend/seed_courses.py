"""
RuangBareng Fasilkom UI — Auto-Seeder Katalog Kurikulum Tiga Program Studi (SI, IK, KA)
Mengisi database relasional SQLite (ruangbareng.db) dengan 173 mata kuliah unik,
13 entitas laboratorium prodi, dan 83 relasi Many-to-Many course_laboratories tanpa duplikasi.

Jalankan dengan:
    python3 -m python_backend.seed_courses
"""
from __future__ import annotations

from python_backend.engine import init_and_seed_sqlite_db, DEFAULT_DB_PATH


def seed_database() -> dict[str, int]:
    stats = init_and_seed_sqlite_db(DEFAULT_DB_PATH)
    print(
        f"[RuangBareng Python Seeder] Berhasil menginisialisasi ruangbareng.db: "
        f"{stats['courses']} mata kuliah (SI, IK, KA), "
        f"{stats['laboratories']} laboratorium riset, dan "
        f"{stats['course_laboratory_links']} relasi Many-to-Many."
    )
    return stats


if __name__ == "__main__":
    seed_database()
