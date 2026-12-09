"""Simulated 16S rRNA dataset for PhyloAlign Web (Streptomyces & Bacillus)."""

from __future__ import annotations

import random
from typing import Any

# Universal conserved regions of bacterial 16S rRNA (~1460 bp total architecture)
_REGION_27F = "AGAGTTTGATCCTGGCTCAG"  # 20 bp
_C1 = "GATGAACGCTGGCGGCGTGCTTAACACATGCAAGTCGAACG"  # 41 bp
_C2 = "GGTGAGTAACACGTGGGCAACCTGCCCTGCACTCTGGGATAAGCCTGGGAAACTGGGTCTAATACCGGAT"  # 70 bp
_C3 = "CCAGCAGCCGCGGTAATACGGAGGGCGCAAGCGTTCGTCGGAATTACTGGGCGTAAAGAGCTCGTAGGCGG"  # 71 bp
_C4 = "GATTGAGATGCCCTGGTAGTCCACGCCGTAAACGTTGGGAACTAGGTGTGGGCGACATTCCACGTCGTCCG"  # 71 bp
_C5 = "GCCGTGAAGTTAACACATTAAGTTCCCCGCCTGGGGAGTACGGCCGCAAGGCTAAAACTCAAAGGAATTGACGGGGGCCCG"  # 81 bp
_C6 = "CACAAGCAGCGGAGCATGTGGCTTAATTCGACGCAACGCGAAGAACCTTACCAAGGCTTGACATACACCGGAA"  # 73 bp
_C7 = "ACGGTCGCAAGGCTGAAACTCAAAGGAATTGACGGGGGCCCGCACAAGCGGTGGAGCATGTGGTTTAATTCGATGCAAC"  # 79 bp
_C8 = "ACCTTAGAGAGTTTGATCCTGGCTCAGGACGAACGCTGGCGGCGTGCTTAACACATGCAAGTCGAGCGG"  # 69 bp
_C9 = "AGGTGAAGTCTTAATCACGCCGCAAGGCTAAAACTCAAAGGAATTGACGGGGACCCGCACAAGCGGTGGA"  # 70 bp
_REGION_1492R = "GGTTACCTTGTTACGACTT"  # 19 bp


def _rand_seq(rng: random.Random, length: int, gc_prob: float) -> str:
    at_prob = (1.0 - gc_prob) / 2.0
    gc_half = gc_prob / 2.0
    bases = ["A", "T", "C", "G"]
    weights = [at_prob, at_prob, gc_half, gc_half]
    return "".join(rng.choices(bases, weights=weights, k=length))


def _mutate_seq(
    seq: str,
    rng: random.Random,
    sub_rate: float,
    *,
    protected_ranges: list[tuple[int, int]],
    gc_bias: float = 0.55,
    transition_ratio: float = 0.65,
) -> str:
    """Apply biologically plausible point mutations outside strictly conserved motifs."""
    transitions = {"A": "G", "G": "A", "C": "T", "T": "C"}
    transversions = {
        "A": ["C", "T"],
        "G": ["C", "T"],
        "C": ["A", "G"],
        "T": ["A", "G"],
    }
    chars = list(seq)
    for idx, base in enumerate(chars):
        is_protected = any(start <= idx < end for start, end in protected_ranges)
        rate = sub_rate * 0.08 if is_protected else sub_rate
        if rng.random() < rate:
            if rng.random() < transition_ratio:
                chars[idx] = transitions[base]
            else:
                choices = transversions[base]
                if gc_bias > 0.57 and base in ("A", "T"):
                    chars[idx] = "G" if rng.random() < 0.5 else "C"
                else:
                    chars[idx] = rng.choice(choices)
    return "".join(chars)


