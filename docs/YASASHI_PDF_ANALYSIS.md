# Yasashi Sensei N3 · Khảo sát PDF và đề xuất dữ liệu

**Giai đoạn 1 · Chờ duyệt.** Xác nhận 9 chương, 26 bài, 2.033 mục đánh số. Chương 1–8 mỗi chương 3 bài, chương 9 có 2 bài. Quy tắc này khớp với `location()` trong `src/services/vocab/scope.js`. Không có bài 9.3. Chưa tạo JSON, script nhập hoặc dữ liệu bổ sung. Không kết nối MongoDB.

## 1. Tệp và cách kiểm tra

Tệp thực tế là [Yasashi Sensei - Sach tu vung JLPT N3.pdf](<textbooks/Yasashi Sensei - Sach tu vung JLPT N3.pdf>). Thư mục không có tên rút gọn `yasashi-sensei-n3.pdf`. Tệp 5.060.274 byte, SHA-256 `53db0634770c777ee80cb3089ebc73ee282e3bc2ad37f593bd5d29e5a05e17c2`. Mọi số trang bên dưới tính từ 1, kể cả bìa.

- Dùng Poppler kiểm tra số trang và xem ảnh các trang 2, 3, 193, 198. Dùng pdfplumber kiểm tra lớp chữ, tọa độ, cỡ chữ, kiểu chữ và màu trên toàn bộ 225 trang. Cả 225 trang có chữ, không thấy ảnh scan hoặc ký tự thay thế U+FFFD, không cần OCR.
- Trang 1 ghi quy mô và quy ước ký hiệu. Trang 2 là mục lục. Trang 3–209 gồm 181 trang bảng từ và 26 trang bài tập. Đáp án ở trang 210–225. Bắt đầu đáp án chương 1–9 lần lượt tại 210, 211, 213, 215, 217, 218, 220, 222, 224.
- **Không dùng số trang trong mục lục làm khóa.** Ví dụ mục lục ghi bài 1.2 ở trang 11 nhưng đó là bài tập 1.1. Bài 1.2 bắt đầu trang 12. Mục lục ghi đáp án bắt đầu ở trang 193, thực tế trang này là bài tập 8.3. Lấy tiêu đề trong thân sách và STT làm mốc.
- Đã đối chiếu từng chuỗi STT từ 1 tới số ghi ở đầu bài, đủ 26/26 bài, không đứt quãng hoặc trùng STT trong bài. Số mục là số hàng trong sách, có thể có từ đồng dạng hoặc nhiều chức năng.

## 2. Bản đồ trang đã đối chiếu

Mỗi ô bài ghi **trang bảng từ · số mục · trang bài tập**. Số mục cũng là số khối ví dụ Nhật–Việt kiểm đếm được.

| Chương | Bài 1 | Bài 2 | Bài 3 | Tổng mục |
|---|---|---|---|---:|
| 1 | 3–10 · 87 · 11 | 12–18 · 75 · 19 | 20–26 · 83 · 27 | 245 |
| 2 | 28–34 · 78 · 35 | 36–42 · 73 · 43 | 44–50 · 76 · 51 | 227 |
| 3 | 52–58 · 74 · 59 | 60–66 · 77 · 67 | 68–73 · 73 · 74 | 224 |
| 4 | 75–81 · 73 · 82 | 83–88 · 68 · 89 | 90–95 · 73 · 96 | 214 |
| 5 | 97–102 · 73 · 103 | 104–110 · 76 · 111 | 112–118 · 81 · 119 | 230 |
| 6 | 120–126 · 83 · 127 | 128–133 · 71 · 134 | 135–141 · 83 · 142 | 237 |
| 7 | 143–149 · 79 · 150 | 151–157 · 76 · 158 | 159–166 · 88 · 167 | 243 |
| 8 | 168–175 · 90 · 176 | 177–183 · 83 · 184 | 185–192 · 88 · 193 | 261 |
| 9 | 194–200 · 78 · 201 | 202–208 · 74 · 209 | — | 152 |
| **Tổng** | | | | **2.033** |

## 3. Cấu trúc từng bài và nhóm từ

