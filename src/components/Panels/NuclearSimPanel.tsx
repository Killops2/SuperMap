import { useState, useRef, useEffect } from 'react';
import { X, Trash2, MapPin, GripVertical } from 'lucide-react';
import { useNuclearSimStore } from '../../store/nuclearSimStore';
import { useDrawingStore } from '../../store/drawingStore';
import { useMapStore } from '../../store/mapStore';
import { cn } from '../../lib/utils';

const ZONE_DEFINITIONS = {
  air: [
    { 
      type: 'light_damage', 
      refRadius: 1.91,
      color: '#9ca3af',
      title: 'Легкі пошкодження (1 psi)',
    },
    { 
      type: 'thermal_3rd', 
      refRadius: 1.35,
      color: '#f97316',
      title: 'Теплове випромінювання',
    },
    { 
      type: 'heavy_damage', 
      refRadius: 0.67,
      color: '#ef4444',
      title: 'Важкі руйнування (5 psi)',
    },
    { 
      type: 'fireball', 
      refRadius: 0.07,
      color: '#facc15',
      title: 'Вогняна куля',
    },
  ],
  ground: [
    { 
      type: 'fallout', 
      refRadius: 2.5,
      color: '#a855f7',
      title: 'Радіоактивні опади',
    },
    { 
      type: 'light_damage', 
      refRadius: 1.7, 
      color: '#9ca3af',
      title: 'Легкі пошкодження (1 psi)',
    },
    { 
      type: 'thermal_3rd', 
      refRadius: 1.2,
      color: '#f97316',
      title: 'Теплове випромінювання',
    },
    { 
      type: 'heavy_damage', 
      refRadius: 0.6,
      color: '#ef4444',
      title: 'Важкі руйнування (5 psi)',
    },
    { 
      type: 'fireball', 
      refRadius: 0.07,
      color: '#facc15',
      title: 'Вогняна куля',
    },
  ],
};

const BURST_INFO = {
  air: {
    emoji: '☁️',
    name: 'Повітряний',
    description: 'Детонація на висоті. Більший радіус ураження тиском та теплом. Мінімальні радіоактивні опади. Використовується проти міст та військ.',
  },
  ground: {
    emoji: '🏔️',
    name: 'Наземний',
    description: 'Детонація на поверхні. Концентровані руйнування біля епіцентру. Сильні радіоактивні опади на великій території за вітром. Використовується проти бункерів та шахт.',
  },
};

interface NuclearSimPanelProps {
  className?: string;
}

