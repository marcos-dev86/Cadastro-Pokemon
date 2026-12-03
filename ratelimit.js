'use strict'

// Rate limit (limite de requisições) da API, por endereço IP, em memória.
//
// Como funciona: janela fixa. Cada IP tem um contador que zera quando a janela acaba.
// Existem dois limites independentes:
//   - geral:   todas as requisições para /api/*                (padrão: 100 por minuto)
//   - escrita: só POST, PUT, PATCH e DELETE (alteram dados)    (padrão: 20 por minuto)
// Passou do limite -> o servidor responde 429 (Too Many Requests) com o cabeçalho Retry-After.
//
// LIMITAÇÃO IMPORTANTE (Vercel/serverless): o contador fica na memória de cada instância da
// função. Instâncias diferentes não compartilham contagem, e uma instância nova começa zerada.
// Na prática o limite vira "aproximado". Serve contra abuso simples (laço de requisições,
// script de teste, cliques repetidos), mas não é uma defesa forte contra ataque distribuído.
// Para um limite global e exato, use o rate limit do Firewall da Vercel ou um armazenamento
// compartilhado (ex.: Redis).

const net = require('node:net')

const PADRAO = Object.freeze({
    limite: 100,
    limiteEscrita: 20,
    janelaMs: 60 * 1000,
    maxChaves: 10000
})

const METODOS_DE_ESCRITA = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

// Contador por chave (IP) com janela fixa e memória limitada.
class LimitadorTaxa {
    constructor({ limite, janelaMs, maxChaves = PADRAO.maxChaves, agora = Date.now }) {
        this.limite = limite
        this.janelaMs = janelaMs
        this.maxChaves = maxChaves
        this.agora = agora
        this.registros = new Map() // chave -> { contagem, reiniciaEm }
    }

    // Registra uma requisição e informa se ela pode passar.
    consumir(chave) {
        const agora = this.agora()
        let registro = this.registros.get(chave)

        if (!registro || registro.reiniciaEm <= agora) {
            if (!registro) {
                this.abrirEspaco(agora)
            }
            registro = { contagem: 0, reiniciaEm: agora + this.janelaMs }
            this.registros.set(chave, registro)
        }

        const permitido = registro.contagem < this.limite
        if (permitido) {
            registro.contagem += 1
        }

        return {
            permitido,
            limite: this.limite,
            restante: Math.max(0, this.limite - registro.contagem),
            reiniciaEmMs: Math.max(0, registro.reiniciaEm - agora)
        }
    }

    // Impede que o Map cresça sem limite (um atacante com muitos IPs não pode estourar a memória).
    abrirEspaco(agora) {
        if (this.registros.size < this.maxChaves) {
            return
        }
        for (const [chave, registro] of this.registros) {
            if (registro.reiniciaEm <= agora) {
                this.registros.delete(chave)
            }
        }
        // Ainda cheio: descarta os registros mais antigos (o Map mantém a ordem de inserção).
        while (this.registros.size >= this.maxChaves) {
            const maisAntiga = this.registros.keys().next().value
            this.registros.delete(maisAntiga)
        }
    }
}

// Expande um IPv6 para 8 grupos de 16 bits (ou devolve null se não for possível).
function expandirIpv6(ip) {
    const semZona = ip.split('%')[0]
    const partes = semZona.split('::')
    if (partes.length > 2) {
        return null
    }
    const cabeca = partes[0] ? partes[0].split(':') : []
    const cauda = partes.length === 2 && partes[1] ? partes[1].split(':') : []
    const faltam = 8 - cabeca.length - cauda.length
    if ((partes.length === 1 && faltam !== 0) || faltam < 0) {
        return null
    }
    const grupos = [...cabeca, ...Array(partes.length === 2 ? faltam : 0).fill('0'), ...cauda]
    return grupos.length === 8 ? grupos.map((g) => g.toLowerCase().padStart(4, '0')) : null
}

// Normaliza o IP para ser usado como chave:
//   - IPv4 mapeado em IPv6 (::ffff:1.2.3.4) vira IPv4 puro;
//   - IPv6 é agrupado pelos 64 bits iniciais (/64), porque cada cliente costuma receber um
//     bloco inteiro e poderia trocar de endereço dentro dele para fugir do limite.
function normalizarIp(ip) {
    if (typeof ip !== 'string') {
        return 'desconhecido'
    }
    let valor = ip.trim()
    const mapeado = valor.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i)
    if (mapeado) {
        valor = mapeado[1]
    }

    const tipo = net.isIP(valor.split('%')[0])
    if (tipo === 4) {
        return valor
    }
    if (tipo === 6) {
        const grupos = expandirIpv6(valor)
        return grupos ? `${grupos.slice(0, 4).join(':')}::/64` : valor
    }
    return 'desconhecido'
}

