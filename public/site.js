const filterButtons = [...document.querySelectorAll('[data-filter]')];
const projectGrid = document.querySelector('.project-grid');
const projectCards = projectGrid ? [...projectGrid.querySelectorAll('.project-card')] : [];
filterButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const current = button.dataset.filter;
    projectGrid.dataset.current = current;
    filterButtons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    projectCards.forEach((project) => {
      project.hidden = current !== 'all' && current !== project.dataset.projectType;
    });
  });
});

const grainButtons = [...document.querySelectorAll('[data-grain]')];
const atelierSample = document.querySelector('[data-atelier-sample]');
const atelierMacro = document.querySelector('[data-atelier-macro]');
const atelierTone = document.querySelector('#atelier-tone');

grainButtons.forEach((button) => {
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-pressed') === 'true') return;
    grainButtons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    const { sample, macro, name, description } = button.dataset;
    atelierSample.src = sample;
    atelierSample.alt = name;
    atelierMacro.src = macro;
    atelierMacro.alt = name;
    atelierTone.textContent = description;
  });
});


const heroSlides = document.querySelector('[data-hero-slides]');
const slideCount = heroSlides?.children.length ?? 0;
if (slideCount > 1) {
  const hero = heroSlides.closest('.hero');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const icons = { prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', pause: 'M9 6v12M15 6v12', play: 'M8 5l11 7-11 7z' };
  const controls = document.createElement('div');
  controls.className = 'hero-controls';
  const count = document.createElement('span');
  count.className = 'hero-count';
  const control = (onClick) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.addEventListener('click', onClick);
    return button;
  };
  const setIcon = (button, icon, label) => {
    button.setAttribute('aria-label', label);
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[icon]}"/></svg>`;
  };
  const currentSlide = () => Math.round(heroSlides.scrollLeft / heroSlides.clientWidth);
  const showCount = () => { count.textContent = `${currentSlide() + 1} / ${slideCount}`; };
  const step = (by) => heroSlides.scrollTo({
    left: ((currentSlide() + by + slideCount) % slideCount) * heroSlides.clientWidth,
    behavior: calm.matches ? 'auto' : 'smooth',
  });

  let playing = !calm.matches;
  let held = false;
  let timer;
  const schedule = () => {
    clearTimeout(timer);
    if (playing && !held && !document.hidden) timer = setTimeout(() => { step(1); schedule(); }, 6000);
  };
  const hold = (value) => { held = value; schedule(); };

  const prev = control(() => { step(-1); schedule(); });
  const next = control(() => { step(1); schedule(); });
  const toggle = control(() => { playing = !playing; showToggle(); schedule(); });
  const showToggle = () => setIcon(toggle, playing ? 'pause' : 'play', playing ? 'Dừng tự chuyển ảnh' : 'Tự chuyển ảnh');
  setIcon(prev, 'prev', 'Ảnh trước');
  setIcon(next, 'next', 'Ảnh tiếp theo');
  showToggle();
  toggle.className = 'hero-toggle';
  controls.append(prev, count, next, toggle);
  hero.append(controls);

  heroSlides.addEventListener('scroll', () => { showCount(); schedule(); }, { passive: true });
  hero.addEventListener('focusin', (event) => hold(event.target.matches(':focus-visible')));
  hero.addEventListener('focusout', () => hold(false));
  document.addEventListener('visibilitychange', schedule);
  // Fetch the remaining photos once the page is ready so slides never appear blank.
  const loadRest = () => heroSlides.querySelectorAll('img[loading="lazy"]').forEach((image) => { image.loading = 'eager'; });
  if (document.readyState === 'complete') loadRest();
  else window.addEventListener('load', loadRest);
  showCount();
  schedule();
}

const dealerCall = document.querySelector('.hotline-call');
const floatingCall = document.querySelector('.contact-widget');
if (dealerCall && floatingCall && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(([entry]) => {
    floatingCall.hidden = entry.intersectionRatio >= 0.5;
  }, { threshold: 0.5 });
  observer.observe(dealerCall);
}
