import type { Song } from "@/lib/types";

export type Point = { x: number; y: number };
export type SpatialTile = Point & { key: string; song: Song | null; size: number };
export type TrailTile = SpatialTile & { song: Song; parentKey?: string; sourceKey?: string };
export type Neighbourhood = { label: string; songs: Song[] };
export type Camera = Point & { zoom: number };

export type GridGeometry = { size: number; gap: number; pitch: number };
export function gridGeometry(width: number): GridGeometry {
  const baseColumns = Math.max(2, Math.round(width / 320));
  const columns = baseColumns >= 5 ? baseColumns + 1 : baseColumns;
  const gap = width < 650 ? 12 : 24;
  const size = Math.max(100, (width - (columns + 1) * gap) / columns);
  return { size, gap, pitch: size + gap };
}
export const REGION = 4;
export const MIN_ZOOM = .28;
export const MAX_ZOOM = 1.6;
export const DETAIL_ZOOM = .35;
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

function songTags(song: Song) {
  return { genres: tags(song.genres), moods: tags(song.moods), instruments: tags(song.instruments), builds: tags(song.builds) };
}

function scoreSimilarity(a: Song, b: Song, aTags: ReturnType<typeof songTags>, bTags: ReturnType<typeof songTags>) {
  const genres = overlap(aTags.genres, bTags.genres);
  const moods = overlap(aTags.moods, bTags.moods);
  const instruments = overlap(aTags.instruments, bTags.instruments);
  const builds = overlap(aTags.builds, bTags.builds);
  const evidence = genres + moods + instruments + builds;
  if (!evidence) return 0;
  const tempo = a.bpm > 0 && b.bpm > 0 ? Math.max(0, 1 - Math.abs(a.bpm - b.bpm) / 65) : 0;
  return .32 * genres + .34 * moods + .22 * instruments + .06 * builds + .04 * tempo + .02 * Number(a.instrumental === b.instrumental);
}

export function similarity(a: Song, b: Song) {
  return scoreSimilarity(a, b, songTags(a), songTags(b));
}

