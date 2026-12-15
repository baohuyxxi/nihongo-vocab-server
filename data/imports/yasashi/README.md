# Yasashi N3 · Dữ liệu đối chiếu trước khi nhập

Chỉ các tệp `chapter-XX/lesson-YY.json` là mảng Vocabulary. Thư mục `pos/` lưu riêng kết quả phân loại và số trang. Dùng source, chapter, lesson và order để tìm dòng gốc. Bản minh họa cũ nằm ở `tests/fixtures/yasashi/`.

- Nguồn là [PDF đã xác nhận quyền sử dụng](<../../../docs/textbooks/Yasashi Sensei - Sach tu vung JLPT N3.pdf>). Dùng trang thực trong thân sách, bỏ bài tập và đáp án. Bộ đọc khóa đúng ấn bản bằng SHA-256.
- Giữ khối ví dụ Nhật và Việt của cùng hàng. Chỉ chuẩn hóa mã bộ thủ tương đương và dấu cách dàn trang. Không bổ sung ví dụ.
- Romaji được tạo từ kana, dùng cách viết Hepburn với nguyên âm dài viết thành chuỗi chữ. Giữ các cách đọc phân cách bằng ・ và chính tả trộn kana trong sách.
- Không có dữ liệu âm thanh, ảnh, video, tiếng Anh hay phiên âm Việt nên không xuất các trường này. Nếu không có âm Hán Việt thì hanViet là chuỗi rỗng.
- Hai liên thể từ không có enum tương ứng nên không xuất partOfSpeech ở chương 6 bài 1 STT 81 và chương 9 bài 2 STT 74. Cả hai mục vẫn có nghĩa và ví dụ.

## Kiểm tra ngoại tuyến

Chạy từ gốc dự án. Các lệnh dưới đây chỉ đọc, không gọi API và không kết nối MongoDB.

```powershell
node src/scripts/yasashiVocabulary.js --book
python src/scripts/prepareYasashi.py --verify data/imports/yasashi
```

Lệnh Node kiểm tra schema, khóa, POS, STT, số hàng từng bài và nội dung bộ dữ liệu. Lệnh Python đọc lại PDF và đối chiếu từng hàng, gồm cả cặp ví dụ. Môi trường Python dùng pdfplumber 0.11.9, SudachiPy 0.7.0 và SudachiDict-core 20261015. Không cần phân loại lại.

Bộ chuyển đổi chỉ cho phép xuất vào thư mục mới hoặc chưa có tệp bài học. Dùng `python src/scripts/prepareYasashi.py --authorized-output <thư-mục-mới>` khi cần tái tạo từ đúng bản PDF.