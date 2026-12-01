import { TaskCategory, University } from '../types';

export interface LahoreArea {
  id: string;
  name: string;
  zone: string;
  lat: number;
  lng: number;
}

export const LAHORE_AREAS: LahoreArea[] = [
  { id: 'gulberg', name: 'Gulberg III', zone: 'Central Lahore', lat: 31.5102, lng: 74.3441 },
  { id: 'model-town', name: 'Model Town', zone: 'Central Lahore', lat: 31.4836, lng: 74.3239 },
  { id: 'garden-town', name: 'Garden Town', zone: 'Central Lahore', lat: 31.5008, lng: 74.3247 },
  { id: 'walton', name: 'Walton Road', zone: 'South-Central', lat: 31.4735, lng: 74.3617 },
  { id: 'wapda-town', name: 'Wapda Town', zone: 'South Lahore', lat: 31.4317, lng: 74.2644 },
  { id: 'johar-town', name: 'Johar Town', zone: 'South Lahore', lat: 31.4697, lng: 74.2728 },
  { id: 'dha-5', name: 'DHA Phase 5', zone: 'East Lahore', lat: 31.4622, lng: 74.4094 },
  { id: 'dha-6', name: 'DHA Phase 6', zone: 'East Lahore', lat: 31.4754, lng: 74.4557 },
  { id: 'cantt', name: 'Lahore Cantt', zone: 'East Lahore', lat: 31.5451, lng: 74.3765 },
  { id: 'bahria-town', name: 'Bahria Town', zone: 'South-West Lahore', lat: 31.3663, lng: 74.1823 },
  { id: 'iqbal-town', name: 'Allama Iqbal Town', zone: 'West Lahore', lat: 31.5125, lng: 74.2845 },
  { id: 'shadman', name: 'Shadman / Jail Road', zone: 'Central North', lat: 31.5419, lng: 74.3315 },
  { id: 'township', name: 'Township', zone: 'South Lahore', lat: 31.4481, lng: 74.3036 },
  { id: 'cavalry', name: 'Cavalry Ground', zone: 'East-Central', lat: 31.5002, lng: 74.3679 },
];

export const CANONICAL_UNIVERSITIES: Omit<University, 'createdAt'>[] = [
  {
    id: 'pu-lahore',
    name: 'University of the Punjab (Quaid-e-Azam Campus)',
    shortName: 'PU New Campus',
    domain: 'pu.edu.pk',
    campusArea: 'Canal Bank / New Campus',
    lat: 31.4998,
    lng: 74.3016,
    radiusKm: 2.8,
    departments: [
      'Department of Islamic Studies',
      'Institute of Business Administration (IBA)',
      'PUCIT (Computer Science)',
      'Institute of Administrative Sciences',
      'Mass Communication',
      'Main Central Library',
    ],
    gates: ['Gate 1 (Canal Bank)', 'Gate 2 (Jhelum Block)', 'Gate 4 (Hostel Road)', 'Barkat Market Side'],
    active: true,
  },
  {
    id: 'lums-lahore',
    name: 'Lahore University of Management Sciences',
    shortName: 'LUMS',
    domain: 'lums.edu.pk',
    campusArea: 'DHA Phase 4 / Sector U',
    lat: 31.4702,
    lng: 74.4095,
    radiusKm: 1.5,
    departments: [
      'Suleman Dawood School of Business',
      'Syed Babar Ali School of Science & Engineering',
      'Mushtaq Ahmad Gurmani School (MGSHSS)',
      'Shaikh Ahmad Hassan School of Law',
      'Gad & Birgit Rausing Library',
      'PDC / Pepsi Dining Centre',
    ],
    gates: ['In-Gate (Main Entrance)', 'Out-Gate (K-Block)', 'Hostel Side Gate'],
    active: true,
  },
  {
    id: 'uet-lahore',
    name: 'University of Engineering & Technology',
    shortName: 'UET Lahore',
    domain: 'uet.edu.pk',
    campusArea: 'GT Road / Baghbanpura',
    lat: 31.5799,
    lng: 74.3558,
    radiusKm: 2.0,
    departments: [
      'Electrical Engineering',
      'Computer Science & Engineering',
      'Mechanical Engineering',
      'Civil Engineering',
      'Architecture & Design',
      'National Library of Engineering',
    ],
    gates: ['Main GT Road Gate', 'Gate 3 (Hostels)', 'Orange Line Station Gate'],
    active: true,
  },
  {
    id: 'fast-lahore',
    name: 'FAST NUCES Lahore Campus',
    shortName: 'FAST-NUCES',
    domain: 'nu.edu.pk',
    campusArea: 'Faisal Town / Block B',
    lat: 31.4815,
    lng: 74.303,
    radiusKm: 1.2,
    departments: [
      'School of Computing',
      'Department of Data Science',
      'Electrical Engineering',
      'FAST School of Management',
      'Main Cafeteria & Auditorium',
    ],
    gates: ['Main Faisal Town Gate', 'Parking Gate 2'],
    active: true,
  },
  {
    id: 'comsats-lahore',
    name: 'COMSATS University Islamabad (Lahore Campus)',
    shortName: 'COMSATS',
    domain: 'cuilahore.edu.pk',
    campusArea: 'Defence Road / Raiwind',
    lat: 31.4014,
    lng: 74.2111,
    radiusKm: 2.0,
    departments: [
      'Computer Science',
      'Software Engineering',
      'Management Sciences',
      'Architecture & Design',
      'Junaid Zaidi Library',
    ],
    gates: ['Main Defence Road Gate', 'Student Gate 2'],
    active: true,
  },
  {
    id: 'umt-lahore',
    name: 'University of Management & Technology',
    shortName: 'UMT',
    domain: 'umt.edu.pk',
    campusArea: 'Johar Town C-II',
    lat: 31.4513,
    lng: 74.2932,
    radiusKm: 1.5,
    departments: [
      'Dr Hasan Murad School of Management',
      'School of Systems & Technology',
      'School of Media & Communication',
      'UMT Greens & Cafeteria',
    ],
    gates: ['Main Gate (C-II)', 'Rear Parking Gate'],
    active: true,
  },
  {
    id: 'kinnaird-lahore',
    name: 'Kinnaird College for Women',
    shortName: 'Kinnaird',
    domain: 'kinnaird.edu.pk',
    campusArea: 'Jail Road / Shadman',
    lat: 31.5409,
    lng: 74.3435,
    radiusKm: 1.0,
    departments: [
      'Computer Science',
      'English Literature',
      'Business Administration',
      'Environmental Sciences',
      'Main Auditorium & Lawns',
    ],
    gates: ['Jail Road Main Gate', 'Empress Road Side Gate'],
    active: true,
  },
  {
    id: 'bnu-lahore',
    name: 'Beaconhouse National University',
    shortName: 'BNU',
    domain: 'bnu.edu.pk',
    campusArea: 'Tarogil / Raiwind Road',
    lat: 31.3635,
    lng: 74.2194,
    radiusKm: 2.0,
    departments: [
      'Mariam Dawood School of Visual Arts (SVAD)',
      'School of Computer & IT',
      'Seeta Majeed School of Liberal Arts',
      'Main Cafeteria & Studios',
    ],
    gates: ['Main Tarogil Gate', 'Studio Block Entrance'],
    active: true,
  },
];

