document.querySelectorAll('.catalog-gallery').forEach(gallery => {
  const images = [...gallery.querySelectorAll('figure img')];
  if (images.length < 2) return;

  const strip = document.createElement('div');
  strip.className = 'catalog-thumbs';
  strip.setAttribute('role', 'group');
  strip.setAttribute('aria-label', 'Chọn ảnh sản phẩm');
  const buttons = images.map((image, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', `Ảnh ${index + 1}: ${image.alt || image.nextElementSibling?.textContent || 'Sản phẩm'}`);
    const thumb = new Image();
    thumb.src = image.src;
    thumb.alt = '';
    button.append(thumb);
    button.addEventListener('click', () => gallery.scrollTo({
      left: index * gallery.clientWidth,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    }));
    strip.append(button);
    return button;
  });
  gallery.after(strip);

  let active = -1;
  function sync() {
    if (!gallery.clientWidth) return;
    const index = Math.round(gallery.scrollLeft / gallery.clientWidth);
    if (active === index || !buttons[index]) return;
    active = index;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    const rect = buttons[index].getBoundingClientRect();
    const bounds = strip.getBoundingClientRect();
    if (rect.left < bounds.left) strip.scrollLeft += rect.left - bounds.left;
    if (rect.right > bounds.right) strip.scrollLeft += rect.right - bounds.right;
  }
  gallery.addEventListener('scroll', sync, { passive: true });
  sync();
});
