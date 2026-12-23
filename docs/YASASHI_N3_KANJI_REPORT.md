# Yasashi Sensei N3 Kanji — kết quả triển khai 23/12/2026

## Dữ liệu đã xác minh

Đích là **nihongo_vocab**, môi trường development/test do người dùng xác nhận. Giữ nguyên MONGO_URI. Bốn archive mongodump gzip, mỗi collection một file và manifest SHA-256 nằm tại `%LOCALAPPDATA%\VocabularyBackups\kanji-20261223-27964` với ACL giới hạn tài khoản. Đã khôi phục riêng trên MongoDB 8.0.40 loopback trước khi ghi, so số lượng và SHA-256 BSON theo _id cho cả bốn collection. Archive không mã hóa. Không lưu backup vào Git.

| Collection | Trước | Sau | Mới |
|---|---:|---:|---:|
| kanjis | 99 | 266 | 167 |
| kanjivocabularies | 125 | 345 | 220 |
| kanjicurriculumentries | 50 | 127 | 77 |
| kanjireviewhistories | 0 | 0 | 0 |

Có 77 chữ chính, 7 chữ đã có được bổ sung trường và 70 chữ chính mới. 97 chữ mới còn lại được nhận diện từ cách viết từ ghép, chỉ lưu chữ và giá trị mặc định của model nếu chưa có mục chi tiết. Có 49 → 144 chữ chưa gắn trực tiếp với bài. 236 từ sau import liên kết nhiều chữ. Kiểm tra trước và sau không thấy từ thiếu kanjiIds, liên kết tới chữ ngoài từ hay trùng khóa chữ hoặc bộ (word, hiragana, meaning). Sau import không có tham chiếu entry hỏng hoặc thiếu liên kết tới chữ đã biết.

Thêm 390 liên kết từ → chữ, 227 liên kết mục → từ, 227 cặp ví dụ. 223 bộ từ duy nhất trong PDF, dùng lại 3 từ cũ (窓側, 危ない, 自信). Bốn từ lặp 最初, 法則, 倒産, 週刊誌 giữ cả hai ví dụ. Không bỏ qua dòng từ nào. Import lần hai trên đích với --all --apply dùng lại 223 từ và không thêm hoặc cập nhật document, liên kết hay ví dụ nào.

### Đối chiếu nguồn

Đã đọc lớp văn bản và kiểm tra ảnh bố cục 83 trang. Bảng đầu bài và mục chi tiết khớp về chữ, Hán Việt, nghĩa, On và Kun sau khi sắp lại các dấu tiếng Việt theo vị trí glyph. Không có trường bắt buộc thiếu hoặc ô không đọc được theo kiểm tra trích xuất. Dấu — ở Kun thành mảng rỗng. Giữ dấu * và ngoặc okurigana. Không suy ra bộ thủ hoặc danh sách cấu tạo từ mẹo nhớ. Ở 2.3 nhóm 4, bảng dùng 𦍌 và mô tả nhắc 羊, lưu riêng cả hai. Các hình thứ tự nét ghi KanjiVG, chưa thấy bộ dữ liệu stroke riêng trong mã, chỉ lưu số nét. Bài tập đọc, viết, chọn chữ và nhận diện thành phần ở trang cuối được tách khỏi dữ liệu học.

| Chương | Bài | Trang | Nhóm | Chữ | Lượt từ | Có cách đọc / nghĩa | Ví dụ / dịch | Từ Review | Trạng thái |
|---|---|---:|---:|---:|---:|---|---|---:|---|
| 1 | 1 | 13 | 4 | 12 | 32 | 32 / 32 | 32 / 32 | 36 | Đã import, cần xem nghĩa |
| 1 | 2 | 15 | 5 | 13 | 37 | 37 / 37 | 37 / 37 | 44 | Đã import, có tái sử dụng |
| 1 | 3 | 12 | 4 | 12 | 33 | 33 / 33 | 33 / 33 | 33 | Đã import, có tái sử dụng |
| 2 | 1 | 13 | 4 | 13 | 28 | 28 / 28 | 28 / 28 | 28 | Đã import |
| 2 | 2 | 15 | 5 | 14 | 48 | 48 / 48 | 48 / 48 | 48 | Đã import thử đầu tiên |
| 2 | 3 | 15 | 4 | 13 | 49 | 49 / 49 | 49 / 49 | 55 | Đã import, cần xem nghĩa |

