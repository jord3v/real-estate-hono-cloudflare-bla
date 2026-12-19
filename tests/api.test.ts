import { env } from 'cloudflare:workers'
import { describe, expect, it, vi } from 'vitest'
import { app, type Env } from '../src/server/app'
import { sha256Hex } from '../src/server/auth'

const testEnv = env as unknown as Env
const ctx = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined
} as unknown as ExecutionContext

interface Result {
  status: number
  body: Record<string, any>
  cookie: string
}

async function request(
  path: string,
  options: { method?: string; body?: unknown; cookie?: string } = {}
): Promise<Result> {
  const response = await app.fetch(
    new Request(`http://localhost${path}`, {
      method: options.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options.cookie ? { Cookie: options.cookie } : {})
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body)
    }),
    testEnv,
    ctx
  )
  const setCookie = response.headers.get('set-cookie') ?? ''
  return {
    status: response.status,
    body: (await response.json().catch(() => ({}))) as Record<string, any>,
    cookie: setCookie.split(';')[0]
  }
}

const setupPayload = {
  admin: {
    name: 'Admin Teste',
    email: 'admin@example.com',
    password: 'senha-segura-1',
    passwordConfirmation: 'senha-segura-1'
  },
  settings: {
    agencyName: 'Imobiliária Teste',
    creci: '12345-F',
    document: '',
    whatsapp: '(11) 99999-9999',
    phone: '',
    email: 'contato@example.com',
    website: '',
    zipCode: '',
    street: '',
    number: '',
    complement: '',
    district: '',
    city: '',
    state: ''
  },
  appearance: {
    theme: 'portal-moderno',
    primaryColor: '#1d4ed8',
    heroTitle: 'Encontre seu imóvel',
    heroSubtitle: '',
    showSearch: true,
    showHighlights: true,
    showNeighborhoods: true,
    showWhatsapp: true,
    showAdvertise: true
  }
}

let adminCookie = ''
let adminId = ''
let brokerId = ''

