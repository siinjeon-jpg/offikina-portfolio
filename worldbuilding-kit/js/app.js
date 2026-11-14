/* 메모 아카이브 — 화면: 세계를 고르고, 메모를 먹이고, 나무가 자라는 것을 본다 */
(function () {
  'use strict';
  var C = window.MemoCore, Sample = window.MemoSample;
  var DRAFT_KEY = 'memo-archive:feed-draft', PREF_KEY = 'memo-archive:prefs';
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  var ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r=".6"/><circle cx="4.5" cy="12" r=".6"/><circle cx="4.5" cy="18" r=".6"/>',
    branch: '<circle cx="12" cy="6" r="3"/><path d="M12 22v-9M12 17c-3-.8-5.2-2.8-6.4-5.6M12 15c2.4-.8 4.2-2.4 5.3-4.8"/>',
    export: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14"/>',
    download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14"/>',
    upload: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 20h14"/>',
    lock: '<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
    unlock: '<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8.5 11V8a3.5 3.5 0 0 1 6.8-1.2"/>',
    trash: '<path d="M4.5 7h15M10 11v6M14 11v6M6.5 7l.8 12.2A1.5 1.5 0 0 0 8.8 20.6h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7M9.5 7V4.5h5V7"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4.2h-4.2"/>',
    close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    back: '<path d="M14.5 6l-6 6 6 6"/>',
    pen: '<path d="M4.5 19.5l1-4L15.8 5.2a2 2 0 0 1 2.9 0l.1.1a2 2 0 0 1 0 2.9L8.5 18.5z"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
    sprout: '<path d="M12 21v-8M12 13c0-4 3-6.5 7-6.5 0 4-3 6.5-7 6.5zM12 15c0-3-2.2-5-5.5-5 0 3 2.2 5 5.5 5z"/>'
  };
  function icon(n) { return '<span class="ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[n] || '') + '</svg></span>'; }

  // ---------- 상태 ----------
  var state = {
    store: C.emptyStore(), view: 'map', world: null, query: '', match: null,
    sel: null, focusFact: null, drawer: false, lastSaved: null, saveError: null, corrupt: false, migrated: 0,
    draft: { title: '', body: '' },
    prefs: { quality: 'auto', flow: true, world: null }
  };
  var map = null;

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }

  function load() {
    var raw = lsGet(C.STORAGE_KEY);
    var r = C.deserialize(raw);
    if (!r.ok) { if (!lsGet(C.CORRUPT_KEY)) lsSet(C.CORRUPT_KEY, raw); state.corrupt = true; }
    state.store = r.store;
    state.migrated = r.migrated || 0;
    try { var d = JSON.parse(lsGet(DRAFT_KEY) || 'null'); if (d && typeof d.body === 'string') state.draft = { title: d.title || '', body: d.body }; } catch (e) {}
    try { var p = JSON.parse(lsGet(PREF_KEY) || 'null'); if (p) state.prefs = Object.assign(state.prefs, p); } catch (e) {}
    pickWorld(state.prefs.world);
    // 예전 버전 데이터를 세계로 옮겼다면 바로 새 형식으로 저장해 둔다 (예전 원본은 따로 보관)
    if (state.migrated && raw) { if (!lsGet('memo-archive:v1-before-worlds')) lsSet('memo-archive:v1-before-worlds', raw); persist(); }
  }
  function persist() {
    if (lsSet(C.STORAGE_KEY, C.serialize(state.store))) { state.lastSaved = new Date(); state.saveError = null; }
    else state.saveError = '브라우저 저장 공간에 쓰지 못했어요. 백업 파일로 저장해 두세요.';
    renderSaveState();
  }
  function saveDraft() { lsSet(DRAFT_KEY, JSON.stringify(state.draft)); }
  function savePrefs() { lsSet(PREF_KEY, JSON.stringify(state.prefs)); }

  function pickWorld(id) {
    var w = (id && C.findWorld(state.store, id)) || state.store.worlds.filter(function (x) { return !x.sample; })[0] || state.store.worlds[0] || null;
    state.world = w ? w.id : null;
    state.prefs.world = state.world; savePrefs();
  }
  function curWorld() { return state.world ? C.findWorld(state.store, state.world) : null; }
  function worldMemos() { return state.world ? C.memosOf(state.store, state.world) : []; }

  function commit(fn, opts) {
    opts = opts || {};
    var out;
    try { out = fn(state.store); }
    catch (e) { toast(e.message || '처리하지 못했어요.'); return null; }
    persist();
    if (!curWorld()) pickWorld(null);
    if (state.query) state.match = C.search(state.store, state.query, state.world);
    if (state.sel && !C.findMemo(state.store, state.sel)) { state.sel = null; openDrawer(false); }
    renderAll(opts.detail !== false);
    return out === undefined ? true : out;
  }
  function renderAll(withDetail) {
    renderSide(); renderList(); renderMapState(); renderFeed();
    if (withDetail !== false) renderDetail();
  }

  function kst(iso, withTime) { return C.formatKST(iso, withTime); }
  function stampForFile() { return kst(new Date().toISOString()).replace(/[.\s:]/g, function (c) { return c === ' ' ? '-' : ''; }); }

  // ---------- 검색 강조 ----------
  function qTokens() { return state.query.toLowerCase().split(/\s+/).filter(Boolean); }
  function hl(text) {
    text = String(text || '');
    var tk = qTokens(); if (!tk.length) return esc(text);
    var low = text.toLowerCase(), marks = new Uint8Array(text.length);
    tk.forEach(function (t) { var i = 0; while ((i = low.indexOf(t, i)) >= 0) { marks.fill(1, i, i + t.length); i += t.length; } });
    var out = '', on = 0;
    for (var i = 0; i < text.length; i++) {
      if (marks[i] && !on) { out += '<mark>'; on = 1; }
      if (!marks[i] && on) { out += '</mark>'; on = 0; }
      out += esc(text[i]);
    }
    return out + (on ? '</mark>' : '');
  }
  function excerpt(text, n) {
    text = String(text || '').replace(/\s*\n\s*/g, ' · ').trim();
    var tk = qTokens(), at = -1;
    tk.forEach(function (t) { var i = text.toLowerCase().indexOf(t); if (i >= 0 && (at < 0 || i < at)) at = i; });
    if (at > 50) text = '…' + text.slice(at - 24);
    return text.length > n ? text.slice(0, n - 1) + '…' : text;
  }

  // ---------- 사이드: 세계 ----------
  function renderSide() {
    var counts = {};
    state.store.memos.forEach(function (m) { counts[m.worldId] = (counts[m.worldId] || 0) + 1; });
    $('#world-list').innerHTML = state.store.worlds.map(function (w) {
      var on = w.id === state.world, n = counts[w.id] || 0;
      return '<li class="world-item' + (on ? ' on' : '') + '"><button type="button" class="world-btn" data-world="' + esc(w.id) + '" aria-pressed="' + on + '">' +
        '<span class="w-mark" style="--g:' + C.growth(n).size.toFixed(2) + '"></span><span class="w-name">' + esc(w.name) + '</span>' +
        (w.sample ? '<span class="badge-sample">샘플</span>' : '') + '<span class="w-count">' + n + '</span></button>' +
        (on ? '<button type="button" class="btn quiet small w-edit" data-act="edit-world" title="이름 바꾸기">' + icon('pen') + '<span class="sr">이름 바꾸기</span></button>' : '') + '</li>';
    }).join('') || '<li class="side-note" style="padding:4px 8px">아직 세계가 없어요</li>';
    var w = curWorld(), gc = $('#growth-card');
    if (!w) { gc.hidden = true; }
    else {
      gc.hidden = false;
      var st = C.stats(state.store, w.id), g = C.growth(st.memos);
      gc.innerHTML = '<h3>' + esc(w.name) + '</h3><div class="big-num">' + st.memos + '<small>번 먹었어요</small></div>' +
        '<div class="stage">' + g.name + '</div>' +
        '<div class="meter" role="img" aria-label="다음 단계까지 ' + Math.round(g.progress * 100) + '퍼센트"><i style="width:' + Math.round(g.progress * 100) + '%"></i></div>' +
        '<div class="side-note">' + (g.next ? '메모 <b>' + g.toNext + '개</b>를 더 먹으면 ‘' + g.next + '’로 자라요' : '하나의 세계가 되었어요. 계속 먹이면 더 빽빽해져요') + '</div>';
    }
    var has = C.hasSample(state.store), sc = $('#sample-card');
    sc.hidden = false;
    sc.className = 'side-card' + (has ? ' sample-card' : '');
    sc.innerHTML = has
      ? '<p>샘플 세계 ‘등불의 군도’가 함께 있어요. 내 세계와 섞이지 않아요.</p><button type="button" class="btn small block" data-act="clear-sample">' + icon('trash') + '샘플 지우기</button>'
      : '<p>다 자란 나무가 어떤 모습인지 먼저 보고 싶다면</p><button type="button" class="btn small block" data-act="load-sample">' + icon('sprout') + '샘플 세계 보기</button>';
    renderSaveState();
  }
  function renderSaveState() {
    var el = $('#save-state');
    if (state.saveError) { el.className = 'save-state warn'; el.textContent = state.saveError; return; }
    if (state.corrupt) { el.className = 'save-state warn'; el.textContent = '이전 저장본을 읽지 못해 따로 보관했어요'; return; }
    el.className = 'save-state';
    el.textContent = state.lastSaved ? '이 브라우저에 자동 저장 · ' + kst(state.lastSaved.toISOString()).slice(11) : '이 브라우저에 자동 저장돼요';
  }

  // ---------- 먹이기 ----------
  function renderFeed() {
    var f = $('#feed'), w = curWorld();
    f.hidden = !w;
    $('#feed-world').textContent = w ? '‘' + w.name + '’에 먹여요' : '';
    var slot = state.view === 'map' ? $('#feed-slot-map') : $('#feed-slot-list');
    if (f.parentNode !== slot) slot.appendChild(f);
    f.classList.toggle('docked', state.view === 'map');
  }
  function feed() {
    var d = state.draft, w = curWorld();
    if (!w) { toast('먼저 세계를 만들어 주세요.'); return; }
    if (!d.body.trim()) { toast('먹일 메모를 적어 주세요.'); $('#feed-body').focus(); return; }
    var before = C.growth(C.stats(state.store, w.id).memos);
    var r = commit(function (s) { return C.createMemo(s, { worldId: w.id, title: d.title, body: d.body }); }, { detail: false });
    if (!r) return;
    state.draft = { title: '', body: '' }; saveDraft();
    $('#feed-title').value = ''; $('#feed-body').value = ''; autosize($('#feed-body'));
    $('#feed').classList.remove('has-text');
    if (state.view === 'map' && document.activeElement) { document.activeElement.blur(); $('#feed').classList.remove('open'); }
    if (state.query) { state.query = ''; $('#search').value = ''; state.match = null; renderList(); renderMapState(); }
    var after = C.growth(C.stats(state.store, w.id).memos);
    if (state.view === 'list') { state.sel = r.memo.id; renderList(); renderDetail(); }
    if (after.level > before.level) toast('‘' + w.name + '’ 나무가 ' + after.name + '(으)로 자랐어요');
    else toast('먹였어요. 새 가지가 돋고 있어요', state.view === 'map' ? { label: '읽기', fn: function () { openMemo(r.memo.id); } } : null);
  }

  // ---------- 목록 ----------
  function renderList() {
    var w = curWorld();
    $('#list-eyebrow').textContent = state.query ? '찾기' : '메모 목록';
    $('#list-title').textContent = w ? (state.query ? '‘' + state.query + '’' : w.name) : '세계를 먼저 만들어 주세요';
    var body = $('#list-body');
    if (!w) { body.innerHTML = worldInviteHTML(); return; }
    var all = worldMemos();
    if (!all.length) { body.innerHTML = '<div class="empty"><h3>아직 먹인 메모가 없어요</h3><p>위에 떠오른 생각을 적고 ‘먹이기’를 누르면<br>‘' + esc(w.name) + '’ 나무에 첫 가지가 돋아요.</p></div>'; return; }
    var ms = all.filter(function (m) { return !(state.match && state.match.active) || state.match.memoIds.has(m.id); })
      .sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
    if (!ms.length) { body.innerHTML = '<div class="empty"><h3>맞는 메모가 없어요</h3><p>다른 낱말로 찾아보세요.</p><div class="btns"><button type="button" class="btn" data-act="clear-search">찾기 지우기</button></div></div>'; return; }
    body.innerHTML = '<div class="list-count">' + (state.query ? '맞는 메모 ' + ms.length + '개' : '먹인 메모 ' + ms.length + '개 · 최근 순') + '</div>' + ms.map(function (m) {
      return '<button type="button" class="memo-card" data-memo="' + esc(m.id) + '" aria-current="' + (state.sel === m.id) + '">' +
        '<div class="row"><h3 class="' + (m.title ? '' : 'untitled') + '">' + hl(C.memoTitle(m)) + '</h3><time>' + kst(m.createdAt) + '</time></div>' +
        '<p>' + hl(excerpt(m.body, 160)) + '</p>' +
        ((m.body !== m.original || m.sample) ? '<div class="tags">' + (m.body !== m.original ? '<span class="tag">고침</span>' : '') + (m.sample ? '<span class="badge-sample">샘플</span>' : '') + '</div>' : '') +
        '</button>';
    }).join('');
  }
  function worldInviteHTML() {
    return '<div class="invite"><div class="eyebrow">첫 세계</div><h3>어떤 세계를 키울까요?</h3><p>세계 하나가 나무 한 그루예요. 이름을 지어 주면<br>그 세계에 메모를 먹여 키울 수 있어요.</p>' +
      '<form class="world-form" data-form="first-world"><input class="in-text" name="name" maxlength="40" placeholder="예: 안개의 대륙" aria-label="세계 이름"><button type="submit" class="btn primary">' + icon('sprout') + '이 세계 심기</button></form>' +
      '<div class="invite-alt"><button type="button" class="btn quiet small" data-act="first-world-default">이름은 나중에 지을게요</button><button type="button" class="btn quiet small" data-act="load-sample">' + icon('branch') + '샘플 세계 보기</button></div></div>';
  }

  // ---------- 상세 (메모 읽기·고치기) ----------
  function openDrawer(on) {
    state.drawer = on;
    $('#detail').classList.toggle('open', !!on);
    var appEl = document.querySelector('.app'); if (appEl) appEl.classList.toggle('drawer-open', !!on);
    if (on) $('#map-tip').hidden = true;
    if (map && state.view === 'map') map.setInset(on && window.innerWidth > 900 ? Math.min(460, window.innerWidth - 28) + 14 : 0);
  }
  function openMemo(id, factId) {
    var m = C.findMemo(state.store, id);
    if (!m) return;
    if (m.worldId !== state.world) { state.world = m.worldId; state.prefs.world = m.worldId; savePrefs(); renderAll(false); }
    state.sel = id; state.focusFact = factId || null;
    renderDetail(); renderList(); renderMapState();
    if (state.view === 'map') openDrawer(true);
  }
  function autosize(el) { if (!el) return; el.style.height = 'auto'; el.style.height = (el.scrollHeight + 2) + 'px'; }

  function renderDetail() {
    var el = $('#detail');
    var m = state.sel && C.findMemo(state.store, state.sel);
    if (!m) {
      el.innerHTML = '<div class="detail-inner placeholder"><svg viewBox="0 0 90 90" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round"><circle cx="45" cy="24" r="12" opacity=".7"/><path d="M45 86V46M45 66c-8-3-13-8-17-16M45 60c7-3 11-7 14-13" opacity=".9"/></svg><p>메모를 고르면 여기서 읽고 고칠 수 있어요.</p></div>';
      return;
    }
    var fs = C.factsOf(state.store, m.id).sort(function (a, b) { return C.FACT_TYPES.indexOf(a.type) - C.FACT_TYPES.indexOf(b.type); });
    var conf = fs.filter(function (f) { return f.status === C.CONFIRMED; }).length;
    var edited = m.body !== m.original, revs = m.revisions || [];
    var w = C.findWorld(state.store, m.worldId);
    el.innerHTML = '<div class="detail-inner">' +
      '<div class="d-head"><div class="eyebrow">' + esc(w ? w.name : '') + ' · ' + kst(m.createdAt) + ' 먹임 (한국 시간)</div>' + (m.sample ? '<span class="badge-sample">샘플</span>' : '') +
      '<button type="button" class="btn quiet small d-close" data-act="close-drawer" aria-label="닫기">' + icon('close') + '</button></div>' +
      '<input class="in-title" id="ed-title" placeholder="제목 없음" value="' + esc(m.title) + '" aria-label="제목">' +
      '<div><div class="field-label">본문<span class="aside">' + (edited ? '원문에서 고친 본문' : '원문 그대로') + '</span></div><textarea class="in-body" id="ed-body" aria-label="본문">' + esc(m.body) + '</textarea></div>' +
      '<div class="row-end"><span class="hint" id="ed-hint">고친 뒤 저장해도 원문은 그대로 남아요</span><button type="button" class="btn primary small" id="ed-save" disabled>' + icon('check') + '수정 저장</button></div>' +
      '<details class="original"' + (edited ? ' open' : '') + '><summary><span class="lbl">원문</span><span>' + (edited ? '처음 먹인 그대로' : '지금 본문과 같아요') + '</span><span class="when">' + kst(m.createdAt) + '</span></summary>' +
      '<pre>' + esc(m.original) + '</pre>' +
      (edited || revs.length ? '<div class="orig-actions">' + (edited ? '<button type="button" class="btn small" data-act="restore-original">' + icon('refresh') + '본문을 원문으로 되돌리기</button>' : '') +
        (revs.length ? '<button type="button" class="btn quiet small" data-act="toggle-revs">고친 기록 ' + revs.length + '개</button>' : '') + '</div>' : '') +
      '<div id="revs" hidden>' + revs.slice().reverse().map(function (r) { return '<div class="rev"><time>' + kst(r.savedAt) + ' 이전 본문</time><div>' + esc(r.body) + '</div></div>'; }).join('') + '</div>' +
      '</details>' +
      '<details class="sprouts" id="sprouts"><summary><span class="lbl">이 메모에서 돋은 사실</span><span class="pill' + (conf ? ' conf' : '') + '">' + fs.length + (conf ? ' · 확정 ' + conf : '') + '</span></summary>' +
      '<p class="hint">글에서 장소·시대·인물·규칙 같은 문장을 저절로 골라 나무의 작은 가지로 붙였어요. 손대지 않아도 나무는 자라요. 맞는 것만 골라 두고 싶으면 확정해 두세요.</p>' +
      '<div class="fact-list">' + (fs.length ? fs.map(factHTML).join('') : '<p class="hint">돋은 사실이 아직 없어요.</p>') + '</div>' +
      '<div class="sprout-actions"><button type="button" class="btn quiet small" data-act="reextract">' + icon('refresh') + '본문에서 다시 찾기</button><button type="button" class="btn quiet small" data-act="add-fact">' + icon('plus') + '직접 적기</button></div>' +
      '<form class="fact-add" id="fact-add" hidden><select aria-label="유형">' + C.FACT_TYPES.map(function (t) { return '<option>' + t + '</option>'; }).join('') + '</select><input class="in-text" placeholder="사실 한 문장" aria-label="사실 내용"><button class="btn small" type="submit">추가</button></form>' +
      '</details>' +
      '<div class="d-foot"><div class="meta-line">' + (m.updatedAt !== m.createdAt ? '<span>마지막 수정 ' + kst(m.updatedAt) + '</span>' : '<span>고친 적 없음</span>') + '</div>' +
      '<button type="button" class="btn danger small" data-act="delete-memo">' + icon('trash') + '메모 지우기</button></div>' +
      '</div>';
    var t = $('#ed-title'), b = $('#ed-body'), sv = $('#ed-save');
    autosize(b);
    function dirty() { var d = t.value.trim() !== m.title || b.value !== m.body; sv.disabled = !d; $('#ed-hint').textContent = d ? '저장하지 않은 수정이 있어요 · Ctrl + Enter' : '고친 뒤 저장해도 원문은 그대로 남아요'; }
    t.addEventListener('input', dirty);
    b.addEventListener('input', function () { autosize(b); dirty(); });
    [t, b].forEach(function (x) { x.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); sv.click(); } }); });
    sv.addEventListener('click', function () {
      if (commit(function (s) { return C.updateMemo(s, m.id, { title: t.value, body: b.value }); })) toast('수정을 저장했어요. 원문은 그대로예요.');
    });
    $$('.fact textarea', el).forEach(autosize);
    var sp = $('#sprouts');
    if (state.openSprouts) sp.open = true;
    sp.addEventListener('toggle', function () { state.openSprouts = sp.open; if (sp.open) $$('.fact textarea', el).forEach(autosize); });
    if (state.focusFact) {
      var fe = el.querySelector('[data-fact="' + CSS.escape(state.focusFact) + '"]');
      state.focusFact = null;
      if (fe) { sp.open = true; $$('.fact textarea', el).forEach(autosize); setTimeout(function () { fe.scrollIntoView({ block: 'center', behavior: 'smooth' }); fe.classList.add('flash'); setTimeout(function () { fe.classList.remove('flash'); }, 1800); }, 60); }
    }
  }
  function factHTML(f) {
    var ok = f.status === C.CONFIRMED;
    return '<div class="fact' + (ok ? ' conf' : '') + '" data-fact="' + esc(f.id) + '">' +
      '<select data-fact-type aria-label="사실 유형"' + (f.locked ? ' disabled' : '') + '>' + C.FACT_TYPES.map(function (t) { return '<option' + (t === f.type ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select>' +
      '<textarea data-fact-text rows="1" aria-label="사실 내용"' + (f.locked ? ' readonly' : '') + '>' + esc(f.text) + '</textarea>' +
      '<div class="f-actions">' + (ok
        ? '<span class="status conf">' + icon('lock') + '확정 · ' + kst(f.confirmedAt, false) + '</span><button type="button" class="btn quiet small" data-fact-act="unconfirm" data-fact="' + esc(f.id) + '">' + icon('unlock') + '확정 풀기</button>'
        : '<span class="status">' + (f.origin === 'manual' ? '직접 적음' : '저절로 돋음') + '</span><button type="button" class="btn quiet small" data-fact-act="discard" data-fact="' + esc(f.id) + '">떼어내기</button><button type="button" class="btn quiet small" data-fact-act="confirm" data-fact="' + esc(f.id) + '">' + icon('check') + '확정</button>') +
      '</div></div>';
  }

  // ---------- 나무 ----------
  function ensureMap() {
    if (map) return map;
    map = new window.BranchMap($('#map-canvas'), {
      onNode: function (n) { openMemo(n.memoId, n.kind === 'fact' ? n.id : null); },
      onKeyword: function (k) { $('#search').value = k; runSearch(k); },
      onRing: function () { var w = curWorld(); if (w) editWorld(w.id); },
      onHover: showTip
    });
    map.setQuality(state.prefs.quality);
    if (!map.reduced) map.setFlow(state.prefs.flow);
    $('#map-quality').value = state.prefs.quality;
    $('#map-flow').setAttribute('aria-pressed', String(map.flow));
    return map;
  }
  function mapData() {
    var w = curWorld(), memos = worldMemos(), ids = {};
    memos.forEach(function (m) { ids[m.id] = 1; });
    var facts = state.store.facts.filter(function (f) { return ids[f.memoId]; });
    return { world: w, memos: memos, facts: facts, clusters: C.clusterMemos(memos), growth: C.growth(memos.length) };
  }
  function renderMapState() {
    var w = curWorld(), sc = $('#map-scope');
    var n = worldMemos().length;
    if (!w) sc.innerHTML = '';
    else {
      var g = C.growth(n);
      sc.innerHTML = '<div class="eyebrow">세계</div><h2>' + esc(w.name) + '</h2><p>' +
        (state.query && state.match ? '‘' + esc(state.query) + '’ 맞는 메모 ' + state.match.memoIds.size + '개' : (n ? g.name + ' · 먹인 메모 ' + n + '개' : '아직 아무것도 먹지 않은 새싹')) + '</p>' +
        (state.query ? '<button type="button" class="btn small" data-act="clear-search">' + icon('back') + '찾기 지우기</button>' : '');
    }
    var me = $('#map-empty');
    if (!w) { me.hidden = false; me.className = 'map-empty invite-wrap'; me.innerHTML = worldInviteHTML(); }
    else if (!n) { me.hidden = false; me.className = 'map-empty'; me.innerHTML = '<h3>아직 어린 새싹이에요</h3><p>아래에 떠오른 메모를 적어 먹여 주세요.<br>먹일 때마다 가지가 돋고 줄기가 굵어져요.</p>'; }
    else me.hidden = true;
    if (map) { map.setReserve(w ? 104 : 0); map.setData(mapData(), { match: state.match, selMemo: state.sel, selFact: null }); }
  }
  function showTip(h, x, y) {
    var tip = $('#map-tip');
    if (!h) { tip.hidden = true; return; }
    var html = '';
    if (h.kind === 'memo') {
      html = '<div class="t-head"><span>' + kst(h.memo.createdAt) + ' 먹임</span>' + (h.sample ? '<span class="badge-sample">샘플</span>' : '') + '</div>' +
        '<div class="t-title">' + esc(h.title) + '</div><div class="t-body">' + esc(excerpt(h.memo.body, 90)) + '</div><div class="t-foot">눌러서 읽기</div>';
    } else if (h.kind === 'fact') {
      html = '<div class="t-head"><span>메모에서 돋은 ' + h.type + '</span>' + (h.confirmed ? '<span class="status conf">' + icon('lock') + '확정</span>' : '') + '</div>' +
        '<div class="t-body">' + esc(h.text) + '</div><div class="t-foot">' + esc(h.memoTitle) + ' — 눌러서 읽기</div>';
    } else if (h.kind === 'keyword') {
      html = '<div class="t-head"><span>닮은 메모끼리 모인 가지</span></div><div class="t-title">' + esc(h.keyword) + '</div><div class="t-foot">메모 ' + h.size + '개 — 눌러서 이 메모들만 비추기</div>';
    } else if (h.kind === 'ring') {
      var g = h.growth;
      html = '<div class="t-title">' + esc(h.world ? h.world.name : '') + '</div><div class="t-body">' + g.name + ' · 먹인 메모 ' + g.memos + '개</div><div class="t-foot">' + (g.next ? '밝은 호가 ‘' + g.next + '’까지 자란 정도예요 · 눌러서 이름 바꾸기' : '눌러서 이름 바꾸기') + '</div>';
    }
    tip.innerHTML = html; tip.hidden = false;
    var pane = $('#map-pane').getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    var lx = x + 18, ly = y + 16;
    if (lx + tw > pane.width - 12) lx = x - tw - 14;
    if (ly + th > pane.height - 12) ly = y - th - 12;
    tip.style.left = Math.max(8, lx) + 'px'; tip.style.top = Math.max(8, ly) + 'px';
  }

  function setView(v) {
    state.view = v;
    $('#app').dataset.view = v;
    $$('[data-view-btn]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.viewBtn === v)); });
    $('#map-pane').hidden = v !== 'map';
    $('#list-pane').hidden = v !== 'list';
    renderFeed();
    if (v === 'map') { ensureMap(); renderMapState(); map.show(); openDrawer(!!state.sel && state.drawer); }
    else { if (map) map.hide(); $('#map-tip').hidden = true; $('#detail').classList.remove('open'); renderList(); renderDetail(); }
  }
  function switchWorld(id) {
    if (id === state.world) return;
    state.world = id; state.prefs.world = id; savePrefs();
    state.sel = null; state.query = ''; state.match = null; $('#search').value = '';
    openDrawer(false);
    renderAll();
  }

  // ---------- 세계 만들기·이름·지우기 ----------
  function newWorld() {
    openModal('<h2>새 세계 만들기</h2><p>세계마다 따로 나무가 자라요. 지금 세계의 메모는 그대로 남아요.</p>' +
      '<form class="world-form" data-form="modal-world"><input class="in-text" name="name" maxlength="40" placeholder="세계 이름" aria-label="세계 이름" autofocus></form>' +
      '<div class="m-actions"><button type="button" class="btn" data-x="cancel">취소</button><button type="button" class="btn primary" data-x="ok">' + icon('sprout') + '심기</button></div>',
      function (root, close) {
        var inp = $('input', root);
        function go() { var w = commit(function (s) { return C.createWorld(s, inp.value); }); if (w) { close(); switchWorld(w.id); toast('‘' + w.name + '’ 세계를 심었어요'); setTimeout(function () { $('#feed-body').focus(); }, 300); } }
        root.addEventListener('click', function (e) { var b = e.target.closest('[data-x]'); if (!b) return; if (b.dataset.x === 'ok') go(); else close(); });
        $('form', root).addEventListener('submit', function (e) { e.preventDefault(); go(); });
        setTimeout(function () { inp.focus(); }, 30);
      });
  }
  function editWorld(id) {
    var w = C.findWorld(state.store, id); if (!w) return;
    var n = C.memosOf(state.store, id).length;
    openModal('<h2>세계 이름 바꾸기</h2>' +
      '<form class="world-form" data-form="modal-world"><input class="in-text" name="name" maxlength="40" value="' + esc(w.name) + '" aria-label="세계 이름"></form>' +
      '<div class="m-actions spread"><button type="button" class="btn danger small" data-x="delete">' + icon('trash') + '이 세계 지우기</button><span></span><button type="button" class="btn" data-x="cancel">취소</button><button type="button" class="btn primary" data-x="ok">저장</button></div>',
      function (root, close) {
        var inp = $('input', root);
        function go() { if (commit(function (s) { return C.renameWorld(s, id, inp.value); })) { close(); toast('이름을 바꿨어요'); } }
        root.addEventListener('click', function (e) {
          var b = e.target.closest('[data-x]'); if (!b) return;
          if (b.dataset.x === 'ok') go();
          else if (b.dataset.x === 'delete') {
            confirmBox({ title: '‘' + esc(w.name) + '’ 세계를 지울까요?', body: '이 세계에 먹인 메모 ' + n + '개와 거기서 돋은 사실이 모두 지워지고 되돌릴 수 없어요. 다른 세계는 그대로예요. 필요하면 먼저 백업해 두세요.', ok: '세계 지우기', danger: true })
              .then(function (yes) { if (yes && commit(function (s) { return C.deleteWorld(s, id); })) { state.sel = null; openDrawer(false); pickWorld(null); renderAll(); toast('세계를 지웠어요'); } });
          } else close();
        });
        $('form', root).addEventListener('submit', function (e) { e.preventDefault(); go(); });
        setTimeout(function () { inp.focus(); inp.select(); }, 30);
      });
  }

  // ---------- 모달 / 알림 ----------
  var dlg = $('#modal'), modalGen = 0;
  function openModal(html, bind) {
    modalGen++;
    $('#modal-inner').innerHTML = html;
    if (!dlg.open) dlg.showModal();
    var close = function () { if (dlg.open) dlg.close(); };
    if (bind) bind($('#modal-inner'), close);
    return close;
  }
  function confirmBox(o) {
    return new Promise(function (res) {
      var done = false, gen;
      openModal('<h2>' + o.title + '</h2><p>' + o.body + '</p><div class="m-actions"><button type="button" class="btn" data-x="no">' + (o.cancel || '취소') + '</button><button type="button" class="btn ' + (o.danger ? 'danger' : 'primary') + '" data-x="yes">' + o.ok + '</button></div>',
        function (root, close) {
          root.addEventListener('click', function (e) { var b = e.target.closest('[data-x]'); if (!b || done) return; done = true; close(); res(b.dataset.x === 'yes'); });
          gen = modalGen;
          dlg.addEventListener('close', function h() {
            dlg.removeEventListener('close', h);
            if (gen !== modalGen) return;
            if (!done) { done = true; res(false); }
          });
        });
      $('#modal-inner [data-x="no"]').focus();
    });
  }
  function toast(msg, action) {
    var el = document.createElement('div');
    el.className = 'toast'; el.innerHTML = '<span>' + esc(msg) + '</span>';
    if (action) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'btn small'; b.textContent = action.label;
      b.addEventListener('click', function () { action.fn(); kill(); }); el.appendChild(b);
    }
    $('#toasts').appendChild(el);
    var t = setTimeout(kill, action ? 6000 : 3200);
    function kill() { clearTimeout(t); el.classList.add('out'); setTimeout(function () { el.remove(); }, 320); }
  }
  function download(name, obj) {
    var blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // ---------- 내보내기 / 백업 ----------
  function showExport() {
    var w = curWorld();
    if (!w) { toast('내보낼 세계가 없어요.'); return; }
    var o = { includeSample: false, confirmedOnly: false };
    function data() { return C.buildWorldExport(state.store, w.id, o); }
    function draw(root) {
      var d = data();
      var hasSample = C.memosOf(state.store, w.id).some(function (m) { return m.sample; });
      var short = { format: d.format, world: d.world, counts: d.counts, memos: d.memos.slice(0, 1), facts: d.facts.slice(0, 2) };
      var preview = d.counts.memos ? JSON.stringify(short, null, 2) + '\n// 실제 파일에는 메모 ' + d.counts.memos + '개, 사실 ' + d.counts.facts + '개와 필드 설명이 모두 들어가요.' : '// 내보낼 메모가 없어요.' + (hasSample ? '\n// 샘플 세계라면 ‘샘플도 넣기’를 켜 보세요.' : '');
      root.innerHTML = '<h2>‘' + esc(w.name) + '’ 내보내기</h2>' +
        '<p>이 세계에 먹인 메모와, 메모에서 돋은 사실을 JSON 파일 하나로 저장해요. Character DNA 같은 다른 도구로 옮길 때 쓰세요. 이 프로그램은 다른 도구의 파일을 열거나 고치지 않아요.</p>' +
        '<div class="stat-line"><div><b>' + d.counts.memos + '</b>메모</div><div><b>' + d.counts.facts + '</b>사실</div><div><b>' + d.counts.confirmedFacts + '</b>그중 확정</div></div>' +
        '<div class="checks"><label class="check"><input type="checkbox" data-o="confirmedOnly"' + (o.confirmedOnly ? ' checked' : '') + '> 확정한 사실만 넣기</label>' +
        (hasSample ? '<label class="check"><input type="checkbox" data-o="includeSample"' + (o.includeSample ? ' checked' : '') + '> 샘플도 넣기 (시험용)</label>' : '') + '</div>' +
        '<table class="schema"><tbody>' + Object.keys(d.fields).map(function (k) { return '<tr><td>' + k + '</td><td>' + esc(d.fields[k]) + '</td></tr>'; }).join('') + '</tbody></table>' +
        '<pre aria-label="미리보기">' + esc(preview) + '</pre>' +
        '<div class="m-actions"><button type="button" class="btn" data-x="close">닫기</button><button type="button" class="btn" data-x="copy"' + (d.counts.memos ? '' : ' disabled') + '>' + icon('copy') + '복사</button><button type="button" class="btn primary" data-x="save"' + (d.counts.memos ? '' : ' disabled') + '>' + icon('download') + 'JSON 파일 저장</button></div>';
      $$('[data-o]', root).forEach(function (cb) { cb.addEventListener('change', function () { o[cb.dataset.o] = cb.checked; draw(root); }); });
    }
    openModal('', function (root, close) {
      draw(root);
      root.addEventListener('click', function (e) {
        var b = e.target.closest('[data-x]'); if (!b) return;
        var d = data();
        if (b.dataset.x === 'close') close();
        if (b.dataset.x === 'save') { download(w.name.replace(/[\\/:*?"<>|]/g, '') + '-세계-' + stampForFile() + '.json', d); toast('메모 ' + d.counts.memos + '개를 파일로 저장했어요.'); }
        if (b.dataset.x === 'copy') {
          var txt = JSON.stringify(d, null, 2);
          (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { toast('JSON을 복사했어요.'); }, function () { toast('복사하지 못했어요. 파일 저장을 써 주세요.'); });
        }
      });
    });
  }
  function doBackup() {
    var b = C.buildBackup(state.store);
    download('메모아카이브-백업-' + stampForFile() + '.json', b);
    toast('세계 ' + b.counts.worlds + '개 · 메모 ' + b.counts.memos + '개를 백업했어요.');
  }
  function doImport(file) {
    var fr = new FileReader();
    fr.onload = function () {
      var parsed;
      try { parsed = C.parseImport(String(fr.result)); }
      catch (e) { openModal('<h2>불러오지 못했어요</h2><p>' + esc(e.message) + '</p><div class="m-actions"><button type="button" class="btn primary" data-x="ok">확인</button></div>', function (r, close) { r.addEventListener('click', function (ev) { if (ev.target.closest('[data-x]')) close(); }); }); return; }
      var inc = parsed.store, cur = state.store;
      openModal('<h2>백업 불러오기</h2><p>‘' + esc(file.name) + '’에서 세계 <b>' + inc.worlds.length + '</b>개, 메모 <b>' + inc.memos.length + '</b>개를 찾았어요.' + (parsed.migrated ? ' 세계가 없던 예전 메모 ' + parsed.migrated + '개는 ‘' + C.DEFAULT_WORLD_NAME + '’ 세계로 묶어요(샘플은 샘플 세계로).' : '') + (parsed.dropped ? ' 읽을 수 없는 항목 ' + parsed.dropped + '개는 건너뛰어요.' : '') + '</p>' +
        '<p>지금 이 브라우저에는 세계 ' + cur.worlds.length + '개, 메모 ' + cur.memos.length + '개가 있어요. 어떻게 할까요?</p>' +
        '<div class="choice"><button type="button" data-x="merge"><b>합치기 (권장)</b><span>지금 세계와 메모는 그대로 두고, 없는 것만 더해요.</span></button>' +
        '<button type="button" data-x="replace"><b>모두 바꾸기</b><span>지금 데이터를 이 백업으로 바꿔요. 바꾸기 전 상태는 한 번 보관해 두어 되돌릴 수 있어요.</span></button></div>' +
        '<div class="m-actions"><button type="button" class="btn" data-x="cancel">취소</button></div>',
        function (root, close) {
          root.addEventListener('click', function (e) {
            var b = e.target.closest('[data-x]'); if (!b) return;
            if (b.dataset.x === 'cancel') return close();
            if (b.dataset.x === 'merge') {
              close();
              var res = C.mergeStores(state.store, inc);
              commit(function (s) { s.worlds = res.store.worlds; s.memos = res.store.memos; s.facts = res.store.facts; });
              toast('세계 ' + res.added.worlds + '개, 메모 ' + res.added.memos + '개를 더했어요' + (res.skipped.memos ? ' · 이미 있는 메모 ' + res.skipped.memos + '개는 건너뜀' : ''));
            }
            if (b.dataset.x === 'replace') {
              confirmBox({ title: '정말 모두 바꿀까요?', body: '지금 세계 ' + cur.worlds.length + '개와 메모 ' + cur.memos.length + '개가 백업 내용으로 바뀌어요. 바꾸기 직전 상태는 이 브라우저에 한 번 보관돼서 바로 되돌릴 수 있어요.', ok: '모두 바꾸기', danger: true })
                .then(function (yes) {
                  if (!yes) return;
                  lsSet(C.SNAPSHOT_KEY, C.serialize(state.store));
                  state.sel = null; openDrawer(false);
                  commit(function (s) { s.worlds = C.clone(inc.worlds); s.memos = C.clone(inc.memos); s.facts = C.clone(inc.facts); });
                  pickWorld(state.world); renderAll();
                  toast('백업으로 바꿨어요.', { label: '되돌리기', fn: undoReplace });
                });
            }
          });
        });
    };
    fr.onerror = function () { toast('파일을 읽지 못했어요.'); };
    fr.readAsText(file);
  }
  function undoReplace() {
    var r = C.deserialize(lsGet(C.SNAPSHOT_KEY));
    if (!r.ok) { toast('되돌릴 상태를 찾지 못했어요.'); return; }
    commit(function (s) { s.worlds = r.store.worlds; s.memos = r.store.memos; s.facts = r.store.facts; });
    pickWorld(state.world); renderAll();
    toast('바꾸기 전으로 되돌렸어요.');
  }
  function loadSample() {
    var r = commit(function (s) { return Sample.load(s); });
    if (!r) return;
    switchWorld(r.world.id);
    if (state.view !== 'map') setView('map');
    toast(r.memos ? '샘플 세계 ‘등불의 군도’를 열었어요. 샘플 표시로 구분돼요.' : '샘플 세계로 왔어요.');
  }
  function clearSample() {
    confirmBox({ title: '샘플을 지울까요?', body: '샘플 세계 ‘등불의 군도’와 그 메모만 지워요. 내가 만든 세계는 그대로예요.', ok: '샘플 지우기', danger: true }).then(function (yes) {
      if (!yes) return;
      var r = commit(function (s) { return C.clearSample(s); });
      if (r) { pickWorld(state.world); renderAll(); toast('샘플을 지웠어요.'); }
    });
  }
  function firstWorld(name) {
    var w = commit(function (s) { return C.createWorld(s, name); });
    if (!w) return;
    switchWorld(w.id);
    toast('‘' + w.name + '’ 세계를 심었어요. 첫 메모를 먹여 주세요');
    setTimeout(function () { var b = $('#feed-body'); if (b) b.focus(); }, 300);
  }

  function runSearch(q) {
    state.query = (q || '').trim();
    state.match = state.query ? C.search(state.store, state.query, state.world) : null;
    renderList(); renderMapState();
  }

  // ---------- 이벤트 ----------
  function onClick(e) {
    var t = e.target;
    var act = t.closest('[data-act]');
    if (act) {
      var a = act.dataset.act;
      if (a === 'load-sample') return loadSample();
      if (a === 'clear-sample') return clearSample();
      if (a === 'first-world-default') return firstWorld('');
      if (a === 'edit-world') return editWorld(state.world);
      if (a === 'clear-search') { $('#search').value = ''; return runSearch(''); }
      if (a === 'close-drawer') { if (state.view === 'map') openDrawer(false); state.sel = null; renderList(); renderMapState(); if (state.view !== 'map') renderDetail(); return; }
      if (a === 'toggle-revs') { var r = $('#revs'); r.hidden = !r.hidden; return; }
      if (a === 'restore-original') {
        var m0 = C.findMemo(state.store, state.sel);
        if (m0 && commit(function (s) { return C.updateMemo(s, m0.id, { body: m0.original }); })) toast('본문을 원문으로 되돌렸어요. 고친 본문은 기록에 남아 있어요.');
        return;
      }
      if (a === 'reextract') { var n = commit(function (s) { return C.reextract(s, state.sel); }); if (n) toast(n.length ? '새로 ' + n.length + '개가 돋았어요.' : '새로 찾은 문장이 없어요.'); return; }
      if (a === 'add-fact') { var f = $('#fact-add'); f.hidden = !f.hidden; if (!f.hidden) $('input', f).focus(); return; }
      if (a === 'delete-memo') {
        var m = C.findMemo(state.store, state.sel); if (!m) return;
        var fs = C.factsOf(state.store, m.id);
        confirmBox({ title: '이 메모를 지울까요?', body: '‘' + esc(C.memoTitle(m)) + '’의 원문과 거기서 돋은 사실 ' + fs.length + '개가 함께 지워지고 되돌릴 수 없어요. 나무에서도 그 가지가 사라져요.', ok: '지우기', danger: true })
          .then(function (yes) { if (yes && commit(function (s) { return C.deleteMemo(s, m.id); })) toast('메모를 지웠어요.'); });
        return;
      }
    }
    var fa = t.closest('[data-fact-act]');
    if (fa) {
      var id = fa.dataset.fact, k = fa.dataset.factAct;
      if (k === 'confirm') commit(function (s) { return C.confirmFact(s, id); });
      if (k === 'unconfirm') commit(function (s) { return C.unconfirmFact(s, id); });
      if (k === 'discard') commit(function (s) { return C.deleteFact(s, id); });
      return;
    }
    var wb = t.closest('[data-world]'); if (wb) return switchWorld(wb.dataset.world);
    var mc = t.closest('[data-memo]'); if (mc) return openMemo(mc.dataset.memo);
    var vb = t.closest('[data-view-btn]'); if (vb) return setView(vb.dataset.viewBtn);
  }

  function bind() {
    $$('[data-icon]').forEach(function (s) { s.outerHTML = icon(s.dataset.icon); });
    document.addEventListener('click', onClick);
    document.addEventListener('submit', function (e) {
      var f = e.target;
      if (f.id === 'feed') { e.preventDefault(); return feed(); }
      if (f.dataset && f.dataset.form === 'first-world') { e.preventDefault(); return firstWorld($('input', f).value); }
      if (f.id === 'fact-add') {
        e.preventDefault();
        var sel = $('select', f), inp = $('input', f);
        state.openSprouts = true;
        if (commit(function (s) { return C.addFact(s, state.sel, sel.value, inp.value); })) toast('사실을 적어 두었어요.');
      }
    });
    document.addEventListener('change', function (e) {
      var fe = e.target.closest && e.target.closest('.fact'); if (!fe) return;
      var id = fe.dataset.fact;
      if (e.target.matches('[data-fact-type]')) commit(function (s) { return C.updateFact(s, id, { type: e.target.value }); });
    });
    document.addEventListener('focusout', function (e) {
      if (!e.target.matches || !e.target.matches('[data-fact-text]')) return;
      var id = e.target.closest('.fact').dataset.fact, f = C.findFact(state.store, id);
      if (f && !f.locked && e.target.value.replace(/\s+/g, ' ').trim() !== f.text) {
        if (!e.target.value.trim()) { e.target.value = f.text; toast('없애려면 ‘떼어내기’를 눌러 주세요.'); return; }
        commit(function (s) { return C.updateFact(s, id, { text: e.target.value }); });
      }
    });
    document.addEventListener('input', function (e) { if (e.target.matches && e.target.matches('[data-fact-text]')) autosize(e.target); });
    document.addEventListener('keydown', function (e) {
      if (e.target.matches && e.target.matches('[data-fact-text]') && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.target.blur(); }
    });
    // 먹이기 입력
    var ft = $('#feed-title'), fb = $('#feed-body'), feedEl = $('#feed');
    ft.value = state.draft.title; fb.value = state.draft.body;
    function syncDraft() { state.draft.title = ft.value; state.draft.body = fb.value; saveDraft(); feedEl.classList.toggle('has-text', !!fb.value.trim()); }
    ft.addEventListener('input', syncDraft);
    fb.addEventListener('input', function () { autosize(fb); syncDraft(); });
    [ft, fb].forEach(function (x) { x.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); feed(); } }); });
    feedEl.addEventListener('focusin', function () { feedEl.classList.add('open'); });
    feedEl.addEventListener('focusout', function () { setTimeout(function () { if (!feedEl.contains(document.activeElement) && !fb.value.trim() && !ft.value.trim()) feedEl.classList.remove('open'); }, 120); });
    if (fb.value.trim()) feedEl.classList.add('open', 'has-text');

    var timer = 0;
    $('#search').addEventListener('input', function (e) { clearTimeout(timer); timer = setTimeout(function () { runSearch(e.target.value); }, 120); });
    $('#search').addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.target.value = ''; runSearch(''); e.target.blur(); } });
    $('#btn-new-world').addEventListener('click', newWorld);
    $('#btn-export').addEventListener('click', showExport);
    $('#btn-backup').addEventListener('click', doBackup);
    $('#btn-import').addEventListener('click', function () { $('#file-import').click(); });
    $('#file-import').addEventListener('change', function (e) { var f = e.target.files[0]; e.target.value = ''; if (f) doImport(f); });
    $('#map-quality').addEventListener('change', function (e) { state.prefs.quality = e.target.value; savePrefs(); ensureMap().setQuality(e.target.value); });
    $('#map-flow').addEventListener('click', function (e) { var on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', String(on)); state.prefs.flow = on; savePrefs(); ensureMap().setFlow(on); });
    $('#map-fit').addEventListener('click', function () { ensureMap().fit(); });
    document.addEventListener('keydown', function (e) {
      var typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || dlg.open;
      if (e.key === 'Escape' && !dlg.open && state.view === 'map' && state.drawer && !typing) { openDrawer(false); state.sel = null; renderMapState(); return; }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '/') { e.preventDefault(); $('#search').focus(); }
      else if (e.key === 'n' || e.key === 'N' || e.key === 'ㅜ') { var b = $('#feed-body'); if (b && curWorld()) { e.preventDefault(); b.focus(); } }
    });
    window.addEventListener('storage', function (e) {
      if (e.key !== C.STORAGE_KEY) return;
      var r = C.deserialize(e.newValue); if (!r.ok) return;
      state.store = r.store;
      if (!curWorld()) pickWorld(null);
      if (state.query) state.match = C.search(state.store, state.query, state.world);
      renderAll(!document.activeElement || !/INPUT|TEXTAREA/.test(document.activeElement.tagName));
    });
  }

  load(); bind();
  renderAll();
  setView(/[?&]view=list/.test(location.search) ? 'list' : 'map');
  if (state.corrupt) toast('이전 저장본을 읽지 못해서 지우지 않고 따로 보관해 두었어요.');
  if (state.migrated) toast('세계가 없던 예전 메모 ' + state.migrated + '개를 세계로 옮겼어요(내 메모는 ‘' + C.DEFAULT_WORLD_NAME + '’, 샘플은 샘플 세계). 지운 것은 없어요.');
  window.__memoArchive = { state: state, setView: setView, openMemo: openMemo, switchWorld: switchWorld, loadSample: loadSample, feed: feed, getMap: function () { return map; } };
})();
