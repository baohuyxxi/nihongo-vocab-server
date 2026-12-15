# Chuẩn hóa Vocabulary · 15/12/2026

Đã triển khai trong workspace và kiểm thử trên localhost. Database dự án chỉ được đọc. Chưa triển khai server, sửa frontend, xử lý PDF hay nhập Yasashi. Báo cáo này thay thế hướng dẫn hybrid và lệnh migration trong báo cáo triển khai cũ.

**Điều kiện triển khai** — Bản backend này truy vấn trực tiếp theo source và lesson. Phải hoàn tất backfill trước khi chuyển lưu lượng sang bản mới. Nếu triển khai sớm, API bài học sẽ bỏ sót dữ liệu chưa có source. Tạm ngừng ghi Vocabulary từ lúc backup đến khi kiểm tra xong cả hai giai đoạn.

## Model và quy tắc

| Trường | Quy tắc |
|---|---|
| source | minna, mimi_kara, yasashi hoặc custom. Có thể thiếu khi chưa xác minh |
| chapter, lesson, order | Number, số nguyên an toàn từ 1 khi có |
| section | String, nhãn phần trong bài |
| topic | String, chủ đề độc lập |

Giữ các trường từ kanji đến video, validator và timestamps. Schema đích không khai báo unit, n3Topic, n3Order. Script dùng MongoDB driver trực tiếp nên ở giai đoạn A ba trường gốc vẫn còn trong collection. Chỉ giai đoạn B mới xóa chúng.

## Phạm vi mã

- `src/models/Vocabulary.js` và `src/controllers/{vocab,lesson}.controller.js` xử lý schema, tham số, phản hồi và nhóm phó từ.
- Trong `src/services/vocab/`, `scope.js`, `review.service.js`, `vocab.crud.service.js`, `vocab.query.service.js`, `vocab.other.service.js` xử lý phạm vi, phiên ôn, ghi, đọc, projection và thống kê.
- Cũng trong thư mục đó, `quiz.service.js`, `quiz.cache.service.js` và `quiz.distractors.js` dùng section. Giữ nguyên trọng số và bộ sinh Kana.
- Trong `src/scripts/`, `auditVocabularyCurriculum.js`, `vocabularyPlan.js`, `migrateVocabularyCurriculum.js` kiểm tra, lập thay đổi, ghi giao dịch và rollback.
- `tests/vocabularyCurriculum.test.js`, `tests/vocabularyMigration.test.js` kiểm thử HTTP, cache và giao dịch.

## Hợp đồng API

Giữ các endpoint dưới `/api/vocab`.

| Giao diện | Hành vi |
|---|---|
| GET /lesson/1, /lessons?lessons=1,2 | Mặc định chỉ Minna. Có thể chỉ định source rõ ràng |
| GET /unit?unit=11&n3Topic=料理の動詞 | Mimi Kara, lesson 11, section tương ứng. Sắp theo order rồi _id. Trả unit, n3Topic, n3Order và ẩn lesson của Mimi |
| GET /curriculum?source=mimi_kara&lesson=11 | Trả lesson, section nếu có và order. Cũng nhận unit cũ |
| GET /curriculum?source=yasashi&chapter=1&lesson=2 | Tách chương và bài. Chương 9 chỉ có 2 bài |
| GET /curriculum/stats | Nhóm theo source, chapter, lesson. Nguồn chưa xác minh trả null |
| POST /, PUT /:id, POST /bulk/create, PUT /bulk/save | Đổi unit → lesson, n3Topic → section, n3Order → order trước khi ghi. Giá trị xung đột trả HTTP 400. Khi tạo chỉ có lesson thì mặc định Minna. Chỉ có topic thì không tự gán nguồn |
| GET /review-session?units=1,2 | Giới hạn các bài Mimi. Đọc lại configKey cũ gồm units, n3Topics hoặc selections có unit, giữ reviewId |
| POST /review-session | Nhận selections chuẩn. Dùng reviewId để tiếp tục phiên |

```json
{
  "selections": [
    {"source":"minna","lesson":1},
    {"source":"mimi_kara","lesson":2},
    {"source":"yasashi","chapter":1,"lesson":2}
  ],
  "mode":"quiz","directions":["jp_vi"],"limit":50
}
```

GET cũ giữ phép hợp khi kết hợp nhóm, từ loại và bài. Khi chọn bài, pool nhiễu database chỉ gồm ID thuộc các bài đã chọn trước limit. Chữ ký cache v3 dùng section ở đúng vị trí cũ của n3Topic nên giá trị sao chép giữ nguyên chữ ký. Kiểm tra lại ứng viên và cập nhật riêng mục thiếu hoặc không hợp lệ khi tạo được đủ lựa chọn. Migration không ghi lịch sử hoặc cache.

## Dry-run database dự án

| Chỉ số | Kết quả |
|---|---:|
| Tổng và tập ID khớp SHA-256 đã khảo sát | 3.719 |
| Minna thêm source, không tạo order | 2.175 |
| Mimi Kara thêm source, sao chép lesson và order | 880 |
| Trong nhóm Mimi, topic giữ nguyên / section sao chép | 50 / 10 |
| Tổng cần backfill / chưa phân loại giữ nguyên | 3.055 / 664 |
| Tham chiếu ReviewHistory / câu hỏi cache / ứng viên | 1.775 / 2.962 / 28.878 |
| Xung đột / liên kết hỏng | 0 / 0 |

