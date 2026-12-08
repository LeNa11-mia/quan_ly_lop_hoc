# Báo Cáo Kiểm Thử Hệ Thống — Quản Lý Lớp Học Gia Sư

- **Môi trường kiểm thử:** `https://giasu-staging.quanlylop.workers.dev`  
- **Ngày kiểm thử:** 08/12/2026 (Tái kiểm thử đối chiếu: 08/12/2026)  
- **Tài khoản kiểm thử:** `nalemike1980@gmail.com` (`Nguyễn Lê Na` — Gia sư chuyên môn)  
- **Phạm vi:** Đăng nhập/Đăng xuất, Đăng ký, Tổng quan (`/gs/dashboard`), Danh sách & Tạo lớp (`/gs/lop`, `/gs/lop/tao-moi`), Chi tiết lớp & các trang con (`/lich-diem-danh`, `/btvn`, `/chuong-trinh`, `/hoc-phi`, `/bao-cao`, `/buoi-hoc/[id]`, `/cham-bai`), Giáo trình mẫu (`/gs/giao-trinh`), Đề kiểm tra online (`/gs/de-kiem-tra`), Responsive Mobile (`375x812`), và các route lỗi (404 / Invalid ID).

---

## Tóm Tắt Nhanh (Sau Tái Kiểm Thử 08/12/2026)

| Mức độ | Ban đầu | Đã khắc phục | Còn tồn tại | Mới phát hiện | Nhóm vấn đề hiện tại |
| :---- | :---: | :---: | :---: | :---: | :---- |
| **Nghiêm trọng (Critical / Blocker)** | 3 | 3 | 0 | 0 | Toàn bộ lỗi `start_time`/`end_time`, Cloudflare `503`/`500`, và `profiles` `406` đã được xử lý |
| **Trung bình – Cao (Major)** | 6 | 3 | 3 | 1 | Lỗi chuyển tab `#students`/`#curriculum` client-side; tràn bảng `/bao-cao`; không chặn deadline quá khứ; thiếu nút xóa trên nhiều thực thể |
| **UX / UI chưa hợp lý** | 8 | 4 | 4 | 2 | Dropdown `Chọn học sinh` trùng `"Học sinh"` trên `/hoc-phi`; lặp email trên `/bao-cao`; badge `"THỨ"` thiếu số & ký tự `"["` lẻ; trang 404 mặc định |

---

## 1\. Danh Sách Bug Chi Tiết

### 1.1. ~~Lỗi lệch kiểu dữ liệu `start_time` / `end_time` (`timestamptz` vs `time`)~~ — **\[Critical\] — ✅ Đã khắc phục**

- **Kết quả tái kiểm thử:**
  - Tạo lớp kèm giáo trình mẫu (`/gs/lop/tao-moi`) gọi `POST /rest/v1/rpc/apply_curriculum_to_class_schedule` trả về **`HTTP 200`**, sinh buổi học thành công.
  - Lưu điểm danh / chỉnh sửa giờ (`/lich-diem-danh`) và `Mở khóa` buổi học (`/chuong-trinh`) gọi `POST /rest/v1/rpc/update_class_session` trả về **`HTTP 204`**.
  - Hiển thị giờ trên `/gs/dashboard` (`19:00`), `/gs/lop` (`Thứ Ba (19:00)`), và ô lịch tháng `/hoc-phi` (`1`..`31`) đã đúng, không còn lỗi `2026-` hay `82026-`.

### 1.2. ~~Lỗi Cloudflare Worker (`HTTP 503` Error 1102 / `HTTP 500`) & Rớt phiên đăng nhập~~ — **\[Critical\] — ✅ Đã khắc phục**

- **Kết quả tái kiểm thử:** Không ghi nhận lỗi `500`/`503` hay hiện tượng văng ra `/dang-nhap` trong suốt phiên kiểm thử.

### 1.3. ~~Lỗi API nền ngay sau khi đăng nhập~~ — **\[High\] — ✅ Đã khắc phục**

- **Kết quả tái kiểm thử:** Toàn bộ API nền Supabase (`profiles?select=role`, `profiles?select=full_name`, `tuition_fees`, `classes`, `sessions`, `tutor_tasks`, `student_submissions`, `get_tutor_students_for_classes`) đều trả về **`HTTP 200`**, không còn lỗi `406` hay `net::ERR_ABORTED`.

### 1.4. ~~Lỗi hiển thị HTML Entity thô trong trình tạo đề~~ — **\[Medium\] — ✅ Đã khắc phục**

- **Kết quả tái kiểm thử:** `/gs/de-kiem-tra` đã hiển thị đúng `"câu"`, không còn `c&#226;u`.

