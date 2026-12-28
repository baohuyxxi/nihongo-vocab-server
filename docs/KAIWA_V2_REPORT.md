# Kaiwa V2 · Báo cáo backend

## Sự cố tạo phiên

Đối chiếu src/pages/Kaiwa/useKaiwaPractice.js và src/services/kaiwaApi.js ở repo frontend bên cạnh. Client gửi POST /api/kaiwa/practice-sessions với { textbook, lessons, source: "all", limit, shuffle }. Đây là hợp đồng từ mã nguồn, chưa có bản ghi request của người dùng gặp lỗi.

Trên nihongo-vocab-server.vercel.app, GET /api/kaiwa/questions/stats?textbook=minna_1 trả 200. POST với textbook minna_1, lessons [9007199254740991] ngoài giáo trình, source all, limit 10, shuffle false trả 500, success false, message "Server error". Kết quả thống kê không có totalQuestions như bản local. Chưa truy cập được Vercel Function Logs, revision triển khai và cấu hình Atlas nên chưa thể khẳng định stack trace production. Chưa deploy hoặc import lên production.

Ở HEAD trước thay đổi, createSession đọc const lessons trước khi khởi tạo, gây ReferenceError trước truy vấn với cả hai chế độ shuffle. availableLessons và shuffle cũng chưa khai báo. Nhánh không trộn gọi findQuestions thừa tham số khiến source bị dùng làm limit. Bản sửa có sẵn trong working tree khi bắt đầu đã tách selectedLessons, dùng distinct cho all, khai báo shuffle và truyền đúng filter, size. Đã giữ lại, bổ sung kiểm tra dữ liệu lỗi và kiểm thử. Phạm vi rỗng nay trả 404. Dữ liệu thiếu câu tiếng Nhật hoặc lesson sai trả 422.

Express 5 → routes/index.js → kaiwa.routes.js (handler HTTP) → kaiwa.service.js và kaiwaAdmin.service.js → Mongoose. Không có controller riêng. JSON lỗi trả 400, quá lớn trả 413. API admin dùng x-admin-key và ADMIN_API_KEY. MongoDB dùng MONGO_URI. Local kết nối trước listen, PORT mặc định 6000. Vercel tái sử dụng kết nối và chia sẻ promise khi khởi động, trả 503 nếu kết nối thất bại. Log JSON không ghi body, token hay URI. Sau deploy cần kiểm tra log theo thời điểm request, xác minh 404 ngoài phạm vi và 201 với bài có dữ liệu trong môi trường đã được phép ghi.

## Hợp đồng dưới /api/kaiwa

- GET /questions hỗ trợ textbook, lesson, lessons=1,3, from=1&to=5, q, topic, version, difficulty, source và limit tối đa 50. Dùng từng khoảng nhỏ để đọc cả ngân hàng. GET /questions/:id và /questions/stats?textbook=minna_1. Thống kê gộp minna vào textbookCount. Legacy thiếu version vẫn hiện khi không lọc version.
- GET /dialogues theo textbook, lesson, level và GET /dialogues/:id. Duy trì unique index textbook + lesson, nên chưa thể thêm hội thoại custom thứ hai vào cùng bài đã có hội thoại. Cần migration index riêng nếu mở rộng.
- POST /admin/questions, /admin/questions/bulk, /admin/dialogues. PATCH và DELETE /admin/questions/:id hoặc /admin/dialogues/:id chỉ áp dụng custom. DELETE API vô hiệu hóa. POST /questions/:id/suggested-answers dùng Idempotency-Key. Custom là nội dung chung do admin quản lý, chưa có định danh từng học viên. CLI cũ kaiwaAdmin.js vẫn có delete vật lý, không dùng để nâng cấp.
- POST /practice-sessions tạo UUID và accessToken mới, lessons là mảng 1–50 bài hoặc "all", limit 1–50 hoặc "all" (tối đa 1000 câu, kiểm tra kích thước snapshot BSON 3,5 MB). GET /practice-sessions/:id để resume bằng Bearer token. PATCH cùng đường dẫn với questionId, userAnswer, selfAssessment known/retry. POST thêm /complete, /cancel hoặc /retry. Retry tạo phiên riêng từ các câu cần luyện lại.
- Server lưu hash token, snapshot, thứ tự, config, tiến độ, câu trả lời và trạng thái 30 ngày từ startedAt. Optimistic concurrency xử lý ghi đồng thời, xung đột 409. Client cần giữ sessionId và token để reload, tự giữ bản nháp, audio và trạng thái hiển thị. Không thể dò phiên từ tài khoản khi mất token.

