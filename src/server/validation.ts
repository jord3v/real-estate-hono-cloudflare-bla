import { z } from 'zod'
import { THEMES } from '../shared/types'

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use no máximo ${max} caracteres.`)
    .optional()
    .default('')

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(160, 'Use no máximo 160 caracteres.')
  .email('Informe um e-mail válido.')

export const passwordSchema = z
  .string()
  .min(8, 'A senha deve ter pelo menos 8 caracteres.')
  .max(128, 'Use no máximo 128 caracteres.')

export const settingsSchema = z.object({
  agencyName: z.string().trim().min(2, 'Informe o nome da imobiliária ou do corretor.').max(160, 'Use no máximo 160 caracteres.'),
  creci: optionalText(40),
  document: optionalText(18),
  whatsapp: optionalText(20),
  phone: optionalText(20),
  email: z.union([z.literal(''), emailSchema]).optional().default(''),
  website: optionalText(200),
  zipCode: optionalText(9),
  street: optionalText(200),
  number: optionalText(20),
  complement: optionalText(100),
  district: optionalText(120),
  city: optionalText(120),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .max(2, 'Use a sigla com 2 letras.')
    .optional()
    .default('')
})

export const appearanceSchema = z.object({
  theme: z.enum(THEMES.map((theme) => theme.value) as [string, ...string[]], {
    message: 'Escolha um tema.'
  }),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Escolha uma cor válida.'),
  heroTitle: optionalText(120),
  heroSubtitle: optionalText(220),
  showSearch: z.boolean(),
  showHighlights: z.boolean(),
  showNeighborhoods: z.boolean(),
  showWhatsapp: z.boolean(),
  showAdvertise: z.boolean()
})

export const setupSchema = z
  .object({
    admin: z.object({
      name: z.string().trim().min(2, 'Informe seu nome.').max(120, 'Use no máximo 120 caracteres.'),
      email: emailSchema,
      password: passwordSchema,
      passwordConfirmation: z.string()
    }),
    settings: settingsSchema,
    appearance: appearanceSchema
  })
  .refine((data) => data.admin.password === data.admin.passwordConfirmation, {
    message: 'As senhas não conferem.',
    path: ['admin', 'passwordConfirmation']
  })

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Informe a senha.').max(128, 'Use no máximo 128 caracteres.')
})

export const userSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome.').max(120, 'Use no máximo 120 caracteres.'),
  email: emailSchema,
  role: z.enum(['administrador', 'corretor', 'assistente'], { message: 'Escolha o papel.' }),
  status: z.enum(['ativo', 'inativo'], { message: 'Escolha o status.' }),
  phone: optionalText(20),
  whatsapp: optionalText(20),
  creci: optionalText(40),
  notes: optionalText(500),
  password: z.union([z.literal(''), passwordSchema]).optional().default('')
})

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'form'
    if (!fields[key]) fields[key] = issue.message
  }
  return fields
}
