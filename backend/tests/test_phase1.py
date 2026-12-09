"""Comprehensive Phase 1 verification tests for PhyloAlign Web backend."""

from __future__ import annotations

from io import StringIO
import json
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request

from Bio import Phylo

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import bio_engine
import database
import sample_data


def _collect_clade_leaves(node: dict) -> list[str]:
    if node["is_leaf"]:
        return [node["name"]]
    leaves: list[str] = []
    for child in node["children"]:
        leaves.extend(_collect_clade_leaves(child))
    return leaves


def _find_parent_of_leaf(node: dict, leaf_name: str) -> dict | None:
    for child in node["children"]:
        if child["is_leaf"] and child["name"] == leaf_name:
            return node
        found = _find_parent_of_leaf(child, leaf_name)
        if found is not None:
            return found
    return None


def _verify_tree_invariants(testcase: unittest.TestCase, tree_data: dict, expected_leaves: int) -> None:
    testcase.assertEqual(tree_data["leaf_count"], expected_leaves)
    root = tree_data["root"]
    max_steps = tree_data["max_cladogram_steps"]
    leaf_ys: list[float] = []

    def _walk(node: dict, parent_cladogram_x: int | None, parent_depth: float | None) -> None:
        if parent_cladogram_x is not None:
            testcase.assertGreater(node["cladogram_x"], parent_cladogram_x)
        if parent_depth is not None:
            testcase.assertGreaterEqual(node["depth"], parent_depth - 1e-9)
        if node["is_leaf"]:
            testcase.assertEqual(node["cladogram_x"], max_steps)
            testcase.assertEqual(node["children"], [])
            leaf_ys.append(node["y"])
        else:
            testcase.assertGreaterEqual(len(node["children"]), 2)
            for child in node["children"]:
                _walk(child, node["cladogram_x"], node["depth"])

    _walk(root, None, None)
    testcase.assertEqual(leaf_ys, [float(i) for i in range(expected_leaves)])


