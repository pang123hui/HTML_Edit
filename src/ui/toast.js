let toastContainer = null;

function ensureContainer() {
  if (!toastContainer || !toastContainer.isConnected) {
    toastContainer = document.getElementById('toast-container');
  }
  return toastContainer;
}

/**
 * 在底部弹出轻量提示条。
 * @param {string} message
 * @param {'info'|'success'|'error'} [type='info']
 * @param {number} [durationMs=2600]
 */
export function showToast(message, type = 'info', durationMs = 2600) {
  const container = ensureContainer();
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.add('visible');
  });

  setTimeout(() => {
    toast.classList.remove('visible');
    setTimeout(() => toast.remove(), 220);
  }, durationMs);
}
