const editions = new Set(['home', 'blog', 'archive', 'links', 'about', 'article', 'missing']);

export const materialThemes = ['gallery', 'timeline', 'connections', 'type'];

export function representatives(items, count) {
  if (items.length <= count) return items;
  return Array.from({ length: count }, (_, i) => items[Math.round(i*(items.length-1)/(count-1))]);
}

export function connectionLinks(material) {
  const links = material.links || [];
  return material.theme === 'connections' ? links : links.filter(link => link.directory);
}

function differentDates(dates) {
  const values = [...new Set(dates.map(date => date.value.slice(0, 10)))].sort();
  // A year or month label already represented by a more precise day is one stop.
  return values.filter((value, index) => !values[index + 1]?.startsWith(value + '-')).length;
}

export function chooseTheme(key, material = {}) {
  if (editions.has(key)) return key;
  const { theme, images = [], dates = [], links = [] } = material;
  if (theme === 'gallery' || theme === 'type'
    || (theme === 'timeline' && dates.length) || (theme === 'connections' && links.length)) return theme;
  const available = {
    gallery: new Set(images.map(image => image.src)).size >= 2,
    timeline: differentDates(dates) >= 2,
    connections: new Set(connectionLinks(material).map(link => link.href)).size >= 2,
    type: true,
  };
  return materialThemes.find(name => available[name]);
}
