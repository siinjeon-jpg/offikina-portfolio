/*
 * 메모 아카이브 — 데이터 엔진 (UI와 분리된 순수 로직)
 * 구조: 세계(worlds) ⊃ 메모(memos) ⊃ 사실 초안(facts). 분류는 없고, 세계만 나눈다.
 * 브라우저에서는 window.MemoCore, Node에서는 require()로 쓸 수 있다.
 * 원칙: 메모의 원문(original)은 저장된 그대로 보존되며 어떤 함수도 자동으로 바꾸지 않는다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MemoCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FACT_TYPES = ['장소', '시대', '세력', '규칙', '역사', '인물', '기타'];
  var DRAFT = '미확정';
  var CONFIRMED = '확정';
  var STORAGE_KEY = 'memo-archive:v1';
  var SNAPSHOT_KEY = 'memo-archive:before-replace';
  var CORRUPT_KEY = 'memo-archive:corrupt-backup';

  // ---------- 기본 유틸 ----------
  var counter = 0;
  function uid(prefix) {
    counter = (counter + 1) % 1679616;
    return prefix + '_' + Date.now().toString(36) + counter.toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function nowISO() { return new Date().toISOString(); }
  function emptyStore() { return { format: 'memo-archive.store', version: 2, worlds: [], memos: [], facts: [] }; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function isStr(s) { return typeof s === 'string'; }

  function normTags(input) {
    var list = Array.isArray(input) ? input : isStr(input) ? input.split(/[,，#\n]+/) : [];
    var out = [];
    list.forEach(function (t) {
      var v = String(t || '').trim().replace(/\s+/g, ' ');
      if (v && out.indexOf(v) < 0 && v.length <= 30) out.push(v);
    });
    return out.slice(0, 12);
  }

  function formatKST(iso, withTime) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d)) return '';
    var opt = { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' };
    if (withTime !== false) { opt.hour = '2-digit'; opt.minute = '2-digit'; opt.hour12 = false; }
    try {
      var parts = new Intl.DateTimeFormat('ko-KR', opt).formatToParts(d);
      var g = {}; parts.forEach(function (p) { g[p.type] = p.value; });
      var s = g.year + '.' + g.month + '.' + g.day;
      if (withTime !== false) s += ' ' + (g.hour === '24' ? '00' : g.hour) + ':' + g.minute;
      return s;
    } catch (e) {
      var k = new Date(d.getTime() + 9 * 3600e3);
      var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
      var s2 = k.getUTCFullYear() + '.' + p2(k.getUTCMonth() + 1) + '.' + p2(k.getUTCDate());
      if (withTime !== false) s2 += ' ' + p2(k.getUTCHours()) + ':' + p2(k.getUTCMinutes());
      return s2;
    }
  }

  // ---------- 한국어 키워드 판별 ----------
  // 한 글자 단어(성, 섬, 탑 …)는 오탐이 많아 조사·공백이 붙은 경우에만 인정한다.
  var JOSA = '(?:은|는|이|가|을|를|의|에|에서|으로|로|과|와|도|만|\\s|[.,!?]|$)';
  function makeMatcher(words) {
    var multi = [], single = [];
    words.forEach(function (w) { (w.length === 1 ? single : multi).push(w); });
    var re = single.length ? new RegExp('(?:^|[\\s"\'“‘「『(])(?:' + single.join('|') + ')' + JOSA, 'g') : null;
    return function (text) {
      var n = 0;
      for (var i = 0; i < multi.length; i++) if (text.indexOf(multi[i]) >= 0) n++;
      if (re) { re.lastIndex = 0; var m = text.match(re); if (m) n += m.length; }
      return n;
    };
  }

  var TYPE_RULES = [
    { type: '규칙', m: makeMatcher(['규칙', '법칙', '금기', '조건', '대가', '제약', '반드시', '할 수 없', '수 없다', '안 된다', '불가능', '금지', '오직', '어긴', '어기면', '못한다', '지 못', '변한다', '때만']), w: 1.5 },
    { type: '시대', m: makeMatcher(['시대', '세기', '연도', '시절', '고대', '중세', '근대', '미래', '기원전', '연호', '원년', '년 전', '년 후', '년간', '제국력', '시대에']), re: /\d{1,5}\s*(?:년|세기)/, w: 1.3 },
    { type: '세력', m: makeMatcher(['왕국', '제국', '길드', '교단', '조직', '세력', '가문', '연합', '공화국', '기사단', '조합', '결사', '상단', '부족', '왕가', '황실', '군단', '협회', '교회', '파벌', '귀족']), w: 1.2 },
    { type: '역사', m: makeMatcher(['전쟁', '멸망', '건국', '혁명', '전설', '사건', '일어났', '있었다', '시작되었', '무너', '몰락', '봉인', '기록', '대전', '반란', '옛날', '세웠다', '전해진다', '섬겼다', '지배했다']), w: 1.0 },
    { type: '장소', m: makeMatcher(['장소', '도시', '마을', '산맥', '숲속', '사막', '바다', '대륙', '수도', '항구', '지하', '골목', '왕도', '성채', '유적', '협곡', '호수', '신전', '시장', '거리', '국경', '에 있는', '에 위치', '군도', '등대', '섬', '탑', '숲', '성']), w: 1.0 },
    { type: '인물', m: makeMatcher(['여왕', '황제', '마녀', '기사', '주인공', '소년', '소녀', '라는 이름', '이름은', '그는', '그녀는', '현자', '사제', '상인', '도둑', '왕자', '공주', '후손', '견습', '살 ', '왕']), w: 1.0 }
  ];
  var LABEL_RE = /^\s*(장소|시대|세력|규칙|역사|인물|기타)\s*[:：]\s*(.+)$/;
  var QUOTE_RE = /["“'‘「『]([^"”'’」』\n]{1,24})["”'’」』]/g;

  function splitSentences(text) {
    var out = [];
    String(text || '').split(/\r?\n+/).forEach(function (line) {
      line = line.replace(/^\s*(?:[-*•·]|\d+[.)])\s+/, '').trim();
      if (!line) return;
      if (LABEL_RE.test(line)) { out.push(line); return; }
      line.split(/(?<=[.!?。…])\s+/).forEach(function (s) {
        s = s.trim();
        if (s) out.push(s);
      });
    });
    return out;
  }

  function factTypeOf(sentence) {
    var lab = sentence.match(LABEL_RE);
    if (lab) return { type: lab[1], text: lab[2].trim(), score: 99 };
    var best = null, bestScore = 0;
    TYPE_RULES.forEach(function (r) {
      var s = r.m(sentence);
      if (r.re && r.re.test(sentence)) s += 1.5;
      s *= r.w;
      if (s > bestScore) { bestScore = s; best = r.type; }
    });
    if (!best) {
      QUOTE_RE.lastIndex = 0;
      if (QUOTE_RE.test(sentence)) { best = '인물'; bestScore = 0.8; }
    }
    return best ? { type: best, text: sentence, score: bestScore } : null;
  }

  function normText(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  function factKey(s) { return normText(s).replace(/[.!?。…\s]/g, ''); }

  /** 원문에서 사실 초안을 뽑는다. API 없이 단순 규칙만 쓰므로 완벽하지 않다. */
  function extractFacts(text, opts) {
    opts = opts || {};
    var limit = opts.limit || 10;
    var out = [], seen = {};
    splitSentences(text).forEach(function (s) {
      if (out.length >= limit) return;
      if (s.length < 4 || /[?？]$/.test(s)) return; // 질문은 사실이 아니다
      var r = factTypeOf(s);
      if (!r) return;
      var txt = normText(r.text);
      if (txt.length > 240) txt = txt.slice(0, 239) + '…';
      var k = factKey(txt);
      if (!k || seen[k]) return;
      seen[k] = 1;
      out.push({ type: r.type, text: txt });
    });
    return out;
  }

  // ---------- 저장소 조작 ----------
  function findMemo(store, id) { for (var i = 0; i < store.memos.length; i++) if (store.memos[i].id === id) return store.memos[i]; return null; }
  function findFact(store, id) { for (var i = 0; i < store.facts.length; i++) if (store.facts[i].id === id) return store.facts[i]; return null; }
  function factsOf(store, memoId) { return store.facts.filter(function (f) { return f.memoId === memoId; }); }

  function makeFact(memo, type, text, origin, at) {
    return {
      id: uid('f'), memoId: memo.id,
      type: FACT_TYPES.indexOf(type) >= 0 ? type : '기타',
      text: normText(text), status: DRAFT, locked: false,
      origin: origin || 'auto', createdAt: at || nowISO(), updatedAt: at || nowISO(), confirmedAt: null,
      sample: !!memo.sample
    };
  }

  // ---------- 세계 ----------
  var DEFAULT_WORLD_NAME = '첫 번째 세계';
  function findWorld(store, id) { for (var i = 0; i < store.worlds.length; i++) if (store.worlds[i].id === id) return store.worlds[i]; return null; }
  function cleanWorldName(name) { var n = normText(name).slice(0, 40); return n; }
  function createWorld(store, name, opts) {
    opts = opts || {};
    var w = { id: opts.id || uid('w'), name: cleanWorldName(name) || DEFAULT_WORLD_NAME, createdAt: opts.createdAt || nowISO(), sample: !!opts.sample };
    store.worlds.push(w);
    return w;
  }
  function renameWorld(store, id, name) {
    var w = findWorld(store, id);
    if (!w) throw new Error('세계를 찾을 수 없어요.');
    var n = cleanWorldName(name);
    if (!n) throw new Error('세계 이름을 적어 주세요.');
    w.name = n;
    return w;
  }
  /** 세계와 그 세계의 메모·사실을 지운다. 다른 세계는 건드리지 않는다. */
  function deleteWorld(store, id) {
    var ids = {}, nm = 0, nf = store.facts.length;
    store.memos = store.memos.filter(function (m) { if (m.worldId === id) { ids[m.id] = 1; nm++; return false; } return true; });
    store.facts = store.facts.filter(function (f) { return !ids[f.memoId]; });
    store.worlds = store.worlds.filter(function (w) { return w.id !== id; });
    return { memos: nm, facts: nf - store.facts.length };
  }
  function memosOf(store, worldId) { return store.memos.filter(function (m) { return m.worldId === worldId; }); }

  /**
   * 메모 먹이기. 지금 세계에 넣고, body는 한 글자도 바꾸지 않고 original에 보관한다.
   * 분류는 묻지 않는다. 사실 초안은 뒤에서 조용히 뽑혀 나무의 잔가지가 된다.
   */
  function createMemo(store, input) {
    input = input || {};
    var body = isStr(input.body) ? input.body : '';
    if (!body.trim()) throw new Error('메모 내용을 적어 주세요.');
    if (!input.worldId || !findWorld(store, input.worldId)) throw new Error('먹일 세계를 먼저 골라 주세요.');
    var at = input.createdAt || nowISO();
    var memo = {
      id: input.id || uid('m'),
      worldId: input.worldId,
      title: normText(input.title || ''),
      original: body,          // 원문: 절대 자동으로 바뀌지 않는다
      body: body,              // 현재 본문: 사용자가 고칠 수 있다
      createdAt: at, updatedAt: at,
      revisions: [],
      sample: !!input.sample
    };
    store.memos.push(memo);
    var facts = [];
    if (input.extract !== false) {
      extractFacts(body).forEach(function (d) {
        var f = makeFact(memo, d.type, d.text, 'auto', at);
        store.facts.push(f); facts.push(f);
      });
    }
    return { memo: memo, facts: facts };
  }

  /** 제목·본문 수정. 본문이 바뀌면 이전 본문을 revisions에 남기고 original은 그대로 둔다. */
  function updateMemo(store, id, patch) {
    var m = findMemo(store, id);
    if (!m) throw new Error('메모를 찾을 수 없어요.');
    patch = patch || {};
    var newTitle = patch.title !== undefined ? normText(patch.title) : m.title;
    var newBody = patch.body !== undefined ? String(patch.body) : m.body;
    if (patch.body !== undefined && !newBody.trim()) throw new Error('본문을 비울 수는 없어요. 원문은 항상 남아 있어요.');
    if (newTitle !== m.title || newBody !== m.body) {
      m.revisions = m.revisions || [];
      m.revisions.push({ title: m.title, body: m.body, savedAt: m.updatedAt });
      if (m.revisions.length > 50) m.revisions.shift();
      m.title = newTitle; m.body = newBody; m.updatedAt = nowISO();
    }
    return m;
  }

  function deleteMemo(store, id) {
    var before = store.facts.length;
    var idx = store.memos.findIndex(function (m) { return m.id === id; });
    if (idx < 0) return { memos: 0, facts: 0 };
    store.memos.splice(idx, 1);
    store.facts = store.facts.filter(function (f) { return f.memoId !== id; });
    return { memos: 1, facts: before - store.facts.length };
  }

  /** 현재 본문에서 초안을 다시 뽑는다. 이미 있는 사실(확정 포함)과 같은 문장은 건너뛴다. */
  function reextract(store, memoId) {
    var m = findMemo(store, memoId);
    if (!m) throw new Error('메모를 찾을 수 없어요.');
    var have = {};
    factsOf(store, memoId).forEach(function (f) { have[factKey(f.text)] = 1; });
    var added = [];
    extractFacts(m.body).forEach(function (d) {
      if (have[factKey(d.text)]) return;
      var f = makeFact(m, d.type, d.text, 'auto');
      store.facts.push(f); added.push(f); have[factKey(d.text)] = 1;
    });
    return added;
  }

  function addFact(store, memoId, type, text) {
    var m = findMemo(store, memoId);
    if (!m) throw new Error('메모를 찾을 수 없어요.');
    if (!normText(text)) throw new Error('사실 내용을 입력해 주세요.');
    var f = makeFact(m, type, text, 'manual');
    store.facts.push(f);
    return f;
  }

  function updateFact(store, id, patch) {
    var f = findFact(store, id);
    if (!f) throw new Error('사실을 찾을 수 없어요.');
    if (f.locked) throw new Error('확정되어 잠긴 사실이에요. 먼저 확정을 풀어 주세요.');
    if (patch.text !== undefined) {
      if (!normText(patch.text)) throw new Error('사실 내용을 비울 수 없어요.');
      f.text = normText(patch.text);
    }
    if (patch.type !== undefined) f.type = FACT_TYPES.indexOf(patch.type) >= 0 ? patch.type : '기타';
    f.updatedAt = nowISO();
    return f;
  }

  function confirmFact(store, id) {
    var f = findFact(store, id);
    if (!f) throw new Error('사실을 찾을 수 없어요.');
    if (f.status !== CONFIRMED) { f.status = CONFIRMED; f.confirmedAt = nowISO(); }
    f.locked = true; f.updatedAt = nowISO();
    return f;
  }
  function unconfirmFact(store, id) {
    var f = findFact(store, id);
    if (!f) throw new Error('사실을 찾을 수 없어요.');
    f.status = DRAFT; f.locked = false; f.confirmedAt = null; f.updatedAt = nowISO();
    return f;
  }
  function deleteFact(store, id) {
    var f = findFact(store, id);
    if (!f) return false;
    if (f.locked) throw new Error('확정된 사실은 먼저 확정을 풀어야 지울 수 있어요.');
    store.facts = store.facts.filter(function (x) { return x.id !== id; });
    return true;
  }

  // ---------- 검색 (지금 세계 안에서) ----------
  function tokens(q) { return normText(q).toLowerCase().split(' ').filter(Boolean); }
  function search(store, q, worldId) {
    var tk = tokens(q);
    var memoIds = new Set(), factIds = new Set();
    if (!tk.length) return { memoIds: memoIds, factIds: factIds, active: false };
    var factsBy = {};
    store.facts.forEach(function (f) { (factsBy[f.memoId] = factsBy[f.memoId] || []).push(f); });
    store.memos.forEach(function (m) {
      if (worldId && m.worldId !== worldId) return;
      var fs = factsBy[m.id] || [];
      var hay = [m.title, m.body, m.original].concat(fs.map(function (f) { return f.text; })).join('\n').toLowerCase();
      if (tk.every(function (t) { return hay.indexOf(t) >= 0; })) memoIds.add(m.id);
      fs.forEach(function (f) {
        var fh = (f.text + ' ' + m.title).toLowerCase();
        if (tk.every(function (t) { return fh.indexOf(t) >= 0; })) { factIds.add(f.id); memoIds.add(m.id); }
      });
    });
    return { memoIds: memoIds, factIds: factIds, active: true };
  }

  // ---------- 성장 ----------
  var STAGES = [
    { min: 0, name: '씨앗' }, { min: 1, name: '새싹' }, { min: 3, name: '어린 나무' }, { min: 10, name: '자라는 나무' },
    { min: 25, name: '큰 나무' }, { min: 60, name: '숲을 품은 나무' }, { min: 120, name: '하나의 세계' }
  ];
  /** 먹인 메모 수로 나무의 성장 단계를 정한다. progress는 다음 단계까지의 진행(0~1). */
  function growth(n) {
    n = n || 0;
    var i = 0;
    while (i + 1 < STAGES.length && n >= STAGES[i + 1].min) i++;
    var cur = STAGES[i], next = STAGES[i + 1] || null;
    var progress = next ? (n - cur.min) / (next.min - cur.min) : 1;
    return { level: i, name: cur.name, next: next ? next.name : null, toNext: next ? next.min - n : 0, progress: progress, memos: n,
      size: n ? Math.min(1, Math.log(1 + n) / Math.log(90)) : 0 };
  }
  function stats(store, worldId) {
    var ids = {}, s = { memos: 0, facts: 0, confirmed: 0, chars: 0 };
    store.memos.forEach(function (m) { if (worldId && m.worldId !== worldId) return; ids[m.id] = 1; s.memos++; s.chars += (m.body || '').length; });
    store.facts.forEach(function (f) { if (!ids[f.memoId]) return; s.facts++; if (f.status === CONFIRMED) s.confirmed++; });
    return s;
  }

  // ---------- 비슷한 메모 모으기 (API 없이 낱말 겹침) ----------
  var STOP = {};
  ('그리고 하지만 그러나 그런데 그래서 또는 혹은 그것 이것 저것 그곳 이곳 우리 나는 내가 너는 그는 그녀 그녀는 그들 사람 사람들 모든 모두 어떤 이런 저런 그런 다른 같은 정도 하나 둘째 셋째 처음 다시 이미 아직 나중 나중에 정하기 생각 메모 아이디어 느낌 정말 조금 많이 매번 항상 언제나 누구 무엇 어디 언제 왜 어떻게 하는 했던 있는 없는 되는 된다 한다 했다 있다 없다 이다 같다 위해 때문 사실 대해 통해 가지 동안 사이 안에 위에 밖에 중에 뒤에 앞에 위한 수도').split(' ').forEach(function (w) { STOP[w] = 1; });
  var JOSA_TAIL = /(에서는|에게서|으로는|로부터|이라는|이었다|에서|에게|으로|부터|까지|처럼|보다|라는|이라|에는|에선|로는|이다|였다|들은|들이|들을|들의|은|는|이|가|을|를|의|에|로|과|와|도|만|들)$/;
  function stem(w) {
    var s2 = w;
    for (var k = 0; k < 2; k++) { var r = s2.replace(JOSA_TAIL, ''); if (r.length >= 2 && r !== s2) s2 = r; else break; }
    return s2;
  }
  /** 메모 글을 낱말 묶음으로 바꾼다. 동사(…다)와 흔한 말은 뺀다. */
  function keywords(text) {
    var out = [];
    String(text || '').toLowerCase().replace(/[^0-9a-z\uac00-\ud7a3\s]/g, ' ').split(/\s+/).forEach(function (w) {
      if (w.length < 2) return;
      if (/(다|요|까|죠|네|지)$/.test(w) && w.length <= 6 && !/(바다|다다)$/.test(w)) return; // 서술어
      var st = stem(w);
      if (st.length < 2 || STOP[st] || /^\d+$/.test(st)) return;
      out.push(st);
    });
    return out;
  }
  function vectorOf(memo) {
    var v = {};
    function add(t, wt) { v[t] = (v[t] || 0) + wt; }
    keywords(memo.title).forEach(function (t) { add(t, 2); add('#' + t.slice(0, 2), 0.8); });
    keywords(memo.body).forEach(function (t) { add(t, 1); add('#' + t.slice(0, 2), 0.4); });
    return v;
  }
  function cosine(a, b) {
    var dot = 0, na = 0, nb = 0, k;
    for (k in a) { na += a[k] * a[k]; if (b[k]) dot += a[k] * b[k]; }
    for (k in b) nb += b[k] * b[k];
    return na && nb ? dot / Math.sqrt(na * nb) : 0;
  }
  function similarity(m1, m2) { return cosine(vectorOf(m1), vectorOf(m2)); }
  /**
   * 먹인 순서대로 메모를 하나씩 보며 가장 닮은 무리에 붙이고, 닮은 무리가 없으면 새 무리를 연다.
   * 이미 자리 잡은 메모는 새 메모가 들어와도 무리가 바뀌지 않아 나무가 안정적으로 자란다.
   */
  function clusterMemos(memos, threshold) {
    threshold = threshold || 0.2;
    var list = memos.slice().sort(function (a, b) { return String(a.createdAt).localeCompare(String(b.createdAt)) || (a.id < b.id ? -1 : 1); });
    var clusters = [];
    list.forEach(function (m) {
      var v = vectorOf(m), best = null, bs = 0;
      clusters.forEach(function (c) { var sc = cosine(v, c.centroid); if (sc > bs) { bs = sc; best = c; } });
      if (best && bs >= threshold) best.memos.push(m);
      else { best = { id: 'c_' + m.id, memos: [m], centroid: {}, vectors: [] }; clusters.push(best); }
      best.vectors.push(v);
      for (var k in v) best.centroid[k] = (best.centroid[k] || 0) + v[k];
    });
    clusters.forEach(function (c) {
      // 두 메모 이상에 나오는 낱말 중 가장 무거운 것을 이 갈래의 이름으로 쓴다
      var cnt = {};
      c.vectors.forEach(function (v) { for (var k in v) if (k[0] !== '#') cnt[k] = (cnt[k] || 0) + 1; });
      var best = null, bw = 0;
      for (var k in cnt) if (cnt[k] >= 2 && c.centroid[k] > bw) { bw = c.centroid[k]; best = k; }
      c.keyword = c.memos.length >= 2 ? best : null;
      delete c.vectors;
    });
    return clusters;
  }

  // ---------- 백업 / 가져오기 ----------
  function buildBackup(store) {
    return {
      format: 'memo-archive.backup', version: 2,
      app: '메모 아카이브', exportedAt: nowISO(), timezone: 'Asia/Seoul',
      counts: { worlds: store.worlds.length, memos: store.memos.length, facts: store.facts.length },
      worlds: clone(store.worlds), memos: clone(store.memos), facts: clone(store.facts)
    };
  }

  function sanitizeMemo(m) {
    if (!m || !isStr(m.id) || (!isStr(m.original) && !isStr(m.body))) return null;
    var original = isStr(m.original) ? m.original : m.body;
    var body = isStr(m.body) ? m.body : original;
    if (!original.trim() && !body.trim()) return null;
    var out = {
      id: m.id, worldId: isStr(m.worldId) ? m.worldId : null, title: normText(m.title || ''), original: original, body: body,
      createdAt: isStr(m.createdAt) ? m.createdAt : nowISO(),
      updatedAt: isStr(m.updatedAt) ? m.updatedAt : (m.createdAt || nowISO()),
      revisions: Array.isArray(m.revisions) ? m.revisions.filter(function (r) { return r && isStr(r.body); }) : [],
      sample: !!m.sample
    };
    // 예전 버전의 분류·태그는 지우지 않고 그대로 남겨 둔다 (화면에서는 쓰지 않음)
    if (isStr(m.category)) out.category = m.category;
    if (Array.isArray(m.tags) && m.tags.length) out.tags = normTags(m.tags);
    return out;
  }
  function sanitizeFact(f, memoIds) {
    if (!f || !isStr(f.id) || !isStr(f.memoId) || !memoIds[f.memoId] || !normText(f.text)) return null;
    var conf = f.status === CONFIRMED;
    return {
      id: f.id, memoId: f.memoId, type: FACT_TYPES.indexOf(f.type) >= 0 ? f.type : '기타',
      text: normText(f.text), status: conf ? CONFIRMED : DRAFT, locked: conf ? f.locked !== false : false,
      origin: f.origin === 'manual' ? 'manual' : 'auto',
      createdAt: isStr(f.createdAt) ? f.createdAt : nowISO(), updatedAt: isStr(f.updatedAt) ? f.updatedAt : nowISO(),
      confirmedAt: conf ? (f.confirmedAt || nowISO()) : null, sample: !!f.sample
    };
  }
  function sanitizeWorld(w) {
    if (!w || !isStr(w.id)) return null;
    return { id: w.id, name: cleanWorldName(w.name) || DEFAULT_WORLD_NAME, createdAt: isStr(w.createdAt) ? w.createdAt : nowISO(), sample: !!w.sample };
  }

  /**
   * 백업 JSON(문자열 또는 객체)을 검사해 저장소 형태로 돌려준다. 잘못된 파일이면 한국어 오류를 던진다.
   * 예전 버전(세계 없음) 데이터는 세계 하나로 옮긴다: 직접 쓴 메모는 '첫 번째 세계', 샘플은 샘플 세계로.
   */
  function parseImport(input) {
    var data = input;
    if (isStr(input)) {
      try { data = JSON.parse(input); } catch (e) { throw new Error('JSON 형식이 아니에요. 메모 아카이브 백업 파일인지 확인해 주세요.'); }
    }
    if (!data || typeof data !== 'object') throw new Error('읽을 수 있는 내용이 없어요.');
    if (data.format === 'memo-archive.worldview-facts' || data.format === 'memo-archive.world') throw new Error('이 파일은 세계 내보내기 파일이에요. 백업 파일을 골라 주세요.');
    if (!Array.isArray(data.memos)) throw new Error('메모 목록(memos)이 없어요. 메모 아카이브 백업 파일이 아닌 것 같아요.');
    var worlds = [], wids = {}, dropped = 0, migrated = 0;
    (Array.isArray(data.worlds) ? data.worlds : []).forEach(function (w) { var s2 = sanitizeWorld(w); if (s2 && !wids[s2.id]) { wids[s2.id] = 1; worlds.push(s2); } });
    var memos = [], ids = {}, home = null, sampleHome = null;
    data.memos.forEach(function (m) {
      var s2 = sanitizeMemo(m);
      if (!s2 || ids[s2.id]) { dropped++; return; }
      if (!s2.worldId || !wids[s2.worldId]) {
        migrated++;
        if (s2.sample) {
          if (!sampleHome) { sampleHome = { id: 'sample_world', name: '등불의 군도', createdAt: s2.createdAt, sample: true }; if (!wids[sampleHome.id]) { worlds.push(sampleHome); wids[sampleHome.id] = 1; } }
          s2.worldId = sampleHome.id;
        } else {
          if (!home) { home = { id: 'w_first', name: DEFAULT_WORLD_NAME, createdAt: s2.createdAt, sample: false }; if (wids[home.id]) home.id = uid('w'); worlds.push(home); wids[home.id] = 1; }
          s2.worldId = home.id;
        }
      }
      ids[s2.id] = 1; memos.push(s2);
    });
    var facts = [], fids = {};
    (Array.isArray(data.facts) ? data.facts : []).forEach(function (f) { var s2 = sanitizeFact(f, ids); if (s2 && !fids[s2.id]) { fids[s2.id] = 1; facts.push(s2); } else dropped++; });
    return { store: { format: 'memo-archive.store', version: 2, worlds: worlds, memos: memos, facts: facts }, dropped: dropped, migrated: migrated };
  }

  /** 합치기: 기존 데이터는 그대로 두고, 같은 id가 없는 세계·메모·사실만 더한다. */
  function mergeStores(current, incoming) {
    var out = clone(current);
    var wh = {}, have = {}, fhave = {};
    out.worlds.forEach(function (w) { wh[w.id] = 1; });
    out.memos.forEach(function (m) { have[m.id] = 1; });
    out.facts.forEach(function (f) { fhave[f.id] = 1; });
    var added = { worlds: 0, memos: 0, facts: 0 }, skipped = { worlds: 0, memos: 0, facts: 0 };
    incoming.worlds.forEach(function (w) { if (wh[w.id]) skipped.worlds++; else { out.worlds.push(clone(w)); wh[w.id] = 1; added.worlds++; } });
    incoming.memos.forEach(function (m) { if (have[m.id] || !wh[m.worldId]) skipped.memos++; else { out.memos.push(clone(m)); have[m.id] = 1; added.memos++; } });
    incoming.facts.forEach(function (f) { if (fhave[f.id] || !have[f.memoId]) skipped.facts++; else { out.facts.push(clone(f)); fhave[f.id] = 1; added.facts++; } });
    return { store: out, added: added, skipped: skipped };
  }

  // ---------- 세계 내보내기 (Character DNA 등 다른 도구로 옮기기용) ----------
  function buildWorldExport(store, worldId, opts) {
    opts = opts || {};
    var w = findWorld(store, worldId);
    if (!w) throw new Error('세계를 찾을 수 없어요.');
    var memos = memosOf(store, worldId).filter(function (m) { return opts.includeSample || !m.sample; })
      .sort(function (a, b) { return String(a.createdAt).localeCompare(String(b.createdAt)); });
    var ids = {}; memos.forEach(function (m) { ids[m.id] = m; });
    var facts = store.facts.filter(function (f) { return ids[f.memoId] && (!opts.confirmedOnly || f.status === CONFIRMED); });
    return {
      format: 'memo-archive.world',
      version: 1,
      source: '메모 아카이브',
      exportedAt: nowISO(),
      timezone: 'Asia/Seoul',
      description: '메모 아카이브의 한 세계에 먹인 메모와, 그 메모에서 뽑힌 사실을 담은 교환용 파일입니다. Character DNA의 내부 형식이 아니며, 받는 쪽에서 이 필드를 보고 옮기면 됩니다.' + (opts.includeSample ? ' (샘플 포함)' : ' (샘플 제외)'),
      fields: {
        'world': '세계 id·이름·만든 시각',
        'memos[].id': '메모 고유 id',
        'memos[].title': '메모 제목 (없으면 빈 문자열)',
        'memos[].original': '처음 먹인 그대로의 원문',
        'memos[].text': '지금 본문 (고치지 않았으면 원문과 같음)',
        'memos[].createdAt': '먹인 시각 (ISO 8601, UTC)',
        'facts[].type': '자동으로 짐작한 유형: 장소 | 시대 | 세력 | 규칙 | 역사 | 인물 | 기타',
        'facts[].status': '미확정(자동 초안) 또는 확정(사용자가 확인함)',
        'facts[].sourceMemoId': '사실이 나온 메모의 id'
      },
      world: { id: w.id, name: w.name, createdAt: w.createdAt },
      counts: { memos: memos.length, facts: facts.length, confirmedFacts: facts.filter(function (f) { return f.status === CONFIRMED; }).length },
      memos: memos.map(function (m) { return { id: m.id, title: m.title, original: m.original, text: m.body, createdAt: m.createdAt }; }),
      facts: facts.map(function (f) {
        return { id: f.id, type: f.type, text: f.text, status: f.status, sourceMemoId: f.memoId, sourceMemoTitle: memoTitle(ids[f.memoId]), confirmedAt: f.confirmedAt };
      })
    };
  }

  function memoTitle(m) {
    if (!m) return '';
    if (m.title) return m.title;
    var first = String(m.body || m.original || '').split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean)[0] || '제목 없는 메모';
    return first.length > 28 ? first.slice(0, 27) + '…' : first;
  }

  function hasSample(store) { return store.worlds.some(function (w) { return w.sample; }) || store.memos.some(function (m) { return m.sample; }); }
  /** 샘플 세계와 샘플 메모만 지운다. 직접 만든 세계와 메모는 그대로. */
  function clearSample(store) {
    var n = store.memos.length, k = store.facts.length, wn = store.worlds.length;
    var gone = {};
    store.worlds = store.worlds.filter(function (w) { if (w.sample) { gone[w.id] = 1; return false; } return true; });
    var keep = {};
    store.memos = store.memos.filter(function (m) { if (m.sample || gone[m.worldId]) return false; keep[m.id] = 1; return true; });
    store.facts = store.facts.filter(function (f) { return keep[f.memoId] && !f.sample; });
    return { worlds: wn - store.worlds.length, memos: n - store.memos.length, facts: k - store.facts.length };
  }

  /** localStorage 문자열을 읽는다. 깨진 경우 null과 함께 원본을 돌려줘 덮어쓰지 않게 한다. */
  function deserialize(raw) {
    if (!raw) return { store: emptyStore(), ok: true };
    try {
      var r = parseImport(raw);
      return { store: r.store, ok: true, dropped: r.dropped, migrated: r.migrated };
    } catch (e) {
      return { store: emptyStore(), ok: false, error: e.message };
    }
  }
  function serialize(store) { return JSON.stringify({ format: 'memo-archive.store', version: 2, worlds: store.worlds, memos: store.memos, facts: store.facts }); }

  return {
    FACT_TYPES: FACT_TYPES, DRAFT: DRAFT, CONFIRMED: CONFIRMED, DEFAULT_WORLD_NAME: DEFAULT_WORLD_NAME,
    STORAGE_KEY: STORAGE_KEY, SNAPSHOT_KEY: SNAPSHOT_KEY, CORRUPT_KEY: CORRUPT_KEY,
    uid: uid, emptyStore: emptyStore, clone: clone, formatKST: formatKST,
    splitSentences: splitSentences, extractFacts: extractFacts,
    findWorld: findWorld, createWorld: createWorld, renameWorld: renameWorld, deleteWorld: deleteWorld, memosOf: memosOf,
    findMemo: findMemo, findFact: findFact, factsOf: factsOf, memoTitle: memoTitle,
    createMemo: createMemo, updateMemo: updateMemo, deleteMemo: deleteMemo, reextract: reextract,
    addFact: addFact, updateFact: updateFact, confirmFact: confirmFact, unconfirmFact: unconfirmFact, deleteFact: deleteFact,
    search: search, stats: stats, growth: growth, keywords: keywords, similarity: similarity, clusterMemos: clusterMemos,
    buildBackup: buildBackup, parseImport: parseImport, mergeStores: mergeStores, buildWorldExport: buildWorldExport,
    hasSample: hasSample, clearSample: clearSample, serialize: serialize, deserialize: deserialize
  };
});
