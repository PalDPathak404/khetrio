'use client';

import { colors } from '@khetrio/ui-tokens';

interface RentalPassQrProps {
  bookingCode: string;
  village: string;
  amountLabel: string;
  title: string;
}

/**
 * Deterministic vector QR-style verification grid derived from bookingCode
 * so every accepted Khetrio Rental Pass renders crisply offline without external calls.
 */
function buildMatrix(seed: string): boolean[][] {
  const size = 15;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 5; r += 1) {
      for (let c = 0; c < 5; c += 1) {
        const border = r === 0 || r === 4 || c === 0 || c === 4;
        const center = r === 2 && c === 2;
        grid[r0 + r]![c0 + c] = border || center;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 5);
  drawFinder(size - 5, 0);

  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const inFinder =
        (r < 6 && c < 6) ||
        (r < 6 && c >= size - 6) ||
        (r >= size - 6 && c < 6);
      if (inFinder) continue;
      hash = Math.imul(hash ^ ((r + 1) * 31 + (c + 1) * 17), 16777619);
      grid[r]![c] = (hash & 1) === 1;
    }
  }

  return grid;
}

export function RentalPassQr({ bookingCode, village, amountLabel, title }: RentalPassQrProps) {
  const matrix = buildMatrix(bookingCode);
  return (
    <div
      className="rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4"
      style={{ backgroundColor: colors.forest900, borderColor: colors.gold500, color: colors.ivory50 }}
    >
      <div className="space-y-1 min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: colors.gold500 }}>
          {title}
        </p>
        <p className="text-xl font-bold font-mono tabular-nums tracking-wider">{bookingCode}</p>
        <p className="text-sm tabular-nums" style={{ color: colors.sage200 }}>
          {village} · {amountLabel}
        </p>
      </div>

      <div className="rounded-lg p-2 shrink-0" style={{ backgroundColor: colors.ivory50 }}>
        <svg
          width="84"
          height="84"
          viewBox="0 0 15 15"
          shapeRendering="crispEdges"
          role="img"
          aria-label={`Rental Pass code ${bookingCode}`}
        >
          <rect width="15" height="15" fill={colors.ivory50} />
          {matrix.map((row, r) =>
            row.map((filled, c) =>
              filled ? (
                <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill={colors.forest900} />
              ) : null
            )
          )}
        </svg>
      </div>
    </div>
  );
}
