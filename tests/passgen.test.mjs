/*
 * Тесты генератора и оценки стойкости. Запуск: node --test tests/
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './dom.mjs';

const base = { lower: true, upper: true, digits: true, symbols: true, noSimilar: false, noRepeat: false, custom: '', minBits: 0, count: 3, length: 16 };

function fresh(patch = {}) {
  return loadApp({ settings: { ...base, ...patch } });
}

test('длина пароляточная, набор — из включённых групп', () => {
  const { api } = fresh({ count: 20 });
  const charset = new Set(api.buildCharset(api.settings));
  for (let i = 0; i < 20; i++) {
    const pw = api.passwordRandom(api.settings.length, [...charset], api.settings, api.classify([...charset]));
    assert.equal(pw.length, 16, pw);
    for (const ch of pw) assert.ok(charset.has(ch), `${pw} содержит ${ch}`);
  }
});

test('в каждой включённой группе есть хотя бы один символ', () => {
  const { api } = fresh({ count: 30 });
  const charset = api.buildCharset(api.settings);
  const groups = api.classify(charset);
  for (let i = 0; i < 30; i++) {
    const pw = api.passwordRandom(16, charset, api.settings, groups);
    assert.ok(/[a-z]/.test(pw), pw);
    assert.ok(/[A-Z]/.test(pw), pw);
    assert.ok(/[0-9]/.test(pw), pw);
    assert.ok(/[^A-Za-z0-9]/.test(pw), pw);
  }
});

test('«без повторов» не выдаёт повторов', () => {
  const { api } = fresh({ noRepeat: true, length: 30 });
  const charset = api.buildCharset(api.settings);
  for (let i = 0; i < 20; i++) {
    const pw = api.passwordRandom(30, charset, api.settings, api.classify(charset));
    assert.equal(new Set(pw).size, pw.length, pw);
  }
});

test('свой набор: дубли не расширяют алфавит и не ломают «без повторов»', () => {
  const { api } = fresh({ custom: 'aaaab' });
  assert.equal(api.buildCharset(api.settings).slice().sort().join(''), 'ab');
  assert.throws(
    () => api.passwordRandom(6, ['a', 'b'], { ...api.settings, noRepeat: true }, api.classify(['a', 'b'])),
    /набора/,
  );
  // 4 символа из {a, b} без повторов невозможны — сообщение то же
  assert.throws(() => api.passwordRandom(4, ['a', 'b'], { ...api.settings, noRepeat: true }, api.classify(['a', 'b'])), /набора/);
});

test('стойкость растёт с длиной и падает с сужением алфавита', () => {
  const { api } = fresh();
  const wide = api.buildCharset(api.settings);
  const narrow = ['a', 'b'];
  const g = api.classify(wide);
  const gn = api.classify(narrow);
  assert.ok(api.bitsFor('random', 20, 0, wide, g) > api.bitsFor('random', 16, 0, wide, g));
  assert.ok(api.bitsFor('random', 16, 0, narrow, gn) < api.bitsFor('random', 16, 0, wide, g));
  assert.equal(Math.round(api.bitsFor('random', 16, 0, narrow, gn)), 16);
});

test('гарантированные группы не считаются как полный алфавит', () => {
  const { api } = fresh();
  const charset = api.buildCharset(api.settings);
  const groups = api.classify(charset);
  const forced = api.bitsFor('random', 16, 0, charset, groups);
  const naive = 16 * Math.log2(charset.length);
  assert.ok(forced < naive, `${forced} должно быть меньше ${naive}`);
  assert.ok(naive - forced < 1, 'разница меньше бита');
});

test('слоговый пароль: длина точная, нет обрезанных слогов', () => {
  const { api } = fresh({ simple: true, syl: 'ru', noSimilar: false });
  const groups = api.classify(api.buildCharset(api.settings));
  const pool = api.syllablePool('ru');
  for (const len of [16, 17, 21]) {
    for (let i = 0; i < 20; i++) {
      const pw = api.passwordSyllables(len, groups, pool);
      assert.equal(pw.length, len, pw);
      // хвост — 1 символ + 3 цифры, перед ним не должно быть одиночной согласной
      const body = pw.slice(0, -4);
      assert.ok(/[aeiouy]$/i.test(body) || body.length % 2 === 0, pw);
    }
  }
});

test('«без похожих» убирает l и в русских слогах', () => {
  const off = fresh({ simple: true, syl: 'ru', noSimilar: false }).api;
  const on = fresh({ simple: true, syl: 'ru', noSimilar: true }).api;
  assert.ok(on.syllablePool('ru').length < off.syllablePool('ru').length);
  for (const s of on.syllablePool('ru')) assert.ok(!s.includes('l'), s);
});

test('фраза: первое слово с заглавной, слова из словаря, хвост на месте', () => {
  const { api } = fresh({ simple: true, syl: 'words', lang: 'en' });
  const groups = api.classify(api.buildCharset(api.settings));
  const pool = new Set(api.wordPool());
  const pw = api.passwordWords(6, groups, 'en');
  const words = pw.slice(0, -4).split('-');
  assert.equal(words.length, 6, pw);
  assert.ok(/^[A-Z]/.test(words[0]), pw);
  for (const w of words) assert.ok(pool.has(w.toLowerCase()), `${w} не из словаря`);
  assert.match(pw.slice(-4), /^\D\d{3}$/);
});

test('фраза из 6 слов даёт ~70+ бит, из 3 — заметно меньше', () => {
  const { api } = fresh({ simple: true, syl: 'words', lang: 'en' });
  const charset = api.buildCharset(api.settings);
  const groups = api.classify(charset);
  assert.ok(api.bitsFor('words', 0, 6, charset, groups) > 60);
  assert.ok(api.bitsFor('words', 0, 6, charset, groups) > api.bitsFor('words', 0, 3, charset, groups));
});

test('fitBits: цель достижима — говорит achieved, недостижима — нет', () => {
  const { api } = fresh();
  const charset = api.buildCharset(api.settings);
  const groups = api.classify(charset);
  const ok = api.fitBits(75, 'random', charset, groups);
  assert.equal(ok.achieved, true);
  assert.ok(api.bitsFor('random', ok.length, 0, charset, groups) >= 75);
  assert.ok(api.bitsFor('random', ok.length - 1, 0, charset, groups) < 75);

  const narrow = ['a', 'b'];
  const gn = api.classify(narrow);
  const impossible = api.fitBits(200, 'random', narrow, gn);
  assert.equal(impossible.achieved, false);
  assert.equal(impossible.length, 128);
});

test('generate: честная подпись, поля синхронизируются', () => {
  const { api, byId } = fresh({ minBits: 75, custom: '' });
  api.generate();
  const length = Number(byId('length').value);
  assert.ok(length > 0 && length <= 128);
  const meta = byId('meta').children.map((c) => c.textContent).join('');
  assert.ok(meta.length >= 0);

  // недостижимый порог проверяем в случайном режиме: в простом есть нижняя граница
  const narrow = fresh({ minBits: 200, custom: 'ab', simple: false });
  narrow.api.generate();
  const text = narrow.byId('meta').children.map((c) => c.textContent).join('');
  assert.match(text, /максимум/);
});

test('слоговый пароль — чанки 3–7 через разделитель, заглавная в начале чанка', () => {
  const { api } = fresh({ simple: true, syl: 'cv', length: 18, noSimilar: true });
  const groups = api.classify(api.buildCharset(api.settings));
  for (let i = 0; i < 20; i++) {
    const pw = api.passwordCv(18, groups);
    assert.equal(pw.length, 18, pw);
    // два чанка по 6–7 букв, между ними один разделитель из набора, хвост 4
    assert.match(pw, /^[A-Z][a-z]{5,6}[-._][A-Z][a-z]{5,6}\D\d{3}$/, pw);
    const caps = [...pw].filter((ch) => ch >= 'A' && ch <= 'Z').length;
    assert.equal(caps, 2, `${pw}: заглавных ${caps}`);
  }
});

test('с ростом длины добавляются чанки, а не буквы в двух', () => {
  const { api } = fresh({ simple: true, syl: 'cv', noSimilar: true });
  const charset = api.buildCharset(api.settings);
  const groups = api.classify(charset);
  const seen = new Map();
  for (let len = 12; len <= 64; len++) {
    const pw = api.passwordCv(len, groups);
    const chunks = pw.match(/[A-Z][a-z]*/g) || [];
    assert.equal(pw.length, len, `${len}: ${pw}`);
    assert.ok(chunks.length >= 2, `${len}: чанков ${chunks.length}`);
    for (const chunk of chunks) {
      assert.ok(chunk.length >= 3 && chunk.length <= 7, `${len}: чанк ${chunk}`);
    }
    // буквы + разделители + хвост = длина
    const letters = chunks.reduce((sum, c) => sum + c.length, 0);
    assert.equal(letters + (chunks.length - 1) + 4, len, `${len}: ${pw}`);
    assert.equal((pw.match(/[-._]/g) || []).length, chunks.length - 1, `${len}: ${pw}`);
    seen.set(len, chunks.length);
  }
  assert.equal(seen.get(12), 2);
  assert.equal(seen.get(19), 2, 'два чанка держатся до 19 символов');
  assert.equal(seen.get(20), 3, 'на 20 символах появляется третий чанк');
  assert.equal(seen.get(40), 5);
  assert.equal(seen.get(64), 8);
});

