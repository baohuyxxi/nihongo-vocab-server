# Grammar V2 — Sổ tay ngữ pháp N3, bài 1–6

Ngày 24/12/2026, đã import vào MongoDB `nihongo_vocab` bằng `node src/scripts/grammarV2.js --apply --book n3-notes`. Transaction upsert 95 bản ghi nghiệp vụ và cập nhật revision. Không thay đổi schema, Grammar V1, Minna hoặc các phân hệ khác.

## Số liệu MongoDB

| Chỉ tiêu | Trước | Sau |
|---|---:|---:|
| Mục |161|203|
| Ví dụ |161|245|
| Sách |2|3|
| Bài |50|56|
| Vị trí |164|206|
| Nhóm so sánh |11|21|

N5 giữ 84 mục, N4 giữ 77 mục. Số liệu trước lấy từ audit và bản sao lưu. Số liệu sau lấy từ readback và audit độc lập.

| Bài | Trang | Mục | Ví dụ |
|---|---|---:|---:|
|1|2–4|9|18|
|2|5–6|6|12|
|3|7–9|7|14|
|4|10–12|7|14|
|5|13–15|7|14|
|6|16–17|6|12|

## Nguồn và hiệu đính

Đọc `docs/textbooks/grammar_n3_notes_import.json`. PDF không có trong repo nên dùng `C:/Users/Admin/Downloads/So_tay_ngu_phap_N3_Bai_1-6.pdf` (17 trang). Đối chiếu văn bản sau khi chuẩn hóa Unicode và khoảng trắng. Đủ 42 mẫu, công thức, giải thích, ghi chú và 84 bộ câu Nhật, hiragana, bản dịch. Mục 6 bài 1 có ba cách dùng ところ. Giữ khóa riêng n3-notes.* và thứ tự của sách.

- Thêm segments cho 84 câu, kiểm tra ghép lại nguyên văn và cách đọc. Tách các cụm liền chữ như 毎日練習 và 来週帰.
- Làm rõ cách bỏ な trước なら và lặp động từ trong ～ば～ほど. Viết đủ を中心として và giữ dạng cũ làm alias.
- Làm rõ kết quả thường tích cực của おかげで và phân biệt vai trò với giả định trong としても. Thêm biến thể kana, romaji và cách nói lịch sự. Giữ các liên kết, từ khóa và 10 nhóm đối chiếu từ JSON.

## Sao lưu và xác minh

- Bản thủ công `backups/grammar/v2-1798125332484.ejson` và bản ngay trước transaction `backups/grammar/v2-1798125402734.ejson`. Cả hai lưu tài liệu và index của grammar_v2, grammar_v2_books, grammar_v2_entries, grammar_v2_comparisons và grammar_v2_versions. Đã đọc lại EJSON và kiểm tra khớp dữ liệu mã hóa.
- Version trước `bf6a18b337239d09e5d927d15f69ee6605039cce3dc059ae1eba7c67b8b70bcc`.
- Version sau `54b2f031640545f882857147e7d7f71c7849bad176f6869a429b8e3fe9835234`.
- Validate và dry run trước ghi cho 95 thay đổi, không cảnh báo. Audit sau ghi xác nhận hash và index theo schema. Replay toàn bộ cho 0 thay đổi. Test kiểm tra trùng key, tham chiếu thiếu, thứ tự, version cũ, ETag 304 và tải lại cache khi revision đổi.
- Chạy `node --test tests/grammarV2.test.js` với biến môi trường GRAMMAR_LIVE_READ=1. Đạt 7/7. HTTP đọc MongoDB thật qua Express cục bộ, kiểm thử ghi và đổi cache dùng mô phỏng. Không deploy.

## API và tìm kiếm

Đã kiểm tra GET dưới `/api/grammar/v2` cho `/stats`, `/curricula`, `/curricula/n3-notes`, `/items` theo từng bài, `/search`, `/suggest`, `/comparisons`. Không đổi contract. Frontend lấy sách từ curricula, lấy bài từ nodes và kết hợp book=n3-notes, jlpt=N3, lesson theo key. Nếu có danh sách cố định thì chuyển sang dữ liệu API. Cần triển khai backend mới để môi trường đang chạy dùng các luật tìm kiếm mới.

| Truy vấn | Kết quả N3 (bỏ tiền tố n3-notes.) |
|---|---|
| okage de, nhờ có, オカゲデ, お陰で | okage-de |
| tuy theo | ni-yotte.variation |
| にしたがって | ni-shitagatte.change và ni-shitagatte.follow |
| 雨がやみそうにない | sou-ni-nai |
| 日本語について調べています | ni-tsuite |
| 練習すればするほど上手になります | ba-hodo |
| 友達のおかげで合格できました | okage-de |

84/84 câu Nhật của sách có mục đích học tương ứng đứng đầu trong chế độ sentence khi lọc sách. Hồi quy 43 truy vấn Minna đạt 69/69 mục trong top 5 và 29/29 truy vấn đơn nghĩa đứng đầu. Luật dựa trên dấu hiệu hình thái và từ vựng, có thể bỏ sót ngữ cảnh mới hoặc trả nhiều nghĩa khi thiếu ngữ cảnh.

## Tệp thay đổi

- `data/grammar/items.json`, `books.json`, `entries.json`, `comparisons.json` trong cùng thư mục.
- `src/scripts/grammarV2.js` thêm backup V2, đếm bài, bỏ giới hạn Minna và nhập nhóm so sánh theo sách.
- `src/services/grammarSearch.js` thêm công thức vào alias, luật nhận diện câu và ưu tiên khi hòa điểm.
- `tests/grammarV2.test.js`, `docs/GRAMMAR_DATA_GUIDE.md`, `docs/GRAMMAR_N3_IMPLEMENTATION_REPORT.md`.

## Bổ sung bài 7 trở đi

Thêm node cuối sách với key chuỗi, pages và path. Thêm item có key ổn định thuộc n3-notes.*, entry đúng node với order liên tục từ 1 và nhóm so sánh cùng namespace. Giữ toàn bộ node cũ. Thêm test câu và luật nếu cần. Dùng phạm vi cả sách để nhập luôn nhóm so sánh nội bộ. Nhóm liên sách cần import toàn bộ sau khi đối chiếu thay đổi.

```sh
node --test tests/grammarV2.test.js
node src/scripts/grammarV2.js
node src/scripts/grammarV2.js --backup-v2
node src/scripts/grammarV2.js --dry-run --book n3-notes
node src/scripts/grammarV2.js --apply --book n3-notes
node src/scripts/grammarV2.js --audit
```

Kiểm tra số thay đổi trước apply. Audit phải cho replay bằng 0.
