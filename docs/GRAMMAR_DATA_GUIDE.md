# Biên tập và xuất bản Grammar

Nguồn chuẩn nằm trong data/grammar. Bốn file JSON UTF-8 đều là mảng. Tên trường phân biệt hoa thường, dùng chuỗi trim, khóa khớp ^[a-z0-9][a-z0-9.-]{0,89}$. Mọi trường liệt kê dưới đây bắt buộc trừ chỗ ghi tùy chọn. Truyền cả mảng rỗng để có một biểu diễn cố định. Không truyền _id, timestamps hay trường ngoài schema.

- **items.json** dùng key ổn định theo nghĩa, pattern hiển thị, groupKey, jlpt N5 đến N1, meaning, explanation, romaji dạng chuỗi. categories và formations là mảng chuỗi có ít nhất một phần tử. aliases, keywords, notes, requires, related là mảng chuỗi. Hai mảng cuối chứa key khác đang tồn tại. Không tạo vòng requires. rows là mảng {label,form} phục vụ bảng dữ kiện. examples có ít nhất một {jp,vi}, tùy chọn hiragana, grammarHighlight là đoạn con của jp và segments gồm {text,reading?}. Ghép text phải đúng jp. Ghép reading thay cho text khi có phải đúng hiragana nếu khai báo. Xem tokoro.after. Chưa chắc cách đọc thì bỏ phân đoạn. Không dùng pattern làm key, không đổi key khi chuyển bài.
- **books.json** có key, title và nodes. Thứ tự mảng là thứ tự đọc. Mỗi node có key duy nhất trong sách, title, path là mảng nhãn từ ngoài vào trong và pages là [] hoặc [trang đầu,trang cuối] tính từ 1. Có thể dùng key w1-d2 và path ["Tuần 1"] hoặc c2-l3 và path ["Chương 2"]. Không cần sửa schema.
- **entries.json** có book, node, grammar dạng key, order là số nguyên 1…n liên tục trong node. Cùng một nghĩa được dùng ở nhiều node. Lặp lại trong cùng node cập nhật order. Không đưa một nghĩa vào bài chỉ vì nó xuất hiện trong ví dụ.
- **comparisons.json** có key, title, contrast, members gồm ít nhất hai key phân biệt. Nội dung nhóm là điểm khác, ví dụ đi kèm lấy từ từng member. Không dùng quan hệ vòng để thay thế bảng so sánh.

## Sách và bài mới

1. Chọn mã sách có ấn bản. Thêm node theo thứ tự. Nếu chỉ thêm bài vào sách cũ, giữ tất cả node khác. Sách N3/N2/N1 dùng cùng cấu trúc. Gán nhãn theo từng nghĩa và duyệt riêng.
2. Tìm key hiện có trước khi biên soạn lại. Nếu trùng nghĩa thường chỉ thêm entry. Riêng n3-notes giữ key độc lập theo sách, kể cả mẫu đã có ở Minna. Nếu khác sắc thái và điều kiện dùng, tạo mục riêng và liên kết bằng groupKey. Soạn câu mới, bản dịch và nghĩa tiếng Việt. Tự học có thể thêm item chưa gắn bài.
3. Chạy validation rồi dry run. Với dữ liệu hoàn toàn mới có phụ thuộc chéo, nhập toàn bộ cùng lúc. Phạm vi hẹp yêu cầu các khóa ngoài phạm vi đã tồn tại. Scope bài dùng cả --book và --lesson, cập nhật node và item thuộc bài đó. Một item dùng chung thay đổi ở mọi sách. Import cả sách cũng nhập nhóm so sánh có key bắt đầu bằng mã sách kèm dấu chấm và toàn bộ thành viên thuộc sách. Nhóm khác dùng import toàn bộ hoặc admin.
4. So khớp DB và số thay đổi dự kiến trước khi apply. Chạy audit sau cập nhật. CLI đọc cả bộ nguồn. Test hồi quy kiểm tra Minna riêng. Đồng bộ thay đổi từ admin về JSON trước lần import tiếp theo vì cùng key sẽ bị cập nhật theo file.

```sh
node src/scripts/grammarV2.js
node src/scripts/grammarV2.js --dry-run
node src/scripts/grammarV2.js --dry-run --book minna-2
node src/scripts/grammarV2.js --dry-run --book minna-2 --lesson 46
node src/scripts/grammarV2.js --backup
node src/scripts/grammarV2.js --apply
node src/scripts/grammarV2.js --audit
```

Không cờ là offline. --backup sao lưu V1. Dùng --backup-v2 để lưu dữ liệu và index của cả năm collection V2 vào backups/grammar. --apply hỗ trợ hai cờ phạm vi như dry run, tự sao lưu V2 và tạo index V2 trước transaction. --audit đọc lại V2, đối chiếu hash, replay dry run và index. CLI chỉ chấp nhận nihongo_vocab. Các phép merge không xóa hàng khi bỏ khỏi JSON. Thay đổi key, chuyển sang node khác kèm xóa vị trí cũ hoặc thu hồi nội dung cần quy trình riêng, không tự động xóa. Sao lưu V1 không thay thế backup V2 trước khi sửa hàng loạt. Lưu riêng JSON và version đã duyệt.
