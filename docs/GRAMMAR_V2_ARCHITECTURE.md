# Kiến trúc Grammar V2

## Biên giới

Express nạp src/routes/grammarV2.routes.js tại /api/grammar/v2 trước /api/grammar. Router chặn 404 trong V2 để V1 không xử lý nhầm ID. Không đổi server, vercel.json, kết nối hay API cũ. Model riêng dùng chung Mongoose connection, tắt autoCreate/autoIndex. CLI quản lý index V2. Backend không cần đọc file PDF, JSON hay từ điển token hóa khi phục vụ request.

|Model / collection|Vai trò|Index ngoài _id|
|---|---|---|
|GrammarV2 / grammar_v2|Một nghĩa cho một key, ví dụ và bảng chia nhúng|unique key, jlpt + key, categories, groupKey|
|GrammarCurriculum / grammar_v2_books|Sách với mảng nodes có thứ tự và đường dẫn phân cấp|unique key|
|GrammarCurriculumEntry / grammar_v2_entries|Vị trí nối book + node với grammar|unique book + node + grammar, unique book + node + order, grammar|
|GrammarComparison / grammar_v2_comparisons|Bài phân biệt nhiều nghĩa theo members|unique key|
|GrammarRevision / grammar_v2_versions|Một bản ghi key current, version SHA-256|unique key|

Chi tiết field ở [hướng dẫn dữ liệu](GRAMMAR_DATA_GUIDE.md). Mỗi model có timestamps và _id MongoDB riêng. Khóa công khai ổn định là key. Cùng một pattern có thể khác nghĩa. Ví dụ teiru.now, teiru.state và teiru.habit cùng groupKey teiru. teiru.state xuất hiện ở 15, 29, 30. JLPT là nhãn biên tập trên từng mục. Không có phép suy ra từ tên sách trong API.

## Ghi nhất quán

CLI và API quản trị dùng chung merge, validate, publish. Đọc toàn bộ V2 để kiểm tra cả liên kết ngoài batch, chặn chu trình requires. Upsert theo khóa logic, không ghi lại hàng không đổi. Khi đổi thứ tự, chuyển tạm các vị trí thay đổi ra ngoài dải đang dùng trong cùng transaction để tránh va chạm unique. Chỉ ghi phiên bản mới cùng transaction với nội dung. MongoDB cần hỗ trợ transaction. Request quản trị kèm phiên bản hiện tại để chống ghi đè. Không có cơ chế ghi dự phòng khi transaction lỗi. Tất cả dữ liệu được ghi là nội dung công khai, không lưu nháp, tài khoản hay bí mật trong payload.

## Đọc

Mỗi GET đọc một bản ghi phiên bản nhỏ. Cold start lấy bốn tập dữ liệu lần lượt, xác nhận version chưa đổi, xây index và ánh xạ vị trí. Các request đồng thời trong một instance dùng chung Promise. Nếu đổi phiên bản trong khi tải, trả 503 để thử lại. Nếu RAM bị thu hồi, instance sau tự nạp lại. Không dùng cache RAM làm nguồn xác thực. Không có N+1 theo bài. /version và /index hỗ trợ ETag. Ghi trực tiếp ngoài cơ chế publish sẽ làm cache cũ, tránh sửa thủ công trong Atlas.

Với 161 mục, quét index chuẩn hóa trong RAM đơn giản và dễ đo. Khi tăng số sách cần đo lại cold start, tải mạng của snapshot và p95. Nếu tăng đáng kể có thể phân đoạn theo nguồn hoặc dùng inverted index. Chưa cần dịch vụ tìm kiếm ngoài, collection review hay bảng riêng cho mỗi dạng chia.

## Mở rộng

Thêm sách qua nodes và entries. Bảng chia là rows trong mục tham khảo, tránh triển khai bộ chia tự động cạnh tranh với Vocabulary. Cho tiến độ cá nhân, frontend lưu cục bộ theo tài khoản và key, kèm version để đối chiếu thay đổi. Chưa có định danh người học trong V2. Không dùng document tiến độ toàn cục. Trong thời gian chuyển đổi, giữ client cũ trên V1. Nếu cần quay lại, chuyển client về V1, dừng ghi V2, giữ năm collection để điều tra. Không restore toàn DB dùng chung.
