# Search Grammar V2

## Chuẩn hóa và nhận diện

src/services/grammarSearch.js giữ nguyên bản hiển thị, tạo bản tìm kiếm bằng NFKC, chữ thường, katakana sang hiragana, đ sang d, ō sang ou, ū sang uu, bỏ dấu tổ hợp trên Latin rồi NFC và chỉ giữ chữ/số. Không xóa dấu đục tiếng Nhật. Tiếng Việt và romaji cùng được đối chiếu qua từ khóa, không tự chuyển mọi chuỗi Latin thành kana. Không tự sinh cách đọc kanji.

buildIndex tính terms khi version thay đổi. Tìm trực tiếp trong RAM, quét một lần và giữ lý do có điểm cao nhất của mỗi key. /index cho phép frontend làm tương tự với phần từ khóa. /search có thêm ngữ cảnh và luật. Không cài thư viện, không đưa dictionary Kuromoji lên serverless. Chưa cần trie hoặc n-gram với tập hiện tại. Có thể bổ sung posting list khi đo thấy độ trễ tăng theo quy mô.

|type|Điểm gốc|Ý nghĩa|
|---|---:|---|
|pattern|120|Pattern sau chuẩn hóa|
|alias|110|Bí danh, romaji hoặc hình thức bỏ ký hiệu loại từ đầu|
|sentence|90 + tối đa 15|Độ dài đoạn khớp, ưu tiên cấu trúc dài|
|prefix, partial|83, 78|Đầu hoặc giữa pattern/alias|
|keyword, category|74, 70|Từ khóa biên tập, nhãn, nhóm, trình độ, số bài|
|meaning|65|Nghĩa Việt|
|fuzzy|45|Sai một lần chèn, xóa hoặc thay ký tự Latin trên alias, q dài 5–40|
|context|25|Giải thích hoặc ví dụ|

Khớp một phần trừ 2 điểm, tối thiểu 2 ký tự, context tối thiểu 3. Cụm Bài + số chỉ khớp trọn khóa bài để tránh Bài 4 lẫn 46. Một ký tự có thể trùng nhiều trợ từ. Score là thứ hạng nội bộ. Không suy ra xác suất hay vị trí nguyên văn từ matched.

Luật đóng do lập trình viên kiểm soát. Ví dụ りそう gợi ý thể thân ます trong 降りそう, るそう gợi ý thể thường trong 降るそう. Cụm ているところ khớp cả tiếp diễn và giai đoạn. Thể khả năng chỉ bắt một số dạng có tín hiệu rõ, không suy đoán mọi động từ đuôi える. Tổng quát hóa dựa trên ký tự liền trước có thể sai với tính từ bất quy tắc, câu dài và từ đồng hình. Dấu câu bị loại có thể nối nhầm hai mệnh đề. Không phải mọi mục đều có luật nhận diện câu. Bộ tìm kiếm chưa giải nghĩa toàn câu, chưa hỗ trợ mọi biến thể romaji hay lỗi chính tả.

## Đánh giá và mở rộng

Chạy `node --test tests/grammarV2.test.js`. tests/fixtures/grammar-search.txt dùng định dạng truy vấn, dấu | rồi danh sách key mong muốn cách nhau bằng khoảng trắng. Thêm ca dương, ca âm, kiểm tra họ mẫu cùng dạng và giữ thứ hạng của mẫu dài. Khi thêm cách viết, cập nhật aliases/keywords trong JSON rồi validate và import. Khi cần ngữ cảnh, thêm biểu thức an toàn theo key trong rules. Nếu đổi terms hoặc logic chuẩn hóa, tăng nhãn ETag trong router và phiên bản cache tương ứng ở frontend.

Kết quả tập nội bộ 43 truy vấn, 29/29 top 1 cho truy vấn một đáp án, 69/69 liên kết mong đợi có trong top 5. Bốn kiểm tra âm không trả key bị loại (địa điểm, hai nghĩa そう, và bắt buộc đối với ば). Không đo precision toàn tập. Có thêm kiểm tra thứ hạng mẫu dài, ký tự đặc biệt và rỗng. Đã sửa thiếu なければ và nakereba, bổ sung trọng số cho keyword rõ nghĩa so với nhãn rộng. Tập này cũng được dùng để điều chỉnh thuật toán nên không đại diện độ chính xác ngoài thực tế.

Benchmark Node cục bộ sau khi tạo index 161 mục, chạy 10 lượt × 43 truy vấn, p95 khoảng 0,60 ms trong lần chạy riêng. Không tính tải Mongo, HTTP, cold start, phân trang hay trình duyệt. Chưa đo Vercel thực tế.
