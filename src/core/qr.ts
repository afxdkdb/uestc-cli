import { AppError } from './errors.js';

/**
 * 纯 TypeScript 零依赖 ISO/IEC 18004 QR Code 编码器（Byte Mode，EC Level M，支持 Version 1–10，最高 213 字节）。
 * 专为终端微信扫码登录 URL（约 56 字节）设计，使用 Unicode 半块字符输出紧凑可扫二维码。
 */

interface VersionSpec {
  version: number;
  size: number;
  totalDataCodewords: number;
  ecPerBlock: number;
  blocks: Array<{ count: number; dataCodewords: number }>;
  alignmentCenters: number[];
}

// ISO/IEC 18004 Table 9 (Error Correction Level M, Versions 1..10)
const VERSION_SPECS_M: readonly VersionSpec[] = [
  { version: 1, size: 21, totalDataCodewords: 16, ecPerBlock: 10, blocks: [{ count: 1, dataCodewords: 16 }], alignmentCenters: [] },
  { version: 2, size: 25, totalDataCodewords: 28, ecPerBlock: 16, blocks: [{ count: 1, dataCodewords: 28 }], alignmentCenters: [6, 18] },
  { version: 3, size: 29, totalDataCodewords: 44, ecPerBlock: 26, blocks: [{ count: 1, dataCodewords: 44 }], alignmentCenters: [6, 22] },
  { version: 4, size: 33, totalDataCodewords: 64, ecPerBlock: 18, blocks: [{ count: 2, dataCodewords: 32 }], alignmentCenters: [6, 26] },
  { version: 5, size: 37, totalDataCodewords: 86, ecPerBlock: 24, blocks: [{ count: 2, dataCodewords: 43 }], alignmentCenters: [6, 30] },
  { version: 6, size: 41, totalDataCodewords: 108, ecPerBlock: 16, blocks: [{ count: 4, dataCodewords: 27 }], alignmentCenters: [6, 34] },
  { version: 7, size: 45, totalDataCodewords: 124, ecPerBlock: 18, blocks: [{ count: 4, dataCodewords: 31 }], alignmentCenters: [6, 22, 38] },
  { version: 8, size: 49, totalDataCodewords: 154, ecPerBlock: 22, blocks: [{ count: 2, dataCodewords: 38 }, { count: 2, dataCodewords: 39 }], alignmentCenters: [6, 24, 42] },
  { version: 9, size: 53, totalDataCodewords: 182, ecPerBlock: 22, blocks: [{ count: 3, dataCodewords: 36 }, { count: 2, dataCodewords: 37 }], alignmentCenters: [6, 26, 46] },
  { version: 10, size: 57, totalDataCodewords: 216, ecPerBlock: 26, blocks: [{ count: 4, dataCodewords: 43 }, { count: 1, dataCodewords: 44 }], alignmentCenters: [6, 28, 50] },
];

// GF(256) with primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255]!;
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!;
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i]!;
    for (let j = 0; j < poly.length; j++) {
      next[j] = (next[j]! ^ poly[j]!) & 0xff;
      next[j + 1] = (next[j + 1]! ^ gfMul(poly[j]!, factor)) & 0xff;
    }
    poly = next;
  }
  return poly;
}

function rsComputeRemainder(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = (data[i]! ^ rem[0]!) & 0xff;
    for (let j = 0; j < ecLen - 1; j++) {
      rem[j] = (rem[j + 1]! ^ gfMul(gen[j + 1]!, factor)) & 0xff;
    }
    rem[ecLen - 1] = gfMul(gen[ecLen]!, factor);
  }
  return rem;
}

function encodeDataBits(payload: Uint8Array, spec: VersionSpec): Uint8Array {
  const charCountBits = spec.version <= 9 ? 8 : 16;
  const totalBits = spec.totalDataCodewords * 8;
  const bits: number[] = [];

  const pushBits = (val: number, len: number): void => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(payload.length, charCountBits);
  for (const byte of payload) {
    pushBits(byte, 8);
  }

  const terminator = Math.min(4, totalBits - bits.length);
  pushBits(0, terminator);
  while (bits.length % 8 !== 0) bits.push(0);

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < totalBits) {
    pushBits(padBytes[padIdx % 2]!, 8);
    padIdx++;
  }

  const bytes = new Uint8Array(spec.totalDataCodewords);
  for (let i = 0; i < spec.totalDataCodewords; i++) {
    let b = 0;
    for (let bit = 0; bit < 8; bit++) {
      b = (b << 1) | (bits[i * 8 + bit] ?? 0);
    }
    bytes[i] = b;
  }
  return bytes;
}

