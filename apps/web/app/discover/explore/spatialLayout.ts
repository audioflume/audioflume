import type { Song } from "@/lib/types";

export type Point = { x: number; y: number };
export type SpatialTile = Point & { key: string; song: Song | null; size: number };
export type TrailTile = SpatialTile & { song: Song; parentKey?: string; sourceKey?: string };
export type Neighbourhood = { label: string; songs: Song[] };
export type Camera = Point & { zoom: number };

export const CELL = 210;
export const REGION = 4;
export const MIN_ZOOM = .28;
export const MAX_ZOOM = 1.6;
export const DETAIL_ZOOM = .55;
export const TRAIL_LIMIT = 30;
const GAP = 14;
const mod = (n: number, m: number) => ((n % m) + m) % m;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

function hash(x: number, y: number) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}

function tags(values: string[] | undefined) {
  return new Set((values ?? []).map(value => value.trim().toLowerCase()).filter(Boolean));
}
function overlap(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return 0;
  let count = 0;
  for (const value of a) if (b.has(value)) count++;
  return count / Math.sqrt(a.size * b.size);
}

export function similarity(a: Song, b: Song) {
  const genres = overlap(tags(a.genres), tags(b.genres));
  const moods = overlap(tags(a.moods), tags(b.moods));
  const instruments = overlap(tags(a.instruments), tags(b.instruments));
  const builds = overlap(tags(a.builds), tags(b.builds));
  const evidence = genres + moods + instruments + builds;
  if (!evidence) return 0;
  const tempo = a.bpm > 0 && b.bpm > 0 ? Math.max(0, 1 - Math.abs(a.bpm - b.bpm) / 65) : 0;
  return .32 * genres + .34 * moods + .22 * instruments + .06 * builds + .04 * tempo + .02 * Number(a.instrumental === b.instrumental);
}

export function makeNeighbourhoods(songs: Song[]): Neighbourhood[] {
  const groups = new Map<string, Neighbourhood>();
  for (const song of [...songs].sort((a, b) => a.id.localeCompare(b.id))) {
    const label = song.genres?.find(value => value.trim())?.trim() || song.moods?.find(value => value.trim())?.trim() || "Unclassified";
    const key = label.toLowerCase();
    const group = groups.get(key) ?? { label, songs: [] };
    group.songs.push(song);
    groups.set(key, group);
  }
  const remaining = [...groups.values()].sort((a, b) => b.songs.length - a.songs.length || a.label.localeCompare(b.label));
  const ordered: Neighbourhood[] = [];
  // Neighbouring regions favour overlapping genre, mood and instrumentation tags.
  const signatures = new Map(remaining.map(group => [group.label, {
    genres: tags(group.songs.flatMap(song => song.genres ?? [])),
    moods: tags(group.songs.flatMap(song => song.moods ?? [])),
    instruments: tags(group.songs.flatMap(song => song.instruments ?? [])),
  }]));
  while (remaining.length) {
    let best = 0;
    if (ordered.length) {
      const previous = signatures.get(ordered[ordered.length - 1].label)!;
      let score = -1;
      remaining.forEach((group, index) => {
        const next = signatures.get(group.label)!;
        const value = .4 * overlap(previous.genres, next.genres) + .35 * overlap(previous.moods, next.moods) + .25 * overlap(previous.instruments, next.instruments);
        if (value > score) { best = index; score = value; }
      });
    }
    ordered.push(remaining.splice(best, 1)[0]);
  }
  return ordered;
}

export function regionAt(col: number, row: number, groups: Neighbourhood[]) {
  return groups.length ? groups[mod(col + row, groups.length)] : undefined;
}

const REGION_SPAN = CELL * REGION;
export function regionCenter(col: number, row: number): Point {
  return { x: (col + .5) * REGION_SPAN + (hash(col + 17, row - 91) / 4294967295 - .5) * REGION_SPAN * .7,
    y: (row + .5) * REGION_SPAN + (hash(col - 79, row + 13) / 4294967295 - .5) * REGION_SPAN * .7 };
}
function nearestRegion(point: Point) {
  const col = Math.floor(point.x / REGION_SPAN), row = Math.floor(point.y / REGION_SPAN);
  let best = { col, row }, distance = Infinity;
  for (let x = col - 1; x <= col + 1; x++) {
    for (let y = row - 1; y <= row + 1; y++) {
      const center = regionCenter(x, y);
      const d = Math.hypot(point.x - center.x, point.y - center.y);
      if (d < distance) { best = { col: x, row: y }; distance = d; }
    }
  }
  return best;
}

