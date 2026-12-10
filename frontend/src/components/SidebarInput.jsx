import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Database,
  FileUp,
  FlaskConical,
  Loader2,
  Play,
  SlidersHorizontal,
  Square,
  Trash2,
} from 'lucide-react';

export default function SidebarInput({
  fastaText,
  onFastaTextChange,
  sequences,
  onToggleSampleIsolate,
  onToggleAllSamples,
  onParseFastaText,
  onUploadFastaFile,
  onLoadSampleData,
  onClearData,
  distanceModel,
  onDistanceModelChange,
  treeMethod,
  onTreeMethodChange,
  onRunAnalysis,
  isParsing,
  isAnalyzing,
  isLoadingSample,
  validationError,
  isolateAccent,
}) {
  const fileInputRef = useRef(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(true);
  const [isMobileParamsOpen, setIsMobileParamsOpen] = useState(true);

  const sampleCount = sequences.filter((s) => s.is_sample_isolate).length;
  const canAnalyze = sequences.length >= 3 && !isAnalyzing && !isParsing;

  const handleAnalyzeClick = () => {
    if (!canAnalyze) return;
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsMobileSidebarOpen(false);
    }
    onRunAnalysis();
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragActive) setIsDragActive(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      onUploadFastaFile(file);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFastaFile(file);
      e.target.value = '';
    }
  };

  return (
    <aside className="w-full lg:w-80 lg:shrink-0 bg-[#F8FAFC] border-b lg:border-b-0 lg:border-r border-[#E2E8F0] flex flex-col lg:h-full min-h-0">
      {/* Mobile Sidebar Header Toggle (< 1024px) */}
      <div className="lg:hidden px-3 py-2.5 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#0065E1] shrink-0" />
          <span className="text-xs font-semibold text-[#001B3D] truncate">
            Input Sekuens &amp; Parameter
          </span>
          <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] shrink-0">
            {sequences.length} taksa
          </span>
        </div>
        <button
          type="button"
          onClick={() => setIsMobileSidebarOpen((prev) => !prev)}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded border border-[#CBD5E1] bg-[#F8FAFC] text-[#001B3D] hover:border-[#0065E1] cursor-pointer shrink-0"
        >
          {isMobileSidebarOpen ? (
            <>
              Lipat
              <ChevronUp className="w-3.5 h-3.5" />
            </>
          ) : (
            <>
              Buka
              <ChevronDown className="w-3.5 h-3.5" />
            </>
          )}
        </button>
      </div>

      <div
        className={`${
          isMobileSidebarOpen ? 'flex-1' : 'hidden lg:block lg:flex-1'
        } lg:overflow-y-auto p-3 sm:p-4 space-y-4`}
      >
        {/* Section 1: Multi-FASTA Input */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
              1. Input Sekuens (Multi-FASTA)
            </h2>
            {sequences.length > 0 ? (
              <button
                type="button"
                onClick={onClearData}
                title="Bersihkan input dan daftar takson"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B] hover:text-[#D92D20] transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Reset
              </button>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onLoadSampleData}
            disabled={isLoadingSample || isAnalyzing}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#001B3D] bg-white border border-[#CBD5E1] rounded hover:border-[#0065E1] hover:text-[#0065E1] transition-colors disabled:opacity-60 cursor-pointer"
          >
            {isLoadingSample ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0065E1]" />
            ) : (
              <Database className="w-3.5 h-3.5 text-[#0065E1]" />
            )}
            Muat Data Contoh (16S rRNA)
          </button>

          {/* Drag & Drop File Zone */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`rounded border border-dashed px-3 py-3 text-center transition-colors cursor-pointer ${
              isDragActive
                ? 'border-[#0065E1] bg-[#EFF6FF]'
                : 'border-[#CBD5E1] bg-white hover:border-[#94A3B8]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".fasta,.fa,.fna,.txt"
              onChange={handleFileChange}
              className="hidden"
            />
            <FileUp
              className={`w-4 h-4 mx-auto mb-1 ${
                isDragActive ? 'text-[#0065E1]' : 'text-[#64748B]'
              }`}
            />
            <p className="text-xs font-medium text-[#001B3D]">
              Seret file <span className="font-mono">.fasta</span> / <span className="font-mono">.fa</span> ke sini
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">
              atau klik untuk memilih berkas lokal
            </p>
          </div>

          {/* Raw FASTA Textarea */}
          <div className="space-y-1.5">
            <label htmlFor="fasta-textarea" className="block text-[11px] font-medium text-[#475569]">
              Atau tempel teks Multi-FASTA:
            </label>
            <textarea
              id="fasta-textarea"
              value={fastaText}
              onChange={(e) => onFastaTextChange(e.target.value)}
              placeholder={'>Isolat_47\nAGAGTTTGATCCTGGCTCAG...\n>Streptomyces_durhamensis\nAGAGTTTGATCCTGGCTCAG...'}
              rows={5}
              spellCheck={false}
              className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-2 font-mono text-[11px] leading-relaxed text-[#001B3D] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0065E1] resize-y"
            />
            <button
              type="button"
              onClick={onParseFastaText}
              disabled={isParsing || !fastaText.trim()}
              className="w-full py-1.5 px-3 text-xs font-medium rounded border border-[#CBD5E1] bg-white text-[#001B3D] hover:bg-[#F1F5F9] hover:border-[#94A3B8] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {isParsing ? <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0065E1]" /> : null}
              Validasi &amp; Muat Sekuens FASTA
            </button>
          </div>

          {/* Validation Error Alert */}
          {validationError ? (
            <div
              role="alert"
              className="rounded border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-xs text-[#991B1B] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-[#D92D20] mt-0.5" />
              <span className="leading-snug break-words">{validationError}</span>
            </div>
          ) : null}
        </section>

        {/* Section 2 & 3: Collapsible on Mobile for Taxon List & Parameters */}
        <div className="border-t border-[#E2E8F0] pt-3 space-y-3">
          <button
            type="button"
            onClick={() => setIsMobileParamsOpen((prev) => !prev)}
            className="lg:hidden w-full flex items-center justify-between px-2.5 py-1.5 rounded border border-[#E2E8F0] bg-white text-xs font-semibold text-[#001B3D] cursor-pointer"
          >
            <span>
              Daftar Takson ({sequences.length}) &amp; Parameter ({treeMethod})
            </span>
            {isMobileParamsOpen ? (
              <ChevronUp className="w-3.5 h-3.5 text-[#64748B]" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
            )}
          </button>

          <div className={isMobileParamsOpen ? 'space-y-4' : 'hidden lg:block space-y-4'}>
        {/* Section 2: Taxon List & Sample Tagging */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
              2. Daftar Takson &amp; Isolat Uji
            </h2>
            <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0] text-[#001B3D]">
              {sequences.length} taksa
            </span>
          </div>

          {sequences.length === 0 ? (
            <div className="rounded border border-[#E2E8F0] bg-white px-3 py-4 text-center text-xs text-[#64748B]">
              Belum ada sekuens tervalidasi. Unggah file FASTA atau muat data contoh 16S rRNA.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-[11px] text-[#475569]">
                <span className="inline-flex items-center gap-1 font-medium">
                  <FlaskConical className="w-3 h-3" style={{ color: isolateAccent }} />
                  {sampleCount} Isolat Sampel ditandai
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleAllSamples(false)}
                    className="text-[#64748B] hover:text-[#001B3D] underline cursor-pointer"
                  >
                    Bersihkan
                  </button>
                </div>
              </div>

              <div className="max-h-[235px] overflow-y-auto rounded border border-[#E2E8F0] bg-white divide-y divide-[#F1F5F9]">
                {sequences.map((seq, idx) => {
                  const isSample = Boolean(seq.is_sample_isolate);
                  return (
                    <label
                      key={seq.taxon_name}
                      style={isSample ? { backgroundColor: `${isolateAccent}12` } : undefined}
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs cursor-pointer transition-colors ${
                        isSample ? '' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSample}
                          onChange={() => onToggleSampleIsolate(idx)}
                          className="sr-only"
                        />
                        {isSample ? (
                          <CheckSquare
                            className="w-4 h-4 shrink-0"
                            style={{ color: isolateAccent }}
                          />
                        ) : (
                          <Square className="w-4 h-4 shrink-0 text-[#94A3B8]" />
                        )}
                        <span
                          className={`truncate ${
                            isSample
                              ? 'font-bold'
                              : 'italic font-medium text-[#001B3D]'
                          }`}
                          style={isSample ? { color: isolateAccent } : undefined}
                          title={seq.taxon_name}
                        >
                          {seq.taxon_name}
                        </span>
                      </span>
                      <span className="shrink-0 flex items-center gap-1.5">
                        {isSample ? (
                          <span
                            className="text-[10px] font-semibold px-1.5 py-0.5 rounded text-white"
                            style={{ backgroundColor: isolateAccent }}
                          >
                            Uji
                          </span>
                        ) : null}
                        <span className="font-mono text-[10.5px] text-[#64748B]">
                          {seq.sequence_length} bp
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* Section 3: Analysis Configuration */}
        <section className="space-y-2.5 border-t border-[#E2E8F0] pt-3.5">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
            3. Parameter Analisis
          </h2>

          <div className="space-y-2">
            <div>
              <label
                htmlFor="distance-model-select"
                className="block text-[11px] font-medium text-[#475569] mb-1"
              >
                Model Jarak Evolusi
              </label>
              <select
                id="distance-model-select"
                value={distanceModel}
                onChange={(e) => onDistanceModelChange(e.target.value)}
                className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#001B3D] focus:outline-none focus:border-[#0065E1]"
              >
                <option value="p-distance">p-distance (Proporsi Perbedaan)</option>
                <option value="kimura_2p">Kimura 2-Parameter (K2P)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="tree-method-select"
                className="block text-[11px] font-medium text-[#475569] mb-1"
              >
                Metode Rekonstruksi Pohon
              </label>
              <select
                id="tree-method-select"
                value={treeMethod}
                onChange={(e) => onTreeMethodChange(e.target.value)}
                className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#001B3D] focus:outline-none focus:border-[#0065E1]"
              >
                <option value="NJ">Neighbor-Joining (NJ)</option>
                <option value="UPGMA">UPGMA</option>
              </select>
            </div>
          </div>
        </section>
          </div>
        </div>
      </div>

      {/* Primary Action Footer */}
      <div
        className={`${
          isMobileSidebarOpen ? 'block' : 'hidden lg:block'
        } p-3 sm:p-4 border-t border-[#E2E8F0] bg-[#F8FAFC]`}
      >
        <button
          type="button"
          onClick={handleAnalyzeClick}
          disabled={!canAnalyze}
          className="w-full py-2.5 px-4 rounded bg-[#0065E1] hover:bg-[#0052BA] disabled:bg-[#94A3B8] text-white text-xs font-semibold tracking-wide inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
        >
          {isAnalyzing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Menjalankan MSA &amp; Pohon...
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current" />
              Jalankan Analisis
            </>
          )}
        </button>
        {sequences.length > 0 && sequences.length < 3 ? (
          <p className="text-[11px] text-[#D92D20] mt-1.5 text-center">
            Minimal 3 sekuens diperlukan ({sequences.length}/3).
          </p>
        ) : null}
      </div>
    </aside>
  );
}
