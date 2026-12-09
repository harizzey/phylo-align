"""Pure-Python bioinformatics engine for PhyloAlign Web (Biopython + NumPy)."""

from __future__ import annotations

from collections import Counter
import math
import re
from typing import Any

import numpy as np
from Bio.Align import PairwiseAligner, substitution_matrices
from Bio.Phylo.TreeConstruction import DistanceMatrix, DistanceTreeConstructor

# IUPAC nucleotide alphabet supported per docs/requirements.md
VALID_IUPAC_CHARS = set("ATCGRYSWKMBDHVN-")
UNAMBIGUOUS_BASES = {"A", "T", "C", "G"}

IUPAC_SETS: dict[str, set[str]] = {
    "A": {"A"},
    "T": {"T"},
    "C": {"C"},
    "G": {"G"},
    "R": {"A", "G"},
    "Y": {"C", "T"},
    "S": {"G", "C"},
    "W": {"A", "T"},
    "K": {"G", "T"},
    "M": {"A", "C"},
    "B": {"C", "G", "T"},
    "D": {"A", "G", "T"},
    "H": {"A", "C", "T"},
    "V": {"A", "C", "G"},
    "N": {"A", "T", "C", "G"},
}

_ACCESSION_RE = re.compile(r"^([A-Z]{1,2}_?\d+(?:\.\d+)?)\s+(.+)$")


class FastaValidationError(ValueError):
    """Raised when FASTA input violates format, IUPAC, or count rules."""


class BioEngineError(ValueError):
    """Raised when analysis parameters or input sequences are invalid."""


def _clean_header(raw_header: str) -> tuple[str, str | None]:
    """Normalize FASTA header and optionally extract a GenBank-style accession."""
    normalized = " ".join(raw_header.strip().split())
    accession_number: str | None = None
    match = _ACCESSION_RE.match(normalized)
    if match:
        accession_number = match.group(1)
    return normalized, accession_number


def parse_fasta(fasta_text: str, *, min_sequences: int = 3) -> list[dict[str, Any]]:
    """Parse and validate a Multi-FASTA string against IUPAC nucleotide standards."""
    if not fasta_text or not fasta_text.strip():
        raise FastaValidationError(
            "Input FASTA kosong. Masukkan minimal 3 sekuens dalam format FASTA."
        )

    records: list[dict[str, Any]] = []
    seen_taxa: dict[str, int] = {}

    current_header: str | None = None
    current_accession: str | None = None
    current_header_line = 0
    seq_chunks: list[str] = []

    def _finalize_record() -> None:
        if current_header is None:
            return
        full_seq = "".join(seq_chunks)
        if not full_seq:
            raise FastaValidationError(
                f"Header '{current_header}' (baris {current_header_line}): "
                "Sekuens nukleotida kosong."
            )
        if not any(ch != "-" for ch in full_seq):
            raise FastaValidationError(
                f"Header '{current_header}' (baris {current_header_line}): "
                "Sekuens hanya berisi karakter gap ('-') tanpa basa nukleotida."
            )
        records.append(
            {
                "taxon_name": current_header,
                "accession_number": current_accession,
                "is_sample_isolate": False,
                "raw_sequence": full_seq,
                "sequence_length": len(full_seq),
                "display_order": len(records),
            }
        )

    for line_no, raw_line in enumerate(fasta_text.splitlines(), start=1):
        stripped = raw_line.strip()
        if not stripped:
            continue

        if stripped.startswith(">"):
            _finalize_record()
            header_body = stripped[1:].strip()
            if not header_body:
                raise FastaValidationError(
                    f"Baris {line_no}: Header takson kosong setelah tanda '>'."
                )
            taxon_name, accession = _clean_header(header_body)
            taxon_key = taxon_name.casefold()
            if taxon_key in seen_taxa:
                first_line = seen_taxa[taxon_key]
                raise FastaValidationError(
                    f"Baris {line_no}: Duplikasi nama takson '{taxon_name}' "
                    f"(pertama kali muncul pada baris {first_line})."
                )
            seen_taxa[taxon_key] = line_no
            current_header = taxon_name
            current_accession = accession
            current_header_line = line_no
            seq_chunks = []
        else:
            if current_header is None:
                raise FastaValidationError(
                    f"Baris {line_no}: Ditemukan data sekuens sebelum header FASTA ('>')."
                )
            cleaned_line = re.sub(r"\s+", "", stripped).upper()
            invalid_chars = sorted(set(cleaned_line) - VALID_IUPAC_CHARS)
            if invalid_chars:
                raise FastaValidationError(
                    f"Header '{current_header}' (baris {line_no}): Karakter nukleotida tidak valid "
                    f"{invalid_chars}. Hanya kode IUPAC (A, T, C, G, R, Y, S, W, K, M, B, D, H, V, N) "
                    "dan gap ('-') yang diizinkan."
                )
            seq_chunks.append(cleaned_line)

    _finalize_record()

    if len(records) < min_sequences:
        raise FastaValidationError(
            f"Minimal {min_sequences} sekuens unik diperlukan untuk analisis filogenetik "
            f"(ditemukan {len(records)} sekuens)."
        )

    return records


