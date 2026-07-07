import type { ElectronAPI } from '../../electron/preload';

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}

export type MarkerIcon = 
  | 'pin' | 'flag' | 'star' | 'circle' | 'square' | 'triangle'
  | 'target' | 'crosshair' | 'warning'
  | 'helicopter' | 'plane'
  | 'base' | 'hospital' | 'fuel' | 'radar'
  | 'explosion' | 'fire' | 'skull'
  | 'arrow_marker' | 'arrow_up' | 'arrow_down' | 'arrow_left' | 'arrow_right'
  | 'infantry' | 'mechanized' | 'armor' | 'artillery' | 'reconnaissance'
  | 'engineer' | 'airdefense' | 'aviation' | 'special_forces' | 'medical' | 'supply' | 'hq'
  | 'infantry_hostile' | 'armor_hostile' | 'artillery_hostile' | 'airdefense_hostile' | 'hq_hostile'
  | 'tank' | 'apc' | 'ifv' | 'mlrs' | 'drone'
  | 'command_post' | 'observation' | 'supply_depot' | 'checkpoint';

export const MARKER_ICONS: { id: MarkerIcon; label: string; emoji: string; category?: string }[] = [
  { id: 'arrow_marker', label: '➤ Стрілка', emoji: '➤', category: 'arrow' },
  { id: 'arrow_up', label: '↑ Вгору', emoji: '⬆️', category: 'arrow' },
  { id: 'arrow_down', label: '↓ Вниз', emoji: '⬇️', category: 'arrow' },
  { id: 'arrow_left', label: '← Вліво', emoji: '⬅️', category: 'arrow' },
  { id: 'arrow_right', label: '→ Вправо', emoji: '➡️', category: 'arrow' },
  
  { id: 'pin', label: 'Маркер', emoji: '📍', category: 'basic' },
  { id: 'flag', label: 'Прапор', emoji: '🚩', category: 'basic' },
  { id: 'star', label: 'Зірка', emoji: '⭐', category: 'basic' },
  { id: 'target', label: 'Ціль', emoji: '🎯', category: 'basic' },
  { id: 'warning', label: 'Попередження', emoji: '⚠️', category: 'basic' },
  
  { id: 'infantry', label: '🔵 Піхота', emoji: '🟦', category: 'friendly' },
  { id: 'mechanized', label: '🔵 Механізована', emoji: '🟦', category: 'friendly' },
  { id: 'armor', label: '🔵 Танки', emoji: '🟦', category: 'friendly' },
  { id: 'artillery', label: '🔵 Артилерія', emoji: '🟦', category: 'friendly' },
  { id: 'reconnaissance', label: '🔵 Розвідка', emoji: '🟦', category: 'friendly' },
  { id: 'engineer', label: '🔵 Інженери', emoji: '🟦', category: 'friendly' },
  { id: 'airdefense', label: '🔵 ППО', emoji: '🟦', category: 'friendly' },
  { id: 'aviation', label: '🔵 Авіація', emoji: '🟦', category: 'friendly' },
  { id: 'special_forces', label: '🔵 Спецназ', emoji: '🟦', category: 'friendly' },
  { id: 'medical', label: '🔵 Медичний', emoji: '🟦', category: 'friendly' },
  { id: 'supply', label: '🔵 Постачання', emoji: '🟦', category: 'friendly' },
  { id: 'hq', label: '🔵 Штаб', emoji: '🟦', category: 'friendly' },
  
  { id: 'infantry_hostile', label: '🔴 Ворожа піхота', emoji: '🟥', category: 'hostile' },
  { id: 'armor_hostile', label: '🔴 Ворожі танки', emoji: '🟥', category: 'hostile' },
  { id: 'artillery_hostile', label: '🔴 Ворожа артилерія', emoji: '🟥', category: 'hostile' },
  { id: 'airdefense_hostile', label: '🔴 Вороже ППО', emoji: '🟥', category: 'hostile' },
  { id: 'hq_hostile', label: '🔴 Ворожий штаб', emoji: '🟥', category: 'hostile' },
  
  { id: 'tank', label: 'Танк', emoji: '🛡️', category: 'equipment' },
  { id: 'apc', label: 'БТР', emoji: '🚐', category: 'equipment' },
  { id: 'ifv', label: 'БМП', emoji: '🚙', category: 'equipment' },
  { id: 'mlrs', label: 'РСЗВ', emoji: '🚀', category: 'equipment' },
  { id: 'helicopter', label: 'Гелікоптер', emoji: '🚁', category: 'equipment' },
  { id: 'plane', label: 'Літак', emoji: '✈️', category: 'equipment' },
  { id: 'drone', label: 'Дрон/БПЛА', emoji: '🛸', category: 'equipment' },
  
  { id: 'command_post', label: 'Командний пункт', emoji: '🏛️', category: 'installation' },
  { id: 'observation', label: 'Спостережний пункт', emoji: '👁️', category: 'installation' },
  { id: 'supply_depot', label: 'Склад', emoji: '📦', category: 'installation' },
  { id: 'checkpoint', label: 'Блокпост', emoji: '🚧', category: 'installation' },
  { id: 'base', label: 'База', emoji: '🏰', category: 'installation' },
  { id: 'hospital', label: 'Госпіталь', emoji: '🏥', category: 'installation' },
  { id: 'fuel', label: 'Паливо', emoji: '⛽', category: 'installation' },
  { id: 'radar', label: 'Радар', emoji: '📡', category: 'installation' },
  
  { id: 'explosion', label: 'Вибух', emoji: '💥', category: 'event' },
  { id: 'fire', label: 'Пожежа', emoji: '🔥', category: 'event' },
  { id: 'skull', label: 'Небезпека', emoji: '💀', category: 'event' },
];

