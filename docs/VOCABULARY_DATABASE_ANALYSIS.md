# Khảo sát MongoDB trước khi chuẩn hóa Vocabulary

**Khuyến nghị** — Giữ riêng topic và n3Topic. Sao chép nguyên số n3Order sang order cho 880 từ có unit sau khi đối soát. Chưa gán nguồn cho 664 từ chỉ có topic. Không đánh số lại theo từng unit.

Đọc lúc 18:34:54 15/12/2026 (UTC+7). Dùng cấu hình hiện tại như src/config/db.js, driver MongoDB trực tiếp. Chỉ đếm, đọc projection và liệt kê index. Không khởi động Express/Mongoose, không chạy script. Các collection được đọc nối tiếp, không phải snapshot giao dịch. Số liệu có thể đổi khi người dùng khác ghi hoặc TTL chạy.

Đối chiếu [báo cáo backend](VOCABULARY_BACKEND_ANALYSIS.md), mục 3, 7–12 và 16. Tên giáo trình dưới đây là cách gọi theo quy ước dự án. Cơ sở dữ liệu chưa có nhãn nguồn xác nhận xuất xứ.

## 1. Độ phủ trường định danh

**3.719 document** trong vocabularies. Có trường tính cả null và chuỗi rỗng. Hợp lệ về hình thức nghĩa là số BSON nguyên dương an toàn hoặc chuỗi có nội dung. Không suy ra giá trị đúng giáo trình từ kiểu dữ liệu. Khác gồm sai kiểu, chuỗi trắng hoặc số ngoài tiêu chí.

| Trường | Có trường | Missing | Null | Chuỗi rỗng | Hợp lệ | Khác | Kiểu khi có |
|---|---|---|---|---|---|---|---|
| lesson | 2175 | 1544 | 0 | 0 | 2175 | 0 | Int32 × 2175 |
| unit | 880 | 2839 | 0 | 0 | 880 | 0 | Int32 × 880 |
| topic | 714 | 3005 | 0 | 0 | 714 | 0 | string × 714 |
| n3Topic | 10 | 3709 | 0 | 0 | 10 | 0 | string × 10 |
| n3Order | 880 | 2839 | 0 | 0 | 880 | 0 | Int32 × 880 |
| source | 0 | 3719 | 0 | 0 | 0 | 0 | — |
| chapter | 0 | 3719 | 0 | 0 | 0 | 0 | — |
| order | 0 | 3719 | 0 | 0 | 0 | 0 | — |

## 2. Tổ hợp và mẫu định danh

Bảng đầu phân hoạch theo cả tám trường hợp lệ. Bảng sau dùng điều kiện giao, có thể trùng hàng. “Chỉ” trong bảng sau loại trừ cả bảy trường còn lại. Mẫu lấy tối đa ba bản ghi đầu mỗi nhóm, không lấy nội dung từ.

| Tổ hợp chính xác | Số từ | Mẫu |
|---|---|---|
| lesson | 2175 | `_id=696a2dbe2e80f88ba87c02f1, lesson=1`<br>`_id=696a2dbe2e80f88ba87c02f2, lesson=1`<br>`_id=696a2dbe2e80f88ba87c02f3, lesson=1` |
| topic | 664 | `_id=69d8e5f98c12f90349c11a9d, topic=numbers`<br>`_id=69d8e5f98c12f90349c11a9e, topic=numbers`<br>`_id=69d8e5f98c12f90349c11aa2, topic=numbers` |
| unit + n3Order | 820 | `_id=6aeeb629549752292fcfe148, unit=1, n3Order=1`<br>`_id=6aeeb629549752292fcfe14d, unit=1, n3Order=6`<br>`_id=6aeeb629549752292fcfe15b, unit=1, n3Order=20` |
| unit + n3Topic + n3Order | 10 | `_id=6aeef624549752292fcfe47d, unit=11, n3Topic=料理の動詞, n3Order=839`<br>`_id=6aeef624549752292fcfe483, unit=11, n3Topic=料理の動詞, n3Order=845`<br>`_id=6aeef624549752292fcfe47f, unit=11, n3Topic=料理の動詞, n3Order=841` |
| unit + topic + n3Order | 50 | `_id=6aeebc0e549752292fcfe20c, unit=2, topic=連用名詞, n3Order=223`<br>`_id=6aeebc0e549752292fcfe20e, unit=2, topic=連用名詞, n3Order=225`<br>`_id=6aeebc0e549752292fcfe210, unit=2, topic=連用名詞, n3Order=227` |