def _build_iupac_matrix() -> substitution_matrices.Array:
    """Create a symmetric substitution matrix supporting all 15 IUPAC nucleotide codes."""
    alphabet = "ATCGRYSWKMBDHVN"
    matrix = substitution_matrices.Array(alphabet, dims=2)
    for b1 in alphabet:
        s1 = IUPAC_SETS[b1]
        for b2 in alphabet:
            s2 = IUPAC_SETS[b2]
            if b1 == b2 and b1 in UNAMBIGUOUS_BASES:
                score = 2.0
            elif b1 == b2:
                score = 0.75
            else:
                overlap = s1 & s2
                if overlap:
                    score = max(0.25, 2.0 * len(overlap) / (len(s1) * len(s2)))
                else:
                    score = -1.5
            matrix[b1, b2] = score
    return matrix


_DNA_SUBSTITUTION_MATRIX = _build_iupac_matrix()


def _create_dna_aligner() -> PairwiseAligner:
    """Configure a pure-Python Biopython PairwiseAligner for 16S rRNA / DNA alignment."""
    aligner = PairwiseAligner(mode="global")
    aligner.substitution_matrix = _DNA_SUBSTITUTION_MATRIX
    aligner.open_internal_gap_score = -5.0
    aligner.extend_internal_gap_score = -0.5
    aligner.open_end_gap_score = -0.5
    aligner.extend_end_gap_score = 0.0
    return aligner


def _kmer_set(seq: str, k: int = 7) -> set[str]:
    if len(seq) < k:
        return {seq} if seq else set()
    return {seq[i : i + k] for i in range(len(seq) - k + 1)}


