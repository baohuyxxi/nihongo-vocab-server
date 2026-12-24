# Bàn giao Grammar V2 · 24/12/2026

**Đã import và kiểm tra lại trên nihongo_vocab.** Không deploy, không thay đổi frontend, không commit. Bắt đầu tại [API Contract](GRAMMAR_API_CONTRACT.md) và [ví dụ GET](GRAMMAR_API_EXAMPLES.json). Frontend có thể dùng /stats, /curricula và /suggest trước, sau đó /items/:key và /comparisons/:key. Xem [kiến trúc](GRAMMAR_V2_ARCHITECTURE.md), [hướng dẫn biên tập](GRAMMAR_DATA_GUIDE.md), [search](GRAMMAR_SEARCH_ENGINE.md), [checkpoint](GRAMMAR_V2_PROGRESS.md).

## Cơ sở dữ liệu

- Cùng DB như V1. Backup **backups/grammar/grammars-1798070054512.ejson** chứa 176 document và 5 index (_id_, key_1, lesson_1, lesson_1_order_1, level_1). Đã đọc lại EJSON canonical, kiểm tra round trip và chuyển từng bản ghi thành BSON. Không phục hồi thử lên DB khác. Giữ backup ngoài Git và cần lưu bản an toàn độc lập khỏi máy làm việc.
- Validation và dry run trước khi ghi báo 338 thay đổi, không cảnh báo. Đã tạo index rồi dùng transaction ghi 161 grammar, 2 sách, 164 vị trí và 11 nhóm so sánh. Một record metadata phiên bản riêng. 161 ví dụ có jp, vi và hiragana, một ví dụ minh họa segments. JLPT N5 84, N4 77, N3–N1 chưa có dữ liệu. Nhãn gợi ý theo khối sách, chưa có chuyên gia đánh giá từng mục.
- Tất cả 50 node có ít nhất một entry. 0 trùng stable key hoặc vị trí. 0 lỗi tham chiếu. Audit độc lập xác nhận hash phiên bản **bf6a18b337239d09e5d927d15f69ee6605039cce3dc059ae1eba7c67b8b70bcc**, khớp JSON và replay dry run cần 0 thay đổi. So khớp các index bằng key pattern và unique sau import. Tên thực tế dưới đây.

```text
grammar_v2 [ '_id_', 'key_1', 'jlpt_1_key_1', 'categories_1', 'groupKey_1' ]
grammar_v2_books [ '_id_', 'key_1' ]
grammar_v2_entries [
  '_id_',
  'book_1_node_1_order_1',
  'book_1_node_1_grammar_1',
  'grammar_1'
]
grammar_v2_comparisons [ '_id_', 'key_1' ]
grammar_v2_versions [ '_id_', 'key_1' ]
```

Không chép V1 sang V2. Giữ nguyên model Grammar, controller, service hiện hữu nếu có và các route V1 vì chưa xác nhận frontend có thể ngừng dùng. Quyền ghi của V1 vẫn là rủi ro đã nêu trong báo cáo cũ. Không có thao tác ghi vào các module ngoài V2.

## Phạm vi mã

- src/models/GrammarV2.js gồm GrammarV2, GrammarCurriculum, GrammarCurriculumEntry, GrammarComparison, GrammarRevision.
- src/services/grammarStore.js quản lý validation, merge, đọc và publish. src/services/grammarSearch.js chuẩn hóa và chấm điểm.
- src/routes/grammarV2.routes.js triển khai 11 GET (/version, /stats, /index, /curricula, /curricula/:key, /items, /items/:key, /search, /suggest, /comparisons, /comparisons/:key) và 2 POST (/admin/validate, /admin/upsert). src/routes/index.js gắn trước V1. Không thêm đường xóa dữ liệu.
- src/scripts/grammarV2.js hỗ trợ validate, dry run, backup, apply và audit. .gitignore loại backup. data/grammar gồm items.json, books.json, entries.json, comparisons.json. Không thêm dependency.
- tests/grammarV2.test.js, tests/fixtures/grammar-search.txt và bộ tài liệu liên kết ở đầu báo cáo.

## Kiểm thử