export const SUBCATEGORIES_BY_CATEGORY: Record<TaskCategory, string[]> = {
  citywide: [
    'Grocery Shopping & Delivery',
    'Food Pickup & Delivery',
    'Parcel & Document Collection',
    'Medicine & Pharmacy Pickup',
    'Shopping Assistance',
    'Home Errands & Queue Help',
    'Electrician / Plumber Assistance',
    'Other Everyday Errand',
  ],
  university: [
    'Parcel Pickup from Gate',
    'Department Document Delivery',
    'Cafeteria Food Pickup',
    'Stationery & Printouts',
    'Library Book Collection',
    'Assignment / Lab Sheet Drop-off',
    'Other Campus Errand',
  ],
  overseas: [
    'Doctor Appointment Escort',
    'Hospital Visit Assistance',
    'Grocery & Medicine Delivery',
    'Welfare Check-In Visit',
    'Companionship Time',
    'Everyday Household Errands',
    'Utility Bill / Bank Escort',
  ],
};

export function calculateHaversineKm(
  lat1?: number,
  lng1?: number,
  lat2?: number,
  lng2?: number
): number {
  if (
    typeof lat1 !== 'number' ||
    typeof lng1 !== 'number' ||
    typeof lat2 !== 'number' ||
    typeof lng2 !== 'number'
  ) {
    return 0;
  }
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function formatPkr(amount: number): string {
  return `PKR ${Math.round(amount).toLocaleString('en-PK')}`;
}

export const CATEGORY_VISUALS: Record<
  TaskCategory,
  {
    label: string;
    labelUr: string;
    subtitle: string;
    subtitleUr: string;
    image: string;
    fallbackBg: string;
  }
> = {
  citywide: {
    label: 'Citywide — Lahore',
    labelUr: 'شہر بھر — لاہور',
    subtitle: 'Get everyday tasks done anywhere in Lahore.',
    subtitleUr: 'لاہور میں کہیں بھی روزمرہ کے کام کروائیں۔',
    image: '/src/assets/images/category_citywide_lahore_1796119979633.jpg',
    fallbackBg: 'from-[#0B5D4B] to-[#134E4A]',
  },
  university: {
    label: 'University — Campus',
    labelUr: 'یونیورسٹی — کیمپس',
    subtitle: 'Make campus life easier, one task at a time.',
    subtitleUr: 'کیمپس کی زندگی کو آسان بنائیں، ایک کام ایک وقت میں۔',
    image: '/src/assets/images/category_university_campus_1796119979669.jpg',
    fallbackBg: 'from-[#0F4C81] to-[#1E3A5F]',
  },
  overseas: {
    label: 'Overseas — Family Care',
    labelUr: 'اوورسیز — فیملی کیئر',
    subtitle: 'Care and assistance for your loved ones in Lahore.',
    subtitleUr: 'لاہور میں اپنے پیاروں کی دیکھ بھال اور مدد۔',
    image: '/src/assets/images/category_overseas_family_1796119980996.jpg',
    fallbackBg: 'from-[#9A5B13] to-[#78350F]',
  },
};

export const HERO_COMMUNITY_IMAGE = '/src/assets/images/hero_lahore_community_1796119979031.jpg';
