// Zero-dependency ISO/IEC 18004 QR Code SVG generator (Byte mode, EC Level H — 30% recovery, Versions 1-10)
// Styled with TrillionxLabs rounded modules, tight quiet zone, and centered geometric X emblem.
(function (global) {
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];

  const gfMul = (a, b) => (a && b ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0);

  function rsGenPoly(deg) {
    let poly = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGenPoly(ecLen);
    const buf = new Uint8Array(data.length + ecLen);
    buf.set(data);
    for (let i = 0; i < data.length; i++) {
      const coef = buf[i];
      if (!coef) continue;
      for (let j = 1; j < gen.length; j++) {
        buf[i + j] ^= gfMul(gen[j], coef);
      }
    }
    return buf.slice(data.length);
  }

  // ISO/IEC 18004 EC Level H (30% error recovery) table:
  // [version, totalDataBytes, ecBytesPerBlock, numBlocks, alignPositions]
  const VERSIONS_H = [
    null,
    [1, 9, 17, 1, []],
    [2, 16, 28, 1, [6, 18]],
    [3, 26, 22, 2, [6, 22]],
    [4, 36, 16, 4, [6, 26]],
    [5, 46, 22, 4, [6, 30]],
    [6, 60, 28, 4, [6, 34]],
    [7, 66, 26, 5, [6, 22, 38]],
    [8, 86, 26, 6, [6, 24, 42]],
    [9, 100, 24, 8, [6, 26, 46]],
    [10, 122, 28, 8, [6, 28, 50]],
  ];

  // BCH(15, 5) format bits for EC Level H (10) + mask (0..7)
  function formatBitsH(mask) {
    const data = (0b10 << 3) | (mask & 7);
    let rem = data << 10;
    for (let i = 14; i >= 10; i--) {
      if (rem & (1 << i)) rem ^= 0x537 << (i - 10);
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function encodeQr(text) {
    const bytes = new TextEncoder().encode(text);
    let verInfo = null;
    for (let v = 1; v < VERSIONS_H.length; v++) {
      const headerBytes = v >= 10 ? 3 : 2;
      if (bytes.length + headerBytes <= VERSIONS_H[v][1]) {
        verInfo = VERSIONS_H[v];
        break;
      }
    }
    if (!verInfo) throw new Error('URL too long for QR');
    const [ver, totalData, ecPerBlock, blocks, aligns] = verInfo;
    const size = 17 + ver * 4;

    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4);
    pushBits(bytes.length, ver >= 10 ? 16 : 8);
    for (const b of bytes) pushBits(b, 8);
    for (let i = 0; i < 4 && bits.length < totalData * 8; i++) bits.push(0);
    while (bits.length % 8) bits.push(0);

    const dataBytes = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      dataBytes.push(b);
    }
    const pads = [0xec, 0x11];
    for (let i = 0; dataBytes.length < totalData; i++) dataBytes.push(pads[i % 2]);

    const dataBlocks = [];
    const ecBlocks = [];
    const baseLen = Math.floor(totalData / blocks);
    const extra = totalData % blocks;
    let offset = 0;
    for (let b = 0; b < blocks; b++) {
      const len = baseLen + (b >= blocks - extra ? 1 : 0);
      const slice = dataBytes.slice(offset, offset + len);
      offset += len;
      dataBlocks.push(slice);
      ecBlocks.push(rsEncode(slice, ecPerBlock));
    }

    const finalBits = [];
    const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
    for (let i = 0; i < maxDataLen; i++) {
      for (const blk of dataBlocks) {
        if (i < blk.length) {
          for (let k = 7; k >= 0; k--) finalBits.push((blk[i] >> k) & 1);
        }
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (const blk of ecBlocks) {
        for (let k = 7; k >= 0; k--) finalBits.push((blk[i] >> k) & 1);
      }
    }

    const mat = Array.from({ length: size }, () => new Int8Array(size));
    const res = Array.from({ length: size }, () => new Uint8Array(size));

    const setMod = (r, c, v, isFunc = true) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      mat[r][c] = v ? 1 : 0;
      if (isFunc) res[r][c] = 1;
    };

    const drawFinder = (tr, tc) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = tr + dr, c = tc + dc;
          if (r < 0 || c < 0 || r >= size || c >= size) continue;
          const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const dark = inside && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setMod(r, c, dark, true);
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    for (const ar of aligns) {
      for (const ac of aligns) {
        if (res[ar][ac]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setMod(ar + dr, ac + dc, dark, true);
          }
        }
      }
    }

    for (let i = 8; i < size - 8; i++) {
      setMod(6, i, i % 2 === 0, true);
      setMod(i, 6, i % 2 === 0, true);
    }

    setMod(size - 8, 8, 1, true);
    for (let i = 0; i < 9; i++) {
      if (!res[8][i]) res[8][i] = 1;
      if (!res[i][8]) res[i][8] = 1;
    }
    for (let i = size - 8; i < size; i++) {
      res[8][i] = 1;
      res[i][8] = 1;
    }

    if (ver >= 7) {
      let vBits = ver << 12;
      let rem = vBits;
      for (let i = 17; i >= 12; i--) {
        if (rem & (1 << i)) rem ^= 0x1f25 << (i - 12);
      }
      vBits |= rem;
      for (let i = 0; i < 18; i++) {
        const bit = (vBits >> i) & 1;
        const a = Math.floor(i / 3), b = size - 11 + (i % 3);
        setMod(a, b, bit, true);
        setMod(b, a, bit, true);
      }
    }

    // Place data bits with mask 0: (r + c) % 2 === 0
    let bi = 0;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      const up = ((size - 1 - col) >> 1) % 2 === 0;
      for (let step = 0; step < size; step++) {
        const r = up ? size - 1 - step : step;
        for (const c of [col, col - 1]) {
          if (res[r][c]) continue;
          const bit = bi < finalBits.length ? finalBits[bi++] : 0;
          mat[r][c] = (r + c) % 2 === 0 ? bit ^ 1 : bit;
        }
      }
    }

    const fmt = formatBitsH(0);
    const fmtCoords1 = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    ];
    const fmtCoords2 = [
      [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8],
      [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1],
    ];
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >> (14 - i)) & 1;
      mat[fmtCoords1[i][0]][fmtCoords1[i][1]] = bit;
      mat[fmtCoords2[i][0]][fmtCoords2[i][1]] = bit;
    }

    return { size, mat };
  }

  function isInFinder(r, c, size) {
    return (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);
  }

  global.renderQrSvg = function renderQrSvg(text, px = 248) {
    const { size, mat } = encodeQr(text);
    const pad = 1.6;
    const full = size + pad * 2;
    const mid = size / 2;

    // Safe center cutout (~20% of width, comfortably inside EC-H's 30% recovery budget)
    const cutHalf = Math.max(2.6, Math.min(4.2, size * 0.115));

    const modules = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!mat[r][c] || isInFinder(r, c, size)) continue;
        // Skip modules covered by the centered TrillionxLabs X badge
        if (Math.abs(r + 0.5 - mid) < cutHalf + 0.45 && Math.abs(c + 0.5 - mid) < cutHalf + 0.45) continue;
        modules.push(
          `<rect x="${(c + pad + 0.06).toFixed(2)}" y="${(r + pad + 0.06).toFixed(2)}" width="0.88" height="0.88" rx="0.28"/>`
        );
      }
    }

    // Sleek rounded-squircle finder eyes
    const finderOrigins = [
      [0, 0],
      [size - 7, 0],
      [0, size - 7],
    ];
    const finders = finderOrigins
      .map(
        ([fc, fr]) => `
        <rect x="${(fc + pad + 0.5).toFixed(2)}" y="${(fr + pad + 0.5).toFixed(2)}" width="6" height="6" rx="1.45" fill="none" stroke="#0c0b0a" stroke-width="1"/>
        <rect x="${(fc + pad + 2).toFixed(2)}" y="${(fr + pad + 2).toFixed(2)}" width="3" height="3" rx="0.8" fill="#0c0b0a"/>`
      )
      .join('');

    // Centered TrillionxLabs X badge
    const cx = full / 2;
    const cy = full / 2;
    const badgeSize = cutHalf * 2;
    const xArm = badgeSize * 0.29;
    const badgeSvg = `
      <rect x="${(cx - badgeSize / 2).toFixed(2)}" y="${(cy - badgeSize / 2).toFixed(2)}" width="${badgeSize.toFixed(2)}" height="${badgeSize.toFixed(2)}" rx="${(badgeSize * 0.26).toFixed(2)}" fill="#0c0b0a"/>
      <g stroke="#f4e8d0" stroke-width="${(badgeSize * 0.13).toFixed(2)}" stroke-linecap="round">
        <line x1="${(cx - xArm).toFixed(2)}" y1="${(cy - xArm).toFixed(2)}" x2="${(cx + xArm).toFixed(2)}" y2="${(cy + xArm).toFixed(2)}"/>
        <line x1="${(cx + xArm).toFixed(2)}" y1="${(cy - xArm).toFixed(2)}" x2="${(cx - xArm).toFixed(2)}" y2="${(cy + xArm).toFixed(2)}"/>
      </g>
      <circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(badgeSize * 0.075).toFixed(2)}" fill="#d4af37"/>
    `;

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${full.toFixed(2)} ${full.toFixed(2)}">
      <rect width="${full.toFixed(2)}" height="${full.toFixed(2)}" rx="1.8" fill="#f7f2e8"/>
      <g fill="#0c0b0a">${modules.join('')}</g>
      ${finders}
      ${badgeSvg}
    </svg>`;
  };
})(window);
