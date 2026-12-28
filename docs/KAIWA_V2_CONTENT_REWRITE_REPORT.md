# Kaiwa V2 · Biên soạn lại Minna I, bài 1–25

## Kết quả

| Chỉ số | Bản cũ | Bản biên soạn lại |
|---|---:|---:|
| Câu chính | 125 | 125 |
| Đáp án | 254 | 265 |
| Câu tiếp nối | 6 | 47 |
| Câu chính có tiếp nối | 6 | 47 (37,6%) |

Thay nội dung của cả 125 vị trí, bỏ 254 đáp án cũ khỏi bản mới. Bản cũ vẫn nguyên vẹn. Có 110 câu với hai phương án và 15 câu với ba phương án. Trong 47 lượt tiếp nối, 35 lượt chỉ dành cho một đáp án qua `relatedAnswers`, 12 lượt dùng chung. Toàn bộ dữ liệu mới là bản nháp `isActive: false`, `source: minna`, `version: 2`. Tên trường theo schema là `question`, `suggestedAnswers`, `followUps`.

**122 câu hỏi mở theo nghĩa không giới hạn sẵn phương án, 3 câu lựa chọn giới hạn, 0 câu chỉ hỏi có hoặc không.** Ba câu giới hạn là 2.4 (hành lý), 12.2 (đô thị và nông thôn), 12.4 (siêu thị và chợ). Câu hỏi giá, giờ, tên hoặc vị trí vẫn là câu hỏi thông tin, không phải mọi câu đều yêu cầu kể dài. Số liệu chỉ tính câu chính.

Bộ cũ đã có nhiều câu có từ để hỏi. Vấn đề rõ nhất là các đáp án chỉ thêm chữ hoặc lặp cùng ý. Chẳng hạn bài 1 cũ dùng アイエムシーです và アイエムシーのしゃいんです cho cùng một công ty. Bài 19 cũ nhắc lại sushi ở hai đáp án. Bản mới chuyển sang giới thiệu nghề và kể trải nghiệm đi lại. Các chủ đề nền như giới thiệu bản thân vẫn được giữ khi phù hợp với tiến trình.

## Phạm vi kiểm định

Đã đọc câu hỏi và đáp án cũ, đối chiếu trình tự bài, mẫu và ví dụ của `minna-1` trong `data/grammar/books.json`, `entries.json` và `items.json`. Đã rà từng nhóm năm câu theo mục đích giao tiếp, độ mở, sự khác biệt giữa các đáp án, tính tự nhiên, ngữ pháp, từ vựng, cách đọc, nghĩa Việt và quan hệ tiếp nối. Ưu tiên ngữ pháp đã học, dùng thêm một số từ đời sống và tên riêng. Không tìm thấy trọn bộ Bunkei, Reibun, từ vựng và hội thoại gốc theo từng bài trong dữ liệu cục bộ đã tra. Chưa xác nhận từng từ theo ấn bản lớp đang học.

- Mỗi câu cần cho phép đưa ra thông tin thực tế hoặc chọn cách phản ứng. Các đáp án là khả năng độc lập của những người nói khác nhau.
- Đã đọc lại các dòng kana, sửa cách đọc theo ngữ cảnh như 間に合う → まにあう và 少ない → すくない. Trường reading chuyển katakana sang hiragana, giữ dấu kéo dài và bỏ ngoặc trích dẫn. Máy chỉ kiểm phần kana có sẵn và vị trí chữ Hán, không chứng minh được âm đọc hoặc độ chính xác bản dịch.
- Kiểm tra tự động phát hiện câu thiếu dấu hiệu hỏi mở, đáp án xác nhận, lặp nguyên câu, trùng reading và cặp gần giống. Kiểm tra trùng sau chuẩn hóa dấu câu và Unicode không tìm thấy câu chính hoặc đáp án nào khớp nguyên văn theo reading với bộ cũ. Không có câu chính, đáp án hoặc lượt tiếp nối trùng reading trong từng nhóm mới.
- Ở ngưỡng chính 0,55 theo độ tương đồng cặp ký tự liên tiếp sau khi bỏ đuôi lịch sự, không còn cảnh báo. Khi hạ ngưỡng rà soát xuống 0,35, các cặp cần chú ý nằm ở 4.4 (thứ), 9.5 (lý do), 11.1 (số món), 11.4 (anh chị em), 12.4 (giá), 13.4 (kỹ năng), 17.3 (nghĩa vụ), 18.3 (thói quen) và 22.5 (thiếu thời gian). Giữ các cặp này vì khác dữ kiện hoặc hành động. Đã thay câu 14.3 bằng hẹn gọi lại để tránh trùng nhịp với câu mua hộ, đổi phương án C ở 21.1 sang cảm giác mệt khi học lâu.
- Cần giáo viên duyệt độc lập độ tự nhiên, sắc thái xưng hô, từ ngoài danh mục lớp, cách đọc số và tên riêng. Chú ý các tình huống giả định cần vật chỉ trỏ, người thân hoặc trải nghiệm ở Nhật. Chưa kích hoạt nội dung.

