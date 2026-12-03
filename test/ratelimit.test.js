'use strict'

// Testes do rate limit. Não precisam de banco: as rotas usadas aqui (404 e validação 400)
// respondem antes de qualquer consulta ao banco. O tempo é simulado com um relógio falso.

const test = require('node:test')
const assert = require('node:assert/strict')
const {
    LimitadorTaxa,
    criarLimitadorDeApi,
    configuracaoDoAmbiente,
    obterIpCliente,
    normalizarIp,
    PADRAO
} = require('../ratelimit.js')
const { criarServidor } = require('../server.js')

// ---------- Unitários: contador ----------

test('LimitadorTaxa: permite até o limite, bloqueia o excedente e informa o restante', () => {
    const limitador = new LimitadorTaxa({ limite: 3, janelaMs: 1000, agora: () => 0 })
    assert.deepEqual(
        [1, 2, 3, 4, 5].map(() => limitador.consumir('a').permitido),
        [true, true, true, false, false]
    )

    const novo = new LimitadorTaxa({ limite: 3, janelaMs: 1000, agora: () => 0 })
    assert.equal(novo.consumir('a').restante, 2)
    assert.equal(novo.consumir('a').restante, 1)
    assert.equal(novo.consumir('a').restante, 0)
})

test('LimitadorTaxa: a janela reinicia depois do tempo configurado', () => {
    let agora = 0
    const limitador = new LimitadorTaxa({ limite: 2, janelaMs: 1000, agora: () => agora })
    limitador.consumir('a')
    limitador.consumir('a')
    assert.equal(limitador.consumir('a').permitido, false)

    agora = 999
    assert.equal(limitador.consumir('a').permitido, false, 'ainda dentro da janela')
    agora = 1000
    assert.equal(limitador.consumir('a').permitido, true, 'janela nova')
})

test('LimitadorTaxa: cada chave (IP) tem a sua própria contagem', () => {
    const limitador = new LimitadorTaxa({ limite: 1, janelaMs: 1000, agora: () => 0 })
    assert.equal(limitador.consumir('1.1.1.1').permitido, true)
    assert.equal(limitador.consumir('1.1.1.1').permitido, false)
    assert.equal(limitador.consumir('2.2.2.2').permitido, true)
})

test('LimitadorTaxa: a memória é limitada (descarta expirados e depois os mais antigos)', () => {
    let agora = 0
    const limitador = new LimitadorTaxa({ limite: 5, janelaMs: 1000, maxChaves: 3, agora: () => agora })
    limitador.consumir('a')
    limitador.consumir('b')
    limitador.consumir('c')
    assert.equal(limitador.registros.size, 3)

    // Tudo ainda válido: entra "d" e sai o mais antigo ("a")
    limitador.consumir('d')
    assert.equal(limitador.registros.size, 3)
    assert.equal(limitador.registros.has('a'), false)
    assert.equal(limitador.registros.has('d'), true)

    // Tudo expirado: a limpeza remove os vencidos antes de inserir
    agora = 5000
    limitador.consumir('e')
    assert.equal(limitador.registros.size, 1)
})

// ---------- Unitários: IP do cliente ----------

const reqFalso = (remoteAddress, xff) => ({
    socket: { remoteAddress },
    headers: xff === undefined ? {} : { 'x-forwarded-for': xff }
})

test('obterIpCliente: sem proxy confiável ignora X-Forwarded-For (que pode ser forjado)', () => {
    assert.equal(obterIpCliente(reqFalso('203.0.113.7', '1.2.3.4'), false), '203.0.113.7')
})

test('obterIpCliente: com proxy confiável usa o último valor de X-Forwarded-For', () => {
    assert.equal(obterIpCliente(reqFalso('10.0.0.1', '198.51.100.9'), true), '198.51.100.9')
    // valor forjado pelo cliente vem antes; o proxy acrescenta o IP real no fim
    assert.equal(obterIpCliente(reqFalso('10.0.0.1', '6.6.6.6, 198.51.100.9'), true), '198.51.100.9')
})

test('obterIpCliente: cabeçalho inválido ou ausente cai para o IP da conexão', () => {
    assert.equal(obterIpCliente(reqFalso('203.0.113.7', 'lixo'), true), '203.0.113.7')
    assert.equal(obterIpCliente(reqFalso('203.0.113.7'), true), '203.0.113.7')
    assert.equal(obterIpCliente({ headers: {}, socket: {} }, false), 'desconhecido')
})

