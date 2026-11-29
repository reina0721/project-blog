import { chooseTheme, connectionLinks, representatives } from './themes.js';

export { chooseTheme } from './themes.js';

// A small family of screen prints. Every stroke and glyph is painted into the
// face texture, so type, negative space and the frame share one lens projection.
const S = 1000;
const paper = '#f5f6ed', pale = '#d9e5df', navy = '#243a44', teal = '#178296', mist = '#9ebfbd';
const star = new Path2D('m15 7 4.5 7.8 8.8 2.3-7.1 6.1-1 9.5-6.8-6.3-9.1 1.7 3.8-8.5-4.3-8.2 9.2 1.2z M25.4 8.3 41 2l-1.2 3.7-15.4 6.5z m4.3 5.2 10-4.2-.9 3-10 4.4z');
function block(c,x,y,w,h,color) { c.fillStyle=color; c.fillRect(x,y,w,h); }
function box(c,x,y,w,h,color=navy,weight=2) { c.strokeStyle=color; c.lineWidth=weight; c.strokeRect(x,y,w,h); }
function type(c, word, x,y, size, maxWidth, color=navy, weight=730, serif=false) {
  c.fillStyle=color;
  c.font = weight + ' ' + size + 'px ' + (serif ? 'Georgia,serif' : '"Segoe UI", Arial, sans-serif');
  c.fillText(word,x,y,maxWidth);
}
function rule(c,points,color,width,close=false) {
  c.beginPath(); points.forEach(([x,y],i)=>i ? c.lineTo(x,y) : c.moveTo(x,y));
  if (close) c.closePath();
  c.strokeStyle=color; c.lineWidth=width; c.stroke();
}
function ellipse(c,x,y,rx,ry,angle,color,width) {
  c.beginPath(); c.ellipse(x,y,rx,ry,angle,0,Math.PI*2); c.lineWidth=width; c.strokeStyle=color; c.stroke();
}
function clip(c,x,y,w,h,draw) {
  c.save(); c.beginPath(); c.rect(x,y,w,h); c.clip();
  const result=draw();
  c.restore();
  return result;
}
function hatch(c,x,y,w,h,gap=12) {
  clip(c,x,y,w,h,()=>{ for(let n=-h; n<w+h; n+=gap) rule(c,[[x+n,y+h],[x+n+h*.55,y]],mist,1.3); });
}
function mark(c,x,y,size,color) {
  c.save(); c.translate(x,y); c.scale(size/44,size/44); c.fillStyle=color; c.fill(star); c.restore();
}

function home(c, owner) {
  hatch(c,70,155,188,525,10);
  clip(c,84,158,838,512,()=>{
    ellipse(c,662,382,301,186,-.27,mist,28);
    ellipse(c,662,382,328,207,-.27,navy,2.5);
    mark(c,670,107,235,teal);
    type(c,owner,99,583,259,745,navy,800);
    block(c,90,622,533,8,teal); block(c,655,622,207,3,navy);
  });
  box(c,76,150,849,529);
}
function blog(c,label) {
  hatch(c,56,135,890,541,11);
  for(let i=3;i>=0;i--){
    c.save(); c.translate(82+i*23,225-i*16); c.rotate(-.08+i*.035);
    block(c,0,0,664,379,paper); box(c,0,0,664,379,navy,i===0?7:3);
    if(!i) {
      type(c,[...label].at(-1),26,365,486,390,teal,500,true);
      block(c,368,63,237,14,navy);
      for(let y=118;y<=285;y+=24) block(c,368,y,y%3===0?187:232,3,navy);
      block(c,550,0,40,85,teal);
    }
    c.restore();
  }
}
function archive(c,label) {
  for(let i=4;i>=0;i--){
    const x=100+i*40, y=290-i*35;
    c.beginPath(); c.moveTo(x,y); c.lineTo(x+120,y); c.lineTo(x+154,y-39);
    c.lineTo(x+324,y-39); c.lineTo(x+350,y); c.lineTo(x+630,y);
    c.lineTo(x+630,y+333);c.lineTo(x,y+333);c.closePath();
    c.fillStyle=i%2 ? pale : paper; c.fill(); c.lineWidth=i ? 4 : 9;c.strokeStyle=navy;c.stroke();
    if(!i) {
      block(c,x+25,y+27,95,274,teal);
      type(c,[...label][0],x+175,y+266,305,342,navy,650,true);
      for(let t=0;t<5;t++) block(c,x+496,y+75+t*29,82,5,t===2?teal:mist);
    }
  }
}
function links(c) {
  block(c,60,148,880,518,pale);
  clip(c,61,149,878,516,()=>{
    for(let i=0;i<3;i++) {
      const x=90+i*330,y=506-i*92;
      ellipse(c,x,y,234,115,-.35,i===1?teal:navy,42);
      ellipse(c,x,y,262,143,-.35,navy,2);
    }
    rule(c,[[7,209],[951,570]],paper,14);
  });
  box(c,60,148,880,518);
}

