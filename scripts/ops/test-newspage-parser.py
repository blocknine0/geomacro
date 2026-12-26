import ast
import unittest
from pathlib import Path
from typing import Any
from urllib.parse import urljoin

WORKER_PATH = Path(__file__).resolve().parents[2] / "workers" / "telegram-flash" / "worker.py"
tree = ast.parse(WORKER_PATH.read_text(encoding="utf-8"), filename=str(WORKER_PATH))
node = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == "NewsPageParser")
ns: dict[str, Any] = {"Any": Any, "urljoin": urljoin}
exec(compile(ast.Module(body=[node], type_ignores=[]), str(WORKER_PATH), "exec"), ns)
NewsPageParser = ns["NewsPageParser"]


class NewsPageParserTests(unittest.TestCase):
    def test_does_not_double_unescape_entities_into_broken_tags(self):
        html = b"""
        <html><body>
          <a href="/press/r261224a.htm">BIS report &lt;Q4&gt; &amp; liquidity review</a>
          <a href="/press/r261224b.htm">Read article</a>
        </body></html>
        """
        entries = NewsPageParser("/press/", "https://www.bis.org/").feed(html)
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["link"], "https://www.bis.org/press/r261224a.htm")
        self.assertEqual(entries[0]["title"], "BIS report <Q4> & liquidity review")


if __name__ == "__main__":
    unittest.main()
