import AdminSongForm from '@/components/admin/AdminSongForm'
import { requireAdmin } from '@/lib/admin'

export default async function NewSongPage() {
  const { isAdmin } = await requireAdmin()
  return <AdminSongForm mode="create" isAdmin={isAdmin} />
}