export function createTrailSimilarity(songs: Song[]) {
  const cache = new WeakMap<Song, ReturnType<typeof songTags>>();
  for (const song of songs) cache.set(song, songTags(song));
  function get(song: Song) {
    let normalized = cache.get(song);
    if (!normalized) {
      normalized = songTags(song);
      cache.set(song, normalized);
    }
    return normalized;
  }
  return (a: Song, b: Song) => scoreSimilarity(a, b, get(a), get(b));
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

export function regionCenter(col: number, row: number, grid: GridGeometry): Point {
  const REGION_SPAN = grid.pitch * REGION;
  return { x: (col + .5) * REGION_SPAN + (hash(col + 17, row - 91) / 4294967295 - .5) * REGION_SPAN * .7,
    y: (row + .5) * REGION_SPAN + (hash(col - 79, row + 13) / 4294967295 - .5) * REGION_SPAN * .7 };
}
function nearestRegion(point: Point, grid: GridGeometry) {
  const REGION_SPAN = grid.pitch * REGION;
  const col = Math.floor(point.x / REGION_SPAN), row = Math.floor(point.y / REGION_SPAN);
  let best = { col, row }, distance = Infinity;
  for (let x = col - 1; x <= col + 1; x++) {
    for (let y = row - 1; y <= row + 1; y++) {
      const center = regionCenter(x, y, grid);
      const d = Math.hypot(point.x - center.x, point.y - center.y);
      if (d < distance) { best = { col: x, row: y }; distance = d; }
    }
  }
  return best;
}

// A stable shuffled catalogue, shared by all coordinates in this canvas.
// A square-root row stride separates repetitions horizontally and vertically
// instead of repeatedly drawing from small genre pools.
const dispersedCatalogues = new WeakMap<Neighbourhood[], { songs: Song[]; stride: number; seed: number }>();
function dispersedCatalogue(groups: Neighbourhood[], seed: number) {
  const cached = dispersedCatalogues.get(groups);
  if (cached?.seed === seed) return cached;
  const songs = [...new Map(groups.flatMap(group => group.songs).map(song => [song.id, song] as const)).values()]
    .sort((a, b) => a.id.localeCompare(b.id));
  for (let index = songs.length - 1; index > 0; index--) {
    const other = hash(index, songs.length ^ seed) % (index + 1);
    [songs[index], songs[other]] = [songs[other], songs[index]];
  }
  const catalogue = { songs, stride: Math.max(1, Math.ceil(Math.sqrt(songs.length))), seed };
  dispersedCatalogues.set(groups, catalogue);
  return catalogue;
}

// Original Explore geometry: equally sized squares, fixed gaps, and
// a repeating three-column vertical stagger. Trails displace these positions.
export function baseTile(col: number, row: number, groups: Neighbourhood[], grid: GridGeometry, seed = 0): SpatialTile[] {
  const { size, gap, pitch } = grid;
  const x = col * pitch + gap;
  const y = row * pitch + mod(col, 3) * pitch / 3;
  const { songs, stride } = dispersedCatalogue(groups, seed);
  return [{ key: `base:${col}:${row}`, song: songs.length ? songs[mod(col + row * stride, songs.length)] : null, x, y, size }];
}

export function overlaps(a: SpatialTile, b: SpatialTile, gap = GAP) {
  return a.x < b.x + b.size + gap && a.x + a.size + gap > b.x &&
    a.y < b.y + b.size + gap && a.y + a.size + gap > b.y;
}

export function visibleTiles(camera: Camera, width: number, height: number, groups: Neighbourhood[], grid: GridGeometry, margin = 1) {
  const tiles: SpatialTile[] = [];
  if (!width || !height) return tiles;
  const pitch = grid.pitch;
  const firstCol = Math.floor(camera.x / pitch) - margin;
  const lastCol = Math.ceil((camera.x + width / camera.zoom) / pitch) + margin;
  for (let col = firstCol; col <= lastCol; col++) {
    const stagger = mod(col, 3) * pitch / 3;
    const firstRow = Math.floor((camera.y - stagger) / pitch) - margin;
    const lastRow = Math.ceil((camera.y + height / camera.zoom - stagger) / pitch) + margin;
    for (let row = firstRow; row <= lastRow; row++) tiles.push(...baseTile(col, row, groups, grid));
  }
  return tiles;
}

// The three editorial groups repeat their card categories every 15 logical rows.
// Resolve a full column period so any world row can be located directly,
// including negative rows, without accumulating positions from the origin.
const MASONRY_PERIOD = 15;
export type MasonryTile = SpatialTile & { height: number };

export function visibleMasonryTiles(camera: Camera, width: number, height: number, groups: Neighbourhood[], grid: GridGeometry, tileHeightRatio: (key: string) => number, margin = 1, seed = 0): MasonryTile[] {
  const tiles: MasonryTile[] = [];
  if (!width || !height) return tiles;
  const { size, gap, pitch } = grid;
  const firstCol = Math.floor(camera.x / pitch) - margin;
  const lastCol = Math.ceil((camera.x + width / camera.zoom) / pitch) + margin;
  const top = camera.y - margin * pitch;
  const bottom = camera.y + height / camera.zoom + margin * pitch;
  for (let col = firstCol; col <= lastCol; col++) {
    const stagger = mod(col, 3) * pitch / 3;
    const offsets: number[] = [];
    const heights: number[] = [];
    let periodHeight = 0;
    for (let row = 0; row < MASONRY_PERIOD; row++) {
      offsets.push(periodHeight);
      const tileHeight = size * tileHeightRatio(`base:${col}:${row}`);
      heights.push(tileHeight);
      periodHeight += tileHeight + gap;
    }
    const firstCycle = Math.floor((top - stagger) / periodHeight);
    const lastCycle = Math.floor((bottom - stagger) / periodHeight);
    for (let cycle = firstCycle; cycle <= lastCycle; cycle++) {
      for (let slot = 0; slot < MASONRY_PERIOD; slot++) {
        const row = cycle * MASONRY_PERIOD + slot;
        const y = stagger + cycle * periodHeight + offsets[slot];
        const tileHeight = heights[slot];
        if (y + tileHeight < top || y > bottom) continue;
        for (const tile of baseTile(col, row, groups, grid, seed)) {
          tiles.push({ ...tile, y, height: tileHeight });
        }
      }
    }
  }
  return tiles;
}

export function zoomAt(camera: Camera, nextZoom: number, screen: Point): Camera {
  const zoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
  return { zoom, x: camera.x + screen.x / camera.zoom - screen.x / zoom, y: camera.y + screen.y / camera.zoom - screen.y / zoom };
}

export function extendTrail(existing: TrailTile[], source: SpatialTile, songs: Song[], limit = TRAIL_LIMIT, scoreSong = similarity): TrailTile[] {
  if (!source.song || existing.length >= limit) return existing;
  const selectedSong = source.song;
  const oldRoot = existing.find(tile => tile.key === source.key);
  if (oldRoot && existing.some(tile => tile.parentKey === oldRoot.key)) return existing;
  const root: TrailTile = oldRoot ?? { ...source, song: selectedSong, key: `trail:${source.key}`, sourceKey: source.key };
  const occupied = oldRoot ? [...existing] : [...existing, root];
  const excluded = new Set(occupied.map(tile => tile.song.id));
  const candidates = songs.filter(song => !excluded.has(song.id))
    .map(song => ({ song, score: scoreSong(selectedSong, song) }))
    .filter(entry => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.song.id.localeCompare(b.song.id))
    .slice(0, Math.min(6, limit - occupied.length));
  if (!candidates.length) return existing;
  const radius = root.size * 1.5 + 24;
  const center = { x: root.x + root.size / 2, y: root.y + root.size / 2 };
  const placed: TrailTile[] = [];
  candidates.forEach(({ song }, index) => {
    const size = root.size;
    const baseAngle = -Math.PI / 2 + index * Math.PI / 3;
    for (let ring = 0; ; ring++) {
      let found = false;
      for (let step = 0; step < 12; step++) {
        const angle = baseAngle + step * Math.PI / 6;
        const r = radius + ring * (size + 24);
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

export function trailDisplacements(trail: TrailTile[], groups: Neighbourhood[], grid: GridGeometry) {
  if (!trail.length) return [];
  const local = new Map<string, SpatialTile>();
  // Reserve a fixed world-space neighbourhood, independent of the current camera.
  // Seven cells of padding reserve the reflow halo and maximum travel distance.
  for (const node of trail) {
    const firstCol = Math.floor(node.x / grid.pitch) - 7;
    const lastCol = Math.floor((node.x + node.size) / grid.pitch) + 7;
    const firstRow = Math.floor(node.y / grid.pitch) - 7;
    const lastRow = Math.floor((node.y + node.size) / grid.pitch) + 7;
    for (let col = firstCol; col <= lastCol; col++) {
      for (let row = firstRow; row <= lastRow; row++) {
        for (const tile of baseTile(col, row, groups, grid)) local.set(tile.key, tile);
      }
    }
  }
  return displaceTiles([...local.values()], trail).filter(tile => tile.hidden || tile.dx !== 0 || tile.dy !== 0);
}

export function collapseBranch(trail: TrailTile[], key: string): TrailTile[] {
  const root = trail.find(node => node.key === key);
  if (!root) return trail;
  const expanded = new Set(trail.flatMap(node => node.parentKey ? [node.parentKey] : []));
  const removed = new Set<string>();
  const promoted = new Set<string>();
  if (!root.parentKey) removed.add(key);
  // A child with its own open trail is an independent exploration to keep.
  // Detach that child from the closing branch without moving its tiles.
  for (const node of trail) {
    if (node.parentKey !== key) continue;
    if (expanded.has(node.key)) promoted.add(node.key);
    else removed.add(node.key);
  }
  return trail.filter(node => !removed.has(node.key))
    .map(node => promoted.has(node.key) ? { ...node, parentKey: undefined } : node);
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
