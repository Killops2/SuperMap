import { useEffect, useRef, useCallback, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Protocol } from 'pmtiles';
import { useMapStore } from '../../store/mapStore';
import { useDrawingStore } from '../../store/drawingStore';
import { useAppStore } from '../../store/appStore';
import { useNuclearSimStore } from '../../store/nuclearSimStore';
import { setupDrawing } from './drawingSetup';
import { setupHoverLayers } from './hoverSetup';
import { getMapStyle } from './mapStyles';
import { clipToLand, LAND_CLIPPING_ENABLED } from '../../lib/landClipping';
import { loadMarkerIcons } from '../../lib/markerIcons';
import { generateTacticalArrow } from '../../lib/splineArrows';
import { createCirclePolygon } from '../../lib/nuclearBlast';
import { 
  generateBaseGeometry, 
  applySubtractions
} from '../../lib/sectorGeometry';
import * as turf from '@turf/turf';

export function MapContainer() {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const drawRef = useRef<MapboxDraw | null>(null);
  const [mapReady, setMapReady] = useState(false);
  
  // State for attack_arrow spline drawing
  const [attackArrowControlPoints, setAttackArrowControlPoints] = useState<[number, number][]>([]);

  const { setMap, setCursorPosition, setZoom, setCenter, baseLayerStyle, setSelectedFeatureId } = useMapStore();
  const { features, createDrawing, updateDrawing, deleteDrawing, currentColor, currentOpacity, currentStrokeWidth, currentDrawingType, currentFaction, currentMarkerIcon, currentMarkerSize, drawMode, setDrawMode, visibleTypes, circleCreation, startCircleCreation, updateCircleRadius, finalizeCircle, cancelCircleCreation } = useDrawingStore();
  const { isPlacingDetonation, setIsPlacingDetonation, addSimulation, setPanelOpen } = useNuclearSimStore();
  
  // Use refs to track current values for callbacks (avoids stale closure)
  const drawModeRef = useRef(drawMode);
  drawModeRef.current = drawMode;
  const currentColorRef = useRef(currentColor);
  currentColorRef.current = currentColor;
  const currentOpacityRef = useRef(currentOpacity);
  currentOpacityRef.current = currentOpacity;
  const currentStrokeWidthRef = useRef(currentStrokeWidth);
  currentStrokeWidthRef.current = currentStrokeWidth;
  const currentDrawingTypeRef = useRef(currentDrawingType);
  currentDrawingTypeRef.current = currentDrawingType;
  const currentFactionRef = useRef(currentFaction);
  currentFactionRef.current = currentFaction;
  const currentMarkerIconRef = useRef(currentMarkerIcon);
  currentMarkerIconRef.current = currentMarkerIcon;
  const { settings } = useAppStore();

  // Initialize map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    try {
      // Register PMTiles protocol
      const protocol = new Protocol();
      maplibregl.addProtocol('pmtiles', protocol.tile);

      const map = new maplibregl.Map({
        container: mapContainerRef.current,
        style: getMapStyle(baseLayerStyle, settings),
        center: [31.1656, 48.3794], // Ukraine center
        zoom: 6,
        attributionControl: false,
        maxZoom: 18,
        minZoom: 2,
        preserveDrawingBuffer: true, // Required for canvas export
      });

      map.addControl(new maplibregl.NavigationControl(), 'top-right');
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right');
      map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');

      map.on('error', (e) => {
        console.error('Map error:', e.error?.message || e);
      });

      map.on('load', async () => {
        mapRef.current = map;
        setMap(map);

        try {
          // Load marker icons
          await loadMarkerIcons(map);
          
          // Setup drawing
          const draw = setupDrawing(map, {
            onCreate: handleDrawCreate,
            onUpdate: handleDrawUpdate,
            onDelete: handleDrawDelete,
          });
          drawRef.current = draw;

          // Setup hover layers for admin boundaries
          setupHoverLayers(map);
          
          // Mark map as ready - this triggers feature loading
          setMapReady(true);
        } catch (err) {
          console.error('Error setting up map features:', err);
        }
      });

      map.on('mousemove', (e) => {
        setCursorPosition({ lng: e.lngLat.lng, lat: e.lngLat.lat });
      });

      map.on('mouseleave', () => {
        setCursorPosition(null);
      });

      map.on('zoomend', () => {
        setZoom(map.getZoom());
      });

      map.on('moveend', () => {
        const center = map.getCenter();
        setCenter([center.lng, center.lat]);
      });

      return () => {
        maplibregl.removeProtocol('pmtiles');
        map.remove();
        mapRef.current = null;
      };
    } catch (err) {
      console.error('Error initializing map:', err);
    }
  }, []);

  // Update style when settings change
  useEffect(() => {
    if (mapRef.current) {
      const map = mapRef.current;
      map.setStyle(getMapStyle(baseLayerStyle, settings));
      
      // Re-add features after style loads
      map.once('style.load', () => {
        // Re-add user drawings source and layers
        loadExistingFeatures(map, features);
        setupFeatureClickHandlers(map, setSelectedFeatureId);
        
        // Re-add polygons and lines to MapboxDraw (for vertex editing)
        // Points are rendered via custom layers only
        if (drawRef.current && features.length > 0) {
          for (const feature of features) {
            // Skip points - they're rendered via symbol layer
            if (feature.geometry.type === 'Point') continue;
            
            try {
              drawRef.current.add({
                type: 'Feature',
                id: feature.id,
                geometry: feature.geometry,
                properties: {
                  ...feature.properties,
                  user_color: feature.properties.color,
                  user_opacity: feature.properties.opacity,
                  user_strokeWidth: feature.properties.strokeWidth,
                },
              } as any);
            } catch (e) {
              // Feature might already exist
            }
          }
        }
      });
    }
  }, [baseLayerStyle, settings.imageryMode, settings.onlineImageryUrl, settings.pmtilesPath, features, setSelectedFeatureId]);

  // Handle custom marker and fill placement (bypassing MapboxDraw)
  useEffect(() => {
    if (!mapRef.current || !mapReady) return;
    const map = mapRef.current;
    
    const handleMapClick = async (e: maplibregl.MapMouseEvent) => {
      // Handle eraser - delete clicked feature
      if (drawMode === 'eraser') {
        const clickPoint: [number, number] = [e.lngLat.lng, e.lngLat.lat];
        console.log('🧹 ERASER CLICK at:', clickPoint);
        console.log('📊 Total features in store:', features.length);
        
        const turf = await import('@turf/turf');
        const pt = turf.point(clickPoint);
        
        let closestFeature: { id: string; distance: number; type: string } | null = null;
        
        // Check all features from store - using KILOMETERS not meters
        for (const feature of features) {
          try {
            console.log(`  Checking feature ${feature.id} (${feature.geometry.type}, drawingType: ${feature.properties.drawingType})`);
            
            // Special handling for circle_zone - check if click is within radius
            if (feature.properties.drawingType === 'circle_zone' && feature.properties.centerLng && feature.properties.centerLat && feature.properties.radiusMeters) {
              const centerPt = turf.point([feature.properties.centerLng, feature.properties.centerLat]);
              const dist = turf.distance(pt, centerPt, { units: 'meters' });
              console.log(`    Circle zone distance from center: ${dist.toFixed(1)}m, radius: ${feature.properties.radiusMeters}m`);
              if (dist <= feature.properties.radiusMeters) {
                closestFeature = { id: feature.id, distance: 0, type: 'circle_zone' };
                break;
              }
            } else if (feature.geometry.type === 'Point') {
              const featurePt = turf.point(feature.geometry.coordinates as [number, number]);
              const dist = turf.distance(pt, featurePt, { units: 'kilometers' });
              console.log(`    Point distance: ${dist.toFixed(3)}km`);
              if (dist < 0.05 && (!closestFeature || dist < closestFeature.distance)) { // 50m
                closestFeature = { id: feature.id, distance: dist, type: 'Point' };
              }
            } else if (feature.geometry.type === 'LineString') {
              const dist = turf.pointToLineDistance(pt, feature as any, { units: 'kilometers' });
              console.log(`    Line distance: ${dist.toFixed(3)}km`);
              if (dist < 5 && (!closestFeature || dist < closestFeature.distance)) { // 5km threshold
                closestFeature = { id: feature.id, distance: dist, type: 'LineString' };
              }
            } else if (feature.geometry.type === 'MultiLineString') {
              for (const coords of feature.geometry.coordinates) {
                const line = turf.lineString(coords as any);
                const dist = turf.pointToLineDistance(pt, line, { units: 'kilometers' });
                console.log(`    MultiLine segment distance: ${dist.toFixed(3)}km`);
                if (dist < 5 && (!closestFeature || dist < closestFeature.distance)) { // 5km threshold
                  closestFeature = { id: feature.id, distance: dist, type: 'MultiLineString' };
                  break;
                }
              }
            } else if (feature.geometry.type === 'Polygon' || feature.geometry.type === 'MultiPolygon') {
              const inside = turf.booleanPointInPolygon(pt, feature as any);
              console.log(`    Inside polygon: ${inside}`);
              if (inside) {
                closestFeature = { id: feature.id, distance: 0, type: feature.geometry.type };
                break;
              }
            }
          } catch (err) {
            console.error('❌ Error checking feature:', feature.id, err);
          }
        }
        
        if (closestFeature) {
          console.log('✅ DELETING:', closestFeature.id, `(${closestFeature.type}, ${closestFeature.distance.toFixed(3)}km away)`);
          await deleteDrawing(closestFeature.id);
        } else {
          console.log('❌ NO FEATURES FOUND near click');
        }
        return;
      }
      
      // Handle marker placement
      if (drawMode === 'draw_point') {
        const id = `marker-${Date.now()}`;
        const feature = {
          id,
          type: 'Feature' as const,
          geometry: {
            type: 'Point' as const,
            coordinates: [e.lngLat.lng, e.lngLat.lat],
          },
          properties: {
            drawingType: (currentDrawingType === 'note' ? 'note' : 'marker') as 'marker' | 'note',
            faction: currentFaction,
            color: currentColor,
            opacity: currentOpacity,
            strokeWidth: currentStrokeWidth,
            markerIcon: currentMarkerIcon,
            markerSize: currentMarkerSize,
            locked: false,
            tags: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        };
        
        await createDrawing(feature);
        setDrawMode(null);
        return;
      }
      
      // Handle 1-click fill
      if (drawMode === 'fill') {
        const clickPoint: [number, number] = [e.lngLat.lng, e.lngLat.lat];
        
        // Get frontlines from existing features
        const frontlines = features.filter(
          f => f.properties.drawingType === 'frontline' && 
               (f.geometry.type === 'LineString' || f.geometry.type === 'MultiLineString')
        ) as unknown as GeoJSON.Feature<GeoJSON.LineString | GeoJSON.MultiLineString>[];
        
        // Import and use flood fill
        const { getFloodFillPolygon } = await import('../../lib/floodFill');
        const fillPolygon = await getFloodFillPolygon(clickPoint, frontlines);
        
        if (fillPolygon) {
          let finalGeometry = fillPolygon.geometry;
          
          // Try to find and clip by admin boundary (optional - if layers exist)
          try {
            // Try different possible admin layer names
            const possibleAdminLayers = [
              'admin-0-boundary', 'admin-1-boundary', 'admin-2-boundary',
              'admin-0-fill', 'admin-1-fill', 'admin-2-fill',
              'admin_level_2', 'admin_level_4', 'admin_level_6',
              'boundary_state', 'boundary_county', 'boundary_country'
            ];
            
            const adminFeatures = map.queryRenderedFeatures(e.point, {
              layers: possibleAdminLayers.filter(layer => {
                try {
                  return map.getLayer(layer) !== undefined;
                } catch {
                  return false;
                }
              }),
            });
            
            if (adminFeatures.length > 0) {
              const targetAdminPolygon = adminFeatures[0] as GeoJSON.Feature<
                GeoJSON.Polygon | GeoJSON.MultiPolygon
              >;
              
              const turf = await import('@turf/turf');
              const clipped = turf.intersect(
                turf.feature(finalGeometry) as any,
                targetAdminPolygon as any
              );
              
              if (clipped) {
                finalGeometry = clipped.geometry;
                console.log('Successfully clipped by admin boundary');
              }
            } else {
              console.log('No admin boundary layers found - using full flood fill');
            }
          } catch (err) {
            console.warn('Admin clipping failed, using full flood fill:', err);
          }
          
          // Cut out new zone from overlapping zones of DIFFERENT factions
          const turf = await import('@turf/turf');
          
          // Get fresh features from store to ensure we have latest state
          const currentStoreFeatures = useDrawingStore.getState().features;
          
          // Find ALL polygon features (fills and occupations) that are not our faction
          const allPolygonFeatures = currentStoreFeatures.filter(f => 
            (f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon') &&
            (f.properties.drawingType === 'occupation' || f.properties.drawingType === 'fill')
          );
          
          console.log(`🔍 Found ${allPolygonFeatures.length} total fill/occupation zones in store`);
          allPolygonFeatures.forEach(f => {
            console.log(`  - ${f.id}: faction=${f.properties.faction}, type=${f.properties.drawingType}`);
          });
          
          const opposingFeatures = allPolygonFeatures.filter(f => 
            f.properties.faction !== currentFaction
          );
          
          console.log(`🔍 Checking ${opposingFeatures.length} opposing zones for cutting (currentFaction: ${currentFaction})`);
          
          // FIRST: Cut the NEW zone by existing opposing zones (so new zone doesn't overlap with them)
          let cutNewGeometry = finalGeometry;
          for (const existingFeature of opposingFeatures) {
            try {
              const newPoly = turf.feature(cutNewGeometry as GeoJSON.Polygon | GeoJSON.MultiPolygon);
              const existingPoly = turf.feature(existingFeature.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon);
              
              if (turf.booleanIntersects(newPoly, existingPoly)) {
                // Subtract existing zone from new zone
                const diff = turf.difference(turf.featureCollection([newPoly, existingPoly]));
                if (diff && diff.geometry) {
                  cutNewGeometry = diff.geometry;
                  console.log(`✅ Cut new zone by existing: ${existingFeature.id}`);
                }
              }
            } catch (err) {
              console.warn('Failed to cut new zone by existing:', err);
            }
          }
          
          // Update finalGeometry with the cut version
          finalGeometry = cutNewGeometry;
          
          // SECOND: Also cut EXISTING opposing zones by the NEW zone
          // This ensures that if an existing zone overlaps, it gets shrunk
          for (const existingFeature of opposingFeatures) {
            try {
              const newPoly = turf.feature(finalGeometry as GeoJSON.Polygon | GeoJSON.MultiPolygon);
              const existingPoly = turf.feature(existingFeature.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon);
              
              if (turf.booleanIntersects(newPoly, existingPoly)) {
                // Subtract new zone from existing zone
                const diff = turf.difference(turf.featureCollection([existingPoly, newPoly]));
                if (diff && diff.geometry) {
                  await updateDrawing(existingFeature.id, {
                    geometry: diff.geometry,
                  });
                  console.log(`✅ Cut existing zone by new: ${existingFeature.id}`);
                } else {
                  // Existing zone completely covered - delete it
                  await deleteDrawing(existingFeature.id);
                  console.log(`✅ Deleted covered zone: ${existingFeature.id}`);
                }
              }
            } catch (err) {
              console.warn('Failed to cut existing zone by new:', err);
            }
          }
          
          // Also handle buffer zones - cut NEW zone by buffers AND cut buffers by new zone
          const bufferFeatures = currentStoreFeatures.filter(f => 
            f.properties.drawingType === 'buffer' &&
            (f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon')
          );
          
          console.log(`🔍 Found ${bufferFeatures.length} buffer zones`);
          
          // FIRST: Cut the NEW zone by existing buffer zones (so new zone doesn't overlap with buffers)
          for (const bufferFeature of bufferFeatures) {
            try {
              const newPoly = turf.feature(finalGeometry as GeoJSON.Polygon | GeoJSON.MultiPolygon);
              const bufferPoly = turf.feature(bufferFeature.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon);
              
              if (turf.booleanIntersects(newPoly, bufferPoly)) {
                // Cut new zone by buffer
                const diff = turf.difference(turf.featureCollection([newPoly, bufferPoly]));
                if (diff && diff.geometry) {
                  finalGeometry = diff.geometry;
                  console.log(`✅ Cut new zone by buffer: ${bufferFeature.id}`);
                }
              }
            } catch (err) {
              console.warn('Failed to cut new zone by buffer:', err);
            }
          }
          
          const id = `fill-${Date.now()}`;
          const feature = {
            id,
            type: 'Feature' as const,
            geometry: finalGeometry,
            properties: {
              drawingType: 'fill' as const,
              faction: currentFaction,
              color: currentColor,
              opacity: currentOpacity,
              strokeWidth: currentStrokeWidth,
              locked: false,
              tags: [],
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              linkedFrontlines: frontlines.map(f => f.id as string), // Track which frontlines created this fill
            },
          };
          
          await createDrawing(feature);
        }
        
        setDrawMode(null);
        return;
      }
      
      // Handle attack_arrow and retreat_arrow spline drawing
      if (drawMode === 'attack_arrow' || drawMode === 'retreat_arrow') {
        const clickPoint: [number, number] = [e.lngLat.lng, e.lngLat.lat];
        
        // Add control point
        const newPoints = [...attackArrowControlPoints, clickPoint];
        setAttackArrowControlPoints(newPoints);
        
        // Update preview on map
        updateAttackArrowPreview(map, newPoints, currentColor, currentStrokeWidth);
        
        return;
      }
      
      // Handle nuclear_zone - click to place center with NUKEMAP-style colored zones
      if (drawMode === 'nuclear_zone') {
        const center: [number, number] = [e.lngLat.lng, e.lngLat.lat];
        // Get yield from store
        const nuclearStore = useNuclearSimStore.getState();
        const yieldKt = nuclearStore.pendingYield || 15;
        const timestamp = Date.now();
        
        // Zone definitions with NUKEMAP-style colors (gray, orange, red, yellow)
        // Glasstone & Dolan scaling: R = R_ref * (Y)^(1/3)
        const zones: Array<{
          type: string;
          refRadius: number;
          color: string;
          opacity: number;
          label: string;
          stroke: 'solid' | 'dashed' | 'dotted' | 'none';
        }> = [
          { type: 'light_damage', refRadius: 1.7, color: '#9ca3af', opacity: 0.25, label: 'Зона легких пошкоджень (1 psi)', stroke: 'solid' },
          { type: 'thermal_3rd', refRadius: 1.2, color: '#f97316', opacity: 0.35, label: 'Радіус теплового випромінювання (опіки 3 ст.)', stroke: 'solid' },
          { type: 'heavy_damage', refRadius: 0.6, color: '#ef4444', opacity: 0.45, label: 'Зона важких руйнувань (5 psi)', stroke: 'solid' },
          { type: 'fireball', refRadius: 0.07, color: '#facc15', opacity: 0.7, label: 'Радіус вогняної кулі', stroke: 'none' },
        ];
        
        // Sort by radius (largest first for rendering order)
        const sortedZones = [...zones].sort((a, b) => b.refRadius - a.refRadius);
        
        for (let i = 0; i < sortedZones.length; i++) {
          const zone = sortedZones[i];
          const radiusKm = zone.refRadius * Math.pow(yieldKt, 1/3);
          const radiusMeters = radiusKm * 1000;
          
          const circleCoords = createCirclePolygon(center, radiusMeters);
          
          const id = `nuclear-zone-${timestamp}-${zone.type}`;
          const feature = {
            id,
            type: 'Feature' as const,
            geometry: {
              type: 'Polygon' as const,
              coordinates: [circleCoords],
            },
            properties: {
              drawingType: 'nuclear_zone' as const,
              faction: currentFaction,
              color: zone.color,
              opacity: zone.opacity,
              strokeWidth: zone.stroke === 'solid' ? 3 : zone.stroke === 'dashed' ? 2 : 1,
              strokeStyle: zone.stroke,
              label: zone.label,
              zoneType: zone.type,
              centerLng: center[0],
              centerLat: center[1],
              radiusMeters: radiusMeters,
              radiusKm: radiusKm.toFixed(2),
              nuclearYield: yieldKt,
              blastGroupId: `blast-${timestamp}`,
              zIndex: i,
              locked: false,
              tags: [],
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          };
          
          await createDrawing(feature);
        }
        
        // Reset placement mode
        setIsPlacingDetonation(false);
        setDrawMode(null);
        return;
      }
      
      // Handle nuclear simulation placement from NuclearSimPanel
      if (isPlacingDetonation) {
        const center: [number, number] = [e.lngLat.lng, e.lngLat.lat];
        const nuclearStore = useNuclearSimStore.getState();
        const yieldKt = nuclearStore.pendingYield || 15;
        const burstType = nuclearStore.pendingBurstType || 'air';
        const timestamp = Date.now();
        
        // Zone definitions based on burst type
        // Air burst: larger blast/thermal radius, no fallout
        // Ground burst: smaller blast radius + heavy fallout zone
        type ZoneDef = {
          type: string;
          refRadius: number;
          color: string;
          opacity: number;
          label: string;
          stroke: 'solid' | 'dashed' | 'dotted' | 'none';
        };
        
        const airZones: ZoneDef[] = [
          { type: 'light_damage', refRadius: 1.91, color: '#9ca3af', opacity: 0.25, label: 'Легкі пошкодження (1 psi)', stroke: 'solid' },
          { type: 'thermal_3rd', refRadius: 1.35, color: '#f97316', opacity: 0.35, label: 'Теплове випромінювання', stroke: 'solid' },
          { type: 'heavy_damage', refRadius: 0.67, color: '#ef4444', opacity: 0.45, label: 'Важкі руйнування (5 psi)', stroke: 'solid' },
          { type: 'fireball', refRadius: 0.07, color: '#facc15', opacity: 0.7, label: 'Вогняна куля', stroke: 'none' },
        ];
        
        const groundZones: ZoneDef[] = [
          { type: 'fallout', refRadius: 2.5, color: '#a855f7', opacity: 0.2, label: 'Радіоактивні опади', stroke: 'dashed' },
          { type: 'light_damage', refRadius: 1.7, color: '#9ca3af', opacity: 0.25, label: 'Легкі пошкодження (1 psi)', stroke: 'solid' },
          { type: 'thermal_3rd', refRadius: 1.2, color: '#f97316', opacity: 0.35, label: 'Теплове випромінювання', stroke: 'solid' },
          { type: 'heavy_damage', refRadius: 0.6, color: '#ef4444', opacity: 0.45, label: 'Важкі руйнування (5 psi)', stroke: 'solid' },
          { type: 'fireball', refRadius: 0.07, color: '#facc15', opacity: 0.7, label: 'Вогняна куля', stroke: 'none' },
        ];
        
        const zones = burstType === 'ground' ? groundZones : airZones;
        
        // Sort by radius (largest first for rendering order)
        const sortedZones = [...zones].sort((a, b) => b.refRadius - a.refRadius);
        
        for (let i = 0; i < sortedZones.length; i++) {
          const zone = sortedZones[i];
          const radiusKm = zone.refRadius * Math.pow(yieldKt, 1/3);
          const radiusMeters = radiusKm * 1000;
          
          const circleCoords = createCirclePolygon(center, radiusMeters);
          
          const id = `nuclear-zone-${timestamp}-${zone.type}`;
          const feature = {
            id,
            type: 'Feature' as const,
            geometry: {
              type: 'Polygon' as const,
              coordinates: [circleCoords],
            },
            properties: {
              drawingType: 'nuclear_zone' as const,
              faction: currentFaction,
              color: zone.color,
              opacity: zone.opacity,
              strokeWidth: zone.stroke === 'solid' ? 3 : zone.stroke === 'dashed' ? 2 : 1,
              strokeStyle: zone.stroke,
              label: zone.label,
              zoneType: zone.type,
              centerLng: center[0],
              centerLat: center[1],
              radiusMeters: radiusMeters,
              radiusKm: radiusKm.toFixed(2),
              nuclearYield: yieldKt,
              blastGroupId: `blast-${timestamp}`,
              zIndex: i,
              locked: false,
              tags: [],
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          };
          
          await createDrawing(feature);
        }
        
        setIsPlacingDetonation(false);
        setPanelOpen(true);
        return;
      }
      
      // Handle circle_zone creation - click to set center
      if (drawMode === 'circle_zone') {
        const center: [number, number] = [e.lngLat.lng, e.lngLat.lat];
        startCircleCreation(center);
        return;
      }
    };
    
    // Double-click to finish attack_arrow or retreat_arrow
    const handleMapDblClick = async (e: maplibregl.MapMouseEvent) => {
      if ((drawMode === 'attack_arrow' || drawMode === 'retreat_arrow') && attackArrowControlPoints.length >= 2) {
        e.preventDefault();
        
        // Both arrow types use same line direction
        // Arrowhead position (start vs end) is handled in rendering layer
        const { body, tip, heading } = generateTacticalArrow(attackArrowControlPoints);
        
        if (body.length < 2) {
          console.warn('Arrow body too small');
          return;
        }
        
        const id = `${drawMode}-${Date.now()}`;
        const feature = {
          id,
          type: 'Feature' as const,
          geometry: {
            type: 'LineString' as const,  // TACTICAL: LineString, NOT Polygon
            coordinates: body,
          },
          properties: {
            drawingType: drawMode as 'attack_arrow' | 'retreat_arrow',
            faction: currentFaction,
            color: currentColor,
            opacity: currentOpacity,
            strokeWidth: currentStrokeWidth,
            controlPoints: attackArrowControlPoints,
            tipLng: tip[0],  // Store tip for symbol placement
            tipLat: tip[1],
            heading: heading,  // Store heading for icon-rotate (DEGREES)
            splineType: 'catmull-rom' as const,
            tension: 0.5,
            locked: false,
            tags: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        };
        
        await createDrawing(feature);
        
        // Clear preview and state
        clearAttackArrowPreview(map);
        setAttackArrowControlPoints([]);
        setDrawMode(null);
      }
    };
    
    map.on('click', handleMapClick);
    map.on('dblclick', handleMapDblClick);
    return () => {
      map.off('click', handleMapClick);
      map.off('dblclick', handleMapDblClick);
    };
  }, [mapReady, drawMode, currentDrawingType, currentFaction, currentColor, currentOpacity, currentStrokeWidth, currentMarkerIcon, currentMarkerSize, createDrawing, deleteDrawing, setDrawMode, features, attackArrowControlPoints]);

  // Sync draw mode (skip draw_point, fill, attack_arrow - handled by click handler above)
  useEffect(() => {
    if (!mapRef.current) return;
    
    if (drawRef.current && drawMode && drawMode !== 'draw_point' && drawMode !== 'fill' && drawMode !== 'eraser' && drawMode !== 'attack_arrow' && drawMode !== 'retreat_arrow' && drawMode !== 'nuclear_zone' && drawMode !== 'circle_zone') {
      // Map military strategy modes and frontline to freehand_line for Paint-like drawing
      const freehandLineModes = ['arrow', 'attack', 'defense', 'retreat', 'support', 'encirclement', 'bombardment', 'draw_line_string'];
      let mappedMode = drawMode;
      if (freehandLineModes.includes(drawMode) || drawMode === 'freehand_line') {
        mappedMode = 'freehand_line';
      }
      // @ts-expect-error MapboxDraw types are incomplete for custom modes
      drawRef.current.changeMode(mappedMode);
    } else if (drawRef.current && (!drawMode || drawMode === 'fill' || drawMode === 'eraser' || drawMode === 'attack_arrow' || drawMode === 'retreat_arrow' || drawMode === 'nuclear_zone' || drawMode === 'circle_zone')) {
      // For fill, eraser, attack_arrow, retreat_arrow, nuclear_zone, circle_zone, or no mode, keep simple_select so user can click anywhere
      drawRef.current.changeMode('simple_select');
      // Ensure map panning is enabled when not drawing
      if (mapRef.current.dragPan && !mapRef.current.dragPan.isEnabled()) {
        mapRef.current.dragPan.enable();
      }
    }
  }, [drawMode]);
  
  // Clear attack arrow preview when mode changes
  useEffect(() => {
    if (drawMode !== 'attack_arrow' && drawMode !== 'retreat_arrow' && mapRef.current) {
      clearAttackArrowPreview(mapRef.current);
      setAttackArrowControlPoints([]);
    }
  }, [drawMode]);
  
  // Circle zone creation - mousemove to adjust radius, mouseup to finalize
  useEffect(() => {
    if (!mapRef.current || !circleCreation.isCreating || !circleCreation.center) return;
    
    const map = mapRef.current;
    
    const handleMouseMove = async (e: maplibregl.MapMouseEvent) => {
      if (!circleCreation.center) return;
      
      // Calculate distance from center to cursor
      const turf = await import('@turf/turf');
      const centerPoint = turf.point(circleCreation.center);
      const cursorPoint = turf.point([e.lngLat.lng, e.lngLat.lat]);
      const distance = turf.distance(centerPoint, cursorPoint, { units: 'meters' });
      
      updateCircleRadius(distance);
      
      // Update preview circle on map
      updateCirclePreview(map, circleCreation.center, distance, currentColor, currentOpacity);
    };
    
    const handleMouseUp = () => {
      if (circleCreation.isCreating && circleCreation.radiusMeters > 10) {
        finalizeCircle();
        clearCirclePreview(map);
      }
    };
    
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cancelCircleCreation();
        clearCirclePreview(map);
      }
    };
    
    map.on('mousemove', handleMouseMove);
    map.on('mouseup', handleMouseUp);
    window.addEventListener('keydown', handleKeyDown);
    
    // Show initial preview
    updateCirclePreview(map, circleCreation.center, circleCreation.radiusMeters, currentColor, currentOpacity);
    
    return () => {
      map.off('mousemove', handleMouseMove);
      map.off('mouseup', handleMouseUp);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [circleCreation.isCreating, circleCreation.center, currentColor, currentOpacity]);
  
  // Circle zone dragging to move center - using refs for real-time performance
  const draggingCircleRef = useRef<{ id: string; radiusMeters: number; color: string } | null>(null);
  const featuresRef = useRef(features);
  featuresRef.current = features;
  
  useEffect(() => {
    if (!mapRef.current || !mapReady) return;
    const map = mapRef.current;
    
    // Load turf once
    let turf: typeof import('@turf/turf') | null = null;
    import('@turf/turf').then(t => { turf = t; });
    
    const handleMouseDown = (e: maplibregl.MapMouseEvent) => {
      // Only drag when in select mode or no mode
      if (drawModeRef.current && drawModeRef.current !== 'simple_select') return;
      if (!turf) return;
      
      const clickPoint: [number, number] = [e.lngLat.lng, e.lngLat.lat];
      const pt = turf.point(clickPoint);
      
      // Find circle zone under cursor
      const circleZones = featuresRef.current.filter(f => f.properties.drawingType === 'circle_zone');
      for (const zone of circleZones) {
        if (zone.properties.centerLng && zone.properties.centerLat && zone.properties.radiusMeters) {
          const centerPt = turf.point([zone.properties.centerLng, zone.properties.centerLat]);
          const dist = turf.distance(pt, centerPt, { units: 'meters' });
          if (dist <= zone.properties.radiusMeters) {
            draggingCircleRef.current = { 
              id: zone.id, 
              radiusMeters: zone.properties.radiusMeters,
              color: zone.properties.color || '#ef4444'
            };
            map.dragPan.disable();
            map.getCanvas().style.cursor = 'grabbing';
            // Show drag preview
            showCircleDragPreview(map, [zone.properties.centerLng, zone.properties.centerLat], zone.properties.radiusMeters, zone.properties.color || '#ef4444');
            e.preventDefault();
            break;
          }
        }
      }
    };
    
    const handleMouseMove = (e: maplibregl.MapMouseEvent) => {
      if (!draggingCircleRef.current) return;
      
      const newCenter: [number, number] = [e.lngLat.lng, e.lngLat.lat];
      // Update in-memory only (persist=false) for real-time feedback
      useDrawingStore.getState().updateCircleZoneCenter(draggingCircleRef.current.id, newCenter, false);
      // Update drag preview position
      updateCircleDragPreview(map, newCenter, draggingCircleRef.current.radiusMeters, draggingCircleRef.current.color);
    };
    
    const handleMouseUp = (e: maplibregl.MapMouseEvent) => {
      if (draggingCircleRef.current) {
        // Final update with persistence
        const finalCenter: [number, number] = [e.lngLat.lng, e.lngLat.lat];
        useDrawingStore.getState().updateCircleZoneCenter(draggingCircleRef.current.id, finalCenter, true);
        // Hide drag preview
        hideCircleDragPreview(map);
        draggingCircleRef.current = null;
        map.dragPan.enable();
        map.getCanvas().style.cursor = '';
      }
    };
    
    // Cursor change on hover over circle zones
    const handleMouseMoveHover = (e: maplibregl.MapMouseEvent) => {
      if (draggingCircleRef.current) return;
      if (drawModeRef.current && drawModeRef.current !== 'simple_select') return;
      if (!turf) return;
      
      const hoverPoint: [number, number] = [e.lngLat.lng, e.lngLat.lat];
      const pt = turf.point(hoverPoint);
      
      const circleZones = featuresRef.current.filter(f => f.properties.drawingType === 'circle_zone');
      let overCircle = false;
      
      for (const zone of circleZones) {
        if (zone.properties.centerLng && zone.properties.centerLat && zone.properties.radiusMeters) {
          const centerPt = turf.point([zone.properties.centerLng, zone.properties.centerLat]);
          const dist = turf.distance(pt, centerPt, { units: 'meters' });
          if (dist <= zone.properties.radiusMeters) {
            overCircle = true;
            break;
          }
        }
      }
      
      if (overCircle && !draggingCircleRef.current) {
        map.getCanvas().style.cursor = 'grab';
      } else if (!draggingCircleRef.current) {
        map.getCanvas().style.cursor = '';
      }
    };
    
    map.on('mousedown', handleMouseDown);
    map.on('mousemove', handleMouseMove);
    map.on('mousemove', handleMouseMoveHover);
    map.on('mouseup', handleMouseUp);
    map.on('mouseleave', handleMouseUp);
    
    return () => {
      map.off('mousedown', handleMouseDown);
      map.off('mousemove', handleMouseMove);
      map.off('mousemove', handleMouseMoveHover);
      map.off('mouseup', handleMouseUp);
      map.off('mouseleave', handleMouseUp);
    };
  }, [mapReady]);

  // Sync MapboxDraw with store (for deletes, color changes, etc.)
  useEffect(() => {
    // Wait for map to be ready
    if (!mapReady || !drawRef.current || !mapRef.current) return;
    
    const draw = drawRef.current;
    const map = mapRef.current;
    
    const syncFeatures = () => {
      // Filter features based on visibility
      const visibleFeatures = features.filter(f => 
        visibleTypes.has(f.properties.drawingType)
      );
      
      console.log('Syncing features:', features.length, 'visible:', visibleFeatures.length);
      const drawFeatureIds = draw.getAll().features.map(f => f.id as string);
      const visibleFeatureIds = visibleFeatures.map(f => f.id);
      
      // Delete features from MapboxDraw that are hidden or no longer in the store
      for (const id of drawFeatureIds) {
        if (!visibleFeatureIds.includes(id)) {
          draw.delete(id);
        }
      }
      
      // Keep polygons and lines in MapboxDraw for editing (vertex manipulation)
      // Points are rendered via custom layers only
      for (const feature of visibleFeatures) {
        // Skip points - they're rendered via symbol layer
        if (feature.geometry.type === 'Point') {
          if (drawFeatureIds.includes(feature.id)) {
            draw.delete(feature.id);
          }
          continue;
        }
        
        // Add/update polygons and lines in MapboxDraw for editing
        if (drawFeatureIds.includes(feature.id)) {
          // Update existing feature properties
          draw.setFeatureProperty(feature.id, 'color', feature.properties.color);
          draw.setFeatureProperty(feature.id, 'opacity', feature.properties.opacity);
          draw.setFeatureProperty(feature.id, 'strokeWidth', feature.properties.strokeWidth);
        } else {
          // Add missing feature to MapboxDraw
          try {
            draw.add({
              type: 'Feature',
              id: feature.id,
              geometry: feature.geometry,
              properties: {
                ...feature.properties,
                user_color: feature.properties.color,
                user_opacity: feature.properties.opacity,
                user_strokeWidth: feature.properties.strokeWidth,
              },
            } as any);
          } catch (e) {
            // Feature might already exist
          }
        }
      }
      
      // Also update our custom layer
      if (!map.getSource('user-drawings')) {
        loadExistingFeatures(map, visibleFeatures);
        setupFeatureClickHandlers(map, setSelectedFeatureId);
      } else {
        updateFeaturesOnMap(map, visibleFeatures);
      }
    };
    
    // If style is loaded, sync immediately. Otherwise, wait for it.
    if (map.isStyleLoaded()) {
      syncFeatures();
    } else {
      map.once('style.load', syncFeatures);
    }
  }, [features, setSelectedFeatureId, mapReady, visibleTypes]);

  const handleDrawCreate = useCallback(async (e: { features: GeoJSON.Feature[] }) => {
    for (const feature of e.features) {
      // Auto-select drawing type based on geometry (use refs to avoid stale closure)
      const drawingType = currentDrawingTypeRef.current;
      const faction = currentFactionRef.current;
      const color = currentColorRef.current;
      const opacity = currentOpacityRef.current;
      const strokeWidth = currentStrokeWidthRef.current;
      const markerIcon = currentMarkerIconRef.current;
      
      let autoDrawingType = drawingType;
      let finalGeometry = feature.geometry;
      
      if (feature.geometry.type === 'Polygon' || feature.geometry.type === 'MultiPolygon') {
        // Check if we're in fill mode (use ref to avoid stale closure)
        if (drawModeRef.current === 'fill') {
          autoDrawingType = 'fill';
        } else if (drawingType !== 'occupation' && drawingType !== 'buffer' && drawingType !== 'fill') {
          // Polygon → occupation zone by default, or buffer/fill if explicitly set
          autoDrawingType = 'occupation';
        }
        
        // Clip polygon to land (exclude ocean/water)
        if (LAND_CLIPPING_ENABLED) {
          try {
            const clipped = clipToLand(feature as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>);
            if (!clipped) {
              // Polygon is entirely over ocean - skip creating it
              if (drawRef.current) {
                drawRef.current.delete(feature.id as string);
              }
              continue;
            }
            finalGeometry = clipped.geometry;
          } catch (err) {
            console.warn('Land clipping failed:', err);
          }
        }
        
        // Merge with overlapping zones of the same type and faction
        const overlappingFeatures = features.filter(f => 
          f.properties.drawingType === autoDrawingType &&
          f.properties.faction === faction &&
          (f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon')
        );
        
        let mergedGeometry = finalGeometry;
        const featuresToDelete: string[] = [];
        
        for (const existingFeature of overlappingFeatures) {
          try {
            const newPoly = turf.feature(mergedGeometry as GeoJSON.Polygon | GeoJSON.MultiPolygon);
            const existingPoly = turf.feature(existingFeature.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon);
            
            // Check if they intersect
            if (turf.booleanIntersects(newPoly, existingPoly)) {
              // Union them
              const united = turf.union(turf.featureCollection([newPoly, existingPoly]));
              if (united) {
                mergedGeometry = united.geometry;
                featuresToDelete.push(existingFeature.id);
              }
            }
          } catch (err) {
            console.warn('Union failed:', err);
          }
        }
        
        // Delete merged features
        for (const id of featuresToDelete) {
          await deleteDrawing(id);
          if (drawRef.current) {
            drawRef.current.delete(id);
          }
        }
        
        finalGeometry = mergedGeometry;
        
        // Cut out new zone from overlapping zones of DIFFERENT factions (NOT buffer zones)
        // Buffer zones are neutral - they don't participate in faction-based cutting
        const opposingFeatures = features.filter(f => 
          f.properties.faction !== faction &&
          (f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon') &&
          (f.properties.drawingType === 'occupation' || f.properties.drawingType === 'fill')
        );
        
        for (const existingFeature of opposingFeatures) {
          try {
            const newPoly = turf.feature(finalGeometry as GeoJSON.Polygon | GeoJSON.MultiPolygon);
            const existingPoly = turf.feature(existingFeature.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon);
            
            // Check if they intersect
            if (turf.booleanIntersects(newPoly, existingPoly)) {
              // Subtract new zone from existing zone
              const diff = turf.difference(turf.featureCollection([existingPoly, newPoly]));
              if (diff && diff.geometry) {
                // Update the existing feature with the cut-out geometry
                // Preserve original updatedAt so it stays below newer features in z-order
                await updateDrawing(existingFeature.id, {
                  geometry: diff.geometry,
                  updatedAt: existingFeature.properties.updatedAt,
                });
              } else {
                // The existing zone is completely covered - delete it
                await deleteDrawing(existingFeature.id);
                if (drawRef.current) {
                  drawRef.current.delete(existingFeature.id);
                }
              }
            }
          } catch (err) {
            console.warn('Difference operation failed:', err);
          }
        }
        
        // Buffer zones are neutral - consume them when ANY faction expands into them
        const bufferFeatures = features.filter(f => 
          f.properties.drawingType === 'buffer' &&
          (f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon')
        );
        
        for (const bufferFeature of bufferFeatures) {
          try {
            const newPoly = turf.feature(finalGeometry as GeoJSON.Polygon | GeoJSON.MultiPolygon);
            const bufferPoly = turf.feature(bufferFeature.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon);
            
            // Check if new zone overlaps buffer
            if (turf.booleanIntersects(newPoly, bufferPoly)) {
              // Subtract new zone from buffer (buffer gets consumed)
              const diff = turf.difference(turf.featureCollection([bufferPoly, newPoly]));
              if (diff && diff.geometry) {
                await updateDrawing(bufferFeature.id, {
                  geometry: diff.geometry,
                  updatedAt: bufferFeature.properties.updatedAt,
                });
              } else {
                // Buffer completely consumed - delete it
                await deleteDrawing(bufferFeature.id);
                if (drawRef.current) {
                  drawRef.current.delete(bufferFeature.id);
                }
              }
            }
          } catch (err) {
            console.warn('Buffer consumption failed:', err);
          }
        }
        
      } else if (feature.geometry.type === 'LineString' || feature.geometry.type === 'MultiLineString') {
        // Line → check for military strategy modes first, then frontline
        // Use ref to get current drawMode (avoids stale closure)
        const currentMode = drawModeRef.current;
        const strategyModes = ['arrow', 'attack', 'defense', 'retreat', 'support', 'encirclement', 'bombardment'];
        if (currentMode && strategyModes.includes(currentMode)) {
          autoDrawingType = currentMode as typeof autoDrawingType;
        } else {
          // All other line modes (draw_line_string, freehand_line) become frontline
          autoDrawingType = 'frontline';
        }
      } else if (feature.geometry.type === 'Point') {
        // Point → marker or note
        if (drawingType !== 'marker' && drawingType !== 'note') {
          autoDrawingType = 'marker';
        }
      }
      
      // Bombardment always uses toxic red color
      const featureColor = autoDrawingType === 'bombardment' 
        ? '#ff0000'
        : color;
      
      const drawingFeature = {
        id: feature.id as string,
        type: 'Feature' as const,
        geometry: finalGeometry,
        properties: {
          drawingType: autoDrawingType,
          faction: faction,
          color: featureColor,
          opacity: opacity,
          strokeWidth: strokeWidth,
          markerIcon: autoDrawingType === 'marker' ? markerIcon : undefined,
          locked: false,
          tags: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      };
      await createDrawing(drawingFeature);
      
      // Delete from MapboxDraw - rendered via custom user-drawings layers
      if (drawRef.current) {
        drawRef.current.delete(feature.id as string);
      }
    }
    setDrawMode(null);
  }, [createDrawing, deleteDrawing, updateDrawing, features, setDrawMode]);

  const handleDrawUpdate = useCallback(async (e: { features: GeoJSON.Feature[] }) => {
    console.log('🔔 DRAW.UPDATE EVENT FIRED!', e.features.length, 'features');
    
    for (const feature of e.features) {
      console.log('Updating feature:', feature.id, feature.geometry.type);
      
      // Update geometry and get fresh feature data from API
      const updated = await updateDrawing(feature.id as string, {
        geometry: feature.geometry,
      });
      
      if (!updated) {
        console.warn('Failed to update feature');
        continue;
      }
      
      console.log('Updated feature returned:', updated.id, updated.properties.drawingType);
      
      // If any boundary line (frontline, attack, defense, etc) was edited, convert old fills to buffer zones
      const boundaryLineTypes = ['frontline', 'attack', 'defense', 'retreat', 'support', 'encirclement'];
      if (boundaryLineTypes.includes(updated.properties.drawingType)) {
        console.log(`⚔️ ${updated.properties.drawingType.toUpperCase()} line edited, creating battle zone...`);
        
        // Get FRESH features from store
        const currentFeatures = useDrawingStore.getState().features;
        
        // Find all fills that INTERSECT with this line (not just explicitly linked)
        const turf = await import('@turf/turf');
        const editedLineFeature = {
          type: 'Feature' as const,
          geometry: feature.geometry,
          properties: {},
        };
        
        // Log all polygon features for debugging
        const allPolygons = currentFeatures.filter(f => 
          f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon'
        );
        console.log(`📊 Total polygons in store: ${allPolygons.length}`);
        allPolygons.forEach(p => {
          console.log(`  - ${p.id}: type=${p.properties.drawingType}, geometry=${p.geometry.type}`);
        });
        
        const affectedFills = currentFeatures.filter(f => {
          // Check for both 'fill' and 'occupation' types (both are occupation zones)
          // EXCLUDE captured zones - they should not be processed
          if (f.properties.drawingType !== 'fill' && f.properties.drawingType !== 'occupation') {
            return false;
          }
          // Skip captured territories - they were already processed
          if (f.id.toString().includes('-captured')) {
            console.log(`  Skipping captured zone: ${f.id}`);
            return false;
          }
          try {
            // Check if line intersects or is within the fill polygon
            const intersects = turf.booleanIntersects(editedLineFeature, f);
            const linkedExplicitly = f.properties.linkedFrontlines?.includes(feature.id as string);
            console.log(`  Checking ${f.id}: intersects=${intersects}, linked=${linkedExplicitly}`);
            return intersects || linkedExplicitly;
          } catch (err) {
            console.warn(`  Error checking ${f.id}:`, err);
            return f.properties.linkedFrontlines?.includes(feature.id as string);
          }
        });
        
        console.log(`Found ${affectedFills.length} occupation zones affected (by intersection or link)`);
        
        for (const fill of affectedFills) {
          try {
            const turf = await import('@turf/turf');
            
            // Split occupation/fill zones by the frontline directly
            // This is simpler and more reliable than recalculating with flood fill
            // Apply to ALL zone types (occupation, fill) for consistent buffer creation
            const shouldSplitByLine = true; // Always use the split approach for buffer creation
            
            if (shouldSplitByLine) {
              console.log('📍 Processing manually drawn occupation zone');
              
              // Get the frontline coordinates
              const lineCoords = feature.geometry.type === 'LineString' 
                ? feature.geometry.coordinates as [number, number][]
                : (feature.geometry as GeoJSON.MultiLineString).coordinates[0] as [number, number][];
              
              if (lineCoords.length < 2) continue;
              
              // Extend the line to cut through the polygon
              const bbox = turf.bbox(fill);
              const bboxWidth = bbox[2] - bbox[0];
              const bboxHeight = bbox[3] - bbox[1];
              const extendDist = Math.max(bboxWidth, bboxHeight) * 3;
              
              const start = lineCoords[0];
              const end = lineCoords[lineCoords.length - 1];
              const dx = end[0] - start[0];
              const dy = end[1] - start[1];
              const len = Math.sqrt(dx * dx + dy * dy);
              if (len === 0) continue;
              const ux = dx / len;
              const uy = dy / len;
              
              // Extended line endpoints
              const extStart: [number, number] = [start[0] - ux * extendDist, start[1] - uy * extendDist];
              const extEnd: [number, number] = [end[0] + ux * extendDist, end[1] + uy * extendDist];
              
              // Perpendicular vector for creating cutting polygons
              const perpX = -uy * extendDist;
              const perpY = ux * extendDist;
              
              // Build extended path
              const extendedPath: [number, number][] = [extStart, ...lineCoords, extEnd];
              
              // Create two half-planes on each side of the frontline
              const rightCoords: [number, number][] = [
                ...extendedPath,
                [extEnd[0] + perpX, extEnd[1] + perpY],
                [extStart[0] + perpX, extStart[1] + perpY],
                extStart
              ];
              
              const leftCoords: [number, number][] = [
                ...extendedPath,
                [extEnd[0] - perpX, extEnd[1] - perpY],
                [extStart[0] - perpX, extStart[1] - perpY],
                extStart
              ];
              
              const rightPoly = turf.polygon([rightCoords]);
              const leftPoly = turf.polygon([leftCoords]);
              
              // Intersect with the fill to get two halves
              let rightHalf: GeoJSON.Feature | null = null;
              let leftHalf: GeoJSON.Feature | null = null;
              
              try {
                rightHalf = turf.intersect(turf.featureCollection([
                  fill as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>, 
                  rightPoly
                ]));
              } catch { /* ignore */ }
              
              try {
                leftHalf = turf.intersect(turf.featureCollection([
                  fill as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>, 
                  leftPoly
                ]));
              } catch { /* ignore */ }
              
              // Determine which half is larger (main occupation) and which is smaller (buffer)
              const rightArea = rightHalf ? turf.area(rightHalf) : 0;
              const leftArea = leftHalf ? turf.area(leftHalf) : 0;
              
              console.log(`Right half: ${(rightArea / 1000000).toFixed(2)} km², Left half: ${(leftArea / 1000000).toFixed(2)} km²`);
              
              if (rightArea > 0 && leftArea > 0) {
                // The smaller part becomes buffer zone
                const mainHalf = rightArea > leftArea ? rightHalf : leftHalf;
                const bufferHalf = rightArea > leftArea ? leftHalf : rightHalf;
                const bufferArea = Math.min(rightArea, leftArea);
                
                // Determine which half-plane the main fill is on
                const mainSidePoly = rightArea > leftArea ? rightPoly : leftPoly;
                
                // Get the faction of this fill zone
                const fillFaction = fill.properties.faction;
                
                // Check if there are existing buffers that should be CONVERTED to captured territory
                // This happens when the line moves back - buffer behind the line becomes faction's territory
                const existingBuffers = useDrawingStore.getState().features.filter(f => 
                  f.properties.drawingType === 'buffer'
                );
                
                console.log(`🔍 Checking ${existingBuffers.length} existing buffers for conversion to ${fillFaction} territory`);
                
                for (const existingBuffer of existingBuffers) {
                  try {
                    const existingBufferFeature = existingBuffer as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
                    
                    // Check if buffer intersects with the MAIN SIDE half-plane (the faction's side of the line)
                    // This works even if the fill zone was shrunk - we check the SIDE of the line, not the fill geometry
                    if (turf.booleanIntersects(existingBufferFeature, mainSidePoly)) {
                      // Get the part of the buffer that is on the main side
                      const bufferOnMainSide = turf.intersect(turf.featureCollection([
                        existingBufferFeature,
                        mainSidePoly
                      ]));
                      
                      if (bufferOnMainSide && turf.area(bufferOnMainSide) > 10000) {
                        const capturedArea = turf.area(bufferOnMainSide) / 1000000;
                        console.log(`🏴 Converting ${capturedArea.toFixed(2)} km² of buffer to ${fillFaction} territory`);
                        
                        // Remove the captured part from the buffer
                        const remainingBuffer = turf.difference(turf.featureCollection([
                          existingBufferFeature,
                          bufferOnMainSide
                        ]));
                        
                        if (remainingBuffer && turf.area(remainingBuffer) > 10000) {
                          await updateDrawing(existingBuffer.id, {
                            geometry: remainingBuffer.geometry,
                          });
                          console.log(`✅ Buffer zone shrunk`);
                        } else {
                          await deleteDrawing(existingBuffer.id);
                          console.log(`✅ Buffer zone completely consumed`);
                        }
                        
                        // Expand the fill zone to include the captured buffer area
                        const currentFill = fill as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
                        const expandedFill = turf.union(turf.featureCollection([
                          currentFill,
                          bufferOnMainSide
                        ]));
                        
                        if (expandedFill) {
                          await updateDrawing(fill.id, {
                            geometry: expandedFill.geometry,
                          });
                          console.log(`✅ ${fillFaction} territory expanded with captured buffer`);
                        }
                      }
                    }
                  } catch (err) {
                    console.warn('Failed to convert buffer to territory:', err);
                  }
                }
                
                // Only create NEW buffer if it's significant (> 0.01 km²)
                if (bufferArea > 10000) {
                  console.log(`🔴 Creating buffer zone: ${(bufferArea / 1000000).toFixed(2)} km²`);
                  
                  // Get remaining buffers after conversion
                  const remainingBuffers = useDrawingStore.getState().features.filter(f => 
                    f.properties.drawingType === 'buffer'
                  );
                  
                  let finalBufferGeometry: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> = bufferHalf as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
                  const buffersToDelete: string[] = [];
                  
                  // Merge with remaining buffers to create one unified buffer
                  for (const existingBuffer of remainingBuffers) {
                    try {
                      const existingBufferFeature = existingBuffer as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
                      // Check if buffers are close enough to merge (intersect or touch)
                      if (turf.booleanIntersects(finalBufferGeometry, existingBufferFeature)) {
                        const merged = turf.union(turf.featureCollection([finalBufferGeometry, existingBufferFeature]));
                        if (merged) {
                          finalBufferGeometry = merged;
                          buffersToDelete.push(existingBuffer.id);
                        }
                      }
                    } catch (err) {
                      console.warn('Failed to merge buffer:', err);
                    }
                  }
                  
                  // Delete old buffers that were merged
                  for (const bufferId of buffersToDelete) {
                    await deleteDrawing(bufferId);
                  }
                  
                  // Create unified buffer zone
                  const bufferId = `buffer-${Date.now()}`;
                  const bufferFeature = {
                    id: bufferId,
                    type: 'Feature' as const,
                    geometry: finalBufferGeometry.geometry,
                    properties: {
                      drawingType: 'buffer' as const,
                      faction: 'contested',
                      color: '#808080',
                      opacity: 0.35,
                      strokeWidth: 2,
                      label: 'Буферна зона',
                      locked: false,
                      tags: [],
                      createdAt: new Date().toISOString(),
                      updatedAt: new Date().toISOString(),
                    },
                  };
                  
                  await createDrawing(bufferFeature);
                  console.log(`✅ Buffer zone created (merged with ${buffersToDelete.length} existing)`);
                  
                  // Update the occupation zone to only include the main half
                  await updateDrawing(fill.id, {
                    geometry: mainHalf!.geometry,
                  });
                  console.log(`✅ Occupation zone updated (buffer removed)`);
                } else {
                  console.log(`⚠️ Buffer area too small: ${(bufferArea / 1000000).toFixed(4)} km²`);
                }
              } else if (rightArea > 0 || leftArea > 0) {
                // Fill is entirely on ONE side of the line (not split)
                // This happens when line moved back to original position
                // Check for existing buffers on the same side and convert them to territory
                
                const fillSidePoly = rightArea > 0 ? rightPoly : leftPoly;
                const fillFaction = fill.properties.faction;
                
                console.log(`📍 Fill entirely on ${rightArea > 0 ? 'right' : 'left'} side, checking buffers for conversion`);
                
                const existingBuffers = useDrawingStore.getState().features.filter(f => 
                  f.properties.drawingType === 'buffer'
                );
                
                console.log(`🔍 Checking ${existingBuffers.length} existing buffers for conversion to ${fillFaction} territory`);
                
                for (const existingBuffer of existingBuffers) {
                  try {
                    const existingBufferFeature = existingBuffer as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
                    
                    // Check if buffer is on the same side as the fill
                    if (turf.booleanIntersects(existingBufferFeature, fillSidePoly)) {
                      // Get the part of buffer on fill's side
                      const bufferOnFillSide = turf.intersect(turf.featureCollection([
                        existingBufferFeature,
                        fillSidePoly
                      ]));
                      
                      if (bufferOnFillSide && turf.area(bufferOnFillSide) > 10000) {
                        const capturedArea = turf.area(bufferOnFillSide) / 1000000;
                        console.log(`🏴 Converting ${capturedArea.toFixed(2)} km² of buffer to ${fillFaction} territory`);
                        
                        // Remove captured part from buffer
                        const remainingBuffer = turf.difference(turf.featureCollection([
                          existingBufferFeature,
                          bufferOnFillSide
                        ]));
                        
                        if (remainingBuffer && turf.area(remainingBuffer) > 10000) {
                          await updateDrawing(existingBuffer.id, {
                            geometry: remainingBuffer.geometry,
                          });
                          console.log(`✅ Buffer zone shrunk`);
                        } else {
                          await deleteDrawing(existingBuffer.id);
                          console.log(`✅ Buffer zone completely consumed`);
                        }
                        
                        // Expand fill to include captured buffer
                        const currentFill = fill as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
                        const expandedFill = turf.union(turf.featureCollection([
                          currentFill,
                          bufferOnFillSide
                        ]));
                        
                        if (expandedFill) {
                          await updateDrawing(fill.id, {
                            geometry: expandedFill.geometry,
                          });
                          console.log(`✅ ${fillFaction} territory expanded with captured buffer`);
                          
                          // Create a new buffer zone along the frontline
                          // This ensures there's always a buffer between opposing zones
                          const lineFeature = {
                            type: 'Feature' as const,
                            geometry: feature.geometry,
                            properties: {}
                          };
                          
                          const lineBufferStrip = turf.buffer(lineFeature, 0.5, { units: 'kilometers' });
                          
                          if (lineBufferStrip) {
                            // Get the part of line buffer that intersects with expanded fill
                            const newBufferArea = turf.intersect(turf.featureCollection([
                              expandedFill,
                              lineBufferStrip as GeoJSON.Feature<GeoJSON.Polygon>
                            ]));
                            
                            if (newBufferArea && turf.area(newBufferArea) > 10000) {
                              console.log(`🔶 Creating new buffer along frontline: ${(turf.area(newBufferArea) / 1000000).toFixed(2)} km²`);
                              
                              // Subtract buffer from expanded fill
                              const fillMinusBuffer = turf.difference(turf.featureCollection([
                                expandedFill,
                                newBufferArea
                              ]));
                              
                              if (fillMinusBuffer && turf.area(fillMinusBuffer) > 10000) {
                                await updateDrawing(fill.id, {
                                  geometry: fillMinusBuffer.geometry,
                                });
                                
                                // Create buffer zone
                                const newBufferId = `buffer-${Date.now()}`;
                                await createDrawing({
                                  id: newBufferId,
                                  type: 'Feature' as const,
                                  geometry: newBufferArea.geometry,
                                  properties: {
                                    drawingType: 'buffer' as const,
                                    faction: 'contested',
                                    color: '#808080',
                                    opacity: 0.35,
                                    strokeWidth: 2,
                                    label: 'Буферна зона',
                                    locked: false,
                                    tags: [],
                                    createdAt: new Date().toISOString(),
                                    updatedAt: new Date().toISOString(),
                                  },
                                });
                                console.log(`✅ New buffer zone created along frontline`);
                              }
                            }
                          }
                        }
                      }
                    }
                  } catch (err) {
                    console.warn('Failed to convert buffer to territory:', err);
                  }
                }
              } else {
                // Fallback: line doesn't intersect with fill at all
                // Create buffer zone around the line and intersect with occupation zone
                console.log('📍 Line does not intersect polygon, trying buffer approach');
                
                try {
                  // Create a buffer around the line (500 meters)
                  const lineFeature = {
                    type: 'Feature' as const,
                    geometry: feature.geometry,
                    properties: {}
                  };
                  
                  const lineBuffer = turf.buffer(lineFeature, 0.5, { units: 'kilometers' });
                  
                  if (lineBuffer) {
                    // Intersect buffer with occupation zone
                    const bufferFromLine = turf.intersect(turf.featureCollection([
                      fill as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>,
                      lineBuffer as GeoJSON.Feature<GeoJSON.Polygon>
                    ]));
                    
                    if (bufferFromLine) {
                      const bufferAreaCalc = turf.area(bufferFromLine);
                      
                      if (bufferAreaCalc > 10000) {
                        console.log(`🔴 Creating buffer from line: ${(bufferAreaCalc / 1000000).toFixed(2)} km²`);
                        
                        const bufferId = `buffer-${Date.now()}`;
                        const bufferFeature = {
                          id: bufferId,
                          type: 'Feature' as const,
                          geometry: bufferFromLine.geometry,
                          properties: {
                            drawingType: 'buffer' as const,
                            faction: 'contested',
                            color: '#808080',
                            opacity: 0.35,
                            strokeWidth: 2,
                            label: 'Буферна зона',
                            locked: false,
                            tags: [],
                            createdAt: new Date().toISOString(),
                            updatedAt: new Date().toISOString(),
                          },
                        };
                        
                        await createDrawing(bufferFeature);
                        console.log(`✅ Buffer zone created from line buffer`);
                        
                        // Subtract buffer from occupation zone
                        const newFill = turf.difference(turf.featureCollection([
                          fill as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>,
                          bufferFromLine as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>
                        ]));
                        
                        if (newFill && turf.area(newFill) > 10000) {
                          await updateDrawing(fill.id, {
                            geometry: newFill.geometry,
                          });
                          console.log(`✅ Occupation zone updated (buffer area removed)`);
                        }
                      } else {
                        console.log(`⚠️ Buffer area too small: ${(bufferAreaCalc / 1000000).toFixed(4)} km²`);
                      }
                    } else {
                      console.log('⚠️ Line buffer does not intersect with occupation zone');
                    }
                  }
                } catch (err) {
                  console.warn('Buffer approach failed:', err);
                }
              }
              continue; // Skip the flood fill approach for manually drawn zones
            }
            
            // For fill zones created with flood fill tool, use the original approach
            // Get all frontlines that this fill depends on (with updated geometry)
            const frontlineIds = fill.properties.linkedFrontlines || [];
            let frontlineFeatures = currentFeatures.filter(f => 
              frontlineIds.includes(f.id) && 
              (f.geometry.type === 'LineString' || f.geometry.type === 'MultiLineString')
            ).map(f => {
              // Use updated geometry if this is the edited line
              if (f.id === feature.id) {
                return { ...f, geometry: feature.geometry };
              }
              return f;
            }) as unknown as GeoJSON.Feature<GeoJSON.LineString | GeoJSON.MultiLineString>[];
            
            // If fill was found by intersection but not explicitly linked, use the edited line
            if (frontlineFeatures.length === 0) {
              frontlineFeatures = [{
                type: 'Feature',
                id: feature.id,
                geometry: feature.geometry as GeoJSON.LineString | GeoJSON.MultiLineString,
                properties: updated.properties,
              }] as GeoJSON.Feature<GeoJSON.LineString | GeoJSON.MultiLineString>[];
              console.log('Using edited line directly (fill not explicitly linked)');
            }
            
            // Find a point GUARANTEED to be inside the polygon
            const pointOnSurface = turf.pointOnFeature(fill);
            const clickPoint: [number, number] = pointOnSurface.geometry.coordinates as [number, number];
            console.log(`Using point on surface: [${clickPoint[0].toFixed(4)}, ${clickPoint[1].toFixed(4)}]`);
            
            // Recalculate fill with NEW frontline position
            const { getFloodFillPolygon } = await import('../../lib/floodFill');
            const newFillPolygon = await getFloodFillPolygon(clickPoint, frontlineFeatures);
            
            if (newFillPolygon) {
              // Check if geometry actually changed (frontline moved)
              const oldArea = turf.area(fill);
              const newArea = turf.area(newFillPolygon);
              const areaDiff = Math.abs(newArea - oldArea);
              const changePercent = (areaDiff / oldArea) * 100;
              
              console.log(`📊 Area change: ${(areaDiff / 1000000).toFixed(2)} km² (${changePercent.toFixed(1)}%)`);
              console.log(`📐 Old area: ${(oldArea / 1000000).toFixed(2)} km², New area: ${(newArea / 1000000).toFixed(2)} km²`);
              console.log(`📐 Direction: ${newArea < oldArea ? 'FORWARD (shrinking)' : 'BACK (expanding)'}`);
              
              if (areaDiff > 10000) { // If area changed by more than 0.01 km² (10000 m²)
                const existingBuffers = currentFeatures.filter(f => 
                  f.properties.drawingType === 'buffer'
                );
                console.log(`Existing buffers: ${existingBuffers.length}`);
                
                if (newArea < oldArea) {
                  // FORWARD: Occupation shrinks - create buffer from lost area
                  // BUT if advancing far, part of existing buffer becomes captured territory
                  console.log('Direction: FORWARD (occupation shrinking)');
                  
                  const lostArea = turf.difference(
                    turf.featureCollection([
                      fill as GeoJSON.Feature<GeoJSON.Polygon>,
                      newFillPolygon as GeoJSON.Feature<GeoJSON.Polygon>
                    ])
                  );
                  
                  // Get the faction of the frontline (the advancing side)
                  const advancingFaction = updated.properties.faction;
                  const advancingColor = updated.properties.color || '#3b82f6';
                  
                  // Check if there are existing buffers that should be converted to captured territory
                  // This happens when the line moves far forward - buffer behind the new line becomes captured
                  const CAPTURE_THRESHOLD = 0.5; // km² - if buffer area behind line exceeds this, convert to captured
                  
                  for (const existingBuffer of existingBuffers) {
                    try {
                      // Find the part of existing buffer that is NOW on the advancing faction's side
                      // (behind the new frontline position)
                      const bufferBehindLine = turf.difference(turf.featureCollection([
                        existingBuffer as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>,
                        lostArea || turf.polygon([[[0,0],[0,0],[0,0],[0,0]]]) // Subtract the new buffer area
                      ]));
                      
                      if (bufferBehindLine) {
                        // Check if this buffer intersects with the advancing faction's territory
                        const advancingOccupations = currentFeatures.filter(f => 
                          (f.properties.drawingType === 'occupation' || f.properties.drawingType === 'fill') &&
                          f.properties.faction === advancingFaction
                        );
                        
                        for (const advOcc of advancingOccupations) {
                          try {
                            if (turf.booleanIntersects(bufferBehindLine, advOcc)) {
                              // Part of buffer touches advancing faction's territory
                              // Check buffer that's adjacent (within small distance)
                              const bufferedOcc = turf.buffer(advOcc, 0.5, { units: 'kilometers' });
                              const adjacentBuffer = bufferedOcc ? turf.intersect(turf.featureCollection([
                                existingBuffer as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>,
                                bufferedOcc as GeoJSON.Feature<GeoJSON.Polygon>
                              ])) : null;
                              
                              const captureArea = adjacentBuffer ? turf.area(adjacentBuffer) / 1000000 : 0; // km²
                              
                              if (captureArea > CAPTURE_THRESHOLD) {
                                console.log(`🏴 Converting ${captureArea.toFixed(2)} km² of buffer to ${advancingFaction} territory`);
                                
                                // Create new captured territory from the adjacent buffer
                                const capturedId = `occupation-${Date.now()}-captured`;
                                await createDrawing({
                                  id: capturedId,
                                  type: 'Feature' as const,
                                  geometry: adjacentBuffer!.geometry,
                                  properties: {
                                    drawingType: 'occupation' as const,
                                    faction: advancingFaction,
                                    color: advancingColor,
                                    opacity: 0.4,
                                    strokeWidth: 2,
                                    label: 'Захоплена територія',
                                    locked: false,
                                    tags: [],
                                    createdAt: new Date().toISOString(),
                                    updatedAt: new Date().toISOString(),
                                  },
                                });
                                
                                // Subtract captured area from buffer
                                const remainingBuffer = turf.difference(turf.featureCollection([
                                  existingBuffer as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>,
                                  adjacentBuffer as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>
                                ]));
                                
                                if (remainingBuffer && turf.area(remainingBuffer) > 10000) {
                                  await updateDrawing(existingBuffer.id, {
                                    geometry: remainingBuffer.geometry,
                                  });
                                  console.log(`✅ Buffer zone reduced after capture`);
                                } else {
                                  await deleteDrawing(existingBuffer.id);
                                  console.log(`✅ Buffer zone fully captured`);
                                }
                              }
                            }
                          } catch (err) {
                            console.warn('Failed to check buffer capture:', err);
                          }
                        }
                      }
                    } catch (err) {
                      console.warn('Failed to process buffer for capture:', err);
                    }
                  }
                  
                  if (lostArea && turf.area(lostArea) > 10000) {
                    console.log(`🔴 Creating buffer zone from lost area: ${(turf.area(lostArea) / 1000000).toFixed(2)} km²`);
                    
                    // Merge with existing buffers if they intersect
                    let finalBufferGeometry: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> = lostArea;
                    const buffersToDelete: string[] = [];
                    
                    // Get fresh buffers (some may have been modified above)
                    const freshBuffers = useDrawingStore.getState().features.filter(f => 
                      f.properties.drawingType === 'buffer'
                    );
                    
                    for (const existingBuffer of freshBuffers) {
                      try {
                        if (turf.booleanIntersects(lostArea, existingBuffer)) {
                          const merged = turf.union(turf.featureCollection([
                            finalBufferGeometry,
                            existingBuffer as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>
                          ]));
                          if (merged) {
                            finalBufferGeometry = merged;
                            buffersToDelete.push(existingBuffer.id);
                          }
                        }
                      } catch (err) {
                        console.warn('Failed to merge buffer:', err);
                      }
                    }
                    
                    // Delete merged buffers
                    for (const bufferId of buffersToDelete) {
                      await deleteDrawing(bufferId);
                    }
                    
                    // Create new buffer zone
                    const bufferId = `buffer-${Date.now()}`;
                    await createDrawing({
                      id: bufferId,
                      type: 'Feature' as const,
                      geometry: finalBufferGeometry.geometry,
                      properties: {
                        drawingType: 'buffer' as const,
                        faction: 'contested',
                        color: '#808080',
                        opacity: 0.35,
                        strokeWidth: 2,
                        label: 'Зона бойових дій',
                        locked: false,
                        tags: [],
                        createdAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString(),
                      },
                    });
                    console.log(`✅ Buffer zone created`);
                  }
                  
                  // Update occupation zone to new (smaller) geometry
                  await updateDrawing(fill.id, {
                    geometry: newFillPolygon.geometry,
                  });
                  console.log(`✅ Occupation zone shrunk`);
                  
                } else {
                  // BACK: Line retreats - the faction that owned the frontline is retreating
                  // Buffer zones BEHIND the new line position should become CAPTURED TERRITORY
                  // A new unified buffer zone should be created IN FRONT of the new line
                  console.log('Direction: BACK (line retreating)');
                  
                  const gainedArea = turf.difference(
                    turf.featureCollection([
                      newFillPolygon as GeoJSON.Feature<GeoJSON.Polygon>,
                      fill as GeoJSON.Feature<GeoJSON.Polygon>
                    ])
                  );
                  
                  // The retreating faction (owner of the fill being expanded)
                  const retreatingFaction = fill.properties.faction;
                  
                  // Find the advancing (enemy) faction
                  const enemyOccupations = currentFeatures.filter(f => 
                    (f.properties.drawingType === 'occupation' || f.properties.drawingType === 'fill') &&
                    f.properties.faction !== retreatingFaction &&
                    f.properties.faction !== 'contested'
                  );
                  
                  // Get the advancing faction info (the one pushing the line back)
                  const advancingFaction = enemyOccupations.length > 0 ? enemyOccupations[0].properties.faction : 'blue';
                  const advancingColor = enemyOccupations.length > 0 ? enemyOccupations[0].properties.color : '#3b82f6';
                  
                  console.log(`Retreating: ${retreatingFaction}, Advancing: ${advancingFaction}`);
                  
                  // STEP 1: Convert ALL existing buffer zones that are now BEHIND the line
                  // (on the advancing faction's side) to captured territory
                  let totalCapturedGeometry: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> | null = null;
                  const buffersToConvert: string[] = [];
                  
                  for (const existingBuffer of existingBuffers) {
                    try {
                      // Check if buffer intersects with the gained area (meaning it's now behind the line)
                      // Or if buffer intersects with advancing faction's territory
                      const bufferIntersectsGained = gainedArea && turf.booleanIntersects(existingBuffer, gainedArea);
                      
                      // Also check if buffer is adjacent to any advancing faction's occupation
                      let bufferTouchesAdvancing = false;
                      for (const advOcc of enemyOccupations) {
                        if (turf.booleanIntersects(existingBuffer, advOcc)) {
                          bufferTouchesAdvancing = true;
                          break;
                        }
                      }
                      
                      if (bufferIntersectsGained || bufferTouchesAdvancing) {
                        // This buffer should become captured territory
                        buffersToConvert.push(existingBuffer.id);
                        
                        if (!totalCapturedGeometry) {
                          totalCapturedGeometry = existingBuffer as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
                        } else {
                          const bufferToMerge = existingBuffer as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
                          const mergedCapture: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> | null = turf.union(turf.featureCollection([
                            totalCapturedGeometry,
                            bufferToMerge
                          ]));
                          if (mergedCapture) {
                            totalCapturedGeometry = mergedCapture;
                          }
                        }
                      }
                    } catch (err) {
                      console.warn('Failed to check buffer for capture:', err);
                    }
                  }
                  
                  // Delete buffers that will be converted and create captured territory
                  if (totalCapturedGeometry && buffersToConvert.length > 0) {
                    const capturedAreaSize = turf.area(totalCapturedGeometry) / 1000000;
                    console.log(`🏴 Converting ${capturedAreaSize.toFixed(2)} km² of buffer to ${advancingFaction} captured territory`);
                    
                    // Delete old buffers
                    for (const bufferId of buffersToConvert) {
                      await deleteDrawing(bufferId);
                    }
                    
                    // Create captured territory
                    const capturedId = `occupation-${Date.now()}-captured`;
                    await createDrawing({
                      id: capturedId,
                      type: 'Feature' as const,
                      geometry: totalCapturedGeometry.geometry,
                      properties: {
                        drawingType: 'occupation' as const,
                        faction: advancingFaction,
                        color: advancingColor,
                        opacity: 0.4,
                        strokeWidth: 2,
                        label: 'Захоплена територія',
                        locked: false,
                        tags: [],
                        createdAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString(),
                      },
                    });
                    console.log(`✅ Captured territory created for ${advancingFaction}`);
                  }
                  
                  // STEP 2: Create a UNIFIED buffer zone IN FRONT of the new line position
                  // This is the gained area (territory the retreating faction abandoned)
                  if (gainedArea && turf.area(gainedArea) > 10000) {
                    const gainedAreaSize = turf.area(gainedArea) / 1000000;
                    console.log(`🔶 Creating unified buffer zone IN FRONT of line: ${gainedAreaSize.toFixed(2)} km²`);
                    
                    // Merge with any remaining buffers that weren't converted
                    const remainingBuffers = useDrawingStore.getState().features.filter(f => 
                      f.properties.drawingType === 'buffer'
                    );
                    
                    let finalBufferGeometry: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> = gainedArea;
                    const buffersToMerge: string[] = [];
                    
                    for (const remainingBuffer of remainingBuffers) {
                      try {
                        // Merge ALL remaining buffers into one unified buffer
                        const merged = turf.union(turf.featureCollection([
                          finalBufferGeometry,
                          remainingBuffer as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>
                        ]));
                        if (merged) {
                          finalBufferGeometry = merged;
                          buffersToMerge.push(remainingBuffer.id);
                        }
                      } catch (err) {
                        console.warn('Failed to merge buffer:', err);
                      }
                    }
                    
                    // Delete merged buffers
                    for (const bufferId of buffersToMerge) {
                      await deleteDrawing(bufferId);
                    }
                    
                    // Create new unified buffer zone
                    const bufferId = `buffer-${Date.now()}`;
                    await createDrawing({
                      id: bufferId,
                      type: 'Feature' as const,
                      geometry: finalBufferGeometry.geometry,
                      properties: {
                        drawingType: 'buffer' as const,
                        faction: 'contested',
                        color: '#808080',
                        opacity: 0.35,
                        strokeWidth: 2,
                        label: 'Буферна зона',
                        locked: false,
                        tags: [],
                        createdAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString(),
                      },
                    });
                    console.log(`✅ Unified buffer zone created in front of line`);
                  }
                  
                  // STEP 3: Cut enemy occupation zones in the gained area
                  for (const enemyOcc of enemyOccupations) {
                    try {
                      if (gainedArea && turf.booleanIntersects(gainedArea, enemyOcc)) {
                        const remainingEnemy = turf.difference(turf.featureCollection([
                          enemyOcc as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>,
                          gainedArea
                        ]));
                        
                        if (remainingEnemy && turf.area(remainingEnemy) > 10000) {
                          await updateDrawing(enemyOcc.id, {
                            geometry: remainingEnemy.geometry,
                          });
                          console.log(`✅ Enemy occupation zone cut by buffer`);
                        } else {
                          await deleteDrawing(enemyOcc.id);
                          console.log(`✅ Enemy occupation zone consumed`);
                        }
                      }
                    } catch (err) {
                      console.warn('Failed to cut enemy occupation:', err);
                    }
                  }
                  
                  // Update occupation zone to new (larger) geometry
                  await updateDrawing(fill.id, {
                    geometry: newFillPolygon.geometry,
                  });
                  console.log(`✅ Occupation zone expanded`);
                }
              } else {
                console.log(`⚠️ Movement too small: ${changePercent.toFixed(1)}% change`);
              }
            }
          } catch (err) {
            console.warn('Failed to process linked fill:', fill.id, err);
          }
        }
      }
    }
  }, [updateDrawing, createDrawing, deleteDrawing, features]);

  const handleDrawDelete = useCallback(async (e: { features: GeoJSON.Feature[] }) => {
    for (const feature of e.features) {
      await deleteDrawing(feature.id as string);
    }
  }, [deleteDrawing]);

  return (
    <div ref={mapContainerRef} className="absolute inset-0" />
  );
}

function loadExistingFeatures(map: maplibregl.Map, features: DrawingFeature[]) {
  // Add arrow head image - clean chevron design
  if (!map.hasImage('arrow-head')) {
    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    
    // Draw a clean chevron arrow (>)
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(size * 0.25, size * 0.2);
    ctx.lineTo(size * 0.75, size * 0.5);
    ctx.lineTo(size * 0.25, size * 0.8);
    ctx.stroke();
    
    const imageData = ctx.getImageData(0, 0, size, size);
    map.addImage('arrow-head', imageData, { sdf: true });
  }
  
  // Add large arrow marker for placing on map
  if (!map.hasImage('marker-arrow_marker')) {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    
    // Draw large directional arrow
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(size * 0.5, size * 0.1);
    ctx.lineTo(size * 0.9, size * 0.5);
    ctx.lineTo(size * 0.65, size * 0.5);
    ctx.lineTo(size * 0.65, size * 0.9);
    ctx.lineTo(size * 0.35, size * 0.9);
    ctx.lineTo(size * 0.35, size * 0.5);
    ctx.lineTo(size * 0.1, size * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    
    const imageData = ctx.getImageData(0, 0, size, size);
    map.addImage('marker-arrow_marker', imageData, { sdf: true });
  }

  // MILGRAPHICS: Add tactical attack arrow icon for symbol layer
  if (!map.hasImage('attack-arrow-icon')) {
    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    
    // Military-style arrowhead pointing RIGHT (0 degrees)
    // Will be rotated by icon-rotate based on heading
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(size, size / 2);         // Tip (right)
    ctx.lineTo(0, 0);                    // Top-left
    ctx.lineTo(size * 0.25, size / 2);  // Notch
    ctx.lineTo(0, size);                 // Bottom-left
    ctx.closePath();
    ctx.fill();
    
    const arrowImageData = ctx.getImageData(0, 0, size, size);
    map.addImage('attack-arrow-icon', arrowImageData, { sdf: true });
  }

  // Add source for user drawings
  if (!map.getSource('user-drawings')) {
    // Sort features: nuclear zones by zIndex (low first = large zones behind), others by time
    const sortedFeatures = [...features].sort((a, b) => {
      const aIsNuclear = a.properties.drawingType === 'nuclear_zone';
      const bIsNuclear = b.properties.drawingType === 'nuclear_zone';
      
      // Nuclear zones sorted by zIndex (0 = largest = render first/behind)
      if (aIsNuclear && bIsNuclear) {
        // Same blast group: sort by zIndex
        if (a.properties.blastGroupId === b.properties.blastGroupId) {
          return (a.properties.zIndex || 0) - (b.properties.zIndex || 0);
        }
        // Different blast groups: sort by creation time
        const aTime = new Date(a.properties.createdAt || 0).getTime();
        const bTime = new Date(b.properties.createdAt || 0).getTime();
        return aTime - bTime;
      }
      
      // Nuclear zones render before other features
      if (aIsNuclear && !bIsNuclear) return -1;
      if (!aIsNuclear && bIsNuclear) return 1;
      
      // Non-nuclear: sort by updatedAt
      const aTime = new Date(a.properties.updatedAt || a.properties.createdAt || 0).getTime();
      const bTime = new Date(b.properties.updatedAt || b.properties.createdAt || 0).getTime();
      return aTime - bTime;
    });
    
    // Generate derived polygon geometry for circle zones (center + radius → polygon)
    // Uses full geometry pipeline: base → sector → country split → filter → eraser
    const processedFeatures = sortedFeatures.flatMap(f => {
      // Circle zones: derive polygon from center + radius with advanced features
      if (f.properties.drawingType === 'circle_zone' && f.properties.centerLng && f.properties.centerLat && f.properties.radiusMeters) {
        
        // SECTORIZED ZONE: render each country sector as separate feature
        if (f.properties.isSectorized && f.properties.sectors && f.properties.sectors.length > 0) {
          return f.properties.sectors
            .filter(sector => sector.enabled) // Only render enabled sectors
            .map((sector, index) => ({
              type: 'Feature' as const,
              id: sector.id,
              geometry: sector.geometry,
              properties: {
                ...f.properties,
                sectorId: sector.id,
                sectorIndex: index,
                countryCode: sector.countryCode,
                countryName: sector.countryName,
                parentZoneId: f.id,
                isSectorPiece: true,
              },
            }));
        }
        
        // REGULAR CIRCLE ZONE: derive from center + radius
        const center: [number, number] = [f.properties.centerLng, f.properties.centerLat];
        const radiusMeters = f.properties.radiusMeters;
        
        // Step 1: Generate base geometry (circle or sector)
        const baseGeometry = generateBaseGeometry({
          center,
          radiusMeters,
          sector: f.properties.sectorEnabled ? {
            enabled: true,
            startAngleDeg: f.properties.sectorStartAngle ?? 0,
            endAngleDeg: f.properties.sectorEndAngle ?? 90,
          } : undefined,
        });
        
        // Step 2: Apply eraser subtractions if any
        let finalGeometry: GeoJSON.Polygon | GeoJSON.MultiPolygon | null = baseGeometry;
        if (f.properties.subtractions && f.properties.subtractions.length > 0) {
          finalGeometry = applySubtractions(baseGeometry, f.properties.subtractions);
        }
        
        if (!finalGeometry) {
          return []; // Zone was completely erased
        }
        
        return [{
          type: 'Feature' as const,
          id: f.id,
          geometry: finalGeometry,
          properties: f.properties,
        }];
      }
      return [{
        type: 'Feature' as const,
        id: f.id,
        geometry: f.geometry,
        properties: f.properties,
      }];
    });
    
    map.addSource('user-drawings', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: processedFeatures,
      },
    });

    // Fill layer for occupation zones, circle zones, and nuclear zones
    map.addLayer({
      id: 'user-drawings-fill',
      type: 'fill',
      source: 'user-drawings',
      filter: ['all',
        ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
        ['in', ['get', 'drawingType'], ['literal', ['occupation', 'fill', 'buffer', 'circle_zone', 'nuclear_zone']]]
      ],
      paint: {
        'fill-color': ['get', 'color'],
        'fill-opacity': ['get', 'opacity'],
      },
    });
    
    // Nuclear zone outline layer - color per zone type
    map.addLayer({
      id: 'nuclear-zone-outline',
      type: 'line',
      source: 'user-drawings',
      filter: ['all',
        ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
        ['==', ['get', 'drawingType'], 'nuclear_zone']
      ],
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['coalesce', ['get', 'strokeWidth'], 2],
        'line-opacity': 0.9,
      },
    });
    
    // Nuclear zone dashed outline (for dashed/dotted zones)
    map.addLayer({
      id: 'nuclear-zone-outline-dashed',
      type: 'line',
      source: 'user-drawings',
      filter: ['all',
        ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
        ['==', ['get', 'drawingType'], 'nuclear_zone'],
        ['==', ['get', 'strokeStyle'], 'dashed']
      ],
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['coalesce', ['get', 'strokeWidth'], 2],
        'line-opacity': 0.9,
        'line-dasharray': [4, 2],
      },
    });
    
    // Nuclear zone dotted outline
    map.addLayer({
      id: 'nuclear-zone-outline-dotted',
      type: 'line',
      source: 'user-drawings',
      filter: ['all',
        ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
        ['==', ['get', 'drawingType'], 'nuclear_zone'],
        ['==', ['get', 'strokeStyle'], 'dotted']
      ],
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['coalesce', ['get', 'strokeWidth'], 1],
        'line-opacity': 0.7,
        'line-dasharray': [1, 2],
      },
    });
    
    // Circle zone outline layer
    map.addLayer({
      id: 'circle-zone-outline',
      type: 'line',
      source: 'user-drawings',
      filter: ['all',
        ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
        ['==', ['get', 'drawingType'], 'circle_zone']
      ],
      paint: {
        'line-color': ['get', 'color'],
        'line-width': 2,
        'line-opacity': 0.8,
      },
    });
    
    // Circle zone center points for name labels
    const circleZoneCenters = processedFeatures
      .filter(f => f.properties.drawingType === 'circle_zone' && f.properties.centerLng && f.properties.centerLat)
      .map(f => ({
        type: 'Feature' as const,
        id: `${f.id}-center`,
        geometry: {
          type: 'Point' as const,
          coordinates: [Number(f.properties.centerLng), Number(f.properties.centerLat)] as [number, number]
        },
        properties: {
          id: f.id as string,
          label: f.properties.label || 'Зона',
          radiusMeters: f.properties.radiusMeters || 0,
        }
      }));
    
    if (circleZoneCenters.length > 0) {
      map.addSource('circle-zone-centers', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: circleZoneCenters
        }
      });
      
      // Circle zone name labels at center
      map.addLayer({
        id: 'circle-zone-labels',
        type: 'symbol',
        source: 'circle-zone-centers',
        layout: {
          'text-field': ['get', 'label'],
          'text-size': 14,
          'text-anchor': 'center',
          'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
          'text-allow-overlap': false,
        },
        paint: {
          'text-color': '#333333',
          'text-halo-color': '#ffffff',
          'text-halo-width': 2,
        },
      });
    }
    
    // Nuclear detonation center points source - deduplicate by blastGroupId
    const seenBlastGroups = new Set<string>();
    const nuclearCenters = sortedFeatures
      .filter(f => {
        if (f.properties.drawingType !== 'nuclear_zone') return false;
        if (f.properties.centerLng === undefined || f.properties.centerLat === undefined) return false;
        const groupId = f.properties.blastGroupId || f.id;
        if (seenBlastGroups.has(groupId)) return false;
        seenBlastGroups.add(groupId);
        return true;
      })
      .map(f => ({
        type: 'Feature' as const,
        id: `${f.id}-center`,
        geometry: {
          type: 'Point' as const,
          coordinates: [Number(f.properties.centerLng), Number(f.properties.centerLat)] as [number, number]
        },
        properties: {
          id: f.id as string,
          yield: f.properties.nuclearYield || 15,
          label: f.properties.label || 'Ядерний удар'
        }
      }));
    
    if (nuclearCenters.length > 0) {
      map.addSource('nuclear-centers', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: nuclearCenters
        }
      });
      
      // Fireball glow effect - DeepState yellow style
      map.addLayer({
        id: 'nuclear-fireball-glow',
        type: 'circle',
        source: 'nuclear-centers',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'],
            5, 12,
            10, 30,
            15, 80
          ],
          'circle-color': '#fcd34d',
          'circle-opacity': 0.5,
          'circle-blur': 0.6
        }
      });
      
      // Inner fireball core - bright yellow
      map.addLayer({
        id: 'nuclear-fireball-core',
        type: 'circle',
        source: 'nuclear-centers',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'],
            5, 6,
            10, 15,
            15, 40
          ],
          'circle-color': '#fef08a',
          'circle-opacity': 0.9,
          'circle-blur': 0.2
        }
      });
      
      // Small center dot
      map.addLayer({
        id: 'nuclear-center-dot',
        type: 'circle',
        source: 'nuclear-centers',
        paint: {
          'circle-radius': 4,
          'circle-color': '#854d0e',
          'circle-stroke-color': '#fef08a',
          'circle-stroke-width': 2
        }
      });
    }
    
    // Nuclear zone labels source
    const nuclearZoneLabels = sortedFeatures
      .filter(f => f.properties.drawingType === 'nuclear_zone' && f.properties.label)
      .map(f => {
        const coords = (f.geometry as GeoJSON.Polygon).coordinates[0];
        // Get rightmost point of the circle for label placement
        let rightmost = coords[0];
        for (const coord of coords) {
          if (coord[0] > rightmost[0]) {
            rightmost = coord;
          }
        }
        return {
          type: 'Feature' as const,
          id: `${f.id}-label`,
          geometry: {
            type: 'Point' as const,
            coordinates: rightmost as [number, number]
          },
          properties: {
            label: f.properties.label,
            color: f.properties.color,
            radiusKm: f.properties.radiusKm
          }
        };
      });
    
    if (nuclearZoneLabels.length > 0) {
      map.addSource('nuclear-zone-labels', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: nuclearZoneLabels
        }
      });
      
      // Zone label text
      map.addLayer({
        id: 'nuclear-zone-label-text',
        type: 'symbol',
        source: 'nuclear-zone-labels',
        layout: {
          'text-field': ['get', 'label'],
          'text-size': 11,
          'text-anchor': 'left',
          'text-offset': [0.5, 0],
          'text-max-width': 20,
          'text-allow-overlap': false
        },
        paint: {
          'text-color': '#1f2937',
          'text-halo-color': '#ffffff',
          'text-halo-width': 1.5
        }
      });
    }

    // TACTICAL ARROW TIPS - Point features for symbol layer
    // Arrowheads are rendered as SYMBOLS, NOT polygons
    // Compute proper geographic bearing between two points
    const computeBearing = (a: GeoJSON.Position, b: GeoJSON.Position): number => {
      const toRad = (d: number) => d * Math.PI / 180;
      const toDeg = (r: number) => r * 180 / Math.PI;
      
      const lng1 = toRad(a[0]);
      const lat1 = toRad(a[1]);
      const lng2 = toRad(b[0]);
      const lat2 = toRad(b[1]);
      
      const y = Math.sin(lng2 - lng1) * Math.cos(lat2);
      const x = Math.cos(lat1) * Math.sin(lat2) - 
                Math.sin(lat1) * Math.cos(lat2) * Math.cos(lng2 - lng1);
      
      return (toDeg(Math.atan2(y, x)) + 360) % 360;
    };

    // TACTICAL ARROW TIPS - Point features for symbol layer
    const arrowTipFeatures: GeoJSON.Feature[] = sortedFeatures
      .filter(f => (f.properties.drawingType === 'attack_arrow' || f.properties.drawingType === 'retreat_arrow') && f.geometry.type === 'LineString')
      .map(f => {
        const coords = (f.geometry as GeoJSON.LineString).coordinates;
        if (coords.length < 2) return null;
        
        const isRetreat = f.properties.drawingType === 'retreat_arrow';
        
        // Both arrows: tip at END of line, prev is second-to-last point
        const tip = coords[coords.length - 1];
        const prev = coords[coords.length - 2];
        
        // Compute proper geographic bearing from prev to tip
        // Geographic bearing: 0° = North, 90° = East
        const geoBearing = computeBearing(prev, tip);
        
        // Convert to icon rotation: icon points RIGHT (east = 0°)
        // So subtract 90° to convert from geo bearing to icon rotation
        // Geographic 90° (east) → icon 0° (right) ✓
        let heading = (geoBearing - 90 + 360) % 360;
        
        // retreat_arrow: flip direction by +180°
        if (isRetreat) {
          heading = (heading + 180) % 360;
        }
        
        console.log('ARROW', { type: f.properties.drawingType, geoBearing, heading, from: prev, to: tip });
        
        return {
          type: 'Feature',
          id: `${f.id}-tip`,
          geometry: {
            type: 'Point',
            coordinates: tip
          },
          properties: {
            color: f.properties.color,
            heading: heading
          }
        } as GeoJSON.Feature;
      })
      .filter((f): f is GeoJSON.Feature => f !== null);
    
    map.addSource('tactical-arrow-tips', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: arrowTipFeatures
      }
    });

    // Arrowhead SYMBOL layer - milgraphics style
    // Uses icon-rotate for proper orientation
    map.addLayer({
      id: 'tactical-arrow-symbol',
      type: 'symbol',
      source: 'tactical-arrow-tips',
      layout: {
        'icon-image': 'attack-arrow-icon',
        'icon-size': 0.8,
        'icon-rotate': ['get', 'heading'],
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true
      },
      paint: {
        'icon-color': ['get', 'color'],
        'icon-opacity': 1
      }
    });

    // Buffer zones layer - rendered ON TOP of occupation zones
    map.addLayer({
      id: 'user-drawings-buffer',
      type: 'fill',
      source: 'user-drawings',
      filter: ['all',
        ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
        ['==', ['get', 'drawingType'], 'buffer']
      ],
      paint: {
        'fill-color': '#808080',
        'fill-opacity': 0.5,
      },
    });

    // Buffer zone outline - visible dashed line
    map.addLayer({
      id: 'user-drawings-buffer-outline',
      type: 'line',
      source: 'user-drawings',
      filter: ['all',
        ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
        ['==', ['get', 'drawingType'], 'buffer']
      ],
      paint: {
        'line-color': '#666666',
        'line-width': 2,
        'line-dasharray': [4, 2],
      },
    });

    // Line layer for polygon outlines (including MultiPolygon) - hidden (MapboxDraw handles stroke during editing)
    map.addLayer({
      id: 'user-drawings-polygon-stroke',
      type: 'line',
      source: 'user-drawings',
      filter: ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
      paint: {
        'line-color': ['get', 'color'],
        'line-width': 0,
        'line-opacity': 0,
      },
    });

    // Line layer for regular LineStrings (except bombardment and attack_arrow)
    map.addLayer({
      id: 'user-drawings-line',
      type: 'line',
      source: 'user-drawings',
      filter: ['all',
        ['==', ['geometry-type'], 'LineString'],
        ['!=', ['get', 'drawingType'], 'bombardment'],
        ['!=', ['get', 'drawingType'], 'attack_arrow'],
        ['!=', ['get', 'drawingType'], 'retreat_arrow']
      ],
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['get', 'strokeWidth'],
        'line-opacity': ['get', 'opacity'],
      },
    });

    // TACTICAL ARROW BODY - special styling with rounded caps/joins
    map.addLayer({
      id: 'tactical-arrow-body',
      type: 'line',
      source: 'user-drawings',
      filter: ['all',
        ['==', ['geometry-type'], 'LineString'],
        ['in', ['get', 'drawingType'], ['literal', ['attack_arrow', 'retreat_arrow']]]
      ],
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['*', ['get', 'strokeWidth'], 2],  // Thicker line for tactical arrows
        'line-opacity': ['get', 'opacity'],
      },
      layout: {
        'line-cap': 'round',
        'line-join': 'round'
      }
    });

    // Bombardment lines - dashed pattern
    map.addLayer({
      id: 'user-drawings-bombardment',
      type: 'line',
      source: 'user-drawings',
      filter: ['all',
        ['==', ['geometry-type'], 'LineString'],
        ['==', ['get', 'drawingType'], 'bombardment']
      ],
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['get', 'strokeWidth'],
        'line-opacity': ['get', 'opacity'],
        'line-dasharray': [3, 2],
      },
    });

    // Arrow heads along strategic lines - visible chevrons (NOT for attack_arrow which is a polygon)
    map.addLayer({
      id: 'user-drawings-arrows',
      type: 'symbol',
      source: 'user-drawings',
      filter: ['all', 
        ['==', ['geometry-type'], 'LineString'],
        ['in', ['get', 'drawingType'], ['literal', ['arrow', 'attack', 'support']]]
      ],
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 100,
        'icon-image': 'arrow-head',
        'icon-size': 0.8,
        'icon-rotate': 90,
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
      paint: {
        'icon-color': ['get', 'color'],
        'icon-opacity': 1,
      },
    });

    // Retreat arrows (pointing backwards)
    map.addLayer({
      id: 'user-drawings-retreat-arrows',
      type: 'symbol',
      source: 'user-drawings',
      filter: ['all', 
        ['==', ['geometry-type'], 'LineString'],
        ['==', ['get', 'drawingType'], 'retreat']
      ],
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 100,
        'icon-image': 'arrow-head',
        'icon-size': 0.8,
        'icon-rotate': -90,
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
      paint: {
        'icon-color': ['get', 'color'],
        'icon-opacity': 1,
      },
    });

    // Circle layer for points - colored circle with icon on top
    map.addLayer({
      id: 'user-drawings-point',
      type: 'circle',
      source: 'user-drawings',
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-color': ['get', 'color'],
        'circle-radius': ['*', 16, ['coalesce', ['get', 'markerSize'], 1]],
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': ['*', 3, ['coalesce', ['get', 'markerSize'], 1]],
      },
    });

    // Add marker icons using loaded SVG images
    map.addLayer({
      id: 'user-drawings-labels',
      type: 'symbol',
      source: 'user-drawings',
      filter: ['==', ['geometry-type'], 'Point'],
      layout: {
        'icon-image': ['concat', 'marker-', ['coalesce', ['get', 'markerIcon'], 'star']],
        'icon-size': ['coalesce', ['get', 'markerSize'], 1],
        'icon-anchor': 'center',
        'icon-allow-overlap': true,
      },
    });

    // Add label text below markers
    map.addLayer({
      id: 'user-drawings-marker-labels',
      type: 'symbol',
      source: 'user-drawings',
      filter: ['all', ['==', ['geometry-type'], 'Point'], ['has', 'label']],
      layout: {
        'text-field': ['get', 'label'],
        'text-size': 12,
        'text-anchor': 'top',
        'text-offset': [0, 1.5],
        'text-allow-overlap': false,
      },
      paint: {
        'text-color': '#ffffff',
        'text-halo-color': '#000000',
        'text-halo-width': 1,
      },
    });

    // Add labels for polygons (zones)
    map.addLayer({
      id: 'user-drawings-zone-labels',
      type: 'symbol',
      source: 'user-drawings',
      filter: ['all', ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]], ['has', 'label']],
      layout: {
        'text-field': ['get', 'label'],
        'text-size': 14,
        'text-anchor': 'center',
        'text-allow-overlap': false,
      },
      paint: {
        'text-color': '#ffffff',
        'text-halo-color': '#000000',
        'text-halo-width': 2,
      },
    });
  }
}