function portraitPlate(c, image, owner) {
  clip(c,65,141,862,534,()=>{
    block(c,65,141,862,534,pale);
    let data;
    if(image) {
      try {
        const sampler=document.createElement('canvas'); sampler.width=92;sampler.height=75;
        const sc=sampler.getContext('2d',{willReadFrequently:true});
        const side=Math.min(image.naturalWidth,image.naturalHeight);
        sc.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side*.84,0,0,92,75);
        data=sc.getImageData(0,0,92,75).data;
      } catch { /* A remote avatar may decode without granting pixel access. */ }
    }
    if(data) {
      c.fillStyle=navy;
      for(let j=0;j<75;j++) for(let i=0;i<92;i++){
        const n=(j*92+i)*4;
        const l=(data[n]*.24+data[n+1]*.62+data[n+2]*.14)/255;
        c.beginPath();c.arc(158+i*8.2+(j%2)*2,112+j*8.2,Math.max(.4,5.0*(1-l)),0,Math.PI*2);c.fill();
      }
    } else {
      type(c,owner,81,587,363,900,navy,700,true);
    }
    ellipse(c,480,431,344,347,0,teal,17);
    mark(c,671,156,181,teal);
  });
  box(c,65,141,862,534);
}
function article(c, owner) {
  block(c,64,148,310,525,teal);
  clip(c,64,148,310,525,()=>type(c,[...owner][0] || 'A',28,555,480,630,paper,450,true));
  for(let i=0;i<2;i++){
    const x=416+i*249;
    for(let j=0;j<18;j++) {
      const w=j%6===5 ? 111:209;
      block(c,x,192+j*23,w,j===0?12:3,j===0?teal:navy);
    }
  }
  box(c,64,148,860,525);
}
function missing(c,face,inset) {
  const cx=inset ? S/2 : face.polygon.reduce((a,p)=>a+p[0],0)/face.polygon.length*S;
  const cy=inset ? S/2 : face.polygon.reduce((a,p)=>a+p[1],0)/face.polygon.length*S;
  ellipse(c,cx,cy,292,292,0,teal,27);
  ellipse(c,cx,cy,317,317,0,pale,3);
  c.textAlign='center'; type(c,'404',cx,cy+56,151,342,paper,720);c.textAlign='start';
}

function compositionSeed(id) {
  let value = 2166136261;
  for (const letter of id) value = Math.imul(value ^ letter.codePointAt(0), 16777619);
  return value >>> 0;
}

function readable(words, fallback) {
  return words?.find(word => /[\p{L}\p{N}]/u.test(word)) || fallback;
}

function dot(c, x, y, radius, color) {
  c.beginPath();
  c.arc(x, y, radius, 0, 2 * Math.PI);
  c.fillStyle = color;
  c.fill();
}

function tonedPhoto(image, ratio, cropSeed) {
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = Math.round(canvas.width / ratio);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const width = Math.min(image.naturalWidth, image.naturalHeight * ratio);
  const height = width / ratio;
  const focusX = .42 + .16 * (cropSeed & 255) / 255;
  const focusY = .42 + .16 * (cropSeed >>> 8 & 255) / 255;
  try {
    context.drawImage(image, (image.naturalWidth-width)*focusX, (image.naturalHeight-height)*focusY,
      width, height, 0, 0, canvas.width, canvas.height);
    const plate = context.getImageData(0, 0, canvas.width, canvas.height);
    const rgb = plate.data;
    const shadows = [32, 59, 70], midtones = [74, 144, 150], lights = [246, 242, 220];
    for (let i = 0; i < rgb.length; i += 4) {
      const luminance = (.24*rgb[i] + .62*rgb[i+1] + .14*rgb[i+2]) / 255;
      const sample = luminance * rgb[i+3]/255 + (1-rgb[i+3]/255);
      const low = sample < .52;
      const t = low ? sample/.52 : (sample-.52)/.48;
      const lower = low ? shadows : midtones;
      const upper = low ? midtones : lights;
      for (let channel = 0; channel < 3; channel++) rgb[i+channel] = lower[channel] + (upper[channel]-lower[channel])*t;
      rgb[i+3] = 255;
    }
    context.putImageData(plate, 0, 0);
    return canvas;
  } catch {
    return null;
  }
}

