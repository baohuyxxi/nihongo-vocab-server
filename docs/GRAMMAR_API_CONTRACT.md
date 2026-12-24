# Grammar V2 cho frontend

Base URL `/api/grammar/v2`. [Response thực tế](GRAMMAR_API_EXAMPLES.json) ghi từ Express cục bộ với MongoDB sau import. Mỗi key trong file là đường dẫn GET tính từ base, kèm query đã dùng. Chỉ /index cắt còn phần tử đầu để giảm kích thước tài liệu. Không dùng contract đề xuất trong báo cáo V1.

## Quy ước HTTP

Tất cả GET công khai, không body. GET trả 200 JSON `{success:true,message:"Success",data,version}`. Riêng /version đặt version trong data. Danh sách phân trang có thêm total, page, limit cùng cấp với data. Không có kết quả trả 200, data [], total 0. Chỉ truyền query được ghi ở bảng, một giá trị mỗi tên, không rỗng, tối đa 250 đơn vị UTF-16, URL encode bằng URLSearchParams. Dùng key chuỗi ổn định trong URL thay vì _id MongoDB.

- Bộ lọc F tùy chọn gồm jlpt (N5, N4, N3, N2, N1), category (đúng chuỗi /stats), book (key sách), lesson (key node dạng chuỗi), group (groupKey). Ghép AND. book và lesson phải khớp cùng một vị trí.
- Phân trang P tùy chọn gồm page nguyên 1–999999, limit 1–100. Mặc định page 1 và limit 20, riêng suggest 8. /items theo key hoặc order khi có cả book và lesson. Search và suggest theo score giảm dần rồi key. Khi đổi bộ lọc, reset page về 1.
- Tìm kiếm Q cần q, mode tùy chọn auto (mặc định), exact (pattern hoặc alias), keyword (không dò cấu trúc trong câu), sentence (chỉ chạy luật). Gợi ý dùng keyword khi nhập, auto khi gửi. Dùng sentence khi cần phân tích câu riêng biệt.
- Preview có key, pattern, meaning, groupKey, categories[], jlpt và locations[{book,node,order}]. Mỗi kết quả có thể có nhiều vị trí, kể cả ngoài bộ lọc.

## Các GET đã triển khai

|GET tính từ base|Query|data và cách dùng|
|---|---|---|
|/version|Không|{version,schemaVersion:2}, dùng làm khóa cache|
|/stats|Không|{items,books,entries,categories[],levels}, categories là nhãn hiện có, levels đếm mục theo cấp|
|/curricula|Không|[{key,title,total}], total là số bài|
|/curricula/minna-2|Không|Thay minna-2 bằng :key, trả {key,title,nodes:[{key,title,path,pages,count}]}, thứ tự hiển thị theo mảng|
|/items?book=minna-2&lesson=46&limit=1|F, P|Preview[], total là tổng trước cắt trang|
|/items/tokoro.after|Không|Thay tokoro.after bằng :key. Mục đầy đủ, locations, related và requires đã mở rộng thành Preview[], siblings cùng nhóm và comparisons chứa key thành viên|
|/search?q=雨が降りそうです。&limit=1|Q, F, P|Preview[] kèm type, matched và score. matched là chuỗi chuẩn hóa, không phải offset câu gốc|
|/suggest?q=nakereba&limit=1|Q, F, P|[{key,pattern,meaning}]|
|/comparisons|Không|[{key,title,contrast,members:string[]}]|
|/comparisons/recent|Không|Thay recent bằng :key, members là các mục đầy đủ, related và requires trong từng member là mảng key|
|/index|Không|Preview[] kèm terms chứa pattern, alias, keyword, category, meaning là mảng chuỗi đã chuẩn hóa. Không gồm giải thích và ví dụ|

Ví dụ thực, GET /api/grammar/v2/search?q=雨が降りそうです。&limit=1

```json
{"success":true,"message":"Success","data":[{"key":"sou.look","pattern":"～そうです","meaning":"Có vẻ, sắp xảy ra","groupKey":"sou","categories":["phỏng đoán"],"jlpt":"N4","locations":[{"node":"43","book":"minna-2","order":1}],"type":"sentence","matched":"りそうです","score":95}],"version":"bf6a18b337239d09e5d927d15f69ee6605039cce3dc059ae1eba7c67b8b70bcc","total":1,"page":1,"limit":1}
```