function updateFeaturesOnMap(map: maplibregl.Map, features: DrawingFeature[]) {
  const source = map.getSource('user-drawings') as maplibregl.GeoJSONSource;
  if (source) {
    // Sort features: nuclear zones by zIndex, others by time
    const sortedFeatures = [...features].sort((a, b) => {
      const aIsNuclear = a.properties.drawingType === 'nuclear_zone';
      const bIsNuclear = b.properties.drawingType === 'nuclear_zone';
      
      if (aIsNuclear && bIsNuclear) {
        if (a.properties.blastGroupId === b.properties.blastGroupId) {
          return (a.properties.zIndex || 0) - (b.properties.zIndex || 0);
        }
        const aTime = new Date(a.properties.createdAt || 0).getTime();
        const bTime = new Date(b.properties.createdAt || 0).getTime();
        return aTime - bTime;
      }
      
      if (aIsNuclear && !bIsNuclear) return -1;
      if (!aIsNuclear && bIsNuclear) return 1;
      
      const aTime = new Date(a.properties.updatedAt || a.properties.createdAt || 0).getTime();
      const bTime = new Date(b.properties.updatedAt || b.properties.createdAt || 0).getTime();
      return aTime - bTime;
    });
    
    // Generate derived polygon geometry for circle zones
    // Uses full geometry pipeline: base → sector → country split → filter → eraser
    const processedFeatures = sortedFeatures.flatMap(f => {
      if (f.properties.drawingType === 'circle_zone' && f.properties.centerLng && f.properties.centerLat && f.properties.radiusMeters) {
        
        // SECTORIZED ZONE: render each country sector as separate feature
        if (f.properties.isSectorized && f.properties.sectors && f.properties.sectors.length > 0) {
          return f.properties.sectors
            .filter(sector => sector.enabled)
            .map((sector, index) => ({
              type: 'Feature' as const,
              id: sector.id,
              geometry: sector.geometry,
              properties: {
                ...f.properties,
                sectorId: sector.id,
                sectorIndex: index,
                countryCode: sector.countryCode,
                countryName: sector.countryName,
                parentZoneId: f.id,
                isSectorPiece: true,
              },
            }));
        }
        
        // REGULAR CIRCLE ZONE
        const center: [number, number] = [f.properties.centerLng, f.properties.centerLat];
        const radiusMeters = f.properties.radiusMeters;
        
        // Step 1: Generate base geometry (circle or sector)
        const baseGeometry = generateBaseGeometry({
          center,
          radiusMeters,
          sector: f.properties.sectorEnabled ? {
            enabled: true,
            startAngleDeg: f.properties.sectorStartAngle ?? 0,
            endAngleDeg: f.properties.sectorEndAngle ?? 90,
          } : undefined,
        });
        
        // Step 2: Apply eraser subtractions if any
        let finalGeometry: GeoJSON.Polygon | GeoJSON.MultiPolygon | null = baseGeometry;
        if (f.properties.subtractions && f.properties.subtractions.length > 0) {
          finalGeometry = applySubtractions(baseGeometry, f.properties.subtractions);
        }
        
        if (!finalGeometry) {
          return []; // Zone was completely erased
        }
        
        return [{
          type: 'Feature' as const,
          id: f.id,
          geometry: finalGeometry,
          properties: f.properties,
        }];
      }
      return [{
        type: 'Feature' as const,
        id: f.id,
        geometry: f.geometry,
        properties: f.properties,
      }];
    });
    
    source.setData({
      type: 'FeatureCollection',
      features: processedFeatures,
    });
  }
}

