# Triển khai backend Vocabulary và Yasashi Sensei N3

## 1. Tổng quan

Ngày 15/12/2026. Đã triển khai trong workspace, chưa triển khai lên máy chủ. Đã đọc [phân tích backend](VOCABULARY_BACKEND_ANALYSIS.md) và hoàn tất [khảo sát MongoDB](VOCABULARY_DATABASE_ANALYSIS.md) trước khi sửa backend. Quyết định mới nhất giữ bộ sinh Kana và hợp đồng Quiz bốn lựa chọn. Không sửa frontend, không xử lý PDF, không nhập sách, không chạy migration ghi hoặc tạo index production.

|Mốc đọc từ database project|Kết quả|
|---|---:|
|Document và tập ID khớp SHA-256 mục 8 báo cáo khảo sát|3.719|
|Dự kiến thêm source cho Minna, không tạo order|2.175|
|Dự kiến thêm source Mimi Kara và sao chép nguyên n3Order|880|
|Tổng document có patch|3.055|
|Chưa xác minh nguồn, không ghi|664|
|unit có topic / có n3Topic|50 / 10|
|Tham chiếu lịch sử / câu hỏi cache / ứng viên database|1.803 / 2.962 / 28.878|
|Xung đột / tham chiếu hỏng|0 / 0|

## 2. Model Vocabulary cuối cùng

src/models/Vocabulary.js nhập SOURCES từ ../services/vocab/scope.js. Khối định danh sau đây trích từ model.

```js
        source: { type: String, enum: SOURCES },
        chapter: { type: Number, min: 1, validate: Number.isSafeInteger },
        order: { type: Number, min: 1, validate: Number.isSafeInteger },
        lesson: { type: Number }, // optional

        topic: { type: String },
        unit: { type: Number },
        n3Topic: { type: String },
        n3Order: { type: Number },
```

SOURCES gồm minna, mimi_kara, yasashi và custom. source tùy chọn, không default. Nội dung từ kanji tới video, enum partOfSpeech và timestamps của schema giữ nguyên. Không tạo model hoặc collection mới. Kiểm tra liên trường nằm trong service và scope.js. Các thao tác ghi thẳng ngoài API cần tuân thủ cùng quy tắc.

## 3. Tệp đã sửa

|Đường dẫn|Nội dung|
|---|---|
|src/models/Vocabulary.js|Ba trường định danh đã duyệt|
|src/routes/vocab.routes.js|Đăng ký GET curriculum, GET thống kê và POST Review|
|src/controllers/vocab.controller.js|Đọc query/body, giữ envelope, trả HTTP 400 khi phạm vi sai|
|src/controllers/lesson.controller.js|Đọc lessonNumber theo model, lọc nguồn và trả thêm định danh cho thống kê từ|
|src/services/vocab/vocab.query.service.js|Truy vấn cũ và mới, thứ tự hiệu lực, thống kê|
|src/services/vocab/vocab.other.service.js|Lọc động từ, từ loại, từ thiếu ảnh và projection kiểm tra|
|src/services/vocab/vocab.crud.service.js|Kiểm tra ghi đơn/lô, hợp nhất patch với định danh hiện có, nhập lặp Yasashi|
|src/services/vocab/review.service.js|Chuẩn hóa configKey, resume, xác định tập ID trước limit|
|src/services/vocab/quiz.service.js và quiz.cache.service.js|Giới hạn pool và xác thực từng ứng viên cache|

## 4. Tệp mới

- src/services/vocab/scope.js quản lý tên nguồn, điều kiện legacy, chuẩn hóa selections và phạm vi Review.
- src/scripts/vocabularyPlan.js lập patch và phép hoàn nguyên thuần dữ liệu.
- src/scripts/auditVocabularyCurriculum.js kiểm tra baseline, ID và liên kết.
- src/scripts/migrateVocabularyCurriculum.js điều phối dry-run, backup, transaction và rollback.
- tests/vocabularyCurriculum.test.js kiểm thử đơn vị và HTTP trên database cục bộ riêng.
- docs/VOCABULARY_DATABASE_ANALYSIS.md và docs/VOCABULARY_BACKEND_IMPLEMENTATION.md là hai báo cáo. Không sửa các thay đổi Kaiwa có sẵn.

