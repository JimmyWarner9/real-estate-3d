// Mock portfolio data — swap for a real API/CRM feed.
export const LISTINGS = [
  {
    id: 'meridian',
    name: 'Meridian Tower',
    address: '12 Harbour St, Downtown',
    price: 4850000,
    type: 'Office',
    sqft: 12400,
    floors: 22,
    year: 2019,
    beds: 0,
    occupancy: 94,
    yieldPct: 6.2,
    status: 'For Sale',
    accent: '#4cc9f0',
    lot: [-2, -2],
    rent: [38, 41, 40, 44, 47, 46, 49, 52],
  },
  {
    id: 'harbour',
    name: 'Harbour Lofts',
    address: '88 Quay Rd, Waterfront',
    price: 2140000,
    type: 'Residential',
    sqft: 5600,
    floors: 9,
    year: 2021,
    beds: 18,
    occupancy: 88,
    yieldPct: 5.4,
    status: 'For Rent',
    accent: '#7bdff2',
    lot: [2, -1],
    rent: [22, 23, 23, 25, 25, 26, 27, 27],
  },
  {
    id: 'aurora',
    name: 'Aurora Residences',
    address: '4 Elm Grove, Northside',
    price: 3620000,
    type: 'Mixed Use',
    sqft: 9100,
    floors: 16,
    year: 2022,
    beds: 32,
    occupancy: 97,
    yieldPct: 7.1,
    status: 'For Sale',
    accent: '#b5179e',
    lot: [0, 2],
    rent: [44, 46, 49, 50, 53, 55, 58, 61],
  },
  {
    id: 'foundry',
    name: 'Foundry Exchange',
    address: '301 Mill Ave, Old Town',
    price: 1760000,
    type: 'Retail',
    sqft: 4300,
    floors: 4,
    year: 1998,
    beds: 0,
    occupancy: 76,
    yieldPct: 8.3,
    status: 'For Rent',
    accent: '#f72585',
    lot: [-3, 1],
    rent: [18, 19, 18, 20, 21, 21, 22, 23],
  },
  {
    id: 'vertex',
    name: 'Vertex Business Park',
    address: '9 Innovation Dr, Eastgate',
    price: 6400000,
    type: 'Industrial',
    sqft: 24800,
    floors: 6,
    year: 2016,
    beds: 0,
    occupancy: 99,
    yieldPct: 6.8,
    status: 'For Sale',
    accent: '#f9c74f',
    lot: [3, 3],
    rent: [61, 62, 64, 64, 66, 68, 69, 71],
  },
  {
    id: 'palm',
    name: 'Palm Court Villas',
    address: '27 Sunset Blvd, Coastal',
    price: 2980000,
    type: 'Residential',
    sqft: 7700,
    floors: 3,
    year: 2020,
    beds: 12,
    occupancy: 92,
    yieldPct: 5.9,
    status: 'For Sale',
    accent: '#43aa8b',
    lot: [1, -3],
    rent: [29, 30, 31, 31, 33, 34, 35, 36],
  },
];

// Portfolio value, last 12 months (millions)
export const PORTFOLIO_TREND = [15.2, 15.9, 16.4, 17.1, 16.8, 18.2, 19.0, 19.9, 20.6, 21.8, 22.9, 24.8];

export const fmtMoney = (n, compact = false) => {
  if (compact) {
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(n % 1e6 === 0 ? 0 : 1) + 'M';
    if (n >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
  }
  return '$' + n.toLocaleString('en-US');
};

export const kpis = (listings) => {
  const total = listings.reduce((s, l) => s + l.price, 0);
  const occ = listings.reduce((s, l) => s + l.occupancy, 0) / listings.length;
  const yld = listings.reduce((s, l) => s + l.yieldPct, 0) / listings.length;
  return { total, occ, yld, count: listings.length };
};