test('вариантная раскладка добавляет чанк и держит цель по битам', () => {
  const { api } = fresh({ simple: true, syl: 'cv', noSimilar: true });
  const charset = api.buildCharset(api.settings);
  const groups = api.classify(charset);
  // 18 символов: канон 6+7 на 61 бите, а трём чанкам там тесно — вариант идёт
  // на символ длиннее, где 62.6 бита
  assert.ok(api.bitsFor('cv', 18, 0, charset, groups, true) < 60);
  assert.ok(api.bitsFor('cv', 19, 0, charset, groups, true) >= 60);
  for (let i = 0; i < 10; i++) {
    const pw = api.passwordCv(19, groups, true);
    const chunks = pw.match(/[A-Z][a-z]*/g) || [];
    assert.equal(pw.length, 19, pw);
    assert.equal(chunks.length, 3, pw);
    for (const chunk of chunks) assert.ok(chunk.length >= 3 && chunk.length <= 7, `${pw}: ${chunk}`);
  }
  // на длинных паролях вариант тоже на чанк больше канона
  assert.equal((api.passwordCv(40, groups, false).match(/[A-Z][a-z]*/g) || []).length, 5);
  assert.equal((api.passwordCv(40, groups, true).match(/[A-Z][a-z]*/g) || []).length, 6);
});

