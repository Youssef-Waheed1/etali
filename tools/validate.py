#!/usr/bin/env python3
"""التحقق من هيكل المحتوى: 6-8 مشاهد/عبارات، 12 كارت، 8 أسئلة."""
import json, glob, os, sys

errors = []
for lesson_path in glob.glob('content/trades/*/lessons/*/lesson.json'):
    with open(lesson_path, encoding='utf-8') as f:
        L = json.load(f)
    n = len(L.get('phrases', []))
    if not (6 <= n <= 8):
        errors.append(f"{lesson_path}: phrases={n} (يجب 6-8)")
    if len(L.get('cards', [])) != 12:
        errors.append(f"{lesson_path}: cards={len(L.get('cards', []))} (يجب 12)")
    if len(L.get('quiz', [])) != 8:
        errors.append(f"{lesson_path}: quiz={len(L.get('quiz', []))} (يجب 8)")
    if L.get('reviewed_by') is not None:
        if not L.get('reviewed_at'):
            errors.append(f"{lesson_path}: reviewed_by موجود بدون reviewed_at")
    for p in L.get('phrases', []):
        if not (0 <= p.get('start_sec', 0)):
            errors.append(f"{lesson_path}: start_sec سالب في {p['id']}")
    for q in L.get('quiz', []):
        if q['answer'] < 0 or q['answer'] >= len(q['options']):
            errors.append(f"{lesson_path}: إجابة خارج النطاق في {q['id']}")

if errors:
    print('\n'.join(errors))
    sys.exit(1)
print('validate: OK')