| Điều kiện | Số từ | Mẫu |
|---|---|---|
| Chỉ lesson | 2175 | `_id=696a2dbe2e80f88ba87c02f1, lesson=1`<br>`_id=696a2dbe2e80f88ba87c02f2, lesson=1`<br>`_id=696a2dbe2e80f88ba87c02f3, lesson=1` |
| Chỉ unit | 0 | — |
| Chỉ topic | 664 | `_id=69d8e5f98c12f90349c11a9d, topic=numbers`<br>`_id=69d8e5f98c12f90349c11a9e, topic=numbers`<br>`_id=69d8e5f98c12f90349c11aa2, topic=numbers` |
| lesson + topic | 0 | — |
| unit + topic | 50 | `_id=6aeebc0e549752292fcfe20c, unit=2, topic=連用名詞, n3Order=223`<br>`_id=6aeebc0e549752292fcfe20e, unit=2, topic=連用名詞, n3Order=225`<br>`_id=6aeebc0e549752292fcfe210, unit=2, topic=連用名詞, n3Order=227` |
| unit + n3Topic | 10 | `_id=6aeef624549752292fcfe47d, unit=11, n3Topic=料理の動詞, n3Order=839`<br>`_id=6aeef624549752292fcfe483, unit=11, n3Topic=料理の動詞, n3Order=845`<br>`_id=6aeef624549752292fcfe47f, unit=11, n3Topic=料理の動詞, n3Order=841` |
| lesson + unit | 0 | — |
| topic + n3Topic | 0 | — |
| Không định danh | 0 | — |
| Chỉ unit nếu bỏ qua n3Order | 820 | `_id=6aeeb629549752292fcfe148, unit=1, n3Order=1`<br>`_id=6aeeb629549752292fcfe14d, unit=1, n3Order=6`<br>`_id=6aeeb629549752292fcfe15b, unit=1, n3Order=20` |

## 3. Nhóm lesson · ứng viên Minna

Có 2.175 từ thuộc 50 bài từ 1 đến 50, toàn bộ là BSON Int32. Không thiếu số bài trong dải quan sát, không có số âm, 0, số lẻ, giá trị ngoài 1–50 hay sai kiểu. Trường vắng mặt ở các nhóm khác không được tính là lỗi. Dải này là kết quả quan sát, schema không áp min/max.

| Bài | Số từ | Bài | Số từ | Bài | Số từ | Bài | Số từ | Bài | Số từ |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 43 | 11 | 60 | 21 | 36 | 31 | 41 | 41 | 54 |
| 2 | 47 | 12 | 47 | 22 | 24 | 32 | 57 | 42 | 54 |
| 3 | 44 | 13 | 40 | 23 | 29 | 33 | 54 | 43 | 30 |
| 4 | 45 | 14 | 40 | 24 | 17 | 34 | 51 | 44 | 41 |
| 5 | 54 | 15 | 27 | 25 | 17 | 35 | 44 | 45 | 33 |
| 6 | 52 | 16 | 48 | 26 | 61 | 36 | 46 | 46 | 31 |
| 7 | 44 | 17 | 38 | 27 | 51 | 37 | 49 | 47 | 38 |
| 8 | 68 | 18 | 27 | 28 | 49 | 38 | 41 | 48 | 33 |
| 9 | 52 | 19 | 30 | 29 | 54 | 39 | 56 | 49 | 44 |
| 10 | 45 | 20 | 29 | 30 | 53 | 40 | 61 | 50 | 46 |

## 4. Nhóm unit · ứng viên Mimi Kara

880 từ, 12 unit. n3Order là dãy toàn nhóm 1–880. Có 880 giá trị phân biệt, 0 giá trị trùng, 0 từ thiếu trong nhóm unit và 0 từ có thứ tự ngoài nhóm. Không có lỗ hổng toàn dãy.

