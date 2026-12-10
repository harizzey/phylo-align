import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlignJustify,
  CheckCircle2,
  Database,
  Download,
  FileCode2,
  FolderOpen,
  GitFork,
  Grid3x3,
  ImageDown,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import AlignmentViewer from './components/AlignmentViewer';
import CladogramViewer from './components/CladogramViewer';
import SidebarInput from './components/SidebarInput';
import SimilarityMatrix from './components/SimilarityMatrix';
import { apiUrl } from './utils/api';
import { downloadNewick, downloadPng300Dpi, downloadSvg } from './utils/treeExport';

function buildFastaFromSequences(sequences) {
  return sequences
    .map((seq) => {
      const chunks = [];
      const raw = seq.raw_sequence || '';
      for (let i = 0; i < raw.length; i += 80) {
        chunks.push(raw.slice(i, i + 80));
      }
      return `>${seq.taxon_name}\n${chunks.join('\n')}`;
    })
    .join('\n');
}

export default function App() {
  const [projectId, setProjectId] = useState(null);
  const [projectTitle, setProjectTitle] = useState('Analisis Filogenetik 16S rRNA');
  const [fastaText, setFastaText] = useState('');
  const [sequences, setSequences] = useState([]);
  const [distanceModel, setDistanceModel] = useState('p-distance');
  const [treeMethod, setTreeMethod] = useState('NJ');

  const [analysisResult, setAnalysisResult] = useState(null);
  const [activeTab, setActiveTab] = useState('cladogram');
  const [isolateAccent, setIsolateAccent] = useState('#D92D20');

  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  // Saved projects drawer/popover state
  const [savedProjects, setSavedProjects] = useState([]);
  const [isProjectsOpen, setIsProjectsOpen] = useState(false);
  const [isLoadingProjects, setIsLoadingProjects] = useState(false);

  const svgRef = useRef(null);
  const projectsPopoverRef = useRef(null);

  const fetchSavedProjects = useCallback(async () => {
    setIsLoadingProjects(true);
    try {
      const resp = await fetch(apiUrl('/api/projects'));
      if (!resp.ok) return;
      const data = await resp.json();
      setSavedProjects(data.projects || []);
    } catch {
      // Non-fatal if server is temporarily unreachable
    } finally {
      setIsLoadingProjects(false);
    }
  }, []);

  useEffect(() => {
    fetchSavedProjects();
  }, [fetchSavedProjects]);

  useEffect(() => {
    if (!isProjectsOpen) return;
    const handleClickOutside = (e) => {
      if (projectsPopoverRef.current && !projectsPopoverRef.current.contains(e.target)) {
        setIsProjectsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isProjectsOpen]);

  const handleLoadSampleData = async () => {
    setIsLoadingSample(true);
    setValidationError('');
    setStatusMessage('');
    try {
      const resp = await fetch(apiUrl('/api/sample-data'));
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.detail || 'Gagal memuat data contoh 16S rRNA.');
      }
      setProjectId(null);
      setProjectTitle(data.title || 'Identifikasi 16S rRNA Streptomyces & Bacillus');
      setFastaText(data.fasta_text || '');
      setSequences(data.sequences || []);
      setAnalysisResult(null);
      setStatusMessage('Data contoh 15 sekuens 16S rRNA dimuat. Klik "Jalankan Analisis".');
    } catch (err) {
      setValidationError(err.message || 'Gagal menghubungi server backend.');
    } finally {
      setIsLoadingSample(false);
    }
  };

  const handleParseFastaText = async () => {
    if (!fastaText.trim()) return;
    setIsParsing(true);
    setValidationError('');
    setStatusMessage('');
    try {
      const resp = await fetch(apiUrl('/api/parse-fasta'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fasta_text: fastaText }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.detail || 'Format FASTA tidak valid.');
      }

      // Preserve existing sample isolate selections if taxon names match
      const existingFlags = new Map(
        sequences.map((s) => [s.taxon_name.toLowerCase(), Boolean(s.is_sample_isolate)])
      );
      const merged = (data.sequences || []).map((s) => ({
        ...s,
        is_sample_isolate: existingFlags.get(s.taxon_name.toLowerCase()) ?? s.is_sample_isolate,
      }));
      setSequences(merged);
      setStatusMessage(`${merged.length} sekuens berhasil divalidasi.`);
    } catch (err) {
      setValidationError(err.message || 'Gagal memvalidasi FASTA.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleUploadFastaFile = async (file) => {
    setIsParsing(true);
    setValidationError('');
    setStatusMessage('');
    try {
      const rawText = await file.text();
      setFastaText(rawText);

      const formData = new FormData();
      formData.append('file', file);
      const resp = await fetch(apiUrl('/api/parse-fasta'), {
        method: 'POST',
        body: formData,
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.detail || 'Berkas FASTA tidak valid.');
      }
      setProjectId(null);
      setSequences(data.sequences || []);
      setAnalysisResult(null);
      setStatusMessage(`Berkas "${file.name}" dimuat (${data.total_sequences} sekuens).`);
    } catch (err) {
      setValidationError(err.message || 'Gagal memproses berkas FASTA.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleToggleSampleIsolate = (index) => {
    setSequences((prev) =>
      prev.map((item, idx) =>
        idx === index ? { ...item, is_sample_isolate: !item.is_sample_isolate } : item
      )
    );
  };

  const handleToggleAllSamples = (flag) => {
    setSequences((prev) => prev.map((item) => ({ ...item, is_sample_isolate: flag })));
  };

  const handleClearData = () => {
    setProjectId(null);
    setFastaText('');
    setSequences([]);
    setAnalysisResult(null);
    setValidationError('');
    setStatusMessage('');
  };

  const handleRunAnalysis = async () => {
    if (sequences.length < 3) return;
    setIsAnalyzing(true);
    setValidationError('');
    setStatusMessage('');
    try {
      const resp = await fetch(apiUrl('/api/analyze'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sequences,
          distance_model: distanceModel,
          tree_method: treeMethod,
          project_id: projectId,
          project_title: projectTitle.trim() || 'Analisis Filogenetik 16S rRNA',
          gene_marker: '16S rRNA',
          save_project: true,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.detail || 'Analisis filogenetik gagal dijalankan.');
      }

      setProjectId(data.project_id);
      setProjectTitle(data.project_title || projectTitle);
      setAnalysisResult(data);
      setStatusMessage(`Analisis ${data.tree_method} (${data.distance_model}) selesai dalam ${data.elapsed_ms} ms.`);
      fetchSavedProjects();
    } catch (err) {
      setValidationError(err.message || 'Gagal menjalankan analisis di server.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSaveProjectTitle = async () => {
    if (!projectId) return;
    const trimmed = projectTitle.trim();
    if (!trimmed) return;
    try {
      const resp = await fetch(apiUrl(`/api/projects/${projectId}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: trimmed }),
      });
      if (resp.ok) {
        fetchSavedProjects();
      }
    } catch {
      // Non-blocking title sync
    }
  };

  const handleLoadSavedProject = async (id) => {
    setValidationError('');
    try {
      const resp = await fetch(apiUrl(`/api/projects/${id}`));
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.detail || 'Gagal memuat proyek.');
      }
      const proj = data.project;
      const loadedSeqs = data.sequences || [];
      const res = data.analysis_result;

      setProjectId(proj.id);
      setProjectTitle(proj.title);
      setDistanceModel(proj.distance_model);
      setTreeMethod(proj.tree_method);
      setSequences(loadedSeqs);
      setFastaText(buildFastaFromSequences(loadedSeqs));

      if (res) {
        setAnalysisResult({
          project_id: proj.id,
          project_title: proj.title,
          distance_model: proj.distance_model,
          tree_method: proj.tree_method,
          total_sequences: loadedSeqs.length,
          alignment_length: res.alignment_length,
          conserved_sites: res.conserved_sites,
          variable_sites: res.variable_sites,
          aligned_sequences: loadedSeqs,
          similarity_matrix: res.similarity_matrix,
          distance_matrix: res.distance_matrix,
          newick_tree: res.newick_tree,
          tree: res.tree,
          nearest_neighbors: res.nearest_neighbors || [],
        });
      } else {
        setAnalysisResult(null);
      }
      setIsProjectsOpen(false);
      setStatusMessage(`Proyek "${proj.title}" dimuat dari database.`);
    } catch (err) {
      setValidationError(err.message || 'Gagal memuat proyek tersimpan.');
    }
  };

  const handleDeleteSavedProject = async (id, e) => {
    e.stopPropagation();
    try {
      const resp = await fetch(apiUrl(`/api/projects/${id}`), { method: 'DELETE' });
      if (resp.ok) {
        if (projectId === id) {
          setProjectId(null);
        }
        fetchSavedProjects();
      }
    } catch {
      // Ignore network hiccup
    }
  };

  return (
    <div className="min-h-screen w-full lg:h-screen lg:overflow-hidden flex flex-col bg-white text-[#001B3D] overflow-x-hidden">
      {/* Header Bar (flexible on mobile, 56px min-height) */}
      <header className="min-h-[56px] shrink-0 bg-white border-b border-[#E2E8F0] px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        {/* Left: Logo + Editable Project Title */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 basis-[240px]">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-8 h-8 rounded bg-[#001B3D] flex items-center justify-center">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M3 12H9M9 6V18M9 6H15M15 4V8M15 4H21M15 8H21M9 18H21"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  strokeLinecap="square"
                />
                <circle cx="21" cy="4" r="1.8" fill="#60A5FA" />
                <circle cx="21" cy="8" r="1.8" fill="#FFFFFF" />
                <circle cx="21" cy="18" r="1.8" fill="#F87171" />
              </svg>
            </div>
            <div className="leading-tight">
              <span className="text-sm font-bold tracking-tight text-[#001B3D] block">
                PhyloAlign
              </span>
              <span className="text-[10px] font-medium text-[#64748B] hidden sm:block">
                16S rRNA Workspace
              </span>
            </div>
          </div>

          <span className="h-5 w-px bg-[#E2E8F0] shrink-0 hidden sm:inline-block" />

          <input
            type="text"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            onBlur={handleSaveProjectTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
            aria-label="Judul Proyek"
            className="flex-1 min-w-[120px] max-w-full sm:max-w-xs md:max-w-sm rounded border border-transparent hover:border-[#CBD5E1] focus:border-[#0065E1] focus:bg-white bg-[#F8FAFC] px-2.5 py-1 text-xs font-semibold text-[#001B3D] focus:outline-none truncate transition-colors"
          />
        </div>

        {/* Right: Saved Projects + Sample Data + Quick Exports */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Saved Projects Dropdown */}
          <div className="relative" ref={projectsPopoverRef}>
            <button
              type="button"
              onClick={() => {
                const nextOpen = !isProjectsOpen;
                setIsProjectsOpen(nextOpen);
                if (nextOpen) fetchSavedProjects();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] rounded text-[#001B3D] hover:border-[#0065E1] hover:text-[#0065E1] transition-colors cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Proyek Tersimpan</span>
              <span className="font-mono text-[10.5px] px-1.5 py-0.2 rounded bg-[#F1F5F9] text-[#475569]">
                {savedProjects.length}
              </span>
            </button>

            {isProjectsOpen ? (
              <div className="absolute right-0 mt-1.5 w-[min(92vw,384px)] bg-white border border-[#CBD5E1] rounded z-50 overflow-hidden">
                <div className="px-3 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#001B3D]">
                    Riwayat Proyek SQLite
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsProjectsOpen(false)}
                    className="text-[#64748B] hover:text-[#001B3D] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-[#F1F5F9]">
                  {isLoadingProjects ? (
                    <div className="p-4 text-center text-xs text-[#64748B] flex items-center justify-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Memuat daftar proyek...
                    </div>
                  ) : savedProjects.length === 0 ? (
                    <div className="p-4 text-center text-xs text-[#64748B]">
                      Belum ada analisis yang tersimpan.
                    </div>
                  ) : (
                    savedProjects.map((proj) => (
                      <div
                        key={proj.id}
                        onClick={() => handleLoadSavedProject(proj.id)}
                        className={`px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          projectId === proj.id ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#001B3D] truncate">
                            {proj.title}
                          </div>
                          <div className="text-[11px] font-mono text-[#64748B] mt-0.5">
                            {proj.tree_method} &middot; {proj.distance_model} &middot;{' '}
                            {proj.sequence_count} taksa
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteSavedProject(proj.id, e)}
                          title="Hapus proyek"
                          className="p-1.5 rounded text-[#64748B] hover:text-[#D92D20] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={handleLoadSampleData}
            disabled={isLoadingSample || isAnalyzing}
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-[#F8FAFC] border border-[#CBD5E1] rounded text-[#001B3D] hover:border-[#0065E1] hover:text-[#0065E1] transition-colors cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 text-[#0065E1]" />
            Muat Data Contoh (16S rRNA)
          </button>

          {analysisResult ? (
            <div className="flex items-center gap-1 sm:border-l border-[#E2E8F0] sm:pl-2">
              <button
                type="button"
                onClick={() => downloadSvg(svgRef.current, projectTitle)}
                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] rounded text-[#001B3D] hover:border-[#0065E1] hover:text-[#0065E1] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>SVG</span>
              </button>
              <button
                type="button"
                onClick={() => downloadPng300Dpi(svgRef.current, projectTitle, 3)}
                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] rounded text-[#001B3D] hover:border-[#0065E1] hover:text-[#0065E1] cursor-pointer"
              >
                <ImageDown className="w-3.5 h-3.5" />
                <span>PNG</span>
              </button>
              <button
                type="button"
                onClick={() => downloadNewick(analysisResult.newick_tree, projectTitle)}
                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] rounded text-[#001B3D] hover:border-[#0065E1] hover:text-[#0065E1] cursor-pointer"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                <span>.nwk</span>
              </button>
            </div>
          ) : null}
        </div>
      </header>

      {/* Main 2-Zone Body: Stacked on mobile/tablet, Side-by-side on desktop */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 lg:overflow-hidden">
        <SidebarInput
          fastaText={fastaText}
          onFastaTextChange={setFastaText}
          sequences={sequences}
          onToggleSampleIsolate={handleToggleSampleIsolate}
          onToggleAllSamples={handleToggleAllSamples}
          onParseFastaText={handleParseFastaText}
          onUploadFastaFile={handleUploadFastaFile}
          onLoadSampleData={handleLoadSampleData}
          onClearData={handleClearData}
          distanceModel={distanceModel}
          onDistanceModelChange={setDistanceModel}
          treeMethod={treeMethod}
          onTreeMethodChange={setTreeMethod}
          onRunAnalysis={handleRunAnalysis}
          isParsing={isParsing}
          isAnalyzing={isAnalyzing}
          isLoadingSample={isLoadingSample}
          validationError={validationError}
          isolateAccent={isolateAccent}
        />

        {/* Center Workspace */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-white">
          {/* Tab Bar */}
          <div className="min-h-[44px] shrink-0 px-3 sm:px-4 border-b border-[#E2E8F0] bg-white flex flex-wrap items-center justify-between gap-2">
            <nav
              className="flex items-center gap-1 overflow-x-auto max-w-full"
              aria-label="Tab Visualisasi"
            >
              <button
                type="button"
                onClick={() => setActiveTab('cladogram')}
                className={`shrink-0 whitespace-nowrap py-2.5 px-3 inline-flex items-center gap-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'cladogram'
                    ? 'border-[#0065E1] text-[#0065E1]'
                    : 'border-transparent text-[#64748B] hover:text-[#001B3D]'
                }`}
              >
                <GitFork className="w-3.5 h-3.5" />
                Kladogram
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('alignment')}
                className={`shrink-0 whitespace-nowrap py-2.5 px-3 inline-flex items-center gap-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'alignment'
                    ? 'border-[#0065E1] text-[#0065E1]'
                    : 'border-transparent text-[#64748B] hover:text-[#001B3D]'
                }`}
              >
                <AlignJustify className="w-3.5 h-3.5" />
                Sequence Alignment Viewer
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('matrix')}
                className={`shrink-0 whitespace-nowrap py-2.5 px-3 inline-flex items-center gap-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'matrix'
                    ? 'border-[#0065E1] text-[#0065E1]'
                    : 'border-transparent text-[#64748B] hover:text-[#001B3D]'
                }`}
              >
                <Grid3x3 className="w-3.5 h-3.5" />
                Matriks Kemiripan (% Identity)
              </button>
            </nav>

            {statusMessage ? (
              <div className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-medium text-[#00956E]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-xs">{statusMessage}</span>
              </div>
            ) : null}
          </div>

          {/* Tab Body */}
          {!analysisResult ? (
            <div className="flex-1 flex items-center justify-center p-4 sm:p-8 bg-white">
              <div className="max-w-lg w-full border border-[#E2E8F0] rounded bg-[#F8FAFC] p-4 sm:p-6 space-y-4">
                <div className="space-y-1">
                  <span className="inline-block font-mono text-[10.5px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-[#DBEAFE] text-[#1E40AF]">
                    Clean Scientific Workspace
                  </span>
                  <h1 className="text-base font-bold text-[#001B3D] pt-1">
                    Siap Merekonstruksi Pohon Filogenetik 16S rRNA
                  </h1>
                  <p className="text-xs leading-relaxed text-[#475569]">
                    Unggah berkas Multi-FASTA di panel kiri atau muat dataset contoh{' '}
                    <span className="italic">Streptomyces</span> &amp;{' '}
                    <span className="italic">Bacillus</span>, tandai isolat uji Anda, lalu jalankan
                    analisis MSA dan Neighbor-Joining / UPGMA.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                  <div className="bg-white border border-[#E2E8F0] rounded p-2.5">
                    <div className="font-mono font-semibold text-[#0065E1]">01</div>
                    <div className="font-semibold text-[#001B3D] mt-0.5">Input FASTA</div>
                    <div className="text-[#64748B]">Validasi IUPAC &amp; min. 3 taksa</div>
                  </div>
                  <div className="bg-white border border-[#E2E8F0] rounded p-2.5">
                    <div className="font-mono font-semibold text-[#0065E1]">02</div>
                    <div className="font-semibold text-[#001B3D] mt-0.5">MSA &amp; Matriks</div>
                    <div className="text-[#64748B]">Star alignment &amp; K2P / p-distance</div>
                  </div>
                  <div className="bg-white border border-[#E2E8F0] rounded p-2.5">
                    <div className="font-mono font-semibold text-[#0065E1]">03</div>
                    <div className="font-semibold text-[#001B3D] mt-0.5">Ekspor Publikasi</div>
                    <div className="text-[#64748B]">SVG vektor, PNG 300 DPI, .nwk</div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleLoadSampleData}
                    disabled={isLoadingSample}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded bg-[#0065E1] hover:bg-[#0052BA] text-white transition-colors cursor-pointer"
                  >
                    {isLoadingSample ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Database className="w-3.5 h-3.5" />
                    )}
                    Muat Data Contoh (16S rRNA)
                  </button>
                  {sequences.length >= 3 ? (
                    <button
                      type="button"
                      onClick={handleRunAnalysis}
                      disabled={isAnalyzing}
                      className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded border border-[#001B3D] bg-white hover:bg-[#F1F5F9] text-[#001B3D] transition-colors cursor-pointer"
                    >
                      Jalankan Analisis ({sequences.length} sekuens)
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0">
              {/* Keep CladogramViewer mounted so Header SVG/PNG exports work from any tab */}
              <div className={activeTab === 'cladogram' ? 'flex-1 flex flex-col min-h-0' : 'hidden'}>
                <CladogramViewer
                  svgRef={svgRef}
                  treeData={analysisResult.tree}
                  newickTree={analysisResult.newick_tree}
                  distanceModel={analysisResult.distance_model}
                  treeMethod={analysisResult.tree_method}
                  projectTitle={projectTitle}
                  isolateAccent={isolateAccent}
                  onIsolateAccentChange={setIsolateAccent}
                />
              </div>

              {activeTab === 'alignment' ? (
                <AlignmentViewer
                  alignedSequences={analysisResult.aligned_sequences}
                  alignmentLength={analysisResult.alignment_length}
                  conservedSites={analysisResult.conserved_sites}
                  variableSites={analysisResult.variable_sites}
                  isolateAccent={isolateAccent}
                />
              ) : null}

              {activeTab === 'matrix' ? (
                <SimilarityMatrix
                  similarityMatrix={analysisResult.similarity_matrix}
                  distanceMatrix={analysisResult.distance_matrix}
                  alignedSequences={analysisResult.aligned_sequences}
                  nearestNeighbors={analysisResult.nearest_neighbors}
                  distanceModel={analysisResult.distance_model}
                  isolateAccent={isolateAccent}
                />
              ) : null}
            </div>
          )}

          {/* Bottom Statistics & Closest Match Summary Panel */}
          {analysisResult ? (
            <footer className="shrink-0 bg-[#F8FAFC] border-t border-[#E2E8F0] px-3 sm:px-4 py-2.5 space-y-2.5">
              {/* 4 Key Alignment Metrics */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                <div className="bg-white border border-[#E2E8F0] rounded px-2.5 py-1.5">
                  <span className="text-[#64748B] text-[11px] block">Total Sekuens</span>
                  <span className="font-mono font-bold text-[#001B3D]">
                    {analysisResult.total_sequences} taksa
                  </span>
                </div>
                <div className="bg-white border border-[#E2E8F0] rounded px-2.5 py-1.5">
                  <span className="text-[#64748B] text-[11px] block">Aligned Sites</span>
                  <span className="font-mono font-bold text-[#001B3D]">
                    {analysisResult.alignment_length} bp
                  </span>
                </div>
                <div className="bg-white border border-[#E2E8F0] rounded px-2.5 py-1.5">
                  <span className="text-[#64748B] text-[11px] block">Situs Lestari (Conserved)</span>
                  <span className="font-mono font-bold text-[#166534]">
                    {analysisResult.conserved_sites}
                  </span>
                </div>
                <div className="bg-white border border-[#E2E8F0] rounded px-2.5 py-1.5">
                  <span className="text-[#64748B] text-[11px] block">Situs Variabel</span>
                  <span className="font-mono font-bold text-[#D92D20]">
                    {analysisResult.variable_sites}
                  </span>
                </div>
              </div>

              {/* Closest Match Cards for Sample Isolates */}
              {analysisResult.nearest_neighbors && analysisResult.nearest_neighbors.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                  {analysisResult.nearest_neighbors.map((nn) => (
                    <div
                      key={nn.isolate_name}
                      className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2 min-w-0"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-bold shrink-0" style={{ color: isolateAccent }}>
                          {nn.isolate_name}
                        </span>
                        <span className="text-[#64748B] shrink-0">&rarr;</span>
                        <span
                          className={`truncate ${
                            nn.closest_is_sample ? 'font-bold' : 'italic font-medium text-[#001B3D]'
                          }`}
                          title={nn.closest_species}
                        >
                          {nn.closest_species}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono font-semibold text-[#166534] bg-[#DCFCE7] px-1.5 py-0.5 rounded">
                        {Number(nn.identity_percent).toFixed(2)}%
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
            </footer>
          ) : null}
        </main>
      </div>
    </div>
  );
}