def _build_16s_dataset() -> list[dict[str, Any]]:
    """Build a deterministic, biologically realistic 16S rRNA dataset for 15 taxa."""
    rng = random.Random(20261209)

    # Assemble ancestral 16S rRNA scaffold (~1465 bp) with conserved (C) & variable (V) regions
    v1 = _rand_seq(rng, 85, 0.54)
    v2 = _rand_seq(rng, 115, 0.55)
    v3 = _rand_seq(rng, 105, 0.56)
    v4 = _rand_seq(rng, 120, 0.55)
    v5 = _rand_seq(rng, 95, 0.54)
    v6 = _rand_seq(rng, 110, 0.56)
    v7 = _rand_seq(rng, 95, 0.55)
    v8 = _rand_seq(rng, 85, 0.56)

    parts = [
        (_REGION_27F, True),
        (_C1, True),
        (v1, False),
        (_C2, True),
        (v2, False),
        (_C3, True),
        (v3, False),
        (_C4, True),
        (v4, False),
        (_C5, True),
        (v5, False),
        (_C6, True),
        (v6, False),
        (_C7, True),
        (v7, False),
        (_C8, True),
        (v8, False),
        (_C9, True),
        (_REGION_1492R, True),
    ]

    ancestor_parts: list[str] = []
    protected_ranges: list[tuple[int, int]] = []
    cursor = 0
    for segment, is_conserved in parts:
        ancestor_parts.append(segment)
        if is_conserved:
            protected_ranges.append((cursor, cursor + len(segment)))
        cursor += len(segment)
    ancestor = "".join(ancestor_parts)

    # Deep phylum split: Actinomycetota (Streptomyces) vs Bacillota (Bacillus)
    strep_anc = _mutate_seq(
        ancestor,
        rng,
        sub_rate=0.14,
        protected_ranges=protected_ranges,
        gc_bias=0.62,
    )
    # Streptomyces signature 2-bp insertion in V2 region (~pos 280)
    strep_anc = strep_anc[:280] + "GC" + strep_anc[280:]
    strep_protected = [
        (s + 2 if s >= 280 else s, e + 2 if e >= 280 else e)
        for s, e in protected_ranges
    ]

    bac_anc = _mutate_seq(
        ancestor,
        rng,
        sub_rate=0.15,
        protected_ranges=protected_ranges,
        gc_bias=0.52,
    )
    # Bacillus signature 3-bp insertion in V1 region (~pos 80) and 1-bp deletion in V6 (~pos 1030)
    bac_anc = bac_anc[:80] + "ATA" + bac_anc[80:1030] + bac_anc[1031:]
    bac_protected: list[tuple[int, int]] = []
    for s, e in protected_ranges:
        ns = s + 3 if s >= 80 else s
        ne = e + 3 if e >= 80 else e
        if ns >= 1033:
            ns -= 1
        if ne >= 1033:
            ne -= 1
        bac_protected.append((ns, ne))

    # Streptomyces subclades (7 reference species + 4 study isolates)
    strep_clade_a = _mutate_seq(strep_anc, rng, 0.018, protected_ranges=strep_protected, gc_bias=0.61)
    strep_clade_b = _mutate_seq(strep_anc, rng, 0.020, protected_ranges=strep_protected, gc_bias=0.61)
    strep_clade_c = _mutate_seq(strep_anc, rng, 0.019, protected_ranges=strep_protected, gc_bias=0.61)

    s_durhamensis = _mutate_seq(strep_clade_a, rng, 0.012, protected_ranges=strep_protected, gc_bias=0.61)
    s_lateritius = _mutate_seq(strep_clade_a, rng, 0.016, protected_ranges=strep_protected, gc_bias=0.61)

    s_griseorubens = _mutate_seq(strep_clade_b, rng, 0.013, protected_ranges=strep_protected, gc_bias=0.61)
    s_euryhalinus = _mutate_seq(strep_clade_b, rng, 0.017, protected_ranges=strep_protected, gc_bias=0.61)

    s_tendae = _mutate_seq(strep_clade_c, rng, 0.012, protected_ranges=strep_protected, gc_bias=0.61)
    s_tritolerans = _mutate_seq(strep_clade_c, rng, 0.015, protected_ranges=strep_protected, gc_bias=0.61)
    s_broussonetiae = _mutate_seq(strep_clade_c, rng, 0.022, protected_ranges=strep_protected, gc_bias=0.61)

    # Study isolates in Streptomyces (Sanger contig slight 5'/3' trimming + 0.3%-0.6% divergence)
    isolat_47 = _mutate_seq(s_durhamensis, rng, 0.004, protected_ranges=strep_protected, gc_bias=0.61)[18:-22]
    isolat_56 = _mutate_seq(s_griseorubens, rng, 0.006, protected_ranges=strep_protected, gc_bias=0.61)[12:-16]
    isolat_58 = _mutate_seq(s_tendae, rng, 0.006, protected_ranges=strep_protected, gc_bias=0.61)[20:-14]
    isolat_65 = _mutate_seq(s_tritolerans, rng, 0.005, protected_ranges=strep_protected, gc_bias=0.61)[15:-19]

    # Bacillus species (3 reference species + Isolat M1)
    bac_subclade = _mutate_seq(bac_anc, rng, 0.014, protected_ranges=bac_protected, gc_bias=0.53)
    b_rugosus = _mutate_seq(bac_anc, rng, 0.024, protected_ranges=bac_protected, gc_bias=0.53)
    b_cabrialesii = _mutate_seq(bac_subclade, rng, 0.014, protected_ranges=bac_protected, gc_bias=0.53)
    b_stercoris = _mutate_seq(bac_subclade, rng, 0.011, protected_ranges=bac_protected, gc_bias=0.53)
    isolat_m1 = _mutate_seq(b_stercoris, rng, 0.004, protected_ranges=bac_protected, gc_bias=0.53)[16:-20]

    return [
        {"taxon_name": "Isolat 47", "is_sample_isolate": True, "raw_sequence": isolat_47},
        {"taxon_name": "Isolat 56", "is_sample_isolate": True, "raw_sequence": isolat_56},
        {"taxon_name": "Isolat 58", "is_sample_isolate": True, "raw_sequence": isolat_58},
        {"taxon_name": "Isolat 65", "is_sample_isolate": True, "raw_sequence": isolat_65},
        {"taxon_name": "Isolat M1", "is_sample_isolate": True, "raw_sequence": isolat_m1},
        {"taxon_name": "Streptomyces tritolerans", "is_sample_isolate": False, "raw_sequence": s_tritolerans},
        {"taxon_name": "Streptomyces tendae", "is_sample_isolate": False, "raw_sequence": s_tendae},
        {"taxon_name": "Streptomyces lateritius", "is_sample_isolate": False, "raw_sequence": s_lateritius},
        {"taxon_name": "Streptomyces griseorubens", "is_sample_isolate": False, "raw_sequence": s_griseorubens},
        {"taxon_name": "Streptomyces euryhalinus", "is_sample_isolate": False, "raw_sequence": s_euryhalinus},
        {"taxon_name": "Streptomyces durhamensis", "is_sample_isolate": False, "raw_sequence": s_durhamensis},
        {"taxon_name": "Streptomyces broussonetiae", "is_sample_isolate": False, "raw_sequence": s_broussonetiae},
        {"taxon_name": "Bacillus rugosus", "is_sample_isolate": False, "raw_sequence": b_rugosus},
        {"taxon_name": "Bacillus cabrialesii", "is_sample_isolate": False, "raw_sequence": b_cabrialesii},
        {"taxon_name": "Bacillus stercoris", "is_sample_isolate": False, "raw_sequence": b_stercoris},
    ]


SAMPLE_SEQUENCES: list[dict[str, Any]] = _build_16s_dataset()


def get_sample_dataset() -> dict[str, Any]:
    """Return the 15-taxon 16S rRNA sample dataset plus formatted Multi-FASTA text."""
    fasta_lines: list[str] = []
    sequences: list[dict[str, Any]] = []
    for idx, item in enumerate(SAMPLE_SEQUENCES):
        seq = item["raw_sequence"]
        fasta_lines.append(f">{item['taxon_name']}")
        for start in range(0, len(seq), 80):
            fasta_lines.append(seq[start : start + 80])
        sequences.append(
            {
                "taxon_name": item["taxon_name"],
                "accession_number": None,
                "is_sample_isolate": item["is_sample_isolate"],
                "raw_sequence": seq,
                "sequence_length": len(seq),
                "display_order": idx,
            }
        )
    return {
        "title": "Identifikasi 16S rRNA Streptomyces & Bacillus",
        "gene_marker": "16S rRNA",
        "sequences": sequences,
        "fasta_text": "\n".join(fasta_lines) + "\n",
    }