function setupFeatureClickHandlers(map: maplibregl.Map, setSelectedFeatureId: (id: string | null) => void) {
  // Create popup for hover tooltips
  const popup = new maplibregl.Popup({
    closeButton: false,
    closeOnClick: false,
    className: 'feature-tooltip',
  });

  // Click handler for feature selection
  map.on('click', 'user-drawings-fill', (e) => {
    if (e.features && e.features.length > 0) {
      const featureId = e.features[0].id as string;
      setSelectedFeatureId(featureId);
      e.originalEvent.stopPropagation();
    }
  });

  map.on('click', 'user-drawings-line', (e) => {
    if (e.features && e.features.length > 0) {
      const featureId = e.features[0].id as string;
      setSelectedFeatureId(featureId);
      e.originalEvent.stopPropagation();
    }
  });

  map.on('click', 'user-drawings-point', (e) => {
    if (e.features && e.features.length > 0) {
      const featureId = e.features[0].id as string;
      setSelectedFeatureId(featureId);
      e.originalEvent.stopPropagation();
    }
  });

  // Nuclear zone hover - uses React tooltip via store (cursor-following)
  const setHoveredZone = useNuclearSimStore.getState().setHoveredZone;
  let nuclearHoverRAF: number | null = null;
  
  map.on('mousemove', (e) => {
    // Query nuclear zones at cursor position - check if layer exists first
    if (!map.getLayer('user-drawings-fill')) return;
    
    const nuclearFeatures = map.queryRenderedFeatures(e.point, {
      layers: ['user-drawings-fill'],
    }).filter(f => f.properties?.drawingType === 'nuclear_zone');
    
    if (nuclearFeatures.length > 0) {
      // Use requestAnimationFrame for smooth updates
      if (nuclearHoverRAF) cancelAnimationFrame(nuclearHoverRAF);
      
      nuclearHoverRAF = requestAnimationFrame(() => {
        const feature = nuclearFeatures[0];
        const props = feature.properties;
        
        setHoveredZone({
          x: e.originalEvent.clientX,
          y: e.originalEvent.clientY,
          zone: {
            zoneType: props?.zoneType || 'unknown',
            label: props?.label || 'Ядерна зона',
            color: props?.color || '#ef4444',
            radiusMeters: props?.radiusMeters || 0,
            nuclearYield: props?.nuclearYield || 15,
            blastGroupId: props?.blastGroupId || '',
          },
        });
      });
      
      map.getCanvas().style.cursor = 'pointer';
      return;
    }
    
    // Not over nuclear zone - clear tooltip
    if (nuclearHoverRAF) cancelAnimationFrame(nuclearHoverRAF);
    setHoveredZone(null);
  });
  
  map.on('mouseout', () => {
    if (nuclearHoverRAF) cancelAnimationFrame(nuclearHoverRAF);
    setHoveredZone(null);
  });

  // Hover tooltip for non-nuclear features with labels
  const showTooltip = (e: maplibregl.MapMouseEvent & { features?: maplibregl.MapGeoJSONFeature[] }) => {
    if (e.features && e.features.length > 0) {
      const feature = e.features[0];
      const props = feature.properties;
      const label = props?.label;
      const drawingType = props?.drawingType;
      
      // Skip nuclear zones - handled by React tooltip
      if (drawingType === 'nuclear_zone') return;
      
      if (label || drawingType) {
        map.getCanvas().style.cursor = 'pointer';
        
        const tooltipContent = label || (drawingType === 'occupation' ? 'Зона окупації' : 
          drawingType === 'frontline' ? 'Лінія фронту' :
          drawingType === 'buffer' ? 'Буферна зона' :
          drawingType === 'marker' ? 'Маркер' :
          drawingType === 'note' ? 'Нотатка' : 'Об\'єкт');
        
        popup.setLngLat(e.lngLat).setHTML(`<div class="px-2 py-1 text-sm">${tooltipContent}</div>`).addTo(map);
      }
    }
  };

  const hideTooltip = () => {
    map.getCanvas().style.cursor = '';
    popup.remove();
  };

  // Add click handler for buffer zones
  map.on('click', 'user-drawings-buffer', (e) => {
    if (e.features && e.features.length > 0) {
      const featureId = e.features[0].id as string;
      setSelectedFeatureId(featureId);
      e.originalEvent.stopPropagation();
    }
  });

  // Add hover events for all feature layers
  map.on('mouseenter', 'user-drawings-fill', showTooltip);
  map.on('mouseleave', 'user-drawings-fill', hideTooltip);
  map.on('mouseenter', 'user-drawings-buffer', showTooltip);
  map.on('mouseleave', 'user-drawings-buffer', hideTooltip);
  map.on('mouseenter', 'user-drawings-line', showTooltip);
  map.on('mouseleave', 'user-drawings-line', hideTooltip);
  map.on('mouseenter', 'user-drawings-point', showTooltip);
  map.on('mouseleave', 'user-drawings-point', hideTooltip);
  map.on('mousemove', 'user-drawings-fill', (e) => {
    if (popup.isOpen()) popup.setLngLat(e.lngLat);
  });
  map.on('mousemove', 'user-drawings-buffer', (e) => {
    if (popup.isOpen()) popup.setLngLat(e.lngLat);
  });
  map.on('mousemove', 'user-drawings-line', (e) => {
    if (popup.isOpen()) popup.setLngLat(e.lngLat);
  });
}

