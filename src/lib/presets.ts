/**
 * Teleport presets: real places in Leonida, taken from what the game itself wrote in GTA VI story saves (the Robbery
 * section's LocationRecords: every bank, store and house the game tracks for robberies, with its exact position on the
 * ground). Each is named by its kind (from the record's category: bank, residential, else a store) and the nearest
 * place on Rockstar's official Leonida map. Positions are game metres: x east, y north, z height.
 *
 * MAP_FIT places a game position on public/art/official/leonida-map-1800.webp (1800 x 2517 px, north up). It was fitted
 * to these 106 positions so that every one lands on land on the poster (Vice Beach's on the barrier
 * island, Key Lento's on Key Lento): about 8 metres per map pixel.
 */
export type PresetKind = 'Bank' | 'Store' | 'House';
export type Preset = { id: string; name: string; kind: PresetKind; area: string; x: number; y: number; z: number };

export const MAP_IMAGE = 'art/official/leonida-map-1800.webp';
export const MAP_SIZE = { w: 1800, h: 2517 };
const FIT = { sx: 0.1265, sy: 0.127, ox: 1356, oy: 1358 };

/** A game position as a percentage of the map image (left, top). */
export function toMap(p: { x: number; y: number }) {
  return { x: ((FIT.ox + FIT.sx * p.x) / MAP_SIZE.w) * 100, y: ((FIT.oy - FIT.sy * p.y) / MAP_SIZE.h) * 100 };
}

