import Link from 'next/link'
import { ArrowLeft, Flower2 } from 'lucide-react'

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[75vh] max-w-3xl items-center justify-center px-4 py-12">
      <section className="relative w-full overflow-hidden rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 via-white/95 to-rose-50/70 p-8 text-center shadow-sm sm:p-12">
        <Flower2 aria-hidden="true" className="mx-auto h-10 w-10 text-rose-400" />
        <p className="mt-4 text-xs font-extrabold uppercase tracking-[0.18em] text-emerald-700">
          Lỗi 404 · Không tìm thấy trang
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">
          Trang này không tồn tại
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">
          Đường dẫn có thể đã thay đổi hoặc nội dung không còn khả dụng.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Quay lại trang chủ
          </Link>
          <Link
            href="/gs/dashboard"
            className="rounded-full border border-emerald-200 bg-white px-5 py-2.5 text-sm font-bold text-emerald-800 transition hover:bg-emerald-50"
          >
            Tổng quan gia sư
          </Link>
        </div>
      </section>
    </main>
  )
}