// Pack small, irregular constellations instead of placing one card in each
// cell. The blocks are only spatial lookup boundaries, not visible grid rows.
const CLUSTER_CELLS = 3;
const CLUSTER_SPAN = CELL * CLUSTER_CELLS;
const clusterCache = new Map<string, SpatialTile[]>();
function clusterOffset(row: number) {
  return (hash(row, 73) / 4294967295 - .5) * CLUSTER_SPAN * .9;
}
function clusterTiles(col: number, row: number): SpatialTile[] {
  const key = `${col}:${row}`;
  const cached = clusterCache.get(key);
  if (cached) return cached;
  const originX = col * CLUSTER_SPAN + clusterOffset(row);
  const originY = row * CLUSTER_SPAN;
  const inset = GAP / 2;
  let best: SpatialTile[] = [];
  // Try several stable seed arrangements so a poor early placement does not
  // leave a large empty patch. Aim for the previous nine cards per block.
  for (let attempt = 0; attempt < 4; attempt++) {
    let state = hash(col * 17 + attempt + 719, row - 381);
    const random = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    const placed: SpatialTile[] = [];
    const sizes = Array.from({ length: 9 }, () => Math.min(125 + Math.floor(random() * 74), CELL - GAP)).sort((a, b) => b - a);
    const centerX = CLUSTER_SPAN * (.39 + random() * .22);
    const centerY = CLUSTER_SPAN * (.39 + random() * .22);
    for (let slot = 0; slot < sizes.length; slot++) {
      const size = sizes[slot];
      let chosen: SpatialTile | undefined;
      let score = Infinity;
      function consider(x: number, y: number) {
        if (x < inset || y < inset || x + size > CLUSTER_SPAN - inset || y + size > CLUSTER_SPAN - inset) return;
        const tile: SpatialTile = { key: `base:cluster:${col}:${row}:${slot}`, song: null, x, y, size };
        if (placed.some(other => overlaps(tile, other))) return;
        const cx = x + size / 2, cy = y + size / 2;
        const nearest = placed.length ? Math.min(...placed.map(other => {
          const dx = Math.max(other.x - x - size, x - other.x - other.size, 0);
          const dy = Math.max(other.y - y - size, y - other.y - other.size, 0);
          return Math.hypot(dx, dy);
        })) : 0;
        // Prefer loose contact with nearby artwork, with enough variation
        // that the result does not resemble identical circular rosettes.
        const value = Math.abs(nearest - 24) + Math.hypot(cx - centerX, cy - centerY) * .13 + random() * 34;
        if (value < score) { chosen = tile; score = value; }
      }
      if (!slot) consider(centerX - size / 2, centerY - size / 2);
      for (let i = 0; i < 120; i++) {
        consider(inset + random() * (CLUSTER_SPAN - size - 2 * inset), inset + random() * (CLUSTER_SPAN - size - 2 * inset));
      }
      for (const other of placed) {
        // Sample around the edges and corners of existing squares.
        for (let i = 0; i < 12; i++) {
          const side = i % 4;
          const gap = GAP + random() * 25;
          const along = -size * .65 + random() * (other.size + size * .3);
          if (side === 0) consider(other.x - size - gap, other.y + along);
          if (side === 1) consider(other.x + other.size + gap, other.y + along);
          if (side === 2) consider(other.x + along, other.y - size - gap);
          if (side === 3) consider(other.x + along, other.y + other.size + gap);
        }
      }
      if (chosen) placed.push(chosen);
    }
    if (placed.length > best.length) best = placed;
    if (best.length === sizes.length) break;
  }
  const result = best.map(tile => ({ ...tile, x: tile.x + originX, y: tile.y + originY }));
  if (clusterCache.size >= 2048) clusterCache.delete(clusterCache.keys().next().value!);
  clusterCache.set(key, result);
  return result;
}

