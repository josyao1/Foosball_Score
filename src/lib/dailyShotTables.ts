import { cycle, kickOffset, releaseOffset, type Formation, type Table } from './dailyShotPhysics';
import { replacementSeed } from './dailyShotRules';
export { availabilityDate as dayKey } from './playerAvailability';

// Each seed was screened with the formation at its position. Keep these paired
// so every device can reproduce the daily challenge without searching for goals.
const rotation: Formation[] = ['Long range', 'Attacking', 'Midfield', 'Full table'];
// prettier-ignore
const dailySeeds = [
  646, 20562, 21026, 27, 8, 21, 27, 2, 20074, 21908, 22126, 25791, 17, 13, 22368, 45,
  12, 21349, 107, 61, 29, 84, 22402, 20788, 20, 70, 22127, 70, 20258, 65014, 71, 20809,
  20115, 207, 23367, 113, 48, 85, 23224, 88, 20148, 72, 163, 25940, 20294, 52, 100, 131,
  41, 208, 23452, 65733, 112, 86, 124, 137, 20156, 199, 23550, 26197, 136, 53, 65103, 2835,
  20158, 21492, 23773, 27202, 147, 106, 23789, 180, 87, 21992, 333, 207, 20444, 20660, 25801, 182,
  96, 21630, 343, 30138, 20560, 20113, 25890, 201, 97, 241, 384, 30727, 186, 139, 28436, 227,
  65043, 22185, 416, 36065, 198, 20428, 28625, 246, 109, 22302, 481, 37070, 199, 20803, 29278, 20835,
  20161, 23598, 622, 3003, 20839, 225, 380, 268, 130, 318, 24930, 476, 232, 174, 436, 319,
  140, 24197, 25071, 38169, 295, 20747, 29633, 20878, 141, 22808, 675, 39990, 305, 21154, 446, 409,
  149, 24335, 25529, 754, 316, 313, 31013, 2876, 150, 485, 27351, 41972, 20881, 21292, 476, 484,
  20167, 24912, 27725, 44291, 357, 333, 32488, 20940, 20168, 23553, 29736, 45342, 361, 405, 32844, 21034,
  174, 390, 30497, 1077, 368, 20748, 538, 544, 193, 540, 1114, 48387, 389, 459, 572, 602,
  201, 65015, 31609, 1118, 392, 512, 33815, 21120, 224, 583, 1221, 48409, 20977, 21667, 595, 2954,
  235, 26763, 31759, 50699, 402, 20749, 606, 21124, 236, 25001, 32054, 55600, 21028, 545, 616, 2956,
  237, 28091, 1337, 55836, 454, 599, 618, 21249, 244, 25194, 1348, 55881, 464, 565, 626, 782,
  20242, 509, 32625, 56016, 476, 600, 33945, 2974, 257, 25644, 1400, 3139, 21158, 567, 34768, 823,
  20287, 28318, 1401, 1481, 489, 20835, 692, 847, 269, 754, 1435, 3323, 21167, 22075, 754, 2976,
  65096, 28990, 32858, 56470, 65015, 741, 35273, 909, 300, 25802, 1455, 57250, 21169, 22161, 796, 911,
  311, 575, 1458, 58307, 518, 847, 35509, 3113, 312, 894, 1488, 59270, 21215, 686, 35997, 3156,
  321, 29633, 35510, 59312, 1240, 21207, 884, 20115, 344, 895, 20202, 20582, 520, 772, 21116, 964,
  356, 20441, 1661, 1759, 20108, 919, 21542, 20297, 375, 20657, 20799, 3366, 542, 773, 21630, 1007,
  384, 618, 1712, 21661, 549, 920, 21865, 20383, 385, 21126, 1713, 1780, 20196, 898, 1011, 20520,
  394, 635, 1722, 22914, 20237, 941, 1129, 1050, 20028, 1162, 1733, 24177, 636, 918,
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
