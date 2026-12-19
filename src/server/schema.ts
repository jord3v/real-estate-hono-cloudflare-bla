import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    role: text('role').notNull(),
    status: text('status').notNull().default('ativo'),
    phone: text('phone'),
    whatsapp: text('whatsapp'),
    creci: text('creci'),
    notes: text('notes'),
    lastLoginAt: integer('last_login_at'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull()
  },
  (table) => [index('users_email_idx').on(table.email)]
)

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: integer('expires_at').notNull(),
    createdAt: integer('created_at').notNull()
  },
  (table) => [index('sessions_user_idx').on(table.userId), index('sessions_expires_idx').on(table.expiresAt)]
)

export const passwordResetTokens = sqliteTable(
  'password_reset_tokens',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: integer('expires_at').notNull(),
    usedAt: integer('used_at'),
    createdAt: integer('created_at').notNull()
  },
  (table) => [index('password_reset_user_idx').on(table.userId)]
)

export const loginAttempts = sqliteTable(
  'login_attempts',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull(),
    ipAddress: text('ip_address'),
    success: integer('success').notNull().default(0),
    createdAt: integer('created_at').notNull()
  },
  (table) => [index('login_attempts_email_created_idx').on(table.email, table.createdAt)]
)

export const settings = sqliteTable('settings', {
  id: integer('id').primaryKey(),
  agencyName: text('agency_name').notNull().default(''),
  creci: text('creci').notNull().default(''),
  document: text('document').notNull().default(''),
  whatsapp: text('whatsapp').notNull().default(''),
  phone: text('phone').notNull().default(''),
  email: text('email').notNull().default(''),
  website: text('website').notNull().default(''),
  zipCode: text('zip_code').notNull().default(''),
  street: text('street').notNull().default(''),
  number: text('number').notNull().default(''),
  complement: text('complement').notNull().default(''),
  district: text('district').notNull().default(''),
  city: text('city').notNull().default(''),
  state: text('state').notNull().default(''),
  updatedAt: integer('updated_at').notNull()
})

export const siteAppearance = sqliteTable('site_appearance', {
  id: integer('id').primaryKey(),
  theme: text('theme').notNull().default('portal-moderno'),
  primaryColor: text('primary_color').notNull().default('#1d4ed8'),
  heroTitle: text('hero_title').notNull().default(''),
  heroSubtitle: text('hero_subtitle').notNull().default(''),
  showSearch: integer('show_search').notNull().default(1),
  showHighlights: integer('show_highlights').notNull().default(1),
  showNeighborhoods: integer('show_neighborhoods').notNull().default(1),
  showWhatsapp: integer('show_whatsapp').notNull().default(1),
  showAdvertise: integer('show_advertise').notNull().default(1),
  updatedAt: integer('updated_at').notNull()
})