test('normalizarIp: IPv4 mapeado vira IPv4 e IPv6 é agrupado em /64', () => {
    assert.equal(normalizarIp('::ffff:203.0.113.7'), '203.0.113.7')
    assert.equal(normalizarIp('203.0.113.7'), '203.0.113.7')

    const a = normalizarIp('2001:db8:abcd:12::1')
    const b = normalizarIp('2001:0db8:abcd:0012:ffff:ffff:ffff:ffff')
    const outro = normalizarIp('2001:db8:abcd:13::1')
    assert.equal(a, '2001:0db8:abcd:0012::/64')
    assert.equal(a, b, 'mesmo bloco /64 = mesma chave')
    assert.notEqual(a, outro)
    assert.equal(normalizarIp('::1'), '0000:0000:0000:0000::/64')
    assert.equal(normalizarIp(undefined), 'desconhecido')
})

// ---------- Unitários: configuração ----------

test('configuracaoDoAmbiente: padrões, valores válidos e inválidos', () => {
    const avisos = []
    const avisar = (m) => avisos.push(m)

    const padrao = configuracaoDoAmbiente({}, avisar)
    assert.deepEqual(padrao, {
        desativado: false,
        limite: PADRAO.limite,
        limiteEscrita: PADRAO.limiteEscrita,
        janelaMs: PADRAO.janelaMs,
        confiarProxy: false
    })
    assert.equal(avisos.length, 0)

    const custom = configuracaoDoAmbiente({
        RATE_LIMIT_MAX: '30', RATE_LIMIT_ESCRITA_MAX: '5', RATE_LIMIT_JANELA_SEGUNDOS: '10', TRUST_PROXY: 'true'
    }, avisar)
    assert.equal(custom.limite, 30)
    assert.equal(custom.limiteEscrita, 5)
    assert.equal(custom.janelaMs, 10000)
    assert.equal(custom.confiarProxy, true)

    const invalido = configuracaoDoAmbiente({ RATE_LIMIT_MAX: 'abc', RATE_LIMIT_ESCRITA_MAX: '-3', RATE_LIMIT_JANELA_SEGUNDOS: '0' }, avisar)
    assert.equal(invalido.limite, PADRAO.limite)
    assert.equal(invalido.limiteEscrita, PADRAO.limiteEscrita)
    assert.equal(invalido.janelaMs, PADRAO.janelaMs)
    assert.equal(avisos.length, 3)

    assert.equal(configuracaoDoAmbiente({ RATE_LIMIT_DESATIVADO: 'true' }, avisar).desativado, true)
    assert.equal(configuracaoDoAmbiente({ VERCEL: '1' }, avisar).confiarProxy, true, 'a Vercel é detectada sozinha')
})

test('criarLimitadorDeApi: devolve null quando desativado', () => {
    assert.equal(criarLimitadorDeApi({ desativado: true }, {}), null)
})

// ---------- Integração: servidor HTTP real ----------

async function comServidor(opcoesRateLimit, fn) {
    const servidor = criarServidor({ rateLimit: opcoesRateLimit })
    await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok))
    const base = `http://127.0.0.1:${servidor.address().port}`
    try {
        await fn(base)
    } finally {
        await new Promise((ok) => servidor.close(ok))
    }
}

async function pedir(base, metodo, rota, { corpo, cabecalhos } = {}) {
    const resposta = await fetch(base + rota, {
        method: metodo,
        headers: { 'Content-Type': 'application/json', ...cabecalhos },
        body: corpo === undefined ? undefined : JSON.stringify(corpo)
    })
    const texto = await resposta.text()
    let json = null
    try { json = JSON.parse(texto) } catch (_) { /* resposta não-JSON */ }
    return { status: resposta.status, json, texto, cabecalhos: resposta.headers }
}

