# Grammar Backend V2 — Khảo sát và thiết kế đề xuất

Ngày 24/12/2026 · Phạm vi backend hiện có, MongoDB theo cấu hình local và PDF 170 trang. Chỉ đọc. Mọi tên collection, contract và quy trình ở phần V2 đều là đề xuất.

## 1. Tổng quan

**Đề nghị tách dữ liệu và API V2, giữ Express/Mongoose và V1 trong thời gian đối chiếu.** V1 định danh vị trí trên bài bằng (lesson, order), trình bày cấu trúc dạng đồ thị. Tra từ điển cần định danh một cách dùng ổn định qua nhiều bài. 176 bản ghi có 400 ví dụ đáng xem xét, nhưng thiếu 17 bài liên tiếp và có dấu hiệu gán sai bài. Sửa trực tiếp từng bản ghi sẽ trộn việc biên tập với thay đổi hợp đồng của client.

## 2. File và phụ thuộc

- `vercel.json:3–13` chuyển request về `src/server.js:3–23`. dotenv, connectDB, Cloudinary, cors(), express.json(), route(app). `src/config/db.js:5` gọi mongoose.connect(process.env.MONGO_URI). Không khởi động server khi khảo sát.
- `src/routes/index.js:5,25` gắn `src/routes/grammar.routes.js:1–49` vào /api/grammar. Router gọi trực tiếp `src/controllers/grammar.controller.js:1–293` (C), dùng `src/models/Grammar.js:1–222` (M), mongoose và `src/utils/response.js:1–24`. Không thấy service, repository, validator middleware hay utility tìm kiếm riêng.
- Tìm theo tên và nội dung Grammar/ngữ pháp trong src (kể cả scripts), tests, data, docs và manifest. Không thấy seed, test, CLI import/migration hay script npm riêng cho Grammar. Migration nằm ngay trong C. Ba kết quả tiếng Việt trong data/imports/yasashi/{chapter-05/lesson-01:170, chapter-06/lesson-03:721, chapter-07/lesson-01:1291}.json là câu dịch từ vựng.
- `src/models/KaiwaQuestion.js:29` lưu grammarTags là mảng tối đa 30 chuỗi (80 ký tự), `src/services/kaiwa.service.js:46` chọn field, `src/services/kaiwaAdmin.service.js:9,26` xử lý input. `docs/KAIWA_V1_API.md:172` mô tả tag tùy chọn. Không thấy ref, populate hay import model Grammar từ Kaiwa, Vocabulary hoặc Kanji. `docs/VOCABULARY_BACKEND_ANALYSIS.md:28,39,55,299,319` nhắc cây file và mount. Chưa xác minh client ngoài repo.

## 3. Schema V1

M:149–222 khai báo model Grammar, không có khóa ngoại. Dấu * là required. Chuỗi trim được ghi rõ. Các schema con đều tắt _id.

|Field|Kiểu, ràng buộc|M dòng|
|---|---|---|
|lesson*, order*|Number ≥ 1, chưa kiểm tra nguyên hoặc trần|151–161|
|level|String enum N5/N4/N3/N2/N1, tùy chọn|163–166|
|key*, meaning*, explanation|String trim, explanation tùy chọn|168–183|
|structure, examples, specialCases, notes|Mảng node, ví dụ, ngoại lệ, String theo thứ tự, mặc định []|188–206|
|_id, __v, createdAt, updatedAt|ObjectId, version Number mặc định Mongoose, hai Date nhờ timestamps|208–211|
|node.id*, type*|Number, String enum custom/noun/adj_i/adj_na/verb/keyword|32–50|
|node.label, hiragana, kanji|String trim|52–55,77–85|
|node.verbForm|String enum dictionary, masu, te, ta, nai, potential, volitional, imperative, prohibitive, ba, tara, passive, causative, causative_passive|57–75|
|node.modifiers|Mảng mặc định []. action* String remove/add/replace, from/to String trim tùy chọn|7–26,87–90|
|node.position.row*, col*|Number ≥ 0|95–106|
|node.links|Number[] mặc định [], cạnh đi tới id nội bộ|111–114|
|examples[].jp, hiragana, vi|String trim, đều tùy chọn|123–130|
|specialCases[].original, result, note|String trim, đều tùy chọn|136–143|

M:217–220 unique (lesson↑, order↑), index đơn tăng trên key, level, lesson. Index lesson trùng tiền tố, cần đo trước khi bỏ. Không unique key, không kiểm tra id node trùng, đích cạnh, chu trình, sự phù hợp verbForm/type, nội dung ví dụ hoặc số lượng phần tử.

## 4. API V1 thực tế theo source

Tiền tố `/api/grammar`. R là dòng grammar.routes.js, C là dòng controller. Chỉ hàng đầu đọc query. Không body nếu ghi “—”. G là document mục 3. `successResponse` (response.js:1–13) trả HTTP 200 kể cả tạo mới, dạng `{"success":true,"message":"…","data":[],"total":0}`, total chỉ có khi ghi rõ. `errorResponse` (15–24) trả `{"success":false,"message":"…"}`, mặc định 500. Bảng ghi data thành công và lỗi.

