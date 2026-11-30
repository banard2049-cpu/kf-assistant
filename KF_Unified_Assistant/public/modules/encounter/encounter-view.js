(() => {
  "use strict";
  const monsterLabel = value => window.KFMonsterLabels?.name(value) ?? (typeof value === "string" ? value : value?.name || value?.id || "");

  const DRAGON_DIE_FACES = [
    { id: "dragon-double-sword-double-cup", match: { sword: 3, cup: 2 } },
    { id: "dragon-double-sword", match: { sword: 2 } },
    { id: "dragon-sword-cup", match: { sword: 1, cup: 1 } },
    { id: "dragon-sword", match: { sword: 1 } },
    { id: "dragon-sword-double-cup", match: { sword: 1, cup: 2 } },
    { id: "dragon-double-sword-cup", match: { sword: 2, cup: 1 } }
  ];
  const esc = value => String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
  const list = value => Array.isArray(value) ? value : [];
  // The remaining entries use the same token IDs and files as the Boss battle palette.
  const pieceIcons = Object.freeze([
    // Little Ser: Ser Sonch knightbook, printed p.4 / PDF p.4.
    ["monkey", "小猴子", "little-ser.png", "free", "ser-sonch"],
    ["token-01", "Generic", "generic.png"],
    ["token-04", "Bane", "httpssteamusercontentaakamaihdnetugc107925210701772985157F1FFBF1B6B3122574EAC077DF071EEAECD0A.jpg"],
    ["token-06", "Charge", "httpssteamusercontentaakamaihdnetugc107925210701773816D94D0D9F92199789B87B059762037FBCDB3002F.jpg"],
    ["token-08", "Fog Gate", "httpssteamusercontentaakamaihdnetugc107925210701773996ECA849F992C7EA67C78D97A03A7992F61BD241B.png"],
    ["token-09", "Devotion", "httpssteamusercontentaakamaihdnetugc1079252107017740261329DF7464BB346AC1307E370422403ED4AABE9.jpg"],
    ["token-11", "Scrape", "httpssteamusercontentaakamaihdnetugc10792521070177409519E3960B377A6A0CF46E8E04206FF8B556C47CF.jpg"],
    ["token-16", "Precision+", "httpssteamusercontentaakamaihdnetugc10792521070177552FA3C2C3D1D58187DA29E930E0BA1248B856EF54B.jpg"],
    ["token-17", "Precision-", "httpssteamusercontentaakamaihdnetugc107925210701775671EC8F342FEAD175C306DC5C6AC566A41CE0C9C28.jpg"],
    ["token-18", "AT+", "httpssteamusercontentaakamaihdnetugc10792521070177582AC98FE77627A34BFBDB9AAE92C4A2F9144B49084.jpg"],
    ["token-25", "AT-", "httpssteamusercontentaakamaihdnetugc107925210701831595B57839538577AC8E725FC547DFE4A614FED1E1B.jpg"],
    ["token-19", "Speed+", "httpssteamusercontentaakamaihdnetugc10792521070177587FC4B51B9E92C0BCDF0DE9378DB39078494C0F322.jpg"],
    ["token-20", "Speed-", "httpssteamusercontentaakamaihdnetugc107925210701775976C465B40B146734829DDEF9CE3F3759165132A67.jpg"],
    ["token-21", "To-Hit+", "httpssteamusercontentaakamaihdnetugc10792521070177607E3043472742006E2EE8AA83C0EAAD1404CB0704A.jpg"],
    ["token-22", "To-Hit-", "httpssteamusercontentaakamaihdnetugc10792521070177611252C8886A8E299ADF24A84A08DC38FE2D50C2139.jpg"],
    ["token-26", "Trap", "httpssteamusercontentaakamaihdnetugc13216830436822399584A1B8938E37C135D5BE567A1C580CF796E92038C5.png"],
    ["token-27", "Stone Key", "httpssteamusercontentaakamaihdnetugc14218767844456284586295178C389FD1EAF16D781B8833FF32E5DF00F9D.png"],
    ["token-29", "Token 29", "httpssteamusercontentaakamaihdnetugc159373289066078412246415D2EB9E78B9BCE62F168752E882B6821C3806.png"],
    ["token-blood", "血液", "httpssteamusercontentaakamaihdnetugc121471199374279135890AFE0D6E4BBFE4427554C0AF999D31C14D91B1E7.png"],
    ["token-knighteater-berserk", "首要目标", "httpssteamusercontentaakamaihdnetugc10792521070176964E460F00E6C698AFEB4F862A2B09A8B61D30EB2CD.png"],
    ["token-armor", "盔甲", "httpssteamusercontentaakamaihdnetugc10253072582350080078E89257D8FD942C3FA0350726E80F48FC7AEF6B99.png", "square"],
    // Clue tokens reuse the four map-delve clue icons (see modules/map/map-view.js CLUES).
    ["clue-martial", "武艺线索", "红-token.png", "square"],
    ["clue-errant", "游侠线索", "绿-token.png", "square"],
    ["clue-historic", "历史线索", "黄-token.png", "square"],
    ["clue-mystic", "神秘线索", "蓝-token.png", "square"]
  ].map(([id, name, file, shape = "round", knightId]) => Object.freeze({ id, name, shape, knightId, src: `/assets/tokens/${file}${id === "monkey" ? "?v=5" : id.startsWith("clue-") ? "?v=1" : ""}` })));
  const asset = (source, base = "") => {
    const value = String(source || "");
    if (!value || /^(?:[a-z]+:|\/)/i.test(value)) return value;
    return `${base}${value}`;
  };

  function boardKind(level) {
    const tier = level?.tier || "mob";
    return level?.boardKind || (["vassal", "king", "devil"].includes(tier) ? "vassal" : tier);
  }

  function boardData(data, level) {
    const base = data?.boards?.[boardKind(level)] || data?.boards?.all?.[0] || {};
    return Array.isArray(level?.boardLockedSpaces)
      ? { ...base, lockedSpaces: { ...base.lockedSpaces, [level.tier]: level.boardLockedSpaces } }
      : base;
  }

  function isUnavailableBoardSpace(space, board, tier) {
    const position = Number(space);
    return (board.lockedSpaces?.[tier] || []).includes(position)
      || (tier === "mob" && board.cols === 5 && board.rows === 3 && (position === 1 || position === 15));
  }

  function spaceLabel(space, board) {
    const index = Number(space) - 1;
    if (board.cols === 9 && board.rows === 5) return `${["E", "D", "C", "B", "A"][Math.floor(index / 9)]}${index % 9 + 1}`;
    return String(space);
  }

  function monsterFootprint(level) {
    const tier = level?.tier || "mob";
    return Number(level?.stats?.monsterSize) || (tier === "mob" ? 1 : tier === "dragon" ? 3 : 2);
  }


  function avatarCrop(image, alt, assetBase) {
    if (!image?.face) return "";
    const width = Math.max(1, Number(image.width) || 1);
    const height = Math.max(1, Number(image.height) || 1);
    const index = Math.max(0, Number(image.index) || 0);
    const col = index % width;
    const row = Math.floor(index / width);
    return `<span class="piece-avatar${image.monsterRing ? " monster-ring" : ""}"><img alt="${esc(alt)}" src="${esc(asset(image.face, assetBase))}" style="width:${width * 100}%;height:${height * 100}%;left:${-col * 100}%;top:${-row * 100}%"></span>`;
  }

  let cardFilterId = 0;
  function renderCard(card, side = "face", assetBase = "") {
    const image = card?.image;
    if (!image?.[side]) return "";
    const crop = image[`${side}Crop`] || image;
    const width = Math.max(1, Number(crop.width) || 1);
    const height = Math.max(1, Number(crop.height) || 1);
    const index = Math.max(0, Number(crop.index) || 0);
    const col = index % width;
    const row = Math.floor(index / width);
    const left = crop.x != null ? (1 - width) * crop.x : -col * 100;
    const top = crop.y != null ? (1 - height) * crop.y : -row * 100;
    const aspect = Number(crop.aspect || image.aspect) || .58156;
    const radius = Number(image.cornerRadiusRatio) || 0;
    const outline = radius > 0 ? `;border-radius:${radius * 100}% / ${radius * aspect * 100}%;border:0;background:transparent` : "";
    // Correct the different scans in sRGB while retaining the source pixels and alpha.
    const gains = image.colorCorrection?.channelGain;
    const contrast = Math.max(.5, Math.min(1.25, Number(image.colorCorrection?.contrast) || 1));
    const contrastOffset = Number(((1 - contrast) / 2).toFixed(6));
    const filterId = Array.isArray(gains) && gains.length === 3 ? `kf-card-tone-${++cardFilterId}` : "";
    const soften = contrast !== 1 ? `<feComponentTransfer>${["R", "G", "B"].map(channel => `<feFunc${channel} type="linear" slope="${contrast}" intercept="${contrastOffset}"/>`).join("")}<feFuncA type="identity"/></feComponentTransfer>` : "";
    const correction = filterId ? `<svg width="0" height="0" aria-hidden="true" focusable="false" style="position:absolute"><defs><filter id="${filterId}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feComponentTransfer>${["R", "G", "B"].map((channel, index) => `<feFunc${channel} type="linear" slope="${Math.max(.5, Math.min(1.5, Number(gains[index]) || 1))}"/>`).join("")}<feFuncA type="identity"/></feComponentTransfer>${soften}</filter></defs></svg>` : "";
    const tone = filterId ? `;filter:url(#${filterId})` : "";
    return `<div class="crop-card read-only" style="aspect-ratio:${aspect}${outline}" aria-label="${esc(monsterLabel(card.name) || "遭遇卡")}">
      ${correction}<img alt="${esc(monsterLabel(card.name) || "遭遇卡")}" src="${esc(asset(image[side], assetBase))}" style="width:${width * 100}%;height:${height * 100}%;left:${left}%;top:${top}%${tone}">
    </div>`;
  }

  function customPieceVisual(piece) {
    const icon = pieceIcons.find(item => item.id === piece.iconId);
    if (icon) return `<img class="custom-piece-image ${icon.shape}" src="${esc(icon.src)}" alt="${esc(piece.name || icon.name)}">`;
    const length = Array.from(String(piece.name || "")).length;
    const size = length === 1 ? "one" : length <= 2 ? "short" : length <= 4 ? "medium" : length <= 8 ? "long" : "compact";
    return `<span class="custom-piece-label ${size}">${esc(piece.name)}</span>`;
  }

  function pieceVisual(piece, data, monster, assetBase) {
    if (piece.kind === "custom") return customPieceVisual(piece);
    const image = piece.kind === "monster"
      ? monster?.avatar ? { face: monster.avatar, width: 1, height: 1, index: 0, monsterRing: true } : null
      : list(data?.heroes).find(hero => hero.id === piece.heroId)?.image;
    return avatarCrop(image, piece.kind === "monster" ? monsterLabel(piece.name) : piece.name, assetBase);
  }

  function faceMatchesSpace(faceId, symbols, allDieFaces) {
    const match = list(allDieFaces).find(face => face.id === faceId)?.match;
    if (!match) return false;
    return ["sword", "cup"].every(key => (symbols[key] || 0) === (match[key] || 0));
  }

  function inkRegions(cells, cols) {
    const remaining = new Set(cells);
    const regions = [];
    for (const first of [...remaining].sort((a, b) => a - b)) {
      if (!remaining.delete(first)) continue;
      const region = [first];
      for (let i = 0; i < region.length; i += 1) {
        const cell = region[i], col = (cell - 1) % cols;
        const neighbors = [cell - cols, cell + cols];
        if (col > 0) neighbors.push(cell - 1);
        if (col < cols - 1) neighbors.push(cell + 1);
        neighbors.forEach(next => { if (remaining.delete(next)) region.push(next); });
      }
      regions.push(region.sort((a, b) => a - b));
    }
    return regions;
  }

  function inkBoundaryLoops(region, cols) {
    const cells = new Set(region), edges = [], outgoing = new Map();
    const add = (x, y, dx, dy, direction) => {
      const edge = { start: [x, y], end: [x + dx, y + dy], direction };
      edges.push(edge);
      const key = `${x},${y}`;
      if (!outgoing.has(key)) outgoing.set(key, []);
      outgoing.get(key).push(edge);
    };
    region.forEach(cell => {
      const x = (cell - 1) % cols, y = Math.floor((cell - 1) / cols);
      if (!cells.has(cell - cols)) add(x, y, 1, 0, 0);
      if (x === cols - 1 || !cells.has(cell + 1)) add(x + 1, y, 0, 1, 1);
      if (!cells.has(cell + cols)) add(x + 1, y + 1, -1, 0, 2);
      if (x === 0 || !cells.has(cell - 1)) add(x, y + 1, 0, -1, 3);
    });
    const unused = new Set(edges), loops = [];
    for (const first of edges) {
      if (!unused.has(first)) continue;
      const loop = [];
      let edge = first;
      while (edge && unused.delete(edge)) {
        loop.push(edge.start);
        if (edge.end[0] === first.start[0] && edge.end[1] === first.start[1]) break;
        const options = (outgoing.get(edge.end.join(",")) || []).filter(next => unused.has(next));
        // Follow the region on the right, keeping diagonal contacts and holes separate.
        const order = [1, 0, 3, 2];
        options.sort((a, b) => order.indexOf((a.direction - edge.direction + 4) % 4)
          - order.indexOf((b.direction - edge.direction + 4) % 4));
        edge = options[0];
      }
      loops.push(loop);
    }
    return loops;
  }

  const inkNoise = seed => { const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return value - Math.floor(value); };
  const inkNumber = value => Number(value.toFixed(2));
  function inkContour(loop, seed) {
    const unit = (a, b) => { const length = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / length, (b[1] - a[1]) / length]; };
    const vertices = loop.map((point, i) => {
      const incoming = unit(loop[(i + loop.length - 1) % loop.length], point);
      const outgoing = unit(point, loop[(i + 1) % loop.length]);
      return [point[0] * 100 - (incoming[1] + outgoing[1]) * 4,
        point[1] * 100 + (incoming[0] + outgoing[0]) * 4];
    });
    const corners = vertices.map((point, i) => {
      const incoming = unit(vertices[(i + vertices.length - 1) % vertices.length], point);
      const outgoing = unit(point, vertices[(i + 1) % vertices.length]);
      return { point, start: [point[0] - incoming[0] * 7, point[1] - incoming[1] * 7],
        end: [point[0] + outgoing[0] * 7, point[1] + outgoing[1] * 7] };
    });
    const points = [];
    corners.forEach((corner, i) => {
      const next = corners[(i + 1) % corners.length], a = corner.end, b = next.start;
      const direction = unit(a, b), steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 12);
      for (let j = 0; j < steps; j += 1) {
        const t = j / steps, wobble = Math.sin(t * Math.PI) * (Math.sin(t * 8 + seed + i) * 1.1 + (inkNoise(seed + i * 19 + j) - .5) * .9);
        points.push([a[0] + (b[0] - a[0]) * t - direction[1] * wobble, a[1] + (b[1] - a[1]) * t + direction[0] * wobble]);
      }
      for (let j = 0; j < 6; j += 1) {
        const t = j / 6, s = 1 - t;
        points.push([s * s * b[0] + 2 * s * t * next.point[0] + t * t * next.end[0],
          s * s * b[1] + 2 * s * t * next.point[1] + t * t * next.end[1]]);
      }
    });
    return points;
  }
  function inkPolygon(points) {
    return points.map((point, i) => `${i ? "L" : "M"}${point.map(inkNumber).join(",")}`).join(" ") + "Z";
  }
  function inkBrush(points, seed, extraWidth = 0) {
    const left = [], right = [];
    points.forEach((point, i) => {
      const before = points[(i + points.length - 1) % points.length], after = points[(i + 1) % points.length];
      const dx = after[0] - before[0], dy = after[1] - before[1], length = Math.hypot(dx, dy) || 1;
      const width = 1 + 1.45 * (.5 + .5 * Math.sin(i * .29 + seed)) + .3 * inkNoise(seed + i) + extraWidth;
      left.push([point[0] - dy / length * width, point[1] + dx / length * width]);
      right.push([point[0] + dy / length * width, point[1] - dx / length * width]);
    });
    return inkPolygon(left) + inkPolygon(right.reverse());
  }
  // Keep the chosen random mix stable while moving pieces or opening the display.
  const INK_PEN = Object.freeze({ weight: 2.2, looseness: 1.8, seed: 17 });
  const inkRandom = (seed, offset = 0) => inkNoise(seed + offset * 19.13);
  function inkBezier(points, a, b, c, d, steps = 20) {
    if (!points.length) points.push(a);
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps, s = 1 - t;
      points.push([s * s * s * a[0] + 3 * s * s * t * b[0] + 3 * s * t * t * c[0] + t * t * t * d[0],
        s * s * s * a[1] + 3 * s * s * t * b[1] + 3 * s * t * t * c[1] + t * t * t * d[1]]);
    }
  }
  function inkBridge(points, target, seed, round = 8) {
    if (!points.length) { points.push(target); return; }
    const a = points[points.length - 1], dx = target[0] - a[0], dy = target[1] - a[1], length = Math.hypot(dx, dy) || 1;
    const bend = (inkRandom(seed, 1) - .5) * round * INK_PEN.looseness;
    inkBezier(points, a, [a[0] + dx * .25 - dy / length * bend, a[1] + dy * .25 + dx / length * bend],
      [a[0] + dx * .75 - dy / length * bend, a[1] + dy * .75 + dx / length * bend], target, 14);
  }
  function inkFold(seed) {
    const points = [];
    let i = 0;
    for (let sum = 28; sum < 177; sum += 15 + inkRandom(seed, i++) * 9) {
      const low = Math.max(12, sum - 88), high = Math.min(88, sum - 12);
      const ends = [[low, sum - low], [high, sum - high]];
      if (i % 2) ends.reverse();
      ends.forEach((point, j) => inkBridge(points,
        [point[0] + (inkRandom(seed, i * 4 + j) - .5) * 6, point[1] + (inkRandom(seed, i * 7 + j) - .5) * 6],
        seed + i * 13 + j, j ? 9 : 22));
    }
    return points;
  }
  function inkRotate(point, angle) {
    return [50 + point[0] * Math.cos(angle) - point[1] * Math.sin(angle),
      50 + point[0] * Math.sin(angle) + point[1] * Math.cos(angle)];
  }
  function inkSweep(seed) {
    const points = [], turns = 3.1 + inkRandom(seed, 1) * .8;
    for (let i = 0; i <= 270; i += 1) {
      const t = i / 270, theta = t * turns * Math.PI * 2;
      const u = (32 + inkRandom(seed, 2) * 5) * Math.cos(theta) + (inkRandom(seed, i + 20) - .5) * .5;
      const v = -29 + 58 * t + Math.sin(theta) * (5 + inkRandom(seed, 3) * 3);
      const p = inkRotate([u, v], -.7 + (inkRandom(seed, 4) - .5) * .2);
      points.push([p[0] + Math.sin(t * 17 + seed) * 1.4 * INK_PEN.looseness, p[1]]);
    }
    return points;
  }
  function inkLoops(seed) {
    const points = [];
    for (let row = 0; row < 3; row += 1) {
      const ringCount = 2.4 + inkRandom(seed, row + 1) * 1.2;
      for (let i = 0; i <= 140; i += 1) {
        const t = i / 140, phase = t * ringCount * Math.PI * 2;
        const u = (row % 2 ? 1 : -1) * (-31 + 62 * t + 9 * Math.sin(phase));
        const v = -23 + row * 23 + (10 + inkRandom(seed, row + 8) * 3) * Math.cos(phase);
        const p = inkRotate([u, v], -.58 + (inkRandom(seed, 9) - .5) * .16);
        if (!i) inkBridge(points, p, seed + row * 17, 20);
        else points.push(p);
      }
    }
    return points;
  }
  function inkSignature(seed) {
    const points = [], anchors = [[15, 70], [70, 16], [43, 61], [87, 28], [18, 87], [45, 55], [88, 68], [23, 39], [74, 84]];
    anchors.forEach((point, i) => inkBridge(points,
      [point[0] + (inkRandom(seed, i) - .5) * 16 * INK_PEN.looseness,
        point[1] + (inkRandom(seed, i + 30) - .5) * 14 * INK_PEN.looseness], seed + i * 23, 26));
    return points;
  }
  function inkWave(seed) {
    const points = [];
    for (let lane = 0; lane < 3; lane += 1) {
      const y = 25 + lane * 24 + (inkRandom(seed, lane) - .5) * 12;
      const a = [lane % 2 ? 86 : 12, y], b = [lane % 2 ? 12 : 86, y + (inkRandom(seed, lane + 8) - .5) * 16];
      inkBridge(points, a, seed + lane, 20);
      inkBezier(points, a, [a[0] + (b[0] - a[0]) * .2, y - 18], [a[0] + (b[0] - a[0]) * .7, y + 17], b, 35);
    }
    return points;
  }
  function inkPenRibbon(points, seed, weight) {
    const left = [], right = [];
    points.forEach((point, i) => {
      const before = points[Math.max(0, i - 1)], after = points[Math.min(points.length - 1, i + 1)];
      const dx = after[0] - before[0], dy = after[1] - before[1], length = Math.hypot(dx, dy) || 1;
      const radius = weight * INK_PEN.weight * (.42 + .65 * (.5 + .5 * Math.sin(i * .09 + seed)) + .18 * inkRandom(seed, i + 50));
      left.push([point[0] - dy / length * radius, point[1] + dx / length * radius]);
      right.push([point[0] + dy / length * radius, point[1] - dx / length * radius]);
    });
    return inkPolygon([...left, ...right.reverse()]);
  }
  function inkCursiveMarks(region, seed, cols) {
    const generators = [["fold", inkFold], ["sweep", inkSweep], ["loops", inkLoops], ["signature", inkSignature], ["wave", inkWave]];
    return region.map(cell => {
      const s = seed + cell * 41, [style, generate] = generators[Math.floor(inkRandom(s, 11) * generators.length)];
      const transform = (points, scale, angle = 0) => points.map(point => {
        const p = inkRotate([(point[0] - 50) * scale, (point[1] - 50) * scale], angle);
        return [p[0] + (cell - 1) % cols * 100, p[1] + Math.floor((cell - 1) / cols) * 100];
      });
      const points = transform(generate(s), .7 + inkRandom(s, 3) * .22, (inkRandom(s, 7) - .5) * .55);
      const path = `<path data-ink-style="${style}" data-ink-cell="${cell}" d="${inkPenRibbon(points, s, .65 + inkRandom(s, 5) * .45)}" opacity="${inkNumber(.66 + inkRandom(s, 6) * .13)}"/>`;
      return path;
    }).join("");
  }

  // Original pen strokes: these warnings stay handwritten without a font download.
  const INK_WARNING_GLYPHS = Object.freeze({
    "危": [
      [[49, 9], [41, 22], [26, 34]], [[41, 22], [69, 18], [60, 35]],
      [[32, 39], [56, 36], [84, 34]], [[34, 39], [31, 59], [24, 76], [15, 88]],
      [[45, 51], [69, 48], [67, 65], [60, 71], [52, 68]],
      [[44, 51], [41, 76], [45, 85], [71, 84], [82, 78], [85, 68]]
    ],
    "险": [
      [[12, 20], [29, 17], [20, 40], [29, 55], [25, 66], [17, 63]], [[12, 20], [11, 54], [9, 88]],
      [[58, 12], [48, 30], [34, 44]], [[58, 12], [72, 27], [89, 39]], [[45, 44], [72, 40]],
      [[38, 55], [45, 71]], [[54, 52], [59, 66]], [[78, 51], [69, 72], [60, 82]],
      [[32, 87], [59, 83], [86, 80]]
    ],
    "死": [
      [[16, 20], [45, 17], [85, 14]], [[40, 20], [31, 39], [17, 53]],
      [[31, 40], [52, 36], [44, 59], [29, 77], [13, 88]], [[27, 53], [38, 61]],
      [[62, 23], [59, 52], [58, 77], [65, 85], [84, 83], [90, 71]],
      [[84, 39], [72, 51], [60, 59]]
    ],
    "!": [[[51, 10], [47, 34], [44, 58]], [[44, 78], [43, 83]]]
  });
  const INK_WARNING_EXTRAS = Object.freeze({
    base: {
      "禁": [[[10,25],[26,24],[46,22]],[[28,8],[27,29],[27,49]],[[27,25],[19,36],[8,45]],[[29,28],[37,34],[46,42]],[[51,25],[69,23],[92,21]],[[69,8],[68,28],[68,49]],[[67,25],[59,37],[48,46]],[[70,26],[80,37],[94,44]],[[29,58],[50,56],[75,55]],[[16,71],[49,68],[89,67]],[[53,69],[53,83],[51,93],[43,89]],[[35,77],[29,84],[19,91]],[[70,76],[79,82],[87,90]]],
      "止": [[[52,12],[52,48],[51,86]],[[52,39],[67,37],[84,36]],[[27,43],[27,63],[27,86]],[[13,87],[48,86],[90,84]]],
      "入": [[[51,28],[45,48],[35,67],[21,83],[12,89]],[[32,13],[47,26],[56,47],[68,68],[83,83],[93,87]]],
      "内": [[[20,27],[19,58],[18,90]],[[20,28],[50,26],[82,25],[83,57],[82,90],[72,86]],[[53,9],[53,30],[51,49],[42,65],[29,78]],[[52,48],[63,59],[74,75]]],
      "此": [[[31,15],[31,46],[30,81]],[[31,43],[40,41],[48,40]],[[15,45],[15,65],[14,84]],[[10,86],[28,83],[48,77]],[[86,33],[74,43],[57,53]],[[57,14],[56,45],[56,73],[59,83],[68,88],[82,86],[89,79],[90,68]]],
      "面": [[[16,15],[49,13],[88,12]],[[54,15],[49,23],[44,31]],[[20,31],[20,58],[19,89]],[[20,32],[48,30],[82,29],[82,58],[82,89]],[[40,32],[40,57],[40,85]],[[62,31],[63,57],[63,85]],[[40,49],[50,48],[63,48]],[[40,68],[50,66],[63,66]],[[20,88],[49,86],[82,86]]],
      "向": [[[58,9],[51,18],[41,28]],[[19,28],[19,58],[18,91]],[[20,29],[49,27],[83,26],[84,58],[83,91],[73,87]],[[36,46],[36,59],[36,75]],[[36,47],[50,45],[66,44],[66,60],[66,75]],[[36,74],[50,73],[66,73]]],
      "敌": [[[44,12],[32,18],[13,22]],[[10,35],[29,33],[49,32]],[[31,18],[30,36],[29,54]],[[14,55],[14,70],[14,86]],[[14,56],[30,54],[45,53],[45,69],[45,86]],[[14,85],[29,83],[45,83]],[[67,10],[63,26],[54,43]],[[63,29],[77,27],[91,25]],[[83,29],[79,49],[69,69],[57,83],[49,90]],[[58,43],[65,63],[77,80],[94,90]]]
    },
    round: {
      "危": [[[50,10],[47,17],[39,26],[27,35]],[[40,24],[53,21],[67,20],[70,22],[67,29],[61,37]],[[31,41],[48,39],[66,38],[84,38]],[[34,41],[33,53],[30,66],[24,79],[16,88]],[[45,53],[55,51],[68,52],[71,55],[70,63],[65,70],[58,72],[52,68]],[[44,53],[42,66],[42,78],[46,84],[55,87],[70,87],[80,82],[85,73],[85,67]]],
      "险": [[[13,21],[23,19],[29,21],[26,31],[21,41],[26,49],[29,57],[27,64],[22,67],[17,64]],[[13,21],[12,41],[12,61],[11,87]],[[59,13],[55,24],[48,34],[36,45]],[[59,14],[65,23],[75,33],[88,41]],[[44,46],[58,44],[72,45]],[[39,57],[42,62],[45,71]],[[54,54],[58,59],[59,67]],[[79,54],[75,64],[69,74],[61,82]],[[33,87],[48,86],[67,85],[86,85]]],
      "死": [[[16,21],[36,20],[59,19],[84,19]],[[40,22],[36,32],[28,43],[18,53]],[[30,42],[41,40],[49,41],[49,48],[44,61],[33,75],[16,87]],[[27,54],[32,57],[38,63]],[[62,24],[60,43],[60,63],[61,77],[66,84],[76,86],[85,83],[90,76],[90,70]],[[84,41],[78,48],[70,54],[61,59]]],
      "!": [[[52,10],[52,22],[50,37],[47,51],[45,61]],[[44,79],[45,77],[48,78],[49,81],[47,84],[44,84],[43,82],[44,79]]]
    },
    running: {
      "危": [[[52,8],[44,20],[33,30],[24,36]],[[37,24],[56,19],[72,18],[68,27],[59,38],[49,40],[31,43],[57,39],[86,34]],[[34,41],[32,57],[25,74],[13,90]],[[46,54],[61,49],[72,48],[72,58],[66,69],[58,73],[51,68]],[[45,53],[41,70],[42,81],[49,86],[67,85],[80,79],[88,66]]],
      "险": [[[12,22],[31,17],[25,31],[20,41],[29,53],[27,62],[22,67],[17,63]],[[13,20],[11,47],[9,89]],[[60,10],[53,26],[43,38],[33,47]],[[59,13],[67,25],[78,35],[91,41]],[[43,46],[59,42],[74,41]],[[38,56],[45,70],[49,60],[53,52],[60,66]],[[80,50],[75,65],[66,78],[58,84],[38,90],[60,85],[88,80]]],
      "死": [[[14,23],[36,19],[62,16],[87,13]],[[40,22],[34,35],[23,47],[15,54]],[[29,43],[45,37],[54,37],[48,56],[38,71],[25,83],[12,90]],[[25,54],[35,62],[40,65]],[[64,22],[61,44],[58,67],[60,79],[68,85],[82,82],[91,72],[92,65]],[[87,36],[75,48],[62,57],[56,58]]],
      "!": [[[57,8],[54,20],[49,37],[45,53],[43,62]],[[43,78],[46,80],[45,85],[41,87],[40,83],[43,78]]]
    }
  });
  const INK_DRAGON_GLYPHS = Object.freeze({
    "黑": [[[25,10],[25,44]],[[25,11],[77,10],[77,44]],[[37,21],[44,31]],[[65,20],[58,31]],[[25,45],[77,43]],[[51,12],[50,68]],[[23,57],[79,55]],[[13,71],[88,68]],[[25,80],[18,93]],[[42,79],[45,92]],[[59,78],[64,91]],[[77,78],[86,90]]],
    "炎": [[[25,14],[32,26]],[[74,11],[64,25]],[[49,8],[46,26],[34,39],[17,46]],[[49,24],[63,36],[82,43]],[[25,58],[32,70]],[[76,55],[65,68]],[[50,49],[46,71],[33,86],[15,94]],[[50,69],[62,82],[85,92]]],
    "弹": [[[10,17],[33,16],[31,35]],[[11,37],[31,35]],[[13,36],[11,56],[32,54],[29,78],[23,89],[15,84]],[[49,10],[56,21]],[[79,8],[69,22]],[[46,28],[46,62]],[[46,28],[84,26],[84,60]],[[47,45],[83,43]],[[46,63],[84,60]],[[66,28],[65,93]],[[39,77],[93,73]]],
    "毁": [[[30,11],[15,21]],[[15,20],[15,51]],[[15,34],[27,32]],[[30,19],[45,17],[45,49]],[[33,32],[45,31]],[[15,52],[45,49]],[[12,65],[44,62]],[[28,64],[28,84]],[[8,88],[48,83]],[[62,14],[60,28],[53,39]],[[62,15],[79,14],[78,32],[83,37],[91,33]],[[54,50],[85,47],[77,66],[63,82],[49,91]],[[56,52],[66,70],[81,84],[93,90]]],
    "灭": [[[11,14],[90,11]],[[27,31],[35,45]],[[78,28],[67,43]],[[50,22],[47,51],[35,73],[16,90]],[[50,49],[64,72],[86,88]]],
    "爆": [[[9,32],[15,43]],[[33,25],[24,39]],[[20,11],[20,45],[16,68],[7,87]],[[20,56],[29,68],[36,78]],[[46,10],[46,35]],[[46,11],[79,9],[79,34]],[[47,23],[79,21]],[[46,36],[79,34]],[[40,46],[86,43]],[[52,36],[51,58]],[[72,35],[72,58]],[[36,61],[91,58]],[[51,60],[43,68],[36,73]],[[73,59],[82,66],[93,70]],[[64,63],[64,87],[61,94],[54,89]],[[39,77],[54,72],[48,85],[37,93]],[[77,72],[72,80]],[[67,77],[78,87],[91,92]]],
    "裂": [[[10,14],[51,11]],[[29,15],[22,26],[11,37]],[[21,28],[42,25],[37,38],[24,49],[10,56]],[[21,35],[28,40]],[[61,12],[60,34]],[[80,8],[79,43],[73,50],[65,45]],[[50,50],[55,58]],[[12,64],[90,61]],[[51,63],[35,76],[12,84]],[[36,74],[35,93],[55,84]],[[77,68],[66,77]],[[56,67],[67,81],[90,92]]],
    "疾": [[[46,9],[53,16]],[[28,24],[88,21]],[[28,23],[27,49],[22,72],[10,91]],[[10,30],[19,40]],[[7,60],[25,48]],[[56,30],[49,42],[38,53]],[[50,41],[83,37]],[[35,62],[90,58]],[[63,41],[61,64],[52,80],[35,93]],[[62,64],[74,80],[93,90]]],
    "风": [[[24,14],[24,41],[20,67],[10,90]],[[24,15],[77,12],[76,49],[81,76],[90,88],[94,72]],[[38,30],[49,47],[64,65],[71,74]],[[66,29],[57,48],[41,68],[29,77]]],
    "巨": [[[17,18],[87,14]],[[18,17],[17,87],[90,83]],[[19,38],[74,34],[74,61]],[[19,64],[74,61]]],
    "龙": [[[15,36],[86,32]],[[48,12],[45,40],[35,66],[17,89]],[[52,30],[50,67],[52,82],[62,88],[79,86],[88,73]],[[79,43],[64,60],[43,77]],[[68,14],[78,23]]],
    "吐": [[[11,31],[11,70]],[[11,32],[35,29],[35,68]],[[11,71],[35,68]],[[64,13],[63,83]],[[43,45],[85,41]],[[39,87],[92,82]]],
    "息": [[[53,8],[44,17]],[[29,19],[29,58]],[[29,20],[75,18],[75,56]],[[30,33],[74,30]],[[30,45],[74,42]],[[29,59],[75,56]],[[19,73],[10,88]],[[33,68],[34,83],[40,91],[57,93],[71,90],[77,79]],[[48,66],[57,75]],[[81,68],[92,81]]],
    "原": [[[18,16],[90,12]],[[19,15],[18,49],[13,75],[8,91]],[[58,22],[50,31]],[[35,33],[35,64]],[[35,34],[78,31],[78,62]],[[36,48],[77,45]],[[35,65],[78,62]],[[57,65],[57,86],[53,93],[46,88]],[[42,73],[29,88]],[[72,71],[86,84]]],
    "子": [[[22,19],[77,14],[66,28],[52,38]],[[52,38],[52,78],[47,89],[37,84]],[[10,54],[91,49]]],
    "腐": [[[47,9],[53,15]],[[19,22],[86,20]],[[19,22],[18,52],[13,76],[9,91]],[[37,29],[26,47]],[[32,40],[32,58]],[[44,38],[82,36]],[[67,28],[67,56],[61,58]],[[46,45],[53,52]],[[29,65],[29,92]],[[29,65],[83,64],[82,92],[75,92]],[[54,67],[47,75],[36,79]],[[54,69],[63,75],[74,79]],[[55,79],[47,87],[36,91]],[[55,81],[64,87],[74,91]]],
    "蚀": [[[26,10],[17,28]],[[17,28],[37,26],[30,37]],[[23,40],[22,84],[38,73]],[[47,33],[47,62]],[[47,33],[84,32],[84,61],[47,62]],[[65,14],[65,83]],[[42,87],[86,81]],[[80,72],[90,90]]],
    "吾": [[[21,14],[80,13]],[[42,15],[36,49]],[[23,32],[66,31],[63,51]],[[13,53],[88,51]],[[27,65],[27,90]],[[27,65],[76,64],[76,89]],[[27,90],[76,89]]],
    "即": [[[18,15],[46,14],[46,55]],[[19,34],[45,34]],[[19,55],[45,55]],[[18,15],[18,83],[43,72]],[[31,63],[47,79]],[[63,16],[84,15],[84,64],[75,68]],[[63,16],[63,92]]],
    "是": [[[27,12],[27,43]],[[27,12],[76,12],[76,43]],[[28,27],[75,27]],[[27,43],[75,43]],[[13,55],[88,54]],[[51,55],[51,86]],[[52,70],[77,69]],[[34,65],[28,79],[12,92]],[[30,77],[45,86],[65,91],[90,91]]],
    "大": [[[13,39],[88,34]],[[52,12],[48,46],[36,71],[14,91]],[[50,43],[64,69],[86,89]]],
    "灾": [[[48,9],[54,17]],[[19,23],[16,39]],[[19,26],[85,24],[81,39]],[[28,48],[34,61]],[[76,45],[64,59]],[[53,41],[52,63],[42,79],[18,92]],[[52,65],[66,80],[89,92]]],
    "变": [[[47,9],[54,17]],[[12,26],[88,25]],[[41,27],[41,53],[35,60]],[[59,27],[59,60]],[[27,35],[18,52]],[[74,35],[85,52]],[[23,65],[77,64],[63,78],[44,87],[12,92]],[[30,70],[47,81],[66,89],[89,92]]]
  });
  const INK_MONSTER_GLYPHS = Object.freeze({
    "肉": [[[18,28],[18,60],[17,91]],[[19,28],[49,26],[82,25],[83,60],[82,91],[73,87]],[[51,32],[43,46],[31,57]],[[49,43],[60,50],[71,58]],[[51,59],[43,73],[31,84]],[[49,71],[61,78],[72,85]]],
    "咕": [[[9,30],[9,73]],[[9,31],[33,28],[33,71]],[[9,73],[33,71]],[[43,32],[91,29]],[[68,11],[66,54]],[[47,55],[47,89]],[[47,56],[85,53],[85,87]],[[47,89],[85,87]]],
    "嘎": [[[8,32],[8,72]],[[8,33],[28,31],[28,70]],[[8,72],[28,70]],[[38,13],[89,10]],[[60,13],[55,24]],[[42,26],[42,52]],[[42,26],[79,24],[79,50]],[[43,35],[79,33]],[[43,44],[79,42]],[[42,53],[80,51]],[[34,65],[92,60]],[[64,52],[69,71],[78,87],[89,92],[93,82]],[[87,69],[72,82],[52,94]],[[81,51],[88,56]]],
    "铁": [[[24,10],[18,24],[8,39]],[[19,28],[39,25]],[[12,45],[37,41]],[[10,61],[39,57]],[[25,30],[23,84],[41,72]],[[61,13],[54,31],[46,42]],[[55,32],[85,28]],[[43,51],[93,46]],[[69,22],[66,53],[56,76],[41,92]],[[65,54],[77,76],[94,89]]],
    "离": [[[47,9],[54,18]],[[13,25],[89,22]],[[33,32],[61,50]],[[66,30],[39,52]],[[25,31],[25,57],[76,54]],[[76,31],[76,54]],[[19,65],[18,93]],[[19,66],[83,62],[84,91],[76,89]],[[52,58],[38,81],[67,78]],[[62,72],[74,86]]],
    "攻": [[[9,28],[44,24]],[[27,27],[26,76]],[[6,84],[47,74]],[[65,10],[60,28],[49,47]],[[59,29],[93,25]],[[82,29],[77,50],[66,73],[47,92]],[[53,43],[64,63],[80,81],[94,89]]],
    "城": [[[8,38],[36,34]],[[24,14],[23,76]],[[6,85],[40,73]],[[48,28],[94,22]],[[49,28],[47,55],[41,78],[31,92]],[[48,48],[63,46],[62,68],[56,76],[50,70]],[[71,10],[72,39],[77,69],[85,88],[93,89],[95,77]],[[89,37],[82,57],[68,78],[56,91]],[[83,11],[91,17]]],
    "炮": [[[9,32],[15,45]],[[35,28],[25,43]],[[22,12],[22,49],[17,74],[7,91]],[[21,57],[32,71],[38,82]],[[57,10],[52,27],[41,43]],[[52,26],[87,22],[86,50],[83,67],[76,70]],[[53,42],[53,62]],[[53,42],[72,40],[72,60]],[[53,62],[72,60]],[[48,42],[48,77],[55,88],[79,89],[91,83],[94,73]]],
    "五": [[[20,17],[86,13]],[[46,18],[36,77]],[[20,44],[67,40],[65,78]],[[10,84],[93,79]]],
    "指": [[[8,34],[39,29]],[[25,10],[24,85],[18,93],[11,87]],[[7,61],[40,47]],[[85,16],[65,28],[49,33]],[[49,10],[49,39],[57,45],[78,44],[88,35]],[[50,57],[49,91]],[[50,57],[83,54],[83,88]],[[50,73],[83,70]],[[49,91],[83,88]]],
    "不": [[[12,20],[91,16]],[[57,18],[43,39],[28,60],[10,75]],[[53,35],[51,92]],[[62,42],[77,56],[91,73]]],
    "行": [[[35,10],[25,23],[12,33]],[[38,32],[25,49],[10,62]],[[26,48],[24,91]],[[51,20],[86,17]],[[43,44],[93,40]],[[72,43],[71,83],[66,92],[56,88]]],
    "如": [[[26,12],[22,38],[15,61],[42,78]],[[8,40],[43,35],[35,62],[23,79],[7,92]],[[18,61],[33,72],[46,88]],[[54,29],[54,86]],[[54,30],[87,26],[87,83]],[[54,86],[87,83]]],
    "来": [[[17,24],[87,20]],[[25,35],[35,46]],[[78,31],[66,45]],[[10,54],[92,49]],[[53,10],[50,92]],[[48,54],[31,72],[11,86]],[[54,53],[71,70],[92,82]]],
    "神": [[[23,11],[29,20]],[[10,32],[36,28],[29,47],[10,64]],[[25,49],[24,92]],[[28,50],[39,60]],[[48,31],[47,75]],[[48,32],[88,28],[88,72]],[[48,53],[87,49]],[[47,75],[88,72]],[[68,10],[66,94]]],
    "冲": [[[12,21],[23,31]],[[10,62],[29,47],[21,77],[11,91]],[[41,32],[40,70]],[[41,33],[85,29],[85,67]],[[40,70],[85,67]],[[64,11],[62,93]]],
    "击": [[[22,28],[82,24]],[[10,49],[93,45]],[[53,10],[51,83]],[[25,62],[25,88],[79,85]],[[79,60],[79,85]]],
    "波": [[[12,17],[24,25]],[[8,38],[20,46]],[[9,80],[28,57],[17,91]],[[62,12],[61,52]],[[40,31],[89,27],[83,41]],[[41,30],[39,56],[33,76],[22,91]],[[43,55],[82,51],[71,70],[55,85],[38,94]],[[45,58],[59,74],[77,87],[94,92]]],
    "能": [[[31,10],[16,32],[44,29]],[[37,18],[49,36]],[[16,43],[16,92]],[[16,44],[43,40],[43,87],[37,92],[31,87]],[[17,59],[42,55]],[[17,74],[42,70]],[[89,16],[72,28],[58,34]],[[58,10],[58,37],[63,44],[81,43],[91,34]],[[90,60],[73,71],[58,77]],[[58,53],[58,83],[64,91],[81,90],[92,80]]],
    "坐": [[[34,16],[26,34],[12,48]],[[31,29],[42,43]],[[73,14],[64,32],[54,47]],[[69,28],[85,43]],[[21,61],[84,56]],[[51,42],[49,86]],[[10,89],[92,84]]],
    "物": [[[21,13],[15,32],[7,44]],[[17,33],[39,29]],[[8,53],[42,47]],[[26,18],[24,93]],[[6,78],[42,65]],[[60,10],[54,29],[43,45]],[[53,29],[91,24],[90,57],[83,86],[74,92],[66,86]],[[64,31],[59,53],[49,73],[39,86]],[[77,28],[72,52],[60,75],[47,93]]],
    "牛": [[[34,10],[28,28],[17,44]],[[29,29],[83,25]],[[9,55],[94,50]],[[53,11],[51,93]]],
    "开": [[[20,18],[86,14]],[[9,43],[94,38]],[[36,19],[35,48],[28,73],[14,92]],[[70,17],[69,92]]],
    "放": [[[24,10],[31,19]],[[7,31],[46,27]],[[25,31],[23,52],[16,75],[7,91]],[[24,49],[42,45],[37,80],[31,91],[23,86]],[[66,11],[60,29],[49,47]],[[60,29],[93,25]],[[82,29],[76,53],[66,73],[48,92]],[[53,43],[65,65],[80,83],[94,90]]],
    "世": [[[9,36],[93,31]],[[25,12],[24,85],[92,80]],[[49,9],[49,63]],[[74,8],[73,61]],[[49,63],[73,61]]],
    "界": [[[23,12],[23,49]],[[23,13],[78,10],[78,46]],[[24,31],[77,28]],[[50,13],[49,47]],[[23,49],[78,46]],[[50,52],[33,68],[11,80]],[[51,53],[70,68],[92,76]],[[37,67],[36,82],[26,95]],[[67,65],[66,95]]],
    "F": [[[24,87],[25,13],[82,11]],[[25,46],[70,44]]],
    "E": [[[22,89],[23,11],[84,9]],[[24,48],[72,46]],[[23,89],[85,87]]],
    "N": [[[19,89],[19,11],[81,89],[82,10]]],
    "U": [[[19,12],[18,61],[23,78],[37,88],[54,90],[72,81],[81,63],[82,11]]],
    "王": [[[22,18],[86,13]],[[26,48],[80,44]],[[53,17],[50,83]],[[9,88],[93,81]]],
    "好": [[[27,12],[22,39],[15,63],[43,81]],[[8,40],[44,35],[36,63],[23,81],[7,93]],[[18,62],[34,74],[46,90]],[[52,21],[87,17],[76,32],[67,40]],[[67,40],[67,81],[61,91],[53,85]],[[45,57],[94,51]]],
    "X": [[[18,13],[44,43],[83,87]],[[83,12],[51,49],[18,88]]],
    "蛋": [[[18,12],[84,9],[78,25]],[[24,31],[76,28]],[[48,13],[47,48]],[[48,34],[68,40],[88,41]],[[29,33],[21,45],[10,52]],[[23,43],[37,48],[62,51],[89,48]],[[27,59],[26,79]],[[27,60],[77,56],[77,76]],[[26,79],[77,76]],[[52,51],[50,89]],[[13,94],[87,87]],[[79,79],[92,94]]],
    "吃": [[[9,31],[9,73]],[[9,32],[32,29],[32,71]],[[9,73],[32,71]],[[56,10],[49,28],[39,44]],[[50,28],[90,23]],[[48,46],[80,41],[64,57],[48,72],[45,81],[51,90],[78,90],[92,82],[94,72]]],
    "嚼": [[[6,33],[9,37],[12,58]],[[11,34],[22,32],[26,33],[27,35],[25,46],[23,47]],[[14,53],[21,51],[28,51]],
      [[70,10],[64,9],[56,13],[42,18]],[[41,22],[46,26],[48,29]],[[55,20],[59,25]],[[74,15],[76,18],[65,26]],
      [[36,33],[38,35],[40,38],[43,49]],[[41,33],[43,34],[65,30],[74,29],[79,29],[81,32],[76,44]],[[53,34],[54,42],[55,43]],[[62,32],[65,34],[63,41],[62,41]],[[44,47],[46,46],[74,41]],
      [[38,57],[38,55],[48,52],[52,52],[54,54],[54,55],[51,70],[51,72]],[[37,64],[38,63],[40,63],[45,62]],[[37,71],[38,70],[46,69],[48,68]],[[30,53],[34,56],[35,59],[35,74],[34,85],[39,84],[46,79]],[[46,76],[51,80],[52,84]],
      [[58,62],[63,62],[85,57],[89,57],[94,58]],[[72,48],[77,53],[76,88],[75,92],[71,90],[63,86]],[[58,70],[62,73],[64,76]]],
    "失": [[[26,19],[29,23],[21,39],[13,46]],[[27,35],[68,28]],[[12,58],[19,59],[34,55],[72,50],[81,52]],[[42,6],[48,11],[44,61],[35,79],[19,90],[6,94]],[[48,58],[65,81],[77,90],[94,94]]],
    "时": [[[6,20],[9,24],[10,45],[8,72],[9,80]],[[13,22],[15,23],[26,20],[31,23],[30,80]],[[13,49],[17,47],[24,47]],[[12,76],[14,74],[24,73]],[[38,38],[44,39],[91,32],[94,33]],[[67,7],[73,11],[71,93],[56,88]],[[43,53],[53,61],[55,65]]],
    "事": [[[11,22],[17,23],[78,16],[87,18]],[[25,30],[29,34],[32,46]],[[30,30],[32,31],[62,26],[67,30],[62,36]],[[33,42],[61,38],[67,39]],[[24,52],[29,53],[67,48],[70,52],[67,66],[68,68]],[[10,65],[16,66],[83,58],[90,60]],[[25,74],[28,75],[63,70],[70,71]],[[45,6],[49,11],[48,91],[46,94],[32,89]]],
    "市": [[[42,6],[51,11],[53,15]],[[11,28],[18,29],[77,20],[89,23]],[[26,41],[29,43],[30,53],[28,64],[29,69]],[[32,41],[34,43],[68,38],[71,41],[69,63],[58,61]],[[45,27],[49,30],[49,94]]],
    "视": [[[28,11],[37,17],[39,21]],[[11,37],[20,38],[31,34],[36,35],[24,55],[9,71],[6,72]],[[28,54],[29,89]],[[35,52],[42,59]],[[47,20],[50,25],[50,58]],[[51,21],[70,18],[74,21],[74,58]],[[57,30],[62,33],[57,64],[50,77],[37,85]],[[62,55],[65,61],[65,83],[74,86],[88,85],[93,83],[94,68]]],
    "试": [[[27,15],[37,24]],[[6,47],[13,47],[24,42],[28,42],[25,75],[26,78],[31,76],[40,67]],[[43,45],[52,45],[78,38]],[[42,59],[47,60],[62,57]],[[50,62],[52,63],[52,71],[50,73]],[[38,79],[42,80],[63,69]],[[57,12],[63,16],[68,54],[77,76],[88,87],[91,88],[94,73]],[[74,19],[84,28]]],
    "室": [[[43,6],[52,11],[55,15]],[[21,23],[22,28],[15,44]],[[25,29],[75,22],[79,24],[80,27],[73,35]],[[33,41],[62,37],[66,38]],[[48,46],[45,47],[34,61],[37,62],[62,57]],[[59,49],[67,56],[68,61]],[[28,75],[37,76],[62,72],[69,73]],[[45,62],[48,64],[47,88]],[[15,92],[21,94],[77,89],[85,92]]],
    "诗": [[[27,13],[36,18],[39,22]],[[6,45],[11,45],[25,39],[29,39],[30,42],[27,72],[28,76],[33,74],[42,66]],[[51,31],[60,31],[74,26],[79,26]],[[62,9],[66,13],[65,38],[63,41]],[[40,47],[86,39],[94,40]],[[43,61],[86,55],[92,56]],[[69,45],[74,51],[73,87],[71,91],[59,86]],[[48,67],[57,75]]],
    "s": [[[68,20],[52,11],[31,17],[28,35],[41,44],[61,45],[73,55],[69,72],[51,82],[29,78]]],
    "h": [[[21,10],[20,89]],[[21,48],[39,39],[57,44],[60,88]]],
    "i": [[[46,18],[46,24]],[[46,41],[46,88]]],
    "食": [[[50,9],[40,24],[24,36],[8,42]],[[50,9],[62,20],[76,30],[88,35]],[[38,20],[43,27],[46,33]],[[28,32],[60,30]],[[28,32],[27,58],[24,74]],[[60,30],[59,54]],[[28,43],[59,41]],[[26,56],[59,54]],[[59,53],[48,69],[35,84]],[[31,57],[50,64],[70,70],[85,73]]],
    "尸": [[[25,12],[52,10],[80,12],[78,43],[70,45]],[[23,14],[22,46],[17,66],[9,88]],[[27,44],[48,42],[70,44]]],
    "十": [[[12,30],[88,26]],[[51,9],[50,91]]],
    "石": [[[12,19],[86,15]],[[49,18],[34,37],[12,56]],[[23,55],[79,51],[80,88],[18,91]]],
    "师": [[[33,9],[29,28],[23,52],[14,74],[7,90]],[[16,20],[16,44],[15,64]],[[38,13],[64,11],[89,9]],[[42,30],[42,52],[41,73]],[[42,30],[65,28],[87,26],[87,58],[87,72],[80,79]],[[64,15],[63,52],[63,92]]],
    "士": [[[16,22],[84,18]],[[50,10],[49,87]],[[11,87],[90,83]]],
    "血": [[[52,9],[43,25]],[[24,28],[23,84]],[[24,29],[81,25],[81,81]],[[43,28],[42,83]],[[61,27],[61,82]],[[9,90],[93,84]]],
    "粪": [[[31,17],[40,23]],[[65,12],[67,15],[58,22]],[[24,31],[76,27]],[[46,8],[51,12],[50,49]],[[47,32],[35,43],[20,50]],[[52,31],[71,45],[89,47]],[[27,59],[72,56]],[[36,50],[40,55],[40,69]],[[56,47],[59,51],[55,68]],[[8,74],[92,71]],[[42,81],[21,92]],[[57,77],[74,91]]],
    "这": [[[53,8],[65,18]],[[43,34],[85,27]],[[66,33],[69,38],[61,59],[41,73]],[[46,47],[70,66],[79,78]],[[22,11],[33,22]],[[8,44],[29,42],[25,56],[30,70],[28,75]],[[8,80],[13,82],[28,77],[71,92],[92,89]]],
    "就": [[[28,10],[38,18]],[[8,34],[48,29]],[[16,43],[20,46],[24,61]],[[22,43],[38,40],[41,43],[37,52]],[[25,57],[41,56]],[[30,59],[33,62],[32,82],[23,80]],[[16,67],[12,81]],[[38,66],[45,74]],[[50,43],[81,39]],[[60,8],[65,13],[60,52],[50,77],[38,92]],[[66,50],[69,88],[89,88],[92,72]],[[74,22],[86,30]]],
    "屎": [[[38,11],[66,8],[70,12],[64,20]],[[36,28],[70,24]],[[31,9],[34,15],[27,49],[18,69],[8,81]],[[38,39],[44,46]],[[70,33],[72,36],[62,45]],[[31,57],[83,52]],[[51,31],[55,36],[53,92]],[[51,57],[40,72],[26,83]],[[57,57],[76,78],[92,81]]],
    "蹦": [[[9,13],[9,34]],[[9,14],[31,12],[31,33]],[[9,35],[31,33]],[[21,35],[20,81]],[[20,54],[32,52]],[[9,55],[9,83]],[[5,89],[20,82],[34,75]],[[61,7],[61,29]],[[43,14],[43,31],[81,28],[81,12]],[[42,39],[42,70],[37,91]],[[42,40],[58,38],[58,88],[52,92],[48,88]],[[43,56],[57,54]],[[42,72],[57,70]],[[66,38],[66,70],[62,91]],[[66,39],[85,37],[85,88],[78,92],[73,88]],[[67,55],[84,53]],[[66,71],[84,69]]],
    "跳": [[[9,13],[9,34]],[[9,14],[30,12],[30,33]],[[9,35],[30,33]],[[21,35],[20,81]],[[20,54],[32,52]],[[9,55],[9,83]],[[5,89],[20,82],[34,75]],[[53,10],[53,44],[49,66],[42,81],[33,93]],[[70,9],[69,63],[70,81],[77,89],[87,87],[92,77]],[[39,27],[47,37]],[[91,23],[77,37]],[[37,62],[49,50]],[[74,52],[87,65]]],
    "骇": [[[9,16],[31,14],[27,40]],[[12,17],[10,50],[30,47]],[[28,38],[35,39],[32,78],[27,89],[18,84]],[[5,68],[29,64]],[[62,9],[68,17]],[[41,27],[91,24]],[[61,28],[48,44],[72,42]],[[78,31],[62,52],[43,64]],[[83,47],[67,68],[43,85]],[[73,69],[89,89]]],
    "逼": [[[11,13],[20,26]],[[5,43],[22,40],[19,66],[13,74]],[[12,75],[22,82],[40,88],[66,91],[93,89]],[[33,12],[88,9]],[[42,22],[42,36]],[[42,23],[80,20],[80,35]],[[42,37],[80,35]],[[34,47],[34,76]],[[34,48],[87,44],[87,73]],[[35,62],[86,59]],[[61,46],[61,74]],[[34,77],[87,73]]],
    "掌": [[[48,8],[49,24]],[[28,12],[35,22]],[[75,11],[65,23]],[[15,30],[13,43]],[[16,31],[85,27],[88,40]],[[34,38],[34,50]],[[34,39],[69,36],[69,48]],[[34,51],[69,48]],[[72,56],[50,60],[27,62]],[[22,72],[78,68]],[[12,83],[88,78]],[[51,60],[51,88],[47,96],[38,91]]],
    "椅": [[[8,32],[39,29]],[[24,9],[23,91]],[[22,34],[15,54],[5,68]],[[25,43],[35,53]],[[43,24],[88,21]],[[66,8],[64,25],[54,38],[42,46]],[[65,26],[76,35],[91,43]],[[39,51],[95,47]],[[82,49],[82,84],[78,94],[69,89]],[[48,62],[48,79]],[[48,63],[67,60],[67,77]],[[48,80],[67,77]]],
    "想": [[[7,26],[43,22]],[[25,8],[24,62]],[[23,28],[15,44],[5,54]],[[26,33],[39,45]],[[51,12],[51,58]],[[51,13],[84,10],[84,56]],[[52,28],[83,26]],[[52,43],[83,40]],[[51,59],[84,56]],[[17,73],[8,89]],[[33,67],[34,83],[41,92],[58,94],[73,89],[79,78]],[[49,66],[59,77]],[[82,67],[93,81]]],
    "玩": [[[8,18],[36,15]],[[10,44],[34,41]],[[23,17],[22,75]],[[5,82],[39,73]],[[48,17],[85,14]],[[42,39],[94,35]],[[58,39],[55,62],[47,79],[35,92]],[[76,37],[73,68],[74,82],[80,89],[91,86],[95,73]]]
  });
  function inkWarningGlyph(character, box, seed, weight, angle = -.06, hand = -1) {
    const family = ["note", "round", "running"][hand < 0 ? Math.floor(inkRandom(seed, 27) * 3) : hand % 3];
    const paths = INK_WARNING_EXTRAS[family]?.[character] || INK_WARNING_GLYPHS[character]
      || INK_WARNING_EXTRAS.base[character] || INK_DRAGON_GLYPHS[character] || INK_MONSTER_GLYPHS[character];
    // Never draw a missing glyph as an exclamation mark; leave it out and mark it for tests.
    if (!paths) return `<g data-warning-glyph="${character}" data-warning-missing="true" data-warning-box="${box.map(inkNumber).join(",")}"></g>`;
    return `<g data-warning-glyph="${character}" data-warning-hand="${family}" data-warning-box="${box.map(inkNumber).join(",")}">${paths.map((stroke, index) => {
      const slant = family === "running" ? .1 : family === "round" ? -.025 : 0;
      const skeleton = stroke.map(([px, py], i) => [50 + (px - 50) * (family === "running" ? .96 : 1) + (50 - py) * slant
        + (inkRandom(seed + index * 7, i + 61) - .5) * 1.2, py + (inkRandom(seed + index * 11, i + 83) - .5) * 1.1]);
      const points = [];
      const tension = family === "round" ? .2 : family === "running" ? .18 : .13;
      for (let i = 0; i < skeleton.length - 1; i += 1) {
        const a = skeleton[i], b = skeleton[i + 1], before = skeleton[Math.max(0, i - 1)], after = skeleton[Math.min(skeleton.length - 1, i + 2)];
        inkBezier(points, a, [a[0] + (b[0] - before[0]) * tension, a[1] + (b[1] - before[1]) * tension],
          [b[0] - (after[0] - a[0]) * tension, b[1] - (after[1] - a[1]) * tension], b, 12);
      }
      const pressure = weight * (family === "round" ? 1.12 : family === "running" ? .88 : 1);
      return `<path d="${inkPenRibbon(points, seed + index * 19, pressure)}" transform="translate(${box[0]} ${box[1]}) scale(${box[2] / 100} ${box[3] / 100}) rotate(${inkNumber(angle * 180 / Math.PI)} 50 50)"/>`;
    }).join("")}</g>`;
  }
  function inkWarningRun(region, cols, verticalFirst) {
    const cells = new Set(region), runs = [];
    for (const vertical of [false, true]) for (const cell of region) {
      const col = (cell - 1) % cols, step = vertical ? cols : 1;
      if (cells.has(cell - step) && (vertical || col > 0)) continue;
      const run = [cell];
      while ((vertical || (run[run.length - 1] - 1) % cols < cols - 1) && cells.has(run[run.length - 1] + step)) run.push(run[run.length - 1] + step);
      runs.push({ cells: run, vertical });
    }
    const cx = region.reduce((sum, cell) => sum + (cell - 1) % cols, 0) / region.length;
    const cy = region.reduce((sum, cell) => sum + Math.floor((cell - 1) / cols), 0) / region.length;
    const distance = run => Math.abs((run.cells[0] - 1) % cols + (run.vertical ? 0 : (run.cells.length - 1) / 2) - cx)
      + Math.abs(Math.floor((run.cells[0] - 1) / cols) + (run.vertical ? (run.cells.length - 1) / 2 : 0) - cy);
    runs.sort((a, b) => b.cells.length - a.cells.length || Number(b.vertical === verticalFirst) - Number(a.vertical === verticalFirst)
      || distance(a) - distance(b) || a.cells[0] - b.cells[0]);
    return runs[0];
  }
  function inkWarningLayout(region, cols, batch, mode) {
    const remaining = new Set(region), plans = [];
    const seedFor = cell => cell * 41 + cols * 73 + batch * 173;
    const longest = inkWarningRun(region, cols, mode === "vertical" || inkRandom(seedFor(region[0]), 19) > .5);
    if (longest.cells.length >= 3 && !["doom", "bang"].includes(mode)
      && (mode !== "mixed" || inkRandom(seedFor(longest.cells[0]), 23) > .2)) {
      const cells = longest.cells.slice(0, 4), seed = seedFor(cells[0]);
      plans.push({ text: inkRandom(seed, 29) < .5 ? "禁止入内" : "此面向敌", cells, vertical: longest.vertical, seed, kind: "word" });
      cells.forEach(cell => remaining.delete(cell));
    }
    for (const cell of region) {
      if (!remaining.has(cell)) continue;
      const seed = seedFor(cell), neighbors = [];
      if ((cell - 1) % cols < cols - 1 && remaining.has(cell + 1)) neighbors.push({ cell: cell + 1, vertical: false });
      if (remaining.has(cell + cols)) neighbors.push({ cell: cell + cols, vertical: true });
      if (neighbors.length && (["urgent", "vertical"].includes(mode) || (mode === "mixed" && inkRandom(seed, 3) < .52))) {
        const next = mode === "vertical" ? neighbors.find(item => item.vertical) || neighbors[0]
          : neighbors[Math.floor(inkRandom(seed, 5) * neighbors.length)];
        plans.push({ text: "危险", cells: [cell, next.cell], vertical: next.vertical, seed, kind: "word" });
        remaining.delete(cell); remaining.delete(next.cell);
      } else {
        const choice = mode === "doom" ? 1 : mode === "bang" ? 2 + Math.floor(inkRandom(seed, 7) * 2)
          : mode === "mixed" ? Math.floor(inkRandom(seed, 7) * 4) : 0;
        plans.push({ text: ["危", "死", "!", "!!!"][choice], cells: [cell], seed,
          kind: ["letter", "letter", "shout", "fill"][choice], vertical: false });
        remaining.delete(cell);
      }
    }
    return plans;
  }
  function inkWarningBang(cx, cy, size, angle, seed, weight = 1.35, side = "") {
    return `<g data-warning-side="${side}" data-warning-angle="${inkNumber(angle * 180 / Math.PI)}">${inkWarningGlyph("!",
      [cx - size / 2, cy - size / 2, size, size], seed, weight, angle)}</g>`;
  }
  function inkWarningSurrounds(box, seed) {
    const [x, y, width, height] = box, marks = [];
    const horizontal = width > height, vertical = height > width;
    for (const side of ["left", "right", "top", "bottom"]) {
      const count = ((horizontal && ["top", "bottom"].includes(side)) || (vertical && ["left", "right"].includes(side))) ? 2 : 1;
      for (let i = 0; i < count; i += 1) {
        const offset = i * 41 + side.charCodeAt(0), along = count === 2 ? .3 + i * .4 : .42 + inkRandom(seed, offset) * .16;
        const cx = side === "left" ? x + 12 : side === "right" ? x + width - 12 : x + width * along;
        const cy = side === "top" ? y + 12 : side === "bottom" ? y + height - 12 : y + height * along;
        const angle = (["top", "bottom"].includes(side) ? Math.PI / 2 : 0) + (inkRandom(seed, offset + 11) - .5) * .25;
        marks.push(inkWarningBang(cx, cy, 29 + inkRandom(seed, offset + 17) * 4, angle, seed + offset, 1.3, side));
      }
    }
    return marks.join("");
  }
  function inkWarningText(plan, cols) {
    const x = (plan.cells[0] - 1) % cols * 100, y = Math.floor((plan.cells[0] - 1) / cols) * 100;
    const width = plan.vertical ? 100 : plan.cells.length * 100, height = plan.vertical ? plan.cells.length * 100 : 100;
    const chars = [...plan.text];
    const bookends = chars.length > 1 && inkRandom(plan.seed, 43) < .46;
    const endInset = bookends ? 30 : 0;
    const along = ((plan.vertical ? height : width) - endInset * 2) / chars.length;
    const size = Math.min(60, along - (bookends ? 4 : 20)), hand = Math.floor(inkRandom(plan.seed, 31) * 3);
    const angle = (inkRandom(plan.seed, 37) - .5) * .11;
    const letters = chars.map((char, index) => {
      // Text uses one fixed axis and size. Punctuation never changes its centering.
      const cx = plan.vertical ? x + width / 2 : x + endInset + along * (index + .5);
      const cy = plan.vertical ? y + endInset + along * (index + .5) : y + height / 2;
      return inkWarningGlyph(char, [cx - size / 2, cy - size / 2, size, size], plan.seed + index * 31,
        char === "死" ? 1.7 : 1.4, angle, hand);
    }).join("");
    if (bookends) {
      // Turn vertical punctuation sideways so it stays large without shrinking the word.
      const before = plan.vertical ? [x + width / 2, y + 17, Math.PI / 2] : [x + 17, y + height / 2, -.06];
      const after = plan.vertical ? [x + width / 2, y + height - 17, -Math.PI / 2] : [x + width - 17, y + height / 2, .06];
      return `<g data-warning-punctuation="bookends">${letters}${[before, after].map(([cx, cy, rotation], index) => inkWarningBang(
        cx, cy, 72, rotation, plan.seed + 191 + index * 31, 1.65, index ? "after" : "before")).join("")}</g>`;
    }
    return `<g data-warning-punctuation="surround">${letters}${inkWarningSurrounds([x, y, width, height], plan.seed + 71)}</g>`;
  }
  function inkWarningShouts(plan, cols) {
    const x = (plan.cells[0] - 1) % cols * 100, y = Math.floor((plan.cells[0] - 1) / cols) * 100;
    if (plan.kind === "fill") {
      // Asymmetric collages: one dominant stroke, smaller turns tucked into its gaps.
      const layouts = [
        [[34,46,84,-.28],[72,29,56,.5],[69,73,43,1.35],[22,82,27,-.8],[29,17,28,1.7],[84,52,23,-.7]],
        [[55,43,78,.83],[29,55,54,-.45],[62,80,41,-1.5],[16,23,26,.5],[82,18,29,-.8],[85,69,25,1.9]],
        [[60,52,83,-.45],[28,33,51,.65],[28,76,42,-1.4],[76,18,26,1.8],[86,80,28,.9]],
        [[44,28,56,1.66],[27,60,72,.17],[72,56,43,-.79],[65,84,34,1.66],[82,21,26,-.21],[17,18,24,-1.05]]
      ];
      const layout = layouts[Math.floor(inkRandom(plan.seed, 89) * layouts.length)];
      return layout.map(([px, py, baseSize, rotation], i) => {
        const size = baseSize * (.94 + inkRandom(plan.seed, i + 71) * .12);
        const angle = rotation + (inkRandom(plan.seed, i + 59) - .5) * .24;
        // Fit a conservative pen envelope after rotation, preserving each mark's size.
        const corners = [[-20,-51],[19,-51],[-20,48],[19,48]].map(([u,v]) => [
          (u * Math.cos(angle) - v * Math.sin(angle)) * size / 100,
          (u * Math.sin(angle) + v * Math.cos(angle)) * size / 100]);
        const xs = corners.map(point => point[0]), ys = corners.map(point => point[1]);
        const cx = Math.max(6 - Math.min(...xs), Math.min(94 - Math.max(...xs), px + (inkRandom(plan.seed, i + 11) - .5) * 7));
        const cy = Math.max(6 - Math.min(...ys), Math.min(94 - Math.max(...ys), py + (inkRandom(plan.seed, i + 29) - .5) * 7));
        return inkWarningBang(x + cx, y + cy, size, angle, plan.seed + i * 31, 1.4 + inkRandom(plan.seed, i + 97) * .35);
      }).join("");
    }
    return [0, 1, 2].map(i => inkWarningBang(x + 24 + i * 26, y + 47 + (i % 2 ? 7 : -3),
      i === 1 ? 74 : 57, [-.48, .08, .52][i] + (inkRandom(plan.seed, i + 23) - .5) * .14, plan.seed + i * 31, 1.6)).join("");
  }
  function inkAttackWarnings(region, cols, style = "mixed", batch = INK_PEN.seed) {
    const mode = ["urgent", "doom", "vertical", "bang", "mixed"].includes(style) ? style : "mixed";
    const plans = inkWarningLayout(region, cols, batch, mode);
    return `<g class="ink-warning" data-warning-style="${mode}">${plans.map(plan => `<g data-warning-text="${plan.text}" data-warning-kind="${plan.kind}" data-warning-axis="${plan.vertical ? "vertical" : "horizontal"}" data-warning-cells="${plan.cells.join(",")}">${["word", "letter"].includes(plan.kind)
      ? inkWarningText(plan, cols) : inkWarningShouts(plan, cols)}</g>`).join("")}</g>`;
  }

  const DRAGON_BREATH_LINES = Object.freeze(["黑炎弹", "毁灭爆裂疾风弹", "巨龙吐息", "原子吐息", "腐蚀吐息", "吾即是大灾变", "铁离子攻城炮"]);
  function boardInkOptions(state, monster = {}, level = {}) {
    const monsterId = monster.id || state.monsterId;
    const customMonsters = ["M_Panzerdragon", "M_Toadragon", "M_YoungDevour", "M_PuppetKing", "M_DevilSmeltedFears",
      "M_Eggknight", "M_Knighteater", "M_PalebloodWorms", "M_KingLaidLow", "M_KnightFen"];
    // Special encounters that reuse the base monster's artwork also reuse its special
    // attack-cell treatment (for example Apex Eggknight paints the Eggknight cells).
    const baseMonsterId = monster.special?.baseMonsterId || "";
    const inkMonsterId = customMonsters.includes(monsterId) ? monsterId
      : customMonsters.includes(baseMonsterId) ? baseMonsterId : "";
    if (!inkMonsterId) return {};
    const piece = list(state.monsters).find(item => item.space) || {};
    const phraseKey = [piece.id, list(piece.rolls).join(",") || piece.roll, state.level, Boolean(state.dragonRoarDone)].join("|");
    const warningSeed = [...phraseKey].reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0, 17);
    const attackFacing = ((Number(piece.facing) || 0) - (Number(level.attackFacing) || 0) + 360) % 360;
    return { monsterInk: inkMonsterId, dragonBreath: inkMonsterId === "M_Panzerdragon", breathFacing: attackFacing,
      attackFacing, monsterAnchor: Number(piece.space) || 0, monsterSize: monsterFootprint(level),
      attackOrder: list(state.targets).map(Number), warningSeed };
  }
  function inkDragonFire(length, thickness, seed) {
    const points = [[12, thickness * .5]];
    const curves = [
      [[.04,.32],[.15,.2],[.27,.09]], [[.27,.18],[.22,.22],[.19,.29]],
      [[.28,.16],[.4,.18],[.51,.07]], [[.5,.16],[.44,.2],[.4,.26]],
      [[.54,.16],[.67,.19],[.79,.06]], [[.79,.14],[.72,.2],[.68,.27]],
      [[.8,.19],[.91,.22],[.98,.13]], [[.94,.31],[.81,.35],[.7,.36]],
      [[.62,.31],[.56,.29],[.47,.33]], [[.35,.29],[.25,.35],[.17,.39]],
      [[.1,.42],[.05,.45],[.02,.5]]
    ];
    curves.forEach(([a,b,c]) => inkBezier(points, points[points.length - 1], [a[0]*length,a[1]*thickness],
      [b[0]*length,b[1]*thickness], [c[0]*length,c[1]*thickness], 14));
    const tongues = [false, true].map((bottom, index) => {
      const flame = points.map(([u,v], i) => [u, (bottom ? thickness - v : v)
        + Math.sin(i * .18 + seed + index) * .5]);
      return `<path d="${inkPolygon(flame)}" opacity=".08"/><path d="${inkBrush(flame, seed + index * 31, .2)}" fill-rule="evenodd" opacity=".52"/>`;
    });
    const streaks = [0,1,2].map(i => {
      const line = [], a = [length * (.14 + i * .04), thickness * (.12 + i * .035)];
      inkBezier(line, a, [length*.38,thickness*(.18-i*.035)], [length*.59,thickness*(.04+i*.025)],
        [length*(.82+i*.05),thickness*(.1+i*.03)], 40);
      return `<path d="${inkPenRibbon(line, seed + i * 43, .65)}" opacity=".4"/>`;
    });
    return `<g data-dragon-fire="true">${tongues.join("")}${streaks.join("")}</g>`;
  }
  function inkDragonBreath(region, cols, options, seed) {
    const xs = region.map(cell => (cell - 1) % cols), ys = region.map(cell => Math.floor((cell - 1) / cols));
    const minX = Math.min(...xs) * 100, minY = Math.min(...ys) * 100;
    const width = (Math.max(...xs) + 1) * 100 - minX, height = (Math.max(...ys) + 1) * 100 - minY;
    // Keep irregular, edited ranges on the normal cell-safe warning layout.
    if (width * height !== region.length * 10000) return inkAttackWarnings(region, cols, "mixed", seed);
    const vertical = height > width, length = vertical ? height : width, cross = vertical ? width : height;
    const pool = length >= 400 ? DRAGON_BREATH_LINES : DRAGON_BREATH_LINES.filter(text => [...text].length <= 4);
    const text = pool[Math.floor(inkRandom(seed, 113) * pool.length)], chars = [...text];
    const padding = 18, size = Math.min(130, cross * .52, (length - padding * 2) / (chars.length * .9 + .75));
    const advance = size * .9, middle = cross / 2, hand = Math.floor(inkRandom(seed, 131) * 3);
    const letters = chars.map((char, index) => {
      const along = padding + index * advance + size / 2;
      const cx = minX + (vertical ? middle : along), cy = minY + (vertical ? along : middle);
      return inkWarningGlyph(char, [cx - size / 2, cy - size / 2, size, size], seed + index * 47, 1.35,
        (inkRandom(seed, index + 149) - .5) * .09, hand);
    }).join("");
    const tailStart = padding + chars.length * advance, tailEnd = length - padding;
    const count = Math.max(1, Math.ceil((tailEnd - tailStart) / (size * .32))), step = (tailEnd - tailStart) / count;
    const exclamations = Array.from({ length: count }, (_, i) => {
      const along = tailStart + step * (i + .5), offset = (inkRandom(seed, i + 173) - .5) * size * .08;
      const cx = minX + (vertical ? middle + offset : along), cy = minY + (vertical ? along : middle + offset);
      return inkWarningBang(cx, cy, size * (.85 + inkRandom(seed, i + 181) * .2),
        (vertical ? Math.PI / 2 : 0) + (inkRandom(seed, i + 197) - .5) * .13, seed + i * 53, 1.55, "tail");
    }).join("");
    const facing = ((Number(options.breathFacing) || 0) + 360) % 360;
    const flameTransform = facing === 90 ? `translate(${minX} ${minY})`
      : facing === 270 ? `translate(${minX + width} ${minY + height}) rotate(180)`
        : facing === 180 ? `translate(${minX + width} ${minY}) rotate(90)`
          : `translate(${minX} ${minY + height}) rotate(-90)`;
    const fireLength = facing % 180 ? width : height, fireWidth = facing % 180 ? height : width;
    return `<g class="ink-warning ink-dragon-breath" data-dragon-phrase="${text}" data-dragon-facing="${facing}" data-dragon-axis="${vertical ? "vertical" : "horizontal"}" data-warning-cells="${region.join(",")}"><g transform="${flameTransform}">${inkDragonFire(fireLength, fireWidth, seed)}</g><g data-dragon-caption="true">${letters}</g><g data-dragon-tail="${count}">${exclamations}</g></g>`;
  }

  let boardInkId = 0;
  function renderBoardInk(matches, targets, board, options = {}) {
    if (!matches.size && !targets.length) return "";
    const prefix = `encounter-ink-${++boardInkId}`, definitions = [], groups = [];
    const batch = Number.isFinite(Number(options.warningSeed)) ? Number(options.warningSeed) : INK_PEN.seed;
    const monsterMarks = options.monsterInk && !options.dragonBreath && targets.length
      ? window.KFEncounterMonsterInk?.render({ cells: targets, board, options, seed: batch, helpers: {
        glyph: inkWarningGlyph, polygon: inkPolygon, brush: inkBrush, ribbon: inkPenRibbon,
        bezier: inkBezier, random: inkRandom, regions: inkRegions
      } }) : null;
    const layers = ["1", "2", "both"].map(kind => ["match", kind, [...matches.keys()].filter(cell => matches.get(cell) === kind)]);
    layers.push(["attack", "attack", targets]);
    for (const [layer, kind, cells] of layers) {
      inkRegions(cells, board.cols).forEach((region, regionIndex) => {
        const id = `${prefix}-${kind}-${regionIndex}`, seed = region.reduce((sum, cell) => sum + cell * 7, layer === "attack" ? 313 : 0);
        const hatchSeed = kind.charCodeAt(0) * 131 + board.cols * 17 + board.rows + INK_PEN.seed * 173;
        const contours = inkBoundaryLoops(region, board.cols).map((loop, i) => inkContour(loop, seed + i * 23));
        const clip = contours.map(inkPolygon).join("");
        definitions.push(`<clipPath id="${id}"><path d="${clip}" clip-rule="evenodd"/></clipPath>`);
        const hatching = layer === "attack"
          ? options.dragonBreath ? inkDragonBreath(region, board.cols, options, batch)
            : monsterMarks || inkAttackWarnings(region, board.cols, options.attackStyle, batch)
          : inkCursiveMarks(region, hatchSeed, board.cols);
        const underlay = contours.map((points, i) => `<path class="ink-underlay" d="${inkBrush(points, seed + i * 23, .8)}" fill-rule="evenodd"/>`).join("");
        const marks = `<g class="ink-${kind}"><g class="ink-hatching" clip-path="url(#${id})">${hatching}</g>${contours.map((points, i) => `<path class="ink-outline" d="${inkBrush(points, seed + i * 23)}" fill-rule="evenodd"/><path class="ink-pencil" d="${inkPolygon(points)}"/>`).join("")}</g>`;
        groups.push(`<g data-ink-layer="${layer}" data-ink-kind="${kind}" data-ink-cells="${region.join(",")}">${underlay}${marks}</g>`);
      });
    }
    return `<svg class="board-ink" viewBox="0 0 ${board.cols * 100} ${board.rows * 100}" preserveAspectRatio="none" aria-hidden="true" focusable="false"><defs>${definitions.join("")}</defs>${groups.join("")}</svg>`;
  }

  function boardHighlights(state, board, level, allDieFaces) {
    const [kind, id] = String(state.selectedPiece || "").split(":");
    const pieces = kind === "monster" ? state.monsters : kind === "knight" ? state.knights : kind === "custom" ? state.customPieces : [];
    const selectedPiece = list(pieces).find(item => item.id === id);
    const rolls = selectedPiece
      ? list(selectedPiece.rolls).length ? selectedPiece.rolls : selectedPiece.roll ? [selectedPiece.roll] : []
      : [];
    const matches = new Map(), targets = [];
    const attacksVisible = state.phase === "monster" || (state.phase === "position" && list(state.monsters).some(item => item.space));
    for (let number = 1; number <= board.cols * board.rows; number += 1) {
      if (isUnavailableBoardSpace(number, board, level.tier || "mob")) continue;
      const matchedDice = state.phase === "position"
        ? rolls.map((face, dieIndex) => faceMatchesSpace(face, board.spaces?.[number - 1] || {}, allDieFaces) ? dieIndex + 1 : 0).filter(Boolean)
        : [];
      if (matchedDice.length) matches.set(number, matchedDice.length > 1 ? "both" : String(matchedDice[0]));
      if (attacksVisible && list(state.targets).includes(String(number))) targets.push(number);
    }
    return { matches, targets };
  }

  function renderBoard(options = {}) {
    const state = options.state || {};
    const data = options.data || {};
    const monster = options.monster || list(data.monsters).find(item => item.id === state.monsterId) || list(data.monsters)[0] || {};
    const level = options.level || list(monster.encounterLevels).find(item => Number(item.level) === Number(state.level)) || list(monster.encounterLevels)[0] || {};
    const board = options.board || boardData(data, level);
    if (!board.cols || !board.rows) return "";
    const tier = level.tier || "mob";
    const inset = board.inset || [6, 7, 6, 7];
    // Stretch the shared boss board together with its grid, so every printed cell is square.
    const boardAspect = boardKind(level) === "vassal"
      ? board.cols * (100 - inset[1] - inset[3]) / (board.rows * (100 - inset[0] - inset[2]))
      : (Number(board.width) || 1) / (Number(board.height) || 1);
    const pieces = [
      ...list(state.monsters).filter(item => item.space).map(item => ({ ...item, kind: "monster" })),
      ...list(state.knights).filter(item => item.space).map(item => ({ ...item, kind: "knight" })),
      ...list(state.customPieces).filter(item => item.space).map(item => ({ ...item, kind: "custom" }))
    ];
    const allDieFaces = options.allDieFaces || [...list(data.dice?.faces), ...DRAGON_DIE_FACES];
    const selectedKey = String(state.selectedPiece || "");
    const interactive = options.interactive !== false;
    const { matches: inkMatches, targets: inkTargets } = boardHighlights(state, board, level, allDieFaces);
    const spaces = Array.from({ length: board.cols * board.rows }, (_, index) => {
      const number = index + 1;
      const label = spaceLabel(number, board);
      const piece = pieces.find(item => Number(item.space) === number);
      const symbols = board.spaces?.[index] || {};
      const inactive = isUnavailableBoardSpace(number, board, tier);
      const unavailable = tier === "mob" && inactive;
      const matchKind = inkMatches.get(number);
      const matchClass = matchKind ? `match match-${matchKind}` : "";
      const targetClass = inkTargets.includes(number) ? "target" : "";
      const footprint = piece?.kind === "monster" ? monsterFootprint(level) : 1;
      const selectedClass = piece && selectedKey === `${piece.kind}:${piece.id}` ? "selected" : "";
      const symbolText = [symbols.sword ? `剑×${symbols.sword}` : "", symbols.cup ? `杯×${symbols.cup}` : ""].filter(Boolean).join("、") || "空白";
      const title = inactive ? `格 ${label} · ${unavailable ? "不可站立" : "当前层次锁定"}` : `${piece ? `${piece.kind === "monster" ? monsterLabel(piece.name) : piece.name} · ${footprint}×${footprint} · ` : ""}格 ${label} · ${symbolText}`;
      const tokenClass = piece?.kind === "custom" && pieceIcons.some(icon => icon.id === piece.iconId) ? "image-token" : "";
      const pieceKey = piece ? esc(`${piece.kind}:${piece.id}`) : "";
      const bossFrame = piece?.kind === "monster" && monster?.type === "boss" ? " boss-token-frame" : "";
      const minionFrame = piece?.kind === "monster" && monster?.type !== "boss" ? " monster-token-frame" : "";
      const knightFrame = piece?.kind === "knight" ? " knight-token-frame" : "";
      const frameFacing = bossFrame || minionFrame || knightFrame
        ? ` style="--token-facing:${Number(piece.facing) || 0}deg"` : "";
      const content = `<span class="space-number">${label}</span>${piece ? `<span class="piece ${piece.kind} ${tokenClass} ${selectedClass} footprint-${footprint} facing-${piece.facing || 0}${bossFrame}${minionFrame}${knightFrame}"${frameFacing} data-piece="${pieceKey}">${pieceVisual(piece, data, monster, options.assetBase)}</span>` : ""}`;
      return interactive
        ? `<button class="space ${inactive ? "inactive" : ""} ${unavailable ? "unavailable" : ""} ${matchClass} ${targetClass} ${piece ? "piece-anchor" : ""}" data-space="${number}" ${inactive ? "disabled" : ""} title="${esc(title)}">${content}</button>`
        : `<span class="space read-only ${inactive ? "inactive" : ""} ${unavailable ? "unavailable" : ""} ${matchClass} ${targetClass} ${piece ? "piece-anchor" : ""}" aria-label="${esc(title)}">${content}</span>`;
    }).join("");
    return `<div class="board-wrap ${interactive ? "" : "read-only"}" style="--board-aspect:${boardAspect}">
      ${board.src ? `<img src="${esc(asset(board.src, options.assetBase))}" alt="TTS 遭遇战版图" style="aspect-ratio:${boardAspect};object-fit:fill;">` : ""}
      ${interactive ? '<button type="button" id="boardRemoveZone" class="board-remove-zone" title="将当前选中的棋子移出版图">移出区</button><button type="button" id="peekBoardIcons" class="board-icon-peek" aria-pressed="false" title="按住查看地图图标">查看图标</button>' : ""}
      <div class="board-grid" style="--cols:${board.cols};--rows:${board.rows};left:${inset[0]}%;top:${inset[1]}%;right:${inset[2]}%;bottom:${inset[3]}%;">${spaces}${renderBoardInk(inkMatches, inkTargets, board, boardInkOptions(state, monster, level))}</div>
    </div>`;
  }

  window.KFEncounterView = Object.freeze({ boardData, boardHighlights, boardInkOptions, boardKind, customPieceVisual, isUnavailableBoardSpace, monsterFootprint, pieceIcons, renderBoard, renderBoardInk, renderCard, spaceLabel });
})();