## Sao lưu và kiểm thử

Bản gốc `data/imports/kaiwa/minna-v2.json` và bản sao cục bộ `backups/kaiwa/minna-v2-c477fab8.json` có cùng SHA-256 `C477FAB85E5860C3368781279498DB16BE67DBBC27F08268E9E5CA6FF35ABACA`. Thư mục backup được Git bỏ qua. Đây là sao lưu tệp nguồn trong dự án. Không truy cập production.

Bản mới ở `data/imports/kaiwa/minna-v2-rewrite.json`. Không thay đổi API, model hoặc đích của script import cũ. Script cũ kích hoạt nội dung sau phê duyệt nên không dùng nó để thử bản nháp. Không trộn hai ngân hàng cùng version vào dữ liệu thật khi chưa có phương án chuyển phiên bản.

```powershell
node src/scripts/validateKaiwaRewrite.js
$env:KAIWA_TEST_LOCAL_MONGO='1'
node --test tests/kaiwaRewrite.test.js
```

3/3 test đạt. MongoDB cục bộ dùng DB ngẫu nhiên riêng, khởi tạo 125 bản ghi cũ và một câu custom kiểm chứng. Upsert bản nháp bằng ID cố định tách khỏi ID cũ, lần đầu thêm 125, lần sau khớp 125 và thêm 0, sửa 0. Đã so sánh toàn bộ bản ghi gốc và custom trước/sau. Không có câu Minna hoạt động trong DB thử. Đã dọn DB tạm. Không có thay đổi production.

## Kiểm định theo bài và ví dụ

Mỗi bài có năm câu đã qua kiểm tra cấu trúc. Bên dưới trích hai câu mỗi bài với tất cả phương án của từng câu. Ký hiệu sau câu tiếp nối chỉ đáp án mà câu đó áp dụng.

### Bài 1 · 10 đáp án · 0 câu tiếp nối

Dùng lời chào và câu tỉnh lược khi hỏi tên, quê. Tuổi và nghề là thông tin cá nhân. Có thể đóng vai thay cho trả lời thật.

**1.1　はじめまして。お名前は？** Chào bạn, bạn tên gì?

- A. レ・ミンです。 — Tôi là Lê Minh.
- B. トムです。よろしくお願いします。 — Mình là Tom. Rất vui được làm quen.

**1.2　お仕事は何ですか？** Bạn làm nghề gì?

- A. エンジニアです。 — Tôi là kỹ sư.
- B. 大学の教師です。 — Tôi dạy ở trường đại học.

### Bài 2 · 10 đáp án · 1 câu tiếp nối

Phân biệt chủ sở hữu, công dụng, ngôn ngữ và quà tặng. Câu 4 là lựa chọn giữa hai kiện hành lý.

**2.2　その名刺はだれのですか？** Tấm danh thiếp đó của ai?

- A. わたしのです。どうぞ。 — Của tôi. Mời bạn nhận.
- B. 会社の人のです。 — Của một đồng nghiệp.
- Hỏi tiếp (B)　その人のお名前は？ — Người đó tên gì?

**2.4　田中さんの荷物は、この箱ですか、あのかばんですか？** Hành lý của anh Tanaka là hộp này hay túi đằng kia?

- A. あのかばんです。 — Cái túi đằng kia.
- B. この箱です。かばんはわたしのです。 — Hộp này. Cái túi là của tôi.