def _select_star_center_index(ungapped_seqs: list[str], aligner: PairwiseAligner) -> int:
    """Select the medoid center sequence quickly for small and large datasets."""
    n = len(ungapped_seqs)
    if n <= 2:
        return 0

    if n <= 10:
        # Exact all-pairs alignment score for small N
        scores = [0.0] * n
        for i in range(n):
            for j in range(i + 1, n):
                s = float(aligner.score(ungapped_seqs[i], ungapped_seqs[j]))
                scores[i] += s
                scores[j] += s
        return max(range(n), key=lambda idx: (scores[idx], len(ungapped_seqs[idx])))

    # Fast 7-mer Jaccard similarity to pick the medoid in O(N^2) set ops (<5 ms for N=50)
    kmers = [_kmer_set(seq, k=7) for seq in ungapped_seqs]
    jaccard_totals = [0.0] * n
    for i in range(n):
        ki = kmers[i]
        for j in range(i + 1, n):
            kj = kmers[j]
            union_len = len(ki | kj)
            sim = (len(ki & kj) / union_len) if union_len else 0.0
            jaccard_totals[i] += sim
            jaccard_totals[j] += sim

    lengths = sorted(len(s) for s in ungapped_seqs)
    median_len = lengths[n // 2]
    return max(
        range(n),
        key=lambda idx: (jaccard_totals[idx], -abs(len(ungapped_seqs[idx]) - median_len)),
    )


def _star_align_against_reference(
    ref_seq: str,
    sequences: list[str],
    aligner: PairwiseAligner,
) -> list[str]:
    """Align all sequences against a reference/consensus and merge gap slots consistently."""
    ref_len = len(ref_seq)
    n = len(sequences)

    aligned_to_ref: list[list[str]] = [["-"] * ref_len for _ in range(n)]
    insertions: list[list[list[str]]] = [[[] for _ in range(ref_len + 1)] for _ in range(n)]

    for idx, seq in enumerate(sequences):
        if seq == ref_seq:
            aligned_to_ref[idx] = list(ref_seq)
            continue

        aln = aligner.align(ref_seq, seq)[0]
        ref_aln = aln[0]
        seq_aln = aln[1]

        ref_pos = 0
        for r_ch, s_ch in zip(ref_aln, seq_aln):
            if r_ch == "-":
                insertions[idx][ref_pos].append(s_ch)
            else:
                aligned_to_ref[idx][ref_pos] = s_ch
                ref_pos += 1

    max_ins = [
        max(len(insertions[idx][slot]) for idx in range(n))
        for slot in range(ref_len + 1)
    ]

    merged: list[str] = []
    for idx in range(n):
        chunks: list[str] = []
        # Slot 0 (5' overhang): right-align so bases adjacent to ref[0] stay aligned
        lead_ins = "".join(insertions[idx][0])
        chunks.append("-" * (max_ins[0] - len(lead_ins)) + lead_ins)

        for pos in range(ref_len):
            chunks.append(aligned_to_ref[idx][pos])
            slot = pos + 1
            ins_str = "".join(insertions[idx][slot])
            chunks.append(ins_str + "-" * (max_ins[slot] - len(ins_str)))

        merged.append("".join(chunks))

    return merged


def _build_consensus_sequence(aligned_seqs: list[str]) -> str:
    """Construct an ungapped majority-rule consensus sequence from an MSA."""
    if not aligned_seqs:
        return ""
    aln_len = len(aligned_seqs[0])
    n = len(aligned_seqs)
    consensus_chars: list[str] = []
    priority = {"A": 4, "C": 3, "G": 2, "T": 1}

    for col in range(aln_len):
        counts = Counter(seq[col] for seq in aligned_seqs)
        gap_count = counts.get("-", 0)
        if gap_count > n / 2:
            continue
        non_gap = [(cnt, priority.get(base, 0), base) for base, cnt in counts.items() if base != "-"]
        if non_gap:
            non_gap.sort(reverse=True)
            consensus_chars.append(non_gap[0][2])

    return "".join(consensus_chars)


def _count_alignment_stats(aligned_seqs: list[str]) -> tuple[int, int, int]:
    """Compute (alignment_length, conserved_sites, variable_sites) using NumPy."""
    if not aligned_seqs:
        return 0, 0, 0
    aln_len = len(aligned_seqs[0])
    if aln_len == 0:
        return 0, 0, 0

    arr = np.frombuffer("".join(aligned_seqs).encode("ascii"), dtype=np.uint8).reshape(
        len(aligned_seqs), aln_len
    )
    a_c, t_c, c_c, g_c, gap_c = ord("A"), ord("T"), ord("C"), ord("G"), ord("-")
    has_gap = (arr == gap_c).any(axis=0)
    is_acgt = (arr == a_c) | (arr == t_c) | (arr == c_c) | (arr == g_c)

    # Conserved: no gaps, all rows identical, and that base is in {A, T, C, G}
    all_same = (arr == arr[0:1, :]).all(axis=0)
    conserved_mask = (~has_gap) & all_same & is_acgt[0]
    conserved = int(conserved_mask.sum())

    # Variable: >1 distinct non-gap nucleotide present in column
    present_bases = (
        (arr == a_c).any(axis=0).astype(np.uint8)
        + (arr == t_c).any(axis=0).astype(np.uint8)
        + (arr == c_c).any(axis=0).astype(np.uint8)
        + (arr == g_c).any(axis=0).astype(np.uint8)
    )
    # Also check columns with ambiguity characters adding a distinct non-gap character
    non_acgt_non_gap = ((~is_acgt) & (arr != gap_c)).any(axis=0)
    variable_mask = (present_bases > 1) | ((present_bases == 1) & non_acgt_non_gap)
    if (~variable_mask & non_acgt_non_gap).any():
        # Rare column with only ambiguity chars: check Python set length on those few columns
        for col in np.flatnonzero(~variable_mask & non_acgt_non_gap):
            if len({seq[int(col)] for seq in aligned_seqs} - {"-"}) > 1:
                variable_mask[col] = True

    variable = int(variable_mask.sum())
    return aln_len, conserved, variable


def _alignment_quality_key(aligned_seqs: list[str]) -> tuple[int, int]:
    """Score MSA quality preferring more conserved sites and shorter total alignment length."""
    aln_len, conserved, _ = _count_alignment_stats(aligned_seqs)
    return (conserved, -aln_len)


def run_progressive_star_msa(raw_sequences: list[str]) -> list[str]:
    """Execute pure-Python progressive star MSA against center and consensus sequences."""
    if not raw_sequences:
        return []

    ungapped: list[str] = []
    for idx, seq in enumerate(raw_sequences):
        cleaned = re.sub(r"\s+", "", seq).upper().replace("-", "")
        if not cleaned:
            raise BioEngineError(f"Sekuens ke-{idx + 1} kosong setelah pembersihan karakter gap.")
        invalid = sorted(set(cleaned) - VALID_IUPAC_CHARS)
        if invalid:
            raise BioEngineError(
                f"Sekuens ke-{idx + 1} mengandung karakter tidak valid: {invalid}."
            )
        ungapped.append(cleaned)

    aligner = _create_dna_aligner()
    center_idx = _select_star_center_index(ungapped, aligner)
    center_seq = ungapped[center_idx]

    pass1_msa = _star_align_against_reference(center_seq, ungapped, aligner)

    # Run consensus second pass for small/medium datasets (<=20 taxa) while keeping N=50 < 1.5s
    if len(ungapped) <= 20:
        consensus_seq = _build_consensus_sequence(pass1_msa)
        if consensus_seq and consensus_seq != center_seq:
            pass2_msa = _star_align_against_reference(consensus_seq, ungapped, aligner)
            if _alignment_quality_key(pass2_msa) >= _alignment_quality_key(pass1_msa):
                return pass2_msa

    return pass1_msa


def compute_pairwise_matrices(
    taxon_names: list[str],
    aligned_seqs: list[str],
    distance_model: str = "p-distance",
) -> tuple[list[list[float]], list[list[float]], DistanceMatrix]:
    """Compute pairwise evolutionary distance matrix and % identity matrix (vectorized)."""
    model_norm = distance_model.strip().lower()
    if model_norm in ("k2p", "kimura2p", "kimura_2p"):
        model_norm = "kimura_2p"
    elif model_norm in ("p", "p-distance", "p_distance"):
        model_norm = "p-distance"
    else:
        raise BioEngineError(
            f"Model jarak '{distance_model}' tidak didukung. Gunakan 'p-distance' atau 'kimura_2p'."
        )

    n = len(aligned_seqs)
    aln_len = len(aligned_seqs[0]) if n > 0 else 0
    dist_full = [[0.0] * n for _ in range(n)]
    sim_pct = [[100.0] * n for _ in range(n)]

    if n > 1 and aln_len > 0:
        arr = np.frombuffer("".join(aligned_seqs).encode("ascii"), dtype=np.uint8).reshape(n, aln_len)
        a_c, t_c, c_c, g_c, gap_c = ord("A"), ord("T"), ord("C"), ord("G"), ord("-")
        is_a = arr == a_c
        is_t = arr == t_c
        is_c = arr == c_c
        is_g = arr == g_c
        is_acgt = is_a | is_t | is_c | is_g
        is_purine = is_a | is_g
        is_pyr = is_c | is_t
        is_nongap = arr != gap_c

        for i in range(n - 1):
            valid_acgt = is_acgt[i : i + 1] & is_acgt[i + 1 :]
            compared_vec = valid_acgt.sum(axis=1)
            same_acgt = (arr[i : i + 1] == arr[i + 1 :]) & valid_acgt
            matches_vec = same_acgt.sum(axis=1)

            diff_acgt = valid_acgt & (~same_acgt)
            ti_mask = diff_acgt & (
                (is_purine[i : i + 1] & is_purine[i + 1 :])
                | (is_pyr[i : i + 1] & is_pyr[i + 1 :])
            )
            ti_vec = ti_mask.sum(axis=1)

            # Precompute non-gap fallback if any pair has 0 shared ACGT sites
            zero_mask = compared_vec == 0
            fb_compared = None
            fb_matches = None
            if zero_mask.any():
                valid_ng = is_nongap[i : i + 1] & is_nongap[i + 1 :]
                fb_compared = valid_ng.sum(axis=1)
                fb_matches = ((arr[i : i + 1] == arr[i + 1 :]) & valid_ng).sum(axis=1)

            for offset in range(n - 1 - i):
                j = i + 1 + offset
                compared = int(compared_vec[offset])
                if compared > 0:
                    matches = int(matches_vec[offset])
                    transitions = int(ti_vec[offset])
                    transversions = compared - matches - transitions
                else:
                    compared = int(fb_compared[offset]) if fb_compared is not None else 0
                    matches = int(fb_matches[offset]) if fb_matches is not None else 0
                    transitions = 0
                    transversions = compared - matches

                if compared == 0:
                    identity = 0.0
                    dist = 1.0
                else:
                    p_dist = (compared - matches) / compared
                    identity = (matches / compared) * 100.0
                    if model_norm == "p-distance":
                        dist = p_dist
                    else:
                        p_ti = transitions / compared
                        q_tv = transversions / compared
                        term1 = max(1e-6, 1.0 - 2.0 * p_ti - q_tv)
                        term2 = max(1e-6, 1.0 - 2.0 * q_tv)
                        dist = max(0.0, -0.5 * math.log(term1) - 0.25 * math.log(term2))

                dist_full[i][j] = dist_full[j][i] = dist
                sim_val = round(identity, 2)
                sim_pct[i][j] = sim_pct[j][i] = sim_val

    safe_ids = [f"SEQ_{idx}" for idx in range(n)]
    lower_tri = [
        [dist_full[row][col] for col in range(row + 1)]
        for row in range(n)
    ]
    bio_dm = DistanceMatrix(names=safe_ids, matrix=lower_tri)

    rounded_dist = [
        [round(dist_full[row][col], 6) for col in range(n)]
        for row in range(n)
    ]
    return rounded_dist, sim_pct, bio_dm


def _sanitize_tree_branches(clade: Any) -> None:
    """Clamp tiny negative NJ branch lengths to zero so rendering stays non-negative."""
    if clade.branch_length is None:
        clade.branch_length = 0.0
    elif clade.branch_length < 0.0:
        clade.branch_length = 0.0
    for child in clade.clades:
        _sanitize_tree_branches(child)


def _format_newick_label(name: str) -> str:
    """Quote taxon names safely according to the Newick standard."""
    needs_quotes = any(ch.isspace() or ch in "():,;[]'\"" for ch in name)
    if not needs_quotes:
        return name
    escaped = name.replace("'", "''")
    return f"'{escaped}'"


def _clade_to_newick(clade: Any, id_to_meta: dict[str, dict[str, Any]], *, is_root: bool = True) -> str:
    """Serialize a Biopython Clade to a Newick string with human-readable taxon labels."""
    if not clade.clades:
        meta = id_to_meta.get(clade.name or "", {})
        label = _format_newick_label(meta.get("taxon_name", clade.name or "Unknown"))
    else:
        inner = ",".join(
            _clade_to_newick(child, id_to_meta, is_root=False)
            for child in clade.clades
        )
        label = f"({inner})"

    if is_root:
        return f"{label};"
    branch_len = max(0.0, float(clade.branch_length or 0.0))
    return f"{label}:{branch_len:.6f}"


def _tree_to_hierarchical_json(
    tree: Any,
    id_to_meta: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    """Convert a Biopython Tree into hierarchical JSON with cladogram & phylogram coordinates."""
    node_counter = 0
    leaf_counter = 0
    max_depth = 0.0

    def _compute_height_to_tip(clade: Any) -> int:
        if not clade.clades:
            return 0
        return 1 + max(_compute_height_to_tip(c) for c in clade.clades)

    max_cladogram_steps = _compute_height_to_tip(tree.root)

    def _build_node(clade: Any, current_depth: float) -> tuple[dict[str, Any], int]:
        nonlocal node_counter, leaf_counter, max_depth

        node_id = f"node_{node_counter}"
        node_counter += 1

        branch_len = 0.0 if clade is tree.root else max(0.0, float(clade.branch_length or 0.0))
        node_depth = current_depth + branch_len
        if node_depth > max_depth:
            max_depth = node_depth

        if not clade.clades:
            meta = id_to_meta.get(clade.name or "", {})
            y_pos = float(leaf_counter)
            leaf_counter += 1
            node = {
                "id": node_id,
                "name": meta.get("taxon_name", clade.name),
                "is_leaf": True,
                "is_sample_isolate": bool(meta.get("is_sample_isolate", False)),
                "accession_number": meta.get("accession_number"),
                "branch_length": round(branch_len, 6),
                "depth": round(node_depth, 6),
                "cladogram_x": max_cladogram_steps,
                "y": y_pos,
                "leaf_count": 1,
                "children": [],
            }
            return node, 0

        children_nodes: list[dict[str, Any]] = []
        child_heights: list[int] = []
        for child in clade.clades:
            child_node, child_height = _build_node(child, node_depth)
            children_nodes.append(child_node)
            child_heights.append(child_height)

        height_to_tip = 1 + max(child_heights)
        y_pos = (children_nodes[0]["y"] + children_nodes[-1]["y"]) / 2.0
        total_leaves = sum(c["leaf_count"] for c in children_nodes)

        node = {
            "id": node_id,
            "name": None,
            "is_leaf": False,
            "is_sample_isolate": False,
            "accession_number": None,
            "branch_length": round(branch_len, 6),
            "depth": round(node_depth, 6),
            "cladogram_x": max_cladogram_steps - height_to_tip,
            "y": round(y_pos, 4),
            "leaf_count": total_leaves,
            "children": children_nodes,
        }
        return node, height_to_tip

    root_node, _ = _build_node(tree.root, 0.0)
    return {
        "leaf_count": leaf_counter,
        "max_depth": round(max_depth, 6),
        "max_cladogram_steps": max_cladogram_steps,
        "root": root_node,
    }


def _compute_nearest_neighbors(
    sequences_meta: list[dict[str, Any]],
    similarity_matrix: list[list[float]],
    distance_matrix: list[list[float]],
) -> list[dict[str, Any]]:
    """Find the closest reference species (or closest other taxon) for each sample isolate."""
    n = len(sequences_meta)
    has_references = any(not item["is_sample_isolate"] for item in sequences_meta)
    summaries: list[dict[str, Any]] = []

    for idx, item in enumerate(sequences_meta):
        if not item["is_sample_isolate"]:
            continue

        best_j: int | None = None
        best_key = (-1.0, float("-inf"))

        for j in range(n):
            if j == idx:
                continue
            if has_references and sequences_meta[j]["is_sample_isolate"]:
                continue
            cand_key = (similarity_matrix[idx][j], -distance_matrix[idx][j])
            if cand_key > best_key:
                best_key = cand_key
                best_j = j

        if best_j is not None:
            summaries.append(
                {
                    "isolate_name": item["taxon_name"],
                    "closest_species": sequences_meta[best_j]["taxon_name"],
                    "closest_is_sample": bool(sequences_meta[best_j]["is_sample_isolate"]),
                    "identity_percent": similarity_matrix[idx][best_j],
                    "evolutionary_distance": distance_matrix[idx][best_j],
                }
            )

    return summaries


def run_phylogenetic_analysis(
    sequences: list[dict[str, Any]],
    *,
    distance_model: str = "p-distance",
    tree_method: str = "NJ",
) -> dict[str, Any]:
    """Run full MSA, distance/identity matrices, and NJ/UPGMA tree reconstruction."""
    if len(sequences) < 3:
        raise BioEngineError(
            f"Minimal 3 sekuens diperlukan untuk rekonstruksi pohon (diterima {len(sequences)})."
        )

    seen_names: set[str] = set()
    normalized_meta: list[dict[str, Any]] = []
    raw_seqs: list[str] = []

    for idx, seq_item in enumerate(sequences):
        taxon_name = " ".join(str(seq_item.get("taxon_name", "")).strip().split())
        if not taxon_name:
            raise BioEngineError(f"Nama takson pada urutan ke-{idx + 1} tidak boleh kosong.")
        key = taxon_name.casefold()
        if key in seen_names:
            raise BioEngineError(f"Duplikasi nama takson '{taxon_name}' dalam input analisis.")
        seen_names.add(key)

        raw_seq = re.sub(r"\s+", "", str(seq_item.get("raw_sequence", ""))).upper()
        if not raw_seq or not any(ch != "-" for ch in raw_seq):
            raise BioEngineError(f"Sekuens untuk takson '{taxon_name}' kosong.")
        invalid_chars = sorted(set(raw_seq) - VALID_IUPAC_CHARS)
        if invalid_chars:
            raise BioEngineError(
                f"Takson '{taxon_name}': karakter tidak valid {invalid_chars}."
            )

        raw_seqs.append(raw_seq)
        normalized_meta.append(
            {
                "taxon_name": taxon_name,
                "accession_number": seq_item.get("accession_number"),
                "is_sample_isolate": bool(seq_item.get("is_sample_isolate", False)),
                "raw_sequence": raw_seq,
                "sequence_length": len(raw_seq),
                "display_order": seq_item.get("display_order", idx),
            }
        )

    method_norm = tree_method.strip().upper()
    if method_norm not in ("NJ", "UPGMA"):
        raise BioEngineError(
            f"Metode pohon '{tree_method}' tidak didukung. Gunakan 'NJ' atau 'UPGMA'."
        )

    model_norm = distance_model.strip().lower()
    if model_norm in ("k2p", "kimura2p", "kimura_2p"):
        model_norm = "kimura_2p"
    elif model_norm in ("p", "p-distance", "p_distance"):
        model_norm = "p-distance"
    else:
        raise BioEngineError(
            f"Model jarak '{distance_model}' tidak didukung. Gunakan 'p-distance' atau 'kimura_2p'."
        )

    # 1. Multiple Sequence Alignment (Pure-Python Progressive Star MSA)
    aligned_seqs = run_progressive_star_msa(raw_seqs)
    alignment_length, conserved_sites, variable_sites = _count_alignment_stats(aligned_seqs)

    # 2. Pairwise Distance & Identity Matrices
    taxon_names = [m["taxon_name"] for m in normalized_meta]
    distance_matrix, similarity_matrix, bio_dm = compute_pairwise_matrices(
        taxon_names,
        aligned_seqs,
        distance_model=model_norm,
    )

    # 3. Tree Reconstruction (NJ / UPGMA)
    constructor = DistanceTreeConstructor()
    if method_norm == "NJ":
        tree = constructor.nj(bio_dm)
        _sanitize_tree_branches(tree.root)
        # Midpoint rooting gives a clean canonical root separating major clades
        if len(taxon_names) >= 3:
            try:
                tree.root_at_midpoint()
                _sanitize_tree_branches(tree.root)
            except Exception:
                # Fallback gracefully if all pairwise distances are zero
                _sanitize_tree_branches(tree.root)
    else:
        tree = constructor.upgma(bio_dm)
        _sanitize_tree_branches(tree.root)

    tree.ladderize()

    id_to_meta = {f"SEQ_{idx}": meta for idx, meta in enumerate(normalized_meta)}
    newick_tree = _clade_to_newick(tree.root, id_to_meta, is_root=True)
    tree_data = _tree_to_hierarchical_json(tree, id_to_meta)

    aligned_records = []
    for meta, aligned_seq in zip(normalized_meta, aligned_seqs):
        aligned_records.append(
            {
                **meta,
                "aligned_sequence": aligned_seq,
            }
        )

    nearest_neighbors = _compute_nearest_neighbors(
        normalized_meta,
        similarity_matrix,
        distance_matrix,
    )

    return {
        "distance_model": model_norm,
        "tree_method": method_norm,
        "total_sequences": len(aligned_records),
        "alignment_length": alignment_length,
        "conserved_sites": conserved_sites,
        "variable_sites": variable_sites,
        "aligned_sequences": aligned_records,
        "taxon_names": taxon_names,
        "similarity_matrix": {
            "taxa": taxon_names,
            "values": similarity_matrix,
        },
        "distance_matrix": {
            "taxa": taxon_names,
            "values": distance_matrix,
        },
        "newick_tree": newick_tree,
        "tree": tree_data,
        "nearest_neighbors": nearest_neighbors,
    }