## 5. API mới

|Method và URL|Đầu vào|Kết quả 200|
|---|---|---|
|GET /api/vocab/curriculum|source bắt buộc. Minna cho lesson, Mimi cho unit, Yasashi cho chapter hoặc cặp chapter và lesson, custom cho topic. Có thể chỉ gửi source.|data gồm document, total là số từ|
|GET /api/vocab/curriculum/stats|Không có query để thống kê toàn kho hoặc cùng bộ lọc với curriculum.|data gồm các nhóm source, chapter, lesson, unit và count. total là số nhóm. source null biểu thị chưa phân loại.|
|POST /api/vocab/review-session|JSON selections, partsOfSpeech, mode, directions, limit hoặc reviewId để tiếp tục.|Cùng response với GET Review|

Các route tĩnh đăng ký trước route động. Path bài Yasashi là cặp chương và bài trong chương. Các chương 1–8 nhận bài 1–3, chương 9 nhận bài 1–2. order nếu có phải là số nguyên dương an toàn.

## 6. API cập nhật

- GET /api/vocab/lesson/:lesson và /api/vocab/lessons mặc định Minna. GET /api/vocab/unit mặc định Mimi, giữ n3Topic. Với source=yasashi, truy vấn bài yêu cầu chapter. GET danh sách, topic, verbs, part-of-speech, test, without-image nhận lọc nguồn/chương. GET toàn bộ không có bộ lọc vẫn trả cả kho.
- GET /api/lessons/duplicate-hiragana và /kanji-frequency dưới cùng prefix mặc định Minna. Các route adverbs giữ topic riêng. Danh mục Lesson đọc lessonNumber đúng schema. Collection Lesson hiện rỗng.
- POST /api/vocab, PUT /api/vocab/:id, POST /api/vocab/bulk/create, PUT /api/vocab/bulk/save hỗ trợ định danh mới. Lô save vẫn yêu cầu _id, chỉ ghi trường được gửi trong allowlist. DELETE giữ nguyên. Ghi đơn và bulk save vẫn cập nhật timestamps theo hành vi Mongoose thông thường. Migration dùng driver trực tiếp để bảo toàn timestamps.
- GET /api/vocab/review-session thêm yasashiLessons. Các tham số lessons, topics, units, n3Topics, partsOfSpeech, mode, directions, limit, reviewId vẫn hoạt động.

## 7. Ví dụ request và response

Ví dụ minh họa hợp đồng, không phải kết quả đọc nội dung sách. Dùng Content-Type: application/json cho POST.

```http
GET /api/vocab/curriculum?source=minna&lesson=1
GET /api/vocab/curriculum?source=mimi_kara&unit=2
GET /api/vocab/curriculum?source=yasashi&chapter=1&lesson=2
GET /api/vocab/curriculum?source=yasashi&chapter=1
GET /api/vocab/curriculum?source=yasashi
GET /api/vocab/curriculum/stats?source=mimi_kara&unit=2
GET /api/vocab/review-session?yasashiLessons=1-1,1-2,2-1&mode=quiz
```

Thống kê Unit 2 theo số liệu đã khảo sát

```json
{"success":true,"message":"Success","data":[{"source":"mimi_kara","chapter":null,"lesson":null,"unit":2,"count":138}],"total":1}
```

POST /api/vocab/review-session

```json
{
  "selections": [
    {"source":"minna","lesson":1},
    {"source":"mimi_kara","unit":2},
    {"source":"yasashi","chapter":1,"lesson":2}
  ],
  "partsOfSpeech":["noun"],
  "mode":"quiz",
  "directions":["jp_vi"],
  "limit":50
}
```