### Bài 3 · 10 đáp án · 2 câu tiếp nối

Đặt người học ở quầy lễ tân, cửa hàng và văn phòng. Giá tiền là dữ kiện, câu tiếp nối chỉ hỏi xuất xứ mẫu thứ hai nếu đã nhắc giá.

**3.1　すみません、受付はどちらですか？** Xin hỏi quầy lễ tân ở đâu?

- A. こちらです。どうぞ。 — Ở đây ạ. Mời anh.
- B. 受付は一階です。ここは二階です。 — Lễ tân ở tầng một. Đây là tầng hai.
- Hỏi tiếp (B)　エレベーターはどこですか？ — Thang máy ở đâu?

**3.2　このネクタイはおいくらですか？** Chiếc cà vạt này giá bao nhiêu?

- A. 千五百円です。 — Một nghìn năm trăm yên.
- B. そのネクタイは三千円です。こちらは二千円です。 — Chiếc đó ba nghìn yên. Chiếc này hai nghìn yên.
- Hỏi tiếp (B)　二千円のネクタイはどこのですか？ — Chiếc hai nghìn yên là hàng nước nào?

### Bài 4 · 10 đáp án · 2 câu tiếp nối

Lịch làm và học cho phép đính chính giả định. Hai dãy số liên hệ là ví dụ giả định để tập đọc số.

**4.1　土曜日は何時から何時まで働きますか？** Thứ bảy bạn làm từ mấy giờ đến mấy giờ?

- A. 朝九時から昼までです。 — Từ chín giờ sáng đến trưa.
- B. 土曜日は働きません。日曜日に働きます。 — Tôi không làm thứ bảy. Tôi làm chủ nhật.
- Hỏi tiếp (B)　日曜日は何時に終わりますか？ — Chủ nhật bạn làm đến mấy giờ?

**4.5　夜は何時から勉強しますか？** Buổi tối bạn bắt đầu học lúc mấy giờ?

- A. 七時半からです。 — Từ bảy giờ rưỡi.
- B. 夜は勉強しません。朝、勉強します。 — Tôi không học tối. Tôi học buổi sáng.
- Hỏi tiếp (B)　朝は何時に勉強しますか？ — Buổi sáng bạn học đến mấy giờ?

### Bài 5 · 11 đáp án · 2 câu tiếp nối

Đích đến, tuyến tàu, người đi cùng, lịch đến và cách về nhà là năm nhu cầu riêng. Chỉ hỏi người đồng hành nếu có đi.

**5.1　来月の休みにどこへ行きますか？** Kỳ nghỉ tháng sau bạn đi đâu?

- A. 北海道へ行きます。 — Tôi đi Hokkaido.
- B. どこへも行きません。月曜日まで休みです。 — Tôi không đi đâu cả. Tôi được nghỉ đến thứ hai.
- Hỏi tiếp (A)　だれと行きますか？ — Bạn đi với ai?

**5.4　先週、だれと美術館へ行きましたか？** Tuần trước bạn đi bảo tàng mỹ thuật cùng ai?

- A. 一人で行きました。 — Tôi đi một mình.
- B. 学校の先生とクラスのみんなで行きました。 — Tôi đi cùng thầy và cả lớp.
- C. 家族と行きました。 — Tôi đi với gia đình.

### Bài 6 · 11 đáp án · 2 câu tiếp nối

Đề xuất hoạt động chung, kể bữa trưa, mua hàng, giải trí và đồ uống. Câu 1 dùng lời rủ thay cho xác nhận.

**6.1　土曜日、みんなで何をしますか？** Thứ bảy chúng ta làm gì cùng nhau?

- A. サッカーをしましょう。 — Cùng chơi bóng đá nhé.
- B. 駅で会いましょう。それから、映画を見ましょう。 — Gặp nhau ở ga nhé. Sau đó mình xem phim.
- C. 公園で昼ご飯を食べましょう。 — Cùng ăn trưa ở công viên nhé.
- Hỏi tiếp (B)　何時に会いますか？ — Mình gặp lúc mấy giờ?

**6.4　きのうの夜、何を見ましたか？** Tối qua bạn xem gì?