### 1.5. ~~Thẻ đề kiểm tra hiện UUID thô khi lớp đã lưu trữ~~ — **\[Medium\] — ✅ Đã khắc phục**

- **Kết quả tái kiểm thử:** Thẻ đề thuộc lớp lưu trữ đã hiển thị đúng tên lớp (`[TEST] Lớp Kiểm Thử · Khối 7`).

### 1.6. Hỏng điều hướng tab / hash link trong chi tiết lớp — **\[High\] — ❌ Còn tồn tại (Nặng hơn ở client-side)**

- **Route:** `/gs/lop/[id]` (`#students`, `#curriculum`)  
- **Chi tiết tái kiểm thử:** Khi đang ở `/gs/lop/[id]` (tab `Tổng quan`), bấm vào `Học sinh` (`#students`) hoặc `Buổi học & Giáo trình` (`#curriculum`) trên thanh điều hướng lớp học chỉ đổi hash trên URL, **nội dung trang không chuyển tab** (vẫn giữ nguyên `Tổng quan lớp học`). Phải reload lại trang với `#students` thì danh sách học sinh mới render.

### 1.7. Bảng báo cáo bị tràn ngang trên desktop `1440px` — **\[Medium\] — ❌ Còn tồn tại**

- **Route:** `/gs/lop/[id]/bao-cao`  
- **Chi tiết tái kiểm thử:** Ở độ phân giải desktop `1440x900` trên lớp `10A`, container bảng có `parentClientWidth = 851px` trong khi `tableScrollWidth = 980px` (`parentOverflow: true`), đẩy cột `Đánh giá` (`left: 1214, right: 1341`) ra ngoài vùng nhìn thấy. Ngoài ra, cột `Họ tên học sinh` vẫn lặp email 2 dòng khi học sinh chưa có `full_name`.

### 1.8. Không validate hạn nộp bài trong quá khứ — **\[Medium\] — ❌ Còn tồn tại**

- **Route:** `/gs/de-kiem-tra`  
- **Chi tiết tái kiểm thử:** Các input `datetime-local` (`Hạn chốt nộp bài`, `Thời điểm mở đề`, `Hạn nộp`) vẫn có `min=""` nên không chặn chọn thời điểm quá khứ (đề test cũ vẫn hiển thị `Hạn nộp 10:00:00 1/1/2020`).

### 1.9. Các lỗi mới phát hiện trong lần tái kiểm thử — **\[Medium – Low\] — 🆕 Mới phát hiện**

- **Dropdown `Chọn học sinh` trên `/gs/lop/[id]/hoc-phi` bị trùng tên (`Medium`):**  
  - Trong mục `Nhận xét của gia sư` của lớp `10A`, combobox `Chọn học sinh` hiển thị 2 option giống hệt nhau đều là `"Học sinh"` (không kèm email để phân biệt khi học sinh chưa có `full_name`).
- **Lỗi hiển thị nhỏ trên `/gs/dashboard` và `/gs/de-kiem-tra` (`Low`):**  
  - Trên `/gs/dashboard` mục `Lịch dạy 7 ngày tới`, badge ngày `15/12` hiển thị `"THỨ"` bị thiếu số thứ (đáng lẽ `"THỨ 3"`).
  - Trên `/gs/de-kiem-tra` tab `Đề kiểm tra đã tạo`, thẻ đề `[TEST] Đề 15 phút` có ký tự badge `"["` đứng lẻ ngay dưới nút tên đề.

---

## 2\. Những Điểm Chưa Hợp Lý (UX / UI / Logic)

1. **Kiến trúc điều hướng trong Chi tiết lớp bị phân mảnh:** ❌ *Còn tồn tại một phần* (Trang `/chuong-trinh` đã có tiêu đề `"Chương trình"`, nhưng chuyển tab `#students`/`#curriculum` client-side vẫn bị kẹt ở `Tổng quan`).  
2. ~~**Lời chào trên Dashboard lấy họ thay vì tên:**~~ ✅ *Đã khắc phục* — Dashboard hiện chào `"Chào Na, ngày mới an lành ✨"`.  
3. **Danh sách học sinh lặp email 2 lần:** ❌ *Còn tồn tại trên `/bao-cao`* (khi học sinh chưa có `full_name`, cột `Họ tên học sinh` vẫn render email 2 dòng).  
4. ~~**Chế độ dạy `Offline` ở `/gs/lop/tao-moi` chưa hợp lý:**~~ ✅ *Đã khắc phục* — Khi chọn `Offline`, form đã hiển thị ô `Địa chỉ / phòng học` kèm checkbox tùy chọn hiển thị link Meet.  
5. **Định dạng thứ trong tuần không nhất quán:** ❌ *Còn tồn tại* — Một số nơi dùng chữ (`Thứ Ba`), một số nơi dùng số (`Thứ 3`), và badge ngày `15/12` trên Dashboard bị thiếu số (`"THỨ"`).  
6. **Xử lý route lỗi chưa thân thiện:** ⚠️ *Khắc phục một phần* — `/gs/lop/invalid-id-123` đã xử lý graceful, không gọi API lỗi `400` và có link `"Quay lại danh sách lớp"`; tuy nhiên `/gs/khong-ton-tai` vẫn hiện trang `404` mặc định tiếng Anh của Next.js.  
7. **Các khối tĩnh trên Sidebar gây nhầm lẫn là có thể tương tác:**  
   - Hộp `🌱 Ươm mầm hôm nay` (3 dòng ghi chú mẫu) và khối thông tin cá nhân `LN · Nguyễn Lê Na` hoàn toàn tĩnh, không bấm hay chỉnh sửa được.  