| Unit | Từ | Min | Max | Dải n3Order thực có | Thiếu trường | Trùng trong unit | Có topic | Có n3Topic |
|---|---|---|---|---|---|---|---|---|
| 1 | 120 | 1 | 120 | 1–120 | 0 | 0 | 0 | 0 |
| 2 | 138 | 121 | 258 | 121–258 | 0 | 0 | 38 | 0 |
| 3 | 52 | 259 | 310 | 259–310 | 0 | 0 | 12 | 0 |
| 4 | 100 | 311 | 410 | 311–410 | 0 | 0 | 0 | 0 |
| 5 | 100 | 411 | 510 | 411–510 | 0 | 0 | 0 | 0 |
| 6 | 40 | 511 | 550 | 511–550 | 0 | 0 | 0 | 0 |
| 7 | 40 | 551 | 590 | 551–590 | 0 | 0 | 0 | 0 |
| 8 | 45 | 591 | 635 | 591–635 | 0 | 0 | 0 | 0 |
| 9 | 80 | 636 | 715 | 636–715 | 0 | 0 | 0 | 0 |
| 10 | 50 | 716 | 795 | 716–753, 784–795 | 0 | 0 | 0 | 0 |
| 11 | 80 | 754 | 845 | 754–783, 796–845 | 0 | 0 | 0 | 10 |
| 12 | 35 | 846 | 880 | 846–880 | 0 | 0 | 0 | 0 |

**Điểm cần đối chiếu sách gốc** — Unit 10 có 716–753 và 784–795. Unit 11 có 754–783 và 796–845. Khoảng min–max chồng nhau nhưng từng số thuộc đúng một từ. Không tự chuyển unit hoặc lấp các khoảng bằng đánh số lại.

| Đoạn xen kẽ | Mẫu |
|---|---|
| 754–783 | `_id=6aeef48b549752292fcfe424, unit=11, n3Order=754`<br>`_id=6aeef48b549752292fcfe425, unit=11, n3Order=755`<br>`_id=6aeef48b549752292fcfe426, unit=11, n3Order=756` |
| 784–795 | `_id=6aeef4dc549752292fcfe443, unit=10, n3Order=784`<br>`_id=6aeef4dc549752292fcfe444, unit=10, n3Order=785`<br>`_id=6aeef4dc549752292fcfe445, unit=10, n3Order=786` |

Không có hiện tượng bắt đầu lại từ 1 ở mỗi unit. Chỉ có một giá trị n3Topic, không có bằng chứng reset theo chủ đề. Không thể kiểm chứng quy luật giữa nhiều n3Topic.

## 5. Chủ đề và giáo trình

| Trường | Giá trị chính xác | Số từ | Chỉ topic | Unit (số từ) | n3Order trong nhóm unit |
|---|---|---|---|---|---|
| topic | adverbs | 143 | 143 | — | — |
| topic | counter | 179 | 179 | — | — |
| topic | duration | 66 | 66 | — | — |
| topic | hiragana | 46 | 46 | — | — |
| topic | katakana | 46 | 46 | — | — |
| topic | numbers | 55 | 55 | — | — |
| topic | time | 95 | 95 | — | — |
| topic | verb-conjugation | 34 | 34 | — | — |
| topic | い形容詞＋まる／める | 12 | 0 | 3 (12) | 299–310 |
| topic | 連用名詞 | 38 | 0 | 2 (38) | 221–258 |
| n3Topic | 料理の動詞 | 10 | 0 | 11 (10) | 836–845 |

Trong 714 từ có topic, 664 đứng riêng và 50 đi cùng unit (38 ở Unit 2, 12 ở Unit 3). Cả 10 từ có n3Topic thuộc Unit 11. Không có từ chứa đồng thời topic và n3Topic, cũng không có lesson + topic. Không thể suy ra hai khóa đồng nghĩa từ việc không giao nhau. topic là nhãn có thể đi kèm giáo trình, không đủ để xác định nguồn. Chưa có bằng chứng về tính độc lập thống kê hay cách gán nhãn cho mọi sách.

## 6. Collection và liên kết