function buildFinalCodewords(data: Uint8Array, spec: VersionSpec): Uint8Array {
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  let maxDataLen = 0;

  for (const grp of spec.blocks) {
    for (let i = 0; i < grp.count; i++) {
      const slice = data.subarray(offset, offset + grp.dataCodewords);
      offset += grp.dataCodewords;
      dataBlocks.push(slice);
      ecBlocks.push(rsComputeRemainder(slice, spec.ecPerBlock));
      if (grp.dataCodewords > maxDataLen) maxDataLen = grp.dataCodewords;
    }
  }

  const out: number[] = [];
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) out.push(blk[i]!);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const blk of ecBlocks) {
      out.push(blk[i]!);
    }
  }
  return new Uint8Array(out);
}

function computeFormatBits(mask: number): number {
  // EC Level M = 00
  const data = (0b00 << 3) | (mask & 0b111);
  let rem = data << 10;
  const poly = 0b10100110111;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) {
      rem ^= poly << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function computeVersionBits(version: number): number {
  let rem = version << 12;
  const poly = 0b1111100100101;
  for (let i = 17; i >= 12; i--) {
    if ((rem >>> i) & 1) {
      rem ^= poly << (i - 12);
    }
  }
  return (version << 12) | rem;
}

function maskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function penaltyScore(modules: boolean[][]): number {
  const n = modules.length;
  let score = 0;

  // Rule 1: adjacent modules in row/col in same color
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c < n; c++) {
      if (modules[r]![c] === modules[r]![c - 1]) {
        run++;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else {
        run = 1;
      }
    }
  }
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r < n; r++) {
      if (modules[r]![c] === modules[r - 1]![c]) {
        run++;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else {
        run = 1;
      }
    }
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = modules[r]![c];
      if (v === modules[r]![c + 1] && v === modules[r + 1]![c] && v === modules[r + 1]![c + 1]) {
        score += 3;
      }
    }
  }

  // Rule 3: finder-like 1:1:3:1:1 patterns with 4 light modules on either side
  const isFinderLike = (seq: (i: number) => boolean, start: number): boolean => {
    const a =
      seq(start) &&
      !seq(start + 1) &&
      seq(start + 2) &&
      seq(start + 3) &&
      seq(start + 4) &&
      !seq(start + 5) &&
      seq(start + 6) &&
      !seq(start + 7) &&
      !seq(start + 8) &&
      !seq(start + 9) &&
      !seq(start + 10);
    const b =
      !seq(start) &&
      !seq(start + 1) &&
      !seq(start + 2) &&
      !seq(start + 3) &&
      seq(start + 4) &&
      !seq(start + 5) &&
      seq(start + 6) &&
      seq(start + 7) &&
      seq(start + 8) &&
      !seq(start + 9) &&
      seq(start + 10);
    return a || b;
  };
  for (let r = 0; r < n; r++) {
    const row = modules[r]!;
    for (let c = 0; c <= n - 11; c++) {
      if (isFinderLike((i) => row[i] === true, c)) score += 40;
    }
  }
  for (let c = 0; c < n; c++) {
    for (let r = 0; r <= n - 11; r++) {
      if (isFinderLike((i) => modules[i]![c] === true, r)) score += 40;
    }
  }

  // Rule 4: dark ratio balance
  let dark = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (modules[r]![c]) dark++;
    }
  }
  const percent = (dark * 100) / (n * n);
  score += Math.floor(Math.abs(percent - 50) / 5) * 10;
  return score;
}

export interface QrMatrix {
  version: number;
  size: number;
  modules: boolean[][];
}

