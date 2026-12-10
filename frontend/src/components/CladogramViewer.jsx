import { useMemo, useState } from 'react';
import { Download, FileCode2, ImageDown } from 'lucide-react';
import { downloadNewick, downloadPng300Dpi, downloadSvg } from '../utils/treeExport';

function computeNiceScaleStep(maxDepth) {
  if (!maxDepth || maxDepth <= 0) return 0.01;
  const target = maxDepth * 0.22;
  const magnitude = Math.pow(10, Math.floor(Math.log10(target)));
  const residual = target / magnitude;
  let niceMultiplier = 1;
  if (residual >= 5) niceMultiplier = 5;
  else if (residual >= 2) niceMultiplier = 2;
  return Number((niceMultiplier * magnitude).toPrecision(2));
}

function collectTreePrimitives(root, treeData, viewMode, rowHeight, treeWidth, marginLeft, marginTop) {
  const branches = [];
  const spines = [];
  const nodes = [];
  const leaves = [];

  const steps = Math.max(1, treeData.max_cladogram_steps || 1);
  const maxD = treeData.max_depth > 0 ? treeData.max_depth : 1;

  const getX = (node) => {
    if (viewMode === 'cladogram') {
      return marginLeft + (node.cladogram_x / steps) * treeWidth;
    }
    return marginLeft + ((node.depth || 0) / maxD) * treeWidth;
  };

  const getY = (node) => marginTop + node.y * rowHeight;

  function walk(node, parentX) {
    const nx = getX(node);
    const ny = getY(node);

    if (parentX !== null) {
      branches.push({
        id: `br-${node.id}`,
        x1: parentX,
        x2: nx,
        y: ny,
        branchLength: node.branch_length || 0,
      });
    }

    nodes.push({
      ...node,
      x: nx,
      yPx: ny,
    });

    if (node.is_leaf) {
      leaves.push({
        ...node,
        x: nx,
        yPx: ny,
      });
      return;
    }

    if (node.children && node.children.length > 0) {
      const firstY = getY(node.children[0]);
      const lastY = getY(node.children[node.children.length - 1]);
      spines.push({
        id: `sp-${node.id}`,
        x: nx,
        y1: firstY,
        y2: lastY,
      });
      for (const child of node.children) {
        walk(child, nx);
      }
    }
  }

  if (root) {
    walk(root, null);
  }

  return { branches, spines, nodes, leaves };
}

function findLongestTaxonLength(node) {
  if (!node) return 20;
  if (node.is_leaf) return (node.name || '').length;
  let maxLen = 0;
  for (const c of node.children || []) {
    const childMax = findLongestTaxonLength(c);
    if (childMax > maxLen) maxLen = childMax;
  }
  return maxLen;
}