Trang đầu ghi chương, bài và số mục. Các trang tiếp theo lặp tiêu đề bảng. Đầu nhóm có dải nền hồng, chữ đỏ. Nhóm có thể xuất hiện lại hoặc tiếp tục sang trang sau. Không đặt lại STT khi đổi nhóm hay trang.

| Cột | Nội dung và dấu hiệu phân tách |
|---|---|
| STT | Số thứ tự trong bài. Dùng làm order, không đánh số toàn sách |
| Từ vựng | Chữ chính đậm xanh, thường 15,1 pt, 41 mục dùng 12 pt. Cách đọc nhỏ màu xám phía trên nếu có |
| Hán Việt · Loại từ | Âm Hán Việt màu đỏ hoặc dấu gạch dài, ký hiệu loại từ màu xám phía dưới |
| Nghĩa | Nghĩa Việt in đậm, ký hiệu 例 màu đỏ, câu tiếng Nhật và bản dịch Việt in nghiêng. Nghĩa của từ và bản dịch ví dụ là hai trường khác nhau |

Có 9 tiêu đề nhóm quan sát được gồm danh từ, động từ, tính từ đuôi い, tính từ đuôi な, danh động từ, danh từ kiêm tính từ đuôi な, phó từ, hậu tố và từ khác. Nhãn cụ thể từng hàng có thể khác tên nhóm. Trang 198 có tiền tố trong nhóm từ khác. Không suy ra chủ đề của bài từ loại từ.

- 1.692 mục có cách đọc riêng và âm Hán Việt. 341 mục không có dòng cách đọc riêng và dùng dấu — ở vị trí Hán Việt. Trong 341 mục có 188 dạng katakana, 149 dạng hiragana, 4 dạng trộn kana tại trang 101 STT 61, trang 173 STT 74, trang 174 STT 75–76. Không tạo Hán Việt từ dấu gạch.
- 5 dòng cách đọc có dấu phân cách ・ tại trang 24 STT 51, 84 STT 12, 178 STT 16, 198 STT 53–54. Giữ chuỗi gốc và duyệt cách hiển thị trước khi tách biến thể.
- Tất cả 26 trang ôn tập có 3 phần gồm điền từ có thể cần chia dạng, nối từ với nghĩa và viết cách đọc. Loại cả bài tập lẫn đáp án khỏi nguồn ví dụ. Không lấy câu từ phần đáp án để bù chỗ trống.

## 4. Thống kê và kiểm tra ví dụ

| Chỉ số | Kết quả |
|---|---:|
| Tổng mục từ theo STT | 2.033 |
| Mục có ví dụ tiếng Nhật | 2.033 |
| Mục không có ví dụ | 0 |
| Mục có nhiều khối ví dụ độc lập | 0 |
| Ví dụ thiếu bản dịch Việt | 0 |
| Ví dụ OCR không chắc chắn | 0 vì không dùng OCR |
| Khối chứa hai câu kết thúc bằng 。 | 4 |
| Khối đối thoại gồm hai lượt trong ngoặc Nhật | 1 |

**Đơn vị đếm là khối 例 của một hàng.** Bốn khối hai câu ở trang 66 STT 76, 80 STT 68, 125 STT 72 và 172 STT 49. Đối thoại ở trang 181 STT 56. Trang 171 STT 47 dùng dấu cảm thán. Mỗi khối có một bản dịch đi kèm. Giữ trọn khối, không tách theo dấu câu. Có 54 khối tiếng Nhật và 19 bản dịch Việt xuống hai dòng. Không coi dòng thứ hai là ví dụ mới.

**Cách ghép và mức tin cậy.** Chỉ xét trang có bảng STT. Phân đoạn theo số ở cột trái tới trước STT kế tiếp, kiểm tra cột bên phải có đúng một dấu 例 đỏ ở x gần 305 pt, văn bản Nhật màu đen và phần dịch in nghiêng sau dấu. Cả 2.033 hàng đủ chữ chính, nghĩa, câu Nhật và bản dịch. Kiểm tra hình thức và vị trí không bảo đảm mọi bản dịch đều đúng về ngữ nghĩa.

