import { Badge } from '@/components/ui'

export function PublicationStatus({
  published,
  hasChanges = false,
}: {
  published: boolean
  hasChanges?: boolean
}) {
  if (!published) return <Badge tone="wait">Черновик</Badge>
  if (hasChanges) return <Badge tone="info">Опубликовано · есть изменения</Badge>
  return <Badge tone="ok">Опубликовано</Badge>
}