Ví dụ response khi tiếp tục phiên đã hết từ

```json
{"success":true,"message":"Đã lấy hết toàn bộ từ trong session","data":{"mode":"quiz","total":0,"cards":[],"questions":[]},"reviewId":"640000000000000000000001","isNewSession":false,"progress":{"selectedVocabs":0,"reviewedVocabs":5,"total":5,"limit":50,"remaining":0,"completed":true}}
```

## 8. Tương thích legacy

Khi chưa có source, điều kiện Minna yêu cầu lesson dương, không có unit, chapter hoặc n3Order. Mimi yêu cầu unit dương, không có lesson hoặc chapter. Nếu có source thì chỉ khớp nguồn đó. Không gán custom từ topic. Document có cả unit lẫn lesson và thiếu nguồn không lọt vào hai giáo trình. API topic cũ vẫn truy cập bộ từ chưa gắn nguồn. Kết quả trước migration có thể không có source trên từng document vì backend không ghi hoặc dựng nhãn giả vào document.

## 9. Review Session

GET và POST đi qua reviewSession → createReviewSession → reviewScope. Các cặp được chuẩn hóa kiểu số, cố định thứ tự khóa, loại trùng và sắp xếp. configKey phiên bản 2 phân biệt nguồn, hướng, mode, bộ lọc và limit. GET yasashiLessons và POST tương đương sinh cùng khóa. Các nhóm vị trí dùng $or, partsOfSpeech dùng $and với nhóm vị trí. Không nhân chéo các chương/bài. Không trộn selections mới với các danh sách topic cũ trong cùng request.

Với cấu hình GET cũ kết hợp nhiều loại tiêu chí, giữ phép hợp $or khi chọn câu hỏi. Nếu có bài/unit, kho nhiễu database chỉ theo các bài/unit đó. Khi chỉ chọn nhóm hoặc từ loại cũ, không tự thêm Yasashi. Resume dùng configKey đã lưu, không đổi cấu hình bằng query mới. Không chuyển đổi hoặc xóa ReviewHistory cũ. Cách tính tiến độ vẫn theo từ được cấp phát, kể cả từ không sinh được câu. Flashcard, typing, hướng ôn, cách đọc, audio giữ nguyên. Không có mode exam riêng trong backend Vocabulary.

## 10. Quiz distractor

Tập ID lấy trước khi trừ từ đã ôn và cắt limit. Ví dụ 87 từ và limit 20 thì tối đa 20 từ được hỏi, cả 87 ID thuộc pool, loại chính từ đang hỏi khi xếp hạng. Pool được nạp lười bằng _id $in. Không dùng truy vấn toàn kho để bù. Giữ scoreDistractor, lọc nhập nhằng, POS, hai loại topic, độ dài, Kana và xáo trộn. vi_jp, kanji và image có thể sinh Kana theo thuật toán cũ. Nếu tổng hợp vẫn dưới 3 nhiễu thì bỏ câu, giữ hợp đồng bốn lựa chọn.

## 11. Quiz cache

Vẫn dùng version 3 và unique (vocabId, direction). Lọc ID trước truy vấn ứng viên rồi kiểm tra lần nữa khi sử dụng. Từ đã mất, khác nội dung, trùng hoặc ngoài phạm vi bị loại. Generated được kiểm tra bằng generator cũ. Khi thiếu, backend tính lại trong phạm vi hiện tại. Chỉ thêm cache khi chưa có khóa, không ghi đè cache chung bằng một phạm vi nhỏ. Đổi lại, cache cũ thiếu ứng viên có thể phải tính lại ở các phiên sau. Không chạy dọn cache. candidate.source vẫn là database/generated.

## 12. Migration và rollback

