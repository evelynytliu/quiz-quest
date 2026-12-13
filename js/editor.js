/* Parent area (Chinese UI): the question banks on this device, plus backup
   (export / import) and reset. Questions are no longer written here. */
window.Editor = (function () {
  const $ = id => document.getElementById(id);
  const els = { packManager: $('pack-manager') };

  function init() {
    $('export-btn').addEventListener('click', onExport);
    $('import-file').addEventListener('change', onImport);
    $('reset-btn').addEventListener('click', onReset);
  }

  function refresh() {
    renderPackManager();
  }

  /* ---------- pack manager ---------- */
  function renderPackManager() {
    els.packManager.innerHTML = '';
    // the auto-generated games have no editable questions — skip them here
    Store.getPacks().filter(p => !p.generated).forEach(p => {
      const row = document.createElement('div');
      row.className = 'pm-row';
      const cnt = p.generated ? '自動出題' : (Store.questionsFor(p.id).length + ' 題');
      row.innerHTML = `<span class="pm-emoji">${p.emoji}</span>
        <span class="pm-name">${escapeHtml(p.name)}</span>
        <span class="pm-count">${cnt}</span>`;
      if (!p.generated) {
        const del = document.createElement('button');
        del.className = 'pm-del'; del.textContent = '🗑️'; del.title = '刪除主題';
        del.addEventListener('click', () => {
          if (confirm(`刪除主題「${p.name}」與它的所有題目？`)) { Store.deletePack(p.id); refresh(); }
        });
        row.appendChild(del);
      }
      els.packManager.appendChild(row);
    });
  }

  /* ---------- backup ---------- */
  function onExport() {
    const blob = new Blob([Store.exportJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const d = new Date();
    a.href = url;
    a.download = `quiz-quest-backup-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash('⬇️ 已匯出備份檔');
  }

  function onImport(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        if (!confirm('匯入會「覆蓋」目前的題庫，確定嗎？(建議先匯出備份)')) return;
        Store.importJSON(reader.result);
        refresh();
        flash('⬆️ 匯入成功！');
      } catch (err) { alert('匯入失敗：' + err.message); }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function onReset() {
    if (!confirm('還原成預設題庫？你自己新增的題目會被清除 (建議先匯出備份)。')) return;
    Store.resetDefaults();
    refresh();
    flash('♻️ 已還原預設題庫');
  }

  /* ---------- helpers ---------- */
  let flashTimer = null;
  function flash(msg) {
    let t = document.getElementById('toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#26890c;color:#fff;padding:12px 22px;border-radius:999px;font-weight:700;z-index:500;box-shadow:0 6px 18px rgba(0,0,0,.3)';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.opacity = '1';
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { t.style.transition = 'opacity .4s'; t.style.opacity = '0'; }, 1600);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  return { init, refresh };
})();