|Method và đường dẫn|Body|Kết quả và xử lý|Bằng chứng|
|---|---|---|---|
|GET /?lesson=17|—|G[], total, tất cả hoặc Number(lesson) nếu truthy, sort lesson/order tăng. Cast lỗi → 500|R21 C11–41 getAllGrammar|
|GET /:id|—|G theo ObjectId, thiếu 404, lỗi cast 500|R23 C47–69 getGrammarById|
|GET /lesson/:lesson|—|G[], total, sort order tăng, NaN 400, lỗi khác 500. Không có bài trả []|R25 C201–224 getGrammarByLesson|
|POST /|G mới|create(req.body), G hoặc mảng nếu gửi mảng, lỗi 400|R30 C75–89 createGrammar|
|PUT /:id|một phần G hoặc mảng lấy phần tử đầu|$set, new và runValidators true, trả G mới, 404/400|R34 C95–119 updateGrammar|
|DELETE /:id|—|findByIdAndDelete xóa thật, null, 404/500|R38 C125–147 deleteGrammar|
|POST /bulk-save|G[]|Có _id → updateOne theo _id, $set cả item. Thiếu → insertOne. null, total = độ dài input, sai dạng 400, lỗi ghi 500|R42 C153–199 bulkSaveGrammar|
|POST /migrate-links|—|Đọc toàn collection, ghi lại structure. Trả trực tiếp 200 `{"success":true,"message":"Đã migrate 2 grammar"}` hoặc 500 success false và message|R44–47 C226–293 migrateGrammarLinks|

Ví dụ body tạo tối thiểu `{"lesson":17,"order":1,"key":"Vないでください","meaning":"Xin đừng" }`. PUT có thể chỉ gửi `{"meaning":"Đề nghị không làm" }`. Bulk trộn hai dạng, item cập nhật cần thêm _id. Không có upsert, không báo matched, không transaction. Không thấy kiểm tra toàn document cho nhánh bulk update như khi create. Ghi một phần có thể xảy ra. Migration chỉ nhận dạng qua phần tử links đầu tiên có to, map toàn mảng sang to rồi bỏ undefined, có thể làm mất cạnh số trong mảng hỗn hợp. Dùng native collection bỏ qua validation model.

Hai đoạn /lesson/:lesson không trùng route một đoạn /:id. Không có phân trang, lọc level, q, tag hoặc tìm trong câu. Không thấy xác thực hay kiểm tra quyền trên cả năm API ghi trong chuỗi middleware đã khảo sát. CORS không cấp quyền quản trị. Lỗi trả err.message trực tiếp. Cần kiểm tra lớp hạ tầng và ưu tiên bảo vệ cả V1 trước triển khai.

## 5. MongoDB đang dùng

Đọc MONGO_URI bằng dotenv như server, Mongoose 9.1.4 với autoIndex và autoCreate tắt. Dùng connection.name, native find và indexes, kiểm tra bản sao trong bộ nhớ. Không gọi API ghi. Kết nối thành công sau khi thử lại với quyền mạng. **nihongo_vocab.grammars** có 176 document, 33/50 bài, N5 125, N4 51. Tên index thực tế _id_, key_1, lesson_1, lesson_1_order_1, level_1 khớp khai báo về tên. Cột DB mục 6 là số document từng bài.

- Cả 176 có _id, lesson, order, level, key, meaning, structure, examples, notes, specialCases, createdAt, updatedAt, __v. Có 173 explanation, thiếu 40.3–40.5 (ký hiệu bài.thứ tự). 172 có node, 161 có ví dụ, 129 có ghi chú, 36 có ngoại lệ. 4 structure rỗng ở 9.4, 9.5, 9.7, 14.4. 15 mảng ví dụ rỗng.
- 534 node với id/type/label/position/links/modifiers/hiragana/verbForm, không thấy kanji. Modifier có action/from/to. Ngoại lệ có original/result/note. 400 ví dụ có đủ jp/hiragana/vi không trắng. Không thấy links phi số, đích thiếu hoặc id lặp trong cùng document. 0 lỗi validateSync sau khi dựng model từ bản đọc, có thể chịu ảnh hưởng cast/default, chưa chứng minh đúng ngữ nghĩa.
- 11 nhóm key trùng nguyên văn (26 document), 11 nhóm sau NFKC và bỏ khoảng trắng (29 document, 158 key phân biệt). Không có cặp giống hệt khi so JSON của key, meaning, explanation, examples, structure, notes, specialCases. So dãy node theo type/label/verbForm/hiragana/kanji/modifiers bỏ layout và cạnh thấy một nhóm không rỗng trùng ở 10.6/13.6/15.6 (xác nhận ですか). Đây chỉ là phép phát hiện ứng viên.
- Sáu nhóm lặp ở 10/13/15 gồm tồn tại, hai trật tự vị trí, の chỉ vị trí, や và xác nhận. Câu hỏi về tương ớt lặp ở 10.7/13.7. Ba nhóm khác là すぎます (39.3/44.4), のに (39.2/45.2), ばあいは (39.1/44.1/45.1). Nhóm còn lại N1 の N2 (2.5/3.4) có nghĩa sở hữu/chủ đề so với xuất xứ/hãng. Cần tách nghĩa. そうです ở 43.1–2 và 47.1 khác cơ sở suy luận dù cùng đuôi. Kiểm tra chồng lấn 46.1 và 46.2 trước khi tách ba thời điểm.
- Ưu tiên rà toàn bài 13, 15, 39, 44. Chẳng hạn 15.1–7 đều xoay quanh tồn tại và vị trí, trong khi trang 47–48 dạy cho phép, cấm và trạng thái. Số bản ghi hiện có không đo được độ phủ kiến thức.

