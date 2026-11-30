'use client'

import { usePathname } from 'next/navigation'
import MusicPlayer from '@/components/MusicPlayer'
import AdminMusicPlayer from '@/components/admin/AdminMusicPlayer'

export default function PlayerRenderer() {
  const pathname = usePathname()
  const isAdminPage = pathname.startsWith('/admin')

  if (pathname === '/lab/dual-sidebar' || /^\/curated-playlists\/[^/]+\/experimental-vinyl\/?$/.test(pathname)) return null

  return isAdminPage ? <AdminMusicPlayer /> : <MusicPlayer />
}