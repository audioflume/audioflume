import AdminSongForm from '@/components/admin/AdminSongForm'
import { requireAdmin } from '@/lib/admin'

export default async function EditSongPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  const { isAdmin } = await requireAdmin()
  return <AdminSongForm mode="edit" songId={id} isAdmin={isAdmin} />
}