- A. テレビで野球を見ました。 — Tôi xem bóng chày trên tivi.
- B. 何も見ませんでした。音楽を聞きました。 — Tôi không xem gì. Tôi nghe nhạc.

### Bài 7 · 10 đáp án · 2 câu tiếp nối

Phân biệt tặng, gửi, dịch một lời cảm ơn, mượn và dạy. Kiểm tra cách phiên âm tiếng Việt カムオン khi thu âm.

**7.1　友達の誕生日に何をあげましたか？** Bạn đã tặng bạn mình gì vào sinh nhật?

- A. 花をあげました。 — Tôi tặng hoa.
- B. 日本語の本とノートをあげました。 — Tôi tặng sách tiếng Nhật và vở.
- Hỏi tiếp (chung)　友達は何歳ですか？ — Người bạn ấy mấy tuổi?

**7.4　旅行のかばんをだれに借りましたか？** Bạn đã mượn túi đi du lịch của ai?

- A. 姉に借りました。 — Tôi mượn chị gái.
- B. 借りませんでした。デパートで買いました。 — Tôi không mượn. Tôi mua ở trung tâm thương mại.
- Hỏi tiếp (B)　デパートはどこですか？ — Trung tâm thương mại ở đâu vậy?

### Bài 8 · 11 đáp án · 2 câu tiếp nối

Miêu tả nơi ở, giờ học, áo, món ăn và nhận diện người trong ảnh. Câu 5 là tình huống chỉ người, cần tưởng tượng ảnh.

**8.2　日本語の授業はどうですか？** Giờ học tiếng Nhật thế nào?

- A. とてもおもしろいです。 — Rất thú vị.
- B. 漢字は難しいです。でも、会話は楽しいです。 — Chữ Hán khó. Nhưng giờ hội thoại rất vui.
- C. 先生は親切です。でも、宿題は多いです。 — Thầy rất nhiệt tình. Nhưng bài tập về nhà thì nhiều.

**8.4　お国の料理はどうですか？** Món ăn nước bạn thế nào?

- A. とても辛いです。 — Rất cay.
- B. あまり辛くないです。魚料理はおいしいです。 — Không cay lắm. Cá rất ngon.
- Hỏi tiếp (B)　どんな魚をよく食べますか？ — Bạn hay ăn loại cá nào?

### Bài 9 · 11 đáp án · 2 câu tiếp nối

Lý do vắng mặt và động lực học khác nhau. Lời hẹn cho phép đề xuất buổi phù hợp. Câu 3 hỏi tài của người thân.

**9.2　どうしてきのうのコンサートに行きませんでしたか？** Sao hôm qua bạn không đi xem hòa nhạc?

- A. 仕事がありましたから。 — Vì tôi có việc.
- B. チケットがありませんでした。うちで音楽を聞きました。 — Tôi không có vé. Tôi nghe nhạc ở nhà.

**9.5　どうして日本語を勉強しますか？** Vì sao bạn học tiếng Nhật?

- A. 日本の歌が好きですから。 — Vì tôi thích nhạc Nhật.
- B. 仕事で日本語を使いますから。 — Vì tôi dùng tiếng Nhật trong công việc.
- C. 来年、日本へ行きますから。 — Vì năm sau tôi sẽ đi Nhật.

### Bài 10 · 11 đáp án · 2 câu tiếp nối

Phân biệt người, động vật và đồ vật. Hỏi mốc gần chỗ đứng khi câu trước chưa đưa mốc thứ hai.

**10.1　駅のどこにいますか？** Bạn đang ở chỗ nào trong ga?

- A. 切符売り場の前です。 — Trước quầy vé.
- B. 東口の近くにいます。隣に花屋があります。 — Tôi ở gần cửa đông. Bên cạnh có tiệm hoa.
- Hỏi tiếp (A)　近くに何がありますか？ — Gần đó có gì?

**10.4　リモコンはどこにありますか？** Điều khiển ở đâu?

- A. テレビの横です。 — Bên cạnh tivi.
- B. ソファーと壁の間にありますよ。 — Nó ở giữa ghế sofa và tường đấy.
- C. ごめんなさい。わたしのかばんの中です。 — Xin lỗi, nó ở trong túi của tôi.

### Bài 11 · 10 đáp án · 2 câu tiếp nối