8. **Cắt chữ nhẹ trên Mobile & Desktop:** ⚠️ *Khắc phục một phần* — Phổ điểm ở `/gs/de-kiem-tra` đã hiển thị đầy đủ; Mobile `375x812` trên `/gs/dashboard` và `/gs/lop` không tràn ngang (`scrollWidth = 375`).  
9. **Accessibility nhỏ tại `/dang-nhap`:**  
   - Nút `Hiện mật khẩu` trùng ngữ cảnh label với ô `Mật khẩu`, dễ gây nhầm khi thao tác bằng screen reader hoặc công cụ test tự động.

---

## 3\. Đề Xuất Chức Năng Cần Bổ Sung

### Nhóm 1 — Hoàn thiện thao tác CRUD (Ưu tiên cao)

- **Giáo trình mẫu (`/gs/giao-trinh`):** Bổ sung **Sửa / Xóa giáo trình**, **Xóa buổi học**, và **Sắp xếp lại thứ tự buổi học** (kéo-thả hoặc nút lên/xuống).  
- **Đề kiểm tra (`/gs/de-kiem-tra`):** Bổ sung nút **Xóa đề kiểm tra** và thao tác **Đóng / Mở đề nhanh** ngay ngoài danh sách.  
- **Lớp học & Buổi học (`/gs/lop`, `/gs/lop/[id]`):** Bổ sung **Sửa / Xóa từng buổi học** ngay trên thẻ buổi học; bổ sung **Xóa vĩnh viễn** lớp nằm trong mục `Đã lưu trữ` (kèm hộp thoại xác nhận).

### Nhóm 2 — Tiện ích thực tế cho Gia sư (Ưu tiên trung bình – cao)

- ~~**Nút Copy mã mời & link mời 1 chạm:**~~ ✅ *Đã có nút `Sao chép` mã mời (kèm toast `"Đã sao chép mã mời."`); có thể bổ sung thêm nút copy link tham gia trực tiếp.*  
- **Trang Hồ sơ & Cài đặt Gia sư:** Cho phép đổi mật khẩu, cập nhật tên hiển thị, và **cấu hình thông tin ngân hàng / mã QR nhận học phí mặc định** dùng chung cho toàn bộ các lớp (tránh phải tải ảnh QR lặp lại từng lớp).  
- **Quản lý học sinh linh hoạt:** Cho phép gia sư thêm học sinh thủ công (qua email/SĐT), đặt tên gợi nhớ cho học sinh (khắc phục lỗi hiện toàn email), và xóa học sinh khỏi lớp.  
- **Xuất phiếu báo học phí & báo cáo lớp:** Tại `/hoc-phi` và `/bao-cao`, bổ sung nút xuất PDF / ảnh hoặc copy tin nhắn tóm tắt để gửi nhanh cho phụ huynh (qua Zalo/Messenger).

### Nhóm 3 — Cải thiện trải nghiệm (Ưu tiên trung bình)

- **Biến `Ươm mầm hôm nay` thành checklist hoạt động thật:** Cho phép gia sư tự thêm/tick việc cần làm lưu vào DB, hoặc tự động đồng bộ nhắc việc thật (buổi dạy hôm nay, bài chờ chấm, học phí chưa thu).  
- **Thống nhất thanh điều hướng Chi tiết lớp:** Dùng chung một layout/header cố định cho tất cả tab và sub-route của lớp, hỗ trợ URL query/route chuẩn để không lỗi khi reload hay chia sẻ link.  
- **Trang 404 & Error Boundary đồng bộ giao diện:** Thiết kế trang 404 và trang lỗi ID không hợp lệ có nút `Quay lại trang chủ` / `Quay lại danh sách lớp`, đồng thời validate định dạng UUID trước khi gọi Supabase.

