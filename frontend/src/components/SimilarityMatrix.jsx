import { useState } from 'react';
import { Award } from 'lucide-react';

function getIdentityCellStyle(val, isDiagonal) {
  if (isDiagonal) {
    return { bg: '#F1F5F9', text: '#001B3D', fontWeight: 700 };
  }
  if (val >= 99.0) {
    return { bg: '#DCFCE7', text: '#166534', fontWeight: 700 };
  }
  if (val >= 95.0) {
    return { bg: '#DBEAFE', text: '#1E40AF', fontWeight: 600 };
  }
  if (val >= 85.0) {
    return { bg: '#FEF3C7', text: '#92400E', fontWeight: 500 };
  }
  return { bg: '#FFFFFF', text: '#475569', fontWeight: 400 };
}

function getDistanceCellStyle(val, isDiagonal) {
  if (isDiagonal) {
    return { bg: '#F1F5F9', text: '#001B3D', fontWeight: 700 };
  }
  if (val <= 0.01) {
    return { bg: '#DCFCE7', text: '#166534', fontWeight: 700 };
  }
  if (val <= 0.05) {
    return { bg: '#DBEAFE', text: '#1E40AF', fontWeight: 600 };
  }
  if (val <= 0.15) {
    return { bg: '#FEF3C7', text: '#92400E', fontWeight: 500 };
  }
  return { bg: '#FFFFFF', text: '#475569', fontWeight: 400 };
}

