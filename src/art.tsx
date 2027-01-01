// Previous art direction: original "ink-wash pixel portraits" for the
// Ascended Lizardman Shaman deck's creature. Style Test v2 (sprites.tsx) supersedes
// this direction for the four headline Ascendeds; the ink-wash portraits
// remain for the rest of the Lizardman Shaman deck until the sprite rollout is
// approved, and the old Ascended Lizardman Shaman portrait is kept in the gallery
// for side-by-side comparison.
//
// Every portrait here is drawn from scratch as a hand-authored pixel map
// in a new pose — bold dark outlines, a limited palette per creature, and
// a dithered wave background. None of them are pixelations, traces, or
// recreations of any card illustration or official sprite.

interface Portrait {
  name: string;
  palette: Record<string, string>;
  rows: string[];
  bg: [string, string, string]; // deep, mid, foam
}

const K = "#16213e";

export const INK_PORTRAITS: Record<string, Portrait> = {
  "aelder-0050": {
    name: "Lizardman Scout",
    bg: ["#0b3d5c", "#146b8a", "#bfeef5"],
    palette: { K, B: "#8fd3f4", D: "#2f6fb2", W: "#f8f7ee", Y: "#ffd60a" },
    rows: [
      "....................",
      "...KKK........KKK...",
      "..KYYYK......KYYYK..",
      "..KYKKYK....KYKKYK..",
      "..KYYYK.KKKK.KYYYK..",
      "...KKKBBBBBBBBKKK...",
      ".....BBBBBBBBBB.....",
      "....BBBBBBBBBBBB....",
      "...BBBBBBBBBBBBBB...",
      "..BBWWBBBBBBBBWWBB..",
      "..BWWWWBBBBBBWWWWB..",
      "...BWWBBBBBBBBWWB...",
      "....WWWWWWWWWWWW....",
      "...WWWWWWWWWWWWWW...",
      "....BBBBBBBBBBBB....",
      "...BBBBBBBBBBBBBB...",
      "..BBB..BBBBBB..BBB..",
      "..KK....BBBB....KK..",
      ".......BB..BB.......",
      "......KKK..KKK......",
    ],
  },
  "aelder-0051": {
    name: "Lizardman Warrior",
    bg: ["#0a3350", "#12557a", "#a8e6f0"],
    palette: { K, B: "#5aa9e6", D: "#1d4e89", W: "#f8f7ee", Y: "#ffd60a" },
    rows: [
      ".......KKKKKK.......",
      "......BDDDDDDB......",
      ".....BBBBBBBBBB.....",
      ".....BBYKBBKYBB.....",
      ".....BBBBBBBBBB.....",
      "......BBKKKKBB......",
      "....WWWWWWWWWWWW....",
      "...WWWWWWWWWWWWWW...",
      "..WWWWBBBBBBBBWWWW..",
      "..WWW.BBBBBBBB.WWW..",
      ".....BBBBBBBBBB.....",
      "....BBBBBBBBBBBB....",
      "...BBB.BBBBBB.BBB...",
      "...BB..BBBBBB..BB...",
      "..KK...BBBBBB...KK..",
      ".......BBBBBB.......",
      "......BBB..BBB......",
      "......BB....BB......",
      ".....BBB....BBB.....",
      "....KKKK....KKKK....",
    ],
  },
  "aelder-0052": {
    name: "Serpentfolk Matriarch",
    bg: ["#16324f", "#256b8a", "#a8e6f0"],
    palette: { K, N: "#4a7dd6", D: "#2a4d8f", B: "#7ce7ff", R: "#ff4757", C: "#ffe8a3", W: "#ffffff" },
    rows: [
      ".BB..............BB.",
      ".BBBB....KK....BBBB.",
      "..BB....KDDK....BB..",
      ".BBBBB.KDDDDK.BBBBB.",
      "..BB..KDDDDDDK..BB..",
      ".....KDWKDDKWDK.....",
      ".....KDDDDDDDDK.....",
      "..KKK.RRRRRRRR.KKK..",
      ".KNNNKRRRRRRRRKNNNK.",
      ".KNNN.NCCCCCCN.NNNK.",
      "..KK..NCCCCCCN..KK..",
      "......NCCCCCCN......",
      ".....NNNNNNNNNN.....",
      "....NNNNNNNNNNNN....",
      "...NNNN..NN..NNNN...",
      "..NNNN...NN...NNNN..",
      "..NNN..........NNN..",
      ".KKKK..........KKKK.",
      "....................",
      "....................",
    ],
  },
  "aelder-0053": {
    name: "Lesser Gazer",
    bg: ["#0b3d5c", "#17617f", "#ffe8a3"],
    palette: { K, T: "#e0aa6e", D: "#b07d4f", R: "#e63946", Y: "#ffd60a" },
    rows: [
      ".........KK.........",
      "........KTTK........",
      "........KTTK........",
      ".......KTTTTK.......",
      "..KK...KTTTTK...KK..",
      ".KTTKKKTTTTTTKKKTTK.",
      ".KTTTTTTTTTTTTTTTTK.",
      "..KTTTTKKKKKKTTTTK..",
      "...KTTTKYYYYKTTTK...",
      "....KTTKYRRYKTTK....",
      ".....KTKYRRYKTK.....",
      "....KTTTKYYKTTTK....",
      "...KTTTTKKKKTTTTK...",
      "..KTTTTTTTTTTTTTTK..",
      "..KTTTK......KTTTK..",
      ".KTTTK........KTTTK.",
      ".KTTK..........KTTK.",
      ".KKK............KKK.",
      "....................",
      "....................",
    ],
  },
  "aelder-0054": {
    name: "Ascended Gazer",
    bg: ["#1b1040", "#3a2a7a", "#cdb4f0"],
    palette: { K, P: "#9d6bc9", D: "#5e3a8c", R: "#e63946", Y: "#ffd60a", T: "#e0aa6e" },
    rows: [
      "....KK........KK....",
      "...KDDK......KDDK...",
      "...KDDDK....KDDDK...",
      "....KDDDKKKKDDDK....",
      ".....KDPPPPPPDK.....",
      "..KK.KPPPPPPPPK.KK..",
      ".KPPKKPPPPPPPPKKPPK.",
      ".KPPPPPPKKKKPPPPPPK.",
      "..KPPPPKYYYYKPPPPK..",
      "...KPPKYRRRRYKPPK...",
      "....KPKYRRRRYKPK....",
      "...KPPKYYYYYYKPPK...",
      "..KPPPPKKKKKKPPPPK..",
      ".KPPPPPPPPPPPPPPPPK.",
      ".KPPPK........KPPPK.",
      "..KPPK........KPPK..",
      "..KPK..........KPK..",
      "..KK............KK..",
      "....................",
      "....................",
    ],
  },
  "aelder-0055": {
    name: "Tide Ray",
    bg: ["#083a5e", "#0f6a9a", "#bfeef5"],
    palette: { K, B: "#2a6fbb", D: "#17456e", W: "#f8f7ee", P: "#f4a7b9" },
    rows: [
      "..KK............KK..",
      ".KBBK..........KBBK.",
      "..KBBKK......KKBBK..",
      "...KBBBBBBBBBBBBK...",
      "..KBBBBBBBBBBBBBBK..",
      ".KBBBBBBBBBBBBBBBBK.",
      "KBBBBBBBBBBBBBBBBBBK",
      "KBBBBBBBKBBKBBBBBBBK",
      ".KBBBBBBBBBBBBBBBBK.",
      "..KBBBBBWWWWBBBBBK..",
      "...KBBBWWWWWWBBBK...",
      "....KBBWWPPWWBBK....",
      ".....KBWWWWWWBK.....",
      "......KWWWWWWK......",
      ".......KWWWWK.......",
      "........KBBK........",
      "........KBBK........",
      ".........KK.........",
      "....................",
      "....................",
    ],
  },
  "aelder-0056": {
    name: "One-Eyed Tom, Alley Alpha",
    bg: ["#3a2a10", "#7a5a20", "#ffe8a3"],
    palette: { K, C: "#f6e3b4", B: "#8a5a33", Y: "#ffd60a", P: "#f4a7b9", W: "#f8f7ee" },
    rows: [
      "..KKK..........KKK..",
      ".KBBBK........KBBBK.",
      ".KBPCK.KKKKKK.KCPBK.",
      "..KCCCKYYYYYYKCCCK..",
      "...KCCKYKKKKYKCCK...",
      "....KCCKYYYYKCCK....",
      "...KCCCCCCCCCCCCK...",
      "..KCCCCCCCCCCCCCCK..",
      "..KCCKKCCCCCCKKCCK..",
      ".KKCCKKCCCCCCKKCCKK.",
      "..KCCCCCCPPCCCCCCK..",
      "...KCCCCKKKKCCCCK...",
      "....KCCCCCCCCCCK....",
      ".....KCCCCCCCCK.....",
      "......KCCCCCCK......",
      ".....KCCCKKCCCK.....",
      "....KCCCCCCCCCCK.KK.",
      "....KCCK....KCCK.KCK",
      "...KBBBK....KBBBK.K.",
      "....................",
    ],
  },
};

