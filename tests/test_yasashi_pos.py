"""Original examples and user-supplied verb list. No PDF or database needed."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src/scripts"))
from classifyYasashiPos import analyze, verb_analysis, tokens

class ClassificationTests(unittest.TestCase):
    def test_verbs(self):
        for number, words in enumerate(("帰る 走る 切る 入る 滑る 蹴る", "食べる 起きる 見る", "来る する"),1):
            for word in words.split():
                with self.subTest(word=word):
                    self.assertEqual(verb_analysis(word, "", tokens(word))[0], f"verb_g_{number}")

    def test_context(self):
        cases = [
            ("練習","luyện tập","N/Nする","家で練習した。","noun"),
            ("練習","luyện tập","N/Nする","練習できる。","noun"),
            ("練習する","luyện tập","V","練習できる。","verb_g_3"),
            ("わくわく","háo hức","PT/Nする","わくわくした。","adverb"),
            ("練習","luyện tập","N/Nする","練習をした。","noun"),
            ("練習","luyện tập","N/Nする","練習の後です。","noun"),
            ("元気","khỏe","N/Aな","元気な魚だ。","adj_na"),
            ("元気","sức sống","N/Aな","元気をもらった。","noun"),
            ("きれい","đẹp","Aな","きれいな星だ。","adj_na"),
            ("願い","điều ước","N","願いがある。","noun"),
            ("白い","trắng","Aい","白い箱を買う。","adj_i"),
            ("再〜","lại","Tiền tố","再開した。","prefix"),
            ("〜性","tính chất","Hậu tố","安全性を調べた。","suffix"),
        ]
        for word,meaning,tag,example,expected in cases:
            with self.subTest(example=example):
                result=analyze((0,1,word,"",meaning,example,"Minh họa thử nghiệm",tag),1,1)
                self.assertEqual(result["resolvedPartOfSpeech"],expected)
                self.assertNotIn("example",result)

if __name__=="__main__":
    unittest.main()
