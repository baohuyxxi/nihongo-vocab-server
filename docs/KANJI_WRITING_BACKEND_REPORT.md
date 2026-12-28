# Luyện viết Kanji Yasashi N3

## Audit và phạm vi bàn giao

Đã giải nén docs/KanjiWriting-Backend.zip và đọc PROMPT_BACKEND_KANJI_WRITING.md, KANJI_WRITING.md cùng kanji-writing-backend.patch. Trước khi sửa, git apply --reverse --check thành công và git apply --check thất bại trên cả ba tệp vì workspace đã có patch. Không áp dụng lại.

- src/models/KanjiReviewHistory.js đã có mode writing, kanjiIds, revision và results tùy chọn. Giữ nguyên. Dùng unique index sessionKey và TTL expiresAt hiện có.
- src/services/kanjiReview.service.js giữ nhánh Writing của patch, bổ sung kiểm tra ID và chuyển ObjectId lưu trong MongoDB về chuỗi trước khi chuẩn hóa cấu hình resume.
- src/services/kanjiWriting.service.js bổ sung kiểm tra UUID, ID, limit, revision, dữ liệu hoạt động, mảng nghĩa và cách đọc, chọn ngẫu nhiên không lặp, kiểm tra lại khi phiên hết hạn hoặc bị TTL xóa trong lúc ghi.
- tests/kanjiWriting.test.js bổ sung test đầu vào và HTTP trên MongoDB cục bộ.

Hai tệp cuối chưa được Git theo dõi khi kiểm tra. Cần đưa cả hai vào commit cùng model và review service. Không cần migration hoặc biến môi trường runtime mới. Khi phát hành cần có hai index nói trên và backend hỗ trợ Writing trước khi bật giao diện. Không tự deploy.

## API và frontend

src/routes/index.js gắn kanjiCurriculum.routes tại /api/kanji-curriculum và kanjiReview.routes tại /api/kanji. Controller trả success và metadata ở cấp gốc, nội dung ở data. Đã đối chiếu useYasashiKanji, useWritingSelection, kanjiCurriculum.service, writingSession, WritingReview và checkWriting của frontend.

- GET /api/kanji-curriculum và GET /api/kanji-curriculum/entries giữ nguyên. lessonEntries lọc theo từng cặp chapter, lesson. Writing cần Kanji active, nghĩa cho meaning, cách đọc cho reading và cả hai cho combined.
- POST /api/kanji/review-session tạo hoặc dùng lại phiên theo UUID trình duyệt và cấu hình chuẩn hóa. Giữ tất cả kanjiIds đã loại trùng, chỉ giới hạn hàng đợi. Resume bằng riêng reviewId trả lại thứ tự còn lại, progress, results và revision kể cả khi đã hoàn thành. clientId dùng phân tách lúc tạo, không xác thực người sở hữu khi resume. Cần giữ riêng reviewId.
- POST /api/kanji/review-session/complete ghi có điều kiện theo ID, trạng thái, hạn và revision. failed và improve giữ câu. good và ungraded chuyển câu. ungraded không tăng số lần thử hoặc số lần đạt. completed trong phản hồi ghi cho biết đã chuyển câu, progress.completed cho biết đã hết phiên. Lưu kết quả tổng hợp do trình duyệt chấm, không lưu nét thô. Payload sai trả 400, không tìm thấy trả 404, xung đột trả 409, hết hạn còn trong DB trả 410.
- Không cần sửa frontend theo hợp đồng hiện tại. Các phiên cũ chỉ lưu cục bộ vẫn do frontend quản lý.

## Kiểm thử cục bộ

MongoDB tại 127.0.0.1:27017. Test tạo database ngẫu nhiên, nạp dữ liệu thật bằng kế hoạch import Yasashi chương 1 bài 3 và chương 2 bài 1, lấy ID 洗 và 泊 qua HTTP rồi dọn database tạm. Không dùng MONGO_URI production.

```powershell
$env:KANJI_WRITING_LOCAL='1'
$env:KANJI_RESTORE_TEST='0'
node --test tests/kanjiReview.service.test.js tests/yasashiKanji.test.js tests/kanjiWriting.test.js
```

18 đạt, 0 lỗi, 1 bỏ qua. Đã kiểm tra ba hướng, limit, ID ngoài bài, tách thiết bị, tạo đồng thời, hai lần ghi cùng revision, sai câu, tải lại, điểm tích lũy, thiếu mẫu, hoàn thành, tạo lại và hết hạn. Kiểm tra TTL qua index và thời điểm hết hạn, không chờ bảy ngày. Flashcard, Quiz, Typing chạy qua HTTP trên Yasashi và một bản ghi week/day tạm dùng từ thật để kiểm tra Sou Matome.

Test khôi phục Sou trước và sau import yêu cầu replica set kanjitest riêng với dữ liệu khôi phục, chưa chạy. Chưa chạy trình duyệt Chrome/WebKit hoặc kiểm thử trên máy chủ. Không sửa dữ liệu gốc.