Trích document thực (chiếu một số field, ví dụ cuối chỉ lấy phần tử đầu).

```json
[
 {"lesson":9,"order":4,"level":"N5","key":"Phó từ chỉ mức độ và số lượng","meaning":"Bổ nghĩa cho động từ","structure":[],"examples":[],"notes":["よく/だいたい/すこし + わかります","たくさん/すこし + あります","あまり/ぜんぜん + わかりません/ありません"]},
 {"lesson":40,"order":3,"level":"N4","key":"Động từ thể て + みます","meaning":"Thử làm gì đó","structure":[{"id":1,"type":"verb","label":"Động từ","verbForm":"te","position":{"row":0,"col":0},"links":[2],"modifiers":[]},{"id":2,"type":"keyword","label":"みます","position":{"row":0,"col":1},"links":[],"modifiers":[]}],"examples":[],"notes":[]},
 {"lesson":46,"order":1,"key":"Vる + ところです","examples":[{"jp":"これからたべるところです。","hiragana":"これからたべるところです。","vi":"Bây giờ tôi sẽ ăn."}],"notes":["Có thể dùng これから / 今から để nhấn mạnh thời điểm.","「ところです」 trong bài này chỉ trạng thái sắp xảy ra."]}
]
```

## 6. PDF 50 bài

`docs/textbooks/Ngữ pháp 50 bài  mina .pdf`, FPT University, Japanese Language Training Division. Khảo sát lớp chữ từng trang bằng PDFium trong bộ nhớ, chuẩn hóa số toàn chiều rộng, ghép dòng quanh 第…課, đối chiếu mục, công thức và ví dụ. Dùng số trang vật lý từ 1 vì số in đặt lại nhiều lần. Bìa 1, 36, 65, 95, 129. Trang 160 là dẫn nhập kính ngữ chung trước 49–50. Chia Minna I/II tại 25/26 theo yêu cầu, khác ranh giới tập PDF. Bảng tóm tắt chủ điểm, không phải danh mục đã duyệt.

|Bài|Trang PDF|DB|Mục chính|
|---:|---:|---:|---|
|1|2–4|5|Câu danh từ, phủ định, か, も, の, tuổi|
|2|5–7|6|これ/それ/あれ, この/その/あの, lựa chọn, の lược danh từ|
|3|8–11|5|Chỉ nơi chốn, どちら, xuất xứ, giá, bảng đếm|
|4|12–15|7|Giờ, thứ, thời và phủ định ます, に, から/まで, と|
|5|16–19|6|Ngày tháng, へ hướng, で phương tiện, と đồng hành|
|6|20–22|7|を tân ngữ, で nơi làm, ませんか/ましょう, 何|
|7|23–25|5|で công cụ/ngôn ngữ, cho nhận, もう|
|8|26–30|8|Tính từ い/な, phủ định, bổ nghĩa, mức độ, が nối vế|
|9|31–32|7|が sở thích/năng lực, phó từ, から nguyên nhân|
|10|33–35|7|あります/います, に, は/が, vị trí, や|
|11|37–38|5|Lượng từ, khoảng thời gian, tần suất, だけ|
|12|39–40|5|Quá khứ N/A, より, どちら, so sánh nhất|
|13|41–43|7|ほしい, たい, đi để làm, どこか/何か|
|14|44–46|4|Nhóm động từ, て, てください, đề nghị giúp, ています|
|15|47–48|7|てもいい, てはいけない, trạng thái ています|
|16|49–51|7|Nối て/で/くて, てから, NはNがA, どうやって|
|17|52–54|6|ない, ないでください, なければなりません, なくてもいい, までに|
|18|55–58|6|Thể từ điển, ことができる, sở thích, 前に|
|19|59–60|4|た, kinh nghiệm たことがある, たり, なる|
|20|61–64|4|Lịch sự và thông thường, bảng V/A/N, lược trong hội thoại|
|21|66–68|7|と思う, と言う, でしょう xác nhận|
|22|69–70|0|Mệnh đề bổ nghĩa danh từ, chủ thể が|
|23|71–73|0|とき, điều kiện と, を chỉ đường đi|
|24|74–76|0|くれる, てあげる/てもらう/てくれる|
|25|77–79|0|たら giả định và sau khi, ても, もし/いくら|
|26|80–82|0|んです, ていただけませんか, たらいい|
|27|83–86|0|Khả năng, 見える/聞こえる, しか, できる|
|28|87–89|0|ながら, thói quen ている, し liệt kê lý do|
|29|90–91|0|Trạng thái kết quả ている, hoàn tất/nuối tiếc てしまう|
|30|92–94|0|てある, chuẩn bị/duy trì ておく, まだ|
|31|96–99|0|Ý chí, ようと思う, つもり, 予定|
|32|100–102|0|ほうがいい, でしょう, かもしれない|
|33|103–107|0|Mệnh lệnh/cấm, なさい, đọc biển báo, trích dẫn|
|34|108–110|0|とおりに, あとで, て/ないで chỉ cách làm|
|35|111–113|0|Điều kiện ば, なら và giới hạn vế sau|
|36|114–115|0|ように mục tiêu, ようになる, ようにする|
|37|116–118|0|Bị động, người chịu tác động, đối tượng sở hữu|
|38|119–122|0|Danh từ hóa のは/のが/のを, thân ます làm danh từ|
|39|123–125|10|Nguyên nhân て/なくて/で, ので|
|40|126–128|5|Nghi vấn lồng か, かどうか, てみる, さ|
|41|130–135|4|Cho nhận theo vai, いただく/くださる/やる và dạng て|
|42|136–139|6|ために, công dụng のに, so sánh mục đích|
|43|140–142|4|そう vẻ ngoài/sắp xảy ra, て来る|
|44|143–145|5|すぎる, やすい/にくい, く/にする|
|45|146–148|3|場合, のに trái kỳ vọng, đối chiếu が/ても|
|46|149–152|4|Ba giai đoạn ところ, たばかり, はず|
|47|153–155|3|そう truyền tin, よう suy đoán, がする|
|48|156–159|2|Sai khiến, cho phép/bắt buộc, xin phép させて|
|49|161–167|2|Tôn kính, (ら)れる, お…になる, động từ đặc biệt, お/ご|
|50|168–170|3|Khiêm nhường お/ご…する, dạng đặc biệt, ございます|

