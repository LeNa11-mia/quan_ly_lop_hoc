import StudentNav from '@/components/layout/student-nav'

export default function StudentLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <StudentNav />
      <main className="p-4">{children}</main>
    </div>
  )
}