Dùng bộ đếm theo ngữ cảnh gọi món, thời lượng, bưu kiện, gia đình và số lần ăn ngoài. Chú ý 十日 và 一か月.

**11.1　サンドイッチはいくつですか？** Bạn lấy mấy phần bánh mì kẹp?

- A. 一つお願いします。 — Cho tôi một phần.
- B. 三つください。ジュースも二つお願いします。 — Cho tôi ba phần và hai ly nước ép.
- Hỏi tiếp (B)　何のジュースがいいですか？ — Nước ép loại gì vậy?

**11.4　きょうだいは何人いますか？** Bạn có bao nhiêu anh chị em?

- A. 兄が一人います。 — Tôi có một anh trai.
- B. 姉が二人と弟が一人います。 — Tôi có hai chị gái và một em trai.
- Hỏi tiếp (B)　弟さんは何歳ですか？ — Em trai bạn mấy tuổi?

### Bài 12 · 11 đáp án · 2 câu tiếp nối

Kể thời tiết chuyến đi, so sánh mức độ yên tĩnh và giá cả, nêu người nhanh nhất và nơi đáng nhớ. Câu 2 và 4 giới hạn lựa chọn.

**12.1　旅行中の天気はどうでしたか？** Thời tiết trong chuyến đi thế nào?

- A. 毎日晴れでした。 — Ngày nào cũng nắng.
- B. 最初の日は雨でした。でも、次の日は涼しかったです。 — Ngày đầu có mưa. Nhưng hôm sau trời mát.
- Hỏi tiếp (B)　雨の日は何をしましたか？ — Ngày mưa bạn đã làm gì?

**12.4　スーパーと市場と、どちらが安いですか？** Siêu thị và chợ, chỗ nào rẻ hơn?

- A. 市場のほうが安いです。 — Chợ rẻ hơn.
- B. 肉はスーパーのほうが安いです。野菜は同じです。 — Thịt ở siêu thị rẻ hơn. Rau thì giá như nhau.
- C. どちらも同じぐらいです。 — Hai nơi giá cũng ngang nhau.
- Hỏi tiếp (chung)　いつもどちらで買い物しますか？ — Bạn thường mua sắm ở đâu trong hai chỗ đó?

### Bài 13 · 11 đáp án · 2 câu tiếp nối

Tách điều muốn làm, vật muốn có, mục đích đi phố, lớp muốn học và đồ uống. Không dùng thể ている để kể sinh hoạt hiện tại ở bài này.

**13.1　今度の休みは何をしたいですか？** Kỳ nghỉ tới bạn muốn làm gì?

- A. うちでゆっくり休みたいです。 — Tôi muốn nghỉ ngơi thư thả ở nhà.
- B. 友達と海へ泳ぎに行きたいです。 — Tôi muốn đi biển bơi cùng bạn.
- Hỏi tiếp (B)　どこの海へ行きたいですか？ — Bạn muốn đi biển ở đâu?

**13.3　町へ何をしに行きますか？** Bạn lên phố làm gì?

- A. 映画を見に行きます。 — Tôi đi xem phim.
- B. 母の誕生日のプレゼントを探しに行きます。 — Tôi đi tìm quà sinh nhật cho mẹ.
- Hỏi tiếp (B)　何をあげたいですか？ — Bạn muốn tặng gì?

### Bài 14 · 10 đáp án · 2 câu tiếp nối

Phân biệt đề nghị đặt đồ, tả hoạt động, hẹn gọi lại, chụp ảnh nhóm và mua hộ. Câu 3 cho phép người nhận cuộc gọi đổi kế hoạch.

**14.3　では、何時にもう一度電話をかけましょうか？** Vậy tôi nên gọi lại lúc mấy giờ?

- A. 三時にお願いします。 — Xin gọi lúc ba giờ.
- B. ちょっと待ってください。今、会議が終わりましたよ。 — Xin chờ một chút. Cuộc họp vừa kết thúc rồi.

**14.5　買い物に行きます。何を買いましょうか？** Tôi đi mua đồ đây. Tôi mua gì giúp bạn nhé?

