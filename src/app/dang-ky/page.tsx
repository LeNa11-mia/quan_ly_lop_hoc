'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  Eye,
  EyeOff,
  Flower2,
  Heart,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import {
  BotanicalDecor,
  CardBotanical,
  CurtainHeader,
  FloatingPetals,
  HangingDecor,
} from '@/app/dang-nhap/decorations'

export default function RegisterPage() {
  const router = useRouter()
  const supabase = createClient()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [role, setRole] = useState<'tutor' | 'student'>('student')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleRegister = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)

    if (password !== confirmPassword) {
      setError('Mật khẩu nhập lại chưa khớp. Vui lòng kiểm tra lại.')
      return
    }

    setLoading(true)
    try {
      const { error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName, role } },
      })

      if (signUpError) throw signUpError
      router.push(role === 'tutor' ? '/gs/dashboard' : '/hs/trang-chu')
    } catch (registrationError) {
      const message = registrationError instanceof Error
        ? registrationError.message
        : 'Đã có lỗi xảy ra khi đăng ký.'
      setError(message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="scene-root">
      <div className="scene-glow-orbs" aria-hidden="true">
        <span className="scene-orb scene-orb-sky" />
        <span className="scene-orb scene-orb-rose" />
        <span className="scene-orb scene-orb-green" />
      </div>

      <FloatingPetals />
      <CurtainHeader />
      <HangingDecor />
      <BotanicalDecor />

      <section className="scene-main register-main" aria-label="Đăng ký tài khoản">
        <div className="scene-card register-card">
          <div className="scene-card-glow" aria-hidden="true" />
          <CardBotanical />

          <div className="register-grid">
            <section className="register-welcome">
              <span className="scene-eyebrow">Cổng bước vào lớp học</span>
              <div className="register-title">
                <h1>Đăng Ký</h1>
                <p>Tài khoản <em>mới</em></p>
              </div>

              <div className="register-role">
                <span className="register-role-label">Bạn là:</span>
                <div className="register-role-options" role="group" aria-label="Chọn vai trò">
                  <button
                    type="button"
                    aria-pressed={role === 'student'}
                    onClick={() => setRole('student')}
                    className={`register-role-button ${role === 'student' ? 'is-selected' : ''}`}
                  >
                    <span aria-hidden="true">🎓</span> Học sinh
                  </button>
                  <button
                    type="button"
                    aria-pressed={role === 'tutor'}
                    onClick={() => setRole('tutor')}
                    className={`register-role-button ${role === 'tutor' ? 'is-selected' : ''}`}
                  >
                    <span aria-hidden="true">👩‍🏫</span> Gia sư
                  </button>
                </div>
              </div>

              <div className="register-garden-note">
                <span className="register-garden-flowers" aria-hidden="true">🌸 🍃 ✨</span>
                <span>Khu vườn yên ả của bạn</span>
              </div>
            </section>

            <div className="register-form-column">
              <form className="register-form" onSubmit={handleRegister}>
                {error && <div className="scene-error" role="alert">{error}</div>}

                <div className="register-field">
                  <label htmlFor="register-full-name">Họ và tên</label>
                  <div className="register-input-wrap">
                    <UserRound size={18} aria-hidden="true" />
                    <input
                      id="register-full-name"
                      name="fullName"
                      type="text"
                      autoComplete="name"
                      required
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      placeholder="Họ và tên của bạn..."
                    />
                  </div>
                </div>

                <div className="register-field">
                  <label htmlFor="register-email">Tài khoản / Email</label>
                  <div className="register-input-wrap">
                    <Mail size={18} aria-hidden="true" />
                    <input
                      id="register-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="Email của bạn..."
                    />
                  </div>
                </div>

                <div className="register-field">
                  <label htmlFor="register-password">Mật khẩu</label>
                  <div className="register-input-wrap">
                    <LockKeyhole size={18} aria-hidden="true" />
                    <input
                      id="register-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      minLength={6}
                      required
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="Tạo mật khẩu..."
                    />
                    <button
                      type="button"
                      className="register-password-toggle"
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      onClick={() => setShowPassword((visible) => !visible)}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <div className="register-field">
                  <label htmlFor="register-confirm-password">Nhập lại mật khẩu</label>
                  <div className="register-input-wrap">
                    <ShieldCheck size={18} aria-hidden="true" />
                    <input
                      id="register-confirm-password"
                      name="confirmPassword"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      minLength={6}
                      required
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      placeholder="Nhập lại mật khẩu..."
                    />
                    <button
                      type="button"
                      className="register-password-toggle"
                      aria-label={showConfirmPassword ? 'Ẩn mật khẩu nhập lại' : 'Hiện mật khẩu nhập lại'}
                      onClick={() => setShowConfirmPassword((visible) => !visible)}
                    >
                      {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <div className="register-actions">
                  <button className="register-submit" type="submit" disabled={loading}>
                    <span>{loading ? 'Đang tạo tài khoản...' : 'ĐĂNG KÝ NGAY'}</span>
                    {!loading && <ArrowRight size={19} aria-hidden="true" />}
                  </button>
                  <Link className="register-login-link" href="/dang-nhap">
                    <Flower2 size={17} fill="currentColor" aria-hidden="true" />
                    <span>Đã có tài khoản? Đăng nhập</span>
                  </Link>
                </div>
              </form>
            </div>
          </div>

          <footer className="scene-footer register-footer">
            <span><i /> Không gian học tập ấm áp</span>
            <span className="scene-footer-brand">Cửa Sổ Tri Thức</span>
          </footer>
          <Heart className="register-heart" size={17} fill="currentColor" aria-hidden="true" />
        </div>
      </section>
    </main>
  )
}
