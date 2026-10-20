import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl

  // 1. Chưa đăng nhập mà cố truy cập /gs/* hoặc /hs/* -> Chuyển về /dang-nhap
  if (!user && (pathname.startsWith('/gs') || pathname.startsWith('/hs'))) {
    const url = request.nextUrl.clone()
    url.pathname = '/dang-nhap'
    return NextResponse.redirect(url)
  }

  // 2. Đã đăng nhập -> Kiểm tra role từ bảng profiles
  if (user && (pathname.startsWith('/gs') || pathname.startsWith('/hs'))) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    const role = profile?.role || 'student'

    // Học sinh gõ /gs/* -> Chuyển về trang học sinh
    if (role === 'student' && pathname.startsWith('/gs')) {
      const url = request.nextUrl.clone()
      url.pathname = '/hs/trang-chu'
      return NextResponse.redirect(url)
    }

    // Gia sư gõ /hs/* -> Chuyển về trang gia sư
    if (role === 'admin' && pathname.startsWith('/hs')) {
      const url = request.nextUrl.clone()
      url.pathname = '/gs/dashboard'
      return NextResponse.redirect(url)
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}