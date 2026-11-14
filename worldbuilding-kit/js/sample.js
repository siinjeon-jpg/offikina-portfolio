/*
 * 샘플 데이터 — '샘플 세계 보기'를 눌렀을 때만 들어간다. 샘플 세계 하나와 그 메모에 모두 sample: true 표시가 붙어
 * 실제 세계와 섞이지 않고, '샘플 지우기'로 한 번에 지울 수 있다.
 * 배경: 가상의 '등불의 군도' (사용자 작품과 무관한 예시)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'));
  else root.MemoSample = factory(root.MemoCore);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  var MEMOS = [
    { d: '2026-10-19T21:10', cat: '세계관', tags: ['벨라스'], title: '안개 항구 벨라스',
      body: '벨라스는 군도 북쪽 끝에 있는 항구 도시다. 하루의 절반은 짙은 안개에 잠겨 있다.\n항구의 등대는 300년 전 \'첫 등불지기\'가 세웠다고 전해진다.\n등불 조합이 항구의 밤을 관리한다.',
      confirm: ['항구 도시', '300년'] },
    { d: '2026-10-21T00:42', cat: '세계관', tags: ['달'], title: '두 개의 달',
      body: '이 세계에는 달이 두 개 있다. 흰 달 \'이르\'와 붉은 달 \'세안\'.\n붉은 달이 차는 밤에는 사람들의 기억이 흐려진다.\n고대 왕국 아란은 붉은 달을 신으로 섬겼다.',
      confirm: ['고대 왕국'] },
    { d: '2026-10-23T23:05', cat: '세계관', tags: ['제국'], title: '잿빛 제국의 몰락',
      body: '잿빛 제국은 대륙 남부를 400년간 지배했다.\n제국력 412년, 수도 카르덴이 하룻밤 사이에 재로 무너졌다.\n몰락의 원인은 아직 어디에도 기록되지 않았다.\n살아남은 귀족 가문들은 군도로 흩어졌다.',
      confirm: ['400년간', '412년'] },
    { d: '2026-10-26T01:15', cat: '세계관', tags: ['벨라스', '시장'], title: '기억 시장',
      body: '벨라스 지하에는 기억을 사고파는 시장이 있다.\n상인 연합 \'회색 저울\'이 시장을 운영한다.\n거래된 기억은 작은 유리병에 담겨 보관된다.',
      confirm: ['회색 저울'] },
    { d: '2026-10-27T22:30', cat: '세계관', tags: ['군도'], title: '군도의 섬들',
      body: '장소: 등불의 군도는 크고 작은 섬 일곱 개로 이루어져 있다.\n가장 남쪽 섬 오르는 사람이 살지 않는 유적이다.\n섬과 섬 사이는 밤배로만 오간다.',
      confirm: [] },
    { d: '2026-10-22T20:12', cat: '규칙', tags: ['시장'], title: '기억 거래의 법칙',
      body: '기억은 스스로 내어놓을 때만 거래할 수 있다.\n빼앗은 기억은 사흘 안에 모래로 변한다.\n같은 기억은 두 번 팔 수 없다.\n대가: 기억을 판 사람은 그 기억과 관련된 꿈을 다시 꾸지 못한다.',
      confirm: ['스스로', '모래로'] },
    { d: '2026-10-24T19:48', cat: '규칙', tags: ['등불지기'], title: '등불지기의 금기',
      body: '등불지기는 반드시 해가 진 뒤에만 등불을 켠다.\n등불을 꺼뜨린 자는 조합에서 이름이 지워진다.\n등불 빛 안에서는 누구도 거짓말을 할 수 없다.',
      confirm: ['거짓말'] },
    { d: '2026-10-30T02:03', cat: '규칙', tags: ['달'], title: '붉은 달이 뜨는 밤',
      body: '붉은 달이 찬 밤에는 누구도 바다에 나가지 않는다.\n이 금기를 어긴 배가 돌아온 기록은 없다.',
      confirm: [] },
    { d: '2026-10-25T18:20', cat: '캐릭터', tags: ['등불지기'], title: '견습 등불지기 하랑',
      body: '하랑은 열일곱 살 견습 등불지기다.\n말수가 적고, 대답 대신 고개를 한 번 끄덕이는 버릇이 있다.\n어릴 때 붉은 달의 밤에 부모를 잃었다.\n그는 자기 기억 하나를 시장에 판 적이 있지만, 그게 무엇이었는지 모른다.',
      confirm: ['열일곱'] },
    { d: '2026-10-28T23:55', cat: '캐릭터', tags: ['시장'], title: '저울 상인 오렌',
      body: '\'회색 저울\'의 셋째 상인 오렌.\n늘 웃지만 계산은 한 치도 틀리지 않는다.\n잿빛 제국 귀족 가문의 마지막 후손이라는 소문이 있다.',
      confirm: [] },
    { d: '2026-11-02T01:30', cat: '캐릭터', tags: [], title: '안개 속의 소녀',
      body: '안개가 짙은 날에만 항구에 나타나는 소녀.\n이름을 물으면 매번 다른 이름을 말한다.\n하랑만이 그녀의 얼굴을 기억한다.',
      confirm: [] },
    { d: '2026-11-03T22:10', cat: '줄거리', tags: ['1부'], title: '1화 — 꺼진 등대',
      body: '300년 동안 꺼진 적 없던 벨라스 등대가 꺼진다.\n그날 밤 당번은 하랑이었다.\n조합은 하랑을 의심하고, 하랑은 안개 속 소녀를 쫓아 지하 시장으로 내려간다.',
      confirm: [] },
    { d: '2026-11-06T00:20', cat: '줄거리', tags: ['1부'], title: '중반 반전',
      body: '하랑이 팔았던 기억은 등대를 처음 세운 방법이었다.\n오렌은 처음부터 그 기억을 찾고 있었다.',
      confirm: [] },
    { d: '2026-11-09T02:44', cat: '줄거리', tags: [], title: '결말 후보',
      body: '하랑이 자신의 이름을 대가로 등불을 다시 켠다.\n혹은 소녀가 사실 첫 등불지기의 기억 그 자체였다는 결말.',
      confirm: [] },
    { d: '2026-11-04T16:05', cat: '기타', tags: ['분위기'], title: '분위기 메모',
      body: '젖은 돌바닥, 노란 등불, 소리 없는 항구.\n색은 먹색과 호박색 두 가지로만.\n대사는 짧게, 침묵은 길게.',
      confirm: [] },
    { d: '2026-11-08T13:40', cat: '기타', tags: [], title: '제목 후보',
      body: '등불의 군도\n안개를 파는 밤\n꺼지지 않는 이름',
      confirm: [] },
    { d: '2026-11-10T23:58', cat: '기타', tags: [], title: '',
      body: '기억을 판 사람끼리는 서로 알아볼 수 있을까?\n나중에 정하기.',
      confirm: [] },
    { d: '2026-11-05T21:30', title: '등불 조합의 구조',
      body: '등불 조합은 등불지기 마흔 명으로 이루어져 있다.\n조합장은 등대 꼭대기 방에서만 회의를 연다.\n견습 등불지기는 삼 년 동안 등불을 닦기만 한다.', confirm: [] },
    { d: '2026-11-07T00:15', title: '붉은 달의 기원',
      body: '붉은 달 세안은 원래 흰 달이었다는 전설이 있다.\n고대 왕국 아란이 달에 기억을 바친 뒤로 붉게 물들었다고 한다.', confirm: [] },
    { d: '2026-11-07T22:40', title: '기억 유리병',
      body: '시장에서 파는 기억은 작은 유리병에 담긴다.\n병을 열면 기억이 연기처럼 흘러나와 마신 사람의 꿈이 된다.\n회색 저울은 깨진 병을 절대 팔지 않는다.', confirm: [] },
    { d: '2026-11-09T23:10', title: '하랑의 잃어버린 기억',
      body: '하랑이 시장에 판 기억은 부모와 함께 등대에 올랐던 밤이다.\n그 기억을 사 간 사람은 안개 속의 소녀였다.', confirm: [] },
    { d: '2026-11-11T01:05', title: '카르덴의 재',
      body: '잿빛 제국의 수도 카르덴은 지금도 재로 덮여 있다.\n재 속을 걷는 사람은 제국의 마지막 밤을 꿈에서 본다.', confirm: [] }
  ];

  function kstToISO(s) { return new Date(s + ':00+09:00').toISOString(); }

  /** 샘플 세계를 만들고 메모를 먹인다. 이미 샘플 세계가 있으면 그 세계를 돌려준다. */
  function load(store) {
    var w = C.findWorld(store, WORLD_ID);
    if (w) return { world: w, memos: 0, facts: 0 };
    w = C.createWorld(store, '등불의 군도', { id: WORLD_ID, sample: true, createdAt: kstToISO('2026-10-19T21:00') });
    var nm = 0, nf = 0;
    MEMOS.forEach(function (s, i) {
      var at = kstToISO(s.d);
      var r = C.createMemo(store, { id: 'sample_m' + (i + 1), worldId: w.id, title: s.title, body: s.body, createdAt: at, sample: true });
      nm++; nf += r.facts.length;
      r.facts.forEach(function (f) {
        if (s.confirm.some(function (k) { return f.text.indexOf(k) >= 0; })) {
          C.confirmFact(store, f.id);
          f.confirmedAt = new Date(new Date(at).getTime() + 36 * 3600e3).toISOString();
        }
      });
    });
    return { world: w, memos: nm, facts: nf };
  }
  var WORLD_ID = 'sample_world';
  return { load: load, count: MEMOS.length };
});
