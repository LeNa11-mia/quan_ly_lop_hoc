This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Bài giảng theo lớp

Để bật quản lý tài liệu, trạng thái mở khóa và hình thức học, hãy chạy migration
[`20261031000000_class_lessons_and_unlock.sql`](./supabase/migrations/20261031000000_class_lessons_and_unlock.sql)
trên Supabase SQL Editor trước khi sử dụng ứng dụng. Migration tạo bucket riêng tư
`class-lessons`, giới hạn mỗi tệp 25 MB và áp dụng chính sách để chỉ gia sư sở hữu
lớp hoặc học sinh đã tham gia lớp đang mở khóa mới truy cập được tài liệu.

## Hiển thị điểm danh cho học sinh

Chạy migration
[`20261104000014_student_attendance_visibility.sql`](./supabase/migrations/20261104000014_student_attendance_visibility.sql)
trên Supabase SQL Editor để học sinh xem được điểm danh của chính mình. Trang lớp
học sinh sẽ tự làm mới trạng thái điểm danh định kỳ và khi mở lại trang.

## Đề kiểm tra online

Trên Supabase SQL Editor, chạy các migration đề kiểm tra theo thứ tự từ
[`20261104000006_online_exams.sql`](./supabase/migrations/20261104000006_online_exams.sql)
đến `20261104000015_pdf_exam_question_options.sql`, bao gồm cả migration
07, 08 và 14 ở giữa. Chuỗi migration này tạo bảng đề/câu hỏi/bài nộp, các chính sách
RLS và RPC để mở đề, tự lưu câu trả lời, chấm điểm, và chỉ trả lời giải sau khi
học sinh đã nộp.

Migration [`20261104000009_manual_online_exams.sql`](./supabase/migrations/20261104000009_manual_online_exams.sql)
cho phép gia sư tự soạn đề có từ 1 đến 22 câu, sau đó duyệt và phát hành
cho học sinh làm online. Migration
[`20261104000010_exam_pdf_uploads.sql`](./supabase/migrations/20261104000010_exam_pdf_uploads.sql)
thêm luồng tải PDF để học sinh xem đề và nhập đáp án online.
PDF được lưu riêng tư và chỉ gia sư sở hữu đề cùng học sinh thuộc lớp có đề đã
phát hành mới truy cập được. Khi tải PDF có thể copy được chữ, trình duyệt sẽ
trích nội dung câu hỏi/lựa chọn ngay trên máy; gia sư cần rà và sửa phần trích
xuất trước khi lưu. PDF scan ảnh không được OCR tự động. Gia sư nhập đáp án riêng:
12 câu A/B/C/D, 16 ý Đúng/Sai (4 ý mỗi câu), và 6 câu trả lời ngắn. Không cần
cấu hình Gemini API hay dịch vụ tính phí và không cần nhập lời giải. Không đưa
đáp án vào PDF. Học sinh làm bài từng câu, có bảng điều hướng câu đã/chưa làm,
tự lưu và chấm theo đáp án chuẩn hóa (không phân biệt hoa thường, khoảng trắng
và dấu câu).

Migration [`20261104000011_exam_assignment_keys_and_grading.sql`](./supabase/migrations/20261104000011_exam_assignment_keys_and_grading.sql)
hỗ trợ phát hành đề đã duyệt cho lớp/buổi học, xem đáp án sau khi nộp,
cùng gia sư chấm lại câu trả lời ngắn.
Nếu tải PDF gặp lỗi `new row violates row-level security policy`, chạy thêm
migration
[`20261104000012_fix_exam_pdf_storage_policies.sql`](./supabase/migrations/20261104000012_fix_exam_pdf_storage_policies.sql)
trên Supabase SQL Editor để sửa quyền upload/đọc/xóa tệp PDF.
Migration
[`20261104000013_pdf_exam_34_answer_slots.sql`](./supabase/migrations/20261104000013_pdf_exam_34_answer_slots.sql)
định dạng đáp án PDF gồm 12 câu chọn A/B/C/D, 4 câu đúng-sai với 4 ý mỗi câu,
và 6 câu trả lời ngắn; tổng cộng 34 ô chấm. Với đề PDF nháp đã nhập đáp án theo
định dạng cũ, hãy nhập và lưu lại đáp án theo ba nhóm mới trước khi duyệt đề.
Migration
[`20261104000015_pdf_exam_question_options.sql`](./supabase/migrations/20261104000015_pdf_exam_question_options.sql)
cho phép lưu bốn lựa chọn được trích từ PDF cho mỗi câu trắc nghiệm.
Lời giải chi tiết là tùy chọn và do gia sư nhập; không sử dụng AI để sinh lời giải.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
