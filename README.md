<div align="center">

<img src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/6.png" alt="Charizard" height="170">
<img src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/3.png" alt="Venusaur" height="170">
<img src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/9.png" alt="Blastoise" height="170">

# Cadastro Pokémon

**Monte seu baralho de até 12 Pokémon, com dados reais da PokéAPI e histórico salvo em banco de dados.**

[Ver o site no ar](https://cadastro-pokemon.vercel.app) · [API](#-api) · [Como rodar](#-como-rodar-localmente) · [Uso de IA](#-uso-de-inteligência-artificial) · [Créditos](#-créditos)

![Node.js](https://img.shields.io/badge/Node.js-backend-339933?logo=node.js&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169E1?logo=postgresql&logoColor=white)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-responsivo-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?logo=vercel&logoColor=white)

</div>

---

## 📖 Sobre o projeto

Projeto desenvolvido como **prova do 3º bimestre da ETEC Darcy Pereira de Moraes**. É um site simples para cadastrar Pokémon em um "baralho": você digita o nome, o site consulta a [PokéAPI](https://pokeapi.co/) e preenche sozinho a imagem, o tipo e o poder. Depois é só informar o treinador e salvar.

Os cadastros ficam guardados em um banco PostgreSQL (Neon), então continuam lá quando você fecha a página.

## 🖼️ Imagens

| Desktop | Celular |
| :---: | :---: |
| ![Tela no desktop](docs/screenshot-desktop.png) | ![Tela no celular](docs/screenshot-mobile.png) |

> 💡 Adicione seus prints na pasta `docs/` com esses nomes para as imagens aparecerem aqui.

## ✨ Funcionalidades

- 🔍 **Busca automática:** ao digitar o nome (mínimo de 3 letras), o site consulta a PokéAPI e mostra a imagem, o tipo e o poder do Pokémon.
- 📝 **Cadastro com validação:** nome com no mínimo 3 caracteres, poder inteiro maior ou igual a 100 e nomes sem repetição.
- 🃏 **Baralho de até 12 Pokémon**, ordenado do maior para o menor poder.
- 👑 **Pokémon campeão:** o de maior poder ganha uma coroa e um destaque dourado.
- 🎨 **Cards coloridos por tipo** (fogo, água, planta, elétrico, etc.).
- 🗑️ **Remoção** de Pokémon direto no card.
- 💾 **Dados persistentes** em PostgreSQL: recarregar a página não perde o baralho.
- 📱 **Layout responsivo** para celulares, tablets e desktop.
- 🔒 **Segurança:** validação também no servidor, consultas SQL parametrizadas, proteção contra injeção de HTML e [limite de requisições por IP](#-rate-limit) na API.

## 🛠️ Tecnologias

| Camada | Tecnologia |
| --- | --- |
| Front-end | HTML5, CSS3 (Grid, Flexbox e media queries) e JavaScript puro |
| Back-end | Node.js (servidor `http` nativo, sem framework) |
| Banco de dados | PostgreSQL no [Neon](https://neon.tech/), acessado via HTTP com `fetch` (sem driver e sem ORM) |
| Dados externos | [PokéAPI](https://pokeapi.co/) |
| Testes | `node:test` e [PGlite](https://pglite.dev/) (banco em memória) |
| Hospedagem | [Vercel](https://vercel.com/) (função serverless em `api/index.js`) |

## 📁 Estrutura

```
Cadastro-Pokemon/
├── index.html        # página principal
├── style.css         # estilos e responsividade
├── script.js         # lógica do front-end (busca, formulário, cards)
├── server.js         # servidor HTTP e rotas da API
├── script_db.js      # acesso ao banco de dados (Neon via HTTP)
├── validacao.js      # validação das entradas no servidor
├── ratelimit.js      # limite de requisições por IP (rate limit)
├── migrate.js        # cria/confere a estrutura do banco
├── schema.sql        # estrutura da tabela
├── api/index.js      # adaptador para rodar o servidor na Vercel
├── vercel.json       # regras de rewrite da Vercel
├── test/             # testes automatizados
└── ai/               # prompt e relatório do trabalho feito com IA
```

## 🚀 Como rodar localmente

**Pré-requisitos:** [Node.js](https://nodejs.org/) instalado e uma conta gratuita no [Neon](https://neon.tech/).

```bash
# 1. Clone o repositório e entre na pasta
git clone https://github.com/marcos-dev86/Cadastro-Pokemon.git
cd Cadastro-Pokemon

# 2. Instale as dependências
npm install

# 3. Crie o arquivo .env com a conexão do seu banco (veja abaixo)

# 4. Crie a estrutura do banco (seguro: não apaga nada)
npm run migrate

# 5. Inicie o servidor
npm start
```

Abra **http://localhost:3002** no navegador. Para conferir a conexão com o banco, acesse `http://localhost:3002/api/saude`.

### Variáveis de ambiente (`.env`)

| Variável | Obrigatória | Descrição |
| --- | :---: | --- |
| `DATABASE_URL` | ✅ | String de conexão do banco (`postgresql://...`) |
| `PORT` | ❌ | Porta do servidor (padrão: `3002`) |
| `NEON_HTTP_ENDPOINT` | ❌ | Usada só em testes ou proxy local; normalmente não definir |
| `RATE_LIMIT_MAX` | ❌ | Requisições por janela, por IP, em `/api/*` (padrão: `100`) |
| `RATE_LIMIT_ESCRITA_MAX` | ❌ | `POST`/`PUT`/`PATCH`/`DELETE` por janela, por IP (padrão: `20`) |
| `RATE_LIMIT_JANELA_SEGUNDOS` | ❌ | Duração da janela em segundos (padrão: `60`) |
| `RATE_LIMIT_DESATIVADO` | ❌ | `true` desliga o rate limit (não recomendado) |
| `TRUST_PROXY` | ❌ | `true` faz o servidor confiar no `X-Forwarded-For`. Na Vercel isso já é detectado sozinho |

> ⚠️ **Nunca envie o `.env` para o GitHub.** Ele contém a senha do seu banco e já está no `.gitignore`. Se uma credencial vazar, troque a senha no painel do Neon.

### Scripts disponíveis

| Comando | O que faz |
| --- | --- |
| `npm start` | Inicia o servidor |
| `npm run migrate` | Cria/confere a estrutura do banco (idempotente e não destrutivo) |
| `npm test` | Roda os 49 testes automatizados (não usam o seu banco real) |

### Deploy na Vercel

1. Importe o repositório na Vercel.
2. Em **Project Settings → Environment Variables**, cadastre a `DATABASE_URL`.
3. Faça o deploy e abra `https://<seu-projeto>.vercel.app/api/saude`. O esperado é `{"banco":"ok", ...}`.

## 📡 API

Todas as respostas são em JSON.

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/api/saude` | Estado da conexão com o banco |
| `GET` | `/api/baralho` | Lista o baralho (maior poder primeiro) |
| `POST` | `/api/baralho` | Cadastra um Pokémon (limite de 12, sem nomes repetidos) |
| `GET` | `/api/baralho/:id` | Consulta um Pokémon |
| `PUT` / `PATCH` | `/api/baralho/:id` | Atualiza `treinador` e/ou `poder` |
| `DELETE` | `/api/baralho/:id` | Remove um Pokémon |

**Exemplo de cadastro (`POST /api/baralho`):**

```json
{
  "nome": "pikachu",
  "treinador": "Ash",
  "poder": 112,
  "tipos": ["electric"],
  "imagem": "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png"
}
```

**Códigos de resposta mais comuns:** `201` criado · `400` dados inválidos · `404` não encontrado · `409` nome repetido ou baralho cheio · `413` corpo grande demais · `429` muitas requisições · `503` banco indisponível.

## 🚦 Rate limit

A API limita quantas requisições cada IP pode fazer, para evitar abuso (laços de requisições, scripts, cliques repetidos). Passou do limite, o servidor responde `429 Too Many Requests`.

| Limite | O que conta | Padrão |
| --- | --- | --- |
| Geral | Todas as requisições para `/api/*` | 100 por minuto, por IP |
| Escrita | Só `POST`, `PUT`, `PATCH` e `DELETE` | 20 por minuto, por IP |

- O limite é conferido **antes** de ler o corpo da requisição ou consultar o banco, então o excesso custa pouco.
- A página, o CSS e o JS **não** entram no limite; só a API.
- Toda resposta da API traz os cabeçalhos `RateLimit-Limit`, `RateLimit-Remaining` e `RateLimit-Reset`. Quando bloqueia, traz também `Retry-After` (em segundos).
- O site mostra a mensagem do servidor no campo de feedback, sem precisar de nenhuma mudança no front-end.
- O IP vem da conexão. O cabeçalho `X-Forwarded-For` só é usado quando há um proxy confiável (a Vercel é detectada sozinha, ou use `TRUST_PROXY=true`), porque senão qualquer pessoa poderia inventar o cabeçalho para fugir do limite.
- Endereços IPv6 são agrupados pelo bloco `/64`, para que trocar de endereço dentro do mesmo bloco não dê um limite novo.

**Exemplo de resposta bloqueada:**

```json
{
  "erro": "Muitas requisições. Tente novamente em 42 segundo(s).",
  "tentarNovamenteEmSegundos": 42
}
```

> ⚠️ **Limitação na Vercel:** o contador fica na memória de cada instância da função, e instâncias diferentes não compartilham a contagem. Por isso o limite é aproximado: protege contra abuso simples, mas não contra um ataque distribuído. Para um limite global e exato, use o rate limit do Firewall da Vercel (confira a documentação para ver o que o seu plano oferece) ou um armazenamento compartilhado, como o Redis.

## 🗄️ Banco de dados

Tabela `baralho`:

| Coluna | Tipo | Regras |
| --- | --- | --- |
| `id` | `INTEGER` | Chave primária, gerada automaticamente |
| `nome` | `VARCHAR(50)` | Obrigatório e único (sem diferenciar maiúsculas de minúsculas) |
| `combatPower` | `INT` | Obrigatório, maior ou igual a 100 |
| `img` | `TEXT` | URL da imagem |
| `treinador` | `VARCHAR(50)` | Obrigatório (vazio quando não informado) |
| `tipos` | `TEXT` | Lista separada por vírgula (ex.: `fire,flying`) |

O limite de 12 Pokémon e a unicidade do nome são garantidos de forma atômica: a inclusão roda em uma única transação com `pg_advisory_xact_lock`, então cadastros simultâneos nunca ultrapassam o limite.

## 🤖 Uso de Inteligência Artificial

Este projeto teve ajuda de IA em quatro partes. Os detalhes completos estão na pasta [`ai/`](ai/).

### 1. Conexão com o banco de dados e API (feito com IA)

A integração com o banco foi feita com auxílio de IA. O arquivo [`ai/PROMPT.txt`](ai/PROMPT.txt) tem o prompt usado, e o [`ai/ALTERACOES_REALIZADAS.txt`](ai/ALTERACOES_REALIZADAS.txt) tem o relatório técnico do que foi alterado.

**O que a IA fez:**

- Reescreveu a camada de dados (`script_db.js`), com conexão ao Neon via HTTP, consultas parametrizadas, erros classificados e transação com trava para o limite de 12.
- Implementou as rotas reais da API (`server.js`) e a validação das entradas (`validacao.js`).
- Corrigiu o `schema.sql`, que tinha SQL inválido e não tinha a coluna de tipos, e criou o `migrate.js`.
- Integrou o front-end (`script.js`) à API, de modo que os dados passaram a ser salvos no banco em vez de ficarem só na memória do navegador, e protegeu os cards contra injeção de HTML (XSS).
- Criou o `.gitignore` e 33 testes automatizados, que passaram nos testes da própria IA.
- Criou a base para o deploy na Vercel (`api/index.js` e `vercel.json`).

**O que a IA não fez ou não pôde verificar:**

- Não teve acesso ao meu banco Neon real nem à minha conta da Vercel. Os testes usaram PostgreSQL local e um servidor que imita o protocolo HTTP do Neon, então a validação final com o serviço real e o deploy são etapas minhas.
- A PokéAPI foi simulada nos testes de navegador.
- Não há teste automatizado para `api/index.js` nem para o rewrite do `vercel.json`.

### 2. Responsividade do CSS (feito com IA)

Os **media queries** do `style.css`, usados para adaptar o site a celulares e tablets, também foram feitos com auxílio de IA.

### 3. Documentação (feita com IA)

Este **README** foi escrito com auxílio de IA a partir do código do projeto.

### 4. Rate limit da API (feito com IA)

O limite de requisições por IP (`ratelimit.js`, a integração no `server.js` e a suíte `test/ratelimit.test.js`, com 16 testes) também foi feito com auxílio de IA. Os detalhes estão em [`ai/ALTERACOES_REALIZADAS.txt`](ai/ALTERACOES_REALIZADAS.txt), na seção 0.6.

Toda a IA utilizada foi o [Claude](https://claude.ai/), da Anthropic.

## ⚠️ Limitações conhecidas

- **Não há autenticação:** qualquer pessoa com acesso ao site pode cadastrar, alterar e remover Pokémon.
- O servidor valida o formato dos dados, mas **não confirma na PokéAPI** se o Pokémon existe. Essa checagem é feita só pelo navegador.
- O limite de 12 é aplicado pela aplicação, não por uma regra do próprio banco.
- Não há tela para editar um Pokémon; a edição existe só na API (`PUT`/`PATCH`).
- Pokémon cadastrados antes da coluna `tipos` ficam sem tipo (card cinza).
- O rate limit é em memória: na Vercel (várias instâncias) ele é aproximado e não substitui um limite global (veja [Rate limit](#-rate-limit)).

## 👨‍💻 Créditos

- **Desenvolvimento:** [Marcos Rosa](https://github.com/marcos-dev86)
- **Instituição:** ETEC Darcy Pereira de Moraes, prova do 3º bimestre
- **Integração com banco, API, rate limit, testes e deploy (com auxílio de IA):** [Claude](https://claude.ai/), da Anthropic
- **Responsividade do CSS e documentação (com auxílio de IA):** [Claude](https://claude.ai/), da Anthropic
- **Dados e imagens dos Pokémon:** [PokéAPI](https://pokeapi.co/) e [PokeAPI/sprites](https://github.com/PokeAPI/sprites)
- **Banco de dados:** [Neon](https://neon.tech/)
- **Hospedagem:** [Vercel](https://vercel.com/)

---

<div align="center">

Pokémon e todos os nomes e imagens relacionados são marcas registradas da Nintendo, Game Freak e The Pokémon Company. Este é um projeto educacional, sem fins lucrativos e sem vínculo com essas empresas.

Feito para fins de estudo.

</div>
