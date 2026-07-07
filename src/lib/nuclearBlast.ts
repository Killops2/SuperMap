/**
 * Nuclear Blast Radius Calculator
 * Based on simplified Glasstone & Dolan nuclear effects formulas
 */

export interface NuclearWeapon {
  id: string;
  name: string;
  nameUk: string;
  yield: number; // kilotons (kt)
  country?: string;
}

export interface BlastZone {
  name: string;
  nameUk: string;
  radius: number; // meters
  color: string;
  description: string;
  descriptionUk: string;
}

// Common nuclear weapons database
export const NUCLEAR_WEAPONS: NuclearWeapon[] = [
  // Tactical
  { id: 'w54', name: 'W54 Davy Crockett', nameUk: 'W54 Davy Crockett', yield: 0.02, country: 'USA' },
  { id: 'b61_mod3', name: 'B61 Mod 3 (min)', nameUk: 'B61 Mod 3 (мін)', yield: 0.3, country: 'USA' },
  { id: 'tactical_1kt', name: 'Tactical 1kt', nameUk: 'Тактична 1 кт', yield: 1 },
  { id: 'tactical_5kt', name: 'Tactical 5kt', nameUk: 'Тактична 5 кт', yield: 5 },
  { id: 'tactical_10kt', name: 'Tactical 10kt', nameUk: 'Тактична 10 кт', yield: 10 },
  
  // Historical
  { id: 'little_boy', name: 'Little Boy (Hiroshima)', nameUk: 'Little Boy (Хіросіма)', yield: 15, country: 'USA' },
  { id: 'fat_man', name: 'Fat Man (Nagasaki)', nameUk: 'Fat Man (Нагасакі)', yield: 21, country: 'USA' },
  
  // Strategic
  { id: 'w76', name: 'W76 (Trident)', nameUk: 'W76 (Trident)', yield: 100, country: 'USA' },
  { id: 'w87', name: 'W87 (Minuteman III)', nameUk: 'W87 (Minuteman III)', yield: 300, country: 'USA' },
  { id: 'w88', name: 'W88 (Trident II)', nameUk: 'W88 (Trident II)', yield: 475, country: 'USA' },
  { id: 'b83', name: 'B83 (max)', nameUk: 'B83 (макс)', yield: 1200, country: 'USA' },
  
  // Russian
  { id: 'rs28_sarmat', name: 'RS-28 Sarmat warhead', nameUk: 'РС-28 Сармат (боєголовка)', yield: 750, country: 'Russia' },
  { id: 'topol_m', name: 'Topol-M warhead', nameUk: 'Тополь-М (боєголовка)', yield: 550, country: 'Russia' },
  { id: 'iskander', name: 'Iskander (nuclear)', nameUk: 'Іскандер (ядерний)', yield: 50, country: 'Russia' },
  
  // Largest
  { id: 'tsar_bomba', name: 'Tsar Bomba', nameUk: 'Цар-бомба', yield: 50000, country: 'USSR' },
  
  // Custom
  { id: 'custom', name: 'Custom yield', nameUk: 'Власна потужність', yield: 0 },
];

/**
 * Calculate blast radii for different effect zones
 * Using simplified scaling law: R = R_ref * (Y / Y_ref)^(1/3)
 * Reference: 1 kt yield
 */
export function calculateBlastRadii(yieldKt: number): BlastZone[] {
  if (yieldKt <= 0) return [];
  
  // Scaling factor (cube root scaling law)
  const scale = Math.pow(yieldKt, 1/3);
  
  // Reference radii for 1 kt (in meters)
  // Based on Glasstone & Dolan "Effects of Nuclear Weapons"
  const zones: BlastZone[] = [
    {
      name: 'Fireball',
      nameUk: 'Вогняна куля',
      radius: Math.round(70 * scale), // ~70m for 1kt
      color: '#ffffff',
      description: 'Vaporization, temperatures >10 million °C',
      descriptionUk: 'Випаровування, температура >10 млн °C'
    },
    {
      name: 'Heavy blast damage',
      nameUk: 'Важкі руйнування',
      radius: Math.round(340 * scale), // ~340m for 1kt, 20+ psi
      color: '#8b0000',
      description: 'Complete destruction, 20+ psi overpressure',
      descriptionUk: 'Повне знищення, надлишковий тиск 20+ psi'
    },
    {
      name: 'Moderate blast damage',
      nameUk: 'Середні руйнування',
      radius: Math.round(680 * scale), // ~680m for 1kt, 5-20 psi
      color: '#ff4500',
      description: 'Most buildings destroyed, 5-20 psi',
      descriptionUk: 'Більшість будівель зруйновано, 5-20 psi'
    },
    {
      name: 'Light blast damage',
      nameUk: 'Легкі руйнування',
      radius: Math.round(1400 * scale), // ~1.4km for 1kt, 1-5 psi
      color: '#ffa500',
      description: 'Windows shattered, light damage, 1-5 psi',
      descriptionUk: 'Вікна розбиті, легкі пошкодження, 1-5 psi'
    },
    {
      name: 'Thermal radiation (3rd degree burns)',
      nameUk: 'Термічне випромінювання (опіки 3 ст.)',
      radius: Math.round(1900 * scale), // ~1.9km for 1kt
      color: '#ff6347',
      description: '3rd degree burns on exposed skin',
      descriptionUk: 'Опіки 3 ступеня на відкритій шкірі'
    },
    {
      name: 'Radiation (500 rem)',
      nameUk: 'Радіація (500 бер)',
      radius: Math.round(1200 * scale), // ~1.2km for 1kt
      color: '#9400d3',
      description: '500 rem dose, 50-90% mortality without treatment',
      descriptionUk: 'Доза 500 бер, 50-90% смертність без лікування'
    },
  ];
  
  return zones;
}

/**
 * Get the outermost (largest) blast radius
 */
export function getMaxBlastRadius(yieldKt: number): number {
  const zones = calculateBlastRadii(yieldKt);
  if (zones.length === 0) return 0;
  return Math.max(...zones.map(z => z.radius));
}

/**
 * Format yield for display
 */
export function formatYield(yieldKt: number): string {
  if (yieldKt >= 1000) {
    return `${(yieldKt / 1000).toFixed(1)} Mt`;
  }
  return `${yieldKt} kt`;
}

/**
 * Create GeoJSON circle polygon from center and radius
 */
export function createCirclePolygon(
  center: [number, number],
  radiusMeters: number,
  numPoints: number = 64
): [number, number][] {
  const coords: [number, number][] = [];
  
  // Earth's radius in meters
  const earthRadius = 6371000;
  
  // Convert radius from meters to radians
  const angularRadius = radiusMeters / earthRadius;
  
  const centerLat = center[1] * Math.PI / 180;
  const centerLng = center[0] * Math.PI / 180;
  
  for (let i = 0; i <= numPoints; i++) {
    const angle = (2 * Math.PI * i) / numPoints;
    
    const lat = Math.asin(
      Math.sin(centerLat) * Math.cos(angularRadius) +
      Math.cos(centerLat) * Math.sin(angularRadius) * Math.cos(angle)
    );
    
    const lng = centerLng + Math.atan2(
      Math.sin(angle) * Math.sin(angularRadius) * Math.cos(centerLat),
      Math.cos(angularRadius) - Math.sin(centerLat) * Math.sin(lat)
    );
    
    coords.push([lng * 180 / Math.PI, lat * 180 / Math.PI]);
  }
  
  return coords;
}