| Collection | Document | Index theo key | Ràng buộc theo thứ tự |
|---|---|---|---|
| vocabularies | 3719 | `{"_id":1}` | thường |
| lessons | 0 | `{"_id":1}`<br>`{"lessonNumber":1}` | thường<br>unique |
| reviewhistories | 15 | `{"_id":1}`<br>`{"lastAccessedAt":1}`<br>`{"updatedAt":1}`<br>`{"configKey":1}` | thường<br>thường<br>TTL 259200 giây<br>thường |
| quizdistractorcaches | 2962 | `{"_id":1}`<br>`{"vocabId":1,"direction":1}` | thường<br>unique |

**Lesson** — Collection lessons rỗng. number và lessonNumber đều có 0 lần xuất hiện, không thể xác nhận cấu trúc document thực tế. Index unique trên lessonNumber phù hợp src/models/Lesson.js. Controller vẫn đọc number (src/controllers/lesson.controller.js:17–54).

**ReviewHistory** — TTL updatedAt 259.200 giây (3 ngày), lastAccessedAt có index riêng nhưng không có TTL. configKey được phân tích chỉ theo kiểu và tên khóa, không công bố giá trị phiên.

| Cấu trúc configKey | Phiên |
|---|---|
| string → JSON lessons:array, topics:array, units:array, n3Topics:array, partsOfSpeech:array, mode:string, directions:array, limit:null | 15 |

**QuizDistractorCache** — 2.962 bản ghi, 29.620 lượt ứng viên. source ở đây là nguồn đáp án, không phải giáo trình.

| Version | Bản ghi | database | generated | Nguồn khác | Bản ghi có generated |
|---|---|---|---|---|---|
| 3 | 2962 | 28878 | 742 | 0 | 84 |

| Vị trí | Lượt | Null/missing | Khớp | Không khớp | ID không khớp riêng biệt | Tối đa 3 ID lỗi |
|---|---|---|---|---|---|---|
| ReviewHistory.vocabIds | 1803 | 0 | 1803 | 0 | 0 | — |
| Cache.vocabId | 2962 | 0 | 2962 | 0 | 0 | — |
| Candidate database | 28878 | 0 | 28878 | 0 | 0 | — |
| Candidate generated | 742 | 742 | 0 | 0 | 0 | — |
| Candidate khác | 0 | 0 | 0 | 0 | 0 | — |

So khớp từng tham chiếu theo chuỗi ID với toàn bộ _id Vocabulary. ID lặp được tính theo lượt và tách số ID lỗi duy nhất trong từng hàng. generated không bắt buộc có ID, vì vậy không cộng null vào số liên kết mồ côi. Tổng lượt có ID nhưng không tìm thấy đích là 0. Không suy ra phạm vi bài chỉ từ việc ID tồn tại.

## 7. Đề xuất chuyển đổi sau khi xác nhận nguồn