export interface DrawingFeature {
  id: string;
  type: 'Feature';
  geometry: GeoJSON.Geometry;
  properties: {
    drawingType: 'occupation' | 'frontline' | 'buffer' | 'marker' | 'note' | 'freehand' | 'fill' | 'arrow' | 'attack' | 'defense' | 'retreat' | 'support' | 'encirclement' | 'bombardment' | 'attack_arrow' | 'retreat_arrow' | 'nuclear_zone' | 'circle_zone';
    faction: string;
    color: string;
    strokeColor?: string;
    opacity: number;
    strokeWidth: number;
    dash?: number[];
    note?: string;
    label?: string;
    markerIcon?: MarkerIcon;
    markerSize?: number;
    locked: boolean;
    tags: string[];
    createdAt: string;
    updatedAt: string;
    linkedFrontlines?: string[];
    controlPoints?: [number, number][];
    tipLng?: number;
    tipLat?: number;
    heading?: number;
    splineType?: 'catmull-rom' | 'bezier';
    tension?: number;
    nuclearYield?: number;
    nuclearWeaponId?: string;
    centerLng?: number;
    centerLat?: number;
    radiusMeters?: number;
    radiusKm?: string;
    blastGroupId?: string;
    zoneType?: string;
    zIndex?: number;
    strokeStyle?: 'solid' | 'dashed' | 'dotted' | 'none';
    isCircleZone?: boolean;
    
    sectorEnabled?: boolean;
    sectorStartAngle?: number;
    sectorEndAngle?: number;
    
    countryFilterMode?: 'include' | 'exclude';
    countryFilterCodes?: string[];
    
    isSectorized?: boolean;
    sectors?: Array<{
      id: string;
      countryCode: string;
      countryName: string;
      enabled: boolean;
      geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
    }>;
    
    subtractions?: Array<{
      id: string;
      geometry: GeoJSON.Polygon;
      timestamp: string;
    }>;
  };
}

export interface EventRecord {
  id: string;
  entityId: string;
  action: 'create' | 'update' | 'delete';
  payload: unknown;
  timestamp: string;
}

export interface Faction {
  id: string;
  name: string;
  color: string;
  description?: string;
}

export const DEFAULT_FACTIONS: Faction[] = [
  { id: 'red', name: 'Червоні сили', color: '#ef4444' },
  { id: 'blue', name: 'Сині сили', color: '#3b82f6' },
  { id: 'green', name: 'Зелені сили', color: '#22c55e' },
  { id: 'yellow', name: 'Жовті сили', color: '#eab308' },
  { id: 'purple', name: 'Фіолетові сили', color: '#a855f7' },
  { id: 'neutral', name: 'Нейтральні', color: '#6b7280' },
];

