"""Offline POS audit. Only position keys, decisions and diagnostics leave memory."""
from collections import Counter
from pathlib import Path
import hashlib
import json
import pdfplumber
import re,unicodedata as u
from sudachipy import dictionary
dic=dictionary.Dictionary()
tok=dic.tokenizer()
def norm(s):
 return re.sub(r'\s','',u.normalize('NFKC',s)).replace('⻁','虎').translate(str.maketrans('⻑⻘⻄⻝⺟⺠⻩⻯⻤⻨⻭⻫⻔⻜⻥','長青西食母民黄竜鬼麦歯斉門飛魚'))
def tokens(s):return list(tok.tokenize(norm(s)))
def kat(s):return ''.join(chr(ord(c)+96) if 'ぁ'<=c<='ゖ' else c for c in norm(s))
def tail(w,e):
 w=norm(w).strip('〜');e=norm(e)
 return e.split(w,1)[1] if w in e else '?'


PDF_HASH = '53db0634770c777ee80cb3089ebc73ee282e3bc2ad37f593bd5d29e5a05e17c2'
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'data/imports/yasashi/pos'

def extract(*, include_layout=False):
    section = None
    pdf = next((ROOT / 'docs/textbooks').glob('*N3.pdf'))
    if hashlib.sha256(pdf.read_bytes()).hexdigest() != PDF_HASH:
        raise ValueError('Edition changed. Recheck the coordinates and editorial decisions.')
    chapter = lesson = expected = order = 0
    with pdfplumber.open(pdf) as book:
        for page in book.pages[2:209]:
            n = page.page_number
            text = ''.join(c['text'] for c in page.chars)
            if 'STT' not in text:
                page.close()
                continue
            header = re.search(r'Chương (\d) · Bài (\d) (\d+) từ vựng', text)
            if header:
                if order != expected:
                    raise ValueError(f'Unexpected end of lesson before page {n}')
                chapter, lesson, expected = map(int, header.groups())
                order = 0
                section = None
            chars = [(round(c['x0'],1),round(c['size'],1),c['text'],c['non_stroking_color'][0],c['fontname']) for c in page.chars]
            indices = [i for i,(x,z,t,_,_) in enumerate(chars)
                       if 58<x<78 and z==8.4 and t.isdigit() and not chars[i-1][2].isdigit()]
            def heading_between(start, end):
                return ''.join(t for x,z,t,c,f in chars[start:end]
                               if z==10.1 and .8<c<.95 and 'Bold' in f).strip()

            previous = 0
            for start,end in zip(indices,indices[1:]+[len(chars)]):
                if include_layout:
                    # A heading may precede the first row or follow the preceding translation.
                    section = heading_between(previous, start) or section
                    if not section:
                        raise ValueError(f'Missing section at {n}/{order+1}')
                    previous = start
                row = chars[start:end]
                def select(predicate):
                    return ''.join(t for x,z,t,c,f in row if predicate(x,z,c,f)).strip()
                order += 1
                number = int(select(lambda x,z,c,f: 58<x<78 and z==8.4))
                if order != number or sum(x==305 and t=='例' for x,z,t,c,f in row)!=1:
                    raise ValueError(f'Invalid row on page {n}, position {order}')
                fields = (
                    n,order,select(lambda x,z,c,f:85<x<200 and z in (15.1,12)),
                    select(lambda x,z,c,f:85<x<200 and z==7.9),
                    select(lambda x,z,c,f:x>300 and z==10.6),
                    select(lambda x,z,c,f:x>=300 and z==10.1 and c==0),
                    select(lambda x,z,c,f:x>=300 and 'Italic' in f),
                    select(lambda x,z,c,f:200<x<300 and z==8.4 and c<.5))
                if include_layout:
                    hv = select(lambda x,z,c,f:200<x<300 and z==8.4 and c>.8)
                    yield chapter, lesson, fields, section, hv
                else:
                    yield chapter, lesson, fields
            if include_layout:
                # Sometimes a heading is the last line before a page break.
                section = heading_between(previous, len(chars)) or section
            page.close()
    if order != expected:
        raise ValueError('Invalid last lesson')

def vietnamese_signals(meaning, translation):
    gloss = meaning.casefold()
    words = set(re.findall(r'\w+', translation.casefold()))
    return {
        'glossOverlap': any(len(w)>2 and w in words for w in re.findall(r'\w+',gloss)),
        'quantityGloss': bool(re.search(r'phần trăm|giây|lít|gấp ~ lần', gloss)),
        'degreeGloss': bool(re.search(r'^(rất|khá|hơi |chỉ |đủ,|khoảng,|thật sự)', gloss)),
    }