// Type import for MapboxDraw
import type MapboxDraw from '@mapbox/mapbox-gl-draw';
import type { DrawingFeature } from '../../types';

// MILGRAPHICS-STYLE tactical arrow preview
const TACTICAL_ARROW_BODY_SOURCE = 'tactical-arrow-preview-body';
const TACTICAL_ARROW_HEAD_SOURCE = 'tactical-arrow-preview-head';
const TACTICAL_ARROW_POINTS_SOURCE = 'tactical-arrow-preview-points';
const TACTICAL_ARROW_BODY_LAYER = 'tactical-arrow-preview-body-layer';
const TACTICAL_ARROW_HEAD_LAYER = 'tactical-arrow-preview-head-layer';
const TACTICAL_ARROW_POINTS_LAYER = 'tactical-arrow-preview-points-layer';

function updateAttackArrowPreview(
  map: maplibregl.Map,
  controlPoints: [number, number][],
  color: string,
  strokeWidth: number
) {
  // Import dynamically to avoid circular dependency
  import('../../lib/splineArrows').then(({ generateTacticalArrow }) => {
    if (controlPoints.length < 1) return;
    
    // MILGRAPHICS: Generate LineString body + tip point with heading
    let bodyCoords: [number, number][] = [];
    let tip: [number, number] = [0, 0];
    let heading = 0;
    
    if (controlPoints.length >= 2) {
      const result = generateTacticalArrow(controlPoints);
      bodyCoords = result.body as [number, number][];
      tip = result.tip as [number, number];
      heading = result.heading;
    }

    // LineString feature for arrow body
    const bodyFeature: GeoJSON.Feature = {
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: bodyCoords.length >= 2 ? bodyCoords : []
      },
      properties: {}
    };

    // Point feature for arrowhead symbol placement
    const headFeature: GeoJSON.Feature = {
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: tip
      },
      properties: { heading, color }
    };

    // Control points for editing
    const pointsFeature: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: controlPoints.map((pt, i) => ({
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: pt },
        properties: { index: i }
      }))
    };

    const existingBodySource = map.getSource(TACTICAL_ARROW_BODY_SOURCE) as maplibregl.GeoJSONSource;

    if (existingBodySource) {
      // Update existing sources
      existingBodySource.setData(bodyFeature);
      (map.getSource(TACTICAL_ARROW_HEAD_SOURCE) as maplibregl.GeoJSONSource)?.setData(headFeature);
      (map.getSource(TACTICAL_ARROW_POINTS_SOURCE) as maplibregl.GeoJSONSource)?.setData(pointsFeature);
    } else {
      // Add sources
      map.addSource(TACTICAL_ARROW_BODY_SOURCE, { type: 'geojson', data: bodyFeature });
      map.addSource(TACTICAL_ARROW_HEAD_SOURCE, { type: 'geojson', data: headFeature });
      map.addSource(TACTICAL_ARROW_POINTS_SOURCE, { type: 'geojson', data: pointsFeature });

      // Arrow body - LINE layer (tactical style)
      map.addLayer({
        id: TACTICAL_ARROW_BODY_LAYER,
        type: 'line',
        source: TACTICAL_ARROW_BODY_SOURCE,
        paint: {
          'line-color': color,
          'line-width': Math.max(4, strokeWidth * 2),
          'line-opacity': 0.9
        },
        layout: {
          'line-cap': 'round',
          'line-join': 'round'
        }
      });

      // Arrowhead - SYMBOL layer with icon-rotate
      map.addLayer({
        id: TACTICAL_ARROW_HEAD_LAYER,
        type: 'symbol',
        source: TACTICAL_ARROW_HEAD_SOURCE,
        layout: {
          'icon-image': 'attack-arrow-icon',
          'icon-size': 0.6,
          'icon-rotate': ['get', 'heading'],
          'icon-rotation-alignment': 'map',
          'icon-allow-overlap': true
        },
        paint: {
          'icon-color': color,
          'icon-opacity': 0.9
        }
      });

      // Control points
      map.addLayer({
        id: TACTICAL_ARROW_POINTS_LAYER,
        type: 'circle',
        source: TACTICAL_ARROW_POINTS_SOURCE,
        paint: {
          'circle-radius': 6,
          'circle-color': '#ffffff',
          'circle-stroke-color': color,
          'circle-stroke-width': 2
        }
      });
    }
  });
}

