import React, { useMemo } from 'react';

// Deterministic 21x21 QR-style SVG matrix generator (pure JavaScript, zero external dependencies)
export function QRCodeBox({ value = 'VASOOL360', size = 128, label }) {
  const modules = useMemo(() => {
    const dim = 21;
    const grid = Array.from({ length: dim }, () => Array(dim).fill(false));

    const placeFinder = (r0, c0) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const border = r === 0 || r === 6 || c === 0 || c === 6;
          const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[r0 + r][c0 + c] = border || inner;
        }
      }
    };

    // 3 standard finder patterns
    placeFinder(0, 0);
    placeFinder(0, dim - 7);
    placeFinder(dim - 7, 0);

    // Timing patterns
    for (let i = 8; i < dim - 8; i++) {
      grid[6][i] = i % 2 === 0;
      grid[i][6] = i % 2 === 0;
    }

    // Dark module
    grid[dim - 8][8] = true;

    // Seed hash from value string
    const text = String(value || 'VASOOL360');
    let h1 = 2166136261;
    let h2 = 16777619;
    for (let i = 0; i < text.length; i++) {
      const ch = text.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 16777619) >>> 0;
      h2 = (Math.imul(h2, 31) + ch * (i + 7)) >>> 0;
    }

    const isReserved = (r, c) => {
      if (r <= 7 && c <= 7) return true;
      if (r <= 7 && c >= dim - 8) return true;
      if (r >= dim - 8 && c <= 7) return true;
      if (r === 6 || c === 6) return true;
      return false;
    };

    let bitIndex = 0;
    for (let r = 0; r < dim; r++) {
      for (let c = 0; c < dim; c++) {
        if (isReserved(r, c)) continue;
        const mixed = ((h1 ^ (bitIndex * 2654435761)) + (h2 ^ ((r * 37 + c * 17) * 1597334677))) >>> 0;
        grid[r][c] = (mixed & 1) === 1;
        bitIndex += 1;
      }
    }

    return grid;
  }, [value]);

  const dim = modules.length;

  return (
    <div className="inline-flex flex-col items-center gap-1.5">
      <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-sm">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${dim + 2} ${dim + 2}`}
          shapeRendering="crispEdges"
          role="img"
          aria-label={`QR code for ${value}`}
        >
          <rect x="0" y="0" width={dim + 2} height={dim + 2} fill="#FFFFFF" />
          {modules.map((row, r) =>
            row.map((on, c) =>
              on ? <rect key={`${r}-${c}`} x={c + 1} y={r + 1} width="1" height="1" fill="#0B1E5B" /> : null
            )
          )}
        </svg>
      </div>
      {label && <span className="text-[11px] font-mono-num font-bold text-slate-600">{label}</span>}
    </div>
  );
}
