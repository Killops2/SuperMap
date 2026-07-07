import { useNuclearSimStore } from '../../store/nuclearSimStore';

const ZONE_LABELS: Record<string, { name: string; emoji: string; color: string }> = {
  light_damage: { name: 'Зона легких пошкоджень (1 psi)', emoji: '💨', color: '#9ca3af' },
  thermal_3rd: { name: 'Термальне випромінювання (опіки 3°)', emoji: '🔥', color: '#f97316' },
  heavy_damage: { name: 'Зона важких руйнувань (5 psi)', emoji: '💥', color: '#ef4444' },
  fireball: { name: 'Вогняна куля', emoji: '☀️', color: '#facc15' },
};

export function NuclearTooltip() {
  const hoveredZone = useNuclearSimStore((s) => s.hoveredZone);
  
  if (!hoveredZone) return null;
  
  const { x, y, zone } = hoveredZone;
  const zoneInfo = ZONE_LABELS[zone.zoneType] || { name: zone.label || 'Ядерна зона', emoji: '☢️', color: zone.color };
  
  const radiusMeters = zone.radiusMeters || 0;
  const radiusStr = radiusMeters >= 1000 
    ? `${(radiusMeters / 1000).toFixed(2)} км` 
    : `${radiusMeters.toFixed(0)} м`;
  
  const yieldKt = zone.nuclearYield || 15;
  const yieldStr = yieldKt >= 1000 ? `${(yieldKt / 1000).toFixed(1)} Мт` : `${yieldKt} кт`;
  
  return (
    <div
      className="fixed z-[9999] pointer-events-none transition-opacity duration-75"
      style={{
        left: x + 16,
        top: y + 16,
      }}
    >
      <div 
        className="bg-black/90 backdrop-blur-sm text-white text-sm rounded-lg p-3 shadow-xl border border-white/10 min-w-[200px]"
      >
        <div className="flex items-center gap-2 mb-2">
          <div 
            className="w-3 h-3 rounded-full flex-shrink-0"
            style={{ backgroundColor: zoneInfo.color }}
          />
          <span className="font-semibold">{zoneInfo.name}</span>
        </div>
        
        <div className="space-y-1 text-xs">
          <div className="flex items-center gap-2 text-gray-300">
            <span>📏</span>
            <span>Радіус:</span>
            <span className="font-medium text-white">{radiusStr}</span>
          </div>
          <div className="flex items-center gap-2 text-orange-400">
            <span>☢️</span>
            <span>Потужність:</span>
            <span className="font-medium">{yieldStr}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default NuclearTooltip;