- A. 牛乳をお願いします。 — Nhờ bạn mua sữa.
- B. りんごを四つ買ってください。 — Hãy mua giúp tôi bốn quả táo.
- Hỏi tiếp (B)　りんごはどの店で買いましょうか？ — Tôi mua táo ở cửa hàng nào nhé?

### Bài 15 · 10 đáp án · 2 câu tiếp nối

Xin phép dùng thiết bị và gọi điện, nói nghề nghiệp, sở hữu, quy định ký túc xá. Không dùng lời từ chối trống.

**15.2　病院ではどこで電話をかけてもいいですか？** Trong bệnh viện tôi được gọi điện ở đâu?

- A. 外でお願いします。 — Xin ra ngoài gọi.
- B. 一階のロビーでかけてもいいです。病室ではかけてはいけません。 — Bạn có thể gọi ở sảnh tầng một. Trong phòng bệnh thì không được.

**15.5　寮では何をしてはいけませんか？** Ở ký túc xá thì cấm làm gì?

- A. 動物を飼ってはいけません。 — Không được nuôi thú.
- B. 夜十時からは大きい音で音楽を聞いてはいけません。 — Từ mười giờ tối không được mở nhạc lớn.

### Bài 16 · 11 đáp án · 2 câu tiếp nối

Nấu ăn, kể trình tự tham quan, đổi phương tiện, tả quán và nhận diện đội trưởng. Cần chú giải ゆでる và 混ぜる nếu lớp chưa gặp.

**16.1　このサラダはどうやって作りますか？** Món salad này làm thế nào?

- A. 野菜を切って、塩をかけます。 — Cắt rau rồi rắc muối.
- B. じゃがいもをゆでてから、卵と混ぜます。 — Luộc khoai tây xong thì trộn với trứng.
- C. トマトを切って、チーズをのせます。 — Cắt cà chua rồi đặt phô mai lên trên.
- Hỏi tiếp (chung)　ほかに何を入れますか？ — Bạn còn cho thêm gì vào?

**16.3　大学までどうやって通っていますか？** Bạn đi học đại học bằng cách nào?

- A. 自転車で通っています。 — Tôi đi xe đạp.
- B. 地下鉄に乗って、本町でバスに乗り換えます。 — Tôi đi tàu điện ngầm rồi chuyển sang xe buýt ở Honmachi.
- Hỏi tiếp (chung)　大学までどのくらいかかりますか？ — Đến trường mất khoảng bao lâu?

### Bài 17 · 10 đáp án · 2 câu tiếp nối

Nêu hạn, điều cần tránh, việc bắt buộc, phạm vi dọn và vật có thể để ở nhà. Câu 5 dùng phủ định để miễn yêu cầu.

**17.2　図書館で何に気をつけなければなりませんか？** Ở thư viện tôi cần chú ý điều gì?

- A. 大きい声で話さないでください。 — Xin đừng nói to.
- B. ここで食べないでください。飲み物も持って来ないでください。 — Xin đừng ăn ở đây và đừng mang đồ uống vào.

**17.4　そうじはどこまでしなければなりませんか？** Tôi phải dọn vệ sinh đến đâu?

- A. 教室だけでいいです。 — Chỉ phòng học là đủ.
- B. 廊下もお願いします。階段はそうじしなくてもいいです。 — Nhờ bạn dọn cả hành lang. Không cần dọn cầu thang.

### Bài 18 · 11 đáp án · 2 câu tiếp nối

Luyện khả năng bằng ことができます, có phản hồi về sở thích thay thế. Kiểm tra từ 三脚 với danh sách từ của lớp.

**18.3　出かける前に、いつも何をしますか？** Trước khi ra ngoài bạn thường làm gì?

- A. 天気を調べます。 — Tôi xem thời tiết.
- B. 窓を閉めて、電気を消します。 — Tôi đóng cửa sổ rồi tắt điện.
- C. 犬に水をあげます。 — Tôi cho chó uống nước.

**18.4　どんな楽器を弾くことができますか？** Bạn chơi được nhạc cụ nào?

- A. ギターを少し弾くことができます。 — Tôi chơi được một chút ghi-ta.
- B. 楽器はできません。でも、歌うことが大好きです。 — Tôi không chơi được nhạc cụ. Nhưng tôi rất thích hát.
- Hỏi tiếp (A)　だれに習いましたか？ — Bạn học với ai?