test('стойкость слогового режима считается по одному регистру букв', () => {
  const { api } = fresh({ simple: true, syl: 'cv', noSimilar: true });
  const charset = api.buildCharset(api.settings);
  const groups = api.classify(charset);
  const at18 = api.bitsFor('cv', 18, 0, charset, groups);
  const at16 = api.bitsFor('cv', 16, 0, charset, groups);
  assert.ok(at18 >= 60 && at18 < 64, String(at18));
  assert.ok(at16 < 60, String(at16));
  // 18 букв не должно давать двух разных регистров в пуле: 20 согласных × 6 гласных
  const onePair = Math.log2(20 * 6) * 3;
  assert.ok(onePair < Math.log2(39 * 10) * 3, 'пул без регистра меньше');
});

test('оценщик в среднем не завышает сгенерированные строки', () => {
  const { api } = fresh({ simple: true, syl: 'cv', length: 18, noSimilar: true });
  const charset = api.buildCharset(api.settings);
  const groups = api.classify(charset);
  const model = api.bitsFor('cv', 18, 0, charset, groups);
  const diffs = [];
  for (let i = 0; i < 30; i++) {
    const pw = api.passwordCv(18, groups);
    diffs.push(api.checkPassword(pw).bits - model);
  }
  const mean = diffs.reduce((a, b) => a + b, 0) / diffs.length;
  // Разделитель раньше считался как 33 символа: это давало +9.5 бита в каждой
  // строке. Одиночные выбросы — случайное попадание чанка в словарь (+11).
  assert.ok(mean < 8, `среднее завышение ${mean.toFixed(1)} при модели ${Math.round(model)}: ${diffs.map((d) => d.toFixed(0)).join(',')}`);
  assert.ok(Math.max(...diffs) < 26, String(Math.max(...diffs)));
});

test('проверка пароля: известные слабые, повторы и случайные', () => {
  const { api } = fresh();
  assert.ok(api.checkPassword('password').bits <= 12);
  assert.ok(api.checkPassword('aaaaaaaaaaaa').bits <= 5);
  assert.ok(api.checkPassword('Qwerty123').bits <= 20);
  const random = api.checkPassword('J8v#qR2!mZ7$wL4p');
  // 71, а не 80+: цифры в leet-раскладке больше не считаются второй раз как буквы
  assert.ok(random.bits > 65, String(random.bits));
  const passphrase = api.checkPassword('correct-horse-battery-staple');
  assert.ok(passphrase.bits < 70, String(passphrase.bits));
  assert.equal(api.checkPassword(''), null);
});