export function NuclearSimPanel({ className }: NuclearSimPanelProps) {
  const { 
    panelOpen, 
    setPanelOpen,
    isPlacingDetonation,
    setIsPlacingDetonation,
    pendingYield,
    setPendingYield,
    pendingBurstType,
    setPendingBurstType,
  } = useNuclearSimStore();
  
  const { 
    getBlastGroups, 
    recalculateBlast, 
    deleteBlastGroup 
  } = useDrawingStore();
  
  const { flyTo } = useMapStore();
  
  const [calculated, setCalculated] = useState(false);
  const [editingBlastId, setEditingBlastId] = useState<string | null>(null);
  const [editYield, setEditYield] = useState<number>(15);
  
  const [position, setPosition] = useState({ x: 16, y: 80 });
  const [isDragging, setIsDragging] = useState(false);
  const dragOffset = useRef({ x: 0, y: 0 });
  
  useEffect(() => {
    if (!isDragging) return;
    
    const handleMouseMove = (e: MouseEvent) => {
      setPosition({
        x: e.clientX - dragOffset.current.x,
        y: e.clientY - dragOffset.current.y,
      });
    };
    
    const handleMouseUp = () => {
      setIsDragging(false);
    };
    
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);
  
  const handleDragStart = (e: React.MouseEvent) => {
    e.preventDefault();
    dragOffset.current = {
      x: e.clientX - position.x,
      y: e.clientY - position.y,
    };
    setIsDragging(true);
  };
  
  const blastGroups = getBlastGroups();
  
  const currentZones = ZONE_DEFINITIONS[pendingBurstType];
  const currentBurstInfo = BURST_INFO[pendingBurstType];
  
  const calculateRadius = (refRadius: number) => {
    return refRadius * Math.pow(pendingYield, 1/3);
  };
  
  const formatRadius = (radiusKm: number) => {
    return radiusKm >= 1 ? `${radiusKm.toFixed(2)} км` : `${(radiusKm * 1000).toFixed(0)} м`;
  };
  
  const handleCalculate = () => {
    setCalculated(true);
    setIsPlacingDetonation(true);
  };
  
  if (!panelOpen) {
    return (
      <button
        onClick={() => setPanelOpen(true)}
        className={cn(
          "fixed left-4 top-20 z-40 p-3 rounded-lg shadow-lg",
          "bg-blue-600 hover:bg-blue-700 text-white transition-colors",
          "flex items-center gap-2",
          className
        )}
        title="Симуляція ядерного удару"
      >
        <span className="text-lg">☢️</span>
      </button>
    );
  }
  
  return (
    <div 
      className={cn(
        "fixed z-40 w-80 bg-white text-gray-800 rounded-lg shadow-xl",
        "max-h-[calc(100vh-6rem)] overflow-hidden flex flex-col",
        isDragging && "select-none",
        className
      )}
      style={{ left: position.x, top: position.y }}
    >
      <div 
        className="flex items-center justify-between p-4 border-b border-gray-200 cursor-move"
        onMouseDown={handleDragStart}
      >
        <div className="flex items-center gap-2">
          <GripVertical className="w-4 h-4 text-gray-400" />
          <h2 className="text-lg font-semibold text-gray-900">Ядерний удар</h2>
        </div>
        <button
          onClick={() => setPanelOpen(false)}
          onMouseDown={(e) => e.stopPropagation()}
          className="p-1 hover:bg-gray-100 rounded text-gray-500"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        <div className="flex gap-2">
          <div className="flex-1">
            <label className="text-xs text-gray-500 mb-1 block">Потужність (кт)</label>
            <input
              type="number"
              value={pendingYield}
              onChange={(e) => setPendingYield(Number(e.target.value) || 1)}
              className="w-full p-2 border border-gray-300 rounded text-base focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>
          <div className="flex flex-col">
            <label className="text-xs text-gray-500 mb-1">Тип</label>
            <div className="flex gap-1">
              <button
                onClick={() => setPendingBurstType('air')}
                className={cn(
                  "px-2 py-2 rounded text-xs border transition-colors",
                  pendingBurstType === 'air'
                    ? "bg-orange-500 text-white border-orange-500"
                    : "bg-white border-gray-300 hover:border-orange-400"
                )}
              >
                ☁️ Повітр.
              </button>
              <button
                onClick={() => setPendingBurstType('ground')}
                className={cn(
                  "px-2 py-2 rounded text-xs border transition-colors",
                  pendingBurstType === 'ground'
                    ? "bg-orange-500 text-white border-orange-500"
                    : "bg-white border-gray-300 hover:border-orange-400"
                )}
              >
                🏔️ Назем.
              </button>
            </div>
          </div>
        </div>
        
        <div className={cn(
          "rounded-lg p-2 text-xs",
          pendingBurstType === 'air' ? "bg-blue-50 border border-blue-200" : "bg-purple-50 border border-purple-200"
        )}>
          <div className="font-medium mb-1">
            {currentBurstInfo.emoji} {currentBurstInfo.name} вибух:
          </div>
          <p className="text-gray-600 leading-relaxed">{currentBurstInfo.description}</p>
        </div>
        
        <div className="bg-gray-50 rounded-lg p-2 space-y-1">
          <div className="text-xs text-gray-500 font-medium mb-2">
            Зони ураження ({pendingYield} кт, {currentBurstInfo.name.toLowerCase()}):
          </div>
          {currentZones.map((zone) => {
            const radiusKm = calculateRadius(zone.refRadius);
            return (
              <div key={zone.type} className="flex items-center gap-2 text-sm">
                <div 
                  className="w-3 h-3 rounded-full flex-shrink-0"
                  style={{ backgroundColor: zone.color }}
                />
                <span className="flex-1 text-gray-700 truncate">{zone.title}</span>
                <span className="font-mono text-orange-600 font-medium">{formatRadius(radiusKm)}</span>
              </div>
            );
          })}
        </div>
        
        <button
          onClick={handleCalculate}
          className={cn(
            "w-full p-2.5 rounded-lg font-medium transition-colors flex items-center justify-center gap-2",
            isPlacingDetonation 
              ? "bg-orange-100 text-orange-700 border-2 border-orange-400 animate-pulse"
              : "bg-orange-500 hover:bg-orange-600 text-white"
          )}
        >
          {isPlacingDetonation ? (
            <>
              <span className="text-lg">👆</span>
              Клікніть на карті...
            </>
          ) : (
            <>
              <span className="text-lg">☢️</span>
              Розмістити на карті
            </>
          )}
        </button>
        
        {blastGroups.length > 0 && (
          <div className="border-t border-gray-200 pt-4 space-y-3">
            <h3 className="font-semibold text-gray-900">Існуючі вибухи ({blastGroups.length})</h3>
            
            {blastGroups.map((blast) => (
              <div 
                key={blast.blastGroupId} 
                className="p-3 bg-gray-50 rounded-lg space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">☢️</span>
                    <span className="font-medium">{blast.yieldKt} кт</span>
                    <span className="text-xs text-gray-500">({blast.zoneCount} зон)</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => flyTo({ center: [blast.centerLng, blast.centerLat], zoom: 12 })}
                      className="p-1.5 hover:bg-gray-200 rounded text-gray-600"
                      title="Перейти до"
                    >
                      <MapPin className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => deleteBlastGroup(blast.blastGroupId)}
                      className="p-1.5 hover:bg-red-100 rounded text-red-500"
                      title="Видалити"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                
                {editingBlastId === blast.blastGroupId ? (
                  <div className="flex gap-2">
                    <input
                      type="number"
                      value={editYield}
                      onChange={(e) => setEditYield(Number(e.target.value) || 1)}
                      className="flex-1 p-2 border border-gray-300 rounded text-sm"
                    />
                    <button
                      onClick={async () => {
                        await recalculateBlast(blast.blastGroupId, editYield);
                        setEditingBlastId(null);
                      }}
                      className="px-3 py-1 bg-blue-600 text-white rounded text-sm"
                    >
                      OK
                    </button>
                    <button
                      onClick={() => setEditingBlastId(null)}
                      className="px-3 py-1 bg-gray-200 rounded text-sm"
                    >
                      ✕
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setEditYield(blast.yieldKt);
                      setEditingBlastId(blast.blastGroupId);
                    }}
                    className="w-full p-2 text-sm text-blue-600 hover:bg-blue-50 rounded border border-blue-200"
                  >
                    Змінити потужність
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      
      {/* Footer */}
      <div className="p-3 border-t border-gray-200 text-xs text-gray-500 text-center">
        Модель: Glasstone & Dolan
      </div>
    </div>
  );
}

export default NuclearSimPanel;