**11 khác biệt với DB** gồm 5 trường được bổ sung theo phép hợp, giữ dữ liệu cũ (nghĩa 側, 危, 信 và Kun 危, 認) cùng 6 trường hợp dưới đây. Dạng Kun có gạch nối và dạng có ngoặc cùng được giữ. Hán Việt khác hoa thường được coi là đã có. Các chữ dùng chung có thể hiển thị thêm cách đọc, nghĩa và ví dụ khi xem Sou Matome.

| Từ | Nghĩa cũ | Nghĩa PDF lưu thành bản ghi riêng |
|---|---|---|
| 次回 | lần sau | lần sau, lần tới |
| 信じる | tin tưởng | tin, tin tưởng |
| 信号 | đèn tín hiệu | tín hiệu, đèn giao thông |
| 信用 | sự tín nhiệm | sự tin cậy, tín nhiệm |
| 送信 | gửi tín hiệu, gửi tin | gửi, truyền tín hiệu |
| 確認 | xác nhận | xác nhận, kiểm tra lại |

Các cách diễn đạt có thể đồng nghĩa. Cần duyệt trước khi gộp. Review phân biệt theo ID và hướng nên có thể gặp lại cùng mặt chữ khác nghĩa. Quiz loại ứng viên trùng mặt chữ, cách đọc, câu hỏi, đáp án hoặc phần nghĩa trùng sau tách dấu phẩy, chấm phẩy và gạch chéo. Bộ lọc không xác minh mọi cặp đồng nghĩa tự nhiên.

## Backend

- Tạo `src/scripts/prepareYasashiKanji.py`, `src/scripts/importYasashiKanji.js`, sáu JSON tại `data/imports/yasashi-kanji/`, `src/services/yasashiKanji.service.js`, `tests/yasashiKanji.test.js` và báo cáo này.
- Sửa `src/models/KanjiCurriculumEntry.js`, `src/models/KanjiReviewHistory.js`, `src/services/kanjiReview.service.js`, các controller và router kanjiCurriculum, kanjiReview, cùng `tests/kanjiReview.service.test.js`.
- Giữ index cũ unique (curriculum, week, day, order). Với Yasashi, order mã hóa chương, bài, nhóm, thứ tự theo cơ số 100 để tránh trùng khi thiếu week/day. Thêm unique index riêng phần theo curriculum, chapter, lesson, group.number, group.order. Dùng group.order để hiển thị trong nhóm. Không migration Sou Matome. Giữ unique kanji, sessionKey, TTL expiresAt, index kanjiIds và các index tra từ. Không thêm unique toàn cục cho Vocabulary.
- Dùng lại extractKanjiFromWord và các hàm Flashcard, Quiz, Typing, lịch sử trong kanjiReview.service. Theo quy trình importer Vocabulary, kiểm tra offline, đối chiếu đích, ghi giao dịch snapshot/majority và đọc lại. Dùng insert cho bản ghi mới và chỉ cập nhật trường cần bổ sung cho bản ghi có sẵn. Không dùng importer Sou cũ vốn cập nhật theo chữ và cách đọc. Không dùng cache của Vocabulary vì trỏ sang bộ ID khác. Không tạo Kana giả. Đáp án Typing bỏ dấu ghép 〜/～, trả acceptedAnswers, answerCells và questionId. Furigana cho từ mới ở mức toàn từ, chưa tách cách đọc từng chữ.

## API cho frontend

- GET /api/kanji-curriculum?list=true trả data gồm sou-matome-n3-kanji và yasashi-n3-kanji.
- GET /api/kanji-curriculum?curriculum=yasashi-n3-kanji trả chương, bài và thống kê. Ví dụ phần tử lessons của 2.2 là `{"lesson":2,"groupCount":5,"kanjiCount":14,"vocabularyCount":48}`.
- GET /api/kanji-curriculum/entries?curriculum=yasashi-n3-kanji&chapter=2&lesson=2 trả danh sách có group, kanjiId và vocabularyIds đã populate. Hai nhóm 亻 có number 3 và 4. Nhóm theo (chapter, lesson, group.number).
- GET /api/kanji-curriculum/vocabulary?curriculum=yasashi-n3-kanji&chapter=1&lesson=1 trả data và total 36, từ mọi nguồn qua kanjiIds. Có thể thay chapter và lesson bằng selections là mảng JSON đã URL encode ở cả hai endpoint.
- Giữ GET /api/kanji/review-session và thêm POST cùng đường dẫn. Ví dụ body chọn đúng hai bài, giới hạn hai từ, mỗi từ hai hướng.