function galleryPlate(c, pictures, seed) {
  hatch(c, 70, 152, 860, 520, 11 + (seed >>> 3) % 5);
  const single = pictures.length === 1;
  const flip = Boolean(seed & 1);
  const panels = single
    ? [[115, 179, 770, 424]]
    : [[flip ? 345 : 91, 175, 564, 446], [flip ? 91 : 671, 204, 238, pictures.length === 2 ? 398 : 183],
      [flip ? 91 : 671, 409, 238, 183]];
  pictures.forEach(({ photo, alt }, index) => {
    const [x, y, width, height] = panels[index];
    block(c, x, y, width, height, paper);
    c.drawImage(photo, x+9, y+9, width-18, height-18);
    box(c, x, y, width, height, navy, index === 0 ? 6 : 3);
    if (alt) {
      block(c, x+9, y+height-44, width-18, 35, paper);
      type(c, alt, x+19, y+height-19, 25, width-38, navy, 570);
    }
  });
  block(c, 56, 632, 371, 7, teal);
  block(c, 464, 632, 423, 2, navy);
}

function timelinePlate(c, material, seed) {
  const dates = [...material.dates].sort((a, b) => a.value.localeCompare(b.value));
  const events = dates.length <= 4
    ? dates
    : Array.from({ length: 4 }, (_, i) => dates[Math.round(i*(dates.length-1)/3)]);
  const axis = 440 + seed % 35;
  hatch(c, 70, 162, 857, 495, 12);
  block(c, 87, 216, 826, 379, paper);
  const range = [events[0], events.at(-1)].map(event => event.value.slice(0, 4));
  type(c, range[0] === range[1] ? range[0] : range.join('—'), 112, 382, 174, 744, teal, 515, true);
  rule(c, [[116,axis],[887,axis]], navy, 6);
  for (let x=123; x<887; x+=17) rule(c, [[x,axis],[x,axis+15]], mist, 2);
  events.forEach((event, index) => {
    const x = 140 + 554 * index / Math.max(1, events.length-1);
    const y = axis + 66 + (index % 2)*38;
    rule(c, [[x,axis],[x,y-27]], navy, 2);
    dot(c, x, axis, 9, teal);
    type(c, event.label, x, y, 31, 170, navy, 680);
  });
  box(c, 87, 216, 826, 379, navy, 2);
}

function connectionPlate(c, material, label, seed) {
  const entries = connectionLinks(material).slice(0, 5);
  const sweep = (seed % 29 - 14) / 50;
  const source = [500, 411];
  hatch(c, 61, 154, 879, 525, 15);
  block(c, 92, 206, 816, 413, paper);
  const nodes = entries.map((entry, i) => {
    const angle = i * Math.PI*2/entries.length + sweep;
    return { entry, x: source[0] + 276*Math.cos(angle), y: source[1] + 149*Math.sin(angle) };
  });
  for (const { x, y } of nodes) {
    const turn = (x+source[0])/2;
    rule(c, [source,[turn,source[1]],[turn,y],[x,y]], mist, 4);
  }
  ellipse(c, source[0], source[1], 95, 40, 0, navy, 4);
  c.textAlign = 'center';
  type(c, label, source[0], source[1]+10, 32, 162, navy, 750);
  for (const { entry, x, y } of nodes) {
    dot(c, x, y, 11, teal);
    dot(c, x, y, 5, paper);
    type(c, entry.label, x, y+44, 30, 203, navy, 630);
  }
  c.textAlign = 'start';
  box(c, 92, 206, 816, 413, navy, 3);
}

function typePlate(c, material, label, seed) {
  const headline = readable(material.headings, readable(material.text, label));
  const letter = [...headline].find(char => /[\p{L}\p{N}]/u.test(char)) || headline;
  const dark = Boolean(seed & 1);
  const x = 87 + seed % 82;
  const copyX = x + 430;
  hatch(c, 71, 154, 857, 513, 13);
  block(c, x, 195, 398, 440, dark ? navy : pale);
  clip(c, x, 195, 398, 440, () => {
    type(c, letter, x-21, 598, 445, 450, dark ? paper : teal, 610, true);
  });
  type(c, headline, copyX, 353, 54, 902-copyX, navy, 710);
  const subtitle = (material.text || []).find(value => value !== headline);
  if (subtitle) type(c, subtitle, copyX, 419, 29, 882-copyX, navy, 540);
  rule(c, [[copyX-2,458],[888,458]], teal, 5);
  rule(c, [[copyX-2,490],[798,490]], mist, 3);
}

function materialPlate(c, face, label, material, images) {
  let theme = chooseTheme(face.key, material);
  const pictures = [];
  if (theme === 'gallery') {
    const read = (material.images || []).filter(item => images.has(item.src));
    for (const item of representatives(read, 3)) {
      const ratio = pictures.length === 0
        ? (read.length === 1 ? 1.82 : 1.27)
        : read.length === 2 ? .60 : 1.30;
      const photo = tonedPhoto(images.get(item.src), ratio, compositionSeed(face.key + '/' + pictures.length));
      if (photo) pictures.push({ photo, alt: item.alt });
    }
    const minimum = material.theme === 'gallery' ? 1 : 2;
    if (pictures.length < minimum) theme = 'type';
  }
  const seed = compositionSeed(face.key);
  switch (theme) {
    case 'gallery': galleryPlate(c, pictures, seed); break;
    case 'timeline': timelinePlate(c, material, seed); break;
    case 'connections': connectionPlate(c, material, label, seed); break;
    default: typePlate(c, material, label, seed);
  }
  return theme;
}

