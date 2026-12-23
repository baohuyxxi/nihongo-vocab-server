# Kiểm toán API và chi phí Minna no Nihongo

Ngày 17/12/2026 · Kiểm toán tĩnh, không chạy ứng dụng, script, test hay gọi dịch vụ.

## 1. Tổng quan

**Không tìm thấy luồng gọi Google Cloud bằng tài khoản dự án.** Không thể xác định nguyên nhân hóa đơn Google từ mã nguồn này. Ưu tiên đối chiếu dịch vụ, SKU và dự án trên hóa đơn trước khi tắt bất kỳ API nào.

| Chỉ số | Kết quả |
|---|---|
| Dịch vụ hoặc tích hợp được nhận diện | 10, gồm 6 có đường gọi từ ứng dụng, 3 chỉ có mã dự phòng hoặc độc lập và 1 chưa xác nhận được đường gọi từ giao diện |
| Có khả năng phát sinh phí nhà cung cấp | 4 ứng viên gồm MongoDB Atlas, Vercel, Cloudinary và Azure Speech. Chỉ 3 dịch vụ đầu có đường sử dụng hiện tại. Chưa xác nhận gói hoặc khoản phí nào |
| Google Cloud | 0 tích hợp được tìm thấy |
| Chưa xác định trạng thái trong ứng dụng | 1, jsDelivr qua Hanzi Writer. Mức dùng production của cả 10 đều chưa được đo |

Quy ước đếm riêng hai chức năng Web Speech vì có trigger khác nhau, gộp hai cấu hình Vercel, không đếm API Express lần thứ hai. Không tính máy chủ tùy chọn tự vận hành và URL ảnh tùy dữ liệu vào số hợp đồng có thể tính phí. Mức rủi ro phản ánh khả năng tăng tải và chi phí trong mã hiện tại.

**Phạm vi.** B là thư mục chứa báo cáo `nihongo-vocab-server`. F là `../nihongo-vocab`. Đường dẫn B/ và F/ dưới đây tính từ hai gốc đó. Đã kiểm tra mã ứng dụng, script, route, middleware, cấu hình, package và lockfile, mẫu endpoint và khóa trong tệp cục bộ, đối chiếu thêm F/dist và mã thư viện liên quan. Không có log lưu lượng, cấu hình tài khoản, biến trên hosting, lịch sử triển khai hoặc hóa đơn. “Có đường gọi” nghĩa là mã có thể chạy khi thỏa điều kiện, không chứng minh có giao dịch thực tế.

## 2. Danh sách API và dịch vụ

