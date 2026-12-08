/** Deterministic point sets for the geometry visualizers (plane is 0–100 on both axes, y grows upwards). */
export interface PointPreset {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly points: readonly (readonly [number, number])[];
}

export const POINT_PRESETS: readonly PointPreset[] = [
  {
    id: 'scatter',
    name: 'Scattered points',
    description: 'Sixteen points spread across the plane – a typical hull.',
    points: [
      [12, 30],
      [24, 72],
      [35, 18],
      [41, 55],
      [50, 88],
      [56, 40],
      [63, 12],
      [70, 66],
      [78, 30],
      [86, 80],
      [90, 48],
      [30, 42],
      [60, 58],
      [46, 26],
      [20, 54],
      [74, 92],
    ],
  },
  {
    id: 'circle',
    name: 'Ring with centre',
    description: 'Points on a circle plus a few inside – every ring point is on the hull.',
    points: [
      [50, 90],
      [72, 84],
      [87, 67],
      [90, 45],
      [83, 25],
      [65, 12],
      [42, 10],
      [22, 20],
      [11, 40],
      [13, 63],
      [28, 82],
      [50, 50],
      [45, 60],
      [58, 42],
    ],
  },
  {
    id: 'clusters',
    name: 'Two clusters',
    description: 'Two groups far apart – the closest pair hides inside one of them.',
    points: [
      [10, 70],
      [16, 82],
      [22, 66],
      [18, 74],
      [8, 60],
      [26, 78],
      [72, 22],
      [80, 30],
      [86, 18],
      [76, 12],
      [90, 28],
      [83, 26],
    ],
  },
  {
    id: 'collinear',
    name: 'Points on a line',
    description: 'Many collinear points – a tricky case for orientation tests.',
    points: [
      [10, 10],
      [25, 25],
      [40, 40],
      [55, 55],
      [70, 70],
      [85, 85],
      [20, 70],
      [80, 20],
    ],
  },
];