Unit 10 giữ 716–753 và 784–795. Unit 11 giữ 754–783 và 796–845. Không gán custom cho 664 từ khi chưa xác nhận. Cleanup dry-run sau backfill chỉ chạy trên replica test, dự kiến 880 bản ghi.

## Vận hành sau khi được duyệt

Chạy PowerShell ở thư mục dự án. Kiểm tra MONGO_URI trỏ đúng database. Dùng MongoDB Database Tools và thư mục backup riêng có giới hạn truy cập. Lệnh mongodump cần biến môi trường đã nạp trong shell. Kiểm tra backup đầy đủ trước khi ghi. Script tạo thêm snapshot EJSON chỉ chứa định danh từng giai đoạn, từ chối ghi đè tệp có sẵn. Giao dịch yêu cầu replica set hoặc cluster hỗ trợ transaction.

```powershell
$scriptPath = 'src/scripts/migrateVocabularyCurriculum.js'
node src/scripts/auditVocabularyCurriculum.js
node $scriptPath backfill --dry-run
if (!$env:MONGO_URI) { throw 'Missing MONGO_URI' }
$backup = Join-Path $HOME ('vocab-' + (Get-Date -Format yyyyMMdd-HHmmss))
New-Item -ItemType Directory -Path $backup -ErrorAction Stop
mongodump --uri="$env:MONGO_URI" --gzip --archive="$backup/full.gz"
if ($LASTEXITCODE -ne 0) { throw 'Backup failed' }
```

Giai đoạn A chỉ chạy sau khi duyệt ghi và kiểm tra backup.

```powershell
node $scriptPath backfill --apply --backup "$backup/A.ejson"
node $scriptPath backfill --dry-run
```

Yêu cầu 0 thay đổi còn lại, 0 xung đột và 0 liên kết hỏng. Kiểm tra API đọc trên bản mới trong môi trường cô lập, so ID, nội dung, timestamps, hai nhóm chủ đề, thống kê và thứ tự. Nếu bất kỳ kiểm tra nào sai, dừng trước B.

```powershell
node $scriptPath cleanup --dry-run
```

Giai đoạn B chỉ sau khi kiểm tra thành công và duyệt cleanup.

```powershell
node $scriptPath cleanup --apply --backup "$backup/B.ejson"
node $scriptPath cleanup --dry-run
```

Rollback theo thứ tự ngược. Bỏ qua B nếu chỉ mới ghi A. Khôi phục phiên bản backend cũ khi quay về trước A. Script dừng nếu định danh đã thay đổi so với snapshot dự kiến. Khi đó cần đối soát trước khi khôi phục. Không ép ghi đè.

```powershell
node $scriptPath cleanup --apply --rollback "$backup/B.ejson"
node $scriptPath backfill --apply --rollback "$backup/A.ejson"
```

## Frontend

Frontend hiện tại tiếp tục dùng API cũ. Khi chuyển sang curriculum, dùng source cùng chapter và lesson làm khóa bài. Hiển thị unit Mimi bằng lesson, nhóm theo section, giữ bộ lọc topic riêng. Sắp theo order và _id. Gửi selections chuẩn khi tạo phiên, giữ reviewId khi tiếp tục. Hiển thị nguồn chưa xác minh riêng và chỉ gửi custom khi đã được xác nhận.

## Kết quả kiểm thử

**16/16 đạt, 0 lỗi, 0 bỏ qua** trong hai tệp test Vocabulary. Bộ HTTP dùng database ngẫu nhiên trên localhost:27017. Bộ migration đọc projection định danh của 3.719 từ qua MONGO_URI rồi dùng mongod 7.0 tạm ở 127.0.0.1:27963. Nội dung, timestamps, lịch sử và cache trên replica là dữ liệu mẫu. Chưa chạy ghi trên bản sao toàn bộ nội dung production.

- Kiểm tra Minna, Mimi, 26 vị trí Yasashi, lọc trùng số bài, stats, CRUD, bulk, xung đột, GET/POST, tiếp tục phiên cũ, Quiz, cache và Kana.
- Cleanup trước A bị chặn. Sau A và B, API cũ và mới trả cùng 10 ID cho 料理の動詞. Đối chiếu đủ 880 bộ ID, lesson, order, section, topic và toàn bộ document mẫu. Chạy lại A và B không tạo thay đổi.
- Rollback A khi chưa đảo B bị chặn. Đảo B rồi A khôi phục chính xác các bản ghi mẫu, gồm ID và timestamps.

Để chạy lại, cần MongoDB localhost, cổng 27963 trống, quyền đọc database dự án còn ở trạng thái trước A và đường dẫn mongod phù hợp. Không dùng bộ test này để kiểm tra trực tiếp sau khi production đã backfill.

```powershell
$env:VOCAB_TEST_LOCAL_MONGO='1'
$env:VOCAB_TEST_REPLICA='1'
$env:MONGOD_BIN='C:\Program Files\MongoDB\Server\7.0\bin\mongod.exe'
node --test tests/vocabularyCurriculum.test.js tests/vocabularyMigration.test.js
```
