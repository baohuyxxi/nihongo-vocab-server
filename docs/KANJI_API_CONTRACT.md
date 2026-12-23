# API Kanji N3 cho frontend

Áp dụng cho source trong workspace ngày 23/12/2026. [Mẫu HTTP](#mau-http) ở cuối gồm request và response của router Express với dữ liệu test trong bộ nhớ. Dùng ID từ response của môi trường đang chạy.

## Quy ước cho tất cả endpoint dưới đây

- Ghép origin backend với đường dẫn đầy đủ bắt đầu bằng `/api`. Server dùng `PORT` hoặc 6000. Trình duyệt có thể chặn cổng 6000, nên dùng proxy cùng origin hoặc origin đã cấu hình cho frontend.
- Các route học bên dưới không yêu cầu đăng nhập, cookie, API key hay header riêng. `Accept: application/json` tùy chọn. POST gửi `Content-Type: application/json`. GET không có body. Không có path param trừ `:id`. Không có query hoặc body nào khác cần gửi ngoài phần liệt kê cho từng route.
- Thành công luôn HTTP 200 với `{success:true,message:string,data:...}`. Các trường bổ sung như `total`, `pagination`, `reviewId`, `progress` đứng ngang cấp `data`. Trong Axios, `response.data` là toàn bộ envelope.
- Mọi lỗi do controller xử lý có dạng `{"success":false,"message":"Server error"}`. HTTP 500 có thể dùng thông báo thực của exception. Các lỗi 400/404/409/410 theo từng mục cũng có cấu trúc này. Lỗi parse JSON, body quá lớn hoặc sai đường dẫn có thể trả HTML từ Express. Đừng phụ thuộc vào chuỗi thông báo để xác định thành công.
- ID MongoDB truyền dưới dạng chuỗi hex 24 ký tự. Dấu `?` sau tên trường trong mô tả nghĩa là tùy chọn. Các trường còn lại bắt buộc trừ khi nêu điều kiện. Không gửi khóa quản trị từ frontend.

## 1. Chọn giáo trình và bài

| Nhu cầu | Sou Matome | Yasashi Sensei |
|---|---|---|
| `curriculum` | `sou-matome-n3-kanji` (mặc định) | `yasashi-n3-kanji` |
| Phạm vi | tuần 1–6, ngày 1–7 | cặp chương 1–9 và bài 1–99 |
| Đơn vị ôn | chữ, từ hoặc cả hai | chỉ từ liên quan đến chữ |
| Nguồn từ | `entry.vocabularyIds` | tra ngược `KanjiVocabulary.kanjiIds` |
| Nhiều hướng | hướng hợp lệ đầu tiên mỗi item | từng cặp từ và hướng hợp lệ |

### GET /api/kanji-curriculum

Query `list?` và `curriculum?`. Không có lỗi 4xx riêng.

- `list=true` (chuỗi đúng như vậy) ưu tiên hơn curriculum, trả `data: string[]` chứa hai ID, message `Success`. Đây là danh sách cố định, không đảm bảo đã có dữ liệu.
- Mặc định `list` tắt. `curriculum=yasashi-n3-kanji` trả `data: {chapter,lessons:[{lesson,groupCount,kanjiCount,vocabularyCount}]}[]`. Tất cả số là số nguyên. Chỉ gồm chương/bài có entry, theo lần xuất hiện sau khi sắp `order`. Đếm số nhóm theo `group.number`, số chữ theo ID khác nhau, số document từ liên kết ít nhất một chữ và `status != inactive`.
- Mọi giá trị curriculum khác, kể cả gõ sai, trả Sou. `data: {week,days:[{day,totalEntries,kanjiCount,vocabularyCount}]}[]` luôn có 6 × 7 vị trí. Đếm entry, entry có kanjiId và tổng độ dài các mảng vocabularyIds, có thể trùng. Cả hai overview dùng message `Get curriculum overview successfully`.

**Trạng thái có dữ liệu** do UI suy ra. Sou dùng `totalEntries > 0`. Yasashi tra sự hiện diện của cặp trong overview, kiểm tra thêm `vocabularyCount > 0` trước khi ôn từ. Không có `hasData`, danh sách bài dự kiến chưa nhập hoặc API thống kê riêng. Nếu UI có sẵn mục lục, vô hiệu hóa bài thiếu. Không suy ra số câu quiz từ các số đếm này.

### Phạm vi Yasashi dùng chung

Gửi `curriculum` chính xác và một trong hai dạng sau.

- `chapter` và `lesson` là hai số nguyên dương hoặc chuỗi số trong giới hạn trên.
- `selections` là mảng 1–26 object `{chapter,lesson}`, ưu tiên hơn hai field đơn. POST dùng mảng JSON, GET dùng `JSON.stringify` rồi để Axios encode query. Backend cũng nhận chuỗi JSON ở POST. Giới hạn áp dụng trước khi bỏ cặp trùng. Server sắp tăng dần theo chương rồi bài. Chỉ lấy đúng từng cặp.

Không có wildcard hay chọn chỉ bằng `chapter`. Muốn toàn chương, lấy các bài từ overview rồi tạo mảng. Nếu vượt 26, tách lượt và phiên. Bài nằm trong giới hạn nhưng không có entry đóng góp 0 kết quả, kể cả khi chọn chung với bài có dữ liệu. Sai cấu trúc, mảng rỗng hoặc vượt giới hạn trả 400 `Invalid chapter/lesson selections`.

### GET /api/kanji-curriculum/entries

Query `curriculum?`. Với Yasashi dùng phạm vi trên. Với Sou hoặc ID khác, bắt buộc một `week` và một `day` nguyên. 400 `Week must be between 1 and 6` hoặc `Day must be between 1 and 7`. Không phân trang.

200 `data: Entry[]`, message `Get curriculum entries successfully`. Bài trống trả `[]`. Sou sắp theo `order`, sau đó `createdAt`. Yasashi sắp theo `order`. Entry có `_id, curriculum, order, kanjiId, vocabularyIds`, có thể có `createdAt, updatedAt, __v`. `kanjiId` là object Kanji hoặc null, `vocabularyIds` là mảng object KanjiVocabulary đã populate. Không có bộ lọc inactive ở bước này.

- Sou có `week, day`.
- Yasashi có `chapter, lesson, group: {number,component,description,order}`. Hai số nguyên dương xác định số nhóm và vị trí trong nhóm, hai chuỗi mô tả thành phần và giải thích. Gom theo `chapter + lesson + group.number`, sắp trong nhóm theo `group.order`. Ví dụ test bài 2.2 có nhóm 3 và 4 cùng `亻`. Không gom theo component. Không có route nhóm riêng.

### GET /api/kanji-curriculum/entries/:id

Path `id` là ID **entry** của một trong hai sách. Không query. 200 `data` là một Entry cộng `kanji` (alias kanjiId), `relatedVocabulary` (alias vocabularyIds) và khi có chữ, `kanjiDetails: {id,kanji,onyomi:string[],kunyomi:string[],hanViet:string[],meanings:string[],radical}`. `radical` là radicalId hoặc null. Message `Get curriculum entry successfully`. 400 `Invalid curriculum entry id`, 404 `Curriculum entry not found`.

## 2. Từ vựng liên quan

### GET /api/kanji-curriculum/vocabulary

Query bắt buộc là phạm vi Yasashi kể cả `curriculum`. Thiếu hoặc sai sách trả 400 `Expected Yasashi curriculum`, sai cặp trả 400 như trên. 200 `data: KanjiVocabulary[]`, `total: number` ở ngoài data, message `Related vocabulary`. Không phân trang, không đảm bảo thứ tự. Bài trống trả `data: [], total: 0`. Truy vấn hợp các ID chữ, loại null và từ inactive. Một từ chứa nhiều chữ đã chọn chỉ xuất hiện một lần theo document. Dùng `total` cho nhiều bài thay vì cộng số từng bài. Kết quả có thể rộng hơn danh sách từ gắn trực tiếp vào entry.

### GET /api/kanji-vocabulary

Tra từ toàn kho theo chữ cho cả hai sách. Để giữ đúng bài Sou, lấy trực tiếp `vocabularyIds` của entries và loại trùng theo `_id`. Không có route `GET /api/kanji/:id/vocabulary` trong router dù controller có hàm tương ứng.

Tất cả query tùy chọn, mặc định không lọc. `page` mặc định 1, tối thiểu 1. `limit` mặc định 20, giới hạn 1–100 (parseInt, giá trị 0 dùng mặc định). `kanjiId` là ID chữ, sai trả 400 `Invalid kanjiId`. `search` tìm chuỗi không phân biệt hoa thường trong word, hiragana, katakana, meaning, hanViet, topic. `topic`, `jlpt`, `wordType`, `partOfSpeech`, `status` lọc theo giá trị đơn, enum theo model bên dưới. Service không kiểm tra enum query.

200 `data: KanjiVocabulary[]` sắp theo word tăng dần, `pagination: {page,limit,total,totalPages}` ở ngoài data. `kanjiIds` được populate cả radicalId. Message `Get kanji vocabulary successfully`.

### GET /api/kanji-vocabulary/:id

Path `id` là ID KanjiVocabulary. Không query. 200 `data` là một từ được populate như danh sách, cùng message. 400 `Invalid vocabulary ID`, 404 `Vocabulary not found`.

### Kiểu dữ liệu đọc

- `Kanji` có `_id, kanji`, các mảng `hanViet, meanings, components, jlpt`, `onyomi, kunyomi` là mảng object `{reading,romaji?,okurigana?,note?}`. Các trường khác gồm `radicalId, mnemonic, strokes, frequency, notes, status`.
- `KanjiVocabulary` có `_id, word, hiragana, meaning`. `hanViet` là chuỗi. `kanjiIds` thường là mảng ID trong curriculum. `examples` gồm `{jp,hiragana?,vi?}`, `segments` gồm `{text,furigana?}`, `readings` gồm `{reading,type?,note?}` với type `onyomi | kunyomi | mixed | special | other` (mặc định other). Các chuỗi `katakana, romaji, hanViet, topic, notes, image, audio` có thể rỗng, mảng mặc định rỗng. Cho phép thiếu trường phụ ở dữ liệu cũ.
- `status` là `active` (mặc định) hoặc `inactive`. `jlpt` chứa N5, N4, N3, N2 hoặc N1. `wordType` là `compound` (mặc định), `standalone` hoặc `other`. `partOfSpeech` chứa `noun, verb_g_1, verb_g_2, verb_g_3, adj_i, adj_na, adverb, conjunction, pronoun, interjection, expression, counter, prefix, suffix, particle`.
- Trong luồng này `itemType: "vocabulary"` trỏ đến model `KanjiVocabulary` kể cả khi service đặt alias `Vocabulary`. Model `Vocabulary` của `/api/vocab` độc lập. Không dùng ID hoặc tiến độ từ module đó. `itemType: "kanji"` trỏ đến Kanji.

## 3. Tạo hoặc tiếp tục phiên

| Method và endpoint | Nơi gửi tham số |
|---|---|
| POST /api/kanji/review-session | Body JSON, bỏ qua query. Ưu tiên cách này cho frontend. |
| GET /api/kanji/review-session | Query, không body. Có thể tạo hoặc cập nhật lịch sử, tránh prefetch và cache. |

Hai cách dùng chung hợp đồng sau.

| Field | Yêu cầu và mặc định |
|---|---|
| `curriculum?` | Hai ID ở mục 1, mặc định Sou. Review từ chối ID lạ. |
| `chapter, lesson` hoặc `selections` | Bắt buộc khi mở Yasashi, xem ngoại lệ resume. |
| `weeks, days` | Bắt buộc với Sou, nhận cả `week, day`. Dạng số nhiều được ưu tiên. Nhận số, mảng hoặc CSV, loại trùng và sắp tăng. Chọn tích Descartes của tuần 1–6 và ngày 1–7. |
| `contentType?` | Sou dùng `kanji`, `vocabulary` hoặc `both` (mặc định). Yasashi luôn ép về `vocabulary`. |
| `mode?` | `flashcard` (mặc định), `quiz`, `typing`. |
| `directions?` | Chuỗi, CSV hoặc mảng, bỏ trùng giữ thứ tự, rỗng hoặc thiếu dùng `["kanji"]`. |
| `limit?` | Số nguyên dương an toàn hoặc chuỗi số. Thiếu, null, chuỗi rỗng hay `"null"` đều không giới hạn. Service truyền null dù model khai báo mặc định 20. |
| `reviewId?` | ID lịch sử để tiếp tục phiên. Bỏ qua field này khi mở theo cấu hình. |

### Hướng và nội dung câu hỏi

| direction | Mặt trước / câu hỏi | Quiz và Typing |
|---|---|---|
| `jp_vi` | chữ hoặc từ tiếng Nhật | nghĩa tiếng Việt |
| `vi_jp` | nghĩa | chữ hoặc từ tiếng Nhật |
| `kanji` | chữ hoặc từ tiếng Nhật | Yasashi hỏi cách đọc, ưu tiên hiragana. Sou chỉ dùng cho Flashcard. |
| `image` | giá trị image | chữ hoặc từ tiếng Nhật, cần có ảnh |

Sou Quiz/Typing nên gửi rõ `["jp_vi"]` hoặc `["vi_jp"]`. Mặc định kanji có thể trả 0 câu. Bỏ qua câu thiếu đề hoặc đáp án. Nghĩa của chữ được nối bằng ` / `. Không tự tách các nghĩa của từ theo dấu phẩy.

200 message `Get {mode} review session successfully`. Luôn có `reviewId`, `progress` và `data: {mode,total,cards}` cho Flashcard hoặc `data: {mode,total,questions}` cho hai mode khác. Yasashi trả thêm `curriculum, selections, weeks: [], days: [], contentType, mode, directions, limit, expiresAt` (ISO UTC) ngoài data. Sou không trả các trường bổ sung này.

Mỗi phần tử có `id, itemType, itemId, direction`. Dùng `id` dạng `{itemType}-{itemId}-{direction}` làm key trong phiên, thêm `reviewId` nếu cache nhiều phiên. Một từ có thể có nhiều câu. Giữ nguyên các field khi lưu, không tách chuỗi id.

- Flashcard thêm `front` và `back`. Back chữ có `kanji, hanViet, onyomi:string[], kunyomi:string[], meaning`. Back từ có `word, hanViet, hiragana, meaning`, Yasashi thêm `examples, segments, readings:string[]`. Hướng khác kanji thêm `jp, vi`, hướng image thêm `image`.
- Quiz thêm `question, correct, acceptedAnswers:string[], choices:string[]`. Có bốn lựa chọn khác nhau. Ba đáp án nhiễu lấy từ toàn phạm vi cùng itemType, kể cả khi limit nhỏ. Yasashi còn loại trường hợp mơ hồ theo đề, từ, kana hoặc nghĩa chung. Thiếu ba đáp án nhiễu thì bỏ câu.
- Typing thêm `question, correct, acceptedAnswers:string[]`. Yasashi còn trả `questionId` bằng id, `answer` bằng correct, `answerCells:string[]`, `cellCount`, các field back từ và `kanji` bằng word. Số ô tính theo `Array.from(correct)`, đáp án khác có thể dài khác. Không dùng questionId như field bắt buộc cho mọi mode.
- Frontend tự chấm. Quiz so với `correct`. Typing so đầu vào chuẩn hóa với `acceptedAnswers`. Backend xóa khoảng trắng, `。．・.` và đổi katakana từ ァ đến ヶ sang hiragana. Với Yasashi ngoài jp_vi, danh sách còn lấy hiragana, katakana, readings và bỏ dấu 〜, ～ trước chuẩn hóa. Không có API chấm điểm.

### Đếm và khôi phục

`data.total` là số phần tử thực nhận lần này. `progress` có bốn số `selectedVocabs, reviewedVocabs, total, remaining` và boolean `completed` bằng `remaining === 0`.

**Yasashi** tạo câu theo từng hướng trên toàn bộ kho liên quan rồi chọn ngẫu nhiên tối đa limit từ có câu hợp lệ. Lưu tất cả câu của các từ được chọn theo thứ tự đã xáo. `selectedVocabs` đếm từ riêng biệt, `reviewedVocabs` đếm từ không còn hướng nào chưa làm. `total` đếm câu đã chọn, tối đa số từ × số hướng riêng biệt. `remaining` bằng data.total. Resume giữ thứ tự ID còn lại, nội dung và lựa chọn quiz có thể được tạo lại.

**Sou** theo dõi toàn bộ cặp itemType và itemId khác nhau, kể cả chữ nếu chọn both. `selectedVocabs = total`, `reviewedVocabs = total - remaining`. Mỗi lượt xáo các item còn lại, cắt theo limit rồi chọn hướng hợp lệ đầu tiên cho mỗi item. Resume có thể đổi thứ tự và tập item. Hết lượt khi remaining còn dương thì tải tiếp cùng cấu hình. Nếu data.total bằng 0 mà remaining còn dương, báo thiếu câu hợp lệ, tránh lặp request tự động. Đổi hướng hoặc mode tạo phạm vi khác.

### Tạo mới và tiếp tục

**Yasashi Kanji** dùng POST /api/kanji/review-session cho cả hai thao tác. GET vẫn hỗ trợ cùng quy tắc qua query. Không prefetch, tự retry thao tác tạo hay dùng kết quả cache cho lần bấm mới.

- **Bắt đầu ôn mới** gửi cấu hình, bỏ hẳn reviewId dù thiết bị đang lưu snapshot cũ. Mỗi request hợp lệ có câu sẽ tạo một document riêng, kể cả khi gửi đồng thời. reviewId là chuỗi ObjectId của document. Chọn và xáo lại từ đầu. Câu hoặc thứ tự có thể trùng ngẫu nhiên, nhất là khi lấy toàn bộ bài. Tiến độ mới độc lập. Lưu snapshot mới sau khi request thành công.
- **Tiếp tục** gửi riêng reviewId. Nếu gửi kèm curriculum thì gửi đủ cấu hình gốc, gồm cả limit và thứ tự directions. Sai phạm vi trả 400. Phiên cũ dùng khóa JSON vẫn tiếp tục được bằng ID. Phiên hoàn thành trên server trả 200, cùng ID, progress.completed true, remaining 0 và mảng rỗng. Không tự mở phiên khác.
- **Flashcard Yasashi** khôi phục snapshot local theo reviewId, gồm thứ tự, vị trí, thẻ đã xem và trạng thái kết thúc. Không gọi complete mỗi thẻ. Server chỉ biết những lần ghi đã nhận. Không ghi đè tiến độ local bằng kết quả mở từ server, kể cả khi server còn báo active.
- **Quiz và Typing** lưu reviewId, đồng bộ từng câu theo mục 4 và resume bằng ID. Không dùng id câu để xác định phiên.
- **Sou Matome** giữ tra cứu theo sessionKey khi thiếu reviewId. Khóa gồm curriculum, weeks, days, contentType, mode, directions, không có limit hay userId. Cùng cấu hình có thể trả cùng phiên kể cả đã xong. Resume cần tuần/ngày và cấu hình khớp, có thể đổi limit. Client không gửi sessionKey. Yasashi chỉ lưu chuỗi _id vào trường này để tương thích unique index chung, không tra cứu theo trường này.
- Hạn mặc định 7 ngày từ lúc tạo, không gia hạn. Yasashi trả 410 khi đã quá hạn và còn document, 404 khi TTL đã dọn hoặc ID không tồn tại. Cho người học chọn bắt đầu mới mà không cần xóa LocalStorage. Sou phụ thuộc TTL dọn document.

<details>
<summary>Ví dụ HTTP thực từ test với kho dữ liệu mô phỏng, tạo và tiếp tục Typing</summary>

POST /api/kanji/review-session

```json
{"curriculum":"yasashi-n3-kanji","chapter":1,"lesson":1,"mode":"typing","directions":["kanji"],"limit":1}
```

HTTP 200

```json
{
  "success": true,
  "message": "Get typing review session successfully",
  "data": {
    "mode": "typing",
    "total": 1,
    "questions": [
      {
        "id": "vocabulary-6b2c1788261c22855dba6d26-kanji",
        "itemType": "vocabulary",
        "itemId": "6b2c1788261c22855dba6d26",
        "direction": "kanji",
        "question": "木",
        "questionId": "vocabulary-6b2c1788261c22855dba6d26-kanji",
        "answer": "き",
        "answerCells": [
          "き"
        ],
        "cellCount": 1,
        "examples": [],
        "segments": [],
        "readings": [],
        "word": "木",
        "hanViet": "",
        "hiragana": "き",
        "meaning": "cây",
        "kanji": "木",
        "correct": "き",
        "acceptedAnswers": [
          "き"
        ]
      }
    ]
  },
  "curriculum": "yasashi-n3-kanji",
  "selections": [
    {
      "chapter": 1,
      "lesson": 1
    }
  ],
  "weeks": [],
  "days": [],
  "contentType": "vocabulary",
  "mode": "typing",
  "directions": [
    "kanji"
  ],
  "limit": 1,
  "reviewId": "6b2c1788261c22855dba6d5b",
  "expiresAt": "2026-12-30T18:48:40.908Z",
  "progress": {
    "selectedVocabs": 1,
    "reviewedVocabs": 0,
    "total": 1,
    "remaining": 1,
    "completed": false
  }
}
```

POST /api/kanji/review-session/complete

```json
{"reviewId":"6b2c1788261c22855dba6d5b","itemType":"vocabulary","itemId":"6b2c1788261c22855dba6d26","direction":"kanji"}
```

Sau khi lưu câu cuối, POST /api/kanji/review-session

```json
{"reviewId":"6b2c1788261c22855dba6d5b"}
```

HTTP 200

```json
{
  "success": true,
  "message": "Get typing review session successfully",
  "data": {
    "mode": "typing",
    "total": 0,
    "questions": []
  },
  "curriculum": "yasashi-n3-kanji",
  "selections": [
    {
      "chapter": 1,
      "lesson": 1
    }
  ],
  "weeks": [],
  "days": [],
  "contentType": "vocabulary",
  "mode": "typing",
  "directions": [
    "kanji"
  ],
  "limit": 1,
  "reviewId": "6b2c1788261c22855dba6d5b",
  "expiresAt": "2026-12-30T18:48:40.908Z",
  "progress": {
    "selectedVocabs": 1,
    "reviewedVocabs": 1,
    "total": 1,
    "remaining": 0,
    "completed": true
  }
}
```

</details>

### Lỗi GET và POST review-session

| HTTP | message |
|---|---|
| 400 | `Unsupported curriculum`, `Invalid chapter/lesson selections`, `weeks is required`, `days is required`, `Invalid weeks`, `Invalid days` |
| 400 | `Invalid contentType`, `Invalid mode`, `Invalid review direction`, `Invalid limit`, `Invalid reviewId`, `Review session scope mismatch` |
| 400 | Sou `No curriculum entries matched the selected scope` nếu không có item phù hợp. Yasashi `No eligible questions for this scope` nếu không tạo được câu cho phiên mới. |
| 404 | `Review session not found` |
| 409 | Yasashi `Saved question unavailable` khi không dựng lại được câu còn lại. Tải lại dữ liệu và báo lỗi nếu vẫn xảy ra. |
| 410 | Yasashi `Session expired` |

## 4. POST /api/kanji/review-session/complete

Lưu từng câu Quiz và Typing, kể cả câu cuối. Sou giữ luồng cũ. Ví dụ Flashcard Yasashi gọi complete ở phụ lục chỉ minh họa tương thích với client cũ. Frontend hiện lưu Flashcard Yasashi tại thiết bị. Gửi JSON theo bảng. Query tùy chọn nhận cùng tên và **ghi đè** body nếu trùng.

| Field | Quy tắc |
|---|---|
| `reviewId` | ID lịch sử. Service có fallback `id`, tránh dùng vì id câu là chuỗi ghép. |
| `itemType` | `kanji` hoặc `vocabulary` theo response. |
| `itemId` | ID document, service còn đọc `_id` rồi `id` nếu thiếu. |
| `direction` | Bắt buộc cho Yasashi nhiều hướng. Một hướng tự suy ra nếu thiếu. Sou bỏ qua. Luôn gửi theo câu. |

200 `message` là `Review item marked as completed`. Có `reviewId` ở ngoài và `data: {reviewId,itemType,itemId,completed:true,remaining,selected,reviewed}`. Ba số cuối tính theo câu Yasashi hoặc item Sou. **completed ở đây chỉ xác nhận câu vừa lưu**. Kết thúc phiên khi `data.remaining === 0`, hoặc resume trả `progress.completed === true`. Không cần gọi thêm API kết thúc. Gửi lại cùng câu tuần tự không tăng bộ đếm. Chờ lưu thành công trước khi chuyển câu để tránh ghi đè tiến độ. Không có trường lưu đáp án, vị trí cuộn, trạng thái lật thẻ hoặc điểm.

400 `Valid reviewId is required`, `Valid itemType and itemId are required` hoặc `Item is not part of the review session` (kể cả sai/thiếu hướng). 404 `Review session not found`, 410 Yasashi `Session expired`.

## 5. Ví dụ Axios

Các hàm dưới đây dùng proxy cùng origin. Chỉ gọi hàm mở phiên sau khi người học chọn cấu hình.

```js
import axios from "axios"
const api = axios.create({ headers: { Accept: "application/json" } })
const C = "/api/kanji-curriculum"
const R = "/api/kanji/review-session"
const Y = "yasashi-n3-kanji"
const S = "sou-matome-n3-kanji"
const get = async (path, params) => (await api.get(path, { params })).data
const books = await get(C, { list: true })
const chapters = (await get(C, { curriculum: Y })).data
const weeks = (await get(C, { curriculum: S })).data
const one = [{ chapter: 1, lesson: 1 }]
const chapter1 = (chapters.find(c => c.chapter === 1)?.lessons ?? [])
  .map(({ lesson }) => ({ chapter: 1, lesson }))
const mixed = [{ chapter: 1, lesson: 2 }, { chapter: 2, lesson: 3 }]
const yasashi = selections => ({ curriculum: Y, selections })
const sou = { curriculum: S, week: 1, day: 1, contentType: "vocabulary" }
const day = await get(C + "/entries", { week: 1, day: 1 })
const lesson = await get(C + "/entries", { curriculum: Y, chapter: 1, lesson: 1 })
const multi = await get(C + "/entries", {
  curriculum: Y, selections: JSON.stringify(mixed)
})
if (chapter1.length && chapter1.length <= 26) {
  const words = await get(C + "/vocabulary", {
    curriculum: Y, selections: JSON.stringify(chapter1)
  })
  console.log(words.total)
}
const entry = day.data[0]
if (entry) await get(C + "/entries/" + entry._id)
if (entry?.kanjiId) {
  const page = await get("/api/kanji-vocabulary", { kanjiId: entry.kanjiId._id })
  if (page.data.length) await get("/api/kanji-vocabulary/" + page.data[0]._id)
}

const open = async scope => (await api.post(R, scope)).data
const flash = () => open({ ...yasashi(one), directions: ["jp_vi", "vi_jp"], limit: 10 })
const quiz = () => open({ ...yasashi(mixed), mode: "quiz", directions: ["jp_vi"], limit: 5 })
const typing = () => open({ ...yasashi(chapter1), mode: "typing", directions: ["kanji"] })
const souGet = () => get(R, { ...sou, directions: "jp_vi,vi_jp", limit: 10 })

async function start({ reviewId: ignored, ...scope }) {
  const session = await open(scope)
  const local = session.curriculum === Y && session.mode === "flashcard"
  // Cập nhật snapshot này sau mỗi thao tác Flashcard trong UI.
  localStorage.setItem("kanji:last", JSON.stringify({
    scope, reviewId: session.reviewId, snapshot: local ? session : undefined
  }))
  return session
}
async function resume() {
  const saved = JSON.parse(localStorage.getItem("kanji:last") || "null")
  if (!saved?.reviewId) return
  if (saved.scope.curriculum === Y) {
    if ((saved.scope.mode || "flashcard") === "flashcard") return saved.snapshot
    return open({ reviewId: saved.reviewId })
  }
  return open({ ...saved.scope, reviewId: saved.reviewId })
}
async function mark(session, item) {
  const { itemId, itemType, direction } = item
  const response = await api.post(R + "/complete", {
    reviewId: session.reviewId, itemId, itemType, direction
  })
  return { ...response.data.data, sessionDone: response.data.data.remaining === 0 }
}
// Ví dụ thao tác UI, chạy từng bước theo hành động người học
// const session = await start({ ...yasashi(one), mode: "quiz", directions: ["jp_vi","vi_jp"], limit: 1 })
// const item = (session.data.cards ?? session.data.questions)[0]
// if (item) await mark(session, item)
// const restored = await resume()
```

Ví dụ lưu một phiên gần nhất. Nếu hỗ trợ nhiều phiên, lưu theo reviewId và tài khoản phía UI. Kiểm tra `chapter1.length` trước khi gọi typing. Xử lý lỗi qua `error.response?.status` và `error.response?.data?.message`, có fallback khi mất mạng.

## 6. Tương thích và kiểm chứng

Giữ đường dẫn Sou overview, entries, chi tiết entry, tra từ, GET review và POST complete. Mở rộng overview với list và chapter, entries với selections, review và complete với quy tắc Yasashi. Bổ sung GET curriculum/vocabulary và POST review-session. Không dùng đường dẫn rút gọn `/curriculum` hay `/kanji` của test harness trên server. CRUD quản trị và import ngoài luồng học.

Đối chiếu `src/server.js`, `src/routes/index.js`, router và controller kanjiCurriculum, kanjiReview, kanjiVocabulary, kanji, `src/utils/response.js`, các service tương ứng và `yasashiKanji.service.js`, `vocab/scope.js`, model Kanji, KanjiVocabulary, Vocabulary, KanjiCurriculumEntry, KanjiReviewHistory. Đọc `tests/kanjiReview.service.test.js` và `tests/yasashiKanji.test.js`. Chạy với `KANJI_RESTORE_TEST=0`, 11 test đạt, bỏ qua test replica có tạo index và import.

<a id="mau-http"></a>

## 7. Mẫu HTTP từ môi trường test

Router, controller và logic tạo câu chạy thật trong Express loopback. Các thao tác model truy vấn/lưu được thay bằng dữ liệu trong RAM. Dùng chữ 回 và năm từ từ JSON Yasashi 1.1, tạo một entry tối giản cho mỗi sách để kiểm tra định dạng. Mẫu Sou dùng chung fixture, không mô tả nội dung sách thực. Các ID, số đếm, ngày hết hạn chỉ thuộc lần chạy này. Chưa xác minh dữ liệu MongoDB, populate, index hoặc TTL thực tế. Các GET không có request body. Mở từng mục để xem toàn bộ JSON.

<details>
<summary>1. Danh sách sách (200)</summary>

`GET /api/kanji-curriculum?list=true`

HTTP 200

```json
{
  "success": true,
  "message": "Success",
  "data": [
    "sou-matome-n3-kanji",
    "yasashi-n3-kanji"
  ]
}
```

</details>

<details>
<summary>2. Chương và thống kê Yasashi (200)</summary>

`GET /api/kanji-curriculum?curriculum=yasashi-n3-kanji`

HTTP 200

```json
{
  "success": true,
  "message": "Get curriculum overview successfully",
  "data": [
    {
      "chapter": 1,
      "lessons": [
        {
          "lesson": 1,
          "groupCount": 1,
          "kanjiCount": 1,
          "vocabularyCount": 5
        }
      ]
    }
  ]
}
```

</details>

<details>
<summary>3. Tuần và thống kê Sou (200)</summary>

`GET /api/kanji-curriculum`

HTTP 200

```json
{
  "success": true,
  "message": "Get curriculum overview successfully",
  "data": [
    {
      "week": 1,
      "days": [
        {
          "day": 1,
          "totalEntries": 1,
          "kanjiCount": 1,
          "vocabularyCount": 5
        },
        {
          "day": 2,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 3,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 4,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 5,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 6,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 7,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        }
      ]
    },
    {
      "week": 2,
      "days": [
        {
          "day": 1,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 2,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 3,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 4,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 5,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 6,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 7,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        }
      ]
    },
    {
      "week": 3,
      "days": [
        {
          "day": 1,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 2,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 3,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 4,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 5,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 6,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 7,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        }
      ]
    },
    {
      "week": 4,
      "days": [
        {
          "day": 1,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 2,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 3,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 4,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 5,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 6,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 7,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        }
      ]
    },
    {
      "week": 5,
      "days": [
        {
          "day": 1,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 2,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 3,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 4,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 5,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 6,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 7,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        }
      ]
    },
    {
      "week": 6,
      "days": [
        {
          "day": 1,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 2,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 3,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 4,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 5,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 6,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        },
        {
          "day": 7,
          "totalEntries": 0,
          "kanjiCount": 0,
          "vocabularyCount": 0
        }
      ]
    }
  ]
}
```

</details>

<details>
<summary>4. Nhóm bài 1.1 (200)</summary>

`GET /api/kanji-curriculum/entries?curriculum=yasashi-n3-kanji&chapter=1&lesson=1`

HTTP 200

```json
{
  "success": true,
  "message": "Get curriculum entries successfully",
  "data": [
    {
      "curriculum": "yasashi-n3-kanji",
      "chapter": 1,
      "lesson": 1,
      "group": {
        "number": 1,
        "component": "囗",
        "description": "Cả ba chữ có khung bao quanh, gợi hình dạng được bao bọc.",
        "order": 1
      },
      "order": 1,
      "kanjiId": {
        "kanji": "回",
        "radicalId": null,
        "components": [],
        "hanViet": [
          "HỒI"
        ],
        "meanings": [
          "xoay, vòng, lần"
        ],
        "mnemonic": "",
        "strokes": 0,
        "jlpt": [],
        "frequency": null,
        "notes": "",
        "status": "active",
        "_id": "6b2bbe8da7b95a575a99d2e5",
        "onyomi": [],
        "kunyomi": []
      },
      "vocabularyIds": [
        {
          "word": "回す",
          "hiragana": "まわす",
          "katakana": "",
          "romaji": "",
          "kanjiIds": [
            "6b2bbe8da7b95a575a99d2e5"
          ],
          "meaning": "xoay, vặn; chuyển đi",
          "hanViet": "HỒI",
          "partOfSpeech": [],
          "jlpt": [],
          "wordType": "compound",
          "topic": "",
          "examples": [
            {
              "jp": "ドアノブを右に回すと、ドアが開きます。",
              "hiragana": "",
              "vi": "Vặn tay nắm cửa sang phải thì cửa sẽ mở."
            }
          ],
          "notes": "",
          "image": "",
          "audio": "",
          "status": "active",
          "_id": "6b2bbe8da7b95a575a99d2e6",
          "segments": [],
          "readings": []
        },
        {
          "word": "回る",
          "hiragana": "まわる",
          "katakana": "",
          "romaji": "",
          "kanjiIds": [
            "6b2bbe8da7b95a575a99d2e5"
          ],
          "meaning": "quay; đi vòng quanh",
          "hanViet": "HỒI",
          "partOfSpeech": [],
          "jlpt": [],
          "wordType": "compound",
          "topic": "",
          "examples": [
            {
              "jp": "地球は太陽の周りを回っている。",
              "hiragana": "",
              "vi": "Trái Đất quay quanh Mặt Trời."
            }
          ],
          "notes": "",
          "image": "",
          "audio": "",
          "status": "active",
          "_id": "6b2bbe8da7b95a575a99d2e7",
          "segments": [],
          "readings": []
        },
        {
          "word": "回収",
          "hiragana": "かいしゅう",
          "katakana": "",
          "romaji": "",
          "kanjiIds": [
            "6b2bbe8da7b95a575a99d2e5"
          ],
          "meaning": "thu hồi, thu gom",
          "hanViet": "HỒI THU",
          "partOfSpeech": [],
          "jlpt": [],
          "wordType": "compound",
          "topic": "",
          "examples": [
            {
              "jp": "テストが終わったら、答案用紙を回収します。",
              "hiragana": "",
              "vi": "Sau khi bài kiểm tra kết thúc, tôi sẽ thu lại giấy làm bài."
            }
          ],
          "notes": "",
          "image": "",
          "audio": "",
          "status": "active",
          "_id": "6b2bbe8da7b95a575a99d2e8",
          "segments": [],
          "readings": []
        },
        {
          "word": "次回",
          "hiragana": "じかい",
          "katakana": "",
          "romaji": "",
          "kanjiIds": [
            "6b2bbe8da7b95a575a99d2e5"
          ],
          "meaning": "lần sau, lần tới",
          "hanViet": "THỨ HỒI",
          "partOfSpeech": [],
          "jlpt": [],
          "wordType": "compound",
          "topic": "",
          "examples": [
            {
              "jp": "次回の授業では、この続きをやりましょう。",
              "hiragana": "",
              "vi": "Buổi học sau, chúng ta hãy học tiếp phần này."
            }
          ],
          "notes": "",
          "image": "",
          "audio": "",
          "status": "active",
          "_id": "6b2bbe8da7b95a575a99d2e9",
          "segments": [],
          "readings": []
        },
        {
          "word": "遠回り",
          "hiragana": "とおまわり",
          "katakana": "",
          "romaji": "",
          "kanjiIds": [
            "6b2bbe8da7b95a575a99d2e5"
          ],
          "meaning": "đi đường vòng",
          "hanViet": "VIỄN HỒI",
          "partOfSpeech": [],
          "jlpt": [],
          "wordType": "compound",
          "topic": "",
          "examples": [
            {
              "jp": "工事中だったので、遠回りして帰った。",
              "hiragana": "",
              "vi": "Vì đang thi công nên tôi đi đường vòng về nhà."
            }
          ],
          "notes": "",
          "image": "",
          "audio": "",
          "status": "active",
          "_id": "6b2bbe8da7b95a575a99d2ea",
          "segments": [],
          "readings": []
        }
      ],
      "_id": "6b2bbe8da7b95a575a99d2eb"
    }
  ]
}
```

</details>

<details>
<summary>5. Sou tuần 1 ngày 1 (200)</summary>

`GET /api/kanji-curriculum/entries?week=1&day=1`

HTTP 200

```json
{
  "success": true,
  "message": "Get curriculum entries successfully",
  "data": [
    {
      "curriculum": "sou-matome-n3-kanji",
      "week": 1,
      "day": 1,
      "order": 1,
      "kanjiId": {
        "kanji": "回",
        "radicalId": null,
        "components": [],
        "hanViet": [
          "HỒI"
        ],
        "meanings": [
          "xoay, vòng, lần"
        ],
        "mnemonic": "",
        "strokes": 0,
        "jlpt": [],
        "frequency": null,
        "notes": "",
        "status": "active",
        "_id": "6b2bbe8da7b95a575a99d2e5",
        "onyomi": [],
        "kunyomi": []
      },
      "vocabularyIds": [
        {
          "word": "回す",
          "hiragana": "まわす",
          "katakana": "",
          "romaji": "",
          "kanjiIds": [
            "6b2bbe8da7b95a575a99d2e5"
          ],
          "meaning": "xoay, vặn; chuyển đi",
          "hanViet": "HỒI",
          "partOfSpeech": [],
          "jlpt": [],
          "wordType": "compound",
          "topic": "",
          "examples": [
            {
              "jp": "ドアノブを右に回すと、ドアが開きます。",
              "hiragana": "",
              "vi": "Vặn tay nắm cửa sang phải thì cửa sẽ mở."
            }
          ],
          "notes": "",
          "image": "",
          "audio": "",
          "status": "active",
          "_id": "6b2bbe8da7b95a575a99d2e6",
          "segments": [],
          "readings": []
        },
        {
          "word": "回る",
          "hiragana": "まわる",
          "katakana": "",
          "romaji": "",
          "kanjiIds": [
            "6b2bbe8da7b95a575a99d2e5"
          ],
          "meaning": "quay; đi vòng quanh",
          "hanViet": "HỒI",
          "partOfSpeech": [],
          "jlpt": [],
          "wordType": "compound",
          "topic": "",
          "examples": [
            {
              "jp": "地球は太陽の周りを回っている。",
              "hiragana": "",
              "vi": "Trái Đất quay quanh Mặt Trời."
            }
          ],
          "notes": "",
          "image": "",
          "audio": "",
          "status": "active",
          "_id": "6b2bbe8da7b95a575a99d2e7",
          "segments": [],
          "readings": []
        },
        {
          "word": "回収",
          "hiragana": "かいしゅう",
          "katakana": "",
          "romaji": "",
          "kanjiIds": [
            "6b2bbe8da7b95a575a99d2e5"
          ],
          "meaning": "thu hồi, thu gom",
          "hanViet": "HỒI THU",
          "partOfSpeech": [],
          "jlpt": [],
          "wordType": "compound",
          "topic": "",
          "examples": [
            {
              "jp": "テストが終わったら、答案用紙を回収します。",
              "hiragana": "",
              "vi": "Sau khi bài kiểm tra kết thúc, tôi sẽ thu lại giấy làm bài."
            }
          ],
          "notes": "",
          "image": "",
          "audio": "",
          "status": "active",
          "_id": "6b2bbe8da7b95a575a99d2e8",
          "segments": [],
          "readings": []
        },
        {
          "word": "次回",
          "hiragana": "じかい",
          "katakana": "",
          "romaji": "",
          "kanjiIds": [
            "6b2bbe8da7b95a575a99d2e5"
          ],
          "meaning": "lần sau, lần tới",
          "hanViet": "THỨ HỒI",
          "partOfSpeech": [],
          "jlpt": [],
          "wordType": "compound",
          "topic": "",
          "examples": [
            {
              "jp": "次回の授業では、この続きをやりましょう。",
              "hiragana": "",
              "vi": "Buổi học sau, chúng ta hãy học tiếp phần này."
            }
          ],
          "notes": "",
          "image": "",
          "audio": "",
          "status": "active",
          "_id": "6b2bbe8da7b95a575a99d2e9",
          "segments": [],
          "readings": []
        },
        {
          "word": "遠回り",
          "hiragana": "とおまわり",
          "katakana": "",
          "romaji": "",
          "kanjiIds": [
            "6b2bbe8da7b95a575a99d2e5"
          ],
          "meaning": "đi đường vòng",
          "hanViet": "VIỄN HỒI",
          "partOfSpeech": [],
          "jlpt": [],
          "wordType": "compound",
          "topic": "",
          "examples": [
            {
              "jp": "工事中だったので、遠回りして帰った。",
              "hiragana": "",
              "vi": "Vì đang thi công nên tôi đi đường vòng về nhà."
            }
          ],
          "notes": "",
          "image": "",
          "audio": "",
          "status": "active",
          "_id": "6b2bbe8da7b95a575a99d2ea",
          "segments": [],
          "readings": []
        }
      ],
      "_id": "6b2bbe8da7b95a575a99d2ec"
    }
  ]
}
```

</details>

<details>
<summary>6. Chi tiết entry (200)</summary>

`GET /api/kanji-curriculum/entries/6b2bbe8da7b95a575a99d2eb`

HTTP 200

```json
{
  "success": true,
  "message": "Get curriculum entry successfully",
  "data": {
    "curriculum": "yasashi-n3-kanji",
    "chapter": 1,
    "lesson": 1,
    "group": {
      "number": 1,
      "component": "囗",
      "description": "Cả ba chữ có khung bao quanh, gợi hình dạng được bao bọc.",
      "order": 1
    },
    "order": 1,
    "kanjiId": {
      "kanji": "回",
      "radicalId": null,
      "components": [],
      "hanViet": [
        "HỒI"
      ],
      "meanings": [
        "xoay, vòng, lần"
      ],
      "mnemonic": "",
      "strokes": 0,
      "jlpt": [],
      "frequency": null,
      "notes": "",
      "status": "active",
      "_id": "6b2bbe8da7b95a575a99d2e5",
      "onyomi": [],
      "kunyomi": []
    },
    "vocabularyIds": [
      {
        "word": "回す",
        "hiragana": "まわす",
        "katakana": "",
        "romaji": "",
        "kanjiIds": [
          "6b2bbe8da7b95a575a99d2e5"
        ],
        "meaning": "xoay, vặn; chuyển đi",
        "hanViet": "HỒI",
        "partOfSpeech": [],
        "jlpt": [],
        "wordType": "compound",
        "topic": "",
        "examples": [
          {
            "jp": "ドアノブを右に回すと、ドアが開きます。",
            "hiragana": "",
            "vi": "Vặn tay nắm cửa sang phải thì cửa sẽ mở."
          }
        ],
        "notes": "",
        "image": "",
        "audio": "",
        "status": "active",
        "_id": "6b2bbe8da7b95a575a99d2e6",
        "segments": [],
        "readings": []
      },
      {
        "word": "回る",
        "hiragana": "まわる",
        "katakana": "",
        "romaji": "",
        "kanjiIds": [
          "6b2bbe8da7b95a575a99d2e5"
        ],
        "meaning": "quay; đi vòng quanh",
        "hanViet": "HỒI",
        "partOfSpeech": [],
        "jlpt": [],
        "wordType": "compound",
        "topic": "",
        "examples": [
          {
            "jp": "地球は太陽の周りを回っている。",
            "hiragana": "",
            "vi": "Trái Đất quay quanh Mặt Trời."
          }
        ],
        "notes": "",
        "image": "",
        "audio": "",
        "status": "active",
        "_id": "6b2bbe8da7b95a575a99d2e7",
        "segments": [],
        "readings": []
      },
      {
        "word": "回収",
        "hiragana": "かいしゅう",
        "katakana": "",
        "romaji": "",
        "kanjiIds": [
          "6b2bbe8da7b95a575a99d2e5"
        ],
        "meaning": "thu hồi, thu gom",
        "hanViet": "HỒI THU",
        "partOfSpeech": [],
        "jlpt": [],
        "wordType": "compound",
        "topic": "",
        "examples": [
          {
            "jp": "テストが終わったら、答案用紙を回収します。",
            "hiragana": "",
            "vi": "Sau khi bài kiểm tra kết thúc, tôi sẽ thu lại giấy làm bài."
          }
        ],
        "notes": "",
        "image": "",
        "audio": "",
        "status": "active",
        "_id": "6b2bbe8da7b95a575a99d2e8",
        "segments": [],
        "readings": []
      },
      {
        "word": "次回",
        "hiragana": "じかい",
        "katakana": "",
        "romaji": "",
        "kanjiIds": [
          "6b2bbe8da7b95a575a99d2e5"
        ],
        "meaning": "lần sau, lần tới",
        "hanViet": "THỨ HỒI",
        "partOfSpeech": [],
        "jlpt": [],
        "wordType": "compound",
        "topic": "",
        "examples": [
          {
            "jp": "次回の授業では、この続きをやりましょう。",
            "hiragana": "",
            "vi": "Buổi học sau, chúng ta hãy học tiếp phần này."
          }
        ],
        "notes": "",
        "image": "",
        "audio": "",
        "status": "active",
        "_id": "6b2bbe8da7b95a575a99d2e9",
        "segments": [],
        "readings": []
      },
      {
        "word": "遠回り",
        "hiragana": "とおまわり",
        "katakana": "",
        "romaji": "",
        "kanjiIds": [
          "6b2bbe8da7b95a575a99d2e5"
        ],
        "meaning": "đi đường vòng",
        "hanViet": "VIỄN HỒI",
        "partOfSpeech": [],
        "jlpt": [],
        "wordType": "compound",
        "topic": "",
        "examples": [
          {
            "jp": "工事中だったので、遠回りして帰った。",
            "hiragana": "",
            "vi": "Vì đang thi công nên tôi đi đường vòng về nhà."
          }
        ],
        "notes": "",
        "image": "",
        "audio": "",
        "status": "active",
        "_id": "6b2bbe8da7b95a575a99d2ea",
        "segments": [],
        "readings": []
      }
    ],
    "_id": "6b2bbe8da7b95a575a99d2eb",
    "kanji": {
      "kanji": "回",
      "radicalId": null,
      "components": [],
      "hanViet": [
        "HỒI"
      ],
      "meanings": [
        "xoay, vòng, lần"
      ],
      "mnemonic": "",
      "strokes": 0,
      "jlpt": [],
      "frequency": null,
      "notes": "",
      "status": "active",
      "_id": "6b2bbe8da7b95a575a99d2e5",
      "onyomi": [],
      "kunyomi": []
    },
    "relatedVocabulary": [
      {
        "word": "回す",
        "hiragana": "まわす",
        "katakana": "",
        "romaji": "",
        "kanjiIds": [
          "6b2bbe8da7b95a575a99d2e5"
        ],
        "meaning": "xoay, vặn; chuyển đi",
        "hanViet": "HỒI",
        "partOfSpeech": [],
        "jlpt": [],
        "wordType": "compound",
        "topic": "",
        "examples": [
          {
            "jp": "ドアノブを右に回すと、ドアが開きます。",
            "hiragana": "",
            "vi": "Vặn tay nắm cửa sang phải thì cửa sẽ mở."
          }
        ],
        "notes": "",
        "image": "",
        "audio": "",
        "status": "active",
        "_id": "6b2bbe8da7b95a575a99d2e6",
        "segments": [],
        "readings": []
      },
      {
        "word": "回る",
        "hiragana": "まわる",
        "katakana": "",
        "romaji": "",
        "kanjiIds": [
          "6b2bbe8da7b95a575a99d2e5"
        ],
        "meaning": "quay; đi vòng quanh",
        "hanViet": "HỒI",
        "partOfSpeech": [],
        "jlpt": [],
        "wordType": "compound",
        "topic": "",
        "examples": [
          {
            "jp": "地球は太陽の周りを回っている。",
            "hiragana": "",
            "vi": "Trái Đất quay quanh Mặt Trời."
          }
        ],
        "notes": "",
        "image": "",
        "audio": "",
        "status": "active",
        "_id": "6b2bbe8da7b95a575a99d2e7",
        "segments": [],
        "readings": []
      },
      {
        "word": "回収",
        "hiragana": "かいしゅう",
        "katakana": "",
        "romaji": "",
        "kanjiIds": [
          "6b2bbe8da7b95a575a99d2e5"
        ],
        "meaning": "thu hồi, thu gom",
        "hanViet": "HỒI THU",
        "partOfSpeech": [],
        "jlpt": [],
        "wordType": "compound",
        "topic": "",
        "examples": [
          {
            "jp": "テストが終わったら、答案用紙を回収します。",
            "hiragana": "",
            "vi": "Sau khi bài kiểm tra kết thúc, tôi sẽ thu lại giấy làm bài."
          }
        ],
        "notes": "",
        "image": "",
        "audio": "",
        "status": "active",
        "_id": "6b2bbe8da7b95a575a99d2e8",
        "segments": [],
        "readings": []
      },
      {
        "word": "次回",
        "hiragana": "じかい",
        "katakana": "",
        "romaji": "",
        "kanjiIds": [
          "6b2bbe8da7b95a575a99d2e5"
        ],
        "meaning": "lần sau, lần tới",
        "hanViet": "THỨ HỒI",
        "partOfSpeech": [],
        "jlpt": [],
        "wordType": "compound",
        "topic": "",
        "examples": [
          {
            "jp": "次回の授業では、この続きをやりましょう。",
            "hiragana": "",
            "vi": "Buổi học sau, chúng ta hãy học tiếp phần này."
          }
        ],
        "notes": "",
        "image": "",
        "audio": "",
        "status": "active",
        "_id": "6b2bbe8da7b95a575a99d2e9",
        "segments": [],
        "readings": []
      },
      {
        "word": "遠回り",
        "hiragana": "とおまわり",
        "katakana": "",
        "romaji": "",
        "kanjiIds": [
          "6b2bbe8da7b95a575a99d2e5"
        ],
        "meaning": "đi đường vòng",
        "hanViet": "VIỄN HỒI",
        "partOfSpeech": [],
        "jlpt": [],
        "wordType": "compound",
        "topic": "",
        "examples": [
          {
            "jp": "工事中だったので、遠回りして帰った。",
            "hiragana": "",
            "vi": "Vì đang thi công nên tôi đi đường vòng về nhà."
          }
        ],
        "notes": "",
        "image": "",
        "audio": "",
        "status": "active",
        "_id": "6b2bbe8da7b95a575a99d2ea",
        "segments": [],
        "readings": []
      }
    ],
    "kanjiDetails": {
      "id": "6b2bbe8da7b95a575a99d2e5",
      "kanji": "回",
      "onyomi": [],
      "kunyomi": [],
      "hanViet": [
        "HỒI"
      ],
      "meanings": [
        "xoay, vòng, lần"
      ],
      "radical": null
    }
  }
}
```

</details>

<details>
<summary>7. Từ liên quan Yasashi (200)</summary>

`GET /api/kanji-curriculum/vocabulary?curriculum=yasashi-n3-kanji&chapter=1&lesson=1`

HTTP 200

```json
{
  "success": true,
  "message": "Related vocabulary",
  "data": [
    {
      "word": "回す",
      "hiragana": "まわす",
      "katakana": "",
      "romaji": "",
      "kanjiIds": [
        "6b2bbe8da7b95a575a99d2e5"
      ],
      "meaning": "xoay, vặn; chuyển đi",
      "hanViet": "HỒI",
      "partOfSpeech": [],
      "jlpt": [],
      "wordType": "compound",
      "topic": "",
      "examples": [
        {
          "jp": "ドアノブを右に回すと、ドアが開きます。",
          "hiragana": "",
          "vi": "Vặn tay nắm cửa sang phải thì cửa sẽ mở."
        }
      ],
      "notes": "",
      "image": "",
      "audio": "",
      "status": "active",
      "_id": "6b2bbe8da7b95a575a99d2e6",
      "segments": [],
      "readings": []
    },
    {
      "word": "回る",
      "hiragana": "まわる",
      "katakana": "",
      "romaji": "",
      "kanjiIds": [
        "6b2bbe8da7b95a575a99d2e5"
      ],
      "meaning": "quay; đi vòng quanh",
      "hanViet": "HỒI",
      "partOfSpeech": [],
      "jlpt": [],
      "wordType": "compound",
      "topic": "",
      "examples": [
        {
          "jp": "地球は太陽の周りを回っている。",
          "hiragana": "",
          "vi": "Trái Đất quay quanh Mặt Trời."
        }
      ],
      "notes": "",
      "image": "",
      "audio": "",
      "status": "active",
      "_id": "6b2bbe8da7b95a575a99d2e7",
      "segments": [],
      "readings": []
    },
    {
      "word": "回収",
      "hiragana": "かいしゅう",
      "katakana": "",
      "romaji": "",
      "kanjiIds": [
        "6b2bbe8da7b95a575a99d2e5"
      ],
      "meaning": "thu hồi, thu gom",
      "hanViet": "HỒI THU",
      "partOfSpeech": [],
      "jlpt": [],
      "wordType": "compound",
      "topic": "",
      "examples": [
        {
          "jp": "テストが終わったら、答案用紙を回収します。",
          "hiragana": "",
          "vi": "Sau khi bài kiểm tra kết thúc, tôi sẽ thu lại giấy làm bài."
        }
      ],
      "notes": "",
      "image": "",
      "audio": "",
      "status": "active",
      "_id": "6b2bbe8da7b95a575a99d2e8",
      "segments": [],
      "readings": []
    },
    {
      "word": "次回",
      "hiragana": "じかい",
      "katakana": "",
      "romaji": "",
      "kanjiIds": [
        "6b2bbe8da7b95a575a99d2e5"
      ],
      "meaning": "lần sau, lần tới",
      "hanViet": "THỨ HỒI",
      "partOfSpeech": [],
      "jlpt": [],
      "wordType": "compound",
      "topic": "",
      "examples": [
        {
          "jp": "次回の授業では、この続きをやりましょう。",
          "hiragana": "",
          "vi": "Buổi học sau, chúng ta hãy học tiếp phần này."
        }
      ],
      "notes": "",
      "image": "",
      "audio": "",
      "status": "active",
      "_id": "6b2bbe8da7b95a575a99d2e9",
      "segments": [],
      "readings": []
    },
    {
      "word": "遠回り",
      "hiragana": "とおまわり",
      "katakana": "",
      "romaji": "",
      "kanjiIds": [
        "6b2bbe8da7b95a575a99d2e5"
      ],
      "meaning": "đi đường vòng",
      "hanViet": "VIỄN HỒI",
      "partOfSpeech": [],
      "jlpt": [],
      "wordType": "compound",
      "topic": "",
      "examples": [
        {
          "jp": "工事中だったので、遠回りして帰った。",
          "hiragana": "",
          "vi": "Vì đang thi công nên tôi đi đường vòng về nhà."
        }
      ],
      "notes": "",
      "image": "",
      "audio": "",
      "status": "active",
      "_id": "6b2bbe8da7b95a575a99d2ea",
      "segments": [],
      "readings": []
    }
  ],
  "total": 5
}
```

</details>

<details>
<summary>8. Tra theo chữ (200)</summary>

`GET /api/kanji-vocabulary?kanjiId=6b2bbe8da7b95a575a99d2e5&limit=1`

HTTP 200

```json
{
  "success": true,
  "message": "Get kanji vocabulary successfully",
  "data": [
    {
      "word": "回す",
      "hiragana": "まわす",
      "katakana": "",
      "romaji": "",
      "kanjiIds": [
        {
          "kanji": "回",
          "radicalId": null,
          "components": [],
          "hanViet": [
            "HỒI"
          ],
          "meanings": [
            "xoay, vòng, lần"
          ],
          "mnemonic": "",
          "strokes": 0,
          "jlpt": [],
          "frequency": null,
          "notes": "",
          "status": "active",
          "_id": "6b2bbe8da7b95a575a99d2e5",
          "onyomi": [],
          "kunyomi": []
        }
      ],
      "meaning": "xoay, vặn; chuyển đi",
      "hanViet": "HỒI",
      "partOfSpeech": [],
      "jlpt": [],
      "wordType": "compound",
      "topic": "",
      "examples": [
        {
          "jp": "ドアノブを右に回すと、ドアが開きます。",
          "hiragana": "",
          "vi": "Vặn tay nắm cửa sang phải thì cửa sẽ mở."
        }
      ],
      "notes": "",
      "image": "",
      "audio": "",
      "status": "active",
      "_id": "6b2bbe8da7b95a575a99d2e6",
      "segments": [],
      "readings": []
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 1,
    "total": 5,
    "totalPages": 5
  }
}
```

</details>

<details>
<summary>9. Chi tiết từ (200)</summary>

`GET /api/kanji-vocabulary/6b2bbe8da7b95a575a99d2e6`

HTTP 200

```json
{
  "success": true,
  "message": "Get kanji vocabulary successfully",
  "data": {
    "word": "回す",
    "hiragana": "まわす",
    "katakana": "",
    "romaji": "",
    "kanjiIds": [
      {
        "kanji": "回",
        "radicalId": null,
        "components": [],
        "hanViet": [
          "HỒI"
        ],
        "meanings": [
          "xoay, vòng, lần"
        ],
        "mnemonic": "",
        "strokes": 0,
        "jlpt": [],
        "frequency": null,
        "notes": "",
        "status": "active",
        "_id": "6b2bbe8da7b95a575a99d2e5",
        "onyomi": [],
        "kunyomi": []
      }
    ],
    "meaning": "xoay, vặn; chuyển đi",
    "hanViet": "HỒI",
    "partOfSpeech": [],
    "jlpt": [],
    "wordType": "compound",
    "topic": "",
    "examples": [
      {
        "jp": "ドアノブを右に回すと、ドアが開きます。",
        "hiragana": "",
        "vi": "Vặn tay nắm cửa sang phải thì cửa sẽ mở."
      }
    ],
    "notes": "",
    "image": "",
    "audio": "",
    "status": "active",
    "_id": "6b2bbe8da7b95a575a99d2e6",
    "segments": [],
    "readings": []
  }
}
```

</details>

<details>
<summary>10. Mở Flashcard hai hướng (200)</summary>

`POST /api/kanji/review-session`

```json
{
  "curriculum": "yasashi-n3-kanji",
  "chapter": 1,
  "lesson": 1,
  "mode": "flashcard",
  "directions": [
    "jp_vi",
    "vi_jp"
  ],
  "limit": 1
}
```

HTTP 200

```json
{
  "success": true,
  "message": "Get flashcard review session successfully",
  "data": {
    "mode": "flashcard",
    "total": 2,
    "cards": [
      {
        "id": "vocabulary-6b2bbe8da7b95a575a99d2e6-jp_vi",
        "itemType": "vocabulary",
        "itemId": "6b2bbe8da7b95a575a99d2e6",
        "direction": "jp_vi",
        "front": "回す",
        "back": {
          "examples": [
            {
              "jp": "ドアノブを右に回すと、ドアが開きます。",
              "hiragana": "",
              "vi": "Vặn tay nắm cửa sang phải thì cửa sẽ mở."
            }
          ],
          "segments": [],
          "readings": [],
          "word": "回す",
          "hanViet": "HỒI",
          "hiragana": "まわす",
          "meaning": "xoay, vặn; chuyển đi",
          "jp": "回す",
          "vi": "xoay, vặn; chuyển đi"
        }
      },
      {
        "id": "vocabulary-6b2bbe8da7b95a575a99d2e6-vi_jp",
        "itemType": "vocabulary",
        "itemId": "6b2bbe8da7b95a575a99d2e6",
        "direction": "vi_jp",
        "front": "xoay, vặn; chuyển đi",
        "back": {
          "examples": [
            {
              "jp": "ドアノブを右に回すと、ドアが開きます。",
              "hiragana": "",
              "vi": "Vặn tay nắm cửa sang phải thì cửa sẽ mở."
            }
          ],
          "segments": [],
          "readings": [],
          "word": "回す",
          "hanViet": "HỒI",
          "hiragana": "まわす",
          "meaning": "xoay, vặn; chuyển đi",
          "jp": "回す",
          "vi": "xoay, vặn; chuyển đi"
        }
      }
    ]
  },
  "curriculum": "yasashi-n3-kanji",
  "selections": [
    {
      "chapter": 1,
      "lesson": 1
    }
  ],
  "weeks": [],
  "days": [],
  "contentType": "vocabulary",
  "mode": "flashcard",
  "directions": [
    "jp_vi",
    "vi_jp"
  ],
  "limit": 1,
  "reviewId": "6b2bbe8da7b95a575a99d2ed",
  "expiresAt": "2026-12-30T12:29:01.612Z",
  "progress": {
    "selectedVocabs": 1,
    "reviewedVocabs": 0,
    "total": 2,
    "remaining": 2,
    "completed": false
  }
}
```

</details>

<details>
<summary>11. Lưu hướng đầu (200)</summary>

`POST /api/kanji/review-session/complete`

```json
{
  "reviewId": "6b2bbe8da7b95a575a99d2ed",
  "itemType": "vocabulary",
  "itemId": "6b2bbe8da7b95a575a99d2e6",
  "direction": "jp_vi"
}
```

HTTP 200

```json
{
  "success": true,
  "message": "Review item marked as completed",
  "data": {
    "reviewId": "6b2bbe8da7b95a575a99d2ed",
    "itemType": "vocabulary",
    "itemId": "6b2bbe8da7b95a575a99d2e6",
    "completed": true,
    "remaining": 1,
    "selected": 2,
    "reviewed": 1
  },
  "reviewId": "6b2bbe8da7b95a575a99d2ed"
}
```

</details>

<details>
<summary>12. Resume còn một câu (200)</summary>

`POST /api/kanji/review-session`

```json
{
  "reviewId": "6b2bbe8da7b95a575a99d2ed"
}
```

HTTP 200

```json
{
  "success": true,
  "message": "Get flashcard review session successfully",
  "data": {
    "mode": "flashcard",
    "total": 1,
    "cards": [
      {
        "id": "vocabulary-6b2bbe8da7b95a575a99d2e6-vi_jp",
        "itemType": "vocabulary",
        "itemId": "6b2bbe8da7b95a575a99d2e6",
        "direction": "vi_jp",
        "front": "xoay, vặn; chuyển đi",
        "back": {
          "examples": [
            {
              "jp": "ドアノブを右に回すと、ドアが開きます。",
              "hiragana": "",
              "vi": "Vặn tay nắm cửa sang phải thì cửa sẽ mở."
            }
          ],
          "segments": [],
          "readings": [],
          "word": "回す",
          "hanViet": "HỒI",
          "hiragana": "まわす",
          "meaning": "xoay, vặn; chuyển đi",
          "jp": "回す",
          "vi": "xoay, vặn; chuyển đi"
        }
      }
    ]
  },
  "curriculum": "yasashi-n3-kanji",
  "selections": [
    {
      "chapter": 1,
      "lesson": 1
    }
  ],
  "weeks": [],
  "days": [],
  "contentType": "vocabulary",
  "mode": "flashcard",
  "directions": [
    "jp_vi",
    "vi_jp"
  ],
  "limit": 1,
  "reviewId": "6b2bbe8da7b95a575a99d2ed",
  "expiresAt": "2026-12-30T12:29:01.612Z",
  "progress": {
    "selectedVocabs": 1,
    "reviewedVocabs": 0,
    "total": 2,
    "remaining": 1,
    "completed": false
  }
}
```

</details>

<details>
<summary>13. Lưu hướng cuối (200)</summary>

`POST /api/kanji/review-session/complete`

```json
{
  "reviewId": "6b2bbe8da7b95a575a99d2ed",
  "itemType": "vocabulary",
  "itemId": "6b2bbe8da7b95a575a99d2e6",
  "direction": "vi_jp"
}
```

HTTP 200

```json
{
  "success": true,
  "message": "Review item marked as completed",
  "data": {
    "reviewId": "6b2bbe8da7b95a575a99d2ed",
    "itemType": "vocabulary",
    "itemId": "6b2bbe8da7b95a575a99d2e6",
    "completed": true,
    "remaining": 0,
    "selected": 2,
    "reviewed": 2
  },
  "reviewId": "6b2bbe8da7b95a575a99d2ed"
}
```

</details>

<details>
<summary>14. Resume khi hoàn tất (200)</summary>

`POST /api/kanji/review-session`

```json
{
  "reviewId": "6b2bbe8da7b95a575a99d2ed"
}
```

HTTP 200

```json
{
  "success": true,
  "message": "Get flashcard review session successfully",
  "data": {
    "mode": "flashcard",
    "total": 0,
    "cards": []
  },
  "curriculum": "yasashi-n3-kanji",
  "selections": [
    {
      "chapter": 1,
      "lesson": 1
    }
  ],
  "weeks": [],
  "days": [],
  "contentType": "vocabulary",
  "mode": "flashcard",
  "directions": [
    "jp_vi",
    "vi_jp"
  ],
  "limit": 1,
  "reviewId": "6b2bbe8da7b95a575a99d2ed",
  "expiresAt": "2026-12-30T12:29:01.612Z",
  "progress": {
    "selectedVocabs": 1,
    "reviewedVocabs": 1,
    "total": 2,
    "remaining": 0,
    "completed": true
  }
}
```

</details>

<details>
<summary>15. Quiz (200)</summary>

`POST /api/kanji/review-session`

```json
{
  "curriculum": "yasashi-n3-kanji",
  "chapter": 1,
  "lesson": 1,
  "mode": "quiz",
  "directions": [
    "kanji"
  ],
  "limit": 1
}
```

HTTP 200

```json
{
  "success": true,
  "message": "Get quiz review session successfully",
  "data": {
    "mode": "quiz",
    "total": 1,
    "questions": [
      {
        "id": "vocabulary-6b2bbe8da7b95a575a99d2ea-kanji",
        "itemType": "vocabulary",
        "itemId": "6b2bbe8da7b95a575a99d2ea",
        "direction": "kanji",
        "question": "遠回り",
        "correct": "とおまわり",
        "acceptedAnswers": [
          "とおまわり"
        ],
        "choices": [
          "じかい",
          "とおまわり",
          "まわる",
          "かいしゅう"
        ]
      }
    ]
  },
  "curriculum": "yasashi-n3-kanji",
  "selections": [
    {
      "chapter": 1,
      "lesson": 1
    }
  ],
  "weeks": [],
  "days": [],
  "contentType": "vocabulary",
  "mode": "quiz",
  "directions": [
    "kanji"
  ],
  "limit": 1,
  "reviewId": "6b2bbe8da7b95a575a99d2ee",
  "expiresAt": "2026-12-30T12:29:01.641Z",
  "progress": {
    "selectedVocabs": 1,
    "reviewedVocabs": 0,
    "total": 1,
    "remaining": 1,
    "completed": false
  }
}
```

</details>

<details>
<summary>16. Typing (200)</summary>

`POST /api/kanji/review-session`

```json
{
  "curriculum": "yasashi-n3-kanji",
  "chapter": 1,
  "lesson": 1,
  "mode": "typing",
  "directions": [
    "kanji"
  ],
  "limit": 1
}
```

HTTP 200

```json
{
  "success": true,
  "message": "Get typing review session successfully",
  "data": {
    "mode": "typing",
    "total": 1,
    "questions": [
      {
        "id": "vocabulary-6b2bbe8da7b95a575a99d2e9-kanji",
        "itemType": "vocabulary",
        "itemId": "6b2bbe8da7b95a575a99d2e9",
        "direction": "kanji",
        "question": "次回",
        "questionId": "vocabulary-6b2bbe8da7b95a575a99d2e9-kanji",
        "answer": "じかい",
        "answerCells": [
          "じ",
          "か",
          "い"
        ],
        "cellCount": 3,
        "examples": [
          {
            "jp": "次回の授業では、この続きをやりましょう。",
            "hiragana": "",
            "vi": "Buổi học sau, chúng ta hãy học tiếp phần này."
          }
        ],
        "segments": [],
        "readings": [],
        "word": "次回",
        "hanViet": "THỨ HỒI",
        "hiragana": "じかい",
        "meaning": "lần sau, lần tới",
        "kanji": "次回",
        "correct": "じかい",
        "acceptedAnswers": [
          "じかい"
        ]
      }
    ]
  },
  "curriculum": "yasashi-n3-kanji",
  "selections": [
    {
      "chapter": 1,
      "lesson": 1
    }
  ],
  "weeks": [],
  "days": [],
  "contentType": "vocabulary",
  "mode": "typing",
  "directions": [
    "kanji"
  ],
  "limit": 1,
  "reviewId": "6b2bbe8da7b95a575a99d2ef",
  "expiresAt": "2026-12-30T12:29:01.645Z",
  "progress": {
    "selectedVocabs": 1,
    "reviewedVocabs": 0,
    "total": 1,
    "remaining": 1,
    "completed": false
  }
}
```

</details>

<details>
<summary>17. Mở Sou qua GET (200)</summary>

`GET /api/kanji/review-session?week=1&day=1&contentType=vocabulary&limit=1`

HTTP 200

```json
{
  "success": true,
  "message": "Get flashcard review session successfully",
  "data": {
    "mode": "flashcard",
    "total": 1,
    "cards": [
      {
        "id": "vocabulary-6b2bbe8da7b95a575a99d2e7-kanji",
        "itemType": "vocabulary",
        "itemId": "6b2bbe8da7b95a575a99d2e7",
        "direction": "kanji",
        "front": "回る",
        "back": {
          "word": "回る",
          "hanViet": "HỒI",
          "hiragana": "まわる",
          "meaning": "quay; đi vòng quanh"
        }
      }
    ]
  },
  "reviewId": "6b2bbe8da7b95a575a99d2f0",
  "progress": {
    "selectedVocabs": 5,
    "reviewedVocabs": 0,
    "total": 5,
    "remaining": 5,
    "completed": false
  }
}
```

</details>

<details>
<summary>18. Lưu item Sou (200)</summary>

`POST /api/kanji/review-session/complete`

```json
{
  "reviewId": "6b2bbe8da7b95a575a99d2f0",
  "itemId": "6b2bbe8da7b95a575a99d2e7",
  "itemType": "vocabulary"
}
```

HTTP 200

```json
{
  "success": true,
  "message": "Review item marked as completed",
  "data": {
    "reviewId": "6b2bbe8da7b95a575a99d2f0",
    "itemType": "vocabulary",
    "itemId": "6b2bbe8da7b95a575a99d2e7",
    "completed": true,
    "remaining": 4,
    "selected": 5,
    "reviewed": 1
  },
  "reviewId": "6b2bbe8da7b95a575a99d2f0"
}
```

</details>

<details>
<summary>19. Bài 9.99 trống trong fixture (200)</summary>

`GET /api/kanji-curriculum/entries?curriculum=yasashi-n3-kanji&chapter=9&lesson=99`

HTTP 200

```json
{
  "success": true,
  "message": "Get curriculum entries successfully",
  "data": []
}
```

</details>

<details>
<summary>20. Ôn bài trống (400)</summary>

`POST /api/kanji/review-session`

```json
{
  "curriculum": "yasashi-n3-kanji",
  "chapter": 9,
  "lesson": 99
}
```

HTTP 400

```json
{
  "success": false,
  "message": "No eligible questions for this scope"
}
```

</details>

<details>
<summary>21. Sai giáo trình (400)</summary>

`GET /api/kanji-curriculum/vocabulary?week=1&day=1`

HTTP 400

```json
{
  "success": false,
  "message": "Expected Yasashi curriculum"
}
```

</details>