| Dịch vụ, nhà cung cấp | File và hàm | Đích hoặc phương thức | Kích hoạt và tần suất | Khả năng phí, rủi ro, trạng thái |
|---|---|---|---|---|
| MongoDB, dấu hiệu Atlas | B/src/server.js:9–12 → B/src/config/db.js:3–9, connectDB. B/src/services/vocab/vocab.query.service.js:4–14 | mongoose.connect(MONGO_URI), Vocabulary.find | Một lần kết nối khi nạp server, nhiều thao tác qua kết nối theo route. URI cục bộ có mẫu miền Atlas | Gói, tài nguyên, lưu trữ và truyền dữ liệu chưa rõ. Cao, có đường gọi |
| Vercel, hosting và Node | B/vercel.json:2–13, B/src/server.js:14–24, F/vercel.json:2–4, F/src/services/api.js:3–14 | @vercel/node, Express route(app), axios.create với VITE_API_URL | Khi triển khai theo cấu hình, request backend vào server, frontend dùng rewrite SPA. Đích API cục bộ có mẫu miền Vercel | Có thể tính lượt chạy, tài nguyên và lưu lượng tùy gói. Trung bình, có cấu hình và đường gọi, chưa xác minh hosting frontend |
| Cloudinary | B/src/config/cloudinary.js:6–12 initCloudinary, B/src/routes/index.js:24, B/src/routes/cloudinary.routes.js:7, B/src/middleware/upload.js:5–13, B/src/controllers/cloudinary.controller.js:3–19 uploadMedia | POST /api/cloudinary/upload → upload.single → uploader.upload_stream, B/node_modules/multer-storage-cloudinary/lib/index.js:123–128 | Một upload cho mỗi file hợp lệ. F/src/components/ImageUpload.jsx:21 hoặc F/src/components/vocab-table/cells.jsx:126 → F/src/services/upload.service.js:7–12. Cấu hình lúc khởi động không tự tải file | Có thể tính lưu trữ và phân phối media. Cao, có đường gọi |
| Web Speech TTS, trình duyệt hoặc hệ điều hành | F/src/App.jsx:8–10, F/src/tts/useJapaneseTtsConfig.js:36–72, F/src/tts/useJapaneseSpeech.js:9–15 → F/src/pages/Kaiwa/kaiwaPlayback.js:99,125 → F/src/utils/speak.js:3–18 speakJP | getVoices(), speechSynthesis.speak() | Liệt kê giọng lúc mount. Phát khi bấm, chuyển thẻ nghe hoặc chạy danh sách, một utterance mỗi lượt phát hợp lệ | Không thấy khóa tính phí dự án. Thấp, có đường gọi, xử lý từ xa tùy thiết bị |
| Web Speech STT, trình duyệt | F/src/pages/Kaiwa/ShadowingPlayer.jsx:46 → useKaiwaRecognition.js:5,32 → kaiwaRecognition.js:49–103 createKaiwaRecognition trong cùng thư mục | SpeechRecognition hoặc webkitSpeechRecognition, start() | Một lần start cho mỗi lượt micro hợp lệ, kết thúc hoặc dừng ở dòng 99–118 | Không thấy khóa dự án. Thấp, có đường gọi khi trình duyệt hỗ trợ |
| Placehold.co | F/src/pages/MyLessons/TopicManager/TopicManagerPage.jsx:147–182 fetchData → VocabularyDraggable.jsx:90–91 | GET https://placehold.co/600x400?text=… | Ảnh thay thế khi thiếu image, tối đa một lần tải ban đầu mỗi ảnh hiển thị nếu chưa cache, tên từ nằm trong URL | Chưa xác định đơn giá, không thấy thông tin thanh toán. Thấp, có đường gọi |
| Microsoft Azure Speech | F/src/tts/azureSpeech.js:1–22 loadAzureVoices, synthesizeAzure → F/src/tts/legacy/azureEndpoint.js:34–96 voices, japaneseTts | /api/japanese-tts → https://{region}.tts.speech.microsoft.com/cognitiveservices/voices/list hoặc /cognitiveservices/v1 | Nếu khôi phục handler và cấu hình khóa, GET danh sách hoặc POST tổng hợp. Không tìm thấy caller đang hoạt động | Có thể tính theo mức sử dụng nếu bật lại. Thấp hiện tại, mã legacy |
| VOICEVOX, máy chủ tùy chọn | F/src/pages/Kaiwa/voicevox.js:4–17,40–75 loadSpeakers, synthesize | Mặc định loopback cổng 50021 khi phù hợp, hoặc VITE_VOICEVOX_URL | 2 GET /version và /speakers, 2 POST /audio_query và /synthesis mỗi cache miss, 0 POST khi hit | Chi phí máy chủ tùy nơi chạy. Thấp, module độc lập chưa thấy caller production |
| AivisSpeech, máy chủ tùy chọn | F/src/tts/aivisSpeech.js:3–11,29–32,56–81 loadAivisSpeakers, synthesizeAivisSpeech | Loopback cổng 10101 khi phù hợp, hoặc VITE_AIVIS_SPEECH_URL | Cùng bốn đường dẫn và số lượt như VOICEVOX. Cả hai dùng F/src/tts/localSpeechEngine.js:1–29 để chọn URL và fetch | Chưa rõ phí máy chủ. Thấp, module độc lập chưa thấy caller production |
| jsDelivr, dữ liệu Hanzi Writer | F/src/components/flashcard/KanjiStrokePlayer.jsx:237 → KanjiItem.jsx:23,68–78 loadCharacterData, create. F/node_modules/hanzi-writer/dist/hanzi-writer.js:2198–2202,2230 | XMLHttpRequest GET https://cdn.jsdelivr.net/npm/hanzi-writer-data@{version}/{char}.json | Theo ký tự nếu dựng component. Có cả bước nạp trước và khởi tạo writer, số lượt mạng tùy cache | Chưa rõ đơn giá, không thấy khóa. Thấp, chưa tìm được nơi mount player từ route hoặc chuỗi CDN trong bản dist đã kiểm tra |

URL media do dữ liệu cung cấp có thể trỏ sang host khác. Ví dụ F/src/components/flashcard/FlashcardFront.jsx:36 dùng trực tiếp src của ảnh. Không thể quy toàn bộ lượt xem ảnh cho Cloudinary nếu chưa biết URL lưu trong DB.

## 3. Google Cloud và triển khai