Đã chạy audit và dry-run. Chưa chạy chế độ ghi. Script chỉ nhắm tập 3.719 ID ban đầu, kiểm tra hash, số nhóm, vị trí, order và liên kết. Nếu dữ liệu đã được nhập thêm hoặc đổi tập ID, phải khảo sát và duyệt lại baseline trước khi dùng công cụ ghi. Không tự nới điều kiện. Dữ liệu mơ hồ có xung đột chặn migration, 664 dòng chỉ có chủ đề không được cập nhật.

- Minna giữ lesson, chỉ bổ sung source thiếu. Mimi giữ unit, topic, n3Topic, n3Order, chỉ thêm source và order thiếu. Không sửa Unit 10 (716–753, 784–795) hoặc Unit 11 (754–783, 796–845). Không ghi đè order khác n3Order hoặc source mâu thuẫn. Chạy lại khi đã đúng sẽ không có patch.
- Chế độ ghi cần cả cờ `--apply` và `--backup <đường-dẫn-mới>`. Script tạo tệp EJSON độc quyền chứa toàn bộ định danh trước ghi, không ghi đè file cũ. Đặt ngoài repo với quyền truy cập hạn chế, giữ bản sao lưu database độc lập. Dùng transaction snapshot và majority trên replica set hoặc cụm hỗ trợ transaction. Không fallback ghi rời. Native driver chỉ $set trường thiếu theo _id với upsert tắt, không kích hoạt timestamps. Kiểm tra lại số thay đổi, liên kết và kế hoạch còn lại trước commit.
- Khi cần hoàn tác, dùng cùng script với cờ ghi và `--rollback <file-backup>` thay cho tùy chọn backup. Công cụ đối chiếu trạng thái hiện tại với trạng thái dự kiến từ backup, dừng nếu lệch. Chỉ $unset các khóa do lần chuyển đổi thêm, kiểm tra định danh sau rollback khớp bản sao. Không xóa document. Chưa kiểm thử transaction ghi trên toàn bộ dữ liệu thật. Phải sử dụng đúng backup của lần chạy và phiên bản script tương ứng.

## 13. Nhập JSON Yasashi

Dùng POST /api/vocab/bulk/create, Content-Type application/json, body là mảng document. Yêu cầu source yasashi, chapter và lesson hợp lệ, meaning theo model, khuyến nghị luôn có order cố định. Không dùng unit hoặc n3Order cho Yasashi. Các lô không có Yasashi tiếp tục qua insertMany thông thường.

Nhánh riêng của Yasashi dùng 24 ký tự hex đầu SHA-256 làm ObjectId cho bản ghi mới, không đổi ID đang tồn tại. Khóa dựa trên source, chapter, lesson và order. Thiếu order thì dùng dữ liệu theo schema đã bỏ ID và timestamps thay cho order. Cùng khóa và cùng dữ liệu thì trả bản ghi sẵn có. Cùng khóa khác nội dung thì báo 400 để người nhập kiểm tra. Lặp dòng trong một request trả kết quả theo vị trí đầu vào, total đếm phần tử phản hồi, không phải số tạo mới. Không tạo unique index. Chưa nhập dữ liệu sách.

Giới hạn của cơ chế này là ID xác định áp dụng cho luồng bulk Yasashi, không dò toàn bộ dữ liệu do đường ghi khác tạo bằng ID ngẫu nhiên. Thiếu order mà thay nội dung có thể tạo từ mới. Không trộn giáo trình trong lô cần retry vì nhánh thường không chống lặp. Hai request song song có thể gặp duplicate key khi cùng chèn lần đầu. Cần đối soát và gửi lại lô Yasashi sau lỗi. Không bảo đảm transaction cho import.

## 14. Index đề xuất, chưa tạo

|Key|Truy vấn|
|---|---|
|{source:1, lesson:1}|Minna một hoặc nhiều bài|
|{source:1, chapter:1, lesson:1, order:1}|Yasashi theo chương và bài|
|{source:1, unit:1, order:1}|Mimi theo unit|
|{topic:1}|Tra cứu chủ đề độc lập|

