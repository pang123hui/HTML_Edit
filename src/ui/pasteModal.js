/**
 * 初始化“粘贴 HTML 源码”弹窗控制器。
 * @param {object} options
 * @param {(html: string) => void} options.onSubmit
 * @param {(msg: string) => void} options.onError
 */
export function createPasteModal({ onSubmit, onError }) {
  const backdrop = document.getElementById('paste-modal');
  const textarea = document.getElementById('paste-html-input');
  const closeBtn = document.getElementById('btn-paste-close');
  const cancelBtn = document.getElementById('btn-paste-cancel');
  const confirmBtn = document.getElementById('btn-paste-confirm');

  function open() {
    backdrop.classList.remove('hidden');
    textarea.focus();
  }

  function close() {
    backdrop.classList.add('hidden');
  }

  function handleConfirm() {
    const raw = textarea.value.trim();
    if (!raw) {
      onError('请先粘贴 HTML 源码再加载。');
      textarea.focus();
      return;
    }
    close();
    onSubmit(raw);
    textarea.value = '';
  }

  closeBtn.addEventListener('click', close);
  cancelBtn.addEventListener('click', close);
  confirmBtn.addEventListener('click', handleConfirm);

  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) {
      close();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !backdrop.classList.contains('hidden')) {
      close();
    }
  });

  return { open, close };
}