describe('base do painel imobiliário', () => {
  it('começa exigindo setup e valida os campos', async () => {
    const bootstrap = await request('/api/bootstrap')
    expect(bootstrap.status).toBe(200)
    expect(bootstrap.body.setupRequired).toBe(true)
    expect(bootstrap.body.user).toBeNull()

    const invalid = await request('/api/setup', {
      method: 'POST',
      body: { ...setupPayload, admin: { ...setupPayload.admin, email: 'invalido', passwordConfirmation: 'outra' } }
    })
    expect(invalid.status).toBe(422)
    expect(invalid.body.fields['admin.email']).toBeTruthy()
    expect(invalid.body.fields['admin.passwordConfirmation']).toBeTruthy()
  })

  it('cria o administrador e as configurações no setup, já logado', async () => {
    const setup = await request('/api/setup', { method: 'POST', body: setupPayload })
    expect(setup.status).toBe(201)
    expect(setup.body.user.email).toBe('admin@example.com')
    expect(setup.body.user.role).toBe('administrador')
    expect(setup.cookie).toContain('session=')
    adminCookie = setup.cookie
    adminId = setup.body.user.id

    const bootstrap = await request('/api/bootstrap', { cookie: adminCookie })
    expect(bootstrap.body.setupRequired).toBe(false)
    expect(bootstrap.body.user.email).toBe('admin@example.com')
    expect(bootstrap.body.agencyName).toBe('Imobiliária Teste')

    const again = await request('/api/setup', { method: 'POST', body: setupPayload })
    expect(again.status).toBe(409)
  })

  it('recusa senha errada, aceita a certa e revoga a sessão no logout', async () => {
    await request('/api/auth/logout', { method: 'POST', body: {}, cookie: adminCookie })
    const revoked = await request('/api/auth/me', { cookie: adminCookie })
    expect(revoked.status).toBe(401)

    const wrong = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@example.com', password: 'senha-errada' }
    })
    expect(wrong.status).toBe(401)
    expect(wrong.body.error).toBe('E-mail ou senha inválidos.')

    const unknown = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'ninguem@example.com', password: 'qualquer-senha' }
    })
    expect(unknown.status).toBe(401)
    expect(unknown.body.error).toBe('E-mail ou senha inválidos.')

    const login = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@example.com', password: 'senha-segura-1' }
    })
    expect(login.status).toBe(200)
    adminCookie = login.cookie
  })

  it('gerencia usuários e bloqueia duplicado, autoexclusão e perda do último admin', async () => {
    const created = await request('/api/users', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        name: 'Corretor Teste',
        email: 'corretor@example.com',
        role: 'corretor',
        status: 'ativo',
        phone: '',
        whatsapp: '',
        creci: '',
        notes: '',
        password: 'senha-corretor-1'
      }
    })
    expect(created.status).toBe(201)
    brokerId = created.body.user.id

    const duplicate = await request('/api/users', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        name: 'Outro',
        email: 'corretor@example.com',
        role: 'assistente',
        status: 'ativo',
        password: 'senha-qualquer-1'
      }
    })
    expect(duplicate.status).toBe(409)
    expect(duplicate.body.fields.email).toBeTruthy()

    const selfDelete = await request(`/api/users/${adminId}`, { method: 'DELETE', cookie: adminCookie })
    expect(selfDelete.status).toBe(409)

    const demote = await request(`/api/users/${adminId}`, {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        name: 'Admin Teste',
        email: 'admin@example.com',
        role: 'corretor',
        status: 'ativo',
        password: ''
      }
    })
    expect(demote.status).toBe(409)
  })

  it('aplica permissões: corretor não acessa usuários nem configurações', async () => {
    const login = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'corretor@example.com', password: 'senha-corretor-1' }
    })
    expect(login.status).toBe(200)
    const brokerCookie = login.cookie

    expect((await request('/api/dashboard', { cookie: brokerCookie })).status).toBe(200)
    expect((await request('/api/users', { cookie: brokerCookie })).status).toBe(403)
    expect((await request('/api/settings', { cookie: brokerCookie })).status).toBe(403)
    expect(
      (
        await request('/api/settings', {
          method: 'PUT',
          cookie: brokerCookie,
          body: setupPayload.settings
        })
      ).status
    ).toBe(403)
  })

  it('usuário inativo não entra', async () => {
    const updated = await request(`/api/users/${brokerId}`, {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        name: 'Corretor Teste',
        email: 'corretor@example.com',
        role: 'corretor',
        status: 'inativo',
        password: ''
      }
    })
    expect(updated.status).toBe(200)

    const login = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'corretor@example.com', password: 'senha-corretor-1' }
    })
    expect(login.status).toBe(401)
  })

  it('salva configurações e aparência e expõe o site público', async () => {
    const settings = await request('/api/settings', {
      method: 'PUT',
      cookie: adminCookie,
      body: { ...setupPayload.settings, agencyName: 'Imobiliária Atualizada' }
    })
    expect(settings.status).toBe(200)

    const appearance = await request('/api/site-appearance', {
      method: 'PUT',
      cookie: adminCookie,
      body: { ...setupPayload.appearance, theme: 'minimalista', primaryColor: '#111827' }
    })
    expect(appearance.status).toBe(200)

    const site = await request('/api/public/site')
    expect(site.status).toBe(200)
    expect(site.body.settings.agencyName).toBe('Imobiliária Atualizada')
    expect(site.body.appearance.theme).toBe('minimalista')
  })

  it('recuperação é genérica e o token redefine a senha uma única vez', async () => {
    const forgot = await request('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'ninguem@example.com' }
    })
    expect(forgot.status).toBe(200)
    expect(forgot.body.message).toContain('Se este e-mail estiver cadastrado')

    const token = 'token-de-teste-para-redefinicao'
    await testEnv.DB.prepare(
      'INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, used_at, created_at) VALUES (?1, ?2, ?3, NULL, ?4)'
    )
      .bind(await sha256Hex(token), adminId, Date.now() + 60_000, Date.now())
      .run()

    const reset = await request('/api/auth/reset-password', {
      method: 'POST',
      body: { token, password: 'nova-senha-segura', passwordConfirmation: 'nova-senha-segura' }
    })
    expect(reset.status).toBe(200)

    const reuse = await request('/api/auth/reset-password', {
      method: 'POST',
      body: { token, password: 'outra-senha-segura', passwordConfirmation: 'outra-senha-segura' }
    })
    expect(reuse.status).toBe(400)

    const login = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@example.com', password: 'nova-senha-segura' }
    })
    expect(login.status).toBe(200)
    adminCookie = login.cookie
  })

  it('valida CEP inválido sem depender da rede', async () => {
    const cep = await request('/api/cep/123')
    expect(cep.status).toBe(422)
    expect(cep.body.fields.zipCode).toBeTruthy()
  })

  it('busca o CEP pelo servidor e mapeia o endereço', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          cep: '05869-170',
          logradouro: 'Rua Alfredo Ometecídio',
          complemento: '',
          bairro: 'Jardim São José',
          localidade: 'São Paulo',
          uf: 'SP'
        })
      )
    )
    try {
      const cep = await request('/api/cep/05869170')
      expect(cep.status).toBe(200)
      expect(cep.body.street).toBe('Rua Alfredo Ometecídio')
      expect(cep.body.city).toBe('São Paulo')
      expect(cep.body.state).toBe('SP')
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
