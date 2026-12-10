import { useEffect, useMemo, useRef, useState } from 'react';
import { Filter, Search } from 'lucide-react';

const BASE_STYLES = {
  A: { bg: '#DCFCE7', text: '#166534' },
  T: { bg: '#FEE2E2', text: '#991B1B' },
  C: { bg: '#DBEAFE', text: '#1E40AF' },
  G: { bg: '#FEF3C7', text: '#92400E' },
  '-': { bg: '#F1F5F9', text: '#64748B' },
};

const AMBIGUITY_STYLE = { bg: '#F3E8FF', text: '#6B21A8' };

const CELL_WIDTH = 20;
const OVERSCAN = 18;

export default function AlignmentViewer({
  alignedSequences,
  alignmentLength,
  conservedSites,
  variableSites,
  isolateAccent,
}) {
  const [mutationsOnly, setMutationsOnly] = useState(false);
  const [jumpPos, setJumpPos] = useState('');
  const [scrollLeft, setScrollLeft] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(900);
  const scrollContainerRef = useRef(null);

  // Precompute per-column conservation & variation metadata once per alignment
  const columns = useMemo(() => {
    if (!alignedSequences || alignedSequences.length === 0 || !alignmentLength) {
      return [];
    }
    const seqStrings = alignedSequences.map((s) => s.aligned_sequence || '');
    const n = seqStrings.length;
    const cols = new Array(alignmentLength);

    for (let col = 0; col < alignmentLength; col++) {
      const first = seqStrings[0][col] || '-';
      let allSame = first !== '-' && 'ATCG'.includes(first);
      const nonGapSet = new Set();
      if (first !== '-') nonGapSet.add(first);

      for (let row = 1; row < n; row++) {
        const ch = seqStrings[row][col] || '-';
        if (ch !== first || ch === '-' || !'ATCG'.includes(ch)) {
          allSame = false;
        }
        if (ch !== '-') {
          nonGapSet.add(ch);
        }
      }

      cols[col] = {
        colIdx: col,
        pos: col + 1,
        isConserved: allSame,
        isVariable: nonGapSet.size > 1,
      };
    }
    return cols;
  }, [alignedSequences, alignmentLength]);

  const visibleColumns = useMemo(() => {
    if (!mutationsOnly) return columns;
    return columns.filter((c) => c.isVariable);
  }, [columns, mutationsOnly]);

  // Measure container width so horizontal virtualization only renders visible columns
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const updateWidth = () => setViewportWidth(el.clientWidth || 900);
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Reset scroll when switching filter mode
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollLeft = 0;
    }
    setScrollLeft(0);
  }, [mutationsOnly, alignmentLength]);

  const handleJumpPosition = (e) => {
    e.preventDefault();
    const posNum = Number(jumpPos);
    if (!Number.isFinite(posNum) || posNum < 1 || visibleColumns.length === 0) return;
    const targetIdx = visibleColumns.findIndex((c) => c.pos >= posNum);
    const resolvedIdx = targetIdx === -1 ? visibleColumns.length - 1 : targetIdx;
    if (scrollContainerRef.current) {
      const targetLeft = Math.max(0, resolvedIdx * CELL_WIDTH - 120);
      scrollContainerRef.current.scrollLeft = targetLeft;
      setScrollLeft(targetLeft);
    }
  };

  if (!alignedSequences || alignedSequences.length === 0) {
    return null;
  }

  const labelWidth = viewportWidth < 640 ? 140 : 220;
  const totalCols = visibleColumns.length;
  const visibleTrackWidth = Math.max(180, viewportWidth - labelWidth);
  const startIdx = Math.max(0, Math.floor(scrollLeft / CELL_WIDTH) - OVERSCAN);
  const endIdx = Math.min(totalCols, Math.ceil((scrollLeft + visibleTrackWidth) / CELL_WIDTH) + OVERSCAN);

  const sliceCols = visibleColumns.slice(startIdx, endIdx);
  const leftPad = startIdx * CELL_WIDTH;
  const rightPad = Math.max(0, (totalCols - endIdx) * CELL_WIDTH);
  const totalTrackWidth = totalCols * CELL_WIDTH;

  return (
    <div className="w-full max-w-full flex-1 flex flex-col min-h-0 bg-white">
      {/* Toolbar Alignment */}
      <div className="px-3 sm:px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="inline-flex flex-wrap rounded border border-[#CBD5E1] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setMutationsOnly(false)}
              className={`px-2.5 py-1 text-xs font-semibold rounded-[3px] transition-colors cursor-pointer ${
                !mutationsOnly
                  ? 'bg-[#0065E1] text-white'
                  : 'text-[#475569] hover:text-[#001B3D]'
              }`}
            >
              Semua Situs ({alignmentLength} bp)
            </button>
            <button
              type="button"
              onClick={() => setMutationsOnly(true)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-[3px] transition-colors cursor-pointer ${
                mutationsOnly
                  ? 'bg-[#0065E1] text-white'
                  : 'text-[#475569] hover:text-[#001B3D]'
              }`}
            >
              <Filter className="w-3 h-3" />
              Hanya Situs Mutasi ({variableSites})
            </button>
          </div>

          <form onSubmit={handleJumpPosition} className="inline-flex items-center gap-1.5">
            <div className="relative">
              <Search className="w-3 h-3 text-[#64748B] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="number"
                min={1}
                max={alignmentLength}
                value={jumpPos}
                onChange={(e) => setJumpPos(e.target.value)}
                placeholder="Posisi bp..."
                className="w-28 rounded border border-[#CBD5E1] bg-white pl-6 pr-2 py-1 font-mono text-xs text-[#001B3D] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0065E1]"
              />
            </div>
            <button
              type="submit"
              className="px-2 py-1 text-xs font-medium bg-white border border-[#CBD5E1] rounded text-[#001B3D] hover:border-[#0065E1] hover:text-[#0065E1] transition-colors cursor-pointer"
            >
              Lompat
            </button>
          </form>
        </div>

        {/* Base Color Legend */}
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
          {Object.entries(BASE_STYLES).map(([base, st]) => (
            <span
              key={base}
              style={{ backgroundColor: st.bg, color: st.text }}
              className="inline-flex items-center justify-center w-6 h-5 rounded font-semibold border border-[#E2E8F0]"
            >
              {base}
            </span>
          ))}
          <span className="text-[#64748B] font-sans ml-1">
            <strong className="font-mono text-[#001B3D]">*</strong> Lestari ({conservedSites}) &middot;{' '}
            <strong className="font-mono text-[#D92D20]">&bull;</strong> Mutasi ({variableSites})
          </span>
        </div>
      </div>

      {/* Scrollable Virtualized Matrix */}
      {totalCols === 0 ? (
        <div className="flex-1 flex items-center justify-center p-8 text-sm text-[#64748B]">
          Tidak ada situs variabel ditemukan pada kesejajaran ini (seluruh basa identik).
        </div>
      ) : (
        <div
          ref={scrollContainerRef}
          onScroll={(e) => setScrollLeft(e.currentTarget.scrollLeft)}
          className="w-full max-w-full flex-1 overflow-auto bg-white"
        >
          <div style={{ width: labelWidth + totalTrackWidth }} className="min-w-full">
            {/* Sticky Header: Position Ruler + Conservation Strip */}
            <div className="sticky top-0 z-20 bg-[#F8FAFC] border-b border-[#E2E8F0]">
              {/* Ruler Row */}
              <div className="flex items-center h-7 border-b border-[#E2E8F0]">
                <div
                  style={{ width: labelWidth }}
                  className="sticky left-0 z-30 shrink-0 h-full px-2.5 sm:px-3 flex items-center justify-between bg-[#F8FAFC] border-r border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#475569]"
                >
                  <span>Takson</span>
                  <span className="font-mono text-[10px] text-[#64748B] hidden sm:inline">Pos (bp)</span>
                </div>
                <div className="flex h-full" style={{ width: totalTrackWidth }}>
                  {leftPad > 0 ? <div style={{ width: leftPad, flexShrink: 0 }} /> : null}
                  {sliceCols.map((col) => {
                    const showTick = col.pos === 1 || col.pos % 10 === 0 || mutationsOnly;
                    return (
                      <div
                        key={`ruler-${col.colIdx}`}
                        style={{ width: CELL_WIDTH }}
                        className="shrink-0 h-full flex items-end justify-center pb-1 font-mono text-[10px] text-[#475569] border-r border-[#F1F5F9]"
                      >
                        {showTick ? col.pos : ''}
                      </div>
                    );
                  })}
                  {rightPad > 0 ? <div style={{ width: rightPad, flexShrink: 0 }} /> : null}
                </div>
              </div>

              {/* Consensus / Conservation Row */}
              <div className="flex items-center h-5 bg-white">
                <div
                  style={{ width: labelWidth }}
                  className="sticky left-0 z-30 shrink-0 h-full px-2.5 sm:px-3 flex items-center bg-[#F8FAFC] border-r border-[#E2E8F0] text-[10.5px] font-medium text-[#64748B] truncate"
                >
                  Status (* / &bull;)
                </div>
                <div className="flex h-full" style={{ width: totalTrackWidth }}>
                  {leftPad > 0 ? <div style={{ width: leftPad, flexShrink: 0 }} /> : null}
                  {sliceCols.map((col) => (
                    <div
                      key={`cons-${col.colIdx}`}
                      style={{ width: CELL_WIDTH }}
                      className={`shrink-0 h-full flex items-center justify-center font-mono text-[11px] font-bold border-r border-[#F1F5F9] ${
                        col.isVariable
                          ? 'bg-[#FEF2F2] text-[#D92D20]'
                          : col.isConserved
                            ? 'text-[#001B3D]'
                            : 'text-[#94A3B8]'
                      }`}
                    >
                      {col.isVariable ? '•' : col.isConserved ? '*' : ''}
                    </div>
                  ))}
                  {rightPad > 0 ? <div style={{ width: rightPad, flexShrink: 0 }} /> : null}
                </div>
              </div>
            </div>

            {/* Aligned Sequence Rows */}
            <div className="divide-y divide-[#E2E8F0]">
              {alignedSequences.map((seq) => {
                const isSample = Boolean(seq.is_sample_isolate);
                const alignedStr = seq.aligned_sequence || '';
                return (
                  <div key={seq.taxon_name} className="flex items-center h-7 hover:bg-[#F8FAFC]">
                    <div
                      style={{ width: labelWidth }}
                      className="sticky left-0 z-10 shrink-0 h-full px-2.5 sm:px-3 flex items-center justify-between gap-2 bg-white border-r border-[#E2E8F0]"
                    >
                      <span
                        className={`text-xs truncate ${
                          isSample ? 'font-bold' : 'italic font-medium text-[#001B3D]'
                        }`}
                        style={isSample ? { color: isolateAccent } : undefined}
                        title={seq.taxon_name}
                      >
                        {seq.taxon_name}
                      </span>
                      {isSample ? (
                        <span
                          className="shrink-0 w-2 h-2 rounded-full"
                          style={{ backgroundColor: isolateAccent }}
                          title="Isolat Uji"
                        />
                      ) : null}
                    </div>

                    <div className="flex h-full" style={{ width: totalTrackWidth }}>
                      {leftPad > 0 ? <div style={{ width: leftPad, flexShrink: 0 }} /> : null}
                      {sliceCols.map((col) => {
                        const ch = alignedStr[col.colIdx] || '-';
                        const st = BASE_STYLES[ch] || AMBIGUITY_STYLE;
                        return (
                          <div
                            key={`${seq.taxon_name}-${col.colIdx}`}
                            style={{
                              width: CELL_WIDTH,
                              backgroundColor: st.bg,
                              color: st.text,
                            }}
                            className={`shrink-0 h-full flex items-center justify-center font-mono text-[12px] font-semibold border-r border-white/70 ${
                              col.isVariable ? 'ring-inset ring-1 ring-[#001B3D]/10' : ''
                            }`}
                          >
                            {ch}
                          </div>
                        );
                      })}
                      {rightPad > 0 ? <div style={{ width: rightPad, flexShrink: 0 }} /> : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