class DatabaseTests(unittest.TestCase):
    def test_crud_and_cascade_delete(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = Path(tmpdir) / "test.db"
            database.init_db(db_path)

            proj = database.create_project(
                title="Uji 16S",
                distance_model="kimura_2p",
                tree_method="NJ",
                db_path=db_path,
            )
            pid = proj["id"]
            self.assertEqual(proj["title"], "Uji 16S")

            updated = database.update_project(pid, title="Uji 16S Revisi", db_path=db_path)
            self.assertIsNotNone(updated)
            self.assertEqual(updated["title"], "Uji 16S Revisi")

            seqs = database.replace_sequences(
                pid,
                [
                    {
                        "taxon_name": "Isolat 47",
                        "is_sample_isolate": True,
                        "raw_sequence": "ATCGATCG",
                        "aligned_sequence": "ATCGATCG",
                    },
                    {
                        "taxon_name": "Streptomyces durhamensis",
                        "is_sample_isolate": False,
                        "raw_sequence": "ATCGATGG",
                        "aligned_sequence": "ATCGATGG",
                    },
                ],
                db_path=db_path,
            )
            self.assertEqual(len(seqs), 2)
            self.assertTrue(seqs[0]["is_sample_isolate"])
            self.assertFalse(seqs[1]["is_sample_isolate"])

            saved = database.save_analysis_result(
                pid,
                newick_tree="('Isolat 47':0.1,'Streptomyces durhamensis':0.1);",
                tree_data={"leaf_count": 2, "max_depth": 0.1, "max_cladogram_steps": 1, "root": {}},
                similarity_matrix={"taxa": ["Isolat 47", "Streptomyces durhamensis"], "values": [[100.0, 87.5], [87.5, 100.0]]},
                distance_matrix={"taxa": ["Isolat 47", "Streptomyces durhamensis"], "values": [[0.0, 0.125], [0.125, 0.0]]},
                alignment_length=8,
                conserved_sites=7,
                variable_sites=1,
                db_path=db_path,
            )
            self.assertEqual(saved["alignment_length"], 8)

            full = database.get_project_full(pid, db_path=db_path)
            self.assertIsNotNone(full)
            self.assertEqual(len(full["sequences"]), 2)
            self.assertEqual(full["analysis_result"]["conserved_sites"], 7)

            self.assertTrue(database.delete_project(pid, db_path=db_path))
            self.assertIsNone(database.get_project(pid, db_path=db_path))
            self.assertEqual(database.get_sequences(pid, db_path=db_path), [])
            self.assertIsNone(database.get_analysis_result(pid, db_path=db_path))


class BioEngineTests(unittest.TestCase):
    def test_fasta_validation_rules(self) -> None:
        valid_fasta = ">Taxon A\natcgry\nswkmbdhvn-\n>Taxon B\nATCGATCGATCG\n>Taxon C\nATCGATCGATCC\n"
        parsed = bio_engine.parse_fasta(valid_fasta)
        self.assertEqual(len(parsed), 3)
        self.assertEqual(parsed[0]["raw_sequence"], "ATCGRYSWKMBDHVN-")

        with self.assertRaises(bio_engine.FastaValidationError) as ctx_min:
            bio_engine.parse_fasta(">A\nATCG\n>B\nATCG\n")
        self.assertIn("Minimal 3 sekuens", str(ctx_min.exception))

        with self.assertRaises(bio_engine.FastaValidationError) as ctx_dup:
            bio_engine.parse_fasta(">Isolat 1\nATCG\n>Isolat 1\nATCG\n>Isolat 2\nATCC\n")
        self.assertIn("Duplikasi", str(ctx_dup.exception))
        self.assertIn("baris 3", str(ctx_dup.exception).lower())

        with self.assertRaises(bio_engine.FastaValidationError) as ctx_bad:
            bio_engine.parse_fasta(">Taxon X\nATCG\n>Taxon Bad\nATCXG\n>Taxon Z\nATCG\n")
        self.assertIn("Taxon Bad", str(ctx_bad.exception))
        self.assertIn("baris 4", str(ctx_bad.exception))
        self.assertIn("X", str(ctx_bad.exception))

        with self.assertRaises(bio_engine.FastaValidationError) as ctx_nohdr:
            bio_engine.parse_fasta("ATCGATCG\n>A\nATCG\n")
        self.assertIn("Baris 1", str(ctx_nohdr.exception))

    def test_sample_dataset_clustering_and_performance(self) -> None:
        dataset = sample_data.get_sample_dataset()
        seqs = dataset["sequences"]
        self.assertEqual(len(seqs), 15)

        expected_bacillus = {
            "Isolat M1",
            "Bacillus rugosus",
            "Bacillus cabrialesii",
            "Bacillus stercoris",
        }
        expected_streptomyces = {
            "Isolat 47",
            "Isolat 56",
            "Isolat 58",
            "Isolat 65",
            "Streptomyces tritolerans",
            "Streptomyces tendae",
            "Streptomyces lateritius",
            "Streptomyces griseorubens",
            "Streptomyces euryhalinus",
            "Streptomyces durhamensis",
            "Streptomyces broussonetiae",
        }

        for model in ("p-distance", "kimura_2p"):
            for method in ("NJ", "UPGMA"):
                with self.subTest(distance_model=model, tree_method=method):
                    t0 = time.perf_counter()
                    res = bio_engine.run_phylogenetic_analysis(
                        seqs,
                        distance_model=model,
                        tree_method=method,
                    )
                    elapsed = time.perf_counter() - t0
                    self.assertLess(elapsed, 2.0, f"{model}/{method} took {elapsed:.2f}s (> 2.0s)")

                    aligned_lengths = {len(s["aligned_sequence"]) for s in res["aligned_sequences"]}
                    self.assertEqual(len(aligned_lengths), 1)
                    self.assertEqual(next(iter(aligned_lengths)), res["alignment_length"])

                    _verify_tree_invariants(self, res["tree"], 15)

                    # Verify Newick parses back accurately via Biopython
                    parsed_nwk = Phylo.read(StringIO(res["newick_tree"]), "newick")
                    nwk_names = {t.name for t in parsed_nwk.get_terminals()}
                    self.assertEqual(nwk_names, expected_bacillus | expected_streptomyces)

                    # Verify Streptomyces and Bacillus form two clean root clades
                    root_children = res["tree"]["root"]["children"]
                    self.assertEqual(len(root_children), 2)
                    clade_sets = [set(_collect_clade_leaves(c)) for c in root_children]
                    self.assertIn(expected_bacillus, clade_sets)
                    self.assertIn(expected_streptomyces, clade_sets)

                    # Verify Isolat M1 clusters directly with Bacillus stercoris
                    m1_parent = _find_parent_of_leaf(res["tree"]["root"], "Isolat M1")
                    self.assertIsNotNone(m1_parent)
                    self.assertIn("Bacillus stercoris", _collect_clade_leaves(m1_parent))

                    # Verify Isolat 47 clusters directly with Streptomyces durhamensis
                    i47_parent = _find_parent_of_leaf(res["tree"]["root"], "Isolat 47")
                    self.assertIsNotNone(i47_parent)
                    self.assertIn("Streptomyces durhamensis", _collect_clade_leaves(i47_parent))

                    # Verify nearest-neighbor summary
                    nn_map = {item["isolate_name"]: item for item in res["nearest_neighbors"]}
                    self.assertEqual(nn_map["Isolat M1"]["closest_species"], "Bacillus stercoris")
                    self.assertEqual(nn_map["Isolat 47"]["closest_species"], "Streptomyces durhamensis")

    def test_identical_sequences_edge_case(self) -> None:
        identical = [
            {"taxon_name": "Iso A", "raw_sequence": "ATCG" * 25, "is_sample_isolate": True},
            {"taxon_name": "Iso B", "raw_sequence": "ATCG" * 25, "is_sample_isolate": False},
            {"taxon_name": "Iso C", "raw_sequence": "ATCG" * 25, "is_sample_isolate": False},
        ]
        res = bio_engine.run_phylogenetic_analysis(identical, distance_model="kimura_2p", tree_method="NJ")
        _verify_tree_invariants(self, res["tree"], 3)
        self.assertEqual(res["conserved_sites"], 100)
        self.assertEqual(res["variable_sites"], 0)

    def test_50_sequences_performance_budget(self) -> None:
        base_seqs = sample_data.get_sample_dataset()["sequences"]
        expanded = []
        for idx in range(50):
            src = base_seqs[idx % len(base_seqs)]["raw_sequence"]
            # Introduce a small position-dependent substitution so all 50 are unique
            pos = 100 + (idx * 7)
            alt = {"A": "G", "G": "A", "C": "T", "T": "C"}[src[pos]]
            mutated = src[:pos] + alt + src[pos + 1 :]
            expanded.append(
                {
                    "taxon_name": f"Taxon_{idx}",
                    "raw_sequence": mutated,
                    "is_sample_isolate": idx < 5,
                }
            )
        t0 = time.perf_counter()
        res = bio_engine.run_phylogenetic_analysis(expanded, distance_model="p-distance", tree_method="NJ")
        elapsed = time.perf_counter() - t0
        self.assertLess(elapsed, 3.0, f"50-sequence benchmark took {elapsed:.2f}s (> 3.0s)")
        self.assertEqual(res["total_sequences"], 50)


class LiveApiIntegrationTests(unittest.TestCase):
    @staticmethod
    def _free_port() -> int:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            return int(s.getsockname()[1])

    @staticmethod
    def _request_json(
        url: str,
        *,
        method: str = "GET",
        data: bytes | None = None,
        headers: dict[str, str] | None = None,
    ) -> tuple[int, dict]:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        req = urllib.request.Request(url, data=data, headers=headers or {}, method=method)
        try:
            with opener.open(req, timeout=10) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            return err.code, json.loads(err.read().decode("utf-8"))

    def test_uvicorn_end_to_end_endpoints(self) -> None:
        port = self._free_port()
        base_url = f"http://127.0.0.1:{port}"
        proc = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "main:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(port),
            ],
            cwd=str(BACKEND_DIR),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        created_project_id: int | None = None
        try:
            # Wait for server readiness
            healthy = False
            for _ in range(40):
                try:
                    status, body = self._request_json(f"{base_url}/api/health")
                    if status == 200 and body.get("status") == "ok":
                        healthy = True
                        break
                except Exception:
                    time.sleep(0.15)
            self.assertTrue(healthy, "Uvicorn server did not become healthy in time")

            # 1. GET /api/sample-data
            status, sample = self._request_json(f"{base_url}/api/sample-data")
            self.assertEqual(status, 200)
            self.assertEqual(len(sample["sequences"]), 15)

            # 2. POST /api/parse-fasta (JSON)
            status, parsed = self._request_json(
                f"{base_url}/api/parse-fasta",
                method="POST",
                data=json.dumps({"fasta_text": sample["fasta_text"]}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )
            self.assertEqual(status, 200)
            self.assertEqual(parsed["total_sequences"], 15)

            # 3. POST /api/parse-fasta (multipart file upload)
            boundary = "----PhyloAlignTestBoundary123"
            multipart_body = (
                f"--{boundary}\r\n"
                'Content-Disposition: form-data; name="file"; filename="sample.fasta"\r\n'
                "Content-Type: text/plain\r\n\r\n"
                f"{sample['fasta_text']}\r\n"
                f"--{boundary}--\r\n"
            ).encode("utf-8")
            status, parsed_file = self._request_json(
                f"{base_url}/api/parse-fasta",
                method="POST",
                data=multipart_body,
                headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
            )
            self.assertEqual(status, 200)
            self.assertEqual(parsed_file["total_sequences"], 15)

            # 4. POST /api/parse-fasta validation error (400)
            status, err_body = self._request_json(
                f"{base_url}/api/parse-fasta",
                method="POST",
                data=json.dumps({"fasta_text": ">A\nATCG\n>B\nATCGZ\n>C\nATCG\n"}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )
            self.assertEqual(status, 400)
            self.assertIn("Z", err_body["detail"])

            # 5. POST /api/analyze (save project to SQLite)
            analyze_payload = {
                "sequences": sample["sequences"],
                "distance_model": "kimura_2p",
                "tree_method": "NJ",
                "project_title": "Test Integrasi 16S rRNA",
                "save_project": True,
            }
            status, analysis = self._request_json(
                f"{base_url}/api/analyze",
                method="POST",
                data=json.dumps(analyze_payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )
            self.assertEqual(status, 200)
            self.assertIsNotNone(analysis["project_id"])
            created_project_id = analysis["project_id"]
            self.assertEqual(analysis["total_sequences"], 15)
            self.assertLess(analysis["elapsed_ms"], 2000.0)
            self.assertIn("Bacillus stercoris", analysis["newick_tree"])

            # 6. GET / PATCH / DELETE /api/projects/{id}
            status, proj_detail = self._request_json(f"{base_url}/api/projects/{created_project_id}")
            self.assertEqual(status, 200)
            self.assertEqual(proj_detail["project"]["title"], "Test Integrasi 16S rRNA")
            self.assertEqual(len(proj_detail["sequences"]), 15)

            status, patched = self._request_json(
                f"{base_url}/api/projects/{created_project_id}",
                method="PATCH",
                data=json.dumps({"title": "Test Integrasi Renamed"}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )
            self.assertEqual(status, 200)
            self.assertEqual(patched["project"]["title"], "Test Integrasi Renamed")

            status, deleted = self._request_json(
                f"{base_url}/api/projects/{created_project_id}",
                method="DELETE",
            )
            self.assertEqual(status, 200)
            self.assertTrue(deleted["deleted"])
            created_project_id = None
        finally:
            if created_project_id is not None:
                try:
                    self._request_json(
                        f"{base_url}/api/projects/{created_project_id}",
                        method="DELETE",
                    )
                except Exception:
                    pass
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=5)
            finally:
                if proc.stdout:
                    proc.stdout.close()
                if proc.stderr:
                    proc.stderr.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
