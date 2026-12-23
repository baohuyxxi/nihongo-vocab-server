# Kaiwa API — Question Practice V2

## API

Các API công khai nằm dưới `/api/kaiwa`. Response thành công có dạng `{ success, message, data }`. Lỗi có dạng `{ success: false, message }`.

| Method | Path | Tham số |
| --- | --- | --- |
| GET | `/dialogues` | Query tùy chọn `textbook`, `lesson`, `level`. Trả danh sách tóm tắt. |
| GET | `/dialogues/:id` | MongoDB ObjectId. Trả speakers và lines theo thứ tự. |
| GET | `/questions` | Query tùy chọn `textbook`, `lesson` hoặc `lessons`, `source`, `difficulty`, `limit`. Trả câu đang hoạt động cùng mẫu trả lời. |
| GET | `/questions/stats` | Query bắt buộc `textbook`. Thống kê câu đang hoạt động theo bài và nguồn. |
| POST | `/practice-sessions` | Body `textbook`, `lessons`, `source?`, `limit?`, `shuffle?`. Trả HTTP 201. |
| GET | `/practice-sessions/:id` | Resume bằng ID phiên và bearer token. |
| PATCH | `/practice-sessions/:id` | Body `questionId`, `selfAssessment`, `userAnswer?`. Yêu cầu bearer token. |
| POST | `/practice-sessions/:id/complete` | Không cần body. Yêu cầu bearer token và tự đánh giá đầy đủ. |
| POST | `/practice-sessions/:id/retry` | Không cần body (chấp nhận `{}`). Yêu cầu bearer token của phiên gốc. Trả HTTP 201 với ID và token riêng. |

`textbook` nhận `minna_1` hoặc `minna_2`. `lesson` là số nguyên dương. `source` nhận `textbook`, `custom` hoặc `all` (mặc định). `limit` từ 1 đến 50 (mặc định 50). `difficulty` nhận `easy`, `medium`, `hard`. `level` nhận `N5`, `N4`, `N3`. Danh sách không có dữ liệu trả `[]`. Tạo phiên khi không có câu phù hợp trả 404. Query lạ, lặp hoặc sai kiểu trả 400.

### Ngân hàng câu hỏi

`GET /api/kaiwa/questions?textbook=minna_1&lessons=1,2,3&source=all`

Dùng `lesson=1` cho một bài hoặc `lessons=1,2,3` cho 1–50 mục, phân cách bằng dấu phẩy. Chọn một trong hai tham số. Bỏ cả hai để duyệt mọi bài. Danh sách sắp theo giáo trình, bài, `order`, `source`, rồi `_id`. Mỗi phần tử có `_id` và nội dung giống phần tử trong `questions` của phiên bên dưới.

`GET /api/kaiwa/questions/stats?textbook=minna_1`

```json
{
  "success": true,
  "message": "Success",
  "data": {
    "textbook": "minna_1",
    "totalQuestions": 30,
    "lessons": [
      { "lesson": 1, "total": 10, "textbookCount": 0, "customCount": 10 },
      { "lesson": 2, "total": 20, "textbookCount": 5, "customCount": 15 }
    ]
  }
}
```

MongoDB đếm các câu đang hoạt động của giáo trình, kể cả câu `custom` ở bài chưa có hội thoại. Chỉ trả các bài có câu, theo số bài tăng dần. Khi ngân hàng trống, `totalQuestions` bằng 0 và `lessons` là `[]`.

### Cấu hình phiên

- `lessons` nhận mảng 1–50 số bài dương hoặc chuỗi `"all"` để chọn toàn bộ bài trong giáo trình. Khi chọn `"all"`, `data.lessons` liệt kê các bài thực sự xuất hiện trong bản chụp.
- `limit` nhận 1–50 (gồm 10, 20, 30, 50), mặc định 50. Dùng chuỗi `"all"` để lấy toàn bộ câu phù hợp. `lessons: "all"` và `limit: "all"` là hai lựa chọn độc lập.
- `shuffle` là boolean, mặc định `false`. Khi bật, MongoDB chọn ngẫu nhiên từ toàn bộ tập phù hợp trước khi áp giới hạn. Khi tắt, dùng thứ tự ổn định của API danh sách. Mỗi ID xuất hiện tối đa một lần. Khi có ít câu hơn giới hạn, phiên chứa toàn bộ câu khả dụng.
- `data.config` lưu `{ source, limit, shuffle, lessonSelection }`. `lessonSelection` nhận `"selected"` hoặc `"all"`. Phiên V1 lưu trước khi nâng cấp có thể thiếu `config`.
- Với ngân hàng lớn, server trả 413 nếu bản chụp cùng dung lượng dành cho câu trả lời vượt ngưỡng an toàn của một document MongoDB. Khi đó chọn ít bài hơn hoặc dùng giới hạn số câu.

