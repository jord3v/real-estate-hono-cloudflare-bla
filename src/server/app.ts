import { Hono } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { and, count, desc, eq, gt, isNull, ne } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'
import { z } from 'zod'
import { hashPassword, randomToken, sha256Hex, verifyPassword } from './auth'
import { loginAttempts, passwordResetTokens, sessions, settings, siteAppearance, users } from './schema'
import {
  appearanceSchema,
  emailSchema,
  fieldErrors,
  loginSchema,
  passwordSchema,
  settingsSchema,
  setupSchema,
  userSchema
} from './validation'
import {
  DEFAULT_APPEARANCE,
  EMPTY_SETTINGS,
  type AgencySettings,
  type PublicUser,
  type SiteAppearance,
  type ThemeValue,
  type UserRole,
  type UserStatus
} from '../shared/types'

export interface Env {
  DB: D1Database
  BUCKET: R2Bucket
  ASSETS: Fetcher
  APP_NAME?: string
  RESEND_API_KEY?: string
  RESEND_FROM?: string
}

type Db = ReturnType<typeof drizzle>
type UserRow = typeof users.$inferSelect

const SESSION_COOKIE = 'session'
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000
const RESET_TTL_MS = 60 * 60 * 1000
const LOGIN_WINDOW_MS = 15 * 60 * 1000
const LOGIN_MAX_FAILURES = 5

function publicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role as UserRole,
    status: row.status as UserStatus,
    phone: row.phone,
    whatsapp: row.whatsapp,
    creci: row.creci,
    notes: row.notes,
    lastLoginAt: row.lastLoginAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  }
}

function settingsFromRow(row: typeof settings.$inferSelect | undefined): AgencySettings {
  if (!row) return { ...EMPTY_SETTINGS }
  const { id: _id, updatedAt: _updatedAt, ...rest } = row
  return rest
}

function appearanceFromRow(row: typeof siteAppearance.$inferSelect | undefined): SiteAppearance {
  if (!row) return { ...DEFAULT_APPEARANCE }
  return {
    theme: row.theme as ThemeValue,
    primaryColor: row.primaryColor,
    heroTitle: row.heroTitle,
    heroSubtitle: row.heroSubtitle,
    showSearch: row.showSearch === 1,
    showHighlights: row.showHighlights === 1,
    showNeighborhoods: row.showNeighborhoods === 1,
    showWhatsapp: row.showWhatsapp === 1,
    showAdvertise: row.showAdvertise === 1
  }
}

async function readJson(c: { req: { json: () => Promise<unknown> } }): Promise<unknown> {
  try {
    return await c.req.json()
  } catch {
    return null
  }
}