- Node --test tests/*.test.js với các cờ DB thử nghiệm tắt, **37 đạt, 0 lỗi, 6 bỏ qua** trong 43. Test Grammar bao gồm mount thực trong Express, route V1, 400/413, quyền admin, validation, version, ETag, lọc, so sánh, dry run và publish. Đã sửa lỗi key thiếu dẫn tới 500 trước validator. Test ETag dùng fetch force-cache để tránh tự gửi no-cache. Đã sửa kỳ vọng số mục thời gian bài 46 theo dữ liệu thật.
- Test import chạy hai lượt với adapter mô phỏng riêng. Lần hai không có thao tác ghi. Có test đảo vị trí và chống ghi với version cũ. Không chạy ghi thử nghiệm trên DB thật. 11 GET trên router Express localhost với dữ liệu MongoDB thật trả 200, thử key thiếu trả 404. Không gọi endpoint ghi để tạo dữ liệu test.
- 43 query kiểm thử, top 1 là 29/29 trên ca đơn, top 5 recall 69/69 mục mong đợi, 4 ca âm. p95 lần chạy suite cuối ~0,56 ms, đo riêng scoring trong RAM. Chưa kiểm định trên dữ liệu ngoài tập thử. Đã cải thiện hai lỗi nhập nakereba và ưu tiên các mục tôn kính khi tìm không dấu.
- Hai test Python hiện hữu đạt với PYTHONPATH=node_modules/.cache/yasashi-pos. Lần đầu thiếu sudachipy trong runtime mặc định, đã dùng bản có sẵn.
- Đã chạy các test offline hiện hữu gồm Vocabulary, Flashcard, Quiz, Typing và Kanji Review. Sáu nhóm opt-in cần hạ tầng riêng chưa chạy gồm import Yasashi, Kaiwa integration, Vocabulary HTTP với Mongo, migration, preflight và phục hồi Kanji. Chưa xác minh đầy đủ Exam, Kaiwa hay Vercel production. vercel.json và cấu hình DB không thay đổi.

## Độ phủ bài học

Nguồn tham khảo PDF FPT trong docs/textbooks, số trang vật lý. Xem mục 6 báo cáo phân tích để đối chiếu các mục phụ, trang bìa và phần dẫn nhập kính ngữ trang 160. Số lượng đếm vị trí, gồm ôn lại. Dữ liệu biên soạn mới, không phải bản sao toàn bộ giáo trình. Không dùng số lượng vị trí để tuyên bố đã bao phủ mọi cách dùng.

|Bài|Trang|Số mục|Cấu trúc theo thứ tự|
|---:|---:|---:|---|
|1|2-4|5|Nは · Nです · Nも · Sか · Nではありません|
|2|5-7|4|これ・それ・あれ · NのN · この・その・あの＋N · Nですか、Nですか|
|3|8-11|3|ここ・そこ・あそこ · Nはいくらですか · NのN|
|4|12-15|4|Thời điểm に V · NからNまで · Vます · 今～時です|
|5|16-19|4|Nへ行く · NでV · 人とV · いつ|
|6|20-22|4|NをV · NでV · Vませんか · Vましょう|
|7|23-25|4|人にNをあげる · 人にNをもらう · NでV · もうVました|
|8|26-30|3|Aい＋N · Aな＋N · あまり～ない|
|9|31-32|3|Nが好きです · Sから · どうして|
|10|33-35|3|Nが · 場所にNがある／いる · NやN|
|11|37-38|3|Nを数量V · Nだけ · Nに～回|
|12|39-40|3|Nより · Nで一番 · NとNとどちらが|
|13|41-43|4|Nがほしい · Vます bỏ ます＋たい · Vます bỏ ます＋に行く · 何か・どこか|
|14|44-46|4|Vて · Vてください · Vている · Vましょうか|
|15|47-48|3|Vてもいい · Vてはいけない · Vている|
|16|49-51|3|Vてから · Aくて／Aで · NはNがA|
|17|52-54|5|Vない · Vなければなりません · Vなくてもいい · Vないでください · Nまでに|
|18|55-58|4|V辞書形 · Vることができる · Vる前に · 趣味はVることです|
|19|59-60|4|Vた · Vたことがある · VたりVたりする · Aくなる／Nになる|
|20|61-64|1|普通形|
|21|66-68|3|普通形と思う · Sと言う · ～でしょう？|
|22|69-70|1|V普通形＋N|
|23|71-73|3|Vる／Vたとき · Vると · 場所をV|
|24|74-76|4|人がNをくれる · Vてくれる · Vてあげる · Vてもらう|
|25|77-79|3|Vたら · Vたら · Vても|
|26|80-82|3|～んです · Vたらいいですか · Vていただけませんか|
|27|83-86|4|V可能形 · Nが見える · Nしか～ない · Nが聞こえる|
|28|87-89|3|Vます bỏ ます＋ながら · Vている · 普通形し|
|29|90-91|3|Vてしまう · Vてしまう · Vている|
|30|92-94|4|Vてある · Vておく · Vている · Vておく|
|31|96-99|4|V意向形 · Vる／Vないつもりです · V意向形と思っています · Vる予定です|
|32|100-102|3|Vたほうがいい · ～でしょう · ～かもしれない|
|33|103-107|3|V命令形 · Vるな · ～という意味です|
|34|108-110|3|Vたとおりに · Vたあとで · VないでV|
|35|111-113|2|Vば · Nなら|
|36|114-115|3|Vる／Vないように · Vようになる · Vようにする|
|37|116-118|2|V受身形 · 人にNをV受身|
|38|119-122|3|Vるのは · Vるのを忘れる · Vるのが好き|
|39|123-125|3|～ので · Vて／Aくて · Nで|
|40|126-128|4|～かどうか · Vてみる · Từ hỏi＋普通形か · Aい bỏ い＋さ|
|41|130-135|3|Vていただく · Vてくださる · NにNをやる|
|42|136-139|2|Vるために · Vるのに|
|43|140-142|2|～そうです · Vて来る|
|44|143-145|5|Vます bỏ ます＋すぎる · Vます bỏ ます＋やすい · Vます bỏ ます＋にくい · Aくする／Aにする · Nにする|
|45|146-148|2|～場合は · ～のに|
|46|149-152|5|Vるところです · Vているところです · Vたところです · Vたばかりです · ～はずです|
|47|153-155|3|～そうです · ～ようです · Nがする|
|48|156-159|3|V使役形 · Vさせてください · V使役形|
|49|161-167|4|お＋Vます bỏ ます＋になる · いらっしゃる · Vれる／られる · お＋Vます bỏ ます＋ください|
|50|168-170|3|お＋Vます bỏ ます＋する · Nでございます · 参ります|

## Số mẫu theo category

Một nghĩa có thể có nhiều nhãn. Số lấy từ audit MongoDB.

```text
'chia thể': 15,
    'lời khuyên': 2,
    'thời gian': 14,
    'cho nhận': 9,
    'cho phép': 4,
    'hoàn tất': 2,
    'bổ nghĩa': 2,
    'khả năng': 5,
    'so sánh': 3,
    'tình huống': 1,
    'sai khiến': 1,
    'nguyên nhân': 6,
    'liên kết': 1,
    'thay đổi': 3,
    'câu hỏi': 5,
    'lựa chọn': 1,
    'trợ từ': 14,
    'thể điều kiện': 4,
    'xác nhận': 1,
    'lịch sự': 2,
    'số lượng': 1,
    'giới hạn': 2,
    'phỏng đoán': 5,
    'địa điểm': 3,
    'mức độ': 4,
    'yêu cầu': 3,
    'kinh nghiệm': 1,
    'giải thích': 2,
    'cấm': 2,
    'danh từ hóa': 4,
    'sở thích': 2,
    'kính ngữ': 7,
    'mong muốn': 2,
    'khiêm nhường ngữ': 3,
    'chỉ định': 3,
    'dự định': 3,
    'lời mời': 2,
    'trạng thái': 3,
    'bắt buộc': 1,
    'đồng thời': 1,
    'phủ định': 1,
    'mục đích': 4,
    'nghịch ý': 1,
    'đề nghị': 1,
    'bị động': 2,
    'di chuyển': 1,
    'truyền đạt': 1,
    'cảm giác': 1,
    'tiếc nuối': 1,
    'truyền đạt thông tin': 1,
    'liệt kê': 2,
    'thói quen': 2,
    'tiếp diễn': 2,
    'nhượng bộ': 1,
    'chuẩn bị': 1,
    'ý kiến': 1,
    'cách thức': 2,
    'trải nghiệm': 1
```

## Cần tiếp tục

1. Duyệt tiếng Nhật và các sắc thái lịch sự, cách đọc số và lượng từ, kiểm tra biên tập JLPT. Mở rộng các bảng ở 4, 8, 11, 12, 20, 35, 49–50. Bổ sung ví dụ đối lập cho bị động, sai khiến và các dạng đồng hình. Chưa có らしい độc lập, không đưa vào so sánh khi chưa biên soạn. Không có bộ chia động từ tự động.
2. Bổ sung các tiểu mục như biến thể cho nhận, phó từ, chỉ đường, dạng hội thoại và ngoại lệ ngoài bộ đã chọn. Mở rộng bộ câu đánh giá độc lập và luật từ vựng cho những dạng bất quy tắc. Cần kiểm tra trực quan bảng gốc trước khi tái tạo furigana hàng loạt.
3. Trước triển khai thật, chạy lại các integration test opt-in trên replica tách biệt, thử restore backup, đo cold start và xác thực quyền admin ở hạ tầng. Chưa triển khai Review hoặc tiến độ phía server. Không có định danh người học dùng chung đáng tin cậy.