- Không thấy SDK hoặc endpoint cho Google APIs, Gemini, Vertex AI, Speech-to-Text, Text-to-Speech, Translation, Vision, Storage, Firebase, Maps, hay cấu hình triển khai Cloud Run và Compute Engine trong hai cây mã. Không thấy project ID Google được gán, service account, khóa Google theo mẫu thông dụng hoặc biến GOOGLE_APPLICATION_CREDENTIALS, GOOGLE_CLOUD_PROJECT, GOOGLE_API_KEY. Đã đối chiếu B/package.json, F/package.json, hai package-lock.json, mã gọi mạng và cấu hình khởi động. Không thấy tích hợp thanh toán.
- F/index.html nạp F/src/index.jsx:7–11 → App → JapaneseTtsProvider. F/src/tts/useJapaneseTtsConfig.js:10,63–72 đọc giọng và nghe voiceschanged. Các mốc 0, 200, 650, 1500 ms gọi lại logic đọc giọng, không có fetch Google. F/src/pages/Kaiwa/kaiwaRecognition.js:102 giao nhận dạng cho trình duyệt. Tên giọng có thể chứa tên nhà cung cấp. Không đủ căn cứ gắn hoạt động nội bộ của trình duyệt với tài khoản Google Cloud của ứng dụng.
- B/src/server.js:9–24 khởi tạo MongoDB, Cloudinary và Express. Không có bước xác thực Google. Không phát hiện cron trong hai vercel.json hoặc tác vụ nền gọi Google trong source. Vẫn có thể tồn tại tài nguyên độc lập, bản triển khai cũ hoặc workload khác dùng chung tài khoản.
- B/.env có PORT, MONGO_URI, CLOUDINARY_NAME, CLOUDINARY_KEY, CLOUDINARY_SECRET, ADMIN_API_KEY. F/.env có VITE_API_URL, ADMIN_API_KEY. F/vite.config.js:1–15 cấu hình React và dev server, không thấy ánh xạ khóa admin vào client. Không thấy .env.local, .env.production, Dockerfile, compose hoặc workflow YAML ở phạm vi quét ngoài thư viện. Không đọc được biến môi trường dự án trên dashboard.

## 4. Chi phí và số lượt theo phiên

Không tra bảng giá hoặc gọi API. Chưa xác nhận hạn mức miễn phí, đơn giá, khu vực, hợp đồng hoặc tình trạng vượt hạn mức. Các nhóm sau dùng để đối chiếu hóa đơn.

| Đơn vị cần theo dõi | Dịch vụ và nguyên nhân |
|---|---|
| Request hoặc mức dùng API | Vercel nhận request Express, Cloudinary nhận upload và phân phối ảnh. Azure chỉ liên quan nếu có bản triển khai khác kích hoạt handler |
| Thời gian chạy | MongoDB nếu có cụm cấp phát liên tục, thời gian thực thi hàm Vercel, máy TTS nếu tự triển khai |
| Dung lượng và băng thông | Media Cloudinary, dữ liệu và bản sao lưu MongoDB nếu bật, phản hồi API và tài sản tĩnh trên hosting |
| Số người dùng | Chưa thấy cơ chế tính theo tài khoản học viên. Nhiều phiên đồng thời làm tăng lượt truy vấn, tải ảnh và thao tác ghi |
| Tài nguyên | Truy vấn rộng, sắp xếp, tạo phiên ôn tập, xử lý file và CPU phân tích tiếng Nhật. B/src/services/japaneseAnalyzer.service.js:18–30,82 dùng từ điển Kuromoji cục bộ |

**Ước lượng theo luồng thành công**, không gồm HTML, JS, CSS, favicon, preflight, request của layout khác hoặc thao tác bổ sung. Một request HTTP có thể tạo nhiều truy vấn DB.

