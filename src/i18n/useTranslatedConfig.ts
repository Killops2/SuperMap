import { useMemo } from 'react';
import { useI18n } from './index';
import type { DrawingFeature, MarkerIcon } from '../types';

export function useTranslatedConfig() {
  const { t, language } = useI18n();

  const drawingTypeLabels = useMemo(() => ({
    occupation: t.drawingTypes.occupation,
    frontline: t.drawingTypes.frontline,
    buffer: t.drawingTypes.buffer,
    marker: t.drawingTypes.marker,
    note: t.drawingTypes.note,
    freehand: t.drawingTypes.freehand,
    fill: t.drawingTypes.fill,
    arrow: t.drawingTypes.arrow,
    attack: t.drawingTypes.attack,
    defense: t.drawingTypes.defense,
    retreat: t.drawingTypes.retreat,
    support: t.drawingTypes.support,
    encirclement: t.drawingTypes.encirclement,
    bombardment: t.drawingTypes.bombardment,
    attack_arrow: t.drawingTypes.attack_arrow,
    retreat_arrow: t.drawingTypes.retreat_arrow,
    nuclear_zone: t.drawingTypes.nuclear_zone,
    circle_zone: t.drawingTypes.circle_zone,
  }), [language, t]);

  const factionLabels = useMemo(() => ({
    red: t.factions.red,
    blue: t.factions.blue,
    green: t.factions.green,
    yellow: t.factions.yellow,
    purple: t.factions.purple,
    neutral: t.factions.neutral,
  }), [language, t]);

  const factions = useMemo(() => [
    { id: 'red', name: t.factions.red, color: '#ef4444' },
    { id: 'blue', name: t.factions.blue, color: '#3b82f6' },
    { id: 'green', name: t.factions.green, color: '#22c55e' },
    { id: 'yellow', name: t.factions.yellow, color: '#eab308' },
    { id: 'purple', name: t.factions.purple, color: '#a855f7' },
    { id: 'neutral', name: t.factions.neutral, color: '#6b7280' },
  ], [language, t]);

  const drawingTypeConfig = useMemo(() => ({
    occupation: {
      label: t.drawingTypes.occupation,
      icon: 'MapPin',
      defaultColor: '#ef4444',
      defaultOpacity: 0.4,
      defaultStrokeWidth: 2,
    },
    frontline: {
      label: t.drawingTypes.frontline,
      icon: 'Minus',
      defaultColor: '#dc2626',
      defaultOpacity: 1,
      defaultStrokeWidth: 5,
    },
    buffer: {
      label: t.drawingTypes.buffer,
      icon: 'Circle',
      defaultColor: '#f97316',
      defaultOpacity: 0.3,
      defaultStrokeWidth: 2,
    },
    marker: {
      label: t.drawingTypes.marker,
      icon: 'MapPin',
      defaultColor: '#ef4444',
      defaultOpacity: 1,
      defaultStrokeWidth: 2,
    },
    note: {
      label: t.drawingTypes.note,
      icon: 'StickyNote',
      defaultColor: '#eab308',
      defaultOpacity: 0.8,
      defaultStrokeWidth: 1,
    },
    freehand: {
      label: t.drawingTypes.freehand,
      icon: 'Pencil',
      defaultColor: '#ef4444',
      defaultOpacity: 0.5,
      defaultStrokeWidth: 5,
    },
    fill: {
      label: t.drawingTypes.fill,
      icon: 'PaintBucket',
      defaultColor: '#ef4444',
      defaultOpacity: 0.6,
      defaultStrokeWidth: 1,
    },
    arrow: {
      label: t.drawingTypes.arrow,
      icon: 'MoveRight',
      defaultColor: '#ef4444',
      defaultOpacity: 1,
      defaultStrokeWidth: 6,
    },
    attack: {
      label: t.drawingTypes.attack,
      icon: 'Swords',
      defaultColor: '#dc2626',
      defaultOpacity: 1,
      defaultStrokeWidth: 7,
    },
    defense: {
      label: t.drawingTypes.defense,
      icon: 'Shield',
      defaultColor: '#ef4444',
      defaultOpacity: 1,
      defaultStrokeWidth: 5,
    },
    retreat: {
      label: t.drawingTypes.retreat,
      icon: 'MoveLeft',
      defaultColor: '#f97316',
      defaultOpacity: 1,
      defaultStrokeWidth: 4,
    },
    support: {
      label: t.drawingTypes.support,
      icon: 'Truck',
      defaultColor: '#ef4444',
      defaultOpacity: 1,
      defaultStrokeWidth: 5,
    },
    encirclement: {
      label: t.drawingTypes.encirclement,
      icon: 'Circle',
      defaultColor: '#a855f7',
      defaultOpacity: 0.8,
      defaultStrokeWidth: 5,
    },
    bombardment: {
      label: t.drawingTypes.bombardment,
      icon: 'Bomb',
      defaultColor: '#ff0000',
      defaultOpacity: 1,
      defaultStrokeWidth: 6,
      dash: [10, 5],
    },
    attack_arrow: {
      label: t.drawingTypes.attack_arrow,
      icon: 'ArrowBigRight',
      defaultColor: '#dc2626',
      defaultOpacity: 1,
      defaultStrokeWidth: 8,
    },
    retreat_arrow: {
      label: t.drawingTypes.retreat_arrow,
      icon: 'MoveLeft',
      defaultColor: '#3b82f6',
      defaultOpacity: 1,
      defaultStrokeWidth: 8,
    },
    nuclear_zone: {
      label: t.drawingTypes.nuclear_zone,
      icon: 'Radiation',
      defaultColor: '#ff4500',
      defaultOpacity: 0.4,
      defaultStrokeWidth: 2,
    },
    circle_zone: {
      label: t.drawingTypes.circle_zone,
      icon: 'CircleDot',
      defaultColor: '#ef4444',
      defaultOpacity: 0.5,
      defaultStrokeWidth: 2,
    },
  }), [language, t]);

  const markerIcons = useMemo(() => [
    { id: 'arrow_marker' as MarkerIcon, label: '➤ ' + (language === 'uk' ? 'Стрілка' : 'Arrow'), emoji: '➤', category: 'arrow' },
    { id: 'arrow_up' as MarkerIcon, label: '↑ ' + (language === 'uk' ? 'Вгору' : 'Up'), emoji: '⬆️', category: 'arrow' },
    { id: 'arrow_down' as MarkerIcon, label: '↓ ' + (language === 'uk' ? 'Вниз' : 'Down'), emoji: '⬇️', category: 'arrow' },
    { id: 'arrow_left' as MarkerIcon, label: '← ' + (language === 'uk' ? 'Вліво' : 'Left'), emoji: '⬅️', category: 'arrow' },
    { id: 'arrow_right' as MarkerIcon, label: '→ ' + (language === 'uk' ? 'Вправо' : 'Right'), emoji: '➡️', category: 'arrow' },
    
    { id: 'pin' as MarkerIcon, label: t.markers.pin, emoji: '📍', category: 'basic' },
    { id: 'flag' as MarkerIcon, label: t.markers.flag, emoji: '🚩', category: 'basic' },
    { id: 'star' as MarkerIcon, label: t.markers.star, emoji: '⭐', category: 'basic' },
    { id: 'target' as MarkerIcon, label: t.markers.target, emoji: '🎯', category: 'basic' },
    { id: 'warning' as MarkerIcon, label: t.markers.warning, emoji: '⚠️', category: 'basic' },
    
    { id: 'infantry' as MarkerIcon, label: '🔵 ' + t.markers.infantry, emoji: '🟦', category: 'friendly' },
    { id: 'mechanized' as MarkerIcon, label: '🔵 ' + t.markers.mechanized, emoji: '🟦', category: 'friendly' },
    { id: 'armor' as MarkerIcon, label: '🔵 ' + t.markers.armor, emoji: '🟦', category: 'friendly' },
    { id: 'artillery' as MarkerIcon, label: '🔵 ' + t.markers.artillery, emoji: '🟦', category: 'friendly' },
    { id: 'reconnaissance' as MarkerIcon, label: '🔵 ' + t.markers.reconnaissance, emoji: '🟦', category: 'friendly' },
    { id: 'engineer' as MarkerIcon, label: '🔵 ' + t.markers.engineer, emoji: '🟦', category: 'friendly' },
    { id: 'airdefense' as MarkerIcon, label: '🔵 ' + t.markers.airdefense, emoji: '🟦', category: 'friendly' },
    { id: 'aviation' as MarkerIcon, label: '🔵 ' + t.markers.aviation, emoji: '🟦', category: 'friendly' },
    { id: 'special_forces' as MarkerIcon, label: '🔵 ' + t.markers.special_forces, emoji: '🟦', category: 'friendly' },
    { id: 'medical' as MarkerIcon, label: '🔵 ' + t.markers.medical, emoji: '🟦', category: 'friendly' },
    { id: 'supply' as MarkerIcon, label: '🔵 ' + t.markers.supply, emoji: '🟦', category: 'friendly' },
    { id: 'hq' as MarkerIcon, label: '🔵 ' + t.markers.hq, emoji: '🟦', category: 'friendly' },
    
    { id: 'infantry_hostile' as MarkerIcon, label: '🔴 ' + t.markers.infantry, emoji: '🟥', category: 'hostile' },
    { id: 'armor_hostile' as MarkerIcon, label: '🔴 ' + t.markers.armor, emoji: '🟥', category: 'hostile' },
    { id: 'artillery_hostile' as MarkerIcon, label: '🔴 ' + t.markers.artillery, emoji: '🟥', category: 'hostile' },
    { id: 'airdefense_hostile' as MarkerIcon, label: '🔴 ' + t.markers.airdefense, emoji: '🟥', category: 'hostile' },
    { id: 'hq_hostile' as MarkerIcon, label: '🔴 ' + t.markers.hq, emoji: '🟥', category: 'hostile' },
    
    { id: 'tank' as MarkerIcon, label: t.markers.tank, emoji: '🛡️', category: 'equipment' },
    { id: 'apc' as MarkerIcon, label: t.markers.apc, emoji: '🚐', category: 'equipment' },
    { id: 'ifv' as MarkerIcon, label: t.markers.ifv, emoji: '🚙', category: 'equipment' },
    { id: 'mlrs' as MarkerIcon, label: t.markers.mlrs, emoji: '🚀', category: 'equipment' },
    { id: 'helicopter' as MarkerIcon, label: t.markers.helicopter, emoji: '🚁', category: 'equipment' },
    { id: 'plane' as MarkerIcon, label: t.markers.plane, emoji: '✈️', category: 'equipment' },
    { id: 'drone' as MarkerIcon, label: t.markers.drone, emoji: '🛸', category: 'equipment' },
    
    { id: 'command_post' as MarkerIcon, label: t.markers.command_post, emoji: '🏛️', category: 'installation' },
    { id: 'observation' as MarkerIcon, label: t.markers.observation, emoji: '👁️', category: 'installation' },
    { id: 'supply_depot' as MarkerIcon, label: t.markers.supply_depot, emoji: '📦', category: 'installation' },
    { id: 'checkpoint' as MarkerIcon, label: t.markers.checkpoint, emoji: '🚧', category: 'installation' },
    { id: 'base' as MarkerIcon, label: t.markers.base, emoji: '🏰', category: 'installation' },
    { id: 'hospital' as MarkerIcon, label: t.markers.hospital, emoji: '🏥', category: 'installation' },
    { id: 'fuel' as MarkerIcon, label: t.markers.fuel, emoji: '⛽', category: 'installation' },
    { id: 'radar' as MarkerIcon, label: t.markers.radar, emoji: '📡', category: 'installation' },
    
    { id: 'explosion' as MarkerIcon, label: t.markers.explosion, emoji: '💥', category: 'event' },
    { id: 'fire' as MarkerIcon, label: t.markers.fire, emoji: '🔥', category: 'event' },
    { id: 'skull' as MarkerIcon, label: t.markers.skull, emoji: '💀', category: 'event' },
  ], [language, t]);

  const getDrawingTypeLabel = (type: DrawingFeature['properties']['drawingType']) => {
    return drawingTypeLabels[type] || type;
  };

  const getFactionLabel = (factionId: string) => {
    return factionLabels[factionId as keyof typeof factionLabels] || factionId;
  };

  return {
    drawingTypeLabels,
    factionLabels,
    factions,
    drawingTypeConfig,
    markerIcons,
    getDrawingTypeLabel,
    getFactionLabel,
    language,
    t,
  };
}
