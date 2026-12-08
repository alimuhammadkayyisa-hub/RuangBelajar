"""
RuangBareng Fasilkom UI — Python 3 Unit Test Suite (unittest)
Menguji seluruh logika bisnis, keamanan URL & otorisasi host, struktur kurikulum 3 prodi
(SI, IK, KA), serta transaksi relasional SQLite (ruangbareng.db).

Jalankan dengan:
    python3 -m unittest python_backend.test_backend -v
"""
from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from python_backend.engine import (
    verify_ui_email,
    format_student_name,
    sanitize_online_meeting_url,
    calculate_campus_spot_status,
    calculate_program_mandatory_credits,
    init_and_seed_sqlite_db,
    query_curriculum_from_sqlite,
    create_session_in_sqlite,
    join_session_in_sqlite,
    cancel_session_in_sqlite,
    generate_ics_calendar,
)


class TestRuangBarengPythonBackend(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory()
        self.test_db_path = Path(self.temp_dir.name) / "test_ruangbareng.db"
        self.seed_stats = init_and_seed_sqlite_db(self.test_db_path)

    def tearDown(self) -> None:
        self.temp_dir.cleanup()

    def test_verify_ui_email_and_format_name(self) -> None:
        self.assertTrue(verify_ui_email("muhammad.rizal63@ui.ac.id"))
        self.assertTrue(verify_ui_email("afiif.abdurrahman@ui.ac.id"))
        self.assertTrue(verify_ui_email("dosen@cs.ui.ac.id"))
        self.assertFalse(verify_ui_email("hacker@gmail.com"))
        self.assertFalse(verify_ui_email("spoof@ui.ac.id.evil.com"))
        self.assertEqual(format_student_name("muhammad.rizal63@ui.ac.id"), "Muhammad Rizal")

    def test_sanitize_online_meeting_url_blocks_xss_schemes(self) -> None:
        self.assertEqual(
            sanitize_online_meeting_url("https://meet.google.com/fas-belajar-ui"),
            "https://meet.google.com/fas-belajar-ui",
        )
        self.assertEqual(
            sanitize_online_meeting_url("javascript:alert(document.cookie)"),
            "https://meet.google.com",
        )
        self.assertEqual(
            sanitize_online_meeting_url("data:text/html,<script>alert(1)</script>"),
            "https://meet.google.com",
        )

    def test_curriculum_three_programs_distinct_structures_in_sqlite(self) -> None:
        self.assertEqual(self.seed_stats["courses"], 173)
        self.assertEqual(self.seed_stats["laboratories"], 13)
        self.assertEqual(self.seed_stats["course_laboratory_links"], 83)

        # 1. SI: 10 MKWU, 60/58 MKWF, 46 MKWPS, 28 unique electives
        si_ind = calculate_program_mandatory_credits("SI", "INDIVIDU")
        si_kel = calculate_program_mandatory_credits("SI", "KELOMPOK")
        self.assertEqual(si_ind["totalMandatoryCredits"], 116)
        self.assertEqual(si_ind["pilihanRequired"], 28)
        self.assertEqual(si_kel["totalMandatoryCredits"], 114)
        self.assertEqual(si_kel["pilihanRequired"], 30)

        si_electives = query_curriculum_from_sqlite(
            program_id="SI", status_filter="Pilihan", db_path=self.test_db_path
        )
        self.assertEqual(len(si_electives), 28)

        # 2. IK: 10 MKWU, 60/58 MKWF, 45 MKWPS, 36 unique electives (6 in MLCV)
        ik_ind = calculate_program_mandatory_credits("IK", "INDIVIDU")
        self.assertEqual(ik_ind["totalMandatoryCredits"], 115)
        self.assertEqual(ik_ind["pilihanRequired"], 29)
        ik_mlcv = query_curriculum_from_sqlite(
            program_id="IK", laboratory_filter="MLCV", db_path=self.test_db_path
        )
        self.assertEqual(len(ik_mlcv), 6)

        # 3. KA: 5 mandatory clusters (114 SKS), NO MKWU/MKWF/MKWPS
        ka_credits = calculate_program_mandatory_credits("KA")
        self.assertEqual(ka_credits["totalMandatoryCredits"], 114)
        ka_courses = query_curriculum_from_sqlite(
            program_id="KA", db_path=self.test_db_path
        )
        self.assertEqual(len(ka_courses), 44)
        self.assertFalse(any(c["course_group"] in ("MKWU", "MKWF", "MKWPS") for c in ka_courses))

    def test_sqlite_session_lifecycle_and_security_controls(self) -> None:
        code, created = create_session_in_sqlite(
            {
                "hostId": "ui-muhammad-rizal63",
                "hostNama": "Muhammad Rizal",
                "courseKode": "CSGE602040",
                "courseNama": "Struktur Data & Algoritma",
                "jurusan": "IK",
                "mode": "online",
                "lokasi": "javascript:alert(1)",
                "durasiMenit": 60,
                "kapasitasMax": 3,
            },
            db_path=self.test_db_path,
        )
        self.assertEqual(code, 201)
        session_obj = created["session"]
        self.assertEqual(session_obj["lokasi"], "https://meet.google.com")
        session_id = session_obj["id"]

        code_j1, join1 = join_session_in_sqlite(
            session_id, "ui-bimo", "Bimo", db_path=self.test_db_path
        )
        self.assertEqual(code_j1, 200)
        self.assertEqual(join1["session"]["pesertaCount"], 2)

        code_dup, join_dup = join_session_in_sqlite(
            session_id, "ui-bimo", "Bimo", db_path=self.test_db_path
        )
        self.assertEqual(code_dup, 200)
        self.assertTrue(join_dup.get("alreadyJoined"))
        self.assertEqual(join_dup["session"]["pesertaCount"], 2)

        code_forbid, _ = cancel_session_in_sqlite(
            session_id, "ui-bimo", db_path=self.test_db_path
        )
        self.assertEqual(code_forbid, 403)

        code_ok, _ = cancel_session_in_sqlite(
            session_id, "ui-muhammad-rizal63", db_path=self.test_db_path
        )
        self.assertEqual(code_ok, 200)

        ics = generate_ics_calendar(session_obj)
        self.assertIn("BEGIN:VCALENDAR", ics)
        self.assertIn("Struktur Data & Algoritma", ics)

    def test_campus_spot_status_five_locations(self) -> None:
        spots = calculate_campus_spot_status([
            {
                "id": "s1",
                "mode": "offline",
                "status": "aktif",
                "lokasi": "Pndar All Day",
                "pesertaCount": 4,
            },
            {
                "id": "s2",
                "mode": "offline",
                "status": "aktif",
                "lokasi": "Kylau Common Space",
                "pesertaCount": 3,
            },
        ])
        self.assertEqual(len(spots), 5)
        names = {s["nama"]: (s["lat"], s["lng"], s["activeSessionCount"]) for s in spots}
        self.assertEqual(names["Gedung Baru Fasilkom UI"], (-6.370312086661003, 106.82706152254565, 0))
        self.assertEqual(names["Gedung Lama Fasilkom UI"], (-6.36445435415899, 106.82873451735023, 0))
        self.assertEqual(names["Perpustakaan UI"], (-6.365012620895642, 106.82934887966377, 0))
        self.assertEqual(names["Kylau Common Space"], (-6.368425867319048, 106.81856399481192, 1))
        self.assertEqual(names["Pndar All Day"], (-6.367541253906704, 106.81891452549657, 1))


if __name__ == "__main__":
    unittest.main()
