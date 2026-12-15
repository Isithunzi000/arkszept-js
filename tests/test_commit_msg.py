"""Commit message guard (2026-12-15): naming convention, consistent with the
owner's other repositories.

Rules:
- ASCII only (no diacritics),
- short first line (max 100 chars),
- no internal jargon: fala, red/green, hunt, lustro, interop, mirror, e2e,
  run numbers, wave codes (W37, B4-3c, 7K-B1), commit identifiers (@418b4fb8),
  camelCase technical names (pickReaction).

RED evidence: sample patterns below reject historical-style messages.
GREEN evidence: proper samples pass.
In CI the test driven by the COMMIT_MSG env var runs only when the variable
is set; without it the test is skipped so a local discover run stays green.
"""
import os
import re
import unittest

MAX_FIRST_LINE = 100

_WORDS = ["fala", "red", "green", "hunt", "lustro", "interop", "mirror",
          "e2e", "dg", "www", "harness", "spec"]
_PATTERNS = (
    [(re.compile(r"\b" + w + r"\b", re.IGNORECASE), "word '" + w + "'")
     for w in _WORDS]
    + [
        (re.compile(r"\brun\s+\d{4,}\b", re.IGNORECASE), "run number"),
        (re.compile(r"\bW\d{1,3}\b"), "wave code W.."),
        (re.compile(r"\bM\d{1,3}\b"), "wave code M.."),
        (re.compile(r"\bB\d{1,3}\b"), "wave code B.."),
        (re.compile(r"\b\d[A-Z]-[A-Z]\d\b"), "code like 7K-B1"),
        (re.compile(r"\b\d[A-Z]/[A-Z]\d\b"), "code like 7J/A3"),
        (re.compile(r"@\s*[0-9a-f]{7,}\b"), "commit identifier"),
        (re.compile(r"\b[a-z]{2,}[A-Z]\w*\b"), "camelCase technical name"),
    ]
)


def validate(msg):
    """Returns a list of errors; an empty list means the message conforms."""
    errors = []
    if not msg or not msg.strip():
        return ["empty message"]
    first = msg.splitlines()[0]
    if len(first) > MAX_FIRST_LINE:
        errors.append("first line too long: %d > %d" % (len(first), MAX_FIRST_LINE))
    non_ascii = sorted({ch for ch in msg if ord(ch) > 127})
    if non_ascii:
        errors.append("non-ASCII characters: %s" % "".join(non_ascii[:10]))
    for rx, label in _PATTERNS:
        if rx.search(msg):
            errors.append("jargon: " + label)
    return errors


_BAD = [
    "fala B6: fix podpisu na prowizorce (lustro 1:1)",
    "B4-1 RED: testy maszyny stanow podgladu obrazu",
    "interoperacyjnosc e2e z harness @418b4fb8 run 4711",
    "pickReaction: drobna poprawka www/dg",
]

_GOOD = [
    "add import manifest with source pin and hashes",
    "core: wire protocol module with host profile",
    "media: wasm codecs package scaffold",
    "docs: readme quickstart section",
]


class TestCommitMsgSamples(unittest.TestCase):
    def test_historical_style_messages_are_rejected(self):
        for msg in _BAD:
            self.assertNotEqual(validate(msg), [], "should reject: %r" % msg)

    def test_proper_messages_pass(self):
        for msg in _GOOD:
            self.assertEqual(validate(msg), [], "should accept: %r" % msg)


class TestCommitMsgCI(unittest.TestCase):
    def test_ci_message_conforms(self):
        msg = os.environ.get("COMMIT_MSG")
        if not msg:
            self.skipTest("COMMIT_MSG not set")
        self.assertEqual(validate(msg), [])


if __name__ == "__main__":
    unittest.main()
