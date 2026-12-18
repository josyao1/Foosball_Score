import { cycle, kickOffset, releaseOffset, type Formation, type Table } from './dailyShotPhysics';
import { replacementSeed } from './dailyShotRules';
export { availabilityDate as dayKey } from './playerAvailability';

// Each seed was screened with the formation at its position. Keep these paired
// so every device can reproduce the daily challenge without searching for goals.
const rotation: Formation[] = ['Long range', 'Attacking', 'Midfield', 'Full table'];
// prettier-ignore
const dailySeeds = [
  646, 121, 76, 27, 8, 21, 27, 2, 10, 29, 77, 28, 17, 13, 68, 45,
  12, 167, 107, 61, 29, 84, 70, 2815, 20, 70, 119, 70, 46, 33, 71, 77,
  22, 207, 160, 113, 48, 85, 80, 88, 32, 72, 163, 2808, 78, 52, 100, 131,
  41, 208, 281, 153, 112, 86, 124, 137, 75, 199, 301, 164, 136, 53, 155, 2835,
  77, 209, 309, 167, 147, 106, 165, 180, 87, 218, 333, 207, 164, 137, 209, 182,
  96, 210, 343, 303, 167, 141, 261, 201, 97, 241, 384, 348, 186, 139, 340, 227,
  106, 211, 416, 382, 198, 161, 348, 246, 109, 297, 481, 433, 199, 151, 349, 248,
  117, 305, 622, 3003, 210, 225, 380, 268, 130, 318, 651, 476, 232, 174, 436, 319,
  140, 347, 674, 627, 295, 248, 442, 394, 141, 445, 675, 720, 305, 195, 446, 409,
  149, 348, 676, 754, 316, 313, 447, 2876, 150, 485, 856, 756, 329, 213, 476, 484,
  159, 350, 880, 764, 357, 333, 477, 2923, 170, 486, 887, 991, 361, 405, 489, 533,
  174, 390, 944, 1077, 368, 396, 538, 544, 193, 540, 1114, 1084, 389, 459, 572, 602,
  201, 477, 1134, 1118, 392, 512, 574, 623, 224, 583, 1221, 1140, 401, 481, 595, 2954,
  235, 478, 1314, 1270, 402, 577, 606, 696, 236, 626, 1317, 3087, 442, 545, 616, 2956,
  237, 489, 1337, 3097, 454, 599, 618, 2966, 244, 670, 1348, 1397, 464, 565, 626, 782,
  256, 509, 1358, 1439, 476, 600, 667, 2974, 257, 713, 1400, 3139, 488, 567, 670, 823,
  268, 518, 1401, 1481, 489, 621, 692, 847, 269, 754, 1435, 3323, 498, 622, 754, 2976,
  298, 519, 1454, 1590, 506, 741, 764, 909, 300, 852, 1455, 1633, 517, 623, 796, 911,
  311, 575, 1458, 1676, 518, 847, 851, 3113, 312, 894, 1488, 1683, 519, 686, 859, 3156,
  321, 616, 1543, 3324, 1240, 901, 884, 951, 344, 895, 1635, 1727, 520, 772, 885, 964,
  356, 617, 1661, 1759, 530, 919, 903, 987, 375, 991, 1679, 3366, 542, 773, 905, 1007,
  384, 618, 1712, 1771, 549, 920, 946, 1029, 385, 1041, 1713, 1780, 581, 898, 1011, 1030,
  394, 635, 1722, 1954, 624, 941, 1129, 1050, 397, 1162, 1733, 1996, 636, 918,
];

function tableFromSeed(seed: number, formation: Formation): Table {
  // Spread consecutive seeds before the first sample.
  seed = Math.imul(seed, 0x9e3779b1);
  const pick = (min: number, max: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return min + Math.floor((seed / 4294967296) * (max - min + 1));
  };
  const start = pick(102, 159);
  const flip = pick(0, 1) === 1;
  const side = (players: number[]) => (flip ? players.reverse().map((p) => 400 - p) : players);
  if (formation !== 'Long range') {
    const full = formation === 'Full table';
    const midfield = formation === 'Midfield';
    const active = formation === 'Attacking' && pick(0, 1) ? 1 : 0;
    const depths = full
      ? [470, 400, 296, 192]
      : midfield
        ? [pick(368, 390), pick(261, 269)]
        : [pick(288, 308), pick(192, 201)];
    const blue = depths.map((depth, i) => {
      const x = start + (i === active ? 0 : pick(-6, 6));
      const spacing = pick(71, 84);
      const players =
        i === 0 && formation !== 'Attacking' ? [x, x + pick(106, 138)] : [x, x + spacing, x + 2 * spacing];
      return [depth, ...side(players)];
    });
    // Keep the keeper mobile and guard the crowded near post. On the full
    // table the last two red rods play between the passing lanes.
    const rows = [
      [pick(76, 82), pick(188, 212)],
      [pick(124, 129), pick(113, 155), pick(245, 287)],
    ];
    if (midfield) rows.push([pick(191, 197), pick(95, 137), pick(180, 220), pick(263, 305)]);
    if (full) rows.push([232, pick(140, 164), pick(236, 260)], [336, pick(160, 240)]);
    return {
      formation,
      active,
      blue,
      rows,
      start: [flip ? 400 - start : start, depths[active] - releaseOffset(formation)],
      phase: rows.map(() => pick(0, 31) / 4),
    };
  }
  const depth = pick(460, 469);
  const receiver = start + pick(-7, 7);
  const spacing = pick(73, 85);
  const front =
    pick(0, 1) === 1
      ? [receiver, receiver + spacing, receiver + 2 * spacing]
      : [receiver, receiver + pick(105, 142)];
  // Both flanks get a straight pass by default. Slide the front row clear
  // to shoot from the back, or carry the ball to a new angle on either rod.
  const middle =
    pick(0, 2) === 0 ? [pick(99, 149), pick(251, 301)] : [pick(82, 111), pick(177, 223), pick(289, 318)];
  return {
    formation,
    start: [flip ? 400 - start : start, depth - kickOffset],
    active: 0,
    blue: [
      [depth, ...side([start, start + pick(106, 138)])],
      [pick(331, 344), ...side(front)],
    ],
    rows: [
      [pick(91, 100), pick(188, 212)],
      [pick(162, 172), ...middle],
      [pick(236, 246), pick(101, 166), pick(234, 299)],
    ],
    phase: [pick(0, 31) / 4, pick(0, 31) / 4, pick(0, 31) / 4],
  };
}

export function daily(key: string, skips = 0): Table {
  const index = Date.parse(key + 'T00:00:00Z') / 86_400_000 + skips;
  if (!Number.isInteger(index)) throw new Error('Invalid daily challenge date');
  const season = Math.floor(index / dailySeeds.length);
  const day = index - season * dailySeeds.length;
  const seed = skips === 0 ? replacementSeed(key) ?? dailySeeds[day] : dailySeeds[day];
  const table = tableFromSeed(seed, rotation[day % rotation.length]);
  // Shift the whole defensive pattern together. This changes the opening
  // after a full rotation while preserving every tested scoring window.
  const offset = (((season / 2) % cycle) + cycle) % cycle;
  table.phase = table.phase.map((t) => (t + offset) % cycle);
  return table;
}
