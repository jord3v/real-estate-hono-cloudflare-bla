# Painel Imobiliário — Hono + Cloudflare

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/jord3v/real-estate-hono-cloudflare)

Painel administrativo open source para corretores e imobiliárias, construído com Vue 3, Hono e Cloudflare (Workers, D1 e R2). Esta é a base deployável do projeto: configuração inicial em etapas, login real, usuários e permissões e configurações da imobiliária e do site público. Os módulos de imóveis, clientes, leads, agenda e o site público completo entram nas próximas partes.

## Deploy com um clique

Você só precisa de uma conta na [Cloudflare](https://dash.cloudflare.com/sign-up) e uma conta no [GitHub](https://github.com/signup). Nenhum segredo precisa ser preenchido.

1. Clique no botão **Deploy to Cloudflare** no topo deste README.
2. Entre na sua conta Cloudflare e autorize o acesso ao GitHub quando for pedido.
3. Confira os nomes sugeridos (repositório, Worker, banco D1 e bucket R2) e avance com **Next** até o deploy começar.
4. A Cloudflare clona este repositório para a sua conta GitHub, provisiona o banco D1 e o bucket R2, aplica as migrations, publica o Worker e configura o Workers Builds: cada push na branch principal do seu repositório faz um novo deploy automaticamente.
5. Abra o endereço `*.workers.dev` gerado. Como ainda não existe nenhum usuário, o sistema abre direto na **configuração inicial**: crie o administrador, informe os dados da imobiliária ou do corretor, o endereço e a aparência básica do site. Ao concluir, você já entra logado no painel.

Depois que o primeiro usuário existe, a página de configuração inicial fecha e o acesso passa a ser pelo login.

## O que já funciona

- **Configuração inicial em etapas** quando não existe usuário: administrador, dados da imobiliária ou corretor, endereço com busca de CEP, tema e cor do site público e revisão.
- **Login real** com senha protegida por PBKDF2, sessão opaca revogável, limite de tentativas e usuário inativo sem acesso.
- **Recuperação de senha** com token de uso único e validade de 1 hora (envio por e-mail opcional, veja abaixo).
- **Usuários e permissões**: administrador, corretor e assistente, com busca, formulário em etapas, status ativo/inativo e proteções contra excluir a si mesmo ou ficar sem administrador ativo.
- **Configurações**: dados da imobiliária ou corretor e aparência do site público (seis temas, cor principal, textos da capa e componentes), em formulários padronizados em etapas.
- **Site público básico** em `/site`, com nome, contato e WhatsApp vindos das configurações.

## Arquitetura

Um único Worker na raiz do repositório serve o front e a API na mesma origem, o que mantém o deploy pelo botão simples:

- **Front:** Vue 3 + TypeScript + Vite + Pinia + Router, com Tailwind CSS.
- **API:** Hono + TypeScript, endpoints em inglês e interface em português.
- **Banco:** Cloudflare D1 com Drizzle ORM; migrations em `migrations/`.
- **Arquivos:** bucket R2 já declarado para as fotos dos imóveis das próximas partes.
- **Autenticação:** sessão opaca com hash no D1 e cookie HttpOnly — sem segredo de JWT para configurar.

```text
src/
  client/    interface Vue (painel, login, setup e site público)
  server/    API Hono, autenticação e schema do banco
  shared/    tipos compartilhados entre front e API
migrations/  migrations do D1
tests/       testes da API no runtime da Cloudflare
```

## Desenvolvimento local

Pré-requisitos: Node.js 20 ou mais recente.

```bash
npm install
npm run dev
```

O comando compila o front, aplica as migrations no D1 local e sobe o Worker com o Wrangler. Abra o endereço mostrado no terminal: sem usuários no banco local, você cai na configuração inicial.

Outros comandos:

```bash
npm test              # testes automatizados da API
npm run typecheck     # checagem de tipos do front e da API
npm run build         # build do front
npm run deploy        # migrations remotas + deploy manual (fora do botão)
```

## Variáveis opcionais

Nenhuma variável é obrigatória. Para a recuperação de senha enviar e-mail de verdade, configure no Worker (Settings → Variables and Secrets) ou em `.dev.vars` local:

| Variável | Descrição |
| --- | --- |
| `RESEND_API_KEY` | Chave da API do [Resend](https://resend.com) |
| `RESEND_FROM` | Remetente verificado, ex.: `Painel <no-reply@seudominio.com.br>` |

Sem essas variáveis, a página “Esqueci minha senha” continua respondendo de forma genérica, mas nenhum e-mail é enviado.

## Roadmap

- Imóveis com fotos no R2, clientes, leads com funil e agenda.
- Site público completo com busca, página individual de cada imóvel e favoritos.
- Vínculo do proprietário ao imóvel e compartilhamento pelo WhatsApp.
- Agendamento de visita pelo site público e código visível do imóvel.

## Licença

MIT. Veja o arquivo [LICENSE](LICENSE). A licença pode ser trocada pelo mantenedor do projeto se necessário.
