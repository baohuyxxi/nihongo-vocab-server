# Vocabulary · Checklist migration production

**15/12/2026 · Chưa cho phép ghi.** Xác minh trước migration đã đạt trên dữ liệu hiện tại. Chưa khóa ghi, chạy A/B trên production, triển khai server hay thay đổi frontend. Dùng quy trình backup giới hạn collection ở đây thay cho lệnh dump toàn database trong báo cáo cũ.

## Bằng chứng

- MongoDB nguồn 8.0.40 bản vá, replica set có session. Máy test chạy mongod 8.0.40 tạm trên loopback. mongodump và mongorestore 100.20.1. SHA-256 gói công cụ và server khớp metadata phát hành MongoDB. [Tương thích](https://www.mongodb.com/docs/database-tools/mongodump/mongodump-compatibility-and-installation/) · [mongodump](https://www.mongodb.com/docs/database-tools/mongodump/) · [mongorestore](https://www.mongodb.com/docs/database-tools/mongorestore/).
- Archive thử nghiệm nằm tại `%LOCALAPPDATA%\VocabularyBackups\preflight-20261215-9462\vocabularies.gz`, thư mục giới hạn ACL cho tài khoản hiện tại. Kích thước 172.147 byte, SHA-256 `57cfaef7d7580c7ad626f18340b6bcf5166241878fe83c7de705f8bc1bd8f60e`. Cùng thư mục chỉ còn manifest.json. Gzip không mã hóa. Không commit, không gửi archive. Lưu bản chính thức trên thiết bị mã hóa theo quy trình vận hành.
- Đọc header archive và chạy mongorestore --dryRun --verbose thành công. Chỉ có vocabularies và metadata tương ứng. Không có ReviewHistory, QuizDistractorCache, tài khoản hoặc collection khác. Hai lần restore sang DB test riêng, đủ 3.719 document, SHA-256 luồng BSON thô theo _id và danh sách tên index khớp nguồn. Không thử khôi phục vào production.
- Audit chỉ đọc khớp tập ID ban đầu, 3.719 ID duy nhất, 2.175 Minna, 880 Mimi, 664 chưa xác minh, 0 xung đột. Kiểm tra 1.775 tham chiếu lịch sử, 2.962 câu hỏi và 28.878 ứng viên cache, 0 liên kết hỏng. Số tham chiếu có thể đổi khi có phiên mới hoặc TTL. Không gán custom tự động.
- 15/15 kiểm thử trong vocabularyCurriculum.test.js và 1/1 bài diễn tập vocabularyPreflight.test.js đạt. Dựng bộ dữ liệu sau B từ bản restore ở database test khác. So từng document với phép chuyển đổi độc lập, gồm _id, timestamps và nội dung. Đối chiếu đủ 50 bài Minna và 12 unit Mimi qua HTTP, trường legacy và thứ tự 880 từ, curriculum, GET và resume, POST quiz hỗn hợp, phạm vi cache, CRUD và bulk save. Lịch sử và cache được tạo ở test. Đã xác minh hợp đồng HTTP của frontend cũ, chưa chạy giao diện thực tế.
- Lần này không gọi chế độ ghi migration. Mô phỏng A có 3.055 thay đổi, B có 880, lặp từng pha còn 0. Kiểm tra kế hoạch rollback đúng thứ tự và từ chối sai thứ tự hoặc lệch định danh. Kết quả giao dịch ghi trên replica test ở lần trước được ghi riêng trong VOCABULARY_NORMALIZATION_REPORT.md.

## Giới hạn và điều kiện chặn

Đã rà soát auditVocabularyCurriculum.js, vocabularyPlan.js, migrateVocabularyCurriculum.js. Chỉ bulkWrite vocabularies theo _id, không upsert, chỉ $set trường thiếu hoặc $unset trường đã đối chiếu. Driver trực tiếp giữ timestamps. Giao dịch snapshot, majority, kiểm tra modifiedCount và trạng thái sau ghi trước commit. Hai tệp EJSON lưu riêng định danh trước mỗi pha, tạo độc quyền, không phải backup toàn nội dung. Không có lệnh cập nhật lịch sử hoặc cache trong migration.

**Không dựa vào audit định danh đơn lẻ.** Script không tự khóa ghi, không tự xác nhận đúng cluster, không kiểm tra archive đầy đủ hoặc chặn thay đổi chỉ ở nội dung sau snapshot. Nếu có thay đổi như vậy, script vẫn có thể sửa định danh của document đó. Cần giữ khóa ghi và chạy tests/vocabularySnapshot.js trước mỗi lần ghi hoặc đảo pha. Công cụ chỉ đọc, đối chiếu SHA-256 archive và toàn bộ BSON theo _id với manifest trước A, sau A hoặc sau B, bỏ qua thứ tự khóa cấp ngoài. Đã xác nhận before trên nguồn và thử dấu vân tay A/B trên fixture riêng. Khi không giữ được khóa ghi, **dừng**. Không dùng rollback tự động sau khi đã mở ghi mà chưa đối soát.

## Chuẩn bị PowerShell

Chạy từ thư mục dự án. MONGO_URI lấy từ cấu hình bảo mật hiện có, không hiện giá trị trong terminal hoặc truyền qua tham số dòng lệnh. Công cụ dùng tệp cấu hình tạm trong thư mục ACL riêng và xóa trong finally. Kiểm tra không còn connection.yaml nếu tiến trình bị ngắt. Dùng thư mục mới mỗi lần. Đường dẫn Tools dưới đây là bản tạm đã kiểm tra trên máy này. Nếu mất, chuẩn bị lại cùng phiên bản, xác minh checksum trước khi chạy.

```powershell
$ErrorActionPreference = 'Stop'
$scriptPath = 'src/scripts/migrateVocabularyCurriculum.js'
$tools = Join-Path $env:TEMP 'vocab-tools-100.20.1'
$env:MONGOD_BIN = Join-Path $tools 'mongod.exe'
$env:MONGO_TOOLS_BIN = Join-Path $tools 'mongodb-database-tools-windows-x86_64-100.20.1\bin'
$env:VOCAB_BACKUP_DIR = Join-Path $env:LOCALAPPDATA ('VocabularyBackups\' + (Get-Date -Format yyyyMMdd-HHmmss))
$backup = $env:VOCAB_BACKUP_DIR
New-Item -ItemType Directory -Path $backup | Out-Null
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
icacls $backup /inheritance:r /grant:r "*${sid}:(OI)(CI)F"
if ($LASTEXITCODE -ne 0) { throw 'ACL failed' }
$env:VOCAB_PREFLIGHT = '1'
$env:VOCAB_REUSE_ARCHIVE = '0'
```

Chạy từng lệnh riêng. Kiểm tra $LASTEXITCODE bằng 0 sau từng lệnh native, kể cả node. Nếu khác 0 hoặc test bị skip, dừng ngay. Không chạy tuần tự cả tài liệu. Các lệnh ghi ở dưới chỉ dành cho cửa sổ đã duyệt.

## 1. Backup

`node --test tests/vocabularyPreflight.test.js`

**PASS** Tạo mới archive chỉ vocabularies, manifest, liệt kê và restore được vào mongod tạm cổng 27964, đủ 3.719 bản ghi, so BSON và kiểm thử HTTP đạt. Ghi SHA-256 hai tệp bằng `Get-FileHash "$backup/vocabularies.gz","$backup/manifest.json"` vào nhật ký kiểm soát riêng. Lưu bản sao bảo mật ngoài máy và đối chiếu hash.

**FAIL** Không chuyển bước. Kiểm tra quyền đọc, phiên bản, dung lượng, ACL, cổng trống, tính nhất quán nguồn. Dùng thư mục mới và thử lại. Không nới phạm vi dump.

## 2. Dừng ghi Vocabulary

**PASS** Đã bật bảo trì, chặn CRUD, bulk, import, job nền và các tiến trình khác có thể ghi Vocabulary, đợi các yêu cầu đang chạy kết thúc. Chặn traffic học qua backend cũ trong lúc chuyển đổi vì sau A lesson Mimi có thể lẫn vào Minna. Ghi người chịu trách nhiệm và thời điểm khóa.

**FAIL** Hoãn migration nếu còn writer hoặc không xác minh được. Nếu snapshot thay đổi trước lúc khóa, làm lại bước 1 trong khi vẫn khóa.

## 3. Xác nhận database

Đối chiếu cluster, database và phiên bản backend với hồ sơ triển khai đã duyệt qua bảng quản trị. Xác nhận quyền giao dịch và ghi giới hạn vào vocabularies, dung lượng, cửa sổ bảo trì, bản backend cũ có thể khôi phục. Không suy ra đúng môi trường chỉ từ số ID.

```powershell
node src/scripts/auditVocabularyCurriculum.js
node $scriptPath backfill --dry-run
node tests/vocabularySnapshot.js before
```

**PASS** Kiểm tra before đạt, counts đúng phần bằng chứng, 0 liên kết hỏng, 0 xung đột, 3.055 thay đổi, 880 order và 10 section cần sao chép. Xác nhận người duyệt A.

**FAIL** Giữ bảo trì để đối soát. Không thay baseline hoặc tự gán nguồn. Nếu sai môi trường, dừng và xác minh lại cấu hình.

## 4. Chạy A sau phê duyệt riêng

`node $scriptPath backfill --apply --backup "$backup/A.ejson"`

**PASS** Commit thành công, A.ejson mới tồn tại, ghi nhận hash độc lập, 3.055 document cập nhật. Giữ trường cũ.

**FAIL** Không chạy B. Nếu timeout hoặc kết quả commit không rõ, so snapshot before và A để xác định trạng thái. Không suy ra commit chỉ vì có tệp backup. Không tái dùng tên tệp đã có.

## 5. Audit sau A

```powershell
node tests/vocabularySnapshot.js A
node $scriptPath backfill --dry-run
node $scriptPath cleanup --dry-run
```

**PASS** A khớp toàn bộ dữ liệu, lặp A còn 0, B dự kiến 880. Giữ 50 topic, sao chép đúng 10 section, không đổi order các unit 10 và 11. Tham chiếu hỏng và xung đột đều 0.

**FAIL** Dừng B, điều tra sai khác. Chỉ đảo A khi đủ điều kiện bước 11.

## 6. Kiểm tra API

**PASS** Trên backend ứng viên kết nối bản sao test sau A, so ID /api/vocab/lesson/1, /unit?unit=2, /unit?unit=11&n3Topic=料理の動詞 và /curriculum?source=mimi_kara&lesson=11. Nhóm 料理の動詞 có 10 từ thứ tự 836–845, response legacy ẩn lesson, curriculum ẩn ba trường cũ. Chạy GET/POST review, resume config cũ, quiz, cache, CRUD và bulk trên test. Kiểm tra frontend cũ trong môi trường test. Không chạy review hoặc ghi thử trên production khi đang khóa.

**FAIL** Giữ bảo trì, chặn B. Sửa và kiểm thử lại hoặc quay về A trước migration theo bước 11.

## 7. Chạy B sau phê duyệt riêng

Kiểm tra lại `node tests/vocabularySnapshot.js A` và hash A.ejson trước khi chạy.

`node $scriptPath cleanup --apply --backup "$backup/B.ejson"`

**PASS** Commit thành công, 880 document được xóa đúng ba trường cũ khi có. B.ejson riêng, ghi hash, giữ nguyên A.ejson.

**FAIL** So snapshot A/B, giữ cả hai tệp. Dừng nếu trạng thái không khớp. Không chạy lặp mù.

## 8. Audit sau B

```powershell
node tests/vocabularySnapshot.js B
node $scriptPath backfill --dry-run
node $scriptPath cleanup --dry-run
```

**PASS** B khớp toàn bộ dữ liệu. Cả hai dry-run còn 0. Không còn unit, n3Topic, n3Order. Đủ 3.719 ID, 664 chưa gán nguồn, 0 liên kết hỏng.

**FAIL** Không mở traffic. Kiểm tra sai lệch và chuyển bước 11 nếu đủ điều kiện.

## 9. Triển khai backend

**PASS** Đã duyệt đúng bản build đã test, tất cả instance chạy bản mới, health check đạt, chưa mở ghi. Giữ bản cũ sẵn sàng rollback.

**FAIL** Cô lập instance lỗi, duy trì bảo trì. Không cho backend cũ phục vụ dữ liệu A/B. Thực hiện bước 11 nếu không khắc phục được.

## 10. Kiểm tra hoạt động

**PASS** Kiểm tra đọc qua frontend cũ và endpoint mới, thống kê, lọc bài, thứ tự, mã lỗi và độ trễ. So lại snapshot B trước khi mở ghi. Sau khi người phụ trách chấp thuận mới mở traffic và theo dõi review, cache, CRUD qua hoạt động bình thường.

**FAIL** Đóng traffic, khóa lại writer, xác định đã có ghi mới chưa. Nếu có ghi mới, đối soát từng thay đổi trước khi quyết định khôi phục.

## 11. Rollback khi có lỗi

Xác minh khóa ghi, hash manifest, archive và từng EJSON với nhật ký. Chỉ chạy sau phê duyệt rollback. Nếu chưa commit A thì không đảo. Nếu chỉ commit A thì bỏ qua hai lệnh đầu.

```powershell
node tests/vocabularySnapshot.js B
node $scriptPath cleanup --apply --rollback "$backup/B.ejson"
node tests/vocabularySnapshot.js A
node $scriptPath backfill --apply --rollback "$backup/A.ejson"
node tests/vocabularySnapshot.js before
```

**PASS** Mỗi phép so đạt trước khi đảo bước kế tiếp. Đã trở lại đúng dữ liệu ban đầu, kiểm tra API backend cũ trước khi mở lại traffic.

**FAIL** Dừng ngay ở lần so lỗi, không ép ghi hoặc restore đè production. Giữ bằng chứng, khôi phục archive vào database cách ly và đối soát thay đổi phát sinh với người phụ trách dữ liệu.

## Điều kiện còn thiếu trước khi ghi

- Xác nhận môi trường đích, quyền ghi giao dịch, bản build, người duyệt và lịch bảo trì.
- Backup mới trong cửa sổ thực hiện, xác minh bản lưu bảo mật ngoài máy, khóa writer và chạy lại before sau khóa.
- Phê duyệt A. Chỉ duyệt B sau khi kiểm tra sau A và frontend cũ trên bản test đạt.