### Cách biên tập

- Một mục thường có số thứ tự, công thức, nghĩa, cách dùng, ví dụ Nhật–Việt kèm cách đọc, chú ý và phần mở rộng. Có nơi công thức nằm sau ví dụ trong lớp chữ. Không lấy số đầu dòng làm biên duy nhất. Lưu trang và vùng mục, tách furigana theo tọa độ, rà bảng bằng bản hiển thị gốc. Trang 21 có chuỗi たべす, trang 107 có どいう trong text trích xuất. Đối chiếu hình trước khi kết luận lỗi in, kiểm tra たべます và どういう.
- Tách bảng tham khảo khỏi cách dùng. Trang 26–28, 39, 61–62 đối chiếu い/な, danh từ và thời. Trang 44–45, 52, 55, 59, 83, 96, 103–104, 111–112, 116, 156 lần lượt kiểm tra て, ない, từ điển, た, khả năng, ý chí, lệnh/cấm, điều kiện, bị động, sai khiến. Rà ngoại lệ 行く, する, 来る, いい và dạng đồng hình khả năng/bị động/tôn kính. Trang 160–170 cần ghi rõ người hành động, người được tôn trọng, quan hệ trong/ngoài và mức lịch sự.
- Trợ từ cần phân theo vai. で ở 5/6/7/39 chỉ phương tiện, nơi, công cụ, nguyên nhân. に ở 4/7/10/13 chỉ thời điểm, người nhận, nơi tồn tại, mục đích. と ở 4/5/21/23 nối danh từ, đồng hành, trích dẫn, điều kiện. Đối chiếu は/が ở 9/10/16/22. Không coi xuất hiện trong câu ví dụ là mục được dạy.
- Gắn liên kết so sánh てから/あとで (109), に/ように/ために/のに (139), が/ても/のに (148), たところ/たばかり (152), そう/よう (140–141,153–155). Phân biệt のに công dụng ở 42 và nghịch ý ở 45. Rà điều kiện về ý chí ở 72–73, 77–79, 112–113 theo ngữ cảnh, tránh quy tắc tuyệt đối.
- Quy trình dự kiến → lập bảng mục với source, lesson, section, pages và loại nội dung → tách nghĩa, gộp lần ôn đúng nghĩa → viết lại bằng tiếng Việt và tự đặt câu Nhật, dịch, căn cách đọc → người thứ hai duyệt nghĩa, sắc thái và ngoại lệ → kiểm tra JSON, khóa, liên kết, vị trí, kết quả tìm kiếm → mới xét xuất bản. Không suy JLPT chỉ từ số bài. Xác minh quyền sử dụng trước khi phát hành. Không tạo corpus trong đợt này.

## 7. Hạn chế và lựa chọn nâng cấp

|Tiêu chí|Nâng V1 tại chỗ|Refactor từng phần dùng chung document|V2 riêng, tái dùng có chọn lọc|
|---|---|---|---|
|Mở rộng giáo trình N3–N1|Va chạm lesson/order|Thêm mapping, còn vị trí cũ|Mỗi nguồn có không gian riêng|
|Độ phức tạp|Thấp ban đầu|Đọc/ghi hai biểu diễn|Thêm bước chuyển đổi, model gọn|
|Chất lượng|Giữ lỗi gán bài|Sửa dần, khó tách nghĩa|Duyệt trước xuất bản|
|Tốc độ tìm|Tải đồ thị lớn nếu giữ GET|Có thể thêm chỉ mục phụ|Payload gọn, chỉ mục riêng|
|Bảo trì|Nhiều ngoại lệ theo bài|Đồng bộ field cũ/mới|Hai API tạm thời, sau đó bỏ adapter|
|API|Ít đổi đến khi tách nghĩa|Cần ánh xạ hai chiều|V1 giữ nguyên, client chọn phiên bản|
|Mất dữ liệu|Cao nếu ghi đè|Có thể lệch hai bản|Thấp khi giữ nguồn bất biến|
|Module khác|Rủi ro với client đang sửa bài|Cần rà mọi đường ghi|Chỉ thêm mount và quyền riêng sau duyệt|

Chọn cột cuối vì định danh, số lượng nghĩa và vị trí đều thay đổi. Nếu chỉ bổ sung lọc level thì nâng V1 rẻ hơn. Tái dùng kết nối, kiến trúc route/controller và nội dung đạt chuẩn. Không cần tách microservice.