| Đối chiếu từ với câu theo thứ tự ưu tiên | Mục |
|---|---:|
| Tìm thấy dạng chữ chính sau chuẩn hóa phục vụ so sánh | 1.557 |
| Chỉ khớp cách đọc riêng | 1 |
| Khớp khi bỏ ký tự cuối của dạng chữ chính dài ít nhất 2 ký tự | 442 |
| Chưa khớp qua ba phép thử | 33 |

Phép thử bỏ ký tự cuối chỉ dùng để sàng lọc, có thể khớp nhầm. Cần duyệt 476 hàng không khớp trực tiếp, ưu tiên 33 hàng cuối gồm 23 hậu tố, 8 động từ và 2 danh từ. Ví dụ cần xem lại ở trang 52 STT 3, nơi dạng mục từ và cách dùng trong từ ghép khác nhau. Không chuyển câu sang mục bên cạnh vì không tìm thấy mặt chữ. Khi nghi ngờ, đánh dấu chờ kiểm tra và chưa xuất hàng đó.

**Rủi ro Unicode khác với lỗi OCR.** 346 dạng chữ chính và 1.254 câu Nhật có ký tự trong vùng U+2E80–U+2FDF, gồm các bộ thủ có hình dạng gần giống chữ Hán thông thường. Chẳng hạn ⽂ và 文 có mã khác nhau. NFKC làm thay đổi 1.233 câu, không giải quyết mọi biến thể. Chỉ dùng NFKC và bỏ khoảng trắng ở bản so khớp tạm. Giữ nguyên chữ và dấu câu Nhật trong bản nguồn, chỉ nối dòng do dàn trang khi đã xác định chắc chắn. Không tự sửa ngữ pháp, thay chữ hoặc dịch lại. Đối chiếu ảnh trang nếu phân vân.

## 5. Đề xuất để duyệt trước khi tạo dữ liệu

Đã đối chiếu [báo cáo chuẩn hóa](VOCABULARY_NORMALIZATION_REPORT.md), [Vocabulary](../src/models/Vocabulary.js), [scope](../src/services/vocab/scope.js) và [CRUD](../src/services/vocab/vocab.crud.service.js). Đề xuất một mảng bản ghi chuẩn mỗi bài. Chưa sinh tệp JSON hoặc sao chép nội dung sách hàng loạt.

| Trường | Quy tắc đề xuất | Nguồn |
|---|---|---|
| source | Hằng yasashi | Quy ước backend |
| chapter, lesson, order | Số nguyên dương từ tiêu đề và STT. Vị trí đầu tiên là yasashi / 1 / 1 / 1 | Trực tiếp, chuyển sang số |
| kanji | Giữ nguyên dạng chữ chính có Hán tự, kể cả okurigana | Trực tiếp |
| hiragana, katakana | Dùng cách đọc có sẵn hoặc dạng chữ chính thuần kana tương ứng. Dạng pha trộn chuyển duyệt, không tự chuyển tự | Trực tiếp và phân loại kỹ thuật |
| defaultScript | Chọn theo dạng đọc thực có. Không dựa vào mặc định hiragana cho từ thuần katakana | Quy tắc hiển thị |
| meaning, hanViet | Giữ cả các nghĩa và dấu phân cách. Bỏ hanViet nếu là dấu — | Trực tiếp |
| section | Đề xuất giữ tên nhóm in trong bài, kể cả nhóm tiếp diễn qua trang. Không dùng làm bộ lọc Yasashi khi scope chưa hỗ trợ | Nhãn sách, gán theo bố cục |
| partOfSpeech | Chỉ gán khi ánh xạ duy nhất, giữ nhãn thô ở hồ sơ đối chiếu | Ánh xạ kỹ thuật |
| example.jp, example.vi | Một khối nguyên văn và bản dịch cùng hàng. Nếu thiếu dịch thì bỏ vi. Nếu không có ví dụ thì bỏ example | Trực tiếp |

Không tạo topic, romaji, phoneticVi, english, audio, image, video hoặc ví dụ AI nếu sách không cung cấp. Không dùng unit, n3Topic, n3Order. Không thêm trường nguồn trang vào Vocabulary.