| Tình huống | Số lượt và bằng chứng |
|---|---|
| Mở bài từ vựng, duyệt 100 từ cùng bài | 1 GET /vocab/lesson/{lesson} khi mount hoặc đổi vocabId, dùng danh sách trong state. F/src/pages/VocabStudy/VocabularyStudy.jsx:34–36,57–65 và F/src/services/vocab.service.js:38–40. Mỗi lần lưu riêng thêm một bulkSaveVocab ở dòng 123 |
| Tạo phiên ôn 100 từ | Nhánh thường 1 GET /vocab/review-session hoặc nhánh curriculum 1 POST, F/src/hooks/useReviewSession.js:197,293 và F/src/services/vocab.service.js:26–36. Không gồm hoàn tất, lưu tiến độ, hình ảnh hoặc phiên khác. Nhánh thường có thể đọc nhiều hơn 100 bản ghi trước khi cắt danh sách |
| Nghe 100 thẻ hợp lệ hoặc một câu Kaiwa | 100 hoặc 1 lần yêu cầu phát qua Web Speech nếu mỗi mục phát một lần. Không có request Google Cloud trực tiếp trong mã. F/src/pages/ReviewVocab/FlashcardReview.jsx:283–296 và F/src/pages/Kaiwa/ShadowingPlayer.jsx:37. Lặp thẻ hoặc phát lại làm tăng số lần speak |
| Một lượt micro | 1 start, không suy được số gói mạng trong trình duyệt. Việc lưu đánh giá là request riêng |
| Cấu hình Kaiwa | 2 GET /kaiwa/questions/stats song song cho 2 sách, F/src/pages/Kaiwa/QuestionConfigPage.jsx:25, useKaiwaLessonStats.js:5–11, lessonRange.js:1 và F/src/services/kaiwaApi.js:19–20. Có thể thêm 1 GET để khôi phục phiên đã lưu |
| Luyện Kaiwa N câu | Nếu tạo mới, đánh giá từng câu một lần và hoàn tất thì 1 POST + N PATCH + 1 POST, tức 102 lượt với 100 câu. Có nhánh đọc lại trạng thái ở F/src/pages/Kaiwa/useKaiwaPractice.js:47,129,153–156,178–182 và F/src/services/kaiwaApi.js:27–33 |
| Refresh | Mount lại có thể lặp GET và nạp danh mục. F/src/services/api.js:3–14 đặt timeout 30 giây và trả lỗi, không thấy cache hoặc retry chung. F/src/index.jsx:7–11 không bọc StrictMode. Cache ảnh phụ thuộc HTTP và trình duyệt |

## 5. Phát hiện rủi ro

1. **Cao — tải file.** B/src/server.js:16–19 và B/src/routes/index.js:24 gắn thẳng route. B/src/routes/cloudinary.routes.js:7 chạy upload trước controller. B/src/middleware/upload.js:5–13 có danh sách định dạng nhưng chưa đặt limits.fileSize, xác thực hoặc giới hạn tần suất tại ứng dụng. Nếu public, yêu cầu liên tiếp có thể tăng lưu trữ và băng thông. Không thấy quy trình dọn ảnh cũ khi thay URL trong luồng upload. Chưa biết giới hạn ở hạ tầng.
2. **Cao — đọc rộng và ghi theo lô.** B/src/routes/vocab.routes.js:27–43 không thể hiện kiểm soát tần suất hoặc xác thực tại các route này. B/src/services/vocab/vocab.query.service.js:4–9 trả danh sách theo bộ lọc không phân trang. B/src/services/vocab/review.service.js:164–169,220–225,294 đọc tập ứng viên trước khi cắt và truy vấn lại, có nhánh ghi lịch sử. Giới hạn số câu trả về chưa bảo đảm giới hạn số bản ghi đọc.
3. **Trung bình — tự nạp nhiều trang.** F/src/pages/MyLessons/KanjiWorksheet/KanjiWorksheetPage.jsx:44–50 chạy fetchKanjiWorksheetCatalog khi mount. kanjiWorksheetCatalog.js:4–5,14–20,34–41 lấy trang đầu rồi toàn bộ trang còn lại, 100 mục/trang, tối đa 4 song song sau lượt đầu. Nếu API báo 20 trang thì có 20 request, kể cả khi người dùng chỉ cần vài chữ.
4. **Trung bình — ảnh và danh sách.** F/src/pages/MyLessons/TopicManager/TopicManagerPage.jsx:147–182 gọi getAllVocab rồi tạo URL theo từng từ thiếu ảnh. F/src/services/vocab.service.js:6–7 gọi GET /vocab. Chỉ ảnh thực sự được trình duyệt tải mới phát sinh lưu lượng. URL khác nhau làm giảm khả năng dùng lại cache.
5. **Thấp — gọi lại có điều kiện.** F/src/pages/Kaiwa/useKaiwaResource.js:8–23 hủy khi cleanup và retry bằng thay đổi version. Không thấy retry vô hạn. F/src/components/flashcard/FlashcardTimer.jsx:44 và F/src/pages/ReviewVocab/TypingExam.jsx:107 dùng interval đếm giờ, không thấy polling HTTP trực tiếp. FlashcardReview.jsx:288–296 hủy timer và stop khi cleanup nhưng vẫn phát lại khi đổi thẻ nghe. Không phát hiện WebSocket nghiệp vụ hoặc bộ lập lịch gọi dịch vụ tính phí.
6. **Tải ngoài phiên học.** B/src/scripts/importYasashi.js:87,108–109 và migrateVocabularyCurriculum.js:49 có bulkWrite, kaiwaAdmin.js:32–35 mở kết nối và khởi tạo model. Đây là script riêng, không thấy được lên lịch trong B/package.json hay B/vercel.json. B/src/services/vocab/quiz.cache.service.js:11–15 có cache đáp án nhiễu trong DB, vẫn cần truy vấn. Không phải cache HTTP dùng chung.

