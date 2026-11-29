const SVG = 'http://www.w3.org/2000/svg';
const MAP_LONG_EDGE = 64;
let sequence = 0;

function svgElement(name, attrs) {
  const element = document.createElementNS(SVG,name);
  for (const [key,value] of Object.entries(attrs)) element.setAttribute(key,value);
  return element;
}

function directionMap(width,height,x,y,hand) {
  const canvas = document.createElement('canvas');
  const ratio = MAP_LONG_EDGE / Math.max(width,height);
  canvas.width = Math.max(4,Math.round(width*ratio));
  canvas.height = Math.max(4,Math.round(height*ratio));
  const context = canvas.getContext('2d');
  if (!context) return null;
  const { width: columns, height: rows } = canvas;
  const map = context.createImageData(columns,rows);
  const radius = Math.min(width,height)*.55;
  // Measure in CSS pixels to keep a circular field on wide and tall screens.
  for (let row = 0; row < rows; row++) {
    const py = (row+.5)*height/rows;
    for (let column = 0; column < columns; column++) {
      const px = (column+.5)*width/columns;
      const dx = (px-x)/radius;
      const dy = (py-y)/radius;
      const r2 = dx*dx + dy*dy;
      const edge = Math.min(column,columns-1-column,row,rows-1-row);
      const fade = Math.max(0,Math.min(1,(edge-2)/4));
      const gain = hand*3.2*Math.exp(-2.1*r2)*fade*fade*(3-2*fade);
      const offset = (row*columns+column)*4;
      map.data[offset] = 127.5*(1-dy*gain);
      map.data[offset+1] = 127.5*(1+dx*gain);
      map.data[offset+2] = 128;
      map.data[offset+3] = 255;
    }
  }
  context.putImageData(map,0,0);
  return canvas.toDataURL('image/png');
}

export function createWarp({ width, height, x = width/2, y = height/2, hand = 1, offsetX = 0, offsetY = 0 }) {
  const fallback = { url: 'none', setStrength() {}, dispose() {} };
  if (!(width > 0 && height > 0) || !document.body) return fallback;
  const image = directionMap(width,height,x,y,Math.sign(hand));
  if (!image) return fallback;
  const id = 'fusion-warp-' + ++sequence;
  // Place the viewport-sized field in the target element's local space.
  const bounds = { x: offsetX, y: offsetY, width, height };
  const mount = svgElement('svg',{ width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false' });
  mount.style.position = 'absolute';
  mount.style.pointerEvents = 'none';
  const filter = svgElement('filter',{
    ...bounds,id,filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse',
    'color-interpolation-filters':'sRGB',
  });
  const map = svgElement('feImage',{ ...bounds, preserveAspectRatio:'none', href:image, result:'directions' });
  const displacement = svgElement('feDisplacementMap',{
    in:'SourceGraphic',in2:'directions',xChannelSelector:'R',yChannelSelector:'G',scale:0,
  });
  filter.append(map,displacement);
  mount.append(filter);
  document.body.append(mount);
  return {
    url: `url("#${id}")`,
    setStrength(pixelScale) { displacement.setAttribute('scale',Number.isFinite(pixelScale) ? pixelScale : 0); },
    dispose() { mount.remove(); },
  };
}