**Có thể bổ sung theo hướng Hybrid** trong [phân tích backend](VOCABULARY_BACKEND_ANALYSIS.md#11-tương-thích-ngược). Cả source, chapter và order hiện đều vắng mặt. Thêm dưới dạng tùy chọn, không đặt giá trị mặc định toàn collection.

| Trường | Kiểu đề xuất | Quy tắc |
|---|---|---|
| source | String | Chỉ ghi minna, mimi_kara, yasashi hoặc custom khi có bằng chứng nguồn. Để thiếu nếu chưa xác minh. |
| chapter | Number | Chỉ ghi theo mục lục xác thực. Không suy ra từ lesson hoặc unit cũ. |
| lesson | Number | Giữ số bài. Luôn kết hợp nguồn và chương khi số bài lặp. |
| unit | Number | Giữ nguyên, không chuyển thành lesson. |
| order | Number | Sao chép nguyên n3Order cho nhóm đã duyệt. Chưa có căn cứ gán thứ tự cho 2.839 từ còn lại. |
| topic | String | Giữ nguyên cả 50 nhãn đi cùng unit. |
| n3Topic | String | Bảo toàn riêng 10 nhãn trong Unit 11. |
| n3Order | Number | Giữ làm khóa tương thích và đối soát. |

| Nhóm thực tế | Số từ | Phân loại đề nghị | Điều kiện trước khi ghi |
|---|---|---|---|
| lesson 1–50, không có unit | 2175 | Ứng viên minna | Kiểm tra danh mục Minna hoặc nguồn nhập theo ID. Chú thích schema hỗ trợ nhưng chưa chứng minh xuất xứ. |
| unit 1–12 và n3Order 1–880 | 880 | Ứng viên mimi_kara | Đối chiếu danh sách sách gốc, đặc biệt Unit 10/11. Không loại 50 topic và 10 n3Topic khỏi nhóm. |
| Chỉ có topic | 664 | Chưa xác định | Xác minh nguồn từng bộ ở mục 5. Chỉ dùng custom khi có chứng cứ là bộ riêng. |
| lesson và unit đồng thời hoặc không định danh | 0 | Chưa xác định nếu phát sinh | Không chọn theo ưu tiên trường. Kiểm tra nhiều vị trí trên cùng ID. |

Không có nhãn xác nhận Yasashi. Không thể kết luận chưa có dữ liệu Yasashi chỉ từ việc thiếu source. Các giá trị chapter và quy tắc đánh số bài mới cần đối chiếu mục lục. Không có căn cứ nhập chung hai từ chỉ vì cùng cách đọc.

### Bảo toàn thứ tự và liên kết

1. Lập bản sao và manifest _id → định danh cũ/mới, kiểm tra lại số liệu lúc triển khai. Giữ nguyên collection, _id, timestamps, mọi trường nội dung và toàn bộ partOfSpeech. Không ghi lại các document trong giai đoạn khảo sát.
2. Sau khi xác minh, với mỗi bản ghi đủ điều kiện chỉ sao chép order = n3Order khi order chưa có. Nếu bằng nhau thì bỏ qua, nếu khác thì dừng riêng bản ghi đó. Không đổi 754–783 hay 784–795. Không reset theo unit/topic. Không tạo unique toàn kho cho order.
3. src/services/vocab/vocab.query.service.js:3–9,22–34 hiện sort toàn danh sách theo lesson, unit, n3Order, _id và trong unit theo n3Order, _id. Trong chuyển tiếp dùng giá trị hiệu lực order nếu có, nếu thiếu dùng n3Order ở đúng vị trí khóa cũ. Giữ unit trước khóa thứ tự trong truy vấn toàn bộ. Chỉ sort theo order toàn kho sẽ làm đổi vị trí Unit 10/11. Không tự bổ sung sort cho API trước đây không cam kết thứ tự.
4. Dry-run trên bản sao, so sánh dãy _id trước/sau cho toàn danh sách, từng unit và nhóm chủ đề, kiểm tra lần chạy lại không tạo thay đổi. Đối soát checksum nội dung và số liên kết lỗi ở mục 6. Hoàn nguyên theo manifest nếu khác biệt. Không dùng script migrateAddPhoneticVi.js.
5. Trước khi nhập Yasashi, khóa nguồn trong truy vấn bài, phiên cũ và pool Quiz. Lọc lại ứng viên cache theo tập ID trước limit. Bảo toàn vocabIds và configKey cũ, xử lý riêng phiên không xác định được nguồn. Không thay candidate.source bằng nguồn sách.

**Giới hạn** — Không xem nội dung từ, không có danh mục nhập gốc để chứng minh xuất xứ. Khảo sát không sửa dữ liệu MongoDB hoặc source code nghiệp vụ.

## 8. Mốc đối soát trước triển khai

Ngày 15/12/2026, đọc lại bằng driver trực tiếp xác nhận 3.719 ID và năm tổ hợp ở mục 2 giữ nguyên số lượng. Cả 1.803 lượt tham chiếu trong 15 phiên, 2.962 ID câu hỏi cache và 28.878 ID ứng viên database đều tồn tại. SHA-256 của các chuỗi _id sắp xếp tăng dần, nối bằng dấu phẩy, không thêm xuống dòng là `c2db1964fa43964fa7e4a6d8e3594676657ca4746d474741beb2cbc6f552df9f`. Dùng mốc này để phát hiện thay đổi tập ID, không dùng thay cho checksum nội dung. Đã hoàn tất khảo sát trước khi sửa backend.
