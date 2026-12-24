# Grammar V2 — trạng thái 24/12/2026

1. Đọc docs/GRAMMAR_BACKEND_ANALYSIS.md và lớp chữ PDF 170 trang. Mốc 1–50 đã đối chiếu lại. V1 giữ nguyên.
2. src/models/GrammarV2.js định nghĩa nội dung, vị trí, sách, so sánh và phiên bản. src/routes/index.js gắn src/routes/grammarV2.routes.js trước V1. src/services/grammarStore.js quản lý validation và transaction. src/services/grammarSearch.js biên dịch index theo phiên bản.
3. data/grammar/{items,entries,books,comparisons}.json ban đầu 116 mục, sau bổ sung 161 mục, 164 vị trí, 2 sách, 11 nhóm. Bài 1–50 đều có nội dung, cần duyệt ngôn ngữ và bổ sung các tiểu mục còn lại.
4. src/scripts/grammarV2.js đã chạy validation, dry run và apply vào nihongo_vocab. Backup backups/grammar/grammars-1798070054512.ejson, .gitignore loại thư mục này. Đã kiểm tra hash, index và dry run lại, không còn thay đổi. Phiên bản bf6a18b337239d09e5d927d15f69ee6605039cce3dc059ae1eba7c67b8b70bcc. Không chạy lại apply để kiểm thử.
5. tests/grammarV2.test.js, tests/fixtures/grammar-search.txt kiểm tra HTTP, model, publish với bộ nhớ cô lập và 43 truy vấn. Smoke GET với MongoDB thật lưu docs/GRAMMAR_API_EXAMPLES.json. Đã thêm test đổi vị trí trong transaction mô phỏng. Không chạy test ghi lên DB thật.
6. Đã hoàn thiện docs/GRAMMAR_V2_ARCHITECTURE.md, GRAMMAR_API_CONTRACT.md, GRAMMAR_DATA_GUIDE.md, GRAMMAR_SEARCH_ENGINE.md, GRAMMAR_V2_IMPLEMENTATION_REPORT.md. Kết quả cuối 37 Node và 2 Python đạt, 6 nhóm Mongo opt-in bỏ qua. Không lỗi trong suite đã chạy.
7. Tiếp tục từ phần Cần tiếp tục trong báo cáo. Chưa có duyệt học thuật, kiểm thử deployment, restore trên replica, P2 Review hay tiến độ. Không deploy. Để kiểm tra lại dữ liệu chỉ chạy node src/scripts/grammarV2.js --audit.
