"""Rebuild the topic index using the parent booklet's reviewed categorization."""

import json
from pathlib import Path
import sys

PROJECT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT.parent))
from kardex_pdf import MODULES, SOURCE, classify, fitz, read_questions


def main():
    topics = {
        key: {'id': key, 'title': title, 'color': color, 'cue': cue, 'questions': []}
        for _, color, chapters in MODULES
        for key, title, cue in chapters
    }
    with fitz.open(SOURCE) as source:
        for question in read_questions(source):
            key, _ = classify(question)
            topics[key]['questions'].append([question.test, question.number])
    assert sum(len(topic['questions']) for topic in topics.values()) == 600
    (PROJECT / 'data/topics.json').write_text(
        json.dumps(list(topics.values()), ensure_ascii=False, separators=(',', ':')) + '\n',
        encoding='utf-8',
    )


if __name__ == '__main__':
    main()