# Keyed by (physical PDF page, printed entry number). No textbook sentences.
DIRECT = {'N':'noun','PT':'adverb','Aな':'adj_na','Aい':'adj_i','Tiền tố':'prefix',
          'Hậu tố':'suffix','Liên từ':'conjunction'}
OPTIONS = DIRECT
GROUPS = {'五段':'verb_g_1','上一段':'verb_g_2','下一段':'verb_g_2',
          'サ行変格':'verb_g_3','カ行変格':'verb_g_3'}

def group(token):
    return GROUPS.get(token.part_of_speech()[4].split('-')[0])

# Editorial decisions after comparing the gloss, printed form and local syntax.
# Known adnominals intentionally have no equivalent in the schema.
CASES = {
    (12,3): ('suffix','noun','Dấu lượn sóng chỉ vị trí ghép sau. Trong ví dụ thành tố cuối chỉ loại vé.'),
    (26,83): ('prefix','adverb','Chỉ mức xấp xỉ ngay trước số phút, từ điển phân tích là tiếp đầu ngữ.'),
    (41,71): ('counter','suffix','Đứng sau số để đếm bội số, không phải lần thực hiện hành động.'),
    (97,5): ('pronoun','noun','Chủ đề câu chỉ người thứ ba theo nghĩa cô ấy, không phải quan hệ tình cảm.'),
    (120,11): ('counter','noun','Đơn vị giây trực tiếp sau số đếm thời lượng.'),
    (170,31): ('counter','noun','Đơn vị dung tích đi sau số chỉ lượng nước.'),
    (197,46): ('counter','noun','Đơn vị phần trăm sau số chỉ xác suất.'),
    (126,81): (None,'','Liên thể từ giới hạn mức độ trực tiếp trước danh từ. Enum không có 連体詞 nên bỏ partOfSpeech.'),
    (208,74): (None,'','Liên thể từ chỉ toàn thể trực tiếp trước danh từ, không cần な. Enum không có 連体詞 nên bỏ partOfSpeech.'),
    (52,3): ('noun','','Nghĩa tiền giấy. Ví dụ dùng thành tố trong tên mệnh giá, thiếu tiền tố lịch sự của mục từ.'),
    (36,10): ('noun','','Tên quan hệ họ hàng, ví dụ viết bằng kana trùng cách đọc.'),
    (117,68): ('noun','adverb','Mục từ là danh từ. Cả cụm sau khi có に mới bổ nghĩa cho động tác đọc.'),
    (76,16): ('noun','adverb','Danh từ thời gian biểu thị khoảng một năm dùng như trạng ngữ.'),
    (198,54): ('suffix','counter','Đầu câu là thành tố ghép sau danh từ để chỉ ngày cụ thể, phù hợp với nhãn hậu tố. Cách đếm ngày xuất hiện ở vị trí sau.'),
    (198,53): ('suffix','counter','Gắn sau danh từ chỉ vai trò để chỉ người đảm nhiệm, không đứng sau số đếm.'),
    (23,44): ('adj_na','noun','Dạng gốc chỉ tình trạng bất tiện hoặc thiếu thốn, dùng được với な. Câu phủ định với する không biến mục từ trần thành động từ.'),
    (108,60): ('adverb','adj_na','Từ tượng thái chỉ độ mượt. Dạng gốc được từ điển ghi là phó từ, だ diễn tả trạng thái trong câu.'),
    (109,62): ('adverb','adj_na','Từ tượng thái chỉ độ sáng bóng, được từ điển ghi là phó từ. にした biểu thị kết quả trong câu.'),
    (200,78): ('adj_na','adverb','Từ chỉ trạng thái tách biệt, thuộc 形状詞 và có cách dùng với な. Cách nối の trong câu không bắt buộc chọn danh từ.'),
    (5,32): ('noun','adj_na','Chỉ mức nhiệt cao nhất trong năm, không phải lời đánh giá tuyệt vời.'),
    (145,26): ('noun','adj_na','Vị ngữ danh từ nêu kết quả bị loại trong ngữ cảnh thể thao.'),
    (179,26): ('noun','adj_na','Chỉ điều bí mật của hai người, nhận định ngữ sở hữu với の.'),
    (189,53): ('noun','adj_na','Biểu thị phương tiện đọc qua で, không phải tính chất bổ nghĩa cho tên sách.'),
    (34,76): ('noun','','Là thành tố danh từ trong tên tình trạng thiếu hụt, で chỉ nguyên nhân.'),
    (83,9): ('adverb','','Nêu thông lệ về giờ xuất phát. は thêm sắc thái đối chiếu.'),
    (108,50): ('noun','adverb','Danh từ thời gian làm chủ đề với は, nghĩa thường ngày.'),
    (208,72): ('noun','adverb','Chỉ các địa điểm cụ thể, có định ngữ sở hữu và trợ từ vị trí に.'),
    (200,76): ('noun','adverb','Danh từ chỉ thời lượng một đêm, có thể đứng làm trạng ngữ mà không đổi loại từ.'),
    (73,71): ('adverb','adj_na','Bổ nghĩa mức độ đầy đủ cho vị ngữ tồn tại. Nghĩa và cách đọc loại trừ cách hiểu mười phút.'),
    (38,31): ('adj_na','adverb','Dạng liên dụng に diễn tả tính chất thật thà trong cách nói, không phải lời dẫn thú thật.'),
    (77,34): ('adverb','adj_na','Bổ nghĩa trực tiếp mức độ bất ngờ của tính chất theo sau.'),
    (105,21): ('noun','adj_na','Danh từ chỉ sự may mắn, cũng có thể dùng với な. Cụm にも bình luận về hoàn cảnh của sự việc.'),
    (88,65): ('adverb','','Bổ nghĩa hoàn cảnh tình cờ cho hành động gặp.'),
    (88,66): ('adverb','noun','Phân phối nhận định cho từng người trong câu, không đứng ở vị trí tân ngữ.'),
    (168,1): ('noun','adverb','Dạng gốc chỉ toàn bộ sự vật, có thể nhận を. Ví dụ cho phép cách hiểu tân ngữ lược trợ từ hoặc phó từ.'),
    (10,87): ('adverb','adj_na','Bổ nghĩa thời điểm sát hạn cho hành động nộp.'),
    (131,39): ('adj_na','noun','Dạng に chỉ trạng thái ngược khi xem bản đồ.'),
    (116,51): ('adj_na','','Vị ngữ đánh giá việc làm đáng khâm phục, không diễn tả hành động khâm phục bằng する.'),
    (95,73): ('conjunction','adverb','Nối hai cách diễn đạt tương đương nhằm giải thích lại quan hệ họ hàng.'),
    (180,44): ('adj_na','','Vị ngữ nghi vấn đánh giá độ xác thực của thông tin.'),
    (180,45): ('adverb','','Diễn tả mức độ chắc chắn của người nói về điều nhớ lại.'),
    (40,50): ('verb_g_1','suffix','Động từ sau trong tổ hợp làm lại. Thành tố cuối chia 五段 hàng サ ngay cả khi máy tách cả từ ghép.'),
    (94,53): ('verb_g_1','','Ngữ cảnh toát mồ hôi dùng dạng quá khứ いた của 五段 hàng カ. Phân tích phó từ khi đứng riêng không phù hợp.'),
    (8,71): ('verb_g_1','','Câu dùng thể khả năng. Mục từ gốc là 五段 hàng ラ, không lấy nhóm của dạng khả năng.'),
    (146,47): ('verb_g_2','','Mục từ độc lập thuộc 下一段. Không phân loại theo cách tách thành gốc khác và trợ động từ sai khiến.'),
    (173,73): ('verb_g_2','','Từ ghép mang nghĩa làm kịp hạn, chia 下一段 theo thành tố cuối.'),
}
for key in [(8,63),(47,42),(147,55)]:
    CASES[key] = ('verb_g_2','','Dạng từ điển in trong sách kết thúc bằng じる thuộc 上一段. Không thay bằng biến thể ずる dù dạng chia có thể trùng.')