export default function CladogramViewer({
  svgRef,
  treeData,
  newickTree,
  distanceModel,
  treeMethod,
  projectTitle,
  isolateAccent,
  onIsolateAccentChange,
}) {
  const [viewMode, setViewMode] = useState('cladogram');
  const [rowHeight, setRowHeight] = useState(34);
  const [fontSize, setFontSize] = useState(13);
  const [showBranchLengths, setShowBranchLengths] = useState(false);
  const [hoveredNode, setHoveredNode] = useState(null);
  const [isExportingPng, setIsExportingPng] = useState(false);

  const leafCount = treeData?.leaf_count || 0;
  const maxLabelChars = useMemo(() => findLongestTaxonLength(treeData?.root), [treeData]);

  const marginLeft = 36;
  const marginTop = 28;
  const marginBottom = viewMode === 'phylogram' ? 76 : 32;
  const treeWidth = 520;
  const guideWidth = viewMode === 'cladogram' ? 24 : 12;
  const labelPadding = Math.max(240, Math.ceil(maxLabelChars * fontSize * 0.62) + 56);

  const svgWidth = marginLeft + treeWidth + guideWidth + labelPadding;
  const svgHeight = marginTop + Math.max(1, leafCount - 1) * rowHeight + marginBottom;

  const geometry = useMemo(() => {
    if (!treeData?.root) {
      return { branches: [], spines: [], nodes: [], leaves: [] };
    }
    return collectTreePrimitives(
      treeData.root,
      treeData,
      viewMode,
      rowHeight,
      treeWidth,
      marginLeft,
      marginTop
    );
  }, [treeData, viewMode, rowHeight]);

  const scaleBar = useMemo(() => {
    if (viewMode !== 'phylogram' || !treeData?.max_depth || treeData.max_depth <= 0) {
      return null;
    }
    const step = computeNiceScaleStep(treeData.max_depth);
    const widthPx = (step / treeData.max_depth) * treeWidth;
    const y = marginTop + Math.max(1, leafCount - 1) * rowHeight + 38;
    return {
      value: step,
      widthPx: Math.max(24, widthPx),
      xStart: marginLeft,
      y,
    };
  }, [viewMode, treeData, leafCount, rowHeight]);

  const handleExportPng = async () => {
    if (!svgRef?.current || isExportingPng) return;
    setIsExportingPng(true);
    try {
      await downloadPng300Dpi(svgRef.current, projectTitle, 3);
    } finally {
      setIsExportingPng(false);
    }
  };

  if (!treeData?.root) {
    return null;
  }

  const rootX = geometry.nodes[0]?.x ?? marginLeft;
  const rootY = geometry.nodes[0]?.yPx ?? marginTop;
  const modelLabel = distanceModel === 'kimura_2p' ? 'Kimura 2-Parameter' : 'p-distance';

  return (
    <div className="w-full max-w-full flex-1 flex flex-col min-h-0 bg-white">
      {/* Toolbar Kanvas */}
      <div className="px-3 sm:px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Segmented Control: Cladogram vs Phylogram */}
          <div className="inline-flex flex-wrap rounded border border-[#CBD5E1] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('cladogram')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-[3px] transition-colors cursor-pointer ${
                viewMode === 'cladogram'
                  ? 'bg-[#0065E1] text-white'
                  : 'text-[#475569] hover:text-[#001B3D]'
              }`}
            >
              Kladogram (Rata Kanan)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('phylogram')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-[3px] transition-colors cursor-pointer ${
                viewMode === 'phylogram'
                  ? 'bg-[#0065E1] text-white'
                  : 'text-[#475569] hover:text-[#001B3D]'
              }`}
            >
              Filogram (Jarak Mutasi)
            </button>
          </div>

          {/* Vertical Spacing Slider */}
          <label className="inline-flex items-center gap-2 text-xs text-[#475569]">
            <span className="font-medium whitespace-nowrap">Spasi Cabang</span>
            <input
              type="range"
              min={24}
              max={50}
              step={2}
              value={rowHeight}
              onChange={(e) => setRowHeight(Number(e.target.value))}
              className="w-20 accent-[#0065E1] cursor-pointer"
            />
            <span className="font-mono text-[11px] text-[#001B3D] w-7">{rowHeight}</span>
          </label>

          {/* Label Font Size Slider */}
          <label className="inline-flex items-center gap-2 text-xs text-[#475569]">
            <span className="font-medium whitespace-nowrap">Font</span>
            <input
              type="range"
              min={11}
              max={17}
              step={1}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="w-20 accent-[#0065E1] cursor-pointer"
            />
            <span className="font-mono text-[11px] text-[#001B3D] w-7">{fontSize}px</span>
          </label>

          {/* Show Branch Lengths Toggle */}
          <label className="inline-flex items-center gap-1.5 text-xs text-[#001B3D] font-medium cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showBranchLengths}
              onChange={(e) => setShowBranchLengths(e.target.checked)}
              className="accent-[#0065E1] rounded cursor-pointer"
            />
            Nilai Cabang
          </label>

          {/* Isolate Accent Color Swatch */}
          <div className="inline-flex items-center gap-1.5 text-xs text-[#475569] sm:border-l border-[#E2E8F0] sm:pl-3">
            <span className="font-medium">Isolat:</span>
            <button
              type="button"
              onClick={() => onIsolateAccentChange('#D92D20')}
              title="Crimson (#D92D20)"
              className={`w-4 h-4 rounded-full bg-[#D92D20] cursor-pointer border-2 ${
                isolateAccent === '#D92D20' ? 'border-[#001B3D]' : 'border-transparent'
              }`}
            />
            <button
              type="button"
              onClick={() => onIsolateAccentChange('#00956E')}
              title="Emerald (#00956E)"
              className={`w-4 h-4 rounded-full bg-[#00956E] cursor-pointer border-2 ${
                isolateAccent === '#00956E' ? 'border-[#001B3D]' : 'border-transparent'
              }`}
            />
          </div>
        </div>

        {/* Canvas Export Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => downloadSvg(svgRef.current, projectTitle)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white border border-[#CBD5E1] rounded text-[#001B3D] hover:border-[#0065E1] hover:text-[#0065E1] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            SVG
          </button>
          <button
            type="button"
            onClick={handleExportPng}
            disabled={isExportingPng}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white border border-[#CBD5E1] rounded text-[#001B3D] hover:border-[#0065E1] hover:text-[#0065E1] transition-colors disabled:opacity-60 cursor-pointer"
          >
            <ImageDown className="w-3.5 h-3.5" />
            {isExportingPng ? 'Mengekspor...' : 'PNG (300 DPI)'}
          </button>
          <button
            type="button"
            onClick={() => downloadNewick(newickTree, projectTitle)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white border border-[#CBD5E1] rounded text-[#001B3D] hover:border-[#0065E1] hover:text-[#0065E1] transition-colors cursor-pointer"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            Newick (.nwk)
          </button>
        </div>
      </div>

      {/* SVG Canvas Viewport */}
      <div className="relative flex-1 w-full max-w-full overflow-auto bg-white p-2.5 sm:p-4">
        <div className="w-full max-w-full">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
            <span>
              Metode: <strong className="text-[#001B3D]">{treeMethod}</strong> &middot; Model Jarak:{' '}
              <strong className="text-[#001B3D]">{modelLabel}</strong> &middot; Mode:{' '}
              <strong className="text-[#001B3D]">
                {viewMode === 'cladogram' ? 'Kladogram (Rata Kanan)' : 'Filogram (Proporsional)'}
              </strong>
            </span>
            <span className="hidden sm:inline">
              <span className="font-bold" style={{ color: isolateAccent }}>
                Tebal
              </span>{' '}
              = Isolat Uji &middot; <span className="italic text-[#001B3D]">Miring</span> = Spesies Pembanding
            </span>
          </div>

          <div className="w-full max-w-full border border-[#E2E8F0] rounded bg-white overflow-x-auto">
            <svg
              ref={svgRef}
              width={svgWidth}
              height={svgHeight}
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="block select-none min-w-[640px]"
              style={{ backgroundColor: '#FFFFFF' }}
            >
              {/* Root stem stub */}
              <line
                x1={Math.max(8, rootX - 16)}
                y1={rootY}
                x2={rootX}
                y2={rootY}
                stroke="#001B3D"
                strokeWidth={2}
                strokeLinecap="square"
                className="phylo-branch"
              />

              {/* Vertical orthogonal clade spines */}
              {geometry.spines.map((sp) => (
                <line
                  key={sp.id}
                  x1={sp.x}
                  y1={sp.y1}
                  x2={sp.x}
                  y2={sp.y2}
                  stroke="#001B3D"
                  strokeWidth={2}
                  strokeLinecap="square"
                  className="phylo-branch"
                />
              ))}

              {/* Horizontal orthogonal branches + optional branch length labels */}
              {geometry.branches.map((br) => {
                const segLen = br.x2 - br.x1;
                return (
                  <g key={br.id}>
                    <path
                      d={`M ${br.x1} ${br.y} H ${br.x2}`}
                      stroke="#001B3D"
                      strokeWidth={2}
                      fill="none"
                      strokeLinecap="square"
                      className="phylo-branch"
                    />
                    {showBranchLengths && segLen > 28 ? (
                      <text
                        x={(br.x1 + br.x2) / 2}
                        y={br.y - 5}
                        textAnchor="middle"
                        fontSize={10}
                        fill="#64748B"
                        fontFamily="'JetBrains Mono', 'Consolas', monospace"
                        className="phylo-mono"
                      >
                        {br.branchLength.toFixed(4)}
                      </text>
                    ) : null}
                  </g>
                );
              })}

              {/* Leaf guide lines & taxon labels */}
              {geometry.leaves.map((leaf) => {
                const isSample = Boolean(leaf.is_sample_isolate);
                const guideStart = leaf.x + 4;
                const guideEnd = leaf.x + guideWidth - 4;
                const labelX = leaf.x + guideWidth + 4;

                return (
                  <g key={`leaf-${leaf.id}`}>
                    {viewMode === 'cladogram' ? (
                      <line
                        x1={guideStart}
                        y1={leaf.yPx}
                        x2={guideEnd}
                        y2={leaf.yPx}
                        stroke="#CBD5E1"
                        strokeWidth={1}
                        strokeDasharray="2 3"
                        className="phylo-guide"
                      />
                    ) : null}

                    {isSample ? (
                      <circle cx={leaf.x} cy={leaf.yPx} r={3.5} fill={isolateAccent} />
                    ) : null}

                    <text
                      x={labelX}
                      y={leaf.yPx}
                      dominantBaseline="central"
                      fontFamily="'Inter', 'Segoe UI', Arial, sans-serif"
                      fontSize={fontSize}
                      fontWeight={isSample ? '700' : '500'}
                      fontStyle={isSample ? 'normal' : 'italic'}
                      fill={isSample ? isolateAccent : '#001B3D'}
                    >
                      {leaf.name}
                    </text>
                  </g>
                );
              })}

              {/* Interactive Node Hit Targets (for tooltip only; transparent) */}
              {geometry.nodes.map((node) => (
                <circle
                  key={`hit-${node.id}`}
                  cx={node.x}
                  cy={node.yPx}
                  r={7}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredNode(node)}
                  onMouseLeave={() => setHoveredNode((prev) => (prev?.id === node.id ? null : prev))}
                />
              ))}

              {/* Active Hover Ring */}
              {hoveredNode ? (
                <circle
                  cx={hoveredNode.x}
                  cy={hoveredNode.yPx}
                  r={4.5}
                  fill="#0065E1"
                  stroke="#FFFFFF"
                  strokeWidth={1.5}
                  style={{ pointerEvents: 'none' }}
                />
              ) : null}

              {/* Phylogram Scale Bar */}
              {scaleBar ? (
                <g>
                  <line
                    x1={scaleBar.xStart}
                    y1={scaleBar.y}
                    x2={scaleBar.xStart + scaleBar.widthPx}
                    y2={scaleBar.y}
                    stroke="#001B3D"
                    strokeWidth={1.5}
                  />
                  <line
                    x1={scaleBar.xStart}
                    y1={scaleBar.y - 4}
                    x2={scaleBar.xStart}
                    y2={scaleBar.y + 4}
                    stroke="#001B3D"
                    strokeWidth={1.5}
                  />
                  <line
                    x1={scaleBar.xStart + scaleBar.widthPx}
                    y1={scaleBar.y - 4}
                    x2={scaleBar.xStart + scaleBar.widthPx}
                    y2={scaleBar.y + 4}
                    stroke="#001B3D"
                    strokeWidth={1.5}
                  />
                  <text
                    x={scaleBar.xStart + scaleBar.widthPx / 2}
                    y={scaleBar.y + 16}
                    textAnchor="middle"
                    fontSize={11}
                    fontWeight="600"
                    fill="#001B3D"
                    fontFamily="'JetBrains Mono', 'Consolas', monospace"
                    className="phylo-mono"
                  >
                    {scaleBar.value} substitusi/situs ({modelLabel})
                  </text>
                </g>
              ) : null}
            </svg>
          </div>
        </div>

        {/* Floating HTML Node Tooltip (excluded from SVG/PNG exports) */}
        {hoveredNode ? (
          <div
            style={{
              left: Math.min(svgWidth - 180, hoveredNode.x + 28),
              top: Math.max(16, hoveredNode.yPx + 18),
            }}
            className="pointer-events-none absolute z-20 rounded border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#001B3D]"
          >
            <div className="font-semibold flex items-center gap-2">
              {hoveredNode.is_leaf ? (
                <span
                  className={hoveredNode.is_sample_isolate ? 'font-bold' : 'italic'}
                  style={hoveredNode.is_sample_isolate ? { color: isolateAccent } : undefined}
                >
                  {hoveredNode.name}
                </span>
              ) : (
                <span>Simpul Internal ({hoveredNode.leaf_count} taksa)</span>
              )}
            </div>
            <div className="mt-1 space-y-0.5 font-mono text-[11px] text-[#475569]">
              <div>Panjang cabang: {(hoveredNode.branch_length || 0).toFixed(6)}</div>
              <div>Kedalaman akar: {(hoveredNode.depth || 0).toFixed(6)}</div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