function clearAttackArrowPreview(map: maplibregl.Map) {
  // Remove layers first
  [TACTICAL_ARROW_BODY_LAYER, TACTICAL_ARROW_HEAD_LAYER, TACTICAL_ARROW_POINTS_LAYER].forEach(id => {
    if (map.getLayer(id)) map.removeLayer(id);
  });

  // Remove sources
  [TACTICAL_ARROW_BODY_SOURCE, TACTICAL_ARROW_HEAD_SOURCE, TACTICAL_ARROW_POINTS_SOURCE].forEach(id => {
    if (map.getSource(id)) map.removeSource(id);
  });
}

// Helper function to generate circle polygon from center + radius
function generateCirclePolygon(center: [number, number], radiusMeters: number): GeoJSON.Polygon {
  const steps = 64;
  const coords: [number, number][] = [];
  
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * 2 * Math.PI;
    // Convert meters to degrees (approximate)
    const lat = center[1];
    const metersPerDegreeLat = 111320;
    const metersPerDegreeLng = 111320 * Math.cos(lat * Math.PI / 180);
    
    const dLng = (radiusMeters * Math.cos(angle)) / metersPerDegreeLng;
    const dLat = (radiusMeters * Math.sin(angle)) / metersPerDegreeLat;
    
    coords.push([center[0] + dLng, center[1] + dLat]);
  }
  
  return {
    type: 'Polygon',
    coordinates: [coords]
  };
}