// Descobre o IP do cliente.
// Sem proxy confiável, usa só o endereço da conexão e IGNORA X-Forwarded-For (qualquer pessoa
// pode inventar esse cabeçalho). Com proxy confiável (Vercel), usa o último valor de
// X-Forwarded-For, que é o que o proxy mais próximo (o nosso) acrescentou; a Vercel ainda
// sobrescreve esse cabeçalho com o IP real do visitante.
function obterIpCliente(req, confiarProxy) {
    if (confiarProxy) {
        const cabecalho = req.headers['x-forwarded-for']
        const texto = Array.isArray(cabecalho) ? cabecalho.join(',') : cabecalho
        if (texto) {
            const valores = texto.split(',').map((v) => v.trim()).filter(Boolean)
            const candidato = valores[valores.length - 1]
            if (candidato && normalizarIp(candidato) !== 'desconhecido') {
                return normalizarIp(candidato)
            }
        }
    }
    return normalizarIp(req.socket && req.socket.remoteAddress)
}

function lerInteiroPositivo(valor, padrao, nome, avisar) {
    if (valor === undefined || valor === '') {
        return padrao
    }
    const numero = Number(valor)
    if (!Number.isInteger(numero) || numero < 1) {
        avisar(`[rate-limit] ${nome} inválida; usando o padrão (${padrao}).`)
        return padrao
    }
    return numero
}

// Lê a configuração das variáveis de ambiente (todas opcionais):
//   RATE_LIMIT_DESATIVADO=true     desliga o rate limit (não recomendado)
//   RATE_LIMIT_MAX                 requisições por janela, por IP, em /api/*  (padrão 100)
//   RATE_LIMIT_ESCRITA_MAX         POST/PUT/PATCH/DELETE por janela, por IP   (padrão 20)
//   RATE_LIMIT_JANELA_SEGUNDOS     duração da janela em segundos              (padrão 60)
//   TRUST_PROXY=true               confia no X-Forwarded-For (a Vercel é detectada sozinha)
function configuracaoDoAmbiente(env = process.env, avisar = console.warn) {
    return {
        desativado: String(env.RATE_LIMIT_DESATIVADO || '').toLowerCase() === 'true',
        limite: lerInteiroPositivo(env.RATE_LIMIT_MAX, PADRAO.limite, 'RATE_LIMIT_MAX', avisar),
        limiteEscrita: lerInteiroPositivo(env.RATE_LIMIT_ESCRITA_MAX, PADRAO.limiteEscrita, 'RATE_LIMIT_ESCRITA_MAX', avisar),
        janelaMs: lerInteiroPositivo(env.RATE_LIMIT_JANELA_SEGUNDOS, PADRAO.janelaMs / 1000, 'RATE_LIMIT_JANELA_SEGUNDOS', avisar) * 1000,
        confiarProxy: String(env.TRUST_PROXY || '').toLowerCase() === 'true' || Boolean(env.VERCEL)
    }
}

// Cria o limitador usado pelo servidor. "opcoes" (usadas nos testes) sobrepõem o ambiente.
// Devolve null quando o rate limit está desativado.
function criarLimitadorDeApi(opcoes = {}, env = process.env) {
    const config = { ...configuracaoDoAmbiente(env), ...opcoes }
    if (config.desativado) {
        return null
    }

    const geral = new LimitadorTaxa({ limite: config.limite, janelaMs: config.janelaMs, maxChaves: config.maxChaves, agora: config.agora })
    const escrita = new LimitadorTaxa({ limite: config.limiteEscrita, janelaMs: config.janelaMs, maxChaves: config.maxChaves, agora: config.agora })

    return {
        // Retorna { permitido, cabecalhos, retryAfterSegundos }.
        verificar(req) {
            const ip = obterIpCliente(req, config.confiarProxy)
            const resultados = [geral.consumir(ip)]
            if (METODOS_DE_ESCRITA.has(req.method)) {
                resultados.push(escrita.consumir(ip))
            }

            const permitido = resultados.every((r) => r.permitido)
            // Informa ao cliente o limite mais apertado no momento.
            const critico = resultados.reduce((a, b) => (b.restante < a.restante ? b : a))
            const segundos = Math.max(1, Math.ceil(critico.reiniciaEmMs / 1000))

            const cabecalhos = {
                'RateLimit-Limit': String(critico.limite),
                'RateLimit-Remaining': String(critico.restante),
                'RateLimit-Reset': String(segundos)
            }
            if (!permitido) {
                const bloqueado = resultados.filter((r) => !r.permitido).reduce((a, b) => (b.reiniciaEmMs > a.reiniciaEmMs ? b : a))
                const esperar = Math.max(1, Math.ceil(bloqueado.reiniciaEmMs / 1000))
                cabecalhos['Retry-After'] = String(esperar)
                return { permitido, cabecalhos, retryAfterSegundos: esperar }
            }
            return { permitido, cabecalhos, retryAfterSegundos: 0 }
        }
    }
}

module.exports = {
    LimitadorTaxa,
    criarLimitadorDeApi,
    configuracaoDoAmbiente,
    obterIpCliente,
    normalizarIp,
    METODOS_DE_ESCRITA,
    PADRAO
}
