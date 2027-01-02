const menu = document.querySelector('.menu-toggle');
const navigation = document.querySelector('.main-nav');
const header = document.querySelector('.header');

menu.hidden = !navigation.querySelector('a');

function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  navigation.classList.toggle('is-open', open);
}

menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
navigation.addEventListener('click', (event) => {
  if (event.target.closest('a')) setMenu(false);
});
document.addEventListener('click', (event) => {
  if (!header.contains(event.target)) setMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    menu.focus();
  }
});

window.matchMedia('(max-width: 900px)').addEventListener('change', (event) => {
  if (!event.matches) setMenu(false);
});

// Keep a real tel: fallback when JS or native dialogs are unavailable.
if (typeof HTMLDialogElement !== 'undefined') {
  const panel = document.createElement('dialog');
  panel.className = 'request-panel';
  panel.setAttribute('aria-labelledby', 'request-title');
  panel.innerHTML = `<form method="dialog"><button aria-label="Đóng" autofocus data-icon="close"></button></form>
    <p class="kicker">FVN · Tư vấn</p><h2 id="request-title"></h2>
    <img hidden alt=""><label for="request-copy">Nội dung trao đổi</label>
    <textarea id="request-copy" rows="4"></textarea>
    <div class="request-tools"><button class="text-link" type="button">Sao chép</button>
    <a class="text-link">Mở tin nhắn SMS</a></div>
    <a class="button button-primary"></a>`;
  document.body.append(panel);
  const message = panel.querySelector('textarea');
  const copy = panel.querySelector('.request-tools button');
  const sms = panel.querySelector('.request-tools a');
  const call = panel.querySelector('.button-primary');
  const preview = panel.querySelector('img');
  const updateSMS = () => {
    sms.href = 'sms:' + call.getAttribute('href').slice(4) + '?body=' + encodeURIComponent(message.value);
    copy.textContent = 'Sao chép';
  };
  message.addEventListener('input', updateSMS);
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(message.value);
      copy.textContent = 'Đã sao chép';
    } catch {
      message.select();
      copy.textContent = 'Chọn Sao chép trên thiết bị';
    }
  });
  panel.addEventListener('click', event => {
    if (event.target === panel) {
      const {left,right,top,bottom} = panel.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) panel.close();
    }
  });

  function requestSample(link, swatch, request = link.dataset.request) {
    const subject = document.querySelector('#catalog-title, .case-title h1')?.textContent.trim();
    const tone = link.closest('.atelier')?.querySelector('[aria-pressed="true"]');
    const name = swatch?.querySelector("figcaption")?.innerText.trim().replace(/\s+/g, ' ') || tone?.dataset.name;
    const source = tone?.dataset.macro;
    preview.hidden = !source;
    if (source) {
      preview.src = source;
      preview.alt = name;
    }
    panel.querySelector('h2').textContent = name || link.textContent.trim();
    const detail = [subject, name].filter(Boolean).join(' · ');
    message.value = 'Chào FVN, tôi muốn nhận ' + request + (detail ? ' cho ' + detail : '') + '. Vui lòng tư vấn giúp tôi.';
    call.href = link.href;
    call.textContent = 'Gọi ' + document.querySelector('.footer-contact a').textContent.trim();
    updateSMS();
    panel.showModal();
  }
  for (const link of document.querySelectorAll('a[data-request]')) {
    link.addEventListener('click', event => {
      event.preventDefault();
      requestSample(link);
    });
  }
  const sampleAction = document.querySelector('.catalog-actions [data-request]');
  if (sampleAction) {
    const gallery = document.createElement('dialog');
    gallery.className = 'color-gallery';
    gallery.setAttribute('aria-labelledby', 'color-name');
    gallery.innerHTML = `
      <div class="color-header">
        <div><span class="kicker">Công trình thực tế</span><h2 id="color-name"></h2></div>
        <form method="dialog"><button aria-label="Đóng ảnh" autofocus data-icon="close"></button></form>
      </div>
      <div class="color-stage">
        <img alt="">
        <p hidden>Chưa có ảnh công trình cho màu này.</p>
        <button type="button" aria-label="Ảnh trước" data-icon="prev"></button>
        <button type="button" aria-label="Ảnh tiếp theo" data-icon="next"></button>
      </div>
      <div class="color-bottom">
        <div aria-live="polite" aria-atomic="true"><span></span><p></p></div>
        <button type="button" class="button button-primary"></button>
      </div>`;
    document.body.append(gallery);
    const stage = gallery.querySelector('.color-stage');
    const image = stage.querySelector('img');
    const note = stage.querySelector('p');
    const [prev, next] = stage.querySelectorAll('button');
    const counter = gallery.querySelector('.color-bottom span');
    const caption = gallery.querySelector('.color-bottom p');
    const action = gallery.querySelector('.color-bottom button');
    const heading = gallery.querySelector('h2');
    let active, photos = [], index = 0, start;
    function showPhoto(step) {
      if (!photos.length) return;
      index = (index + step + photos.length) % photos.length;
      const photo = photos[index];
      image.hidden = false;
      note.hidden = true;
      image.alt = photo.caption || 'Công trình sử dụng màu ' + heading.textContent;
      image.src = photo.image;
      caption.textContent = photo.caption;
      counter.textContent = photos.length > 1 ? `${index + 1} / ${photos.length}` : '';
    }
    image.addEventListener('error', () => {
      image.hidden = true;
      note.hidden = false;
      note.textContent = 'Không tải được ảnh công trình.';
    });
    function openGallery(figure, items, name) {
      active = figure;
      photos = items;
      index = 0;
      heading.textContent = name;
      prev.hidden = next.hidden = photos.length < 2;
      note.hidden = !!photos.length;
      image.hidden = !photos.length;
      note.textContent = 'Chưa có ảnh công trình cho màu này.';
      caption.textContent = counter.textContent = '';
      action.textContent = photos.length ? 'Yêu cầu mẫu' : 'Yêu cầu ảnh thực tế';
      showPhoto(0);
      gallery.showModal();
    }
    prev.onclick = () => showPhoto(-1);
    next.onclick = () => showPhoto(1);
    gallery.addEventListener('keydown', event => {
      if (photos.length < 2 || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      showPhoto(event.key === 'ArrowLeft' ? -1 : 1);
    });
    stage.addEventListener('touchstart', e => {
      start = e.touches.length === 1 ? e.touches[0] : null;
    }, {passive:true});
    stage.addEventListener('touchend', e => {
      if (!start || photos.length < 2) return;
      const end = e.changedTouches[0];
      const dx = end.clientX - start.clientX;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(end.clientY - start.clientY)) showPhoto(dx < 0 ? 1 : -1);
      start = null;
    }, {passive:true});
    gallery.addEventListener('click', event => {
      if (event.target === gallery) gallery.close();
    });
    action.onclick = () => {
      gallery.close();
      requestSample(sampleAction, active, photos.length ? 'mẫu vật liệu' : 'ảnh công trình thực tế');
    };
    for (const figure of document.querySelectorAll('.catalog-swatch-grid figure')) {
      const items = JSON.parse(figure.dataset.projectPhotos || '[]');
      const name = figure.querySelector('figcaption').innerText.trim().replace(/\s+/g, ' ');
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-haspopup', 'dialog');
      button.textContent = items.length ? 'Xem công trình' : 'Yêu cầu ảnh thực tế';
      button.setAttribute('aria-label', button.textContent + ' · ' + name);
      button.addEventListener('click', () => openGallery(figure, items, name));
      figure.append(button);
    }
  }
}
