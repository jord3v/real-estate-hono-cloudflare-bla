export const THEMES = [
  { value: 'portal-moderno', label: 'Portal moderno' },
  { value: 'editorial', label: 'Editorial' },
  { value: 'bairro', label: 'Bairro' },
  { value: 'alto-padrao', label: 'Alto padrão' },
  { value: 'classico', label: 'Clássico' },
  { value: 'minimalista', label: 'Minimalista' }
] as const

export type ThemeValue = (typeof THEMES)[number]['value']
export type UserRole = 'administrador' | 'corretor' | 'assistente'
export type UserStatus = 'ativo' | 'inativo'

export interface PublicUser {
  id: string
  name: string
  email: string
  role: UserRole
  status: UserStatus
  phone: string | null
  whatsapp: string | null
  creci: string | null
  notes: string | null
  lastLoginAt: number | null
  createdAt: number
  updatedAt: number
}

export interface AgencySettings {
  agencyName: string
  creci: string
  document: string
  whatsapp: string
  phone: string
  email: string
  website: string
  zipCode: string
  street: string
  number: string
  complement: string
  district: string
  city: string
  state: string
}

export interface SiteAppearance {
  theme: ThemeValue
  primaryColor: string
  heroTitle: string
  heroSubtitle: string
  showSearch: boolean
  showHighlights: boolean
  showNeighborhoods: boolean
  showWhatsapp: boolean
  showAdvertise: boolean
}

export const EMPTY_SETTINGS: AgencySettings = {
  agencyName: '',
  creci: '',
  document: '',
  whatsapp: '',
  phone: '',
  email: '',
  website: '',
  zipCode: '',
  street: '',
  number: '',
  complement: '',
  district: '',
  city: '',
  state: ''
}

export const DEFAULT_APPEARANCE: SiteAppearance = {
  theme: 'portal-moderno',
  primaryColor: '#1d4ed8',
  heroTitle: '',
  heroSubtitle: '',
  showSearch: true,
  showHighlights: true,
  showNeighborhoods: true,
  showWhatsapp: true,
  showAdvertise: true
}
