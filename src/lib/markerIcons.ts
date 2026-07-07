import type { Map as MapLibreMap } from 'maplibre-gl';
import ms from 'milsymbol';

// Inline SVG icons as base64 data URLs
const ICON_SVGS: Record<string, string> = {
  // Arrow markers - directional arrows
  arrow_marker: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M12 2l8 10h-5v10h-6V12H4l8-10z"/></svg>`,
  arrow_up: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M12 2l8 10h-5v10h-6V12H4l8-10z"/></svg>`,
  arrow_down: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M12 22l-8-10h5V2h6v10h5l-8 10z"/></svg>`,
  arrow_left: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M2 12l10-8v5h10v6H12v5l-10-8z"/></svg>`,
  arrow_right: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M22 12l-10 8v-5H2v-6h10V4l10 8z"/></svg>`,
  
  star: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>`,
  pin: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>`,
  flag: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M14.4 6L14 4H5v17h2v-7h5.6l.4 2h7V6z"/></svg>`,
  target: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><circle cx="12" cy="12" r="10" fill="none" stroke="white" stroke-width="2"/><circle cx="12" cy="12" r="6" fill="none" stroke="white" stroke-width="2"/><circle cx="12" cy="12" r="2"/></svg>`,
  crosshair: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M12 2C6.47 2 2 6.47 2 12s4.47 10 10 10 10-4.47 10-10S17.53 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm-1-13h2v4h4v2h-4v4h-2v-4H7v-2h4V7z"/></svg>`,
  warning: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/></svg>`,
  helicopter: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M21 9h-6.5l-1-1H21V6H2v2h11.5l1 1H2v2h4v2l-4 4v2h2l4-4h4l4 4h2v-2l-4-4v-2h7V9z"/></svg>`,
  plane: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>`,
  base: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M12 3L2 12h3v8h14v-8h3L12 3zm0 12.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>`,
  hospital: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-1 11h-4v4h-4v-4H6v-4h4V6h4v4h4v4z"/></svg>`,
  fuel: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M19.77 7.23l.01-.01-3.72-3.72L15 4.56l2.11 2.11c-.94.36-1.61 1.26-1.61 2.33 0 1.38 1.12 2.5 2.5 2.5.36 0 .69-.08 1-.21v7.21c0 .55-.45 1-1 1s-1-.45-1-1V14c0-1.1-.9-2-2-2h-1V5c0-1.1-.9-2-2-2H6c-1.1 0-2 .9-2 2v16h10v-7.5h1.5v5c0 1.38 1.12 2.5 2.5 2.5s2.5-1.12 2.5-2.5V9c0-.69-.28-1.32-.73-1.77zM12 10H6V5h6v5z"/></svg>`,
  radar: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8z"/><path d="M12 6v6l4 4"/></svg>`,
  explosion: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M12 2L9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61z"/></svg>`,
  fire: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M13.5.67s.74 2.65.74 4.8c0 2.06-1.35 3.73-3.41 3.73-2.07 0-3.63-1.67-3.63-3.73l.03-.36C5.21 7.51 4 10.62 4 14c0 4.42 3.58 8 8 8s8-3.58 8-8C20 8.61 17.41 3.8 13.5.67zM11.71 19c-1.78 0-3.22-1.4-3.22-3.14 0-1.62 1.05-2.76 2.81-3.12 1.77-.36 3.6-1.21 4.62-2.58.39 1.29.59 2.65.59 4.04 0 2.65-2.15 4.8-4.8 4.8z"/></svg>`,
  skull: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M12 2C6.48 2 2 6.48 2 12v8h4v-2h2v2h4v-2h2v2h4v-2h2v-6c0-5.52-4.48-10-10-10zm-3 12c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm6 0c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z"/></svg>`,
  circle: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><circle cx="12" cy="12" r="10"/></svg>`,
  square: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><rect x="3" y="3" width="18" height="18"/></svg>`,
  triangle: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white"><path d="M12 2L2 22h20L12 2z"/></svg>`,
};

// NATO Military Symbol SIDC codes
const MILITARY_SIDCS: Record<string, string> = {
  // Friendly units (Blue)
  infantry: 'SFGPUCI----',
  mechanized: 'SFGPUCIM---',
  armor: 'SFGPUCA----',
  artillery: 'SFGPUCF----',
  reconnaissance: 'SFGPUCR----',
  engineer: 'SFGPUCE----',
  airdefense: 'SFGPUCD----',
  aviation: 'SFGPUCV----',
  special_forces: 'SFGPUCSF---',
  medical: 'SFGPUSM----',
  supply: 'SFGPUSS----',
  hq: 'SFGPUH-----',
  // Hostile units (Red)
  infantry_hostile: 'SHGPUCI----',
  armor_hostile: 'SHGPUCA----',
  artillery_hostile: 'SHGPUCF----',
  airdefense_hostile: 'SHGPUCD----',
  hq_hostile: 'SHGPUH-----',
  // Equipment
  tank: 'SFGPEVA---H',
  apc: 'SFGPEVAA--H',
  ifv: 'SFGPEVAI--H',
  mlrs: 'SFGPEWRML-H',
  drone: 'SFAPMFQ---H',
  // Installations
  command_post: 'SFGPIB----H',
  observation: 'SFGPIPO---H',
  supply_depot: 'SFGPIS----H',
  checkpoint: 'SFGPICT---H',
};

export const MARKER_ICONS = Object.keys(ICON_SVGS) as (keyof typeof ICON_SVGS)[];

export type MarkerIconType = keyof typeof ICON_SVGS;

// Load SVG icons into MapLibre map
export async function loadMarkerIcons(map: MapLibreMap): Promise<void> {
  const size = 32;
  
  // Load basic SVG icons
  for (const [iconName, svgContent] of Object.entries(ICON_SVGS)) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      
      const img = new Image();
      const svgBase64 = btoa(unescape(encodeURIComponent(svgContent)));
      const dataUrl = `data:image/svg+xml;base64,${svgBase64}`;
      
      await new Promise<void>((resolve) => {
        img.onload = () => {
          ctx.drawImage(img, 0, 0, size, size);
          const imageData = ctx.getImageData(0, 0, size, size);
          
          if (!map.hasImage(`marker-${iconName}`)) {
            map.addImage(`marker-${iconName}`, imageData);
          }
          resolve();
        };
        img.onerror = () => {
          console.warn(`Failed to render icon ${iconName}`);
          resolve();
        };
        img.src = dataUrl;
      });
    } catch (err) {
      console.warn(`Error loading icon ${iconName}:`, err);
    }
  }
  
  // Load NATO military symbols using milsymbol
  const milSymbolSize = 50;
  for (const [iconName, sidc] of Object.entries(MILITARY_SIDCS)) {
    try {
      const symbol = new ms.Symbol(sidc, { size: milSymbolSize });
      const dataUrl = symbol.toDataURL();
      
      const img = new Image();
      img.src = dataUrl;
      
      await new Promise<void>((resolve) => {
        img.onload = () => {
          if (!map.hasImage(`marker-${iconName}`)) {
            map.addImage(`marker-${iconName}`, img);
          }
          resolve();
        };
        img.onerror = () => {
          console.warn(`Failed to load military symbol ${iconName}`);
          resolve();
        };
      });
    } catch (err) {
      console.warn(`Error loading military symbol ${iconName}:`, err);
    }
  }
  
  console.log('All marker icons loaded');
}