// The gold chase printing shares the portrait with a gold palette swap.
INK_PORTRAITS["aelder-0178"] = {
  ...INK_PORTRAITS["aelder-0052"] as Portrait,
  bg: ["#3a2c05", "#8a6a10", "#fff3b0"],
  palette: { K, N: "#c9930a", D: "#7a5b00", B: "#ffe873", R: "#e63946", C: "#fff8d6", W: "#ffffff" },
};

export const INK_ART_IDS = Object.keys(INK_PORTRAITS);

export function hasInkArt(cardId: string): boolean {
  return cardId in INK_PORTRAITS;
}

// Dithered wave background + pixel-map portrait, crisp at any size.
export function InkPortrait({ cardId, size = 64 }: { cardId: string; size?: number }) {
  const p = INK_PORTRAITS[cardId];
  if (!p) return null;
  const h = p.rows.length;
  const w = Math.max(...p.rows.map((r) => r.length));
  const cells: React.ReactNode[] = [];
  // Wave dither: offset dot rows in the foam color over a deep gradient.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const wave = (x + (y % 2) * 2) % 6 === 0 && y > h * 0.45;
      const foam = wave && (x * 7 + y * 13) % 5 !== 0;
      cells.push(
        <rect key={`bg-${x}-${y}`} x={x} y={y} width={1.02} height={1.02}
          fill={foam ? p.bg[2] : y < h / 2 ? p.bg[0] : p.bg[1]}
          opacity={foam ? 0.5 : 1} />,
      );
    }
  }
  p.rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const fill = p.palette[ch];
      if (fill) {
        cells.push(<rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={fill} />);
      }
    });
  });
  return (
    <svg width={size} height={size} viewBox={`0 0 ${w} ${h}`} role="img"
      aria-label={`${p.name} ink-wash pixel portrait`}
      style={{ imageRendering: "pixelated", shapeRendering: "crispEdges", borderRadius: 4 }}>
      {cells}
    </svg>
  );
}
