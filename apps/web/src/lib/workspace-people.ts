export type WorkspacePerson = {
  id: string
  email: string
  name: string
}

export function personLabel(person: Pick<WorkspacePerson, 'name' | 'email'>): string {
  return person.name?.trim() || person.email
}
