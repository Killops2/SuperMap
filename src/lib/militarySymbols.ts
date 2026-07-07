import ms from 'milsymbol';

// Military symbol types based on NATO APP-6 / MIL-STD-2525
export interface MilitarySymbolConfig {
  id: string;
  label: string;
  sidc: string; // Symbol Identification Coding
  category: 'unit' | 'equipment' | 'installation' | 'activity';
}

// Common military unit symbols
export const MILITARY_SYMBOLS: MilitarySymbolConfig[] = [
  // Ground Units - Friendly (Blue)
  { id: 'infantry', label: 'Піхота', sidc: 'SFGPUCI----', category: 'unit' },
  { id: 'mechanized', label: 'Механізована', sidc: 'SFGPUCIM---', category: 'unit' },
  { id: 'armor', label: 'Танки', sidc: 'SFGPUCA----', category: 'unit' },
  { id: 'artillery', label: 'Артилерія', sidc: 'SFGPUCF----', category: 'unit' },
  { id: 'reconnaissance', label: 'Розвідка', sidc: 'SFGPUCR----', category: 'unit' },
  { id: 'engineer', label: 'Інженери', sidc: 'SFGPUCE----', category: 'unit' },
  { id: 'airdefense', label: 'ППО', sidc: 'SFGPUCD----', category: 'unit' },
  { id: 'aviation', label: 'Авіація', sidc: 'SFGPUCV----', category: 'unit' },
  { id: 'special_forces', label: 'Спецназ', sidc: 'SFGPUCSF---', category: 'unit' },
  { id: 'medical', label: 'Медичний', sidc: 'SFGPUSM----', category: 'unit' },
  { id: 'supply', label: 'Постачання', sidc: 'SFGPUSS----', category: 'unit' },
  { id: 'hq', label: 'Штаб', sidc: 'SFGPUH-----', category: 'unit' },
  
  // Hostile Units (Red)
  { id: 'infantry_hostile', label: 'Ворожа піхота', sidc: 'SHGPUCI----', category: 'unit' },
  { id: 'armor_hostile', label: 'Ворожі танки', sidc: 'SHGPUCA----', category: 'unit' },
  { id: 'artillery_hostile', label: 'Ворожа артилерія', sidc: 'SHGPUCF----', category: 'unit' },
  { id: 'airdefense_hostile', label: 'Вороже ППО', sidc: 'SHGPUCD----', category: 'unit' },
  { id: 'hq_hostile', label: 'Ворожий штаб', sidc: 'SHGPUH-----', category: 'unit' },
  
  // Equipment
  { id: 'tank', label: 'Танк', sidc: 'SFGPEVA---H', category: 'equipment' },
  { id: 'apc', label: 'БТР', sidc: 'SFGPEVAA--H', category: 'equipment' },
  { id: 'ifv', label: 'БМП', sidc: 'SFGPEVAI--H', category: 'equipment' },
  { id: 'mlrs', label: 'РСЗВ', sidc: 'SFGPEWRML-H', category: 'equipment' },
  { id: 'helicopter', label: 'Гелікоптер', sidc: 'SFAPMH----H', category: 'equipment' },
  { id: 'drone', label: 'Дрон/БПЛА', sidc: 'SFAPMFQ---H', category: 'equipment' },
  
  // Installations
  { id: 'command_post', label: 'Командний пункт', sidc: 'SFGPIB----H', category: 'installation' },
  { id: 'observation', label: 'Спостережний пункт', sidc: 'SFGPIPO---H', category: 'installation' },
  { id: 'supply_depot', label: 'Склад', sidc: 'SFGPIS----H', category: 'installation' },
  { id: 'checkpoint', label: 'Блокпост', sidc: 'SFGPICT---H', category: 'installation' },
  
  // Activities/Events
  { id: 'explosion', label: 'Вибух', sidc: 'OHOPE-----H', category: 'activity' },
  { id: 'fire', label: 'Пожежа', sidc: 'OHOPF-----H', category: 'activity' },
];

// Cache for generated symbols
const symbolCache = new Map<string, string>();

/**
 * Generate a military symbol SVG
 * @param sidc Symbol Identification Coding
 * @param options Additional options
 * @returns SVG string or data URL
 */
export function generateMilitarySymbol(
  sidc: string,
  options: {
    size?: number;
    fillColor?: string;
    strokeColor?: string;
    asDataUrl?: boolean;
  } = {}
): string {
  const { size = 50, fillColor, strokeColor, asDataUrl = true } = options;
  
  const cacheKey = `${sidc}-${size}-${fillColor}-${strokeColor}`;
  if (symbolCache.has(cacheKey)) {
    return symbolCache.get(cacheKey)!;
  }
  
  try {
    const symbolOptions: any = {
      size,
    };
    
    if (fillColor) {
      symbolOptions.fillColor = fillColor;
    }
    if (strokeColor) {
      symbolOptions.strokeColor = strokeColor;
    }
    
    const symbol = new ms.Symbol(sidc, symbolOptions);
    const result = asDataUrl ? symbol.toDataURL() : symbol.asSVG();
    
    symbolCache.set(cacheKey, result);
    return result;
  } catch (e) {
    console.error('Failed to generate military symbol:', sidc, e);
    return '';
  }
}

/**
 * Get symbol by ID
 */
export function getSymbolById(id: string): MilitarySymbolConfig | undefined {
  return MILITARY_SYMBOLS.find(s => s.id === id);
}

/**
 * Get symbols by category
 */
export function getSymbolsByCategory(category: MilitarySymbolConfig['category']): MilitarySymbolConfig[] {
  return MILITARY_SYMBOLS.filter(s => s.category === category);
}

/**
 * Generate arrow/attack symbol for strategic lines
 */
export function generateTacticalArrow(
  type: 'attack' | 'main_attack' | 'support' | 'retreat',
  color: string = '#dc2626',
  size: number = 40
): string {
  // Use SIDC for tactical graphics
  const sidcMap: Record<string, string> = {
    attack: 'GFGPGLF----',      // Attack arrow
    main_attack: 'GFGPGLMA---',  // Main attack
    support: 'GFGPGLS----',      // Supporting attack
    retreat: 'GFGPGLW----',      // Withdrawal
  };
  
  const sidc = sidcMap[type] || sidcMap.attack;
  return generateMilitarySymbol(sidc, { size, fillColor: color, asDataUrl: true });
}

/**
 * Load all military symbols as images into the map
 */
export async function loadMilitarySymbolsToMap(map: maplibregl.Map): Promise<void> {
  for (const symbol of MILITARY_SYMBOLS) {
    const imageId = `military-${symbol.id}`;
    
    if (map.hasImage(imageId)) continue;
    
    try {
      const dataUrl = generateMilitarySymbol(symbol.sidc, { size: 50 });
      if (!dataUrl) continue;
      
      const img = new Image();
      img.src = dataUrl;
      
      await new Promise<void>((resolve, reject) => {
        img.onload = () => {
          if (!map.hasImage(imageId)) {
            map.addImage(imageId, img);
          }
          resolve();
        };
        img.onerror = reject;
      });
    } catch (e) {
      console.warn(`Failed to load military symbol: ${symbol.id}`, e);
    }
  }
}

// Export for type declarations
declare global {
  interface Window {
    ms: typeof ms;
  }
}
