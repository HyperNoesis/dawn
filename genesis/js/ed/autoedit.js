/* Direct, from the first screen: hand over photos and videos, then shape the edit with the Director. */
(function () {
  const U = window.EdUI, M = window.EdModel; if (!U || !M) return;
  const bar = document.querySelector('#home .htop'); if (!bar) return;
  const pick = document.createElement('input'); pick.type = 'file'; pick.accept = 'video/*,image/*'; pick.multiple = true; pick.hidden = true; pick.id = 'autoPick';
  const go = document.createElement('button'); go.type = 'button'; go.className = 'btn sm'; go.id = 'btnDirect'; go.textContent = 'Direct';
  go.onclick = () => pick.click();
  pick.onchange = async () => {
    const files = [...pick.files]; pick.value = ''; if (!files.length) return;
    try {
      await U.openProject(M.newProject('My edit', '9:16'));
      await U.importBlobs(files.map((f) => ({ blob: f, name: f.name })), { at: 0 });
      U.openTool('director');
    } catch (e) { U.toast((e && e.message) || 'Those files could not be opened'); }
  };
  bar.append(go, pick);
})();
