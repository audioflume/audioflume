export const BAND_HEIGHT = 1000;
export const FALLING_LAYERS = [
  { speed: .34, opacity: .17, size: 92, count: 9 },
  { speed: .48, opacity: .31, size: 124, count: 8 },
  { speed: .65, opacity: .52, size: 158, count: 7 },
  { speed: .82, opacity: .76, size: 190, count: 6 },
  { speed: 1, opacity: 1, size: 230, count: 6 },
] as const;

export function random(band: number, layer: number, index: number, channel: number) {
  let n = Math.imul(band + 1, 374761393) ^ Math.imul(layer + 1, 668265263) ^ Math.imul(index + 1, 1274126177) ^ Math.imul(channel + 1, 1597334677);
  n = Math.imul(n ^ (n >>> 16), 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}

export function visibleFallingTiles(layerIndex: number, scroll: number, width: number, height: number, songCount: number, reducedMotion: boolean) {
  if (!width || !height || !songCount) return [];
  const layer = FALLING_LAYERS[layerIndex];
  const speed = reducedMotion ? 1 : layer.speed;
  const position = scroll * speed;
  const first = Math.max(0, Math.floor((position - 400) / BAND_HEIGHT));
  const last = Math.ceil((position + height + 400) / BAND_HEIGHT);
  const count = Math.max(3, Math.round(layer.count * Math.min(1.6, Math.max(.5, width / 1440))));
  const scale = Math.min(1.2, Math.max(.55, width / 1100));
  const tiles = [];
  for (let band = first; band <= last; band++) {
    for (let i = 0; i < count; i++) {
      const size = layer.size * scale * (.83 + random(band, layerIndex, i, 0) * .34) * (layerIndex === 4 && band % 3 === 0 && i === 0 ? 1.18 : 1);
      const x = size * .12 + random(band, layerIndex, i, 1) * Math.max(0, width - size * 1.24);
      const y = band * BAND_HEIGHT + (i + random(band, layerIndex, i, 2)) * BAND_HEIGHT / count;
      const rotation = (random(band, layerIndex, i, 3) - .5) * 38;
      tiles.push({ key: `${layerIndex}:${band}:${i}`, songIndex: Math.floor(random(band, layerIndex, i, 4) * songCount), x, y, size, rotation, drift: random(band, layerIndex, i, 5) * -18 });
    }
  }
  return tiles;
}
