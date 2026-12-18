/* Accessibility adapter only: the original provider still owns its offers. */
(() => {
  if (!document.querySelector('main.care-refinements')) return;
  const provider = '.lb-0c2ea0f2217c0069d1a1a39afc5f0f8cc810c0a8';
  const configured = new WeakSet();
  let activeModal = null;
  let previousFocus = null;
  const visible = element => element && getComputedStyle(element).display !== 'none';
  const focusable = modal => [...modal.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')]
    .filter(element => !element.disabled && element.tabIndex >= 0 && element.getClientRects().length);
  const update = () => {
    const launcher = document.querySelector(provider + ' .handle');
    if (launcher && !configured.has(launcher)) {
      configured.add(launcher);
      launcher.setAttribute('role', 'button');
      launcher.setAttribute('aria-label', 'View special offers');
      launcher.tabIndex = 0;
      launcher.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          launcher.click();
        }
      });
    }
    const modal = document.querySelector(provider + ' .modal');
    if (!modal) return;
    const close = modal.querySelector('.lb-close-cta');
    if (!configured.has(modal)) {
      configured.add(modal);
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-label', 'Asgard special offers');
      modal.setAttribute('aria-modal', 'true');
      modal.tabIndex = -1;
      if (close) {
        close.setAttribute('role', 'button');
        close.setAttribute('aria-label', 'Close offers');
        close.textContent = 'Close offers ×';
        close.tabIndex = 0;
        close.addEventListener('keydown', event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            close.click();
          }
        });
      }
    }
    const isOpen = visible(modal);
    modal.setAttribute('aria-hidden', String(!isOpen));
    if (isOpen && activeModal !== modal) {
      previousFocus = document.activeElement;
      activeModal = modal;
      (close || modal).focus({preventScroll: true});
    } else if (!isOpen && activeModal === modal) {
      activeModal = null;
      const fallback = document.querySelector('.skip-link');
      (previousFocus?.isConnected && previousFocus !== document.body ? previousFocus : fallback)?.focus({preventScroll: true});
      previousFocus = null;
    }
  };
  document.addEventListener('keydown', event => {
    if (!activeModal || !visible(activeModal)) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      activeModal.querySelector('.lb-close-cta')?.click();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = focusable(activeModal);
    if (!controls.length) {
      event.preventDefault();
      activeModal.focus({preventScroll: true});
      return;
    }
    const first = controls[0], last = controls[controls.length - 1];
    if (event.shiftKey && (document.activeElement === first || !activeModal.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !activeModal.contains(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  });
  new MutationObserver(update).observe(document.body, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'],
  });
  update();
})();