// Bridge cluster boundaries with a second, sparse packing pass. Candidates
// may cross block boundaries, but are checked against every nearby cluster
// and higher-priority bridge candidate. This breaks up continuous empty lanes.
const bridgeCache = new Map<string, SpatialTile[]>();
function bridgeCandidates(col: number, row: number): SpatialTile[] {
  const key = `${col}:${row}`;
  const cached = bridgeCache.get(key);
  if (cached) return cached;
  const nearby: SpatialTile[] = [];
  const left = col * CELL, top = row * CELL;
  for (let r = Math.floor((top - CELL) / CLUSTER_SPAN); r <= Math.floor((top + CELL * 2) / CLUSTER_SPAN); r++) {
    const offset = clusterOffset(r);
    for (let x = Math.floor((left - CELL - offset) / CLUSTER_SPAN); x <= Math.floor((left + CELL * 2 - offset) / CLUSTER_SPAN); x++) {
      nearby.push(...clusterTiles(x, r));
    }
  }
  const result: SpatialTile[] = [];
  for (let slot = 0; slot < 12; slot++) {
    const seed = hash(col * 13 + slot + 1951, row - 817);
    const size = 125 + seed % 26;
    const x = left + hash(col * 13 + slot + 317, row + 113) / 4294967296 * CELL;
    const y = top + hash(col * 13 + slot - 127, row - 371) / 4294967296 * CELL;
    const tile = { key: `base:bridge:${col}:${row}:${slot}`, song: null, x, y, size };
    if (!nearby.some(other => overlaps(tile, other))) result.push(tile);
  }
  if (bridgeCache.size >= 8192) bridgeCache.delete(bridgeCache.keys().next().value!);
  bridgeCache.set(key, result);
  return result;
}
function bridgeTiles(col: number, row: number) {
  const priority = (tile: SpatialTile) => {
    const [, , x, y, slot] = tile.key.split(":").map((v, i) => i < 2 ? v : Number(v));
    return hash(Number(x) * 13 + Number(slot) + 691, Number(y) + 157);
  };
  const nearby: SpatialTile[] = [];
  for (let x = col - 1; x <= col + 1; x++) {
    for (let y = row - 1; y <= row + 1; y++) nearby.push(...bridgeCandidates(x, y));
  }
  return bridgeCandidates(col, row).filter(tile => {
    const p = priority(tile);
    return !nearby.some(other => other.key !== tile.key && (priority(other) < p || (priority(other) === p && other.key < tile.key)) && overlaps(tile, other));
  });
}

export function baseTile(col: number, row: number, groups: Neighbourhood[]): SpatialTile[] {
  const left = col * CELL, top = row * CELL;
  const clusterRow = Math.floor(row / CLUSTER_CELLS);
  const offset = clusterOffset(clusterRow);
  const first = Math.floor((left - offset) / CLUSTER_SPAN);
  const last = Math.floor((left + CELL - offset) / CLUSTER_SPAN);
  const result: SpatialTile[] = [];
  for (let clusterCol = first; clusterCol <= last; clusterCol++) {
    for (const tile of clusterTiles(clusterCol, clusterRow)) {
      // Index each card by its actual top-left position, so viewport culling
      // and trail collision lookup remain correct across cluster boundaries.
      if (tile.x < left || tile.x >= left + CELL || tile.y < top || tile.y >= top + CELL) continue;
      const region = nearestRegion({ x: tile.x + tile.size / 2, y: tile.y + tile.size / 2 });
      const pool = regionAt(region.col, region.row, groups)?.songs ?? [];
      const slot = Number(tile.key.split(":")[4]);
      result.push({ ...tile, song: pool.length ? pool[hash(clusterCol * 9 + slot + 31, clusterRow + 73) % pool.length] : null });
    }
  }
  for (const tile of bridgeTiles(col, row)) {
    const region = nearestRegion({ x: tile.x + tile.size / 2, y: tile.y + tile.size / 2 });
    const pool = regionAt(region.col, region.row, groups)?.songs ?? [];
    const slot = Number(tile.key.split(":")[4]);
    result.push({ ...tile, song: pool.length ? pool[hash(col * 13 + slot + 431, row - 179) % pool.length] : null });
  }
  return result;
}

export function overlaps(a: SpatialTile, b: SpatialTile, gap = GAP) {
  return a.x < b.x + b.size + gap && a.x + a.size + gap > b.x &&
    a.y < b.y + b.size + gap && a.y + a.size + gap > b.y;
}

