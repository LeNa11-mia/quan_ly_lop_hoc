import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Quản lý lớp học Gia sư',
  description: 'Hệ thống quản lý lớp học, điểm danh và học phí',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="vi">
      <body>
        {children}
      </body>
    </html>
  )
}