export function encodeQrMatrix(text: string): QrMatrix {
  const payload = Buffer.from(text, 'utf8');
  const spec = VERSION_SPECS_M.find((s) => {
    const countBits = s.version <= 9 ? 8 : 16;
    const overheadBytes = Math.ceil((4 + countBits) / 8);
    return payload.length <= s.totalDataCodewords - overheadBytes;
  });
  if (!spec) {
    throw new AppError('input', `二维码文本过长（${payload.length} 字节，超出支持上限）`);
  }

  const size = spec.size;
  const base: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const isFunc: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  const setFunc = (r: number, c: number, val: boolean): void => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      base[r]![c] = val;
      isFunc[r]![c] = true;
    }
  };

  // Finder patterns + separators
  const drawFinder = (top: number, left: number): void => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        setFunc(r, c, dist !== 2 && dist !== 4);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const centers = spec.alignmentCenters;
  for (const r of centers) {
    for (const c of centers) {
      if (isFunc[r]![c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(r + dr, c + dc, dist !== 1);
        }
      }
    }
  }

  // Reserve format info + dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = size - 8; i < size; i++) {
    setFunc(8, i, false);
    setFunc(i, 8, false);
  }
  setFunc(size - 8, 8, true); // dark module

  // Version info for v >= 7
  if (spec.version >= 7) {
    const vBits = computeVersionBits(spec.version);
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  // Place data bits in zigzag
  const data = encodeDataBits(payload, spec);
  const codewords = buildFinalCodewords(data, spec);
  const totalCodewordBits = codewords.length * 8;
  let bitIdx = 0;
  let upward = true;

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (isFunc[r]![c]) continue;
        let bit = false;
        if (bitIdx < totalCodewordBits) {
          bit = ((codewords[bitIdx >>> 3]! >>> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
        base[r]![c] = bit;
      }
    }
    upward = !upward;
  }

  // Try all 8 masks and pick lowest penalty
  let bestModules = base;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = base.map((row) => row.slice());
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunc[r]![c] && maskCondition(mask, r, c)) {
          candidate[r]![c] = !candidate[r]![c];
        }
      }
    }
    // Write format bits (ISO/IEC 18004 Section 7.9.1: bit 14 MSB -> bit 0 LSB)
    const fmt = computeFormatBits(mask);
    // Copy 1 around top-left finder: vertical col 8 (bits 0..6), corner (bit 7), horizontal row 8 (bits 8..14)
    for (let i = 0; i <= 5; i++) candidate[i]![8] = ((fmt >>> i) & 1) === 1;
    candidate[7]![8] = ((fmt >>> 6) & 1) === 1;
    candidate[8]![8] = ((fmt >>> 7) & 1) === 1;
    candidate[8]![7] = ((fmt >>> 8) & 1) === 1;
    for (let i = 9; i < 15; i++) candidate[8]![14 - i] = ((fmt >>> i) & 1) === 1;

    // Copy 2: top-right horizontal row 8 (bits 0..7 right-to-left) + bottom-left vertical col 8 (bits 8..14 top-to-bottom)
    for (let i = 0; i < 8; i++) candidate[8]![size - 1 - i] = ((fmt >>> i) & 1) === 1;
    for (let i = 8; i < 15; i++) candidate[size - 15 + i]![8] = ((fmt >>> i) & 1) === 1;
    candidate[size - 8]![8] = true;

    const sc = penaltyScore(candidate);
    if (sc < bestScore) {
      bestScore = sc;
      bestModules = candidate;
    }
  }

  return { version: spec.version, size, modules: bestModules };
}

/**
 * 将 QR 矩阵渲染为紧凑的终端 Unicode 半块字符（含 2 模块白边 quiet zone）。
 */
export function renderQrToTerminal(text: string): string {
  const { size, modules } = encodeQrMatrix(text);
  const border = 2;
  const total = size + border * 2;
  const isDark = (r: number, c: number): boolean => {
    const mr = r - border;
    const mc = c - border;
    if (mr < 0 || mr >= size || mc < 0 || mc >= size) return false;
    return modules[mr]![mc] === true;
  };

  // 深色背景终端下，反相（亮块=白底、暗块=黑点）扫码识别率最高：
  // 这里用 标准黑底白字终端友好反色：白(light)=█ 满块, 黑(dark)=空格
  const lines: string[] = [];
  for (let r = 0; r < total; r += 2) {
    let line = '';
    for (let c = 0; c < total; c++) {
      const topLight = !isDark(r, c);
      const bottomLight = r + 1 < total ? !isDark(r + 1, c) : true;
      if (topLight && bottomLight) line += '█';
      else if (topLight && !bottomLight) line += '▀';
      else if (!topLight && bottomLight) line += '▄';
      else line += ' ';
    }
    lines.push(line);
  }
  return lines.join('\n');
}