for key in [(39,45),(39,46),(63,41),(63,43),(72,54),(206,53)]:
    CASES[key] = ('verb_g_3' if key in [(63,41),(72,54)] else 'verb_g_2' if key==(206,53) else 'verb_g_1',
                  'expression','Cụm cố định có vị ngữ biến hình. Giữ nhóm của động từ trung tâm theo nhãn V, có thể tra như biểu hiện cố định.')

def verb_analysis(word, reading, sentence):
    head = tokens(word)[-1]
    label = group(head)
    tag = head.part_of_speech()[4]
    matches = [t for t in sentence if t.dictionary_form()==head.dictionary_form() or t.normalized_form()==head.normalized_form()]
    ok = bool(label and any(group(t)==label for t in matches))
    read = ''.join(t.reading_form() for t in tokens(word)).strip('〜')
    same = not reading or read in kat(reading).strip('〜').split('・')
    return label, tag, ok, same

def sahen_context(tag, tail_text):
    return 'Nする' in tag and bool(re.match('する|すれ|し[たなてまよに、。す]|され|させ|いたし|でき', tail_text))

def choose_multi(tag, z):
    if sahen_context(tag, z):
        if 'PT' in tag.split('/'):
            return 'adverb','Dạng gốc làm phó từ chỉ trạng thái hoặc cách thức. する chỉ xuất hiện trong ví dụ.',True
        if z.startswith('でき'):
            return 'noun','Danh từ chỉ hoạt động. できる biểu thị khả năng trong ví dụ, không thuộc dạng mục từ.',False
        if z.startswith('いたし'):
            return 'noun','Danh từ chỉ sự chấp thuận. Dạng khiêm nhường của động từ chỉ xuất hiện trong ví dụ.',False
        return 'noun','Mục từ là danh từ có thể kết hợp với する. Chỉ vị ngữ trong ví dụ mang dấu hiệu chia động từ.',False
    if 'N' in tag.split('/') and z.startswith(('を','が','は','の','と')):
        return 'noun',f'Nhận trợ từ {z[0]} trong câu, giữ chức năng danh từ kể cả khi bên sau có động từ.',False
    if 'Aな' in tag and z.startswith('な'):
        return 'adj_na','Dùng な để mô tả danh từ ngay sau.',False
    if 'Aな' in tag and z.startswith(('だ','です','で','に')):
        return 'adj_na','Diễn tả tính chất hoặc trạng thái qua dạng vị ngữ hay liên dụng, không có hành động サ変 trực tiếp.',True
    if 'PT' in tag:
        return 'adverb','Bổ nghĩa trực tiếp cho vị ngữ hoặc toàn mệnh đề, không thêm する vào mục từ.',False
    if 'N' in tag.split('/'):
        if z.startswith(('で','に')):
            return 'noun','Cụm danh từ đi với trợ từ chỉ hoàn cảnh, phương tiện hoặc đích. Không thấy cách chia サ変 trực tiếp.',True
        return 'noun','Dùng như danh từ độc lập hoặc thành tố của danh từ ghép. Không có cách chia サ変 trực tiếp.',True
    return None,'Chưa đủ dấu hiệu cú pháp để chọn một nhãn.',True
