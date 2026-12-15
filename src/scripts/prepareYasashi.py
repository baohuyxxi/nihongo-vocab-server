"""Check source layout without exporting. Only export with confirmed usage rights."""
import argparse
import json
import subprocess
from collections import Counter
from pathlib import Path
from classifyYasashiPos import extract, OUT, ROOT

def prepare(destination=None, verify=False):
    metadata = json.loads((OUT/'classification.json').read_text(encoding='utf8'))
    keys = {(x['source'],x['chapter'],x['lesson'],x['order']):x for x in metadata}
    if len(keys)!=2033 or len(keys)!=len(metadata):
        raise ValueError('Missing or duplicate metadata')
    sections = Counter()
    pending = []
    for chapter,lesson,row,section,hv in extract(include_layout=True):
        page,order,word,reading,meaning,jp,vi,tag = row
        key = ('yasashi',chapter,lesson,order)
        meta = keys.pop(key)
        if (meta['pdfPage'],meta['originalPartOfSpeech']) != (page,tag) or meta['needsReview']:
            raise ValueError(f'Check source or POS for {key}')
        if not all([section,word,meaning,jp,vi]):
            raise ValueError(f'Missing content at {key}')
        sections[section]+=1
        if destination:
            pending.append(dict(source='yasashi',chapter=chapter,lesson=lesson,order=order,
                pdfPage=page,originalPartOfSpeech=tag,word=word,reading=reading,section=section,
                hanViet=hv,meaning=meaning,example=dict(jp=jp,vi=vi)))
    if keys:
        raise ValueError('Missing source rows')
    print('Validated source positions:',sum(sections.values()),sections)
    if destination:
        subprocess.run(['node',str(ROOT/'src/scripts/yasashiVocabulary.js'),
                        '--verify-source' if verify else '--convert-authorized',str(destination)],
                       input=json.dumps(pending,ensure_ascii=False).encode('utf8'),check=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument('--verify', type=Path, help='Compare every lesson with the original PDF, read-only.')
    mode.add_argument('--authorized-output',type=Path,
                        help='Only after confirming rights. Use an empty destination or a new directory.')
    args=parser.parse_args()
    prepare(args.verify or args.authorized_output, verify=args.verify is not None)