**Loại từ.** 19 nhãn thô. Có 1.078 hàng ánh xạ trực tiếp qua N → noun, Aい → adj_i, Aな → adj_na, PT → adverb, tiền tố → prefix, hậu tố → suffix, liên từ → conjunction. Còn 477 hàng V không cho biết nhóm chia động từ, 477 hàng nhãn ghép có dấu / và 1 hàng liên thể từ. Đề xuất bỏ partOfSpeech ở 955 hàng này trong bản chuẩn cho đến khi duyệt, giữ nguyên nhãn trong hồ sơ đối chiếu. Không suy ra verb_g_1, verb_g_2 hoặc verb_g_3 từ V.

**Giới hạn ví dụ.** Schema chỉ chứa một đối tượng example với hai chuỗi jp và vi. Toàn bộ khối hiện quan sát được phù hợp. Nếu gặp nhiều ví dụ độc lập trong bản khác, lưu trọn danh sách cặp theo thứ tự ở hồ sơ đối chiếu bên ngoài model và tạm chặn xuất mục đó tới khi chọn ví dụ chính. Không nối tùy ý, không ghi đè và không nhân bản từ.

**Truy xuất nguồn.** Sau khi duyệt, đề xuất lưu dưới `data/imports/yasashi/` với 26 tệp bài dạng `chapter-01/lesson-01.json` và hồ sơ riêng `provenance/chapter-01/lesson-01.json`. Khóa nối gồm source, chapter, lesson, order. Hồ sơ chứa SHA-256 PDF, trang PDF tính từ 1, STT, khung tọa độ hàng và khối ví dụ theo điểm từ góc trên trái, nhãn gốc, trạng thái kiểm tra và nguồn từng trường. Phân biệt trích trực tiếp, ánh xạ kỹ thuật, suy luận và bổ sung AI. Không gửi hồ sơ đó vào API. Nếu được yêu cầu bổ sung AI về sau, giữ ở lớp riêng, không gắn nhãn trích sách.

## 6. Kiểm tra dự kiến sau khi duyệt

1. Kiểm đủ 26 bài và số mục theo bảng. Kiểm `location({source, chapter, lesson})`, order nguyên dương liên tục và duy nhất trong bài. Bulk Yasashi xác định ID theo vị trí khi có order. Không đổi STT khi lọc hàng chưa duyệt.
2. Kiểm meaning bắt buộc theo schema, chữ hiển thị và cách đọc dùng được theo tiêu chí tập dữ liệu. Kiểm enum, kiểu chuỗi, trường lạ trước khi Mongoose có thể bỏ chúng. Dùng validate ngoại tuyến, không gọi CRUD hoặc kết nối DB.
3. Cảnh báo trùng sau chuẩn hóa chỉ để so sánh. Có 2.021 dạng chữ chính phân biệt, 12 nhóm lặp. Nếu xét thêm cách đọc riêng có 2.024 cặp phân biệt, 9 nhóm lặp. Trong cùng bài có cặp trang 180 STT 44–45, khác loại từ Aな và PT. Giữ cả hai. Không tự gộp hoặc loại bỏ khi trùng mặt chữ.
4. Kiểm mỗi ví dụ cùng hàng, trang và khóa nguồn. Đối soát các dòng gãy, nhiều câu, ký tự đặc biệt và các trường hợp không khớp trực tiếp. Thiếu bằng chứng thì chờ duyệt. Không bù dữ liệu.
5. Trang 1 ghi tài liệu dành cho học viên lớp Yasashi Sensei. Tệp hiện có chưa xác nhận phạm vi quyền sao chép và phân phối lại. Chỉ tiến hành trích hàng loạt khi được xác nhận quyền phù hợp với mục đích sử dụng.

**Cần duyệt** cách dùng section cho nhóm, cách giữ 955 nhãn chưa ánh xạ, xử lý dạng đọc hỗn hợp, lưu một khối ví dụ với hồ sơ nguồn tách riêng và phạm vi quyền sử dụng.