DIRECT_REASON = {
    'noun':'Nêu tên sự vật, khái niệm hoặc sự việc trong câu.',
    'adj_i':'Tính chất có dạng biến hình 形容詞, không dựa riêng vào chữ い.',
    'adj_na':'Biểu thị tính chất theo hệ な. Cách dùng liên dụng không tự đổi loại từ.',
    'adverb':'Bổ nghĩa cho vị ngữ, phạm vi hoặc thái độ của người nói.',
    'conjunction':'Liên kết các vế hoặc phương án trong câu.',
    'prefix':'Yếu tố đứng trước gốc từ theo vị trí đánh dấu trong mục.',
    'suffix':'Yếu tố ghép sau gốc từ. Câu không dùng nó như động từ độc lập.',
}
OMIT_POS = {(126,81), (208,74)}
READING_NOTES = {
    (7,53):'Nghĩa tuột nút xác định cách đọc tự động từ được in.',
    (32,56):'Nghĩa đạt được chọn cách đọc える.',
    (55,38):'Cách đọc in cho nghĩa hấp hoặc oi bức vẫn chia 五段.',
    (172,52):'Nghĩa tháo nút chọn cách đọc ほどく.',
}
def analyze(row, chapter, lesson):
    page, order, word, reading, meaning, example, translation, tag = row
    pos = (page, order)
    word, ex = norm(word), norm(example)
    sentence = tokens(ex)
    entry = tokens(word)
    last = entry[-1].part_of_speech()
    suffix = tail(word, ex)
    labels = [OPTIONS[x] for x in tag.split('/') if x in OPTIONS]
    alternatives = []
    review = False
    medium = False
    method = 'direct_checked'
    evidence = {'dictionaryPOS':last[0], 'readingCheck': 'noSeparateReading' if not reading else
                'match' if ''.join(t.reading_form() for t in entry).strip('〜') in kat(reading).strip('〜').split('・') else 'variant',
                'formInExample': word.strip('〜') in ex}
    evidence.update(vietnamese_signals(meaning,translation))
    if not word or not meaning.strip() or not ex or not translation.strip():
        raise ValueError(f'Incomplete source at {pos}')
    if tag=='V':
        resolved, cls, aligned, same = verb_analysis(word, reading, sentence)
        evidence.update(conjugation=cls, lemmaAndGroupMatch=aligned)
        method = 'dictionary_context'
        reason = f'Dạng từ điển thuộc {cls}. Đối chiếu dạng chia trong câu với động từ trung tâm.'
        if not same:
            reason += ' ' + READING_NOTES.get(pos,'Cách đọc máy tách khác dòng in.')
        if not aligned or not same:
            medium=True
            review |= pos not in READING_NOTES and pos not in CASES
    elif '/' in tag:
        method = 'context_selection'
        resolved, reason, medium = choose_multi(tag, suffix)
        if sahen_context(tag, suffix) or pos == (23,44):
            evidence['sahenContext'] = True
    else:
        resolved = DIRECT.get(tag)
        reason = DIRECT_REASON.get(resolved,'Không có enum trùng khớp.')
        if resolved=='noun' and suffix[:1] in ['を','に','は','の','で','が','と']:
            reason += f' Cụm có trợ từ {suffix[0]} theo sau.'
        if resolved=='adj_i' and last[0]!='形容詞':
            reason='Tính từ phủ định đã từ vựng hóa, đuôi ない biến hình như tính từ い.'
        if resolved=='noun' and last[0]=='動詞':
            reason='Dạng liên dụng đã danh từ hóa trong ngữ cảnh, không phải động từ ở dạng từ điển.'
        if resolved=='noun' and last[0]=='代名詞' and 'cô ấy' in meaning.lower():
            resolved='pronoun'
        if resolved=='noun' and '〜' in word and '~' in meaning:
            resolved='suffix' if word.startswith('〜') else 'prefix'
        if resolved=='adverb' and last[0]=='連体詞':
            resolved=None
    if tag=='N' and evidence['quantityGloss'] and re.search(r'[0-9]'+re.escape(word), ex):
        resolved='counter'
    if pos in CASES:
        resolved, extra, reason = CASES[pos]
        alternatives = extra.split()
        method='ai_context_review'
        medium = medium or review or (resolved not in labels and tag!='V')
        if tag=='V' and resolved:
            evidence['conjugation'] = '五段-カ行' if pos==(94,53) else cls
    if resolved=='verb_g_3' and tag!='V':
        raise ValueError(f'Unexpected verb without a verbal headword at {pos}')
    if evidence['readingCheck']=='variant' and tag not in ('Hậu tố','Tiền tố'):
        medium=True
    if pos in {(198,54),(23,44),(108,60),(109,62),(200,78),(105,21),(168,1),(200,76),(76,16),(117,68),(52,3)}:
        medium = True
    if pos in OMIT_POS:
        medium=False
    if review:
        medium=True
    if not resolved and pos not in OMIT_POS:
        review=True
    alternatives=list(dict.fromkeys(x for x in alternatives+labels if x!=resolved))
    result = dict(source='yasashi',chapter=chapter,lesson=lesson,order=order,pdfPage=page,
                  originalPartOfSpeech=tag,resolvedPartOfSpeech=resolved,
                  alternativePartsOfSpeech=alternatives,classificationReason=reason,
                  classificationMethod=method,confidence='low' if review else 'medium' if medium else 'high',
                  needsReview=review,evidence=evidence)
    if review and not resolved:
        result['suggestedPartOfSpeech']=alternatives[0] if alternatives else None
    return result

def write_results(results):
    keys = {(x['chapter'],x['lesson'],x['order']) for x in results}
    if len(keys)!=2033 or len(results)!=2033:
        raise ValueError('Expected 2033 unique positions')
    if not set(CASES).issubset({(x['pdfPage'],x['order']) for x in results}):
        raise ValueError('Missing reviewed entry')
    OUT.mkdir(parents=True,exist_ok=True)
    for name, records in [('classification',results),('review',[x for x in results if x['needsReview']])]:
        (OUT / (name+'.json')).write_text(json.dumps(records, ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    for key in ['resolvedPartOfSpeech','classificationMethod','needsReview','confidence']:
        print(key,Counter(x[key] for x in results))

if __name__=='__main__':
    write_results([analyze(row,ch,ls) for ch,ls,row in extract()])