### Ví dụ

`POST /api/kaiwa/practice-sessions`

```json
{
  "textbook": "minna_2",
  "lessons": [27],
  "source": "custom",
  "limit": 1
}
```

```json
{
  "success": true,
  "message": "Session created",
  "data": {
    "sessionId": "5a7ca827-e8c1-470c-91d3-cb9ce07e416f",
    "accessToken": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    "textbook": "minna_2",
    "lessons": [27],
    "config": { "source": "custom", "limit": 1, "shuffle": false, "lessonSelection": "selected" },
    "questionIds": ["65aa12345678901234567890"],
    "questions": [
      {
        "_id": "65aa12345678901234567890",
        "textbook": "minna_2",
        "lesson": 27,
        "source": "custom",
        "question": {
          "jp": "休みの日に何をしますか。",
          "vi": "Bạn làm gì vào ngày nghỉ?"
        },
        "suggestedAnswers": [
          { "id": "answer_1", "jp": "本を読みます。", "vi": "Tôi đọc sách." },
          { "id": "answer_2", "jp": "散歩します。", "vi": "Tôi đi dạo." }
        ],
        "order": 1
      }
    ],
    "currentIndex": 0,
    "answers": [],
    "status": "in_progress",
    "startedAt": "2026-11-21T03:00:00.000Z",
    "completedAt": null
  }
}
```

`PATCH /api/kaiwa/practice-sessions/5a7ca827-e8c1-470c-91d3-cb9ce07e416f` dùng header `Authorization: Bearer <accessToken>`.

```json
{
  "questionId": "65aa12345678901234567890",
  "selfAssessment": "retry"
}
```

```json
{ "success": false, "message": "Question is outside this session" }
```

Nếu gửi ID của câu ngoài phiên, server trả HTTP 400 như ví dụ trên. PATCH thành công trả phiên và kết quả đã lưu. Gửi lại cùng một đánh giá và nội dung trả lời sẽ trả phiên hiện có. Thay đổi đánh giá đã lưu trả 409. Hoàn thành trước khi đánh giá đủ trả 409.

Lưu ID phiên và token cùng nhau trên thiết bị để resume. Token chỉ xuất hiện lúc tạo phiên. `userAnswer` có thể bỏ qua nếu người học trả lời thành tiếng hoặc muốn giữ nội dung trên thiết bị. `currentIndex` là vị trí câu chưa đánh giá đầu tiên, tính từ 0. Khi đã đánh giá đủ, giá trị bằng số câu hỏi. Cả `known` và `retry` chấp nhận bỏ qua `userAnswer` hoặc gửi `""`. Server lưu tự đánh giá và không chấm nội dung.

### Tạo lượt luyện lại

Gửi `POST /api/kaiwa/practice-sessions/{{sessionId}}/retry` với `Authorization: Bearer {{accessToken}}` của phiên gốc. Phiên đang làm và phiên đã hoàn thành đều dùng được. Server lấy các câu đã đánh dấu `retry` theo thứ tự trong bản chụp gốc, kể cả khi câu đã sửa hoặc xóa khỏi ngân hàng. Response 201 có cùng cấu trúc tạo phiên, với `data.config: { "parentSessionId": "<ID phiên gốc>" }`, `answers: []`, `currentIndex: 0` và `status: "in_progress"`. Lưu riêng ID và token mới để resume.

Bearer token thiếu hoặc sai định dạng trả 401. Token hợp lệ về định dạng nhưng sai phiên, phiên hết hạn, hoặc phiên gốc chưa có câu `retry` trả 404. ID hoặc body sai trả 400. Mỗi lần gọi thành công tạo một phiên mới với TTL 30 ngày và giữ nguyên kết quả phiên gốc.

## MongoDB

