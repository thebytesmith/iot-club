interface PcbTracePath {
  id: string;
  d: string;
  length: number;
  endX: number;
  endY: number;
  delayMs: number;
}

type PcbBurstVariant = "manual" | "ambient" | "card";

export interface PcbBurst {
  id: string;
  originX: number;
  originY: number;
  traces: PcbTracePath[];
  variant: PcbBurstVariant;
}

interface DirVector {
  dx: number;
  dy: number;
}

const CARDINAL_DIRS: readonly DirVector[] = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];

function clampToGrid(value: number, max: number, cellSize: number): number {
  const clamped = Math.max(0, Math.min(max, value));
  return Math.round(clamped / cellSize) * cellSize;
}

function pickRandomInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function shuffledDirs(): DirVector[] {
  const copy = [...CARDINAL_DIRS];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const left = copy[i];
    const right = copy[j];
    if (left && right) {
      copy[i] = right;
      copy[j] = left;
    }
  }
  return copy;
}

/**
 * Generates 2–3 orthogonal grid-snapped PCB traces radiating from `(originX, originY)`.
 */
export function generatePcbBurst(
  originX: number,
  originY: number,
  width: number,
  height: number,
  cellSize: number,
  burstId: string,
): PcbBurst {
  const count = Math.random() < 0.5 ? 2 : 3;
  const dirs = shuffledDirs().slice(0, count);

  const traces: PcbTracePath[] = dirs.map((primary, idx) => {
    const perpSign = Math.random() < 0.5 ? 1 : -1;
    const perp: DirVector =
      primary.dx !== 0
        ? { dx: 0, dy: perpSign }
        : { dx: perpSign, dy: 0 };

    const seg1Cells = pickRandomInt(2, 4);
    const seg2Cells = pickRandomInt(2, 4);
    const seg3Cells = Math.random() < 0.65 ? pickRandomInt(1, 3) : 0;

    const p1x = clampToGrid(
      originX + primary.dx * seg1Cells * cellSize,
      width,
      cellSize,
    );
    const p1y = clampToGrid(
      originY + primary.dy * seg1Cells * cellSize,
      height,
      cellSize,
    );

    const p2x = clampToGrid(
      p1x + perp.dx * seg2Cells * cellSize,
      width,
      cellSize,
    );
    const p2y = clampToGrid(
      p1y + perp.dy * seg2Cells * cellSize,
      height,
      cellSize,
    );

    const p3x =
      seg3Cells > 0
        ? clampToGrid(p2x + primary.dx * seg3Cells * cellSize, width, cellSize)
        : p2x;
    const p3y =
      seg3Cells > 0
        ? clampToGrid(p2y + primary.dy * seg3Cells * cellSize, height, cellSize)
        : p2y;

    const segments = [
      { x: originX, y: originY },
      { x: p1x, y: p1y },
      { x: p2x, y: p2y },
      ...(seg3Cells > 0 ? [{ x: p3x, y: p3y }] : []),
    ];

    let length = 0;
    for (let i = 1; i < segments.length; i += 1) {
      const curr = segments[i];
      const prev = segments[i - 1];
      if (curr && prev) {
        length += Math.abs(curr.x - prev.x) + Math.abs(curr.y - prev.y);
      }
    }

    const d = segments
      .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x} ${pt.y}`)
      .join(" ");

    const end = segments[segments.length - 1] ?? { x: originX, y: originY };
    return {
      id: `${burstId}-${idx}`,
      d,
      length: Math.max(length, cellSize),
      endX: end.x,
      endY: end.y,
      delayMs: idx * 55,
    };
  });

  return {
    id: burstId,
    originX,
    originY,
    traces,
    variant: "manual",
  };
}

function buildTraceFromDir(
  originX: number,
  originY: number,
  primary: DirVector,
  width: number,
  height: number,
  cellSize: number,
  traceId: string,
  delayMs: number,
  short = false,
): PcbTracePath {
  const perpSign = Math.random() < 0.5 ? 1 : -1;
  const perp: DirVector =
    primary.dx !== 0 ? { dx: 0, dy: perpSign } : { dx: perpSign, dy: 0 };

  const seg1Cells = short ? pickRandomInt(1, 3) : pickRandomInt(2, 4);
  const seg2Cells = short ? pickRandomInt(1, 2) : pickRandomInt(2, 4);

  const p1x = clampToGrid(
    originX + primary.dx * seg1Cells * cellSize,
    width,
    cellSize,
  );
  const p1y = clampToGrid(
    originY + primary.dy * seg1Cells * cellSize,
    height,
    cellSize,
  );
  const p2x = clampToGrid(
    p1x + perp.dx * seg2Cells * cellSize,
    width,
    cellSize,
  );
  const p2y = clampToGrid(
    p1y + perp.dy * seg2Cells * cellSize,
    height,
    cellSize,
  );

  const segments = [
    { x: originX, y: originY },
    { x: p1x, y: p1y },
    { x: p2x, y: p2y },
  ];

  let length = 0;
  for (let i = 1; i < segments.length; i += 1) {
    const curr = segments[i];
    const prev = segments[i - 1];
    if (curr && prev) {
      length += Math.abs(curr.x - prev.x) + Math.abs(curr.y - prev.y);
    }
  }

  const d = segments
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x} ${pt.y}`)
    .join(" ");
  const end = segments[segments.length - 1] ?? { x: originX, y: originY };

  return {
    id: traceId,
    d,
    length: Math.max(length, cellSize),
    endX: end.x,
    endY: end.y,
    delayMs,
  };
}