const RAW: [string, PresetKind, string, number, number, number][] = [
  ["Store \u00b7 East Lummox County", 'Store', "East Lummox County", -1394.43, 7139.9, 40.96],
  ["House \u00b7 East Lummox County 1", 'House', "East Lummox County", -1906.97, 7064.43, 50.43],
  ["House \u00b7 East Lummox County 2", 'House', "East Lummox County", -2015.15, 7043.77, 43.86],
  ["House \u00b7 East Lummox County 3", 'House', "East Lummox County", -1921.65, 6998.96, 59.17],
  ["Store \u00b7 Ambrosia 1", 'Store', "Ambrosia", -2783.2, 4566.64, 24.21],
  ["Store \u00b7 Port Gellhorn 1", 'Store', "Port Gellhorn", -6187.78, 4532.55, 16.52],
  ["Store \u00b7 Ambrosia 2", 'Store', "Ambrosia", -2867.84, 4289.85, 27.63],
  ["Store \u00b7 Ambrosia 3", 'Store', "Ambrosia", -3221.55, 4249.24, 29.32],
  ["Store \u00b7 Port Gellhorn 2", 'Store', "Port Gellhorn", -6403.85, 3912.79, 16.81],
  ["Store \u00b7 Port Gellhorn 3", 'Store', "Port Gellhorn", -6383.75, 3861.23, 18.82],
  ["Store \u00b7 Port Gellhorn 4", 'Store', "Port Gellhorn", -6375.87, 3844.62, 18.24],
  ["Store \u00b7 Port Gellhorn 5", 'Store', "Port Gellhorn", -6500.26, 3557.71, 5.0],
  ["Store \u00b7 Port Gellhorn 6", 'Store', "Port Gellhorn", -6483.47, 3502.47, 8.12],
  ["Store \u00b7 Port Gellhorn 7", 'Store', "Port Gellhorn", -6482.19, 3472.55, 5.44],
  ["Store \u00b7 Port Gellhorn 8", 'Store', "Port Gellhorn", -6237.16, 3465.76, 7.9],
  ["Store \u00b7 Port Gellhorn 9", 'Store', "Port Gellhorn", -6331.14, 3294.24, 4.25],
  ["Store \u00b7 Port Gellhorn 10", 'Store', "Port Gellhorn", -6433.39, 3063.95, 6.53],
  ["Store \u00b7 Belville 1", 'Store', "Belville", -1005.93, 2944.79, 42.5],
  ["Store \u00b7 Belville 2", 'Store', "Belville", -1224.22, 2904.9, 12.51],
  ["Store \u00b7 Decor District", 'Store', "Decor District", -286.59, 2221.7, 6.45],
  ["Store \u00b7 La Perle 1", 'Store', "La Perle", -615.98, 1915.63, 4.32],
  ["Bank \u00b7 Oldby Island", 'Bank', "Oldby Island", 1509.46, 1828.16, 6.26],
  ["Store \u00b7 La Perle 2", 'Store', "La Perle", -623.27, 1662.27, 4.03],
  ["Bank \u00b7 La Perle", 'Bank', "La Perle", -623.04, 1638.54, 4.49],
  ["Bank \u00b7 Bayside", 'Bank', "Bayside", -358.7, 1613.8, 7.34],
  ["Store \u00b7 La Perle 3", 'Store', "La Perle", -670.52, 1546.65, 3.26],
  ["Store \u00b7 Oldby Island", 'Store', "Oldby Island", 1658.68, 1351.34, 3.59],
  ["Store \u00b7 Vice Beach 1", 'Store', "Vice Beach", 1958.51, 1348.92, 5.02],
  ["Store \u00b7 Crosstown 1", 'Store', "Crosstown", -671.9, 1176.37, 4.67],
  ["Bank \u00b7 Vice Beach", 'Bank', "Vice Beach", 1778.57, 1154.03, 5.04],
  ["Store \u00b7 Rockridge 1", 'Store', "Rockridge", -1171.47, 1109.07, 6.27],
  ["Store \u00b7 Vice Beach 2", 'Store', "Vice Beach", 1778.76, 1018.77, 5.38],
  ["Bank \u00b7 Rockridge 1", 'Bank', "Rockridge", -1157.39, 1008.37, 7.64],
  ["Store \u00b7 Balsero", 'Store', "Balsero", -2761.62, 917.67, 5.28],
  ["Store \u00b7 Rockridge 2", 'Store', "Rockridge", -1048.25, 905.36, 15.92],
  ["Store \u00b7 Crosstown 2", 'Store', "Crosstown", -782.94, 899.68, 3.7],
  ["Bank \u00b7 Rockridge 2", 'Bank', "Rockridge", -1360.38, 808.64, 4.95],
  ["Store \u00b7 Crosstown 3", 'Store', "Crosstown", -800.33, 785.73, 14.29],
  ["Store \u00b7 Rockridge 3", 'Store', "Rockridge", -1103.62, 723.16, 5.52],
  ["Store \u00b7 Rockridge 4", 'Store', "Rockridge", -1186.44, 696.55, 5.19],
  ["Store \u00b7 Vice Beach 3", 'Store', "Vice Beach", 1769.39, 670.49, 5.05],
  ["Store \u00b7 Rockridge 5", 'Store', "Rockridge", -1250.11, 640.27, 3.98],
  ["Store \u00b7 Rockridge 6", 'Store', "Rockridge", -1331.95, 630.63, 28.76],
  ["Store \u00b7 Starfish Island 1", 'Store', "Starfish Island", 1356.62, 553.05, 6.11],
  ["Store \u00b7 Vice City", 'Store', "Vice City", -775.13, 470.98, 9.08],
  ["Store \u00b7 Starfish Island 2", 'Store', "Starfish Island", 603.47, 393.82, 4.84],
  ["Store \u00b7 Starfish Island 3", 'Store', "Starfish Island", 602.52, 372.67, 5.31],
  ["Store \u00b7 Ocean Beach 1", 'Store', "Ocean Beach", 1394.25, 372.27, 2.66],
  ["Store \u00b7 Waxman Island 1", 'Store', "Waxman Island", 124.63, 289.31, 3.93],
  ["Bank \u00b7 Capri", 'Bank', "Capri", -6935.83, 283.61, 19.09],
  ["Store \u00b7 Capri 1", 'Store', "Capri", -6824.99, 263.92, 14.33],
  ["Store \u00b7 Capri 2", 'Store', "Capri", -6819.71, 248.97, 13.25],
  ["Bank \u00b7 Ocean Beach 1", 'Bank', "Ocean Beach", 1622.69, 238.15, 9.79],
  ["Store \u00b7 Ocean Beach 2", 'Store', "Ocean Beach", 1561.35, 228.63, 9.84],
  ["Store \u00b7 Little Cuba 1", 'Store', "Little Cuba", -1181.62, 225.73, 3.19],
  ["Store \u00b7 Capri 3", 'Store', "Capri", -6943.2, 176.56, 16.4],
  ["Store \u00b7 Downtown Vice City 1", 'Store', "Downtown Vice City", -283.65, 171.68, 3.39],
  ["Store \u00b7 Downtown Vice City 2", 'Store', "Downtown Vice City", -299.0, 171.07, 4.57],
  ["Store \u00b7 Little Cuba 2", 'Store', "Little Cuba", -861.16, 88.04, 3.64],
  ["Store \u00b7 Port Vice City 1", 'Store', "Port Vice City", 1180.18, 70.63, 20.6],
  ["Bank \u00b7 Ocean Beach 2", 'Bank', "Ocean Beach", 1636.16, 36.88, 4.24],
  ["Store \u00b7 Downtown Vice City 3", 'Store', "Downtown Vice City", -306.58, 31.82, 2.86],
  ["Store \u00b7 Port Vice City 2", 'Store', "Port Vice City", 1086.23, -19.06, 7.32],
  ["Store \u00b7 Downtown Vice City 4", 'Store', "Downtown Vice City", -697.41, -99.5, 3.69],
  ["Bank \u00b7 Downtown Vice City 1", 'Bank', "Downtown Vice City", -723.15, -158.89, 3.98],
  ["Store \u00b7 Downtown Vice City 5", 'Store', "Downtown Vice City", -621.66, -163.32, 4.07],
  ["Bank \u00b7 Downtown Vice City 2", 'Bank', "Downtown Vice City", -769.44, -226.69, 3.6],
  ["Store \u00b7 Downtown Vice City 6", 'Store', "Downtown Vice City", -472.03, -293.32, 84.3],
  ["Store \u00b7 Waxman Island 2", 'Store', "Waxman Island", 240.41, -330.16, 4.78],
  ["Store \u00b7 Salton 1", 'Store', "Salton", -1744.06, -495.35, 3.71],
  ["Store \u00b7 Salton 2", 'Store', "Salton", -1449.96, -585.46, 3.87],
  ["Store \u00b7 VCIA 1", 'Store', "VCIA", -2340.36, -712.55, 7.36],
  ["Store \u00b7 VCIA 2", 'Store', "VCIA", -2355.11, -764.21, 60.3],
  ["Store \u00b7 VCIA 3", 'Store', "VCIA", -2453.64, -771.75, 19.21],
  ["Store \u00b7 VCIA 4", 'Store', "VCIA", -2324.77, -955.85, 18.24],
  ["Store \u00b7 Tequesta", 'Store', "Tequesta", -918.73, -1042.69, 8.37],
  ["Bank \u00b7 Tequesta", 'Bank', "Tequesta", -965.34, -1241.07, 28.09],
  ["Store \u00b7 Peacock Bay", 'Store', "Peacock Bay", -1206.24, -1712.29, 4.83],
  ["Store \u00b7 Southside 1", 'Store', "Southside", -1631.78, -1800.85, 5.0],
  ["Store \u00b7 Big Pine", 'Store', "Big Pine", -5102.63, -1838.91, 3.26],
  ["Bank \u00b7 Southside", 'Bank', "Southside", -1658.37, -2041.55, 5.5],
  ["Store \u00b7 Southside 2", 'Store', "Southside", -1660.17, -2076.41, 6.09],
  ["Store \u00b7 Southside 3", 'Store', "Southside", -1764.34, -2217.5, 5.97],
  ["Store \u00b7 Peacock Estates", 'Store', "Peacock Estates", -1051.69, -2672.63, 2.17],
  ["Store \u00b7 Grassrivers", 'Store', "Grassrivers", -4581.18, -2929.33, 1.42],
  ["Store \u00b7 Hamlet 1", 'Store', "Hamlet", -3281.78, -2953.65, 10.5],
  ["Store \u00b7 Watson Bay 1", 'Store', "Watson Bay", -5383.67, -3117.48, 7.5],
  ["Store \u00b7 Watson Bay 2", 'Store', "Watson Bay", -5145.01, -3186.36, 4.31],
  ["Store \u00b7 Hamlet 2", 'Store', "Hamlet", -2754.51, -3362.21, 3.16],
  ["Store \u00b7 Watson Bay 3", 'Store', "Watson Bay", -3984.43, -3516.99, 2.28],
  ["Store \u00b7 Hamlet 3", 'Store', "Hamlet", -2651.67, -3529.39, 12.64],
  ["Store \u00b7 Hamlet 4", 'Store', "Hamlet", -2612.79, -3591.5, 10.19],
  ["Store \u00b7 Hamlet 5", 'Store', "Hamlet", -2669.71, -3594.64, 18.94],
  ["Bank \u00b7 Hamlet", 'Bank', "Hamlet", -2546.11, -3641.6, 10.46],
  ["Store \u00b7 Pelican Valley 1", 'Store', "Pelican Valley", -3488.93, -4487.18, 8.42],
  ["Store \u00b7 Pelican Valley 2", 'Store', "Pelican Valley", -3777.15, -4936.95, 5.0],
  ["Store \u00b7 Shoeless Keys", 'Store', "Shoeless Keys", -1993.39, -5336.61, 7.61],
  ["House \u00b7 Key Lento", 'House', "Key Lento", -2289.73, -5850.68, 5.06],
  ["Store \u00b7 Key Lento 1", 'Store', "Key Lento", -2664.25, -6098.55, 6.06],
  ["Bank \u00b7 Key Lento", 'Bank', "Key Lento", -2695.52, -6145.09, 5.66],
  ["Store \u00b7 Key Lento 2", 'Store', "Key Lento", -2768.98, -6237.49, 4.89],
  ["Store \u00b7 Key Lento 3", 'Store', "Key Lento", -2953.5, -6370.47, 3.65],
  ["Store \u00b7 Key Lento 4", 'Store', "Key Lento", -2942.15, -6400.04, 4.5],
  ["Store \u00b7 Goose Key", 'Store', "Goose Key", -6996.49, -6566.68, 75.21],
  ["Store \u00b7 Key Lento 5", 'Store', "Key Lento", -3167.85, -6659.55, 3.69],
  ["Store \u00b7 Key Lento 6", 'Store', "Key Lento", -3203.44, -6685.99, 3.92],
];

export const PRESETS: Preset[] = RAW.map(([name, kind, area, x, y, z], i) => ({ id: `p${i}`, name, kind, area, x, y, z }));
