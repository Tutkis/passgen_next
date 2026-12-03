"""Тесты CLI: python -m unittest discover -s tests

Проверяем то же, что и PWA: длину, группы, отсутствие повторов, честный подбор
под целевую стойкость и оценку бит по фактическому алфавиту.
"""
import importlib.util
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("passgen_cli", ROOT / "passgen_cli.py")
assert spec is not None and spec.loader is not None
cli = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cli)

GROUPS = ("lower", "upper", "digits", "others")


class CharsetTest(unittest.TestCase):
    def test_custom_charset_drops_duplicates(self):
        self.assertEqual(sorted(cli.build_charset(custom="aaaab")), ["a", "b"])

    def test_custom_charset_drops_lookalikes(self):
        self.assertEqual(sorted(cli.build_charset(no_similar=True, custom="l1Oab")), ["a", "b"])


class GenerateTest(unittest.TestCase):
    def setUp(self):
        self.charset = cli.build_charset()
        self.rng = cli.make_rng(1234)

    def test_length_is_exact(self):
        for _ in range(50):
            pw = cli.generate_random(20, self.charset, self.rng, groups=GROUPS)
            self.assertEqual(len(pw), 20)

    def test_every_group_present(self):
        for _ in range(50):
            pw = cli.generate_random(16, self.charset, self.rng, groups=GROUPS)
            self.assertTrue(any(c.islower() for c in pw), pw)
            self.assertTrue(any(c.isupper() for c in pw), pw)
            self.assertTrue(any(c.isdigit() for c in pw), pw)
            self.assertTrue(any(not c.isalnum() for c in pw), pw)

    def test_no_repeat(self):
        for _ in range(20):
            pw = cli.generate_random(30, self.charset, self.rng, no_repeat=True)
            self.assertEqual(len(set(pw)), len(pw))

    def test_no_repeat_longer_than_charset(self):
        with self.assertRaises(ValueError):
            cli.generate_random(3, "ab", self.rng, no_repeat=True)

    def test_syllables_length_and_no_cut(self):
        for length in (16, 17, 21):
            for _ in range(40):
                pw = cli.generate_syllables(length, self.charset, self.rng, kind="ru")
                self.assertEqual(len(pw), length, pw)
                body = pw[:-4]
                self.assertTrue(body[-1].lower() in cli.VOWELS or len(body) % 2 == 0, pw)

    def test_ru_syllables_respect_no_similar(self):
        pool = cli.syllable_pool("ru", True)
        self.assertFalse([s for s in pool if "l" in s])
        self.assertLess(len(pool), len(cli.syllable_pool("ru", False)))


class EntropyTest(unittest.TestCase):
    def test_width_and_length_matter(self):
        wide = cli.build_charset()
        self.assertGreater(cli.entropy_bits("random", 20, wide),
                           cli.entropy_bits("random", 16, wide))
        self.assertLess(cli.entropy_bits("random", 16, "ab"),
                        cli.entropy_bits("random", 16, wide))
        self.assertAlmostEqual(cli.entropy_bits("random", 16, "ab"), 16.0, places=5)

    def test_guaranteed_groups_cost_less_than_full_alphabet(self):
        wide = cli.build_charset()
        import math
        bits = cli.entropy_bits("random", 16, wide, groups=GROUPS)
        naive = 16 * math.log2(len(wide))
        self.assertLess(bits, naive)
        self.assertLess(naive - bits, 1.0)

    def test_words_grow_with_count(self):
        wide = cli.build_charset()
        self.assertGreater(cli.entropy_bits("words", 0, wide, words_count=6),
                           cli.entropy_bits("words", 0, wide, words_count=3))

    def test_fit_is_honest(self):
        wide = cli.build_charset()
        length, _, reached = cli.fit_bits("random", 75, wide, groups=GROUPS)
        self.assertTrue(reached)
        self.assertGreaterEqual(cli.entropy_bits("random", length, wide, groups=GROUPS), 75)
        self.assertLess(cli.entropy_bits("random", length - 1, wide, groups=GROUPS), 75)

        _, words, reached = cli.fit_bits("words", 1000, wide)
        self.assertFalse(reached)
        self.assertEqual(words, 12)

        length, _, reached = cli.fit_bits("random", 1000, "a")
        self.assertFalse(reached)
        self.assertEqual(length, 1024)


class ChunkTest(unittest.TestCase):
    """Простой пароль: чанки 3–7 букв, число чанков растёт с длиной."""

    def setUp(self):
        import random
        self.rng = random.Random(11)
        self.charset = cli.build_charset(no_similar=True)
        self.classes = cli.classify(self.charset)

    def chunks_of(self, password: str) -> list[str]:
        import re
        return re.findall(r"[A-Z][a-z]*", password)

    def test_shape_at_default_length(self):
        for _ in range(20):
            pw = cli.generate_cv(18, self.charset, self.rng)
            self.assertEqual(len(pw), 18, pw)
            self.assertEqual([len(c) for c in self.chunks_of(pw)], [6, 7], pw)
            seps = sum(1 for ch in pw if ch in cli.CHUNK_SEPS)
            self.assertEqual(seps, 1, pw)
            self.assertEqual(sum(1 for ch in pw if ch.isupper()), 2, pw)

    def test_chunk_count_grows_with_length(self):
        expected = {12: 2, 19: 2, 20: 3, 24: 3, 28: 4, 32: 4, 40: 5, 64: 8}
        for length, count in expected.items():
            sizes = cli.cv_layout(length, self.classes)
            self.assertEqual(len(sizes), count, f"{length}: {sizes}")
            for size in sizes:
                self.assertGreaterEqual(size, 3, f"{length}: {sizes}")
                self.assertLessEqual(size, 7, f"{length}: {sizes}")
            # буквы + разделители + хвост (символ и три цифры) = длина
            self.assertEqual(sum(sizes) + len(sizes) - 1 + 4, length, f"{length}: {sizes}")

    def test_bits_match_the_pwa(self):
        wide = cli.build_charset(no_similar=True)
        self.assertAlmostEqual(cli.entropy_bits("cv", 18, wide), 61.0, places=1)
        self.assertAlmostEqual(cli.entropy_bits("cv", 20, wide), 66.9, places=1)
        self.assertGreaterEqual(cli.entropy_bits("cv", 18, wide), 60)
        self.assertLess(cli.entropy_bits("cv", 16, wide), 60)

    def test_variant_adds_a_chunk(self):
        plain = cli.cv_layout(19, self.classes)
        variant = cli.cv_layout(19, self.classes, variant=True)
        self.assertEqual(len(plain), 2)
        self.assertEqual(len(variant), 3)
        pw = cli.generate_cv(19, self.charset, self.rng, variant=True)
        self.assertEqual(len(pw), 19, pw)
        self.assertEqual(len(self.chunks_of(pw)), 3, pw)


if __name__ == "__main__":
    unittest.main()