export const DRAWING_TYPE_CONFIG = {
  occupation: {
    label: 'Зона окупації',
    icon: 'MapPin',
    defaultColor: '#ef4444',
    defaultOpacity: 0.4,
    defaultStrokeWidth: 2,
  },
  frontline: {
    label: 'Лінія фронту',
    icon: 'Minus',
    defaultColor: '#dc2626',
    defaultOpacity: 1,
    defaultStrokeWidth: 5,
  },
  buffer: {
    label: 'Буферна зона',
    icon: 'Circle',
    defaultColor: '#f97316',
    defaultOpacity: 0.3,
    defaultStrokeWidth: 2,
  },
  marker: {
    label: 'Маркер',
    icon: 'MapPin',
    defaultColor: '#ef4444',
    defaultOpacity: 1,
    defaultStrokeWidth: 2,
  },
  note: {
    label: 'Нотатка',
    icon: 'StickyNote',
    defaultColor: '#eab308',
    defaultOpacity: 0.8,
    defaultStrokeWidth: 1,
  },
  freehand: {
    label: 'Вільне малювання',
    icon: 'Pencil',
    defaultColor: '#ef4444',
    defaultOpacity: 0.5,
    defaultStrokeWidth: 5,
  },
  fill: {
    label: 'Заливка',
    icon: 'PaintBucket',
    defaultColor: '#ef4444',
    defaultOpacity: 0.6,
    defaultStrokeWidth: 1,
  },
  arrow: {
    label: 'Стрілка напрямку',
    icon: 'MoveRight',
    defaultColor: '#ef4444',
    defaultOpacity: 1,
    defaultStrokeWidth: 6,
  },
  attack: {
    label: 'Напад/Атака',
    icon: 'Swords',
    defaultColor: '#dc2626',
    defaultOpacity: 1,
    defaultStrokeWidth: 7,
  },
  defense: {
    label: 'Оборона',
    icon: 'Shield',
    defaultColor: '#ef4444',
    defaultOpacity: 1,
    defaultStrokeWidth: 5,
  },
  retreat: {
    label: 'Відступ',
    icon: 'MoveLeft',
    defaultColor: '#f97316',
    defaultOpacity: 1,
    defaultStrokeWidth: 4,
  },
  support: {
    label: 'Підтримка/Постачання',
    icon: 'Truck',
    defaultColor: '#ef4444',
    defaultOpacity: 1,
    defaultStrokeWidth: 5,
  },
  encirclement: {
    label: 'Оточення',
    icon: 'Circle',
    defaultColor: '#a855f7',
    defaultOpacity: 0.8,
    defaultStrokeWidth: 5,
  },
  bombardment: {
    label: 'Бомбардування',
    icon: 'Bomb',
    defaultColor: '#ff0000',
    defaultOpacity: 1,
    defaultStrokeWidth: 6,
    dash: [10, 5],
  },
  attack_arrow: {
    label: 'Стрілка атаки →',
    icon: 'ArrowBigRight',
    defaultColor: '#dc2626',
    defaultOpacity: 1,
    defaultStrokeWidth: 8,
  },
  retreat_arrow: {
    label: 'Стрілка відступу ←',
    icon: 'MoveLeft',
    defaultColor: '#3b82f6',
    defaultOpacity: 1,
    defaultStrokeWidth: 8,
  },
  nuclear_zone: {
    label: 'Ядерний удар ☢️',
    icon: 'Radiation',
    defaultColor: '#ff4500',
    defaultOpacity: 0.4,
    defaultStrokeWidth: 2,
  },
  circle_zone: {
    label: 'Кругова зона ◎',
    icon: 'CircleDot',
    defaultColor: '#ef4444',
    defaultOpacity: 0.5,
    defaultStrokeWidth: 2,
  },
} as const;

export type DrawingType = keyof typeof DRAWING_TYPE_CONFIG;
