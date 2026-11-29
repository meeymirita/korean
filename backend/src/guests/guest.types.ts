/** Поля гостевого доступа, которые показываются владельцу. */
export interface GuestRow {
  id: string
  label: string
  created: number
  expires: number
  /** id открытых страниц; пустой список: открыто всё */
  pages: string[]
}