| Model | Dữ liệu và ràng buộc |
| --- | --- |
| `KaiwaDialogue` | Giáo trình, bài, tiêu đề, mô tả, cấp độ, nguồn, speakers, lines, timestamps. Unique `{ textbook, lesson }`. Speaker ID, line ID và line order duy nhất trong hội thoại. Line giữ nguyên lượt thoại. |
| `KaiwaQuestion` | Phạm vi, nguồn, liên kết hội thoại/lượt thoại, câu hỏi, mẫu trả lời, thẻ, độ khó, giải thích, thứ tự, audio URL, trạng thái xuất bản và timestamps. Index `{ textbook, lesson, source, order }` và `{ dialogueId }`. Câu sách cần liên kết một lượt thoại sách cùng bài. Câu đang hoạt động cần nghĩa tiếng Việt. `custom` có thể bỏ cả `dialogueId` và `sourceLineId`. |
| `KaiwaPracticeSession` | UUID duy nhất, hash khóa truy cập, owner tùy chọn, giáo trình, bài, danh sách ID và bản chụp câu hỏi, vị trí, tự đánh giá, trạng thái và thời gian. API trả 404 sau 30 ngày kể từ khi tạo. MongoDB TTL dọn bản ghi hết hạn theo chu kỳ. |

Phiên giữ thứ tự và nội dung câu hỏi tại thời điểm tạo. Sửa hoặc xóa câu hỏi trong ngân hàng vẫn cho phép tiếp tục phiên cũ.

## Quản trị và nhập dữ liệu

Đặt `baseUrl` trong Postman theo cổng backend đang chạy. Ví dụ `http://localhost:6000` nếu không đặt biến `PORT`.

| Method | URL Postman | Thành công |
| --- | --- | --- |
| POST | `{{baseUrl}}/api/kaiwa/admin/dialogues` | 201 |
| POST | `{{baseUrl}}/api/kaiwa/admin/questions` | 201 |
| POST | `{{baseUrl}}/api/kaiwa/admin/questions/bulk` | 201 |

Server phải có biến môi trường `ADMIN_API_KEY`. Khởi động lại backend sau khi cập nhật `.env`. Trong Postman, chọn **Authorization → API Key**, đặt **Key** là `x-admin-key`, **Value** là `{{adminKey}}` và **Add to** là **Header**. Đặt giá trị bí mật trong biến local `adminKey` của Postman. Ở tab **Body**, chọn **raw → JSON** để gửi `Content-Type: application/json`.

Body mẫu cho dialogue tự biên soạn.

```json
{
  "textbook": "minna_2",
  "lesson": 27,
  "title": "Kế hoạch ngày nghỉ",
  "source": "custom",
  "speakers": [
    { "id": "speaker_1", "name": "アキ", "voiceId": null }
  ],
  "lines": [
    {
      "id": "line_1",
      "order": 1,
      "speakerId": "speaker_1",
      "jp": "休みの日に何をしますか。",
      "vi": "Bạn làm gì vào ngày nghỉ?"
    }
  ]
}
```

Body mẫu cho câu hỏi tự biên soạn độc lập. Trường bắt buộc gồm `textbook`, `lesson`, `source`, `question.jp` và `order`. `question.vi` bắt buộc khi `isActive` là `true` (mặc định). `question.reading`, `suggestedAnswers`, `grammarTags`, `vocabularyTags`, `difficulty`, `explanation` và `audioUrl` là tùy chọn. Mỗi mẫu trả lời cần `id` riêng trong câu và `jp`.

```json
{
  "textbook": "minna_2",
  "lesson": 27,
  "source": "custom",
  "question": {
    "jp": "休みの日に何をしますか。",
    "vi": "Bạn làm gì vào ngày nghỉ?"
  },
  "suggestedAnswers": [
    { "id": "answer_1", "jp": "本を読みます。", "vi": "Tôi đọc sách." },
    { "id": "answer_2", "jp": "散歩します。", "vi": "Tôi đi dạo." }
  ],
  "order": 1
}
```

Để liên kết câu hỏi với hội thoại mẫu trên, thêm `dialogueId` bằng `data._id` từ response tạo dialogue và `sourceLineId` bằng `line_1`. Với `source: "textbook"`, cả hai trường là bắt buộc và phải tham chiếu đến lượt thoại sách cùng giáo trình và bài.

Body mẫu cho `POST /api/kaiwa/admin/questions/bulk`.

```json
{
  "questions": [
    {
      "textbook": "minna_1",
      "lesson": 1,
      "source": "custom",
      "order": 1,
      "question": { "jp": "学生ですか。", "reading": "がくせいですか。", "vi": "Bạn là học sinh phải không?" },
      "suggestedAnswers": [{ "id": "a1", "jp": "はい、学生です。", "vi": "Vâng, tôi là học sinh." }]
    },
    {
      "textbook": "minna_1",
      "lesson": 1,
      "source": "custom",
      "order": 2,
      "question": { "jp": "先生ですか。", "reading": "せんせいですか。", "vi": "Bạn là giáo viên phải không?" },
      "suggestedAnswers": [{ "id": "a1", "jp": "いいえ、学生です。", "vi": "Không, tôi là học sinh." }]
    }
  ]
}
```