function drawPrint(c, face, index, names, owner, portrait, material, images) {
  const label=names[index];
  const ordinal=face.ordinal ?? index;
  const { x=0, y=0, width=1, height=1 }=face.inkBox || {};
  const inset=x !== 0 || y !== 0 || width !== 1 || height !== 1;
  let theme=face.key;
  block(c,0,0,S,S,face.key==='missing' ? navy : paper);
  c.save();
  c.translate(x*S,y*S);
  c.scale(width,height);
  if(face.key==='missing') missing(c,face,inset);
  else {
    // The running head, cut marks and lower slug register on the same rails on
    // adjacent sheets. Each template gets a different central printing plate.
    type(c,owner,66,95,43,253,navy,500,true);
    rule(c,[[65,118],[932,118]],navy,3);
    const divisions = ordinal < 7 ? 7 : 8;
    const active = ordinal < 7 ? ordinal : ordinal % divisions;
    for(let i=0;i<divisions;i++) block(c,676+i*35,66, i===active?26:11, i===active?16:4,i===active?teal:navy);
    switch(face.key) {
      case 'home': home(c,owner);break;
      case 'blog': blog(c,label);break;
      case 'archive': archive(c,label);break;
      case 'links': links(c);break;
      case 'about': portraitPlate(c,portrait,owner);break;
      case 'article': article(c,owner);break;
      default: theme=materialPlate(c,face,label,material,images);
    }
    const reverse=ordinal%2===1;
    block(c,32,717,936,225,reverse ? navy : pale);
    block(c,32,717,936,12,teal);
    type(c,label.toUpperCase(),59,888,174,858,reverse ? paper : navy,800);
    block(c,710,922,209,6,reverse ? teal : mist);
  }
  c.restore();
  // Ink the polygon itself so the chamfer has exactly the same bevel as its neighbors.
  const poly=face.polygon.map(([x,y])=>[x*S,y*S]);
  c.lineJoin='round';
  rule(c,poly,navy,36,true);
  const cx=poly.reduce((a,p)=>a+p[0],0)/poly.length,cy=poly.reduce((a,p)=>a+p[1],0)/poly.length;
  rule(c,poly.map(([x,y])=>[cx+(x-cx)*.946,cy+(y-cy)*.946]),mist,4,true);
  return theme;
}

export function printAtlas(faces,names,owner,portrait,{materialByKey={},images=new Map()}={}) {
  const columns=2**Math.ceil(Math.log2(Math.ceil(Math.sqrt(faces.length))));
  const rows=2**Math.ceil(Math.log2(Math.ceil(faces.length/columns)));
  const size=Math.min(1024,4096/Math.max(rows,columns));
  const atlas=document.createElement('canvas');
  atlas.width=size*columns; atlas.height=size*rows;
  const c=atlas.getContext('2d',{alpha:false});
  const themes=faces.map((face,i)=>{
    const material = Object.hasOwn(materialByKey, face.key) ? materialByKey[face.key] : {};
    c.save(); c.translate((i%columns)*size,Math.floor(i/columns)*size);
    c.scale(size/S,size/S);
    const theme=clip(c,0,0,S,S,()=>drawPrint(c,face,i,names,owner,portrait,material,images));
    c.restore();
    return theme;
  });
  return {atlas,rows,columns,themes};
}

export async function decodeImage(src, doc = document) {
  const image = new doc.defaultView.Image();
  let timeout;
  try {
    const url = new URL(src, doc.baseURI);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    image.crossOrigin = 'anonymous';
    image.referrerPolicy = 'no-referrer';
    image.src = url.href;
    const deadline = new Promise(resolve => {
      timeout = setTimeout(() => {
        image.removeAttribute('src');
        resolve(null);
      }, 1800);
    });
    const decoded = image.decode().then(() => image.naturalWidth && image.naturalHeight ? image : null);
    return await Promise.race([decoded, deadline]);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function loadMaterialImages(materialByKey, doc = document) {
  const candidates = new Set();
  for (const [key, material] of Object.entries(materialByKey)) {
    if (chooseTheme(key, material) !== 'gallery') continue;
    for (const image of representatives(material.images || [], 6)) candidates.add(image.src);
  }
  const ready = await Promise.all([...candidates].map(async src => [src, await decodeImage(src, doc)]));
  return new Map(ready.filter(([, image]) => image));
}