## 8. Model V2 đề xuất

Bắt đầu với **grammar_v2**, mỗi document là một cách dùng. Một nguồn là mã sách và ấn bản xác định. Danh mục nguồn nhỏ có thể là cấu hình được version cùng dữ liệu (minna-1, minna-2), sau này thêm mã mới. lesson dùng số in toàn khóa 1–25 và 26–50. chapter tùy chọn cho giáo trình đánh lại số bài. Ví dụ biên soạn mới dưới đây cũng là body tạo nháp và data chi tiết minh họa. Nhãn N4 là giả định biên tập.

```json
{
  "key":"tokoro.just-finished",
  "kind":"usage",
  "pattern":"Vたところです",
  "groupKey":"tokoro",
  "jlpt":"N4",
  "meaning":"Vừa làm xong",
  "formations":[{"pos":"verb","form":"ta","suffix":"ところ","endings":["だ","です"]}],
  "aliases":["たところ","たところです","ta tokoro","tatokoro"],
  "keywords":["vừa mới","ngay sau khi"],
  "tags":["time","aspect"],
  "explanation":"Người nói nhìn sự việc ở thời điểm ngay sau khi hành động kết thúc.",
  "notes":["Cần ngữ cảnh thời gian để phân biệt với ところ chỉ địa điểm."],
  "examples":[{
    "jp":"今、窓を閉めたところです。",
    "hiragana":"いま、まどをしめたところです。",
    "vi":"Tôi vừa đóng cửa sổ xong.",
    "segments":[{"text":"今","reading":"いま"},{"text":"、"},{"text":"窓","reading":"まど"},{"text":"を"},{"text":"閉","reading":"し"},{"text":"めたところです。"}]
  }],
  "relations":[{"type":"contrast","key":"bakari.recent"},{"type":"requires","key":"form.ta"}],
  "curriculum":[{"source":"minna-2","lesson":46,"order":3,"section":"1.3","pages":[150,151],"role":"introduce"}],
  "status":"draft"
}
```

- key String ASCII ổn định, unique, không phụ thuộc tên hiển thị hoặc bài. Không tái sử dụng key đã archive. pattern, meaning, explanation bắt buộc khi xuất bản. groupKey String gom họ, không unique. jlpt enum N5…N1 hoặc null chờ duyệt. tags dùng slug theo danh mục đa trị, aliases cho hình thức, keywords cho nghĩa. Mảng mặc định [], trim, bỏ rỗng và trùng. Tách metadata nội bộ revision nguyên tăng, timestamps, người duyệt và provenance gồm các V1 id và trang đối chiếu khỏi DTO công khai.
- formations là các cách kết hợp tương đương cho một nghĩa. Chuẩn hóa pos, form, suffix, endings, ngoại lệ theo từ điển hình thái. Dạng lịch sự và thường cùng nghĩa dùng chung key. ている tiến hành (14), trạng thái (15/29) và thói quen (28) cần ứng viên riêng. そう sau thân từ (43) khác そう sau mệnh đề thường (47). Ba key trong tokoro phân biệt sắp, đang và vừa xong. bakari.recent thuộc nhóm khác, gần về nghĩa, thiên về đánh giá độ gần của người nói.
- kind usage cần formation và ít nhất một ví dụ đầy đủ khi publish. kind reference cho bảng chia dùng rows[{group,input,output,note}] thay vì ép thành mẫu câu. segments tùy chọn, ghép text phải đúng jp và ghép reading hoặc text sau chuẩn hóa kana phải khớp hiragana. Không tự bịa cách đọc kanji.
- relations thay relatedKeys để phân biệt contrast, related, requires. Kiểm tra đích tồn tại, không tự trỏ, không vòng requires. Với contrast tra cả chiều ngược, lưu một lần. Tạo nhóm so sánh riêng khi cần đoạn giải thích chung, bảng nhiều trục hoặc thứ tự biên tập cho ≥3 mục. Chưa cần collection riêng cho từng cặp.
- curriculum[] chứa nhiều lần dạy/ôn qua các sách. Kiểm tra source trong danh mục, chapter chuẩn hóa khi thiếu, lesson/order nguyên dương trong phạm vi, section String giữ phân cấp. Kiểm tra trùng vị trí trong document lẫn giữa document. Dùng $elemMatch để source và lesson cùng một phần tử, sort theo chính phần tử khớp sau lọc. Với quy mô nhỏ, duyệt xung đột trên toàn bản phát hành trước publish.
- Index đề nghị unique key, (status,groupKey), (status,jlpt), (status,tags), (curriculum.source,curriculum.chapter,curriculum.lesson,curriculum.order) trên cùng mảng. Tránh gộp tags và curriculum trong một index. Đo explain bằng dữ liệu staging trước tối ưu.
- **Khi cần tách** giữ Grammar làm từ điển, GrammarCurriculumEntry lưu grammarKey và một vị trí, unique (source,chapter,lesson,order) nếu mỗi slot một mục, thêm index grammarKey. Phù hợp khi nhiều người sắp bài đồng thời, nhiều ấn bản hoặc cần phân trang theo order ngay tại DB. Đổi lại phải truy vấn ghép và kiểm soát bản ghi mồ côi. Nếu có yêu cầu này ngay từ đầu, ưu tiên tách. Hiện 33 bài có dữ liệu và chưa thấy luồng biên tập riêng cho vị trí.

