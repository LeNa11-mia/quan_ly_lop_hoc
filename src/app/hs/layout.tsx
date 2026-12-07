import { Suspense } from 'react'
import { Comfortaa, Nunito } from 'next/font/google'
import StudentSidebar from '@/components/StudentSidebar'
import { TutorCurtain, TutorGarden, TutorPetals, TutorWindowScenery } from '../gs/TutorDecor'
import './student-class-detail.css'

const studentBody = Nunito({ subsets: ['latin', 'vietnamese'], weight: ['400', '500', '600', '700', '800'], display: 'swap', variable: '--font-student-body' })
const studentHead = Comfortaa({ subsets: ['latin', 'vietnamese'], weight: ['400', '500', '600', '700'], display: 'swap', variable: '--font-student-head' })

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${studentBody.variable} ${studentHead.variable} student-layout relative isolate flex min-h-screen flex-col`}>
      <TutorCurtain />
      <TutorWindowScenery />
      <TutorPetals />
      <div className="student-shell">
        <Suspense fallback={<aside className="student-sidebar" />}>
          <StudentSidebar />
        </Suspense>
        <main className="student-main">{children}</main>
      </div>
      <TutorGarden />
    </div>
  )
}
