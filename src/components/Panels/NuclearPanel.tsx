import { useState } from 'react';
import { Radiation, ChevronDown, MapPin } from 'lucide-react';
import { useDrawingStore } from '../../store/drawingStore';
import { NUCLEAR_WEAPONS, calculateBlastRadii, formatYield, type NuclearWeapon } from '../../lib/nuclearBlast';
import { cn } from '../../lib/utils';

interface NuclearPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export function NuclearPanel({ isOpen, onClose }: NuclearPanelProps) {
  const { setDrawMode, setCurrentColor, setCurrentOpacity } = useDrawingStore();
  
  const [selectedWeapon, setSelectedWeapon] = useState<NuclearWeapon>(NUCLEAR_WEAPONS[5]); // Little Boy default
  const [customYield, setCustomYield] = useState<number>(15);
  const [zoneName, setZoneName] = useState<string>('');
  
  const effectiveYield = selectedWeapon.id === 'custom' ? customYield : selectedWeapon.yield;
  const blastZones = calculateBlastRadii(effectiveYield);
  
  const handleStartDrawing = () => {
    setDrawMode('nuclear_zone');
    setCurrentColor('#ff4500');
    setCurrentOpacity(0.4);
    onClose();
  };
  
  if (!isOpen) return null;
  
  return (
    <div className="absolute top-14 left-1/2 -translate-x-1/2 z-50 w-[500px] bg-card border border-border rounded-lg shadow-xl">
      <div className="flex items-center justify-between p-3 border-b border-border">
        <div className="flex items-center gap-2">
          <Radiation className="w-5 h-5 text-orange-500" />
          <h3 className="font-semibold">Ядерний удар ☢️</h3>
        </div>
        <button
          onClick={onClose}
          className="text-muted-foreground hover:text-foreground"
        >
          ✕
        </button>
      </div>
      
      <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">
        <div>
          <label className="block text-sm font-medium mb-2">Тип зброї</label>
          <div className="relative">
            <select
              value={selectedWeapon.id}
              onChange={(e) => {
                const weapon = NUCLEAR_WEAPONS.find(w => w.id === e.target.value);
                if (weapon) setSelectedWeapon(weapon);
              }}
              className="w-full p-2 pr-8 bg-secondary border border-border rounded text-sm appearance-none cursor-pointer"
            >
              <optgroup label="Тактичні">
                {NUCLEAR_WEAPONS.filter(w => w.yield <= 10 && w.id !== 'custom').map(w => (
                  <option key={w.id} value={w.id}>
                    {w.nameUk} ({formatYield(w.yield)})
                  </option>
                ))}
              </optgroup>
              <optgroup label="Історичні">
                {NUCLEAR_WEAPONS.filter(w => w.yield > 10 && w.yield <= 25).map(w => (
                  <option key={w.id} value={w.id}>
                    {w.nameUk} ({formatYield(w.yield)})
                  </option>
                ))}
              </optgroup>
              <optgroup label="Стратегічні">
                {NUCLEAR_WEAPONS.filter(w => w.yield > 25 && w.yield < 50000).map(w => (
                  <option key={w.id} value={w.id}>
                    {w.nameUk} ({formatYield(w.yield)})
                  </option>
                ))}
              </optgroup>
              <optgroup label="Найбільші">
                {NUCLEAR_WEAPONS.filter(w => w.yield >= 50000).map(w => (
                  <option key={w.id} value={w.id}>
                    {w.nameUk} ({formatYield(w.yield)})
                  </option>
                ))}
              </optgroup>
              <optgroup label="Власна">
                <option value="custom">Власна потужність</option>
              </optgroup>
            </select>
            <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" />
          </div>
        </div>
        
        {selectedWeapon.id === 'custom' && (
          <div>
            <label className="block text-sm font-medium mb-2">Потужність (кілотонн)</label>
            <input
              type="number"
              value={customYield}
              onChange={(e) => setCustomYield(Math.max(0.001, Number(e.target.value)))}
              min="0.001"
              max="100000"
              step="1"
              className="w-full p-2 bg-secondary border border-border rounded text-sm"
            />
          </div>
        )}
        
        <div>
          <label className="block text-sm font-medium mb-2">Назва зони (опціонально)</label>
          <input
            type="text"
            value={zoneName}
            onChange={(e) => setZoneName(e.target.value)}
            placeholder="Напр.: Удар по Москві"
            className="w-full p-2 bg-secondary border border-border rounded text-sm"
          />
        </div>
        
        <div className="p-3 bg-secondary/50 rounded-lg">
          <div className="text-center">
            <span className="text-2xl font-bold text-orange-500">
              {formatYield(effectiveYield)}
            </span>
            <p className="text-sm text-muted-foreground mt-1">
              {selectedWeapon.id !== 'custom' && selectedWeapon.country && (
                <span className="text-xs">({selectedWeapon.country})</span>
              )}
            </p>
          </div>
        </div>
        
        <div>
          <h4 className="text-sm font-medium mb-2">Зони ураження:</h4>
          <div className="space-y-2">
            {blastZones.map((zone, i) => (
              <div
                key={i}
                className="flex items-center gap-2 p-2 bg-secondary/30 rounded text-sm"
              >
                <div
                  className="w-4 h-4 rounded-full border-2"
                  style={{ backgroundColor: zone.color, borderColor: zone.color }}
                />
                <div className="flex-1">
                  <div className="font-medium">{zone.nameUk}</div>
                  <div className="text-xs text-muted-foreground">{zone.descriptionUk}</div>
                </div>
                <div className="text-right font-mono text-xs">
                  {zone.radius >= 1000 
                    ? `${(zone.radius / 1000).toFixed(1)} км`
                    : `${zone.radius} м`
                  }
                </div>
              </div>
            ))}
          </div>
        </div>
        
        <button
          onClick={handleStartDrawing}
          className={cn(
            "w-full p-3 rounded-lg font-medium flex items-center justify-center gap-2",
            "bg-orange-600 hover:bg-orange-700 text-white transition-colors"
          )}
        >
          <MapPin className="w-4 h-4" />
          Вибрати місце удару на карті
        </button>
        
        <p className="text-xs text-muted-foreground text-center">
          Клікніть на карті щоб розмістити центр вибуху.
          <br />
          Потім можете перетягувати край для зміни радіусу.
        </p>
      </div>
    </div>
  );
}

export default NuclearPanel;
