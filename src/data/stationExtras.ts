export type Facility = 'parking' | 'atm' | 'foodCourt' | 'wheelchair' | 'busTerminal' | 'wifi';

export interface StationExtra {
  landmark: string;
  facilities: Facility[];
  gates: number;
}

// Hand-authored for a curated set of major interchanges / hubs only.
// Stations without an entry here simply show their line info, no facilities card.
export const stationExtras: Record<string, StationExtra> = {
  'New Delhi': {
    landmark: 'Connaught Place & New Delhi Railway Station',
    facilities: ['parking', 'atm', 'foodCourt', 'wheelchair'],
    gates: 6,
  },
  'Rajiv Chowk': {
    landmark: 'Connaught Place inner circle',
    facilities: ['atm', 'foodCourt', 'wheelchair', 'wifi'],
    gates: 8,
  },
  'Kashmere Gate': {
    landmark: 'ISBT Kashmere Gate bus terminal',
    facilities: ['parking', 'busTerminal', 'wheelchair'],
    gates: 5,
  },
  'Central Secretariat': {
    landmark: 'Rashtrapati Bhavan & central government offices',
    facilities: ['wheelchair', 'atm'],
    gates: 4,
  },
  'Hauz Khas': {
    landmark: 'Hauz Khas Village & deer park',
    facilities: ['parking', 'foodCourt', 'wheelchair'],
    gates: 4,
  },
  'Anand Vihar ISBT': {
    landmark: 'Anand Vihar ISBT & railway station',
    facilities: ['parking', 'busTerminal', 'foodCourt', 'wheelchair'],
    gates: 6,
  },
  'Botanical Garden': {
    landmark: 'Yamuna Biodiversity Park',
    facilities: ['parking', 'wheelchair'],
    gates: 3,
  },
  'Welcome': {
    landmark: 'Shahdara market district',
    facilities: ['parking', 'atm'],
    gates: 3,
  },
  'Inderlok': {
    landmark: 'Inderlok market',
    facilities: ['wheelchair'],
    gates: 3,
  },
  'Azadpur': {
    landmark: "Asia's largest fruit & vegetable market",
    facilities: ['parking', 'wheelchair'],
    gates: 4,
  },
  'Mandi House': {
    landmark: 'National School of Drama & cultural hub',
    facilities: ['atm', 'wheelchair'],
    gates: 4,
  },
  'Yamuna Bank': {
    landmark: 'Yamuna riverbank depot interchange',
    facilities: ['wheelchair'],
    gates: 3,
  },
  'Dwarka': {
    landmark: 'Dwarka residential sector hub',
    facilities: ['parking', 'atm', 'wheelchair'],
    gates: 4,
  },
  'Terminal 1–IGI Airport': {
    landmark: 'IGI Airport Terminal 1',
    facilities: ['parking', 'foodCourt', 'wheelchair', 'wifi'],
    gates: 3,
  },
  'Airport (T3)': {
    landmark: 'IGI Airport Terminal 3',
    facilities: ['parking', 'foodCourt', 'wheelchair', 'wifi'],
    gates: 4,
  },
  'Dilli Haat–INA': {
    landmark: 'Dilli Haat crafts market & INA market',
    facilities: ['foodCourt', 'wheelchair'],
    gates: 3,
  },
  'Karol Bagh': {
    landmark: 'Karol Bagh shopping district',
    facilities: ['atm', 'foodCourt', 'wheelchair'],
    gates: 4,
  },
};

// Approximate DMRC token fare slabs, keyed by number of station-hops on a route
// (a proxy for distance, since this app has no real-world geo data). Not official pricing.
const fareBands: Array<{ maxHops: number; fare: number }> = [
  { maxHops: 2, fare: 10 },
  { maxHops: 5, fare: 20 },
  { maxHops: 12, fare: 30 },
  { maxHops: 21, fare: 40 },
  { maxHops: 32, fare: 50 },
  { maxHops: Infinity, fare: 60 },
];

export const estimateFare = (hops: number): number => {
  const band = fareBands.find((entry) => hops <= entry.maxHops);
  return band ? band.fare : fareBands[fareBands.length - 1].fare;
};
