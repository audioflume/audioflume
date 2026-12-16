export type LayerLoop = {
  id: string;
  name: string;
  instrument: string;
  bars: number;
};

export type LayerPack = {
  id: string;
  name: string;
  artwork: string;
  bpm: number;
  key: string;
  description: string;
  genres: readonly string[];
  loops: readonly LayerLoop[];
};

// Illustrative catalogue for the Layers layout. These are not published audio assets.
export const previewLayerPacks: readonly LayerPack[] = [
  {
    id: "still-motion",
    genres: ["Ambient","Cinematic"],
    name: "Still Motion",
    artwork: "https://images.audioflume.com/images/home/jimmy-whitson-LKdN0yuScT8-unsplash.jpg",
    bpm: 84,
    key: "D minor",
    description: "Atmospheric textures, delicate melodies and understated rhythm.",
    loops: [
      { id: "still-pad", name: "Atmospheric Pad", instrument: "Synth", bars: 8 },
      { id: "still-piano", name: "Soft Piano", instrument: "Piano", bars: 8 },
      { id: "still-cello", name: "Cello Texture", instrument: "Strings", bars: 8 },
      { id: "still-bass", name: "Sub Pulse", instrument: "Bass", bars: 8 },
      { id: "still-percussion", name: "Muted Percussion", instrument: "Percussion", bars: 8 },
      { id: "still-air", name: "Air & Noise", instrument: "Texture", bars: 8 },
    ],
  },
  {
    id: "forward-motion",
    genres: ["Electronic","Cinematic"],
    name: "Forward Motion",
    artwork: "https://images.audioflume.com/images/home/kriss-films-I8OoRxdxCqk-unsplash.jpg",
    bpm: 110,
    key: "A minor",
    description: "Driving rhythmic layers for movement and momentum.",
    loops: [
      { id: "forward-kick", name: "Kick Pattern", instrument: "Drums", bars: 8 },
      { id: "forward-tops", name: "Percussion Tops", instrument: "Percussion", bars: 8 },
      { id: "forward-bass", name: "Analog Bass", instrument: "Bass", bars: 8 },
      { id: "forward-synth", name: "Rhythmic Synth", instrument: "Synth", bars: 8 },
      { id: "forward-pad", name: "Harmonic Bed", instrument: "Texture", bars: 8 },
    ],
  },
  {
    id: "open-country",
    genres: ["Acoustic","Cinematic"],
    name: "Open Country",
    artwork: "https://images.audioflume.com/images/home/1746637466005-3b4a2be8450f-gigapixel-low%20resolution%20v2-2x.jpeg",
    bpm: 72,
    key: "G major",
    description: "Organic acoustic layers and warm cinematic harmonies.",
    loops: [
      { id: "open-guitar", name: "Acoustic Guitar", instrument: "Guitar", bars: 8 },
      { id: "open-piano", name: "Felt Piano", instrument: "Piano", bars: 8 },
      { id: "open-strings", name: "Warm Strings", instrument: "Strings", bars: 8 },
      { id: "open-percussion", name: "Organic Percussion", instrument: "Percussion", bars: 8 },
      { id: "open-drone", name: "Harmonic Drone", instrument: "Texture", bars: 8 },
    ],
  },
];