## 9. Search Engine

### Xử lý bằng JavaScript

1. Tạo snapshot DTO công khai theo dataVersion. Giữ nguyên bản hiển thị và offset gốc. NFKC, lower-case, chuẩn khoảng trắng, dấu sóng, dấu câu, chuyển katakana sang hiragana. Lập thêm khóa bỏ ký hiệu V/N/A có cấu trúc, không xóa chữ trong romaji. Tiếng Việt dùng bản phụ NFD bỏ dấu và đ→d, giữ bản có dấu ưu tiên. Romaji và biến thể kanji/kana lấy từ alias đã duyệt, kể cả cách viết liền. Không giả định NFKC cho ra cách đọc.
2. Nhận diện truy vấn có cấu trúc như Bài 46, N4, tên sách, chủ đề rồi lọc giao các chiều. Nếu bài trùng giữa sách, nhóm theo nguồn. Map key/pattern/alias cho exact, chỉ mục đảo token nghĩa/tag và chuỗi con kana cho keyword. Với vài trăm mục có thể quét chuỗi chuẩn hóa trước khi cần bigram. Fuzzy chỉ khi ít kết quả, giới hạn ứng viên theo độ dài và n-gram, gợi ý khoảng cách sửa 1 cho Latin ≥5 ký tự. Không dùng gần đúng cho trợ từ một ký tự.
3. Chế độ sentence dò hậu tố dài trước, kiểm tra dạng đứng trước bằng quy tắc nhóm động từ và ngoại lệ, khai triển đuôi lịch sự, quá khứ, phủ định có kiểm soát. Xét cả だ sau âm mũi trong 読んだところ. Không dùng regex tùy ý từ client. Trả danh sách key, đoạn khớp [start,end) theo UTF-16 bản gốc, lý do và mức tin cậy. Giữ khớp lồng khác nghĩa, khử trùng theo key và span. Không khẳng định chỉ từ một chữ と, に hoặc ば. Khi thiếu từ điển trả ứng viên có nhãn chưa chắc.
4. Auto ưu tiên bộ lọc rõ ràng, exact > alias > khớp một phần > nghĩa/từ khóa > fuzzy. Câu dài dùng nhánh sentence, ưu tiên đủ hình thái hơn khớp đuôi. Hòa điểm dùng key ổn định. Phân biệt kết quả nhận diện và gợi ý liên quan.

|Ca nghiệm thu|Cơ chế và kỳ vọng|
|---|---|
|ところ|groupKey tokoro trả ba giai đoạn|
|たところ|alias ưu tiên Vたところです|
|nakereba|romaji tiền tố → Vなければなりません|
|phai lam|keyword “phải làm” → Vなければならない, cùng key dạng lịch sự|
|vừa mới|trả cả たところ và たばかり, có link so sánh|
|食べなければなりません|食べ + なければなりません → bắt buộc|
|日本語が話せるようになりました|話せる + ように + なりました → ようになる, thêm khả năng nếu xác nhận được 話す|
|thể điều kiện|tag condition → ば, たら, と, なら|
|Bài 46|lọc minna-2/46, sort order|
|トコロ, 話せる, nakerebba|kana, alias kanji và sửa lỗi một ký tự|
|静かなところ, 雨が降るそうだ|không tự gán vừa xong hoặc vẻ ngoài|

**Vị trí thực thi.** Backend thống nhất luật và cập nhật nhanh nhưng mỗi phím gõ qua mạng tăng trễ. Frontend tải một snapshot nhẹ để exact/keyword/lọc offline, đổi lại tốn bộ nhớ, phải quản lý phiên bản và không chứa bản nháp. Chọn kết hợp, cache snapshot theo ETag, chỉ gọi server khi phân tích câu, cần chi tiết chưa cache hoặc fallback. Dùng cùng bộ fixture hai phía. Trên Vercel không coi RAM từng instance là nguồn phiên bản. Đo p95 nóng/lạnh, byte nén, RAM, top-3 và precision/recall theo span trên tập duyệt có ca âm. Chỉ xem xét tokenizer cục bộ, sau đó dịch vụ tìm kiếm khi sai số hoặc tải vượt ngân sách đã thống nhất. Không cần AI trả phí để khởi đầu.

## 10. API Contract dự kiến

Base `/api/v2/grammar`. Ví dụ JSON rút gọn theo từng cặp. Public chỉ published. Dùng data, meta và error, GET 200, list rỗng trả [], detail thiếu 404. Phân trang limit 20 mặc định, tối đa 100, cursor gắn version và sort, snapshot đầy đủ không phân trang. Đường dẫn tĩnh tách khỏi /items/:key.