export default function SimilarityMatrix({
  similarityMatrix,
  distanceMatrix,
  alignedSequences,
  nearestNeighbors,
  distanceModel,
  isolateAccent,
}) {
  const [matrixMode, setMatrixMode] = useState('similarity');
  const [hoveredCell, setHoveredCell] = useState(null);

  if (!similarityMatrix?.taxa || !similarityMatrix?.values) {
    return null;
  }

  const taxa = similarityMatrix.taxa;
  const activeValues =
    matrixMode === 'similarity' ? similarityMatrix.values : distanceMatrix?.values || [];
  const sampleMap = new Map(
    (alignedSequences || []).map((s) => [s.taxon_name, Boolean(s.is_sample_isolate)])
  );

  const modelLabel = distanceModel === 'kimura_2p' ? 'Kimura 2-Parameter (K2P)' : 'p-distance';

  return (
    <div className="w-full max-w-full flex-1 flex flex-col min-h-0 bg-white">
      {/* Toolbar Matrix */}
      <div className="px-3 sm:px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap rounded border border-[#CBD5E1] bg-white p-0.5">
          <button
            type="button"
            onClick={() => setMatrixMode('similarity')}
            className={`px-2.5 py-1 text-xs font-semibold rounded-[3px] transition-colors cursor-pointer ${
              matrixMode === 'similarity'
                ? 'bg-[#0065E1] text-white'
                : 'text-[#475569] hover:text-[#001B3D]'
            }`}
          >
            Matriks Kemiripan (% Identity)
          </button>
          <button
            type="button"
            onClick={() => setMatrixMode('distance')}
            className={`px-2.5 py-1 text-xs font-semibold rounded-[3px] transition-colors cursor-pointer ${
              matrixMode === 'distance'
                ? 'bg-[#0065E1] text-white'
                : 'text-[#475569] hover:text-[#001B3D]'
            }`}
          >
            Matriks Jarak ({modelLabel})
          </button>
        </div>

        {/* Live Pair Inspection Readout / Heatmap Legend */}
        <div className="flex items-center gap-3 text-xs">
          {hoveredCell ? (
            <div className="px-2.5 py-1 rounded border border-[#CBD5E1] bg-white text-[#001B3D] font-mono text-[11px]">
              <span className="font-sans font-semibold">{hoveredCell.rowTaxon}</span> &harr;{' '}
              <span className="font-sans font-semibold">{hoveredCell.colTaxon}</span>:{' '}
              <strong className="text-[#0065E1]">{hoveredCell.similarity.toFixed(2)}%</strong> | Jarak:{' '}
              <strong>{hoveredCell.distance.toFixed(6)}</strong>
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-2 text-[11px] text-[#475569]">
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-3 rounded-sm bg-[#DCFCE7] border border-[#BBF7D0]" />
                &ge;99%
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-3 rounded-sm bg-[#DBEAFE] border border-[#BFDBFE]" />
                95–98.9%
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-3 rounded-sm bg-[#FEF3C7] border border-[#FDE68A]" />
                85–94.9%
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-3 rounded-sm bg-white border border-[#E2E8F0]" />
                &lt;85%
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Main Content Area: Matrix + Closest Matches Summary */}
      <div className="w-full max-w-full flex-1 overflow-auto p-3 sm:p-4 space-y-5">
        {/* Closest Reference Summary Table for Isolates */}
        {nearestNeighbors && nearestNeighbors.length > 0 ? (
          <div className="w-full max-w-full border border-[#E2E8F0] rounded bg-white overflow-hidden">
            <div className="px-3.5 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center gap-2">
              <Award className="w-4 h-4 text-[#0065E1]" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#001B3D]">
                Identifikasi Kekerabatan Terdekat Isolat Uji
              </h3>
            </div>
            <div className="w-full max-w-full overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                    <th className="py-2 px-3 font-semibold">Isolat Sampel</th>
                    <th className="py-2 px-3 font-semibold">Spesies Pembanding Terdekat</th>
                    <th className="py-2 px-3 font-semibold text-right">Kemiripan (% Identity)</th>
                    <th className="py-2 px-3 font-semibold text-right">Jarak Evolusi ({distanceModel})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {nearestNeighbors.map((item) => (
                    <tr key={item.isolate_name} className="hover:bg-[#F8FAFC]">
                      <td className="py-2 px-3 font-bold" style={{ color: isolateAccent }}>
                        {item.isolate_name}
                      </td>
                      <td
                        className={`py-2 px-3 text-[#001B3D] ${
                          item.closest_is_sample ? 'font-bold' : 'italic font-medium'
                        }`}
                      >
                        {item.closest_species}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-[#166534]">
                        {Number(item.identity_percent).toFixed(2)}%
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-[#001B3D]">
                        {Number(item.evolutionary_distance).toFixed(6)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {/* Symmetric Heatmap Matrix */}
        <div className="w-full max-w-full border border-[#E2E8F0] rounded bg-white overflow-x-auto">
          <table className="border-collapse text-xs w-max min-w-full">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                <th className="sticky left-0 z-20 bg-slate-50 border-r border-[#E2E8F0] px-2.5 sm:px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-[#475569] min-w-[145px] sm:min-w-[190px]">
                  Takson ({taxa.length})
                </th>
                {taxa.map((colTaxon, colIdx) => {
                  const isSample = sampleMap.get(colTaxon);
                  const isHighlighted = hoveredCell?.colIdx === colIdx;
                  return (
                    <th
                      key={`col-${colTaxon}`}
                      className={`px-2 py-2 text-center border-r border-[#E2E8F0] min-w-[78px] max-w-[110px] ${
                        isHighlighted ? 'bg-[#EFF6FF]' : ''
                      }`}
                      title={colTaxon}
                    >
                      <div className="font-mono text-[10px] text-[#64748B]">[{colIdx + 1}]</div>
                      <div
                        className={`text-[11px] truncate ${
                          isSample ? 'font-bold' : 'italic font-medium text-[#001B3D]'
                        }`}
                        style={isSample ? { color: isolateAccent } : undefined}
                      >
                        {colTaxon}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {taxa.map((rowTaxon, rowIdx) => {
                const isSampleRow = sampleMap.get(rowTaxon);
                const isRowHighlighted = hoveredCell?.rowIdx === rowIdx;
                return (
                  <tr key={`row-${rowTaxon}`}>
                    <th
                      className={`sticky left-0 z-10 border-r border-[#E2E8F0] px-2.5 sm:px-3 py-2 text-left whitespace-nowrap ${
                        isRowHighlighted ? 'bg-[#EFF6FF]' : 'bg-slate-50'
                      }`}
                    >
                      <span className="font-mono text-[10px] text-[#64748B] mr-2">
                        [{rowIdx + 1}]
                      </span>
                      <span
                        className={
                          isSampleRow ? 'font-bold' : 'italic font-medium text-[#001B3D]'
                        }
                        style={isSampleRow ? { color: isolateAccent } : undefined}
                      >
                        {rowTaxon}
                      </span>
                    </th>

                    {taxa.map((colTaxon, colIdx) => {
                      const val = activeValues[rowIdx]?.[colIdx] ?? 0;
                      const isDiagonal = rowIdx === colIdx;
                      const style =
                        matrixMode === 'similarity'
                          ? getIdentityCellStyle(val, isDiagonal)
                          : getDistanceCellStyle(val, isDiagonal);

                      const simVal = similarityMatrix.values[rowIdx]?.[colIdx] ?? 0;
                      const distVal = distanceMatrix?.values?.[rowIdx]?.[colIdx] ?? 0;

                      return (
                        <td
                          key={`cell-${rowIdx}-${colIdx}`}
                          onMouseEnter={() =>
                            setHoveredCell({
                              rowIdx,
                              colIdx,
                              rowTaxon,
                              colTaxon,
                              similarity: simVal,
                              distance: distVal,
                            })
                          }
                          onMouseLeave={() => setHoveredCell(null)}
                          style={{
                            backgroundColor: style.bg,
                            color: style.text,
                            fontWeight: style.fontWeight,
                          }}
                          className={`px-2 py-2 text-center font-mono text-[11.5px] border-r border-[#E2E8F0] cursor-default transition-colors ${
                            hoveredCell &&
                            (hoveredCell.rowIdx === rowIdx || hoveredCell.colIdx === colIdx)
                              ? 'ring-inset ring-1 ring-[#0065E1]/25'
                              : ''
                          }`}
                        >
                          {matrixMode === 'similarity'
                            ? `${Number(val).toFixed(2)}%`
                            : Number(val).toFixed(4)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