export function visibleTiles(camera: Camera, width: number, height: number, groups: Neighbourhood[], margin = 1) {
  const tiles: SpatialTile[] = [];
  if (!width || !height) return tiles;
  const firstCol = Math.floor(camera.x / CELL) - margin;
  const lastCol = Math.floor((camera.x + width / camera.zoom) / CELL) + margin;
  const firstRow = Math.floor(camera.y / CELL) - margin;
  const lastRow = Math.floor((camera.y + height / camera.zoom) / CELL) + margin;
  for (let col = firstCol; col <= lastCol; col++) {
    for (let row = firstRow; row <= lastRow; row++) tiles.push(...baseTile(col, row, groups));
  }
  return tiles;
}

export function zoomAt(camera: Camera, nextZoom: number, screen: Point): Camera {
  const zoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
  return { zoom, x: camera.x + screen.x / camera.zoom - screen.x / zoom, y: camera.y + screen.y / camera.zoom - screen.y / zoom };
}

export function extendTrail(existing: TrailTile[], source: SpatialTile, songs: Song[], limit = TRAIL_LIMIT): TrailTile[] {
  if (!source.song || existing.length >= limit) return existing;
  const selectedSong = source.song;
  const oldRoot = existing.find(tile => tile.key === source.key);
  if (oldRoot && existing.some(tile => tile.parentKey === oldRoot.key)) return existing;
  const root: TrailTile = oldRoot ?? { ...source, song: selectedSong, key: `trail:${source.key}`, sourceKey: source.key };
  const occupied = oldRoot ? [...existing] : [...existing, root];
  const excluded = new Set(occupied.map(tile => tile.song.id));
  const candidates = songs.filter(song => !excluded.has(song.id))
    .map(song => ({ song, score: similarity(selectedSong, song) }))
    .filter(entry => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.song.id.localeCompare(b.song.id))
    .slice(0, Math.min(6, limit - occupied.length));
  if (!candidates.length) return existing;
  const radius = root.size / 2 + 129;
  const center = { x: root.x + root.size / 2, y: root.y + root.size / 2 };
  const placed: TrailTile[] = [];
  candidates.forEach(({ song }, index) => {
    const size = 137;
    const baseAngle = -Math.PI / 2 + index * Math.PI / 3;
    for (let ring = 0; ring < 3; ring++) {
      let found = false;
      for (let step = 0; step < 12; step++) {
        const angle = baseAngle + step * Math.PI / 6;
        const r = radius + ring * 153;
        const tile: TrailTile = { key: `trail:${root.key}:${song.id}`, parentKey: root.key, song, size, x: center.x + Math.cos(angle) * r - size / 2, y: center.y + Math.sin(angle) * r - size / 2 };
        if ([...occupied, ...placed].some(other => overlaps(tile, other, 12))) continue;
        placed.push(tile);
        found = true;
        break;
      }
      if (found) break;
    }
  });
  return placed.length ? [...occupied, ...placed] : existing;
}

// Reflow only a local halo around the trail, keeping distant artwork fixed.
// Directly obstructed cards get first choice of free space; their neighbours
// can then move to accommodate them, rather than disappearing immediately.
export function displaceTiles(tiles: SpatialTile[], trail: TrailTile[]) {
  const sourceKeys = new Set(trail.map(tile => tile.sourceKey).filter(Boolean));
  const base = tiles.filter(tile => !sourceKeys.has(tile.key));
  const movable = base.filter(tile => trail.some(node => overlaps(tile, node, 300)));
  const movableKeys = new Set(movable.map(tile => tile.key));
  const fixed = base.filter(tile => !movableKeys.has(tile.key));
  const occupied: SpatialTile[] = [...trail, ...fixed];
  const result = fixed.map(tile => ({ ...tile, dx: 0, dy: 0, hidden: false }));
  const obstructed = new Set(movable.filter(tile => trail.some(node => overlaps(tile, node))).map(tile => tile.key));
  movable.sort((a, b) => Number(obstructed.has(b.key)) - Number(obstructed.has(a.key)) || b.size - a.size || a.key.localeCompare(b.key));
  for (const tile of movable) {
    if (!occupied.some(other => overlaps(tile, other))) {
      occupied.push(tile);
      result.push({ ...tile, dx: 0, dy: 0, hidden: false });
      continue;
    }
    const nearest = trail.reduce((a, b) => Math.hypot(a.x + a.size / 2 - tile.x - tile.size / 2, a.y + a.size / 2 - tile.y - tile.size / 2) < Math.hypot(b.x + b.size / 2 - tile.x - tile.size / 2, b.y + b.size / 2 - tile.y - tile.size / 2) ? a : b);
    const angle = Math.atan2(tile.y + tile.size / 2 - nearest.y - nearest.size / 2, tile.x + tile.size / 2 - nearest.x - nearest.size / 2);
    let moved: SpatialTile | undefined;
    for (let distance = 20; distance <= 620 && !moved; distance += 20) {
      for (const offset of [0, .26, -.26, .52, -.52, .79, -.79, 1.05, -1.05, 1.57, -1.57, 2.1, -2.1, 2.62, -2.62, Math.PI]) {
        const candidate = { ...tile, x: tile.x + Math.cos(angle + offset) * distance, y: tile.y + Math.sin(angle + offset) * distance };
        if (!occupied.some(other => overlaps(candidate, other))) { moved = candidate; break; }
      }
    }
    if (moved) occupied.push(moved);
    result.push({ ...tile, dx: moved ? moved.x - tile.x : 0, dy: moved ? moved.y - tile.y : 0, hidden: !moved });
  }
  return result;
}

