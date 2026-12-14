/* 웹북 넘기기: 밀기(스와이프)·스크롤, 키보드 화살표, 버튼, 주소(#p3), 차례 서랍, 이어 읽기(마지막 쪽 기억),
   메모 쪽 적기·자동 저장·복사·텍스트로 저장, 체크 칸, 보기 설정(글자 크기·밤 읽기·두 쪽 펼침·움직임),
   카드로 저장(지금 쪽이나 내 메모를 1080x1080 / 1080x1920 PNG 로, canvas 로 직접 그림). 인터넷 없이 동작.
   저장은 이 브라우저의 localStorage 에만, 책마다 따로(body data-book). 서버로 아무것도 보내지 않음. */
(function () {
  var body = document.body, book = document.getElementById('book');
  var slides = Array.prototype.slice.call(book.querySelectorAll('.slide'));
  var total = slides.length, cur = 0, start = 0, moved = false, ready = false;
  var count = document.getElementById('count'), prog = document.getElementById('prog');
  var moBtn = document.getElementById('motion'), sndBtn = document.getElementById('sound');
  var bgmBtn = document.getElementById('bgm'), bgmBar = document.getElementById('bgm-bar');
  var prevB = document.getElementById('prev'), nextB = document.getElementById('next');
  var ID = body.getAttribute('data-book') || location.pathname;
  var K_MO = 'ebook-motion:' + ID, K_SND = 'ebook-sound:' + ID, K_LAST = 'ebook-last:' + ID, K_MEMO = 'ebook-memo:' + ID;
  var K_CK = 'ebook-check:' + ID, K_FS = 'ebook-fs:' + ID, K_TH = 'ebook-theme:' + ID, K_VIEW = 'ebook-view:' + ID;
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function typing(el) { return el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT' || el.isContentEditable); }

  // 움직임: 기기 설정(동작 줄이기)이 우선, 그다음 독자 선택
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var saved = get(K_MO);
  function setMotion(on, keep) {
    body.classList.toggle('motion', on);
    moBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    moBtn.textContent = on ? '켬' : '끔';
    if (keep) put(K_MO, on ? '1' : '0');
    if (on && typeof kickFx === 'function') kickFx();
  }
  setMotion(saved === null ? !reduce : saved === '1', false);
  moBtn.addEventListener('click', function () { setMotion(!body.classList.contains('motion'), true); });

  // 실제 종이책 넘김 녹음 효과음 (CC0 원음 3종 내장, 0ms 지연 Web Audio 재생 + HTML Audio 폴백)
  var TURN_SFX = ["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PVHhEHVgq/KhsSnfaWDgifxE8ShtGJVgrLHuDQwO/gq871ug1UxBTUU0LjBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tyxKmDzxTPDhyUAAAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=", "SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYzLjEuMTAyAAAAAAAAAAAAAAD/+3DAAAAAAAAAAAAAAAAAAAAAAABJbmZvAAAADwAAAB8AACcvAA8PDxcXFx8fHycnJy8vLy83Nzc/Pz9HR0dPT09PV1dXX19fZ2dnb29vd3d3d39/f4iIiI+Pj5eXl5efn5+np6evr6+3t7e/v7+/x8fHz8/P19fX39/f3+fn5+/v7/f39////wAAAABMYXZjNjMuMS4AAAAAAAAAAAAAAAAkBRMAAAAAAAAnL4D5fAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//twxAADjviw7A7lh8ImmWFFzDxQNh3BMvYoPxt+NfFTOHXlNg03M4yHMTxBPNVC0UINI4WAlEOQxDlR/5pnEZftPQuxDL971Nv/KkvEUIFd9rABCYYRMOXYJ687MzNe2v/1jiQwYWUWL375Evk7RrzhRjjdqMPpFC+Dl598pKdp90oj///UcdUc5cgsJimanRaoYwe5pZJhwQDABaQORuYySAWUvrKqXipU+lVPHalslb+PFY7v10nFAEcFIXB/qZDHBjVbBRjf0b1ezv739k4ThlZ9xGNWNqrYEWTsl9sQ52AtipFvQpGHOsYNwQxWu4rPbGY/+Imdw9jRACAkIROfQfIB90LAh0qd8+GHpreJzMgTEkPqCckkt0cSaRA8kl4SgjeNRHV0gRXbtt7WqdkMvG8IBOiMAv/7csQRABNlET+mYfDycSJltYY/AGGM6FaVAhWlU6IiUYgJczi8FhGsABA0RMhXFiqcDjPI6FEoLxFS3wlAqHBX/VdvEWXQ5T7pK/cmcXQE4BvBvCSiZguxLuQk6dFLU8PMJon/2x+VhTyELtacI7U4vY0qvc+wNqqcm1pLYXCuI//9XysiYeT5xnlIqUUBMbannEg54G6I+gpbc7LSmfF3WhVpDG5m7umt44Zclb7rWCAuoXnEAFfOi+yJiOplAgHEIIcUGRNEMA9oXcgNuNpHU9DkSKP0srOU3hspipYDiis6vNNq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G0NgK4vqZD4C9IkRkKs7AN4v0wCmHeK6di7MlzHCISu1CiaGmhBLS8ulwqWdKwG1Sqg7TlMAwy2uhMuMoiQoXZHZ9pChMxiig2hQeLrj/SspfrPCtVQfXuf4oInOT0yWsK2epSFjIKQQdT89lIjlStMhpP6NipkY5i2uMZJD6JUhDx+JCcX/+3LE9AKTxSMXTDBcijIa4gj3pfgDIZBImZkdEpCCw+ckfONh8OIA/DKGxbCNGshRDiXQGGHJkcNWkFjVhK7SqVShrTpHZ3lhK4BNt7FojplSX6NXFwo0gLpILkkkKkxBTUU0LjCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqoAApCyQF0LqJjmIKhiFS0WzOzIWtPTAjvJk4RXjkEyKkeIkxli4noS5sIUfJ4ocrkySUKongdRdTxP5VG6fQ9RRHGWEvyLRhxE5HMYBtlxYDSPU1Bch2nOWE/n54mGTAJDRpChEf/7cMTwA5Kw9QQsPS/RuxjhSPSOYhOGSzdkQfJBMFThslTZRXVwNEJ1h7JVWhKim/c3EsGFFhRZrdRRhQ2aFKKGghw0UdqY4040kVNe2SbJFG2G0WX////Me/////vdTEFNRTQuMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+3LExIPV1M7mTD0tyAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ=="];
  var soundOn = get(K_SND) !== '0';
  var actx = null, sfxBufs = [], sfxLoading = false, sfxIdx = 0, lastSnd = 0;
  function b64ToBuf(b64) {
    var bin = atob(b64), len = bin.length, arr = new Uint8Array(len);
    for (var i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
    return arr.buffer;
  }
  function loadSfx() {
    if (sfxLoading || !TURN_SFX.length || !actx) return;
    sfxLoading = true;
    TURN_SFX.forEach(function (b64, idx) {
      try {
        actx.decodeAudioData(b64ToBuf(b64), function (buf) { sfxBufs[idx] = buf; }, function () {});
      } catch (e) {}
    });
  }
  function warmAudio() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || actx) return;
    try { actx = new AC(); loadSfx(); } catch (e) {}
  }
  document.addEventListener('pointerdown', warmAudio, { once: true, passive: true });
  document.addEventListener('keydown', warmAudio, { once: true, passive: true });
  function setSound(on, keep) {
    soundOn = !!on;
    if (sndBtn) {
      sndBtn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
      sndBtn.textContent = soundOn ? '켬' : '끔';
    }
    if (keep) put(K_SND, soundOn ? '1' : '0');
  }
  setSound(soundOn, false);
  if (sndBtn) sndBtn.addEventListener('click', function () {
    setSound(!soundOn, true);
    if (soundOn) playTurn(1, true);
  });
  function playTurn(dir, force) {
    if (!soundOn && !force) return;
    var nowMs = Date.now();
    if (!force && nowMs - lastSnd < 180) return;
    lastSnd = nowMs;
    if (!TURN_SFX.length) return;
    // turn-1(양장본 종이책 원음)과 turn-2(부드러운 종이 원음)를 자연스럽게 번갈아 재생
    var pick = (sfxIdx++) % TURN_SFX.length;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      try {
        if (!actx) actx = new AC();
        if (actx.state === 'suspended') actx.resume().catch(function () {});
        loadSfx();
        var buf = sfxBufs[pick] || sfxBufs[0];
        if (buf) {
          var src = actx.createBufferSource();
          src.buffer = buf;
          src.playbackRate.value = (dir >= 0 ? 0.99 : 1.02) + (Math.random() - 0.5) * 0.03;
          var g = actx.createGain();
          g.gain.value = 0.56;
          src.connect(g);
          g.connect(actx.destination);
          src.start(actx.currentTime);
          return;
        }
      } catch (e) {}
    }
    // 첫 클릭 직후 디코딩 완료 전이면 HTML Audio로 즉시 재생
    try {
      var a = new Audio('data:audio/mpeg;base64,' + TURN_SFX[pick]);
      a.volume = 0.50;
      a.play().catch(function () {});
    } catch (e) {}
  }

  // 감성 배경음악(BGM): 자동 재생 없음. 독자가 ♪ 또는 '보기 -> 배경음악'을 누르면 부드럽게 페이드인.
  // 원고에 '배경음악:' 파일(mp3 등)이 있으면 그 파일을, 없으면 내장 저녁 펠트 피아노 앰비언트를 합성.
  var bgmSrc = body.getAttribute('data-bgm') || '';
  var bgmOn = false, bgmEl = null, bgmFade = null;
  var bgmBus = null, bgmRevIn = null, bgmPad1 = null, bgmPad2 = null, bgmPadF = null, bgmTimer = null;
  var CHORDS = [
    { b: 146.83, p: [146.83, 220.00], n: [220.00, 329.63, 369.99, 440.00, 554.37, 587.33] }, // Dmaj9
    { b: 123.47, p: [123.47, 185.00], n: [185.00, 277.18, 293.66, 369.99, 440.00, 493.88] }, // Bm9
    { b: 98.00,  p: [146.83, 196.00], n: [196.00, 220.00, 246.94, 293.66, 369.99, 440.00] }, // Gmaj9
    { b: 110.00, p: [110.00, 164.81], n: [164.81, 246.94, 293.66, 329.63, 369.99, 440.00] }  // A6sus4
  ];
  var chIdx = 0, beatIdx = 0;
  function syncBgmUi() {
    if (bgmBtn) { bgmBtn.setAttribute('aria-pressed', bgmOn ? 'true' : 'false'); bgmBtn.textContent = bgmOn ? '켬' : '끔'; }
    if (bgmBar) bgmBar.setAttribute('aria-pressed', bgmOn ? 'true' : 'false');
  }
  function feltNote(freq, vel, dur) {
    if (!actx || !bgmBus) return;
    var t = actx.currentTime;
    var o1 = actx.createOscillator(), o2 = actx.createOscillator(), o3 = actx.createOscillator();
    o1.type = 'sine'; o1.frequency.setValueAtTime(freq, t);
    o2.type = 'triangle'; o2.frequency.setValueAtTime(freq, t);
    o3.type = 'sine'; o3.frequency.setValueAtTime(freq * 2, t);
    var m1 = actx.createGain(), m2 = actx.createGain(), m3 = actx.createGain();
    m1.gain.value = 0.72; m2.gain.value = 0.24; m3.gain.value = 0.06;
    var flt = actx.createBiquadFilter(); flt.type = 'lowpass'; flt.Q.value = 0.7;
    flt.frequency.setValueAtTime(Math.min(1800, freq * 3.4), t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(360, freq * 1.45), t + dur * 0.75);
    var env = actx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vel, t + 0.028);
    env.gain.exponentialRampToValueAtTime(vel * 0.35, t + dur * 0.32);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o1.connect(m1); m1.connect(flt);
    o2.connect(m2); m2.connect(flt);
    o3.connect(m3); m3.connect(flt);
    flt.connect(env);
    env.connect(bgmBus);
    if (bgmRevIn) env.connect(bgmRevIn);
    o1.start(t); o2.start(t); o3.start(t);
    o1.stop(t + dur + 0.06); o2.stop(t + dur + 0.06); o3.stop(t + dur + 0.06);
  }
  function bgmStep() {
    if (!bgmOn || document.hidden) return;
    var c = CHORDS[chIdx];
    if (beatIdx === 0) {
      if (bgmPad1 && bgmPad2 && actx) {
        var t = actx.currentTime;
        bgmPad1.frequency.setTargetAtTime(c.p[0], t, 0.8);
        bgmPad2.frequency.setTargetAtTime(c.p[1], t, 0.8);
      }
      feltNote(c.b, 0.14, 5.2);
      setTimeout(function () { if (bgmOn && !document.hidden) feltNote(c.n[1 + Math.floor(Math.random() * 2)], 0.095, 4.4); }, 280);
    } else if (Math.random() > 0.18) {
      var pick = c.n[Math.floor(Math.random() * c.n.length)];
      feltNote(pick, 0.075 + Math.random() * 0.035, 3.6 + Math.random() * 1.4);
      if (beatIdx === 2 && Math.random() > 0.45) {
        var pick2 = c.n[Math.max(0, c.n.length - 1 - Math.floor(Math.random() * 2))];
        setTimeout(function () { if (bgmOn && !document.hidden) feltNote(pick2, 0.06, 3.8); }, 520 + Math.floor(Math.random() * 240));
      }
    }
    beatIdx++;
    if (beatIdx >= 4) { beatIdx = 0; chIdx = (chIdx + 1) % CHORDS.length; }
    bgmTimer = setTimeout(bgmStep, 1550 + Math.floor(Math.random() * 550));
  }
  function startBgm() {
    if (bgmSrc) {
      try {
        if (!bgmEl) { bgmEl = new Audio(bgmSrc); bgmEl.loop = true; bgmEl.volume = 0; }
        bgmEl.play().catch(function () {});
        clearInterval(bgmFade);
        bgmFade = setInterval(function () {
          if (!bgmEl) return clearInterval(bgmFade);
          bgmEl.volume = Math.min(0.32, bgmEl.volume + 0.02);
          if (bgmEl.volume >= 0.32) clearInterval(bgmFade);
        }, 70);
      } catch (e) {}
      return;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (!actx) actx = new AC();
      if (actx.state === 'suspended') actx.resume().catch(function () {});
      if (!bgmBus) {
        bgmBus = actx.createGain(); bgmBus.gain.value = 0.0001;
        bgmBus.connect(actx.destination);
        // 따뜻한 방 잔향(듀얼 탭 딜레이 + 로우패스)
        bgmRevIn = actx.createGain(); bgmRevIn.gain.value = 0.45;
        var d1 = actx.createDelay(1.0), d2 = actx.createDelay(1.0);
        d1.delayTime.value = 0.37; d2.delayTime.value = 0.58;
        var fb1 = actx.createGain(), fb2 = actx.createGain();
        fb1.gain.value = 0.34; fb2.gain.value = 0.30;
        var rf = actx.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 1450;
        bgmRevIn.connect(d1); bgmRevIn.connect(d2);
        d1.connect(rf); d2.connect(rf);
        rf.connect(fb1); fb1.connect(d2);
        rf.connect(fb2); fb2.connect(d1);
        rf.connect(bgmBus);
        // 속삭이는 따뜻한 패드
        bgmPad1 = actx.createOscillator(); bgmPad2 = actx.createOscillator();
        bgmPad1.type = 'sine'; bgmPad2.type = 'triangle';
        bgmPad1.frequency.value = CHORDS[0].p[0]; bgmPad2.frequency.value = CHORDS[0].p[1];
        bgmPadF = actx.createBiquadFilter(); bgmPadF.type = 'lowpass'; bgmPadF.frequency.value = 380;
        var pg = actx.createGain(); pg.gain.value = 0.036;
        bgmPad1.connect(bgmPadF); bgmPad2.connect(bgmPadF);
        bgmPadF.connect(pg); pg.connect(bgmBus);
        bgmPad1.start(); bgmPad2.start();
      }
      var t = actx.currentTime;
      bgmBus.gain.cancelScheduledValues(t);
      bgmBus.gain.setValueAtTime(Math.max(0.0001, bgmBus.gain.value), t);
      bgmBus.gain.linearRampToValueAtTime(0.36, t + 1.6);
      clearTimeout(bgmTimer);
      bgmStep();
    } catch (e) {}
  }
  function stopBgm() {
    clearTimeout(bgmTimer);
    if (bgmEl) {
      clearInterval(bgmFade);
      bgmFade = setInterval(function () {
        if (!bgmEl) return clearInterval(bgmFade);
        bgmEl.volume = Math.max(0, bgmEl.volume - 0.03);
        if (bgmEl.volume <= 0.01) { bgmEl.pause(); clearInterval(bgmFade); }
      }, 50);
    }
    if (actx && bgmBus) {
      var t = actx.currentTime;
      bgmBus.gain.cancelScheduledValues(t);
      bgmBus.gain.setValueAtTime(Math.max(0.0001, bgmBus.gain.value), t);
      bgmBus.gain.linearRampToValueAtTime(0.0001, t + 0.8);
    }
  }
  function toggleBgm() {
    bgmOn = !bgmOn;
    syncBgmUi();
    if (bgmOn) startBgm(); else stopBgm();
  }
  if (bgmBtn) bgmBtn.addEventListener('click', toggleBgm);
  if (bgmBar) bgmBar.addEventListener('click', toggleBgm);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) kickFx();
    if (!bgmOn) return;
    if (document.hidden) stopBgm(); else startBgm();
  });
  function animTurn(idx, dir, prevIdx) {
    if (!body.classList.contains('motion') || reduce) return;
    var inCls = dir >= 0 ? 'turn-next' : 'turn-prev';
    var outCls = dir >= 0 ? 'turn-out-next' : 'turn-out-prev';
    if (typeof prevIdx === 'number' && prevIdx !== idx) {
      var outs = [slides[prevIdx]];
      if (two && slides[prevIdx + 1]) outs.push(slides[prevIdx + 1]);
      outs.forEach(function (sl) {
        if (!sl) return;
        sl.classList.remove('turn-next', 'turn-prev', 'turn-out-next', 'turn-out-prev');
        void sl.offsetWidth;
        sl.classList.add(outCls);
        clearTimeout(sl._tt);
        sl._tt = setTimeout(function () { sl.classList.remove('turn-out-next', 'turn-out-prev'); }, 600);
      });
    }
    var targets = [slides[idx]];
    if (two && slides[idx + 1]) targets.push(slides[idx + 1]);
    targets.forEach(function (sl) {
      if (!sl) return;
      sl.classList.remove('turn-next', 'turn-prev', 'turn-out-next', 'turn-out-prev');
      void sl.offsetWidth;
      sl.classList.add(inCls);
      clearTimeout(sl._tt);
      sl._tt = setTimeout(function () { sl.classList.remove('turn-next', 'turn-prev'); }, 840);
    });
  }

  // 삽화 살아있는 모션 레이어 (Canvas 60fps): 현재 보이는 쪽(.slide.on)에만 햇살·김·바람·안개·별빛·촛불·비·눈 실시간 연출
  var fxList = [];
  Array.prototype.forEach.call(book.querySelectorAll('.slide'), function (sl) {
    var fig = sl.querySelector('.ill[data-motion]');
    if (!fig) return;
    var mo = fig.getAttribute('data-motion') || 'none';
    var rawFx = (fig.getAttribute('data-fx') || '').trim();
    if (rawFx === 'none') return;
    var explicit = rawFx && rawFx !== 'auto' ? rawFx.split(',') : null;
    if (mo === 'none' && !explicit) return;
    var im = fig.querySelector('img');
    var alt = (im && im.getAttribute('alt')) || '';
    var has = function (tok) { return explicit && explicit.indexOf(tok) >= 0; };
    var hasSteam = explicit ? has('steam') : /머그컵|찻잔|찻주전자|커피|따뜻한 차|김|주전자|수프/.test(alt);
    var hasStars = explicit ? has('stars') : /별빛|초승달|밤하늘|달빛|은하|별자리|보름달/.test(alt);
    var hasWind = explicit ? has('wind') : (mo === 'sway' || /창문|커튼|화분|바람|나뭇잎|풀잎|들꽃|빨래|가지/.test(alt));
    var hasMist = explicit ? has('mist') : (mo === 'drift' || /안개|노을|들판|호수|바다|구름|새벽|언덕/.test(alt));
    var hasCandle = explicit ? has('candle') : /촛불|양초|등불|랜턴|벽난로|모닥불/.test(alt);
    var hasRain = explicit ? has('rain') : /빗방울|비 오는|창밖의 비|우산/.test(alt);
    var hasSnow = explicit ? has('snow') : /눈송이|함박눈|눈 오는|설경/.test(alt);
    var hasSun = explicit ? has('sun') : (mo === 'light' || /빛|햇살|스탠드|노트|현관|수건|의자|책상|창가|조명|아침|오후/.test(alt));
    var cv = document.createElement('canvas');
    cv.className = 'live-fx';
    fig.appendChild(cv);
    var pts = [];
    var nPts = hasRain ? 28 : (hasSnow ? 24 : (hasStars ? 26 : (hasWind ? 9 : 16)));
    for (var k = 0; k < nPts; k++) {
      pts.push({
        x: Math.random(), y: Math.random(),
        r: hasStars ? (1.1 + Math.random() * 2.0)
          : (hasSnow ? (1.8 + Math.random() * 3.0)
          : (hasWind ? (4.5 + Math.random() * 4.5) : (1.8 + Math.random() * 3.4))),
        sp: hasRain ? (0.35 + Math.random() * 0.25) : (0.015 + Math.random() * 0.032),
        ph: Math.random() * 6.28,
        dx: (Math.random() - 0.5) * 0.018
      });
    }
    fxList.push({ sl: sl, fig: fig, cv: cv, ctx: cv.getContext('2d'), mo: mo, alt: alt, explicit: !!explicit,
                  hasSteam: hasSteam, hasStars: hasStars, hasWind: hasWind, hasMist: hasMist,
                  hasCandle: hasCandle, hasRain: hasRain, hasSnow: hasSnow, hasSun: hasSun, pts: pts });
  });
  var fxRaf = 0;
  function drawFx(now) {
    fxRaf = 0;
    if (!body.classList.contains('motion') || document.hidden) return;
    var t = now * 0.001, any = false;
    for (var i = 0; i < fxList.length; i++) {
      var f = fxList[i];
      if (!f.sl.classList.contains('on')) continue;
      any = true;
      var rect = f.fig.getBoundingClientRect();
      var w = Math.max(1, Math.round(rect.width)), h = Math.max(1, Math.round(rect.height));
      if (w < 10 || h < 10) continue;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (f.cv.width !== Math.round(w * dpr) || f.cv.height !== Math.round(h * dpr)) {
        f.cv.width = Math.round(w * dpr); f.cv.height = Math.round(h * dpr);
      }
      var c = f.ctx;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);

      // 1) 따뜻한 햇살 줄기 & 부유 빛 입자
      if (f.hasSun || (!f.explicit && !f.hasStars && !f.hasWind && !f.hasMist && !f.hasCandle && !f.hasRain && !f.hasSnow)) {
        var pulse = 0.5 + 0.5 * Math.sin(t * 1.15);
        var grad = c.createRadialGradient(w * (0.76 - 0.06 * Math.sin(t * 0.7)), h * 0.22, 0, w * 0.72, h * 0.28, w * 0.78);
        grad.addColorStop(0, 'rgba(255, 224, 162, ' + (0.20 + 0.16 * pulse).toFixed(3) + ')');
        grad.addColorStop(0.55, 'rgba(255, 232, 185, ' + (0.06 + 0.06 * pulse).toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(255, 232, 185, 0)');
        c.fillStyle = grad;
        c.fillRect(0, 0, w, h);
        for (var j = 0; j < f.pts.length; j++) {
          var p = f.pts[j];
          var px = ((p.x + Math.sin(t * 0.45 + p.ph) * 0.05 + t * p.dx) % 1 + 1) % 1;
          var py = ((p.y - t * p.sp * 0.45) % 1 + 1) % 1;
          var a = (0.28 + 0.45 * (0.5 + 0.5 * Math.sin(t * 1.6 + p.ph))) * Math.sin(py * Math.PI);
          c.beginPath();
          c.fillStyle = 'rgba(255, 240, 200, ' + a.toFixed(3) + ')';
          c.arc(px * w, py * h, p.r, 0, 6.283);
          c.fill();
        }
      }

      // 2) 머그컵·찻잔·찻주전자 위로 피어오르는 부드러운 김
      if (f.hasSteam) {
        var sx0 = /표지|머그컵/.test(f.alt) ? 0.47 : (/찻주전자/.test(f.alt) ? 0.37 : 0.56);
        var sy0 = /표지|머그컵/.test(f.alt) ? 0.55 : (/찻주전자/.test(f.alt) ? 0.46 : 0.51);
        for (var s = 0; s < 3; s++) {
          c.beginPath();
          var phase = t * 1.15 + s * 2.1;
          for (var step = 0; step <= 26; step++) {
            var u = step / 26;
            var xx = sx0 * w + (s - 1) * (w * 0.022) + Math.sin(u * 4.5 - phase) * (5 + u * 16);
            var yy = sy0 * h - u * (h * 0.22);
            if (step === 0) c.moveTo(xx, yy); else c.lineTo(xx, yy);
          }
          c.strokeStyle = 'rgba(255, 252, 245, ' + (0.28 + 0.14 * Math.sin(t * 1.3 + s)).toFixed(3) + ')';
          c.lineWidth = 4.5;
          c.lineCap = 'round';
          c.stroke();
          c.strokeStyle = 'rgba(255, 252, 245, 0.14)';
          c.lineWidth = 10;
          c.stroke();
        }
      }

      // 3) 바람결 리본 + 천천히 날리는 작은 세이지 잎
      if (f.hasWind) {
        for (var b = 0; b < 2; b++) {
          var prog = (t * 0.26 + b * 0.5) % 1;
          var by = (0.30 + b * 0.26) * h;
          c.beginPath();
          for (var st = 0; st <= 24; st++) {
            var u2 = st / 24;
            var bx = (prog * 1.4 - 0.35 + u2 * 0.45) * w;
            var yy2 = by + Math.sin(u2 * 5.2 + t * 2.2 + b) * 10;
            if (st === 0) c.moveTo(bx, yy2); else c.lineTo(bx, yy2);
          }
          var ba = Math.sin(prog * Math.PI) * 0.34;
          c.strokeStyle = 'rgba(255, 252, 244, ' + ba.toFixed(3) + ')';
          c.lineWidth = 2.2;
          c.lineCap = 'round';
          c.stroke();
        }
        for (var lf = 0; lf < Math.min(5, f.pts.length); lf++) {
          var lp = f.pts[lf];
          var lx = ((lp.x + t * (0.04 + lp.sp)) % 1.2) - 0.1;
          var ly = ((lp.y + Math.sin(t * 1.5 + lp.ph) * 0.06 + t * 0.015) % 1);
          var la = Math.sin(Math.max(0, Math.min(1, lx)) * Math.PI) * 0.58;
          c.save();
          c.translate(lx * w, ly * h);
          c.rotate(Math.sin(t * 2.1 + lp.ph) * 0.7 + 0.4);
          c.fillStyle = 'rgba(162, 178, 152, ' + la.toFixed(3) + ')';
          c.beginPath();
          c.ellipse(0, 0, lp.r * 1.15, lp.r * 0.48, 0, 0, 6.283);
          c.fill();
          c.restore();
        }
      }

      // 4) 안개·노을 흐르는 빛결
      if (f.hasMist && !f.hasStars) {
        for (var m = 0; m < 2; m++) {
          var mx = ((t * 0.055 + m * 0.5) % 1.6 - 0.3) * w;
          var my = (0.38 + m * 0.22) * h;
          var mg = c.createRadialGradient(mx, my, 0, mx, my, w * 0.42);
          mg.addColorStop(0, 'rgba(255, 244, 224, 0.22)');
          mg.addColorStop(1, 'rgba(255, 244, 224, 0)');
          c.fillStyle = mg;
          c.fillRect(0, 0, w, h);
        }
      }

      // 5) 별밤 반짝이는 별빛 + 초승달 광채
      if (f.hasStars) {
        var mp = 0.5 + 0.5 * Math.sin(t * 1.1);
        var mg2 = c.createRadialGradient(w * 0.52, h * 0.23, 0, w * 0.52, h * 0.23, w * 0.36);
        mg2.addColorStop(0, 'rgba(255, 245, 214, ' + (0.20 + 0.16 * mp).toFixed(3) + ')');
        mg2.addColorStop(1, 'rgba(255, 245, 214, 0)');
        c.fillStyle = mg2;
        c.fillRect(0, 0, w, h);
        for (var stI = 0; stI < f.pts.length; stI++) {
          var sp = f.pts[stI];
          if (sp.y > 0.68) continue;
          var tw = 0.15 + 0.85 * Math.pow(0.5 + 0.5 * Math.sin(t * (1.8 + sp.sp * 40) + sp.ph), 2);
          c.fillStyle = 'rgba(255, 248, 226, ' + tw.toFixed(3) + ')';
          c.beginPath();
          c.arc(sp.x * w, sp.y * h, sp.r * (0.75 + 0.45 * tw), 0, 6.283);
          c.fill();
        }
      }

      // 6) 촛불·등불 따뜻한 흔들림 광채 + 미세한 온기 입자
      if (f.hasCandle) {
        var flk = 0.5 + 0.3 * Math.sin(t * 2.1) + 0.2 * Math.sin(t * 3.4 + 1.2);
        var cg = c.createRadialGradient(w * 0.5, h * 0.52, 0, w * 0.5, h * 0.52, w * (0.44 + 0.04 * flk));
        cg.addColorStop(0, 'rgba(255, 206, 132, ' + (0.22 + 0.14 * flk).toFixed(3) + ')');
        cg.addColorStop(0.55, 'rgba(255, 218, 158, ' + (0.07 + 0.05 * flk).toFixed(3) + ')');
        cg.addColorStop(1, 'rgba(255, 218, 158, 0)');
        c.fillStyle = cg;
        c.fillRect(0, 0, w, h);
        for (var ci = 0; ci < Math.min(8, f.pts.length); ci++) {
          var cp = f.pts[ci];
          var cy = ((0.65 - (t * (0.03 + cp.sp * 0.8) + cp.y) % 0.5) + 1) % 1;
          var cx = 0.5 + (cp.x - 0.5) * 0.35 + Math.sin(t * 1.4 + cp.ph) * 0.03;
          var ca = Math.max(0, Math.sin(((0.65 - cy) / 0.5) * Math.PI)) * 0.55;
          c.fillStyle = 'rgba(255, 224, 162, ' + ca.toFixed(3) + ')';
          c.beginPath();
          c.arc(cx * w, cy * h, 1.5 + (cp.r % 1.8), 0, 6.283);
          c.fill();
        }
      }

      // 7) 빗방울 (창밖을 스치는 잔잔한 수채 비)
      if (f.hasRain) {
        c.strokeStyle = 'rgba(224, 232, 238, 0.38)';
        c.lineWidth = 1.25;
        c.lineCap = 'round';
        for (var ri = 0; ri < f.pts.length; ri++) {
          var rp = f.pts[ri];
          var ry = ((rp.y + t * rp.sp) % 1.15) - 0.08;
          var rx = ((rp.x - ry * 0.12) % 1 + 1) % 1;
          var len = 10 + (rp.r * 2.5);
          c.beginPath();
          c.moveTo(rx * w, ry * h);
          c.lineTo(rx * w - len * 0.18, ry * h + len);
          c.stroke();
        }
      }

      // 8) 눈송이 (천천히 흩날리는 부드러운 눈)
      if (f.hasSnow) {
        for (var ni = 0; ni < f.pts.length; ni++) {
          var np = f.pts[ni];
          var ny = ((np.y + t * (0.025 + np.sp * 0.9)) % 1.1) - 0.05;
          var nx = ((np.x + Math.sin(t * 0.9 + np.ph) * 0.045) % 1 + 1) % 1;
          var na = (0.35 + 0.4 * Math.sin(ny * Math.PI));
          c.fillStyle = 'rgba(255, 253, 248, ' + Math.max(0, na).toFixed(3) + ')';
          c.beginPath();
          c.arc(nx * w, ny * h, np.r, 0, 6.283);
          c.fill();
        }
      }
    }
    if (any) fxRaf = requestAnimationFrame(drawFx);
  }
  function kickFx() {
    if (!fxRaf && body.classList.contains('motion') && !document.hidden) fxRaf = requestAnimationFrame(drawFx);
  }

  // 차례 서랍
  var drawer = document.getElementById('drawer'), scrim = document.getElementById('scrim');
  var tocBtn = document.getElementById('toc-btn');
  var links = drawer ? Array.prototype.slice.call(drawer.querySelectorAll('a[data-go]')) : [];
  function isOpen() { return body.classList.contains('toc-open'); }
  function markToc() {
    var n = cur + 1, best = null;
    links.forEach(function (a) { if (+a.getAttribute('data-go') <= n) best = a; a.removeAttribute('aria-current'); });
    if (best) best.setAttribute('aria-current', 'true');
    return best;
  }
  function openToc() {
    if (!drawer) return;
    body.classList.add('toc-open');
    drawer.setAttribute('aria-hidden', 'false');
    tocBtn.setAttribute('aria-expanded', 'true');
    var a = markToc() || links[0];
    if (a) a.scrollIntoView({ block: 'nearest' });
    setTimeout(function () { drawer.focus({ preventScroll: true }); }, 30);   // Tab 으로 항목에 들어감
  }
  function closeToc(back) {
    if (!isOpen()) return;
    body.classList.remove('toc-open');
    drawer.setAttribute('aria-hidden', 'true');
    tocBtn.setAttribute('aria-expanded', 'false');
    if (back !== false) tocBtn.focus({ preventScroll: true });
  }
  if (drawer) {
    tocBtn.addEventListener('click', function () { isOpen() ? closeToc() : openToc(); });
    scrim.addEventListener('click', function () { closeToc(); });
    document.getElementById('drawer-x').addEventListener('click', function () { closeToc(); });
    links.forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        closeToc(false);
        go(+a.getAttribute('data-go') - 1);
      });
    });
  }

  // 이어 읽기
  var resume = document.getElementById('resume');
  function hideResume() { if (resume) resume.classList.remove('on'); }
  if (resume) {
    document.getElementById('resume-x').addEventListener('click', hideResume);
    document.getElementById('resume-go').addEventListener('click', function () {
      var n = +resume.getAttribute('data-n'); hideResume(); go(n - 1);
    });
  }

  // 다음 쪽 그림 미리 풀어 두기(넘길 때 깜빡임 없게)
  function warm(i) {
    [i + 1, i - 1, i + 2].forEach(function (k) {
      var s = slides[k]; if (!s || s._warm) return; s._warm = 1;
      Array.prototype.forEach.call(s.querySelectorAll('img'), function (im) {
        if (im.decode) im.decode().catch(function () {});
      });
    });
  }

  // 두 쪽 펼침이면 한 번에 두 쪽씩 (1-2, 3-4 …, 미리보기 펼침 그림과 같은 짝)
  var two = false, glideRaf = 0, gliding = false;
  function step() { return two ? 2 : 1; }
  function base(i) { return two ? i - (i % 2) : i; }
  function glideTo(targetLeft, dur) {
    if (glideRaf) { cancelAnimationFrame(glideRaf); glideRaf = 0; }
    var from = book.scrollLeft, dist = targetLeft - from;
    if (Math.abs(dist) < 2 || reduce || !body.classList.contains('motion')) {
      book.classList.remove('gliding');
      gliding = false;
      book.scrollLeft = targetLeft;
      return;
    }
    gliding = true;
    book.classList.add('gliding');
    var t0 = performance.now();
    function tick(now) {
      var u = Math.min(1, (now - t0) / dur);
      // 부드러운 감속 곡선 (초반 가볍게 출발해 끝에서 종이가 안착하듯 감속)
      var ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      book.scrollLeft = from + dist * ease;
      if (u < 1) {
        glideRaf = requestAnimationFrame(tick);
      } else {
        glideRaf = 0;
        book.scrollLeft = targetLeft;
        book.classList.remove('gliding');
        setTimeout(function () { gliding = false; }, 60);
      }
    }
    glideRaf = requestAnimationFrame(tick);
  }
  function stopGlide() {
    if (!glideRaf && !gliding) return;
    if (glideRaf) { cancelAnimationFrame(glideRaf); glideRaf = 0; }
    book.classList.remove('gliding');
    gliding = false;
  }
  book.addEventListener('touchstart', stopGlide, { passive: true });
  book.addEventListener('wheel', stopGlide, { passive: true });
  function show(i, quiet) {
    if (i < 0 || i >= total) return;
    i = base(i);
    var prevIdx = cur;
    var changed = ready && i !== cur;
    var dir = i > cur ? 1 : -1;
    cur = i;
    slides.forEach(function (s, k) { s.classList.toggle('on', k === i || (two && k === i + 1)); });
    slides[i].classList.add('seen');
    if (two && slides[i + 1]) slides[i + 1].classList.add('seen');
    if (changed && !quiet) { animTurn(i, dir, prevIdx); playTurn(dir); }
    var hi = two && i + 1 < total ? i + 2 : i + 1;
    count.textContent = (hi > i + 1 ? (i + 1) + '–' + hi : String(i + 1)) + ' / ' + total;
    prog.style.width = (hi / total * 100) + '%';
    prevB.disabled = i === 0;
    nextB.disabled = i + step() >= total;
    var id = slides[i].querySelector('.pg').id;
    if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
    if (i !== start) { moved = true; hideResume(); }
    if (moved) put(K_LAST, String(i + 1));
    markToc();
    warm(i);
    kickFx();
  }
  function go(i, smooth) {
    i = base(Math.max(0, Math.min(total - 1, i)));
    var targetLeft = slides[i].offsetLeft;
    if (smooth === false) {
      if (glideRaf) { cancelAnimationFrame(glideRaf); glideRaf = 0; }
      book.classList.remove('gliding'); gliding = false;
      book.scrollLeft = targetLeft;
    } else {
      var jump = Math.abs(i - cur);
      glideTo(targetLeft, jump > 2 ? 780 : 660);
    }
    slides[i].scrollTop = 0;
    show(i, smooth === false);
  }
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      if (gliding) return;
      es.forEach(function (e) { if (e.isIntersecting && e.intersectionRatio > 0.6) show(slides.indexOf(e.target)); });
    }, { root: book, threshold: [0.6] });
    slides.forEach(function (s) { io.observe(s); });
  }
  prevB.addEventListener('click', function () { go(cur - step()); });
  nextB.addEventListener('click', function () { go(cur + step()); });
  document.addEventListener('keydown', function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    var k = e.key;
    if (isOpen()) { if (k === 'Escape') { e.preventDefault(); closeToc(); } return; }
    if (viewOpen()) { if (k === 'Escape') { e.preventDefault(); closeView(); } return; }
    if (typing(e.target)) return;          // 메모를 적는 중에는 쪽을 넘기지 않음
    if (e.target.classList && e.target.classList.contains('ck') && (k === ' ' || k === 'Enter')) {
      e.preventDefault(); toggleCk(e.target); return;          // 체크 칸에서 스페이스·엔터는 체크
    }
    if (k === 'ArrowRight' || k === 'PageDown' || (k === ' ' && !e.shiftKey)) { e.preventDefault(); go(cur + step()); }
    else if (k === 'ArrowLeft' || k === 'PageUp' || (k === ' ' && e.shiftKey)) { e.preventDefault(); go(cur - step()); }
    else if (k === 'Home') { e.preventDefault(); go(0); }
    else if (k === 'End') { e.preventDefault(); go(total - 1); }
  });
  // 차례 쪽 링크
  book.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#p"]');
    if (!a) return;
    var t = document.getElementById(a.getAttribute('href').slice(1));
    if (t) { e.preventDefault(); go(slides.indexOf(t.closest('.slide'))); }
  });

  // 메모 쪽: 적은 글은 이 브라우저에 자동 저장
  var memo = {};
  try { memo = JSON.parse(get(K_MEMO) || '{}') || {}; } catch (e) { memo = {}; }
  var areas = Array.prototype.slice.call(document.querySelectorAll('textarea.wl-in'));
  function grow(t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }
  function say(pg, msg) {
    var st = pg && pg.querySelector('.memo-st'); if (!st) return;
    st.textContent = msg; clearTimeout(st._t);
    st._t = setTimeout(function () { st.textContent = ''; }, 2600);
  }
  var timer = null;
  areas.forEach(function (t) {
    var k = t.getAttribute('data-k');
    if (memo[k]) t.value = memo[k];
    t.addEventListener('input', function () {
      grow(t);
      if (t.value) memo[k] = t.value; else delete memo[k];
      clearTimeout(timer);
      timer = setTimeout(function () {
        say(t.closest('.pg'), put(K_MEMO, JSON.stringify(memo)) ? '자동 저장됨' : '이 브라우저는 저장이 안 돼요. 복사해 두세요');
      }, 400);
    });
  });
  function growAll() { areas.forEach(grow); }
  growAll();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(growAll);
  function memoText(pg) {
    var out = [document.title];
    var ttl = pg.querySelector('.ttl'); if (ttl) out.push(ttl.innerText.replace(/\s*\n\s*/g, ' '));
    Array.prototype.forEach.call(pg.querySelectorAll('.field'), function (f) {
      var l = f.querySelector('.lbl'), t = f.querySelector('textarea');
      out.push('■ ' + (l ? l.textContent : '') + '\n' + (t && t.value ? t.value : ''));
    });
    return out.join('\n\n') + '\n';
  }
  function copyText(s) {
    if (navigator.clipboard && window.isSecureContext !== false) {
      return navigator.clipboard.writeText(s).then(function () { return true; }, function () { return legacy(s); });
    }
    return Promise.resolve(legacy(s));
  }
  function legacy(s) {
    var ta = document.createElement('textarea'); ta.value = s;
    ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta); return ok;
  }
  book.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.memo-tools button');
    if (!b) return;
    var pg = b.closest('.pg'), s = memoText(pg);
    if (b.getAttribute('data-act') === 'card') { openView(); viewSay('정사각이나 스토리를 고르면 내 메모 카드가 저장돼요'); return; }
    if (b.getAttribute('data-act') === 'copy') {
      copyText(s).then(function (ok) { say(pg, ok ? '복사했어요' : '복사가 안 돼요. 텍스트로 저장을 써 주세요'); });
    } else {
      try {
        var url = URL.createObjectURL(new Blob(['\ufeff' + s], { type: 'text/plain;charset=utf-8' }));
        var a = document.createElement('a'); a.href = url;
        a.download = (document.title || '책') + ' 메모.txt';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        say(pg, '텍스트 파일로 저장했어요');
      } catch (err) { say(pg, '저장이 안 돼요. 복사를 써 주세요'); }
    }
  });

  // 체크 칸: 눌러서 체크, 이 브라우저에 책마다 저장 (원고의 [x] 는 처음 값)
  var cks = {};
  try { cks = JSON.parse(get(K_CK) || '{}') || {}; } catch (e) { cks = {}; }
  var ckEls = Array.prototype.slice.call(document.querySelectorAll('li.ck[data-ck]'));
  function setCk(li, on) { li.classList.toggle('on', on); li.setAttribute('aria-checked', on ? 'true' : 'false'); }
  ckEls.forEach(function (li) { var k = li.getAttribute('data-ck'); if (k in cks) setCk(li, cks[k] === 1); });
  function toggleCk(li) {
    var on = !li.classList.contains('on');
    setCk(li, on);
    cks[li.getAttribute('data-ck')] = on ? 1 : 0;
    put(K_CK, JSON.stringify(cks));
  }
  book.addEventListener('click', function (e) {
    var li = e.target.closest && e.target.closest('li.ck[data-ck]');
    if (li) toggleCk(li);
  });

  // 보기 설정 창
  var view = document.getElementById('view'), viewBtn = document.getElementById('view-btn');
  var viewSt = document.getElementById('view-st');
  function viewOpen() { return body.classList.contains('view-open'); }
  function openView() {
    if (!view) return;
    closeToc(false);
    body.classList.add('view-open'); view.setAttribute('aria-hidden', 'false'); viewBtn.setAttribute('aria-expanded', 'true');
    setTimeout(function () { view.focus({ preventScroll: true }); }, 30);
  }
  function closeView(back) {
    if (!viewOpen()) return;
    body.classList.remove('view-open'); view.setAttribute('aria-hidden', 'true'); viewBtn.setAttribute('aria-expanded', 'false');
    if (back !== false) viewBtn.focus({ preventScroll: true });
  }
  function viewSay(msg) {
    if (!viewSt) return;
    viewSt.textContent = msg; clearTimeout(viewSt._t);
    viewSt._t = setTimeout(function () { viewSt.textContent = ''; }, 4000);
  }
  if (view) {
    viewBtn.addEventListener('click', function () { viewOpen() ? closeView() : openView(); });
    document.addEventListener('click', function (e) {
      if (viewOpen() && !view.contains(e.target) && e.target !== viewBtn && !(e.target.closest && e.target.closest('.memo-tools'))) closeView(false);
    });
    tocBtn.addEventListener('click', function () { closeView(false); });
  }

  // 글자 크기: 90%~130% (쪽 카드는 글이 길어지면 아래로 늘어남. 130% 넘으면 폰에서 한 쪽이 너무 길어져 한계를 둠)
  var FS = [0.9, 1, 1.1, 1.2, 1.3], fsI = FS.indexOf(parseFloat(get(K_FS) || '1'));
  if (fsI < 0) fsI = 1;
  var fsDn = document.getElementById('fs-dn'), fsUp = document.getElementById('fs-up'), fsV = document.getElementById('fs-v');
  function setFs(i, keep) {
    fsI = Math.max(0, Math.min(FS.length - 1, i));
    body.style.setProperty('--fs', String(FS[fsI]));
    if (fsV) fsV.textContent = Math.round(FS[fsI] * 100) + '%';
    if (fsDn) fsDn.disabled = fsI === 0;
    if (fsUp) fsUp.disabled = fsI === FS.length - 1;
    if (keep) { put(K_FS, String(FS[fsI])); relayout(); }
  }
  if (fsDn) {
    fsDn.addEventListener('click', function () { setFs(fsI - 1, true); });
    fsUp.addEventListener('click', function () { setFs(fsI + 1, true); });
  }

  // 밤 읽기
  var thBtns = view ? Array.prototype.slice.call(view.querySelectorAll('[data-theme]')) : [];
  function setTheme(t, keep) {
    body.classList.toggle('night', t === 'night');
    thBtns.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-theme') === t ? 'true' : 'false'); });
    if (keep) put(K_TH, t);
  }
  thBtns.forEach(function (b) { b.addEventListener('click', function () { setTheme(b.getAttribute('data-theme'), true); }); });

  // 두 쪽 펼침 (화면 폭 1200px 이상)
  var wide = window.matchMedia ? matchMedia('(min-width:1200px)') : { matches: false };
  var vwBtns = view ? Array.prototype.slice.call(view.querySelectorAll('[data-view]')) : [];
  var viewPref = get(K_VIEW) === 'two' ? 'two' : 'one';
  function equalize() {
    book.style.removeProperty('--pg-h');
    slides.forEach(function (s) { var p = s.querySelector('.pg'); if (p) p.style.minHeight = ''; });
    book.classList.add('measuring');
    var maxH = 0;
    slides.forEach(function (s) {
      var p = s.querySelector('.pg');
      if (p) maxH = Math.max(maxH, p.getBoundingClientRect().height);
    });
    book.classList.remove('measuring');
    if (maxH > 0) book.style.setProperty('--pg-h', Math.ceil(maxH) + 'px');
  }
  function applyView() {
    var was = two;
    two = viewPref === 'two' && wide.matches;
    body.classList.toggle('two', two);
    vwBtns.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-view') === viewPref ? 'true' : 'false'); });
    if (was !== two) relayout();
  }
  vwBtns.forEach(function (b) {
    b.addEventListener('click', function () { viewPref = b.getAttribute('data-view'); put(K_VIEW, viewPref); applyView(); });
  });
  if (wide.addEventListener) wide.addEventListener('change', applyView);
  function relayout() { growAll(); equalize(); go(cur, false); }

  // 카드로 저장: canvas 로 직접 그림 (외부 라이브러리 없음). 글꼴은 책에 넣은 글꼴.
  var C = { paper: '#F6F2E9', ink: '#494039', soft: '#6B6159', sage: '#A8B39D' };   // 카드는 늘 낮 종이 (나눠 보기 좋게)
  var SERIF = '"Book Serif","Noto Serif KR",serif', SANS = '"Book Sans","Noto Sans KR",sans-serif';
  function txt(el) { return el ? el.innerText.replace(/\s*\n\s*/g, ' ').trim() : ''; }
  function wrap(ctx, s, maxW) {
    var out = [], line = '';
    s.split(/\n/).forEach(function (para, pi) {
      if (pi) { out.push(line); line = ''; }
      para.split(/\s+/).forEach(function (w) {
        if (!w) return;
        var t = line ? line + ' ' + w : w;
        if (ctx.measureText(t).width <= maxW) { line = t; return; }
        if (line) out.push(line);
        line = '';
        while (ctx.measureText(w).width > maxW) {           // 아주 긴 낱말은 글자 단위로
          var k = w.length; while (k > 1 && ctx.measureText(w.slice(0, k)).width > maxW) k--;
          out.push(w.slice(0, k)); w = w.slice(k);
        }
        line = w;
      });
    });
    if (line) out.push(line);
    return out;
  }
  function clip(ctx, lines, n, maxW) {
    if (lines.length <= n) return lines;
    var l = lines.slice(0, n);
    if (lines[n] === '' || l[n - 1] === '') {            // 단락 끝에서 잘리면 말줄임 없이
      while (l.length && l[l.length - 1] === '') l.pop();
      return l;
    }
    var last = l[n - 1] + '…';
    while (last.length > 1 && ctx.measureText(last).width > maxW) last = last.slice(0, -2) + '…';
    l[n - 1] = last; return l;
  }
  function pageData(pg) {
    var d = { run: txt(pg.querySelector('.run')), title: txt(pg.querySelector('.ttl,.t')), paras: [], imgs: [], memo: null };
    var fig = pg.querySelector('.ill');
    if (fig) d.imgs = Array.prototype.slice.call(fig.querySelectorAll('img'));
    if (pg.classList.contains('pg-memo')) {
      var items = [];
      Array.prototype.forEach.call(pg.querySelectorAll('.field'), function (f) {
        var t = f.querySelector('textarea');
        if (t && t.value.trim()) items.push({ k: txt(f.querySelector('.lbl')), v: t.value.trim() });
      });
      d.memo = items;
      return d;
    }
    Array.prototype.forEach.call(pg.querySelectorAll('.pg-in > .one, .body > p, .body > .sh, .body li, .body .qt p, .act p:not(.lbl), .ask p:not(.lbl), .end, .sub, .line'), function (el) {
      var t = txt(el); if (!t) return;
      if (el.tagName === 'LI') t = (el.classList.contains('ck') ? (el.classList.contains('on') ? '✓ ' : '□ ') : '· ') + t;
      d.paras.push(t);
    });
    return d;
  }
  function drawCard(kind, pg, withImg, dy, imgMap) {
    var W = 1080, H = kind === 'story' ? 1920 : 1080, story = kind === 'story';
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    var pad = story ? 112 : 96, maxW = W - pad * 2;
    var d = pageData(pg);
    ctx.fillStyle = C.paper; ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = 'alphabetic';
    var y = (story ? 250 : 132) + (dy || 0);
    var footY = H - (story ? 210 : 104);
    var isMemo = !!d.memo;
    var run = isMemo ? (d.run || '내 메모') : (d.run || (pg.classList.contains('pg-cover') ? '' : '오늘의 한 쪽'));
    if (run) {
      ctx.fillStyle = C.soft; ctx.font = '500 ' + (story ? 28 : 25) + 'px ' + SANS;
      if ('letterSpacing' in ctx) ctx.letterSpacing = '1px';
      ctx.fillText(clip(ctx, wrap(ctx, run, maxW), 1, maxW)[0], pad, y);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      y += story ? 40 : 34;
    }
    if (d.title) {
      var ts = pg.classList.contains('pg-cover') ? (story ? 76 : 64) : (story ? 62 : 52);
      ctx.fillStyle = C.ink; ctx.font = '400 ' + ts + 'px ' + SERIF;
      clip(ctx, wrap(ctx, d.title, maxW), 3, maxW).forEach(function (l) { y += ts * 1.36; ctx.fillText(l, pad, y); });
      y += story ? 52 : 40;
    }
    var imgs = !withImg ? [] : d.imgs.map(function (im) {
      return imgMap ? imgMap[im.getAttribute('src')] : im;           // imgMap: 폴더판용 카드 그림(data URL)
    }).filter(function (im) { return im && im.complete && im.naturalWidth; });
    if (!isMemo && imgs.length) {
      var room = footY - y - (d.paras.length ? (story ? 420 : 250) : 60);
      var iw = Math.min(maxW, room * 1.3255), ih = iw / 1.3255;
      if (ih > 120) {
        var ix = (W - iw) / 2;
        imgs.forEach(function (im) {
          var r = im.naturalWidth / im.naturalHeight, sw = im.naturalWidth, sh = im.naturalHeight, sx = 0, sy = 0;
          if (r > 1.3255) { sw = sh * 1.3255; sx = (im.naturalWidth - sw) / 2; } else { sh = sw / 1.3255; sy = (im.naturalHeight - sh) / 2; }
          ctx.drawImage(im, sx, sy, sw, sh, ix, y, iw, ih);
        });
        y += ih + (story ? 64 : 48);
      }
    }
    var limit = footY - (story ? 70 : 56);
    if (isMemo) {
      d.memo.forEach(function (it) {
        if (y > limit - 60) return;
        ctx.fillStyle = C.ink; ctx.font = '700 ' + (story ? 30 : 26) + 'px ' + SANS;
        y += story ? 44 : 38; ctx.fillText(clip(ctx, wrap(ctx, it.k, maxW), 1, maxW)[0], pad, y);
        y += story ? 10 : 6;
        var fs = story ? 32 : 28, lh = Math.round(fs * 1.75);
        ctx.font = '400 ' + fs + 'px ' + SANS;
        var room = Math.max(1, Math.floor((limit - y - 12) / lh));
        clip(ctx, wrap(ctx, it.v, maxW), Math.min(room, story ? 6 : 4), maxW).forEach(function (l) {
          y += lh; ctx.fillStyle = C.ink; ctx.fillText(l, pad, y - 12);
          ctx.fillStyle = C.sage; ctx.fillRect(pad, y, maxW, 2);
        });
        y += story ? 34 : 26;
      });
    } else if (d.paras.length) {
      var fs2 = story ? 34 : 30, lh2 = Math.round(fs2 * 1.62);
      ctx.fillStyle = C.ink; ctx.font = '400 ' + fs2 + 'px ' + SANS;
      var all = [];
      d.paras.forEach(function (p, i) { if (i) all.push(''); all = all.concat(wrap(ctx, p, maxW)); });
      var n = Math.max(1, Math.floor((limit - y) / lh2));
      clip(ctx, all, n, maxW).forEach(function (l) { y += l ? lh2 : lh2 * 0.5; if (l) ctx.fillText(l, pad, y); });
    }
    cv._end = y;
    // 바닥: 세이지 짧은 선 + 책 제목 · 지은이 (작게)
    ctx.fillStyle = C.sage; ctx.fillRect(pad, footY, 56, 2);
    ctx.fillStyle = C.soft; ctx.font = '400 ' + (story ? 25 : 22) + 'px ' + SANS;
    var by = (body.getAttribute('data-title') || document.title) + (body.getAttribute('data-author') ? ' · ' + body.getAttribute('data-author') : '');
    ctx.fillText(clip(ctx, wrap(ctx, by, maxW), 1, maxW)[0], pad, footY + (story ? 52 : 44));
    return cv;
  }
  function toBlob(cv) {
    return new Promise(function (res, rej) {
      try { cv.toBlob(function (b) { b ? res(b) : rej(new Error('blob')); }, 'image/png'); } catch (e) { rej(e); }
    });
  }
  function saveBlob(b, name) {
    var file = null;
    try { file = new File([b], name, { type: 'image/png' }); } catch (e) {}
    var coarse = window.matchMedia && matchMedia('(pointer:coarse)').matches;
    if (file && coarse && navigator.canShare && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file], title: name }).then(function () { return '공유 창을 열었어요'; }, function () { return ''; });
    }
    var url = URL.createObjectURL(b), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    return Promise.resolve('저장했어요');
  }
  function makeCard(kind) {
    var pg = slides[cur].querySelector('.pg');
    if (two && slides[cur + 1]) {                       // 펼침이면 메모가 있는 쪽, 없으면 왼쪽
      var r = slides[cur + 1].querySelector('.pg');
      if (r.classList.contains('pg-memo') && !pg.classList.contains('pg-memo')) pg = r;
    }
    var d = pageData(pg);
    if (d.memo && !d.memo.length) { viewSay('메모 칸에 먼저 적어 주세요'); return Promise.resolve(null); }
    var name = (body.getAttribute('data-title') || document.title || '책').replace(/[\\/:*?"<>|]/g, '') + '-' +
      (d.memo ? '내메모' : pg.getAttribute('data-n') + '쪽') + '-' + (kind === 'story' ? '스토리' : '정사각') + '.png';
    var fonts = ['400 52px ' + SERIF, '400 30px ' + SANS, '500 25px ' + SANS, '700 26px ' + SANS];
    var ready = document.fonts && document.fonts.load ? Promise.all(fonts.map(function (f) { return document.fonts.load(f, '가나다'); })) : Promise.resolve();
    function draw(withImg, map) {
      // 글이 짧으면 내용 덩어리를 가운데 쪽으로 내림 (위에 몰리고 아래가 비지 않게)
      var H = kind === 'story' ? 1920 : 1080, foot = H - (kind === 'story' ? 210 : 104);
      var probe = drawCard(kind, pg, withImg, 0, map), top = kind === 'story' ? 250 : 132;
      var dy = Math.max(0, Math.round((foot - 70 - probe._end) * 0.42));
      return dy > 8 ? drawCard(kind, pg, withImg, dy, map) : probe;
    }
    var cv = null, note = '';
    return ready.then(function () {
      cv = draw(true);
      return toBlob(cv).catch(function () {
        // 파일로 연 폴더판은 브라우저 보안 때문에 <img> 를 캔버스에서 못 꺼냄 -> 빌드가 만든 카드용 그림(data URL)으로 다시
        return cardImgs().then(function (map) {
          cv = draw(true, map);
          return toBlob(cv);
        }).catch(function () {
          note = ' (이 열기 방식에서는 삽화가 빠져요)';
          cv = draw(false);
          return toBlob(cv);
        });
      }).then(function (b) {
        window.__lastCard = { w: cv.width, h: cv.height, size: b.size, name: name };
        return saveBlob(b, name).then(function (m) { if (m) viewSay(m + note); return b; });
      });
    }).catch(function () { viewSay('카드를 만들지 못했어요'); return null; });
  }
  var cardMap = null;
  function cardImgs() {
    if (cardMap) return Promise.resolve(cardMap);
    return new Promise(function (res, rej) {
      if (window.__cardImgs) return res(window.__cardImgs);
      var sc = document.createElement('script');
      sc.src = 'assets/카드그림.js';
      sc.onload = function () { window.__cardImgs ? res(window.__cardImgs) : rej(new Error('none')); };
      sc.onerror = function () { rej(new Error('none')); };
      document.head.appendChild(sc);
    }).then(function (src) {
      var keys = Object.keys(src), map = {};
      return Promise.all(keys.map(function (k) {
        return new Promise(function (ok) { var im = new Image(); im.onload = im.onerror = function () { ok(); }; im.src = src[k]; map[k] = im; });
      })).then(function () { cardMap = map; return map; });
    });
  }
  if (view) Array.prototype.forEach.call(view.querySelectorAll('[data-card]'), function (b) {
    b.addEventListener('click', function () { makeCard(b.getAttribute('data-card')); });
  });
  window.__card = makeCard;

  setFs(fsI, false);
  setTheme(get(K_TH) === 'night' ? 'night' : 'day', false);
  two = viewPref === 'two' && wide.matches;
  body.classList.toggle('two', two);
  vwBtns.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-view') === viewPref ? 'true' : 'false'); });

  window.addEventListener('resize', function () { growAll(); equalize(); go(cur, false); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(equalize);
  window.addEventListener('load', equalize);
  if (/^#p\d+$/.test(location.hash)) {
    var t = document.getElementById(location.hash.slice(1));
    if (t) start = slides.indexOf(t.closest('.slide'));
  }
  var last = parseInt(get(K_LAST) || '0', 10);
  requestAnimationFrame(function () {
    equalize();
    slides.forEach(function (s) { s.scrollTop = 0; });  // 주소의 #p 로 세로로 밀린 것 되돌림
    go(start, false);
    ready = true;
    // 주소에 쪽이 없고 지난번에 2쪽 넘게 읽었으면 이어 읽기를 권함(자동으로 넘기지는 않음: 표지부터 보는 맛을 지킴)
    if (resume && start === 0 && last > 1 && last <= total) {
      document.getElementById('resume-t').textContent = '지난번 ' + last + '쪽까지 읽었어요';
      resume.setAttribute('data-n', String(last));
      resume.classList.add('on');
    }
  });
})();