// Circle zone preview
const CIRCLE_PREVIEW_SOURCE = 'circle-preview-source';
const CIRCLE_PREVIEW_FILL_LAYER = 'circle-preview-fill';
const CIRCLE_PREVIEW_LINE_LAYER = 'circle-preview-line';
const CIRCLE_PREVIEW_CENTER_LAYER = 'circle-preview-center';
const CIRCLE_PREVIEW_HANDLE_LAYER = 'circle-preview-handle';

async function updateCirclePreview(
  map: maplibregl.Map,
  center: [number, number],
  radiusMeters: number,
  color: string,
  opacity: number
) {
  const turf = await import('@turf/turf');
  
  // Generate circle polygon using turf.circle
  const circlePolygon = turf.circle(center, radiusMeters, {
    steps: 64,
    units: 'meters',
  });
  
  // Generate handle point (east of center)
  const handlePoint = turf.destination(center, radiusMeters, 90, { units: 'meters' });
  
  // Center point
  const centerPoint = turf.point(center);
  
  const featureCollection: GeoJSON.FeatureCollection = {
    type: 'FeatureCollection',
    features: [circlePolygon]
  };
  
  const existingSource = map.getSource(CIRCLE_PREVIEW_SOURCE) as maplibregl.GeoJSONSource;
  
  if (existingSource) {
    existingSource.setData(featureCollection);
    (map.getSource('circle-preview-center') as maplibregl.GeoJSONSource)?.setData(centerPoint);
    (map.getSource('circle-preview-handle') as maplibregl.GeoJSONSource)?.setData(handlePoint);
  } else {
    // Add sources
    map.addSource(CIRCLE_PREVIEW_SOURCE, {
      type: 'geojson',
      data: featureCollection
    });
    
    map.addSource('circle-preview-center', {
      type: 'geojson',
      data: centerPoint
    });
    
    map.addSource('circle-preview-handle', {
      type: 'geojson',
      data: handlePoint
    });
    
    // Add fill layer
    map.addLayer({
      id: CIRCLE_PREVIEW_FILL_LAYER,
      type: 'fill',
      source: CIRCLE_PREVIEW_SOURCE,
      paint: {
        'fill-color': color,
        'fill-opacity': opacity * 0.5
      }
    });
    
    // Add stroke layer
    map.addLayer({
      id: CIRCLE_PREVIEW_LINE_LAYER,
      type: 'line',
      source: CIRCLE_PREVIEW_SOURCE,
      paint: {
        'line-color': color,
        'line-width': 2,
        'line-dasharray': [4, 2]
      }
    });
    
    // Add center point
    map.addLayer({
      id: CIRCLE_PREVIEW_CENTER_LAYER,
      type: 'circle',
      source: 'circle-preview-center',
      paint: {
        'circle-radius': 6,
        'circle-color': color,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2
      }
    });
    
    // Add handle point (for radius adjustment)
    map.addLayer({
      id: CIRCLE_PREVIEW_HANDLE_LAYER,
      type: 'circle',
      source: 'circle-preview-handle',
      paint: {
        'circle-radius': 8,
        'circle-color': '#ffffff',
        'circle-stroke-color': color,
        'circle-stroke-width': 3
      }
    });
  }
}