---

## 4\. Tóm Tắt Kết Quả Kiểm Thử Theo Luồng (Cập Nhật 08/12/2026)

| Khu vực / Luồng | Trạng thái | Ghi chú |
| :---- | :---: | :---- |
| Đăng nhập (`/dang-nhap`) & Đăng xuất | **Đạt** | Đăng nhập/đăng xuất trơn tru, đã hết lỗi nền `profiles` `406` và `500`/`503` |
| Đăng ký (`/dang-ky`) | **Đạt** | Giao diện sạch, chọn vai trò `Học sinh`/`Gia sư`, validation HTML5 tốt |
| Tổng quan (`/gs/dashboard`) | **Đạt (lỗi nhỏ UI)** | Hết lỗi `2026-`, hết `ERR_ABORTED`, đã chào đúng tên `Na`; chỉ còn badge ngày `15/12` hiện `"THỨ"` thiếu số |
| Tạo lớp (`/gs/lop/tao-moi`) | **Đạt** | Tạo lớp kèm giáo trình (`apply_curriculum_to_class_schedule` `200`), chế độ `Offline` có ô địa chỉ, validate âm/bỏ ngày tốt |
| Quản lý lớp & Chi tiết lớp (`/gs/lop`, `/gs/lop/[id]`) | **Có lỗi** | Đã có nút copy mã mời, giờ hiển thị chuẩn; nhưng bấm tab `#students`/`#curriculum` client-side không chuyển nội dung; thiếu xóa vĩnh viễn lớp lưu trữ |
| Giáo trình mẫu (`/gs/giao-trinh`) | **Đạt (thiếu tính năng)** | Tạo giáo trình, thêm/sửa buổi, link tài liệu chạy tốt; vẫn thiếu sửa/xóa giáo trình & xóa/sắp xếp buổi |
| Lịch & Điểm danh (`/lich-diem-danh`) | **Đạt** | Đã hết lỗi `400`, lưu giờ & trạng thái buổi học trả `HTTP 204` |
| Chương trình (`/chuong-trinh`) | **Đạt** | Đã có tiêu đề `"Chương trình"`, nút `Mở khóa` trả `HTTP 204` và cập nhật đúng |
| Bài tập về nhà (`/btvn`, `/buoi-hoc`, `/cham-bai`) | **Đạt** | Lưu BTVN & hạn nộp và trang chấm bài hoạt động ổn |
| Học phí & Nhật ký (`/hoc-phi`) | **Có lỗi UX** | Đã hết lỗi `82026-` trên lịch; nhưng dropdown `Chọn học sinh` hiện trùng `"Học sinh"` khi thiếu `full_name` |
| Báo cáo (`/bao-cao`) | **Có lỗi UI** | Bảng vẫn tràn ngang (`851px` vs `980px`) cắt cột `Đánh giá` trên `1440x900`; lặp email 2 dòng |
| Đề kiểm tra (`/gs/de-kiem-tra`) | **Có lỗi** | Đã hết `c&#226;u`, hết UUID thô, phổ điểm hiển thị đủ; vẫn nhận deadline quá khứ (`min=""`), thiếu nút xóa đề, ký tự `"["` lẻ trên thẻ `[TEST] Đề 15 phút` |
| Route lỗi & Mobile (`375x812`) | **Tạm ổn** | `/gs/lop/invalid-id-123` đã xử lý thân thiện; Mobile không tràn ngang; `/gs/khong-ton-tai` vẫn là 404 mặc định Next.js |

---

## 5\. Ghi Chú Dữ Liệu Test Trên Staging

- Lớp `10A` gốc (`dbfe2970-071a-429c-9ed8-700814789a38`) **được giữ nguyên, không bị chỉnh sửa**.  
- Các dữ liệu kiểm thử mang tiền tố `[TEST]` / `[TEST-QA]`:  
  - `[TEST] Lớp Kiểm Thử` (`4d2b60f6-1216-4663-bc4e-b2a72ad96c2d`): Đã chuyển vào mục **Đã lưu trữ**.  
  - `[TEST-QA] Lớp Kiểm Thử`: Tạo trong lần tái kiểm thử 08/12/2026 để test RPC & điểm danh/mở khóa, đã chuyển vào mục **Đã lưu trữ** (UI chưa có nút xóa vĩnh viễn).  
  - `[TEST] Giáo trình Toán 7` và `[TEST] Đề 15 phút`: Hiện vẫn còn trên staging do giao diện chưa hỗ trợ xóa — có thể dọn trực tiếp trong database nếu cần làm sạch môi trường.