Tất cả là đề xuất không unique. Kiểm tra explain trên staging. Nhánh legacy thiếu source, regex không phân biệt hoa thường, thống kê $facet và sort theo trường tính từ $ifNull có thể vẫn cần quét/sort trong bộ nhớ. Sau backfill cân nhắc sort trực tiếp theo order nếu đã đối soát. Không thay index cache, TTL hoặc index production.

## 15. Kiểm thử

Chạy Node test runner, bật cả hai nhóm integration trên localhost. Database test có tên ngẫu nhiên, được dọn sau test. Không dùng cấu hình MongoDB production để test ghi.

```powershell
$env:VOCAB_TEST_LOCAL_MONGO = "1"
$env:KAIWA_TEST_LOCAL_MONGO = "1"
node --test --test-reporter=spec tests/*.test.js
```

|Nhóm|Qua|Lỗi|Bỏ qua|
|---|---:|---:|---:|
|Vocabulary, kể cả nhóm cha integration|14|0|0|
|Kaiwa|2|0|0|
|Kanji|7|2|0|
|Tổng|23|2|0|

Vocabulary kiểm tra 26 vị trí, lỗi 9-3, lọc legacy/mới, thống kê, CRUD, bulk, nhập lại, GET/POST, configKey, resume cũ và mới, tiến độ, typing, phạm vi nhiễu trước limit, cache v3, ID mất, generated, dry-run mặc định, patch idempotent và rollback dữ liệu giả lập trên localhost. Không chạy CLI ghi. Đối chiếu model từ kanji tới video với HEAD và kiểm tra diff.

Hai lỗi ở tests/kanjiReview.service.test.js:115 và :134 lần lượt là buildQuizQuestions không có câu khi dùng onyomi và buildTypingQuestions không có phần tử đầu khi dùng kunyomi. Đã nạp lại test và module src trực tiếp từ Git HEAD 34d804e, tái hiện cùng hai lỗi. Đây là luồng Kanji riêng, không sửa trong lần này. Bộ test toàn repo vẫn trả exit code 1.

## 16. Chạy audit và dry-run

Từ thư mục gốc với cấu hình project hiện có

```powershell
node src/scripts/auditVocabularyCurriculum.js
node src/scripts/migrateVocabularyCurriculum.js --dry-run
```

Bỏ cờ vẫn là dry-run. Audit có tùy chọn `--list-unclassified` khi cần danh sách ID thay vì ba mẫu. Cả hai lệnh trên dùng driver trực tiếp, không khởi động ứng dụng. Đã xác nhận matchesBaseline=true, conflicts=0, broken=0, copyOrder=880, unclassified=664. Không in URI hay nội dung từ.

## 17. Việc frontend có thể làm sau

Giữ các màn hình cũ. Với Yasashi, dùng danh mục thống kê và khóa cặp chương/bài, không dùng riêng lesson. Dùng POST selections khi trộn giáo trình hoặc khi cần POS thu hẹp phạm vi. Giữ reviewId để tiếp tục phiên. Xử lý trường hợp không có câu hợp lệ. Không cần thay đổi số nút Quiz. Không suy source từ topic.

## 18. Việc còn mở

- Xác minh xuất xứ 664 từ theo nguồn nhập trước khi gán custom. Không tự gán mặc định.
- Kiểm thử backup, transaction và khôi phục trên bản sao staging được phép trước khi chạy ghi. Giới hạn audit hiện gắn với baseline trước nhập sách.
- Cần file JSON được duyệt và quy ước order ổn định trước khi nhập. Chưa đánh giá hiệu năng với 2.033 từ bổ sung.
- Hai test Kanji đã nêu còn lỗi. Không có thay đổi frontend, dữ liệu production, cache hay lịch sử production trong quá trình triển khai.