test('API: passou do limite geral -> 429 com Retry-After e mensagem sem vazar detalhes', async () => {
    let agora = 0
    await comServidor({ limite: 3, limiteEscrita: 100, janelaMs: 60000, agora: () => agora, confiarProxy: false }, async (base) => {
        for (let i = 0; i < 3; i++) {
            const r = await pedir(base, 'GET', '/api/nada')
            assert.equal(r.status, 404, 'dentro do limite a rota é tratada normalmente')
            assert.equal(r.cabecalhos.get('ratelimit-limit'), '3')
            assert.equal(r.cabecalhos.get('ratelimit-remaining'), String(2 - i))
        }

        const bloqueada = await pedir(base, 'GET', '/api/nada')
        assert.equal(bloqueada.status, 429)
        assert.match(bloqueada.json.erro, /Muitas requisições/)
        assert.equal(bloqueada.json.tentarNovamenteEmSegundos, 60)
        assert.equal(bloqueada.cabecalhos.get('retry-after'), '60')
        assert.equal(bloqueada.cabecalhos.get('ratelimit-remaining'), '0')
        assert.equal(bloqueada.cabecalhos.get('cache-control'), 'no-store')
        assert.doesNotMatch(bloqueada.texto, /127\.0\.0\.1|postgres/i)

        // Passada a janela, volta a funcionar
        agora = 60000
        assert.equal((await pedir(base, 'GET', '/api/nada')).status, 404)
    })
})

test('API: o limite de escrita é mais baixo e não bloqueia a leitura', async () => {
    await comServidor({ limite: 100, limiteEscrita: 2, janelaMs: 60000, agora: () => 0, confiarProxy: false }, async (base) => {
        // corpo {} é recusado pela validação (400) sem tocar no banco, mas conta como escrita
        assert.equal((await pedir(base, 'POST', '/api/baralho', { corpo: {} })).status, 400)
        assert.equal((await pedir(base, 'POST', '/api/baralho', { corpo: {} })).status, 400)

        const bloqueada = await pedir(base, 'POST', '/api/baralho', { corpo: {} })
        assert.equal(bloqueada.status, 429)
        assert.equal((await pedir(base, 'DELETE', '/api/baralho/1')).status, 429, 'DELETE também é escrita')
        assert.equal((await pedir(base, 'PUT', '/api/baralho/1', { corpo: {} })).status, 429, 'PUT também é escrita')

        // leitura continua liberada (limite geral é 100)
        assert.equal((await pedir(base, 'GET', '/api/nada')).status, 404)
    })
})

test('API: arquivos estáticos (página, CSS, JS) não entram no rate limit', async () => {
    await comServidor({ limite: 1, limiteEscrita: 1, janelaMs: 60000, agora: () => 0, confiarProxy: false }, async (base) => {
        assert.equal((await pedir(base, 'GET', '/api/nada')).status, 404)
        assert.equal((await pedir(base, 'GET', '/api/nada')).status, 429)
        for (let i = 0; i < 5; i++) {
            assert.equal((await pedir(base, 'GET', '/')).status, 200)
            assert.equal((await pedir(base, 'GET', '/style.css')).status, 200)
        }
    })
})

test('API: sem proxy confiável, forjar X-Forwarded-For não dá limite novo', async () => {
    await comServidor({ limite: 2, limiteEscrita: 100, janelaMs: 60000, agora: () => 0, confiarProxy: false }, async (base) => {
        const status = []
        for (let i = 0; i < 4; i++) {
            status.push((await pedir(base, 'GET', '/api/nada', { cabecalhos: { 'X-Forwarded-For': `9.9.9.${i}` } })).status)
        }
        assert.deepEqual(status, [404, 404, 429, 429])
    })
})

test('API: com proxy confiável, cada IP de X-Forwarded-For tem a sua contagem', async () => {
    await comServidor({ limite: 1, limiteEscrita: 100, janelaMs: 60000, agora: () => 0, confiarProxy: true }, async (base) => {
        const com = (ip) => pedir(base, 'GET', '/api/nada', { cabecalhos: { 'X-Forwarded-For': ip } })
        assert.equal((await com('198.51.100.1')).status, 404)
        assert.equal((await com('198.51.100.1')).status, 429)
        assert.equal((await com('198.51.100.2')).status, 404, 'outro visitante não é afetado')
    })
})

test('API: rateLimit desligado (false) não limita nem envia cabeçalhos RateLimit-*', async () => {
    await comServidor(false, async (base) => {
        for (let i = 0; i < 30; i++) {
            const r = await pedir(base, 'GET', '/api/nada')
            assert.equal(r.status, 404)
            assert.equal(r.cabecalhos.get('ratelimit-limit'), null)
        }
    })
})
