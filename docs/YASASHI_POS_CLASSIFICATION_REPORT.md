# Yasashi N3 · Kết quả rà soát loại từ cuối cùng

Đã dùng lại [classification.json](../data/imports/yasashi/pos/classification.json), đối chiếu dạng mục từ của 222 trường hợp có sahenContext và xử lý 27 mục từng cần duyệt. Hai nhóm giao nhau ở 13 vị trí, tổng cộng 236 vị trí khác nhau. [review.json](../data/imports/yasashi/pos/review.json) là mảng rỗng. Không còn mục nào cần người dùng chọn nhãn.

**2.031 mục có enum, 2 mục chủ động bỏ partOfSpeech.** Hai liên thể từ ほんの (trang 126, bài 6.1, STT 81) và あらゆる (trang 208, bài 9.2, STT 74) bổ nghĩa trực tiếp cho danh từ. Enum hiện tại thiếu 連体詞. Giá trị null chỉ thuộc metadata. Khi chuyển đổi, bỏ hẳn thuộc tính này.

| Enum | Mục |
|---|---:|
| noun | 1.219 |
| verb_g_1 | 302 |
| verb_g_2 | 166 |
| verb_g_3 | 9 |
| adj_i | 71 |
| adj_na | 103 |
| adverb | 118 |
| conjunction | 2 |
| pronoun | 1 |
| interjection | 0 |
| expression | 0 |
| counter | 4 |
| prefix | 13 |
| suffix | 23 |
| Bỏ trường | 2 |
| **Tổng** | **2.033** |

## Dạng mục từ quyết định việc chia động từ

- Trong 222 trường hợp gốc trần, 201 nhãn N/Nする và 5 nhãn N/Aな/Nする là danh từ. 15 nhãn PT/Nする là phó từ diễn tả trạng thái hoặc cách thức. Mục 1.3 STT 44 thuộc adj_na vì dạng gốc biểu thị trạng thái bất tiện. Cờ sahenContext còn lưu cách dùng trong câu, không phải lệnh chia động từ.
- 477 mục V gồm 302 五段, 166 一段 và 9 động từ nhóm 3 hoàn chỉnh. Đã kiểm tra 9 dạng nhóm 3 đều có đuôi する trong sách. Không nối đuôi vào chữ chính hoặc cách đọc. Không đưa verb_g_3 vào phương án thay thế của gốc danh từ.
- Trong 477 mục có nhãn ghép, kết quả là 374 noun, 67 adj_na và 36 adverb. Hai mục trùng mặt chữ ở trang 180 STT 44 và 45 vẫn giữ hai chức năng khác nhau.

## Kết luận cho 27 mục đã duyệt

| Trang/STT hoặc nhóm | Quyết định | Căn cứ |
|---|---|---|
| 11 mục kết hợp できる và 1 mục kết hợp いたす | noun | Khả năng và cách nói khiêm nhường thuộc câu, mục từ chỉ là danh từ |
| 23/44 | adj_na | Tính chất của dạng gốc |
| 26/83 | prefix | Đứng trước số chỉ lượng xấp xỉ |
| 52/3 | noun | Chỉ tiền giấy, xuất hiện trong từ ghép mệnh giá |
| 73/71 | adverb | Nghĩa đầy đủ, bổ nghĩa mức độ |
| 76/16, 200/76 | noun | Danh từ thời gian có thể làm trạng ngữ |
| 105/21, 117/68, 168/1 | noun | Sự may mắn, một mạch và toàn bộ đều có cách dùng danh từ độc lập |
| 108/60, 109/62 | adverb | Gốc tượng thái, だ và にした thuộc cấu trúc câu |
| 198/54 | suffix | Mục từ chỉ thành tố sau trong tên ngày |
| 200/78 | adj_na | Dạng gốc chỉ trạng thái riêng biệt |
| 126/81, 208/74 | Bỏ trường | Liên thể từ |

## Cách kiểm tra

Tái sử dụng mã nguồn [bộ phân loại](../src/scripts/classifyYasashiPos.py) và dữ liệu đã có. Đối chiếu với [SudachiDict Core](https://github.com/WorksApplications/SudachiDict), cách đọc, nghĩa và câu cùng hàng trong [ấn bản đã khảo sát](YASASHI_PDF_ANALYSIS.md). Nhãn do quy tắc và đánh giá ngôn ngữ hỗ trợ, chưa được chấm theo một bộ đáp án độc lập. Kiểm thử trong [Python](../tests/test_yasashi_pos.py) và [Node](../tests/yasashiPos.test.js) xác nhận các trường hợp minh họa, enum, số lượng và khóa định danh. Xem [hướng dẫn dữ liệu](../data/imports/yasashi/README.md) để phân biệt tệp mẫu và kết quả chuyển đổi.