|Request|Response JSON minh họa|
|---|---|
|GET /sources|`{"data":[{"source":"minna-1","from":1,"to":25},{"source":"minna-2","from":26,"to":50}]}`|
|GET /sources/minna-2/lessons?limit=1&cursor=c46|`{"data":[{"lesson":46,"count":5}],"meta":{"next":"c47"}}`|
|GET /items?source=minna-2&lesson=46&jlpt=N4&tag=time&limit=1|`{"data":[{"key":"tokoro.just-finished","pattern":"Vたところです","meaning":"Vừa làm xong","order":3}],"meta":{"next":"c2","version":"r7"}}`|
|GET /items/tokoro.just-finished|`{"data":{"key":"tokoro.just-finished","pattern":"Vたところです","meaning":"Vừa làm xong","jlpt":"N4"}}` đầy đủ như mục 8 sau publish, bỏ metadata nội bộ|
|GET /tags|`{"data":[{"id":"time","label":"Thời gian"},{"id":"condition","label":"Điều kiện"}]}`|
|GET /search?q=nakereba&mode=keyword|`{"data":[{"key":"obligation.nakereba","match":"romaji-prefix"}]}`|
|GET /items/tokoro.just-finished/related?type=contrast|`{"data":[{"key":"bakari.recent","type":"contrast","pattern":"Vたばかり"}]}`|
|GET /compare?keys=tokoro.just-finished,bakari.recent|`{"data":[{"key":"tokoro.just-finished","focus":"Ngay sau kết thúc"},{"key":"bakari.recent","focus":"Người nói thấy còn mới"}]}`|
|GET /version|`{"data":{"dataVersion":"r7","schemaVersion":1,"rulesVersion":2}}`|
|GET /snapshot với If-None-Match tương ứng|`{"data":[{"key":"tokoro.just-finished","aliases":["たところ"],"tags":["time"],"locations":[["minna-2",46,3]]}],"meta":{"version":"r7"}}` hoặc 304 không body|

/items và /search chấp nhận source, chapter, lesson, jlpt, tag, groupKey độc lập. Nhiều tag mặc định OR, khác chiều AND. Danh mục thêm particle, cause, purpose, ability, desire, obligation, permission, conjecture, honorific, humble. Snapshot thực gồm cả pattern, meaning, jlpt, groupKey, keywords và khóa chuẩn hóa. ETag thay khi dữ liệu hoặc luật đổi. Cho phép revalidate snapshot trực tiếp để giảm request. Ví dụ truy vấn câu dùng POST /search với Cache-Control no-store, không ghi câu thô vào log.

```json
{"q":"日本語が話せるようになりました","mode":"sentence","limit":10}
```

```json
{"data":[
 {"key":"you.change","span":[4,15],"text":"話せるようになりました","confidence":"high","reason":"verb+ようになる"},
 {"key":"form.potential","span":[4,7],"text":"話せる","confidence":"medium","reason":"candidate:話す"}
],"meta":{"version":"r7"}}
```

mode nhận auto/exact/keyword/fuzzy/sentence. Giới hạn q đề nghị 500 ký tự, compare 2–5 key. 400 sai cú pháp, 422 lỗi dữ liệu, 401/403 thiếu danh tính/quyền, 409 trùng key hoặc xung đột bản, 412 If-Match sai, 413 quá dung lượng, 429 quá tần suất. Ví dụ `{"error":{"code":"INVALID_FORM","path":"items[0].formations[0].form","message":"Thể chưa hỗ trợ"}}`.

### Quản trị

Xác thực và kiểm tra vai trò tại router, chỉ editor sửa nháp, reviewer duyệt, admin archive/import. Allowlist field, từ chối toán tử, audit actor, revision, diff. Không mở endpoint migration công khai.

|Request|Body|Response ví dụ|
|---|---|---|
|GET /admin/items?status=draft|—|`{"data":[{"key":"tokoro.just-finished","revision":1}]}`|
|GET /admin/items/tokoro.just-finished|—|`{"data":{"key":"tokoro.just-finished","status":"draft","revision":1}}` cùng nội dung mục 8|
|POST /admin/items|JSON mục 8|201 `{"data":{"key":"tokoro.just-finished","revision":1}}`|
|PATCH /admin/items/tokoro.just-finished với If-Match "1"|`{"meaning":"Vừa mới làm xong"}`|200 `{"data":{"revision":2,"status":"draft"}}`|
|POST /admin/items/tokoro.just-finished/publish|`{"revision":2}`|200 `{"data":{"status":"published","version":"r8"}}`|
|DELETE /admin/items/tokoro.just-finished với If-Match hiện hành|—|200 `{"data":{"status":"archived"}}` nếu không còn phụ thuộc bắt buộc|
|POST /admin/imports|`{"dryRun":true,"mode":"update","items":[{"key":"tokoro.just-finished","revision":1,"meaning":"Vừa làm xong"}]}`|200 `{"data":{"create":0,"update":1,"issues":[],"digest":"d7"}}`|
|POST /admin/imports/confirm|`{"digest":"d7","idempotencyKey":"batch-07"}`|202 `{"data":{"job":"j7","status":"queued"}}`|
|GET /admin/imports/j7|—|200 `{"data":{"status":"done","created":0,"updated":1,"failed":0}}`|

Bulk create dùng items đầy đủ như mục 8. Kiểm tra toàn bộ batch, hiển thị lỗi theo dòng, gắn digest với payload, người dùng, revision và hạn dùng. Confirm chỉ nhận batch đã kiểm tra còn hiệu lực, chạy lại không nhân đôi. Dùng staging tách khỏi bản published, không xuất bản từng phần. Nếu chưa có worker bền vững, giới hạn batch nhỏ đồng bộ trả 200 thay cho job nền.

## 11. Tái sử dụng và chuyển dữ liệu sau duyệt