## Ngân hàng và kiểm định

data/imports/kaiwa/minna-v2.json dùng KaiwaQuestion, source minna, version 2, textbook minna_1, lesson, order, topic, grammarTags, difficulty, question, suggestedAnswers và followUps có thể trỏ đến id đáp án. Giữ source textbook và custom cũ. Không cần chuyển đổi hay xóa bản ghi cũ. KaiwaDialogue.rolePlay chứa title, scenario, description, level, roles, learningObjectives, vocabulary, grammar, dialogueFlow, evaluationCriteria. Chưa có AI nhập vai.

Bài 01–25, mỗi bài 5 câu trong DB thử, tổng 125. Từng bài đã kiểm tra bằng truy vấn riêng. 254 đáp án gồm 125 short, 125 natural và 4 extended. Có 6 câu tiếp nối. Production nhập 0 câu ở tất cả các bài. Bản nguồn isActive=false.

Đã kiểm tra schema, số lượng, thứ tự, ký tự hiragana (cho phép dấu kéo dài), trường bản dịch, tham chiếu và trùng reading sau chuẩn hóa. Đã rà sơ bộ mẫu câu khi soạn. Trước khi duyệt cần người có chuyên môn đối chiếu từng bài với đúng ấn bản Minna, nhất là từ mới và cấu trúc học sau, đọc thành tiếng, đối chiếu jp với reading và nghĩa Việt, kiểm tra độ tự nhiên, đáp án và câu tiếp nối phù hợp, trùng ý giữa các bài. Không coi validation tự động là chứng nhận ngôn ngữ.

## Vận hành

1. Chạy node src/scripts/kaiwaV2.js validate để xem SHA-256 nội dung. Chỉ đặt KAIWA_APPROVED_SHA256 bằng digest đã được duyệt sau khi kiểm định ngôn ngữ.
2. Đặt KAIWA_ADMIN_MONGO_URI trỏ đúng database có tên rõ ràng. Script đọc biến môi trường của tiến trình. Chạy node src/scripts/kaiwaV2.js backup LABEL với nhãn mới. Bảo vệ backups/kaiwa/LABEL vì có dữ liệu phiên. Backup EJSON ba collection kèm checksum, không gồm index, không đảm bảo snapshot đồng thời giữa các collection. Nên tạm dừng ghi khi sao lưu.
3. Chạy node src/scripts/kaiwaV2.js import LABEL. Kiểm tra manifest, đích và checksum trước ghi. ID ổn định theo bộ sách, nguồn, phiên bản, bài và thứ tự. Chỉ thêm bằng $setOnInsert, kích hoạt bản đã duyệt. Nếu nội dung hiện có khác, dừng để rà soát. Bulk có thể ghi một phần nếu gián đoạn, chạy lại cùng bản để bổ sung phần thiếu. Kiểm tra inserted, unchanged và thống kê từng bài.

## Kiểm thử

PowerShell với MongoDB cục bộ trên 127.0.0.1:27017

```powershell
$env:KAIWA_TEST_LOCAL_MONGO='1'
node --test tests/kaiwa.integration.test.js tests/kaiwaV2.test.js
```

5/5 đạt, không bỏ qua. Bao gồm HTTP, quyền admin, custom, dữ liệu rỗng/sai, lọc và trộn, tạo, lưu, resume sau restart, retry, hoàn thành, hủy, ghi đồng thời, backup, từ chối import khi thiếu duyệt, import 125 rồi chạy lại thêm 0. Database tạm được dọn sau test. Thử riêng VERCEL=1 với cổng MongoDB cục bộ không hoạt động trả JSON 503. Chưa có kiểm thử end-to-end bản sửa trên Vercel.

src/services/kaiwaEvaluation.service.js cung cấp createEvaluator(provider), nhận question, expectedAnswers, userAnswer, lesson, vocabularyContext, grammarContext và speechRecognition tùy chọn. Kiểm tra kiểu kết quả, tách transcriptionFeedback khỏi phản hồi ngôn ngữ. Chưa gắn provider, key hoặc endpoint. Thiếu provider trả lỗi service 503, không chấm giả.