```json
{"curriculum":"yasashi-n3-kanji","selections":[{"chapter":1,"lesson":2},{"chapter":2,"lesson":3}],"mode":"quiz","directions":["jp_vi","vi_jp"],"limit":2}
```

Phần phản hồi rút gọn lúc bắt đầu

```json
{"success":true,"reviewId":"<id>","data":{"mode":"quiz","total":4},"progress":{"selectedVocabs":2,"reviewedVocabs":0,"total":4,"remaining":4,"completed":false}}
```

data.questions cho quiz/typing, data.cards cho flashcard. POST /api/kanji/review-session/complete với `{"reviewId":"<id>","itemType":"vocabulary","itemId":"<id từ>","direction":"jp_vi"}`. Khi có nhiều hướng cần gửi direction. Resume Yasashi qua POST /api/kanji/review-session với `{"reviewId":"<id>"}`. Khóa gồm cả giới hạn và cặp chương/bài. Lưu ID và thứ tự câu, lựa chọn nhiễu có thể xáo lại. Chỉ hướng image mà không có ảnh hợp lệ trả 400. Không có nguồn ảnh từ vựng trong sáu PDF.

## Chạy lại

Từ thư mục gốc, cài PyMuPDF trong môi trường Python. Script đọc mẫu tên N3 Chuong X.Y.pdf. Kiểm tra bố cục và hash nguồn khi bổ sung chương, điều chỉnh tọa độ nếu mẫu trang thay đổi. Lệnh cuối chỉ chạy sau xác nhận môi trường và backup mới.

```powershell
py src/scripts/prepareYasashiKanji.py
node src/scripts/importYasashiKanji.js --dry-run
node src/scripts/importYasashiKanji.js --chapter 2 --lesson 2 --database nihongo_vocab --dry-run
node src/scripts/importYasashiKanji.js --chapter 2 --lesson 2 --database nihongo_vocab --apply
```

Bỏ --lesson để chạy cả chương hoặc dùng --all thay cặp tham số. Lưu stdout làm nhật ký. Cần replica set cho giao dịch. Không chạy đồng thời với writer khác.

## Kiểm thử và giới hạn

- Đích thực đã đọc lại từng bài, so chữ, thứ tự từ, liên kết, chạy tạo và hoàn thành Flashcard, Quiz, Typing cho 2.2 qua service trong transaction hủy sau test. Lịch sử đích vẫn 0. Chưa deploy server.
- Trên bản khôi phục sạch, đặt KANJI_RESTORE_TEST=1 cho replica kanjitest cổng 27964 rồi chạy `node --test tests/*.test.js`. 24 đạt, 0 lỗi, 5 bỏ qua theo biến môi trường. HTTP test router kiểm tra 2.2 trước các bài khác, import lại, nhiều hướng, resume theo ID, hoàn thành và chọn 1.2 + 2.3. Sou Matome vẫn 50 mục tuần 1, ngày 1–7 lần lượt 8, 8, 8, 9, 8, 9, 0. So ID mục và từ ngày 1 trước/sau, kiểm tra ba mode, hoàn thành ngày 2. Sửa Quiz Sou lấy nhiễu trong toàn phạm vi khi limit nhỏ. Hai test cũ cũng lỗi trên HEAD trước sửa vì đòi On/Kun và 4 phương án từ 3 chữ. Cập nhật để xác nhận hướng không hỗ trợ bị loại và kiểm tra hướng hợp lệ.
- Chạy thêm importYasashi, vocabularyCurriculum và vocabularyMigration khi bật tích hợp, 18 đạt, 1 lỗi. HTTP Minna, Mimi Kara, Yasashi Vocabulary, cache, Typing, resume và import trên replica tạm đạt. **tests/vocabularyMigration.test.js dòng 27** dừng trước migration vì audit yêu cầu bộ 3.719 ID cũ. Hiện có 5.752 từ, audit cũ báo 2.033 xung đột và 0 liên kết hỏng. Muốn tái hiện cần fixture trước migration. Không nới điều kiện audit hay ghi vào Vocabulary. Chưa chạy Kaiwa và preflight archive Vocabulary.
- Hai test Python trong tests/test_yasashi_pos.py đạt.
- Thiếu PDF cho 20 bài chương 3–9. Không tạo bài giả. Chưa kiểm thử giao diện, Enter, IME hoặc LocalStorage trong trình duyệt. Không thay đổi frontend.