### Bài 19 · 11 đáp án · 2 câu tiếp nối

Phân biệt kinh nghiệm, hoạt động tiêu biểu và thay đổi theo mùa. Câu về lễ hội có thể cần chú giải 浴衣 và 屋台.

**19.1　旅行でどんな乗り物に乗ったことがありますか？** Khi đi du lịch bạn từng đi phương tiện nào?

- A. 船に乗ったことがあります。 — Tôi từng đi tàu thủy.
- B. 山で馬に乗りました。少し怖かったです。 — Tôi từng cưỡi ngựa trên núi. Hơi sợ một chút.
- C. 一度、ロープウェーに乗りました。 — Tôi từng đi cáp treo một lần.
- Hỏi tiếp (A)　どこからどこまで船で行きましたか？ — Bạn đi tàu thủy từ đâu đến đâu?

**19.3　友達がうちに来ました。いっしょに何をしましたか？** Bạn đến nhà chơi. Hai người đã làm gì cùng nhau?

- A. ゲームをしました。 — Chúng tôi chơi trò chơi.
- B. 料理を作ったり、昔の写真を見たりしました。 — Chúng tôi nấu ăn, xem ảnh cũ và làm vài việc khác.

### Bài 20 · 11 đáp án · 2 câu tiếp nối

Toàn bài dùng khẩu ngữ bạn bè. Chọn đồ ăn, quà, kể chuyện ở trường và giải thích đi muộn. Rà sắc thái よ, な với giáo viên.

**20.1　授業のあと、どうする？** Học xong cậu tính làm gì?

- A. すぐ帰るよ。 — Tớ về ngay.
- B. 駅で姉と会うよ。それから買い物に行く。 — Tớ gặp chị ở ga. Hai chị em đi mua sắm.
- C. 図書館で宿題をする。 — Tớ làm bài tập ở thư viện.
- Hỏi tiếp (B)　何を買う？ — Cậu mua gì?

**20.5　昨日、どうして遅れた？** Sao hôm qua cậu đến muộn vậy?

- A. 寝坊した。ごめん。 — Tớ ngủ quên. Xin lỗi nhé.
- B. バスが来なかったから、歩いて来たよ。 — Xe buýt không đến nên tớ đi bộ tới.

### Bài 21 · 11 đáp án · 2 câu tiếp nối

Ý kiến về học trực tuyến, chuyển lời, dự đoán, lời chia tay và giải thích tàu đông. Phân biệt trích nguyên văn và gián tiếp.

**21.1　オンラインの授業についてどう思いますか？** Bạn nghĩ sao về giờ học trực tuyến?

- A. うちで勉強することができますから、便利だと思います。 — Tôi thấy tiện vì có thể học ở nhà.
- B. 友達とあまり話すことができませんから、少し寂しいと思います。 — Tôi thấy hơi buồn vì ít có dịp nói chuyện với bạn bè.
- C. 長い授業はちょっと疲れると思います。 — Tôi thấy học những buổi dài hơi mệt.
- Hỏi tiếp (chung)　どこで授業を受けていますか？ — Bạn học trực tuyến ở đâu?

**21.2　会議の時間について、部長は何と言いましたか？** Trưởng phòng nói gì về giờ họp?

- A. 「十時からです」と言いました。 — Trưởng phòng nói bắt đầu lúc mười giờ.
- B. 会議は明日の午後に変わったと言いました。 — Trưởng phòng nói cuộc họp được chuyển sang chiều mai.

### Bài 22 · 10 đáp án · 2 câu tiếp nối

Dùng mệnh đề bổ nghĩa để xác định đồ cũ, cuốn sách, đĩa, nơi gặp và thời gian thiếu. Tránh danh từ hóa bằng mẫu học sau.

**22.1　今も使っている古い物は何ですか？** Món đồ cũ bạn vẫn đang dùng là gì?

- A. 祖母にもらった時計です。 — Chiếc đồng hồ bà tặng.
- B. 父が作った机です。今もそこで勉強しています。 — Chiếc bàn bố đóng. Giờ tôi vẫn ngồi học ở đó.
- Hỏi tiếp (A)　いつその時計をもらいましたか？ — Bạn được tặng chiếc đồng hồ ấy khi nào?

