/**
 * Self-contained SVG, 3x high-resolution PNG (300 DPI), and Newick (.nwk) export helpers.
 */

export function sanitizeFilename(name, fallback = 'phyloalign-tree') {
  const cleaned = String(name || fallback)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || fallback;
}

/**
 * Clone the rendered SVG and embed explicit styles + white background rect
 * so exported SVG/PNG renders identically outside the browser.
 */
export function serializeSvgForExport(svgElement) {
  if (!svgElement) return null;

  const clone = svgElement.cloneNode(true);
  const widthAttr = Number(svgElement.getAttribute('width')) || svgElement.viewBox?.baseVal?.width || 900;
  const heightAttr = Number(svgElement.getAttribute('height')) || svgElement.viewBox?.baseVal?.height || 600;

  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  clone.setAttribute('width', String(widthAttr));
  clone.setAttribute('height', String(heightAttr));
  if (!clone.getAttribute('viewBox')) {
    clone.setAttribute('viewBox', `0 0 ${widthAttr} ${heightAttr}`);
  }

  // Embed self-contained CSS rules so external viewers never drop typography or strokes
  const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  styleEl.textContent = `
    text {
      font-family: 'Inter', 'Segoe UI', Arial, Helvetica, sans-serif;
    }
    .phylo-mono {
      font-family: 'JetBrains Mono', 'Consolas', 'Courier New', monospace;
    }
    .phylo-branch {
      stroke: #001B3D;
      stroke-width: 2px;
      fill: none;
      stroke-linecap: square;
    }
    .phylo-guide {
      stroke: #CBD5E1;
      stroke-width: 1px;
      stroke-dasharray: 2 3;
      fill: none;
    }
  `;
  clone.insertBefore(styleEl, clone.firstChild);

  // Ensure solid white canvas background for print/publication
  const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bgRect.setAttribute('x', '0');
  bgRect.setAttribute('y', '0');
  bgRect.setAttribute('width', String(widthAttr));
  bgRect.setAttribute('height', String(heightAttr));
  bgRect.setAttribute('fill', '#FFFFFF');
  clone.insertBefore(bgRect, styleEl.nextSibling);

  const serializer = new XMLSerializer();
  const svgString = '<?xml version="1.0" encoding="UTF-8"?>\n' + serializer.serializeToString(clone);
  return { svgString, width: widthAttr, height: heightAttr };
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadSvg(svgElement, projectTitle) {
  const serialized = serializeSvgForExport(svgElement);
  if (!serialized) return false;
  const blob = new Blob([serialized.svgString], { type: 'image/svg+xml;charset=utf-8' });
  triggerBlobDownload(blob, `${sanitizeFilename(projectTitle)}.svg`);
  return true;
}

export async function downloadPng300Dpi(svgElement, projectTitle, scale = 3) {
  const serialized = serializeSvgForExport(svgElement);
  if (!serialized) return false;

  const svgBlob = new Blob([serialized.svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = (err) => reject(err);
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(serialized.width * scale);
    canvas.height = Math.round(serialized.height * scale);

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, serialized.width, serialized.height);

    const pngBlob = await new Promise((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/png', 1.0)
    );
    if (!pngBlob) return false;
    triggerBlobDownload(pngBlob, `${sanitizeFilename(projectTitle)}-300dpi.png`);
    return true;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function downloadNewick(newickTree, projectTitle) {
  if (!newickTree) return false;
  const blob = new Blob([newickTree], { type: 'text/plain;charset=utf-8' });
  triggerBlobDownload(blob, `${sanitizeFilename(projectTitle)}.nwk`);
  return true;
}