export function trailDisplacements(trail: TrailTile[], groups: Neighbourhood[]) {
  if (!trail.length) return [];
  const local = new Map<string, SpatialTile>();
  // Reserve a fixed world-space neighbourhood, independent of the current camera.
  // Seven cells of padding reserve the reflow halo and maximum travel distance.
  for (const node of trail) {
    const firstCol = Math.floor(node.x / CELL) - 7;
    const lastCol = Math.floor((node.x + node.size) / CELL) + 7;
    const firstRow = Math.floor(node.y / CELL) - 7;
    const lastRow = Math.floor((node.y + node.size) / CELL) + 7;
    for (let col = firstCol; col <= lastCol; col++) {
      for (let row = firstRow; row <= lastRow; row++) {
        for (const tile of baseTile(col, row, groups)) local.set(tile.key, tile);
      }
    }
  }
  return displaceTiles([...local.values()], trail).filter(tile => tile.hidden || tile.dx !== 0 || tile.dy !== 0);
}

export function collapseBranch(trail: TrailTile[], key: string): TrailTile[] {
  const removed = new Set<string>();
  const root = trail.find(node => node.key === key);
  if (!root) return trail;
  if (!root.parentKey) removed.add(key);
  for (const node of trail) {
    if (node.parentKey === key || (node.parentKey && removed.has(node.parentKey))) removed.add(node.key);
  }
  return trail.filter(node => !removed.has(node.key));
}

// Choose the oldest independently collapsible branch, protecting the selected
// node and every ancestor required to keep its discovery path connected.
export function oldestClosableBranch(trail: TrailTile[], sourceKey: string): string | undefined {
  const byKey = new Map(trail.map(node => [node.key, node]));
  const protectedKeys = new Set<string>();
  let key: string | undefined = sourceKey;
  while (key && !protectedKeys.has(key)) {
    protectedKeys.add(key);
    key = byKey.get(key)?.parentKey;
  }
  return trail.find(node => !protectedKeys.has(node.key) && trail.some(child => child.parentKey === node.key))?.key;
}

// A long single discovery path may have no independently collapsible branch.
// Promote the next node on the selected path to a root, retiring the oldest
// section without losing the song that the user is currently exploring.
export function retireOldestPathSection(trail: TrailTile[], sourceKey: string): TrailTile[] {
  const byKey = new Map(trail.map(node => [node.key, node]));
  const path: TrailTile[] = [];
  let node = byKey.get(sourceKey);
  while (node) {
    path.unshift(node);
    node = node.parentKey ? byKey.get(node.parentKey) : undefined;
  }
  if (path.length < 2) return trail;
  const root = path[0], nextRoot = path[1];
  const keep = new Set([nextRoot.key]);
  const remove = new Set([root.key]);
  for (const entry of trail) {
    if (entry.parentKey && keep.has(entry.parentKey)) keep.add(entry.key);
    else if (entry.parentKey && remove.has(entry.parentKey) && entry.key !== nextRoot.key) remove.add(entry.key);
  }
  return trail.filter(entry => !remove.has(entry.key)).map(entry => entry.key === nextRoot.key ? { ...entry, parentKey: undefined } : entry);
}
