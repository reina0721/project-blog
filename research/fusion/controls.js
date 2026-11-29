const labels = {
  'zh-CN': {
    region: '转场评估',
    about: '前往 About',
    home: '返回首页',
    select: '切换模板',
    slow: '以半速播放转场',
    retreat: '退场旋涡',
    study: '作品对照',
  },
  'en-US': {
    region: 'Transition preview',
    about: 'Go to About',
    home: 'Back to Home',
    select: 'Switch template',
    slow: 'Play transitions at half speed',
    retreat: 'Exit swirl',
    study: 'Work study',
  },
};

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const speedKey = 'fusion-half-speed';
let slow = false;
let retreat = false;
try { slow = sessionStorage.getItem(speedKey) === 'true'; } catch {}
// A shared normal-speed review link can be opened from a tab used for slow review.
if (new URL(location.href).searchParams.get('speed') === '1') slow = false;

export function speedFactor() {
  return slow ? 2 : 1;
}

export function retreatEnabled() {
  return retreat;
}

let mounted = false;
export function setupControls() {
  if (mounted) return;
  mounted = true;

  const panel = document.createElement('nav');
  panel.className = 'fusion-controls';
  panel.hidden = true;
  const primary = document.createElement('a');
  primary.dataset.fusionPrimary = '';
  const select = document.createElement('select');
  select.dataset.fusionTemplateSelect = '';
  const speed = document.createElement('button');
  speed.type = 'button';
  speed.textContent = '0.5×';
  speed.dataset.fusionSpeed = '';
  const exit = document.createElement('button');
  exit.type = 'button';
  exit.dataset.fusionRetreat = '';
  const destination = document.createElement('a');
  destination.hidden = true;
  const study = document.createElement('a');
  study.href = '/work/m-lettre-infinie';
  study.dataset.astroReload = '';
  study.className = 'fusion-study-link';
  panel.append(primary, select, speed, exit, study, destination);

  let routes;
  let request = 0;

  function updateMotionControls() {
    speed.disabled = exit.disabled = reduced.matches;
    speed.setAttribute('aria-pressed', String(slow));
    exit.setAttribute('aria-pressed', String(retreat));
  }

  function update() {
    const lang = document.documentElement.lang;
    const copy = labels[lang] ?? labels['en-US'];
    const current = document.body.dataset.pageTemplate;
    const pages = routes?.[lang];
    const target = current === 'about' ? 'home' : 'about';
    const route = pages?.[target];
    panel.hidden = !route;
    if (!route) return;

    panel.setAttribute('aria-label', copy.region);
    primary.href = route.href;
    primary.textContent = copy[target];
    study.textContent = copy.study;

    select.setAttribute('aria-label', copy.select);
    const placeholder = new Option(copy.select, '', true, true);
    placeholder.disabled = true;
    select.replaceChildren(placeholder, ...Object.entries(pages).map(([id, page]) => {
      const option = new Option(page.label, page.href);
      option.disabled = id === current;
      return option;
    }));

    speed.title = copy.slow;
    speed.setAttribute('aria-label', copy.slow);
    exit.textContent = copy.retreat;
    updateMotionControls();
    if (!panel.isConnected) document.body.append(panel);
  }

  async function refresh() {
    const issued = ++request;
    update();
    try {
      const response = await fetch('/__fusion/routes.json');
      if (!response.ok) return;
      const next = await response.json();
      if (issued !== request) return;
      routes = next;
      update();
    } catch {
      // Keep the current controls usable while a rebuild is in progress.
    }
  }

  select.addEventListener('change', () => {
    destination.href = select.value;
    select.selectedIndex = 0;
    destination.click();
  });
  speed.addEventListener('click', () => {
    slow = !slow;
    try { sessionStorage.setItem(speedKey, String(slow)); } catch {}
    updateMotionControls();
  });
  exit.addEventListener('click', () => {
    retreat = !retreat;
    updateMotionControls();
  });
  reduced.addEventListener('change', updateMotionControls);
  document.addEventListener('astro:after-swap', () => { void refresh(); });
  void refresh();
}
