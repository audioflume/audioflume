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

// Generate free-position candidates, then accept them in deterministic priority
// order locally. No aligned rows, and the result is independent of the camera.
function candidate(col: number, row: number, slot: number): SpatialTile {
  const seed = hash(col * 3 + slot, row);
  const size = 113 + seed % 67;
  const x = col * CELL + (hash(col * 3 + slot + 819, row - 42) / 4294967295 - .5) * CELL * 1.25;
  const y = row * CELL + (hash(col * 3 + slot - 437, row + 91) / 4294967295 - .5) * CELL * 1.25;
  return { key: `base:${col}:${row}:${slot}`, song: null, x, y, size };
}
// A second packing pass fills gaps left by rejected candidates. Geometry is
// cached independently of song metadata so panning does not redo the packing.
const primaryCache = new Map<string, SpatialTile[]>();
const eligibleCache = new Map<string, SpatialTile[]>();
const packedCache = new Map<string, SpatialTile[]>();
function cachedCell(cache: Map<string, SpatialTile[]>, col: number, row: number, build: () => SpatialTile[]) {
  const key = `${col}:${row}`;
  const existing = cache.get(key);
  if (existing) return existing;
  const result = build();
  if (cache.size >= 8192) cache.delete(cache.keys().next().value!);
  cache.set(key, result);
  return result;
}
function primaryTiles(col: number, row: number) {
  return cachedCell(primaryCache, col, row, () => {
    const result: SpatialTile[] = [];
    for (let slot = 0; slot < 3; slot++) {
      const tile = candidate(col, row, slot);
      const priority = hash(col * 3 + slot + 137, row + 89);
      let blocked = false;
      for (let x = col - 2; x <= col + 2 && !blocked; x++) {
        for (let y = row - 2; y <= row + 2 && !blocked; y++) {
          for (let s = 0; s < 3; s++) {
            if (x === col && y === row && s === slot) continue;
            const otherPriority = hash(x * 3 + s + 137, y + 89);
            if (otherPriority > priority || (otherPriority === priority && (x > col || (x === col && (y > row || (y === row && s >= slot)))))) continue;
            if (overlaps(tile, candidate(x, y, s))) { blocked = true; break; }
          }
        }
      }
      if (!blocked) result.push(tile);
    }
    return result;
  });
}
function eligibleFillTiles(col: number, row: number) {
  return cachedCell(eligibleCache, col, row, () => {
    const occupied: SpatialTile[] = [];
    for (let x = col - 2; x <= col + 2; x++) {
      for (let y = row - 2; y <= row + 2; y++) occupied.push(...primaryTiles(x, y));
    }
    return Array.from({ length: 3 }, (_, slot) => candidate(col, row, slot))
      .filter(tile => !occupied.some(other => overlaps(tile, other)));
  });
}
function packedTiles(col: number, row: number) {
  return cachedCell(packedCache, col, row, () => {
    const fill = eligibleFillTiles(col, row).filter(tile => {
      const slot = Number(tile.key.split(":")[3]);
      const priority = hash(col * 3 + slot + 137, row + 89);
      for (let x = col - 2; x <= col + 2; x++) {
        for (let y = row - 2; y <= row + 2; y++) {
          for (const other of eligibleFillTiles(x, y)) {
            if (other.key === tile.key) continue;
            const s = Number(other.key.split(":")[3]);
            const otherPriority = hash(x * 3 + s + 137, y + 89);
            if (otherPriority > priority || (otherPriority === priority && (x > col || (x === col && (y > row || (y === row && s >= slot)))))) continue;
            if (overlaps(tile, other)) return false;
          }
        }
      }
      return true;
    });
    return [...primaryTiles(col, row), ...fill];
  });
}
export function baseTile(col: number, row: number, groups: Neighbourhood[]): SpatialTile[] {
  return packedTiles(col, row).map(tile => {
    const slot = Number(tile.key.split(":")[3]);
    const region = nearestRegion({ x: tile.x + tile.size / 2, y: tile.y + tile.size / 2 });
    const pool = regionAt(region.col, region.row, groups)?.songs ?? [];
    return { ...tile, song: pool.length ? pool[hash(col * 3 + slot + 31, row + 73) % pool.length] : null };
  });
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

export function extendTrail(existing: TrailTile[], source: SpatialTile, songs: Song[]): TrailTile[] {
  if (!source.song || existing.length >= TRAIL_LIMIT) return existing;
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
    .slice(0, Math.min(6, TRAIL_LIMIT - occupied.length));
  if (!candidates.length) return existing;
  const radius = root.size / 2 + 129;
  const center = { x: root.x + root.size / 2, y: root.y + root.size / 2 };
  const placed: TrailTile[] = [];
  candidates.forEach(({ song }, index) => {
    const size = 124;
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
