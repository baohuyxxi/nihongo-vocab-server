"""Run from repository root with PyMuPDF. Coordinates are in PDF points."""
import argparse
import json
import re
import hashlib
from pathlib import Path
import pymupdf

def lines(page):
    return [(round(l['bbox'][0]),round(l['bbox'][1]),t)
            for b in page.get_text('dict',flags=0)['blocks'] for l in b['lines']
            if (t:=''.join(s['text'] for s in l['spans']).strip())]

def extract(path,pages,pages_raw):
    cover=pages[0]
    c,l,n,w=map(int,re.search(r'Chương (\d+)\.(\d+) · (\d+) chữ Hán · (\d+) từ',str(cover)).groups())
    components=[t[1:].strip() for x,y,t in cover if x in (73,74) and y>400]
    summary=[(y,t) for x,y,t in cover if x in (134,150) and y>390 and len(t)==1]
    groups=[]
    differences=[]
    chars=[]
    for page,rows in enumerate(pages[1:-1],2):
        def cell(a,b,u,v,sep=' '):
            return sep.join(t for y,x,t in sorted((y,x,t) for x,y,t in rows if a<=x<b and u<=y<v))
        for i,(x,y,t) in enumerate(rows):
            if t.startswith('Nhóm '):
                members=t.split(maxsplit=2)[2].replace(' · ','')
                desc=rows[i+1][2]
            elif x==104 and '・' in t:
                head,desc=t.split(maxsplit=1)
                if c==3:
                    desc+=cell(105,545,y-1,y+10)
                members=head[1:].replace('・','')
            else:
                continue
            groups.append(dict(number=len(groups)+1,component=components[len(groups)],description=desc,members=members,kanji=[]))
        for x,y,t in rows:
            if x!=175: continue
            char=t[0]
            sy,sc=summary[len(chars)]
            assert sc==char,(sc,char)
            chars.append(char)
            g=next(a for a in groups if char in a['members'])
            def column(a,b,sep=''):
                return sep.join(s for xx,yy,s in cover if a<=xx<b and abs(yy-sy-6)<13)
            bounds=(170,238,330,415,540) if c==1 else (180,260,365,454,545)
            ref=[column(a,b,' ' if j==1 else '') for j,(a,b) in enumerate(zip(bounds,bounds[1:]))]
            labels=[yy for xx,yy,s in rows if xx==179 and y<yy<y+86 and s in ('Nghĩa','Âm On','Âm Kun')]
            hv=''.join(s for xx,yy,s in sorted(rows) if 175<=xx<300 and y<=yy<y+17)[1:].strip()
            # Some fonts put accented letters in a separate PDF run.
            if c in (2,3):
                glyphs=[(ch['bbox'][0],ch['c']) for b in pages_raw[page-1]['blocks']
                        for ln in b['lines'] if y<=round(ln['bbox'][1])<y+17
                        for span in ln['spans'] for ch in span['chars'] if ch['bbox'][0]>190 and not ch['c'].isspace()]
                hv=''.join(v for _,v in sorted(glyphs))
            detail=[hv]+[cell(240,540,z-8,z+10) for z in labels]
            if ref!=detail:
                differences.append([char,ref,detail])
            mnemonic=' '.join(s for a,z,s in rows if a>=175 and y+88<=z<y+123).removeprefix('Mẹo nhớ').strip()
            strokes=int(cell(95,110,y+96,y+112).split()[0])
            vocab=[]
            start=next(yy for xx,yy,s in rows if s=='Từ vựng với '+char)
            for xx,yy,s in rows:
                if s!='Dịch ví dụ:' or not start<yy<next((z for a,z,b in rows if a==175 and z>y),790): continue
                def field(a,b,sep=''):
                    return cell(a,b,yy-44,yy-10,sep)
                vocab.append(dict(word=field(58,130),hanViet=field(130,205,' '),hiragana=field(205,295),
                    meaning=field(295,390,' '),examples=[dict(jp=field(390,540),vi=cell(130,540,yy-9,yy+13))]))
            def sounds(s):
                return [] if s=='—' else s.split('・')
            g['kanji'].append(dict(character=char,order=len(g['kanji'])+1,page=page,hanViet=[ref[0]],
                meanings=[detail[1]],onyomi=sounds(detail[2]),kunyomi=sounds(detail[3]),strokes=strokes,mnemonic=mnemonic,vocabulary=vocab))
    words=[v for g in groups for k in g['kanji'] for v in k['vocabulary']]
    print(path,len(groups),len(chars),len(words),differences)
    print(' '.join(v['word'] for v in words))
    assert n==len(set(chars)) and len(words)==w
    for g in groups:
        assert g.pop('members')==''.join(k['character'] for k in g['kanji'])
    return dict(curriculum='yasashi-n3-kanji',chapter=c,lesson=l,pages=len(pages),source=path.name,
                sha256=hashlib.sha256(path.read_bytes()).hexdigest(),differences=differences,groups=groups)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--chapter',type=int,choices=range(1,10))
    chapter=parser.parse_args().chapter
    paths=sorted(Path('docs/textbooks').glob(f'N3 Chuong {chapter or "[1-9]"}.[1-9].pdf'))
    if not paths:
        parser.error("No matching PDFs")
    sources=[(p,[lines(page) for page in pymupdf.open(p)], [page.get_text('rawdict',flags=0) for page in pymupdf.open(p)]) for p in paths]
    lessons=[extract(*source) for source in sources]
    root=Path('data/imports/yasashi-kanji')
    root.mkdir(exist_ok=True)
    for lesson in lessons:
        name='yasashi_n3_kanji_chapter_{chapter}_lesson_{lesson}.json'.format(**lesson)
        (root/name).write_text(json.dumps(lesson,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