## 6. Dấu hiệu tích hợp không còn dùng

- Azure còn cả client và handler nhưng F/api không có route tương ứng. F/src/tts/legacy/azureEndpoint.js:55–60 cần AZURE_SPEECH_KEY và AZURE_SPEECH_REGION, không có trong hai .env đã thấy. Chuỗi japanese-tts-heading ở F/src/pages/Settings/JapaneseTtsSettings.jsx:20–21 là ID giao diện. Không suy ra có gọi Azure từ chuỗi này.
- VITE_VOICEVOX_URL và VITE_AIVIS_SPEECH_URL không thấy trong F/.env. Có module cùng test nhưng không tìm thấy import vào luồng phát chính. Map ở voicevox.js:60–75 và aivisSpeech.js:59–81 chỉ lưu audio sau khi hoàn tất, không thấy gộp các yêu cầu trùng đang chạy. Refresh làm mất Map.
- B/package.json khai báo package require. B/src/services/japaneseAnalyzer.service.js:18–20 tạo require bằng createRequire, chưa thấy import package require. Ngược lại mongodb dùng trực tiếp trong B/src/scripts/importYasashi.js:4 và auditVocabularyCurriculum.js:1. Hanzi Writer có import thật, cần xác minh component còn dùng trước khi gỡ.
- ADMIN_API_KEY có mặt ở cả hai .env. B/src/services/kanjiCurriculum.service.js:69–74 đọc biến backend. F/src/services/kaiwaApi.js:23–26 nhận khóa qua tham số, không thấy đọc biến frontend đó. Không kết luận hai giá trị giống nhau, còn hiệu lực hay đã bị lộ. Không phát hiện khóa Google hardcode theo mẫu đã quét. Không thể xác định tuổi hoặc lượt sử dụng khóa từ tên biến.

## 7. Đề xuất xử lý

1. **Khoanh vùng hóa đơn Google trước.** Lọc đúng kỳ tăng phí, nhóm theo project, service, SKU và ngày. Đối chiếu lượng dùng, khu vực và thời điểm với tài nguyên đang chạy, chỉ số API theo credential nếu có, lịch sử triển khai và log truy cập. Nếu SKU là compute, đĩa hoặc lưu trữ, kiểm tra tài nguyên tồn tại ngoài hai repo kể cả khi không có người học. Nếu SKU là Speech hoặc AI, kiểm tra bản deploy cũ, ứng dụng khác và khóa dùng chung. Thiết lập cảnh báo ngân sách, giới hạn quota phù hợp và chỉ vô hiệu hóa sau khi xác nhận chủ sở hữu.
2. **Giữ Cloudinary nếu cần upload.** Kiểm tra quyền trước Multer, giới hạn dung lượng, số lượt theo người dùng và IP, kiểm tra loại file, theo dõi dung lượng và dọn media không còn tham chiếu sau khi xác minh. Theo dõi riêng lượt upload và lượt phân phối.
3. **Giữ MongoDB và hosting nếu đang phục vụ ứng dụng.** Theo dõi truy vấn chậm, dữ liệu trả về và số lượt chạy theo route. Phân trang danh sách, giới hạn batch, bảo vệ route ghi và tạo phiên. Cache danh mục, thống kê theo sách và dữ liệu Kanji theo phiên bản, gộp request trùng đang chạy. Tránh cache chung dữ liệu phiên cá nhân.
4. **Giữ Web Speech nếu đáp ứng nhu cầu.** Cho phép tắt tự đọc, chỉ bắt đầu micro theo thao tác. Dùng ảnh thay thế nội bộ để giảm request. Xác minh nhu cầu Hanzi Writer, Azure, VOICEVOX, AivisSpeech và package require trước khi loại bỏ. Kiểm tra riêng tài nguyên Azure và biến cũ trên hosting trước khi thu hồi.

Chỉ tạo báo cáo này. Không thay đổi mã, cấu hình, khóa, dịch vụ hay tài nguyên.