/**
 * Generates 1–2 calm ambient traces from a random grid intersection across the section.
 */
export function generateAmbientPcbBurst(
  width: number,
  height: number,
  cellSize: number,
  burstId: string,
): PcbBurst {
  const xRatio = 0.1 + Math.random() * 0.8;
  const yRatio = 0.1 + Math.random() * 0.8;

  const originX = clampToGrid(width * xRatio, width, cellSize);
  const originY = clampToGrid(height * yRatio, height, cellSize);
  const count = Math.random() < 0.65 ? 1 : 2;
  const dirs = shuffledDirs().slice(0, count);

  return {
    id: burstId,
    originX,
    originY,
    traces: dirs.map((dir, idx) =>
      buildTraceFromDir(
        originX,
        originY,
        dir,
        width,
        height,
        cellSize,
        `${burstId}-${idx}`,
        idx * 70,
      ),
    ),
    variant: "ambient",
  };
}

/**
 * Generates 1–2 short orthogonal traces radiating outward from a hovered card edge.
 */
export function generateCardEdgeBurst(
  cardRect: DOMRect,
  parentRect: DOMRect,
  pointerX: number,
  pointerY: number,
  cellSize: number,
  burstId: string,
): PcbBurst {
  const relLeft = cardRect.left - parentRect.left;
  const relRight = cardRect.right - parentRect.left;
  const relTop = cardRect.top - parentRect.top;
  const relBottom = cardRect.bottom - parentRect.top;

  const localX = pointerX - parentRect.left;
  const localY = pointerY - parentRect.top;

  const edges: Array<{
    dist: number;
    x: number;
    y: number;
    dir: DirVector;
  }> = [
    { dist: Math.abs(localY - relTop), x: localX, y: relTop, dir: { dx: 0, dy: -1 } },
    {
      dist: Math.abs(localY - relBottom),
      x: localX,
      y: relBottom,
      dir: { dx: 0, dy: 1 },
    },
    { dist: Math.abs(localX - relLeft), x: relLeft, y: localY, dir: { dx: -1, dy: 0 } },
    {
      dist: Math.abs(localX - relRight),
      x: relRight,
      y: localY,
      dir: { dx: 1, dy: 0 },
    },
  ];
  edges.sort((a, b) => a.dist - b.dist);
  const chosen = edges[0] ?? {
    x: relRight,
    y: relTop,
    dir: { dx: 1, dy: 0 },
  };

  const originX = clampToGrid(chosen.x, parentRect.width, cellSize);
  const originY = clampToGrid(chosen.y, parentRect.height, cellSize);

  const count = Math.random() < 0.5 ? 1 : 2;
  const perpDir: DirVector =
    chosen.dir.dx !== 0
      ? { dx: 0, dy: Math.random() < 0.5 ? 1 : -1 }
      : { dx: Math.random() < 0.5 ? 1 : -1, dy: 0 };
  const dirs = count === 1 ? [chosen.dir] : [chosen.dir, perpDir];

  return {
    id: burstId,
    originX,
    originY,
    traces: dirs.map((dir, idx) =>
      buildTraceFromDir(
        originX,
        originY,
        dir,
        parentRect.width,
        parentRect.height,
        cellSize,
        `${burstId}-${idx}`,
        idx * 50,
        true,
      ),
    ),
    variant: "card",
  };
}
