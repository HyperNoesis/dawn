/* Genesis Editor Experience
   A first-class navigation layer for the existing editing engine.
   Does not fork panels, project state, media storage, timeline or export logic. */
(function (root) {
  'use strict';

  const IMAGE_BUTTON_ID = 'toolImageStudio';
  const IMAGE_ICON = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3.5" width="18" height="17" rx="2.5"/><circle cx="8.5" cy="9" r="1.6"/><path d="m4.5 18 5.2-5.2 3.2 3.2 2.2-2.2 4.4 4.2M16.5 3.5v4m-2-2h4"/></svg>';

  function installImageTool() {
    const bar = root.document && root.document.getElementById('tools');
    if (!bar || bar.querySelector('#' + IMAGE_BUTTON_ID)) return;

    const button = root.document.createElement('button');
    button.type = 'button';
    button.id = IMAGE_BUTTON_ID;
    button.className = 'tool ew-image-tool';
    button.setAttribute('aria-label', 'Open Image Studio');
    button.setAttribute('title', 'Create images in Image Studio');
    button.innerHTML = '<span class="ic" aria-hidden="true">' + IMAGE_ICON + '</span><span>Image</span>';
    button.addEventListener('click', () => {
      if (root.EdAIImage && typeof root.EdAIImage.open === 'function') {
        root.EdAIImage.open();
      } else if (root.EdUI && typeof root.EdUI.openTool === 'function') {
        root.EdUI.openTool('genai');
      } else {
        root.location.href = 'image.html';
      }
    });

    const media = Array.from(bar.querySelectorAll(':scope > .tool'))
      .find((item) => item.textContent.trim() === 'Media');
    if (media && media.parentNode === bar) bar.insertBefore(button, media.nextSibling);
    else bar.prepend(button);
  }

  function init() {
    const U = root.EdUI;
    if (!U || !U.hooks || !Array.isArray(U.hooks.afterTools)) return;
    U.hooks.afterTools.push(installImageTool);
    installImageTool();
  }

  if (root.document.readyState === 'loading') {
    root.document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  root.GenesisEditorExperience = { installImageTool };
})(window);