function clearCirclePreview(map: maplibregl.Map) {
  // Remove layers
  [CIRCLE_PREVIEW_FILL_LAYER, CIRCLE_PREVIEW_LINE_LAYER, CIRCLE_PREVIEW_CENTER_LAYER, CIRCLE_PREVIEW_HANDLE_LAYER].forEach(id => {
    if (map.getLayer(id)) map.removeLayer(id);
  });
  
  // Remove sources
  [CIRCLE_PREVIEW_SOURCE, 'circle-preview-center', 'circle-preview-handle'].forEach(id => {
    if (map.getSource(id)) map.removeSource(id);
  });
}

// Circle drag preview (highlight while dragging)
const CIRCLE_DRAG_SOURCE = 'circle-drag-preview-source';
const CIRCLE_DRAG_FILL_LAYER = 'circle-drag-preview-fill';
const CIRCLE_DRAG_LINE_LAYER = 'circle-drag-preview-line';
const CIRCLE_DRAG_CENTER_LAYER = 'circle-drag-preview-center';

function showCircleDragPreview(
  map: maplibregl.Map,
  center: [number, number],
  radiusMeters: number,
  color: string
) {
  // Generate circle polygon
  const circlePolygon = generateCirclePolygon(center, radiusMeters);
  
  const featureCollection: GeoJSON.FeatureCollection = {
    type: 'FeatureCollection',
    features: [{
      type: 'Feature',
      geometry: circlePolygon,
      properties: {}
    }]
  };
  
  const centerPoint: GeoJSON.Feature = {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: center },
    properties: {}
  };
  
  // Add sources
  if (!map.getSource(CIRCLE_DRAG_SOURCE)) {
    map.addSource(CIRCLE_DRAG_SOURCE, {
      type: 'geojson',
      data: featureCollection
    });
    
    map.addSource('circle-drag-center', {
      type: 'geojson',
      data: centerPoint
    });
    
    // Semi-transparent fill with highlight
    map.addLayer({
      id: CIRCLE_DRAG_FILL_LAYER,
      type: 'fill',
      source: CIRCLE_DRAG_SOURCE,
      paint: {
        'fill-color': color,
        'fill-opacity': 0.3
      }
    });
    
    // Bold dashed outline
    map.addLayer({
      id: CIRCLE_DRAG_LINE_LAYER,
      type: 'line',
      source: CIRCLE_DRAG_SOURCE,
      paint: {
        'line-color': '#ffffff',
        'line-width': 4,
        'line-opacity': 0.9,
        'line-dasharray': [3, 2]
      }
    });
    
    // Center crosshair
    map.addLayer({
      id: CIRCLE_DRAG_CENTER_LAYER,
      type: 'circle',
      source: 'circle-drag-center',
      paint: {
        'circle-radius': 8,
        'circle-color': '#ffffff',
        'circle-stroke-color': color,
        'circle-stroke-width': 3
      }
    });
  }
}

function updateCircleDragPreview(
  map: maplibregl.Map,
  center: [number, number],
  radiusMeters: number,
  color: string
) {
  const source = map.getSource(CIRCLE_DRAG_SOURCE) as maplibregl.GeoJSONSource;
  const centerSource = map.getSource('circle-drag-center') as maplibregl.GeoJSONSource;
  
  if (source && centerSource) {
    const circlePolygon = generateCirclePolygon(center, radiusMeters);
    source.setData({
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        geometry: circlePolygon,
        properties: {}
      }]
    });
    centerSource.setData({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: center },
      properties: {}
    });
  } else {
    // Create if doesn't exist
    showCircleDragPreview(map, center, radiusMeters, color);
  }
}

function hideCircleDragPreview(map: maplibregl.Map) {
  // Remove layers
  [CIRCLE_DRAG_FILL_LAYER, CIRCLE_DRAG_LINE_LAYER, CIRCLE_DRAG_CENTER_LAYER].forEach(id => {
    if (map.getLayer(id)) map.removeLayer(id);
  });
  
  // Remove sources
  [CIRCLE_DRAG_SOURCE, 'circle-drag-center'].forEach(id => {
    if (map.getSource(id)) map.removeSource(id);
  });
}