**22.5　今、何をする時間が足りませんか？** Hiện bạn thiếu thời gian làm gì?

- A. ゆっくり新聞を読む時間がありません。 — Tôi không có thời gian thong thả đọc báo.
- B. 子どもと遊ぶ時間があまりありません。土曜日も仕事です。 — Tôi ít có thời gian chơi cùng con. Thứ bảy tôi cũng đi làm.

### Bài 23 · 11 đáp án · 2 câu tiếp nối

Dùng とき cho tình huống và と cho kết quả chỉ đường. Các chiến lược diễn đạt khi quên từ khác nhau về hành động.

**23.1　日本語のことばが出てこないとき、どうしますか？** Khi không nghĩ ra từ tiếng Nhật, bạn làm gì?

- A. 絵を描きます。 — Tôi vẽ hình.
- B. 簡単なことばで説明します。それから、先生に聞きます。 — Tôi giải thích bằng từ đơn giản rồi hỏi giáo viên.
- C. スマホで写真を見せます。 — Tôi cho người đối diện xem ảnh trên điện thoại.
- Hỏi tiếp (B)　最近、どんなことばを先生に聞きましたか？ — Gần đây bạn đã hỏi thầy cô từ gì?

**23.4　初めて雪を見たとき、どう思いましたか？** Lần đầu thấy tuyết bạn nghĩ gì?

- A. 白くてきれいだと思いました。 — Tôi thấy trắng và đẹp.
- B. 外へ出て、雪で遊びたいと思いました。 — Tôi muốn ra ngoài chơi tuyết.

### Bài 24 · 11 đáp án · 2 câu tiếp nối

Kiểm tra hướng trao nhận trong ngày đầu đi làm, sửa đồ, giúp mẹ, dẫn đi chơi và quà tốt nghiệp. Chú ý quan hệ vai nói khi dùng てあげます.

**24.1　会社に入った日、先輩は何をしてくれましたか？** Ngày đầu vào công ty, anh chị đi trước đã giúp bạn gì?

- A. 事務所を案内してくれました。 — Họ dẫn tôi đi xem văn phòng.
- B. みんなにわたしを紹介してくれました。昼ご飯にも誘ってくれました。 — Họ giới thiệu tôi với mọi người và còn rủ tôi đi ăn trưa.
- Hỏi tiếp (B)　どこへ食べに行きましたか？ — Mọi người đi ăn ở đâu?

**24.4　友達に町のどこを案内してもらいましたか？** Bạn được bạn mình dẫn đi thăm chỗ nào trong thành phố?

- A. 古いお寺を案内してもらいました。 — Bạn dẫn tôi đi thăm ngôi chùa cổ.
- B. 友達がよく行く市場に連れて行ってくれました。 — Bạn dẫn tôi tới khu chợ bạn ấy thường đi.
- Hỏi tiếp (B)　市場で何を買いましたか？ — Bạn đã mua gì ở chợ?

### Bài 25 · 11 đáp án · 2 câu tiếp nối

Giải quyết lỡ tàu, đánh đổi tiền thuê, đón khách, mục tiêu học và trễ hẹn. Hai mẫu たら và ても có mục đích riêng.

**25.1　終電に間に合わなかったら、どうしますか？** Nếu lỡ chuyến tàu cuối bạn sẽ làm gì?

- A. タクシーで帰ります。 — Tôi về bằng taxi.
- B. 近くに住んでいる友達に電話して、泊めてもらいます。 — Tôi gọi cho bạn sống gần đó và xin ngủ nhờ.
- C. 駅の近くのホテルを探します。 — Tôi tìm khách sạn gần ga.
- Hỏi tiếp (A)　タクシーでうちまでいくらぐらいかかりますか？ — Đi taxi về nhà bạn tốn khoảng bao nhiêu?

**25.5　約束の時間になっても友達が来ません。どうしますか？** Đã đến giờ hẹn mà bạn vẫn chưa tới. Bạn làm gì?

- A. あと十分待ちます。 — Tôi chờ thêm mười phút.
- B. 友達に電話します。電話に出なかったら、先に行きます。 — Tôi gọi cho bạn. Nếu bạn không nghe máy thì tôi đi trước.