## Tích hợp

1. Home gọi /stats và /curricula song song. Bấm sách lấy /curricula/:key, dùng node.key và book.key để gọi /items. Bấm chủ đề dùng category, bấm họ cấu trúc dùng group.
2. Thanh tìm kiếm tải /index khi cần nếu muốn lọc tại chỗ. Lưu ETag theo URL và gửi If-None-Match cho /index hoặc /version. 304 không body, dùng lại bản cũ. Nếu browser không cho đọc ETag qua CORS, dùng version trong JSON và gửi qua proxy cùng origin. Cache-Control yêu cầu revalidate. Debounce truy vấn nâng cao, hủy request cũ và bỏ response đến trễ.
3. Chi tiết đọc /items/:key, hiển thị formations, explanation, examples, notes và rows nếu có. Dùng ruby/rt cho segments có reading, nếu thiếu thì dùng jp và dòng hiragana tùy chọn. grammarHighlight là đoạn văn bản. Phát âm bằng jp qua công cụ của thiết bị. Không có URL audio. Không render dữ liệu bằng HTML thô.
4. Trang so sánh dùng /comparisons/:key để hiển thị contrast và ví dụ song song. Lưu yêu thích, tiến độ ở thiết bị theo tài khoản và key nếu cần. Chưa có API Review Grammar.

## Quản trị

Chỉ từ công cụ tin cậy, không nhúng credential trong Vite. Cả hai POST không query, JSON dưới giới hạn express.json mặc định 100 KiB, cần header x-admin-key khớp ADMIN_API_KEY trên server. POST /admin/upsert cần thêm x-dataset-version lấy từ GET /version trước khi chỉnh sửa. /admin/validate có thể gửi cùng header để kiểm tra phiên bản. Không có DELETE tự động.

|POST|Body|HTTP 200 data|
|---|---|---|
|/admin/validate|Batch một hoặc nhiều nhóm|{version,changes,warnings,dryRun:true}, version là hash dự kiến|
|/admin/upsert|Cùng batch đã duyệt|{version,changes,warnings,dryRun:false}, cập nhật ngay dữ liệu công khai|

Batch có items?, books?, entries?, comparisons?, mỗi nhóm là mảng record hoàn chỉnh đúng [schema JSON](GRAMMAR_DATA_GUIDE.md). Chỉ gửi nhóm cần ghi. Gửi một phần tử để tạo hoặc thay đổi một mục. Gửi cả sách khi sửa nodes. Khi thêm node, gửi cùng entry đầu tiên. Nếu đổi chỗ phải gửi cả hai order. Sử dụng CLI cho toàn bộ sách vượt giới hạn HTTP. Không lấy trực tiếp DTO detail để POST vì các quan hệ đã mở rộng.

Ví dụ payload áp dụng cho cả hai POST, gửi lại đúng vị trí đã có trong bản import. Kết quả minh họa trường hợp không đổi, không thực hiện POST ghi thử trên database thật.

```json
{"entries":[{"book":"minna-2","node":"46","grammar":"tokoro.after","order":3}]}
```

```json
{"success":true,"message":"Success","data":{"version":"bf6a18b337239d09e5d927d15f69ee6605039cce3dc059ae1eba7c67b8b70bcc","changes":0,"warnings":[],"dryRun":true}}
```

Với upsert thành công, dryRun là false. Nếu 409 cần tải lại version và đối chiếu thay đổi trước khi gửi lại.

## Lỗi

Ví dụ GET /items/missing trả 404 `{"success":false,"message":"Not found"}`. Các lỗi cùng envelope. 400 query hoặc key sai, JSON hỏng. 403 thiếu quyền hoặc server chưa cấu hình. 404 path hoặc record thiếu. 409 trùng khóa, trùng vị trí, xung đột version. 413 body quá lớn. 422 sai schema hoặc thiếu liên kết. 428 thiếu phiên bản ghi. 503 phiên bản thay đổi khi tải hoặc sai DB ghi. 500 lỗi nội bộ. Không dùng message làm định danh nghiệp vụ.
