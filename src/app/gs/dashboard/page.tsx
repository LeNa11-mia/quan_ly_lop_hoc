export default function TutorDashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Tổng quan Gia sư</h1>
        <p className="text-sm text-slate-500">
          Chào mừng bạn quay trở lại hệ thống quản lý lớp học.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border shadow-sm">
          <h3 className="text-sm font-medium text-slate-500">Tổng số lớp</h3>
          <p className="text-2xl font-bold text-blue-600 mt-2">--</p>
        </div>
        <div className="bg-white p-5 rounded-xl border shadow-sm">
          <h3 className="text-sm font-medium text-slate-500">Tổng số học sinh</h3>
          <p className="text-2xl font-bold text-green-600 mt-2">--</p>
        </div>
        <div className="bg-white p-5 rounded-xl border shadow-sm">
          <h3 className="text-sm font-medium text-slate-500">Buổi dạy tuần này</h3>
          <p className="text-2xl font-bold text-purple-600 mt-2">--</p>
        </div>
      </div>
    </div>
  )
}