1. Lập sổ đối chiếu V1 _id → 0, 1 hoặc nhiều key, có trạng thái giữ, gộp, tách, sai bài, chờ duyệt và lý do. Một key có thể nhận nhiều _id. Mọi bản gốc đều cần dấu vết, kể cả bản không xuất bản.
2. Chuyển level thành jlpt dự kiến. Dùng key cũ làm gợi ý pattern/alias sau khi tách nhãn tiếng Việt. Dựng formation ứng viên từ node, modifiers và đường đi hợp lệ, không suy thứ tự chỉ từ tọa độ. Giữ đồ thị gốc trong backup. Chuyển specialCases thành ghi chú ngoại lệ hoặc dòng bảng có cấu trúc. Soát ví dụ và quyền tái sử dụng, tự viết mới nếu chưa rõ nguồn. Không sinh segments bằng cách ghép kanji theo số ký tự.
3. Đối chiếu lesson/order với PDF trước khi tạo curriculum. Thử trên bài 10/13/15, 17, 39, 43/47, 46. Đưa lần lặp chưa xác định vào hàng chờ, không mặc định là ôn tập. Biên soạn mới khoảng trống 22–38 và mục bị bỏ sót ở các bài đã có.
4. Kiểm đếm lại tại thời điểm chuyển. Nếu nguồn không đổi, cả 176 id và 400 ví dụ phải được giải trình, không yêu cầu có 176 key đích. Kiểm tra toàn bộ liên kết, thứ tự, schema, ca tìm kiếm, dấu tiếng Việt và cách đọc trước khi duyệt.

## 12. Backup và rollback dự kiến

- Trước chuyển đổi, chốt cửa sổ ngừng ghi Grammar hoặc ghi nhận thay đổi có thể phát lại. Sao lưu nhất quán collection nguồn, index, validator, bản ánh xạ và phiên bản ứng dụng. Mã hóa, giới hạn quyền, lưu checksum, thời điểm và số lượng. Khôi phục thử ở môi trường cách ly, đối chiếu count, index và mẫu trước khi tiếp tục.
- Nạp nháp vào vùng riêng, tạo snapshot bất biến và chuyển con trỏ version chỉ sau kiểm tra. Không ghi đè V1. Khi chuyển client dùng cờ chọn API, tránh hai nguồn cùng nhận chỉnh sửa. Theo dõi lỗi, độ trễ, kết quả rỗng và sai khác theo bài.
- Nếu mất mục, lỗi quyền, sai nghĩa nghiêm trọng hoặc vượt ngưỡng đã duyệt, khóa ghi V2, giữ nhật ký thay đổi, trả con trỏ về snapshot tốt gần nhất hoặc chuyển client về V1, đổi ETag và làm mới cache. Xác nhận lại API đọc, số lượng và bài mẫu. V1 không hiển thị nội dung mới riêng của V2, cần đối soát trước khi bật ghi lại. Chỉ phục hồi backup nếu nguồn bị hỏng, phục hồi cách ly trước. Không rollback toàn database dùng chung.

## 13. Lộ trình Backend

|Giai đoạn|Điều kiện hoàn thành trước khi đi tiếp|
|---|---|
|0. Chốt phạm vi và quyền|Xác nhận client, nguồn tài liệu, người duyệt, kiểm soát ghi V1 và diễn tập restore|
|1. Từ điển thử nghiệm|Duyệt taxonomy, key, model và các bài thí điểm ở mục 11, không còn quan hệ treo|
|2. API đọc và tìm kiếm|Contract test, fixture mục 9, kiểm thử cache và đo p95 trên thiết bị mục tiêu|
|3. Quản trị|Test phân quyền âm, xung đột revision, dry-run, chạy lặp và rollback batch|
|4. Hoàn thiện 50 bài|Đối chiếu sổ nguồn, người biên tập ký duyệt từng bài, kiểm tra lại ngoại lệ|
|5. Chuyển dần|So sánh hai API, thử nhóm nhỏ, kiểm tra rollback, chỉ ngừng V1 sau khi mọi client chuyển xong|

## 14. Quyết định cần xác nhận

- Chọn V2 riêng và khoảng thời gian duy trì V1. Client có cần tái hiện đồ thị kéo thả hay chỉ cần công thức?
- Chốt mã sách/ấn bản, quy ước đánh số, nguồn phân cấp JLPT và người duyệt tiếng Nhật. Có yêu cầu nhiều biên tập viên sắp bài đồng thời ngay từ đầu không?
- Chốt quyền sử dụng ví dụ cũ, vai trò quản trị, nơi sao lưu, thời hạn giữ và mức gián đoạn chấp nhận được.
- Chọn mức offline (tra nhanh hay cả chi tiết), ngân sách payload, độ trễ và ngưỡng chất lượng nhận diện câu trước phát hành.

## 15. Chưa thể xác minh

Database quan sát là đích của cấu hình workspace, chưa chứng minh trùng production. Các lần đọc không nằm trong cùng snapshot transaction. Không kiểm tra bằng request ghi, chạy migration, benchmark hoặc diễn tập restore. Chưa xác nhận lớp bảo vệ ngoài Express, giao diện client, khả năng transaction trên môi trường triển khai và hạ tầng worker. Khảo sát lớp chữ 170 trang không thay thế hiệu đính trực quan từng ô bảng, furigana hoặc thẩm định học thuật. Chưa có căn cứ coi mọi nhãn JLPT hay lần lặp là chính xác. Các số đếm và version trong ví dụ V2 chỉ minh họa contract.
