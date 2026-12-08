const storageKey = 'fvn.cms.invite';
const inviteState = document.querySelector('[data-invite-state]');
const signIn = document.querySelector('[data-invite-signin]');
const accept = document.querySelector('[data-invite-accept]');
const switchAccount = document.querySelector('[data-invite-switch]');
const claimRoute = '/api/cms/invitations/claim';
let token;

async function prepareInvite() {
  const fragment = new URLSearchParams(location.hash.slice(1));
  if (fragment.has('moi')) {
    token = fragment.get('moi');
    if (/^[a-f0-9]{64}$/.test(token)) sessionStorage.setItem(storageKey, token);
    else sessionStorage.removeItem(storageKey);
    history.replaceState(null, '', location.pathname);
  } else {
    token = sessionStorage.getItem(storageKey);
  }
  if (!token || !/^[a-f0-9]{64}$/.test(token)) {
    inviteState.textContent = 'Hãy mở link mời do chủ sở hữu FVN gửi.';
    return;
  }

  const response = await fetch(claimRoute);
  if (!response.ok) throw new Error('Không kiểm tra được tài khoản.');
  const { email } = await response.json();
  if (email) {
    inviteState.textContent = 'Bạn đang dùng tài khoản ' + email + '.';
    accept.hidden = false;
    switchAccount.hidden = false;
  } else {
    inviteState.textContent = 'Đăng nhập bằng tài khoản ChatGPT bạn muốn dùng để biên tập.';
    signIn.hidden = false;
  }
}

accept.addEventListener('click', async () => {
  accept.disabled = true;
  inviteState.textContent = 'Đang chấp nhận lời mời…';
  try {
    const response = await fetch(claimRoute, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    const result = await response.json();
    if (!response.ok) {
      inviteState.textContent = result.message;
      if (response.status === 401) {
        accept.hidden = true;
        signIn.hidden = false;
        switchAccount.hidden = true;
      }
      return;
    }
    sessionStorage.removeItem(storageKey);
    location.replace('/admin');
  } catch {
    inviteState.textContent = 'Chưa nhận được lời mời. Vui lòng thử lại.';
  } finally {
    accept.disabled = false;
  }
});

prepareInvite().catch(() => { inviteState.textContent = 'Chưa mở được lời mời. Vui lòng tải lại trang hoặc mở lại link mời.'; });