Bulk dùng cùng header `x-admin-key` và schema như POST một câu. Mỗi request nhận 1–50 câu và chịu giới hạn JSON mặc định 100 KB của server. Response 201 có `data: { insertedCount, questions }`, trong đó `questions` là danh sách document mới có `_id` theo thứ tự gửi. Server kiểm tra cả lô trước khi ghi. Lỗi dữ liệu trả 400 với vị trí tính từ 0, ví dụ `questions[1]: ...`, và chưa ghi câu nào.

Mỗi câu được cấp ID mới. Các câu giống nội dung hoặc trùng `order` vẫn có thể được thêm thành bản ghi riêng như API một câu. Gửi lại lô đã thành công sẽ tạo bản ghi mới. Ghi theo thứ tự và dừng ở lỗi ghi đầu tiên. Khi MongoDB xác nhận lỗi ghi, các mục đã ghi được giữ lại. Response trả 409 với lỗi khóa trùng hoặc 500 với lỗi ghi khác, kèm `details: { failedIndex, insertedCount, questionIds }`. `questionIds` gồm ID đã cấp cho cả lô theo thứ tự đầu vào, kể cả mục chưa ghi. Nếu kết quả ghi chưa xác định, server trả 500 với `failedIndex` và `insertedCount` bằng `null`. Đối chiếu các ID với database trước khi gửi lại các mục còn thiếu.

Trong Postman, dùng **No Auth** cho GET ngân hàng, GET thống kê và POST tạo phiên. Dùng **Bearer Token** cho resume, đánh giá, retry và complete. Có thể lưu ID và token ngay sau khi tạo phiên bằng đoạn sau trong **Scripts → Post-response** của request tạo phiên.

```javascript
if (pm.response.code === 201) {
  const { sessionId, accessToken } = pm.response.json().data;
  pm.environment.set("sessionId", sessionId);
  pm.environment.set("accessToken", accessToken);
}
```

Các API quản trị trả JSON theo dạng `{ success, message, data }` khi thành công. JSON hoặc dữ liệu sai trả `400`, thiếu hoặc sai khóa trả `403`, hội thoại trùng giáo trình và bài trả `409`. Câu hỏi dùng index thứ tự không unique theo schema hiện tại.

CLI dùng quyền truy cập database được chỉ định bởi `KAIWA_ADMIN_MONGO_URI`. Chạy từng lệnh thay đổi nội dung một lần để kiểm tra tham chiếu nhất quán.

```powershell
node src/scripts/kaiwaAdmin.js dialogues list
node src/scripts/kaiwaAdmin.js dialogues create dialogue.json
node src/scripts/kaiwaAdmin.js dialogues get <id>
node src/scripts/kaiwaAdmin.js dialogues update <id> changes.json
node src/scripts/kaiwaAdmin.js dialogues delete <id>
node src/scripts/kaiwaAdmin.js questions import <stable-object-id> question.json
```

Hai loại nội dung hỗ trợ cùng các lệnh `list`, `get`, `create`, `update`, `delete` và `import`. `import` bỏ qua ID hiện có, hoặc bài đã có hội thoại, để giữ dữ liệu nhập trước đó. Nhập hội thoại trước câu hỏi liên kết. Dùng ID speaker, line và answer ổn định giữa các lần cập nhật. Các bài chưa có tài liệu nguồn sẽ xuất hiện dưới dạng danh sách trống.

## Kiểm thử và bàn giao frontend

```powershell
$env:KAIWA_TEST_LOCAL_MONGO = '1'
node --test tests/kaiwa.integration.test.js
```

Bộ kiểm thử dùng MongoDB loopback và database tên ngẫu nhiên. Fixture là nội dung tự viết có nguồn `custom`.

Frontend có thể dùng thống kê để hiển thị số câu và chọn nhiều bài. Với phiên đã tạo, hiển thị câu theo `data.questions` và dùng `currentIndex` để resume. Lưu ID cùng bearer token của từng phiên và dùng token đúng phiên khi luyện lại.

Frontend quản lý nhân vật, speaker ID, style, tốc độ, giọng cố định hoặc ngẫu nhiên, tự phát, cache âm thanh và các tùy chọn ẩn/hiện. Question API giữ `audioUrl` cho clip có sẵn. Cấu hình giọng của hội thoại mẫu nằm trong model hội thoại.
