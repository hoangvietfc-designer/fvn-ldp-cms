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


const dealerCall = document.querySelector('.hotline-call');
const floatingCall = document.querySelector('.contact-widget');
if (dealerCall && floatingCall && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(([entry]) => {
    floatingCall.hidden = entry.intersectionRatio >= 0.5;
  }, { threshold: 0.5 });
  observer.observe(dealerCall);
}
