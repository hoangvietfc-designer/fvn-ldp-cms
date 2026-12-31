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
  panel.innerHTML = `<form method="dialog"><button aria-label="Đóng" autofocus>×</button></form>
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

  function requestSample(link, swatch) {
    const subject = document.querySelector('#catalog-title, .case-title h1')?.textContent.trim();
    const tone = link.closest('.atelier')?.querySelector('[aria-pressed="true"]');
    const name = swatch?.querySelector("figcaption")?.innerText.trim().replace(/\s+/g, ' ') || tone?.dataset.name;
    const source = swatch?.querySelector('img')?.src || tone?.dataset.macro;
    preview.hidden = !source;
    if (source) {
      preview.src = source;
      preview.alt = name;
    }
    panel.querySelector('h2').textContent = name || link.textContent.trim();
    const detail = [subject, name].filter(Boolean).join(' · ');
    message.value = 'Chào FVN, tôi muốn nhận ' + link.dataset.request + (detail ? ' cho ' + detail : '') + '. Vui lòng tư vấn giúp tôi.';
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
    for (const figure of document.querySelectorAll('.catalog-swatch-grid figure')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-haspopup', 'dialog');
      button.textContent = 'Xem và yêu cầu mẫu';
      button.addEventListener('click', () => requestSample(sampleAction, figure));
      figure.append(button);
    }
  }
}