export function createApp() {
  const app = new Hono<{ Bindings: Env; Variables: { user: UserRow } }>()

  const db = (env: Env): Db => drizzle(env.DB)

  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'no-store')
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
      const origin = c.req.header('Origin')
      if (origin) {
        try {
          if (new URL(origin).host !== new URL(c.req.url).host) {
            return c.json({ error: 'Origem não permitida.' }, 403)
          }
        } catch {
          return c.json({ error: 'Origem não permitida.' }, 403)
        }
      }
    }
    await next()
  })

  async function userCount(database: Db): Promise<number> {
    const rows = await database.select({ value: count() }).from(users)
    return rows[0]?.value ?? 0
  }

  async function currentUser(c: { env: Env; req: { raw: Request } }): Promise<UserRow | null> {
    const token = getCookie(c as never, SESSION_COOKIE)
    if (!token) return null
    const tokenHash = await sha256Hex(token)
    const database = db(c.env)
    const rows = await database
      .select({ user: users, expiresAt: sessions.expiresAt })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(eq(sessions.id, tokenHash))
      .limit(1)
    const row = rows[0]
    if (!row || row.expiresAt <= Date.now() || row.user.status !== 'ativo') return null
    return row.user
  }

  async function startSession(c: never, database: Db, userId: string): Promise<void> {
    const token = randomToken()
    const now = Date.now()
    await database.insert(sessions).values({
      id: await sha256Hex(token),
      userId,
      expiresAt: now + SESSION_TTL_MS,
      createdAt: now
    })
    const url = new URL((c as { req: { url: string } }).req.url)
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true,
      secure: url.protocol === 'https:',
      sameSite: 'Lax',
      path: '/',
      maxAge: SESSION_TTL_MS / 1000
    })
  }

  async function requireUser(c: never, next: () => Promise<void>) {
    const user = await currentUser(c as { env: Env; req: { raw: Request } })
    if (!user) return (c as { json: (body: unknown, status: number) => Response }).json({ error: 'Faça login para continuar.' }, 401)
    ;(c as { set: (key: string, value: unknown) => void }).set('user', user)
    await next()
  }

  async function requireAdmin(c: never, next: () => Promise<void>) {
    const user = (c as { get: (key: string) => UserRow }).get('user')
    if (user.role !== 'administrador') {
      return (c as { json: (body: unknown, status: number) => Response }).json(
        { error: 'Você não tem permissão para acessar esta área.' },
        403
      )
    }
    await next()
  }

  app.get('/api/health', (c) => c.json({ ok: true }))

  app.get('/api/bootstrap', async (c) => {
    const database = db(c.env)
    const [total, user, settingsRows] = await Promise.all([
      userCount(database),
      currentUser(c),
      database.select().from(settings).where(eq(settings.id, 1)).limit(1)
    ])
    return c.json({
      setupRequired: total === 0,
      user: user ? publicUser(user) : null,
      agencyName: settingsRows[0]?.agencyName ?? ''
    })
  })

  app.post('/api/setup', async (c) => {
    const parsed = setupSchema.safeParse(await readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
    }
    const database = db(c.env)
    if ((await userCount(database)) > 0) {
      return c.json({ error: 'O sistema já foi configurado. Faça login para continuar.' }, 409)
    }
    const now = Date.now()
    const adminId = crypto.randomUUID()
    const passwordHash = await hashPassword(parsed.data.admin.password)
    // Conditional insert: only the first concurrent setup creates the admin.
    const inserted = await c.env.DB.prepare(
      `INSERT INTO users (id, name, email, password_hash, role, status, created_at, updated_at)
       SELECT ?1, ?2, ?3, ?4, 'administrador', 'ativo', ?5, ?5
       WHERE NOT EXISTS (SELECT 1 FROM users)`
    )
      .bind(adminId, parsed.data.admin.name, parsed.data.admin.email, passwordHash, now)
      .run()
    if (!inserted.meta.changes) {
      return c.json({ error: 'O sistema já foi configurado. Faça login para continuar.' }, 409)
    }
    const s = parsed.data.settings
    const a = parsed.data.appearance
    await database.batch([
      database
        .insert(settings)
        .values({ id: 1, ...s, updatedAt: now })
        .onConflictDoUpdate({ target: settings.id, set: { ...s, updatedAt: now } }),
      database
        .insert(siteAppearance)
        .values({
          id: 1,
          theme: a.theme,
          primaryColor: a.primaryColor,
          heroTitle: a.heroTitle,
          heroSubtitle: a.heroSubtitle,
          showSearch: a.showSearch ? 1 : 0,
          showHighlights: a.showHighlights ? 1 : 0,
          showNeighborhoods: a.showNeighborhoods ? 1 : 0,
          showWhatsapp: a.showWhatsapp ? 1 : 0,
          showAdvertise: a.showAdvertise ? 1 : 0,
          updatedAt: now
        })
        .onConflictDoUpdate({
          target: siteAppearance.id,
          set: {
            theme: a.theme,
            primaryColor: a.primaryColor,
            heroTitle: a.heroTitle,
            heroSubtitle: a.heroSubtitle,
            showSearch: a.showSearch ? 1 : 0,
            showHighlights: a.showHighlights ? 1 : 0,
            showNeighborhoods: a.showNeighborhoods ? 1 : 0,
            showWhatsapp: a.showWhatsapp ? 1 : 0,
            showAdvertise: a.showAdvertise ? 1 : 0,
            updatedAt: now
          }
        })
    ])
    await startSession(c as never, database, adminId)
    const rows = await database.select().from(users).where(eq(users.id, adminId)).limit(1)
    return c.json({ user: publicUser(rows[0]), agencyName: s.agencyName }, 201)
  })

  app.post('/api/auth/login', async (c) => {
    const parsed = loginSchema.safeParse(await readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
    }
    const database = db(c.env)
    if ((await userCount(database)) === 0) {
      return c.json({ error: 'Configure o sistema para criar o primeiro usuário.', setupRequired: true }, 409)
    }
    const { email, password } = parsed.data
    const since = Date.now() - LOGIN_WINDOW_MS
    const failures = await database
      .select({ value: count() })
      .from(loginAttempts)
      .where(and(eq(loginAttempts.email, email), eq(loginAttempts.success, 0), gt(loginAttempts.createdAt, since)))
    if ((failures[0]?.value ?? 0) >= LOGIN_MAX_FAILURES) {
      return c.json({ error: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' }, 429)
    }
    const rows = await database.select().from(users).where(eq(users.email, email)).limit(1)
    const user = rows[0]
    const valid = user && user.status === 'ativo' ? await verifyPassword(password, user.passwordHash) : false
    await database.insert(loginAttempts).values({
      id: crypto.randomUUID(),
      email,
      ipAddress: c.req.header('CF-Connecting-IP') ?? null,
      success: valid ? 1 : 0,
      createdAt: Date.now()
    })
    if (!valid || !user) {
      return c.json({ error: 'E-mail ou senha inválidos.' }, 401)
    }
    await database.update(users).set({ lastLoginAt: Date.now() }).where(eq(users.id, user.id))
    await startSession(c as never, database, user.id)
    return c.json({ user: publicUser(user) })
  })

  app.post('/api/auth/logout', async (c) => {
    const token = getCookie(c, SESSION_COOKIE)
    if (token) {
      await db(c.env).delete(sessions).where(eq(sessions.id, await sha256Hex(token)))
    }
    deleteCookie(c, SESSION_COOKIE, { path: '/' })
    return c.json({ ok: true })
  })

  app.get('/api/auth/me', requireUser as never, (c) => c.json({ user: publicUser(c.get('user')) }))

  app.post('/api/auth/forgot-password', async (c) => {
    const parsed = z.object({ email: emailSchema }).safeParse(await readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
    }
    const generic = {
      message: 'Se este e-mail estiver cadastrado, você receberá as instruções para redefinir a senha.'
    }
    const database = db(c.env)
    const rows = await database.select().from(users).where(eq(users.email, parsed.data.email)).limit(1)
    const user = rows[0]
    if (!user || user.status !== 'ativo') return c.json(generic)
    const token = randomToken()
    const now = Date.now()
    await database.insert(passwordResetTokens).values({
      tokenHash: await sha256Hex(token),
      userId: user.id,
      expiresAt: now + RESET_TTL_MS,
      usedAt: null,
      createdAt: now
    })
    if (c.env.RESEND_API_KEY && c.env.RESEND_FROM) {
      const link = `${new URL(c.req.url).origin}/redefinir-senha?token=${encodeURIComponent(token)}`
      try {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${c.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            from: c.env.RESEND_FROM,
            to: [user.email],
            subject: 'Redefinição de senha',
            text: `Olá, ${user.name}.\n\nUse o link abaixo para redefinir sua senha. Ele vale por 1 hora e só pode ser usado uma vez.\n\n${link}\n\nSe você não pediu a redefinição, ignore este e-mail.`
          })
        })
      } catch {
        // Generic response either way; the token simply expires unused.
      }
    }
    return c.json(generic)
  })

  app.post('/api/auth/reset-password', async (c) => {
    const parsed = z
      .object({
        token: z.string().min(1, 'Link inválido ou expirado.'),
        password: passwordSchema,
        passwordConfirmation: z.string()
      })
      .refine((data) => data.password === data.passwordConfirmation, {
        message: 'As senhas não conferem.',
        path: ['passwordConfirmation']
      })
      .safeParse(await readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
    }
    const database = db(c.env)
    const tokenHash = await sha256Hex(parsed.data.token)
    const rows = await database
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, Date.now())
        )
      )
      .limit(1)
    const reset = rows[0]
    if (!reset) {
      return c.json({ error: 'Link inválido ou expirado. Peça uma nova redefinição.' }, 400)
    }
    const now = Date.now()
    await database.batch([
      database
        .update(users)
        .set({ passwordHash: await hashPassword(parsed.data.password), updatedAt: now })
        .where(eq(users.id, reset.userId)),
      database.update(passwordResetTokens).set({ usedAt: now }).where(eq(passwordResetTokens.tokenHash, tokenHash)),
      database.delete(sessions).where(eq(sessions.userId, reset.userId))
    ])
    return c.json({ message: 'Senha redefinida. Faça login com a nova senha.' })
  })

  app.get('/api/cep/:cep', async (c) => {
    const cep = c.req.param('cep').replace(/\D/g, '')
    if (cep.length !== 8) {
      return c.json({ error: 'Informe um CEP válido.', fields: { zipCode: 'Informe um CEP válido.' } }, 422)
    }
    try {
      const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`)
      if (!response.ok) throw new Error('viacep')
      const data = (await response.json()) as Record<string, string>
      if (data.erro) {
        return c.json({ error: 'CEP não encontrado.', fields: { zipCode: 'CEP não encontrado.' } }, 404)
      }
      return c.json({
        zipCode: data.cep ?? '',
        street: data.logradouro ?? '',
        complement: data.complemento ?? '',
        district: data.bairro ?? '',
        city: data.localidade ?? '',
        state: data.uf ?? ''
      })
    } catch {
      return c.json({ error: 'Não foi possível buscar o CEP agora. Preencha o endereço manualmente.' }, 502)
    }
  })

  app.get('/api/public/site', async (c) => {
    const database = db(c.env)
    const [settingsRows, appearanceRows] = await Promise.all([
      database.select().from(settings).where(eq(settings.id, 1)).limit(1),
      database.select().from(siteAppearance).where(eq(siteAppearance.id, 1)).limit(1)
    ])
    return c.json({
      settings: settingsFromRow(settingsRows[0]),
      appearance: appearanceFromRow(appearanceRows[0])
    })
  })

  app.get('/api/dashboard', requireUser as never, async (c) => {
    const database = db(c.env)
    const [totalUsers, activeUsers, settingsRows] = await Promise.all([
      userCount(database),
      database.select({ value: count() }).from(users).where(eq(users.status, 'ativo')),
      database.select().from(settings).where(eq(settings.id, 1)).limit(1)
    ])
    const current = settingsFromRow(settingsRows[0])
    return c.json({
      agencyName: current.agencyName,
      totalUsers,
      activeUsers: activeUsers[0]?.value ?? 0,
      settingsComplete: Boolean(current.agencyName && (current.whatsapp || current.phone || current.email))
    })
  })

  app.get('/api/users', requireUser as never, requireAdmin as never, async (c) => {
    const rows = await db(c.env).select().from(users).orderBy(desc(users.createdAt))
    return c.json({ users: rows.map(publicUser) })
  })

  app.post('/api/users', requireUser as never, requireAdmin as never, async (c) => {
    const parsed = userSchema.safeParse(await readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
    }
    if (!parsed.data.password) {
      return c.json(
        { error: 'Confira os campos destacados.', fields: { password: 'Informe a senha do usuário.' } },
        422
      )
    }
    const database = db(c.env)
    const existing = await database.select().from(users).where(eq(users.email, parsed.data.email)).limit(1)
    if (existing[0]) {
      return c.json(
        { error: 'Confira os campos destacados.', fields: { email: 'Já existe um usuário com este e-mail.' } },
        409
      )
    }
    const now = Date.now()
    const row: UserRow = {
      id: crypto.randomUUID(),
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash: await hashPassword(parsed.data.password),
      role: parsed.data.role,
      status: parsed.data.status,
      phone: parsed.data.phone || null,
      whatsapp: parsed.data.whatsapp || null,
      creci: parsed.data.creci || null,
      notes: parsed.data.notes || null,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now
    }
    await database.insert(users).values(row)
    return c.json({ user: publicUser(row) }, 201)
  })

  async function activeAdminsExcluding(database: Db, userId: string): Promise<number> {
    const rows = await database
      .select({ value: count() })
      .from(users)
      .where(and(eq(users.role, 'administrador'), eq(users.status, 'ativo'), ne(users.id, userId)))
    return rows[0]?.value ?? 0
  }

  app.put('/api/users/:id', requireUser as never, requireAdmin as never, async (c) => {
    const parsed = userSchema.safeParse(await readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
    }
    const database = db(c.env)
    const id = c.req.param('id')
    const rows = await database.select().from(users).where(eq(users.id, id)).limit(1)
    const target = rows[0]
    if (!target) return c.json({ error: 'Usuário não encontrado.' }, 404)
    const duplicate = await database
      .select()
      .from(users)
      .where(and(eq(users.email, parsed.data.email), ne(users.id, id)))
      .limit(1)
    if (duplicate[0]) {
      return c.json(
        { error: 'Confira os campos destacados.', fields: { email: 'Já existe um usuário com este e-mail.' } },
        409
      )
    }
    const losesAdmin =
      target.role === 'administrador' &&
      target.status === 'ativo' &&
      (parsed.data.role !== 'administrador' || parsed.data.status !== 'ativo')
    if (losesAdmin && (await activeAdminsExcluding(database, id)) === 0) {
      return c.json({ error: 'O painel precisa de pelo menos um administrador ativo.' }, 409)
    }
    const now = Date.now()
    const updates: Partial<UserRow> = {
      name: parsed.data.name,
      email: parsed.data.email,
      role: parsed.data.role,
      status: parsed.data.status,
      phone: parsed.data.phone || null,
      whatsapp: parsed.data.whatsapp || null,
      creci: parsed.data.creci || null,
      notes: parsed.data.notes || null,
      updatedAt: now
    }
    if (parsed.data.password) updates.passwordHash = await hashPassword(parsed.data.password)
    await database.update(users).set(updates).where(eq(users.id, id))
    if (parsed.data.status !== 'ativo' || parsed.data.password) {
      await database.delete(sessions).where(eq(sessions.userId, id))
    }
    const updated = await database.select().from(users).where(eq(users.id, id)).limit(1)
    return c.json({ user: publicUser(updated[0]) })
  })

  app.delete('/api/users/:id', requireUser as never, requireAdmin as never, async (c) => {
    const database = db(c.env)
    const id = c.req.param('id')
    if (id === c.get('user').id) {
      return c.json({ error: 'Você não pode excluir o próprio usuário.' }, 409)
    }
    const rows = await database.select().from(users).where(eq(users.id, id)).limit(1)
    const target = rows[0]
    if (!target) return c.json({ error: 'Usuário não encontrado.' }, 404)
    if (
      target.role === 'administrador' &&
      target.status === 'ativo' &&
      (await activeAdminsExcluding(database, id)) === 0
    ) {
      return c.json({ error: 'O painel precisa de pelo menos um administrador ativo.' }, 409)
    }
    await database.delete(users).where(eq(users.id, id))
    return c.json({ ok: true })
  })

  app.get('/api/settings', requireUser as never, requireAdmin as never, async (c) => {
    const database = db(c.env)
    const [settingsRows, appearanceRows] = await Promise.all([
      database.select().from(settings).where(eq(settings.id, 1)).limit(1),
      database.select().from(siteAppearance).where(eq(siteAppearance.id, 1)).limit(1)
    ])
    return c.json({
      settings: settingsFromRow(settingsRows[0]),
      appearance: appearanceFromRow(appearanceRows[0])
    })
  })

  app.put('/api/settings', requireUser as never, requireAdmin as never, async (c) => {
    const parsed = settingsSchema.safeParse(await readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
    }
    const now = Date.now()
    await db(c.env)
      .insert(settings)
      .values({ id: 1, ...parsed.data, updatedAt: now })
      .onConflictDoUpdate({ target: settings.id, set: { ...parsed.data, updatedAt: now } })
    return c.json({ settings: parsed.data })
  })

  app.put('/api/site-appearance', requireUser as never, requireAdmin as never, async (c) => {
    const parsed = appearanceSchema.safeParse(await readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
    }
    const a = parsed.data
    const values = {
      theme: a.theme,
      primaryColor: a.primaryColor,
      heroTitle: a.heroTitle,
      heroSubtitle: a.heroSubtitle,
      showSearch: a.showSearch ? 1 : 0,
      showHighlights: a.showHighlights ? 1 : 0,
      showNeighborhoods: a.showNeighborhoods ? 1 : 0,
      showWhatsapp: a.showWhatsapp ? 1 : 0,
      showAdvertise: a.showAdvertise ? 1 : 0,
      updatedAt: Date.now()
    }
    await db(c.env)
      .insert(siteAppearance)
      .values({ id: 1, ...values })
      .onConflictDoUpdate({ target: siteAppearance.id, set: values })
    return c.json({ appearance: a })
  })

  app.notFound((c) => c.json({ error: 'Rota não encontrada.' }, 404))
  app.onError((error, c) => {
    console.error(error)
    return c.json({ error: 'Erro interno. Tente novamente.' }, 500)
  })

  return app
}

export const app = createApp()
