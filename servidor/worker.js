// Lê a página pública da NFC-e (o link do QR Code do cupom) e devolve os produtos em JSON.
// Roda como Cloudflare Worker. Não guarda nada: cada pedido é lido e esquecido.

const ORIGENS = ['https://erasedsin.github.io', 'http://127.0.0.1:8790', 'http://localhost:8790'];
const AGENTE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

const ENTIDADES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ccedil: 'ç', Ccedil: 'Ç', atilde: 'ã', otilde: 'õ', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', acirc: 'â', ecirc: 'ê', ocirc: 'ô', agrave: 'à', Atilde: 'Ã', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', ordm: 'º', ordf: 'ª' };

function texto(html) {
  return String(html || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTIDADES[n] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

function numero(t) {
  const limpo = texto(t).replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
  const n = parseFloat(limpo);
  return Number.isFinite(n) ? n : null;
}

function campo(trecho, rotulo) {
  const m = new RegExp(rotulo.source + /\s*:?\s*<\/strong>([\s\S]*?)<\/span>/.source, 'i').exec(trecho);
  return m ? m[1] : '';
}

export function lerNfce(html) {
  const topo = /class="txtTopo"[^>]*>([\s\S]*?)<\/div>/i.exec(html);
  if (!topo) return null;
  const depoisTopo = html.slice(topo.index);
  const blocos = [...depoisTopo.matchAll(/<div class="text"[^>]*>([\s\S]*?)<\/div>/gi)].map((m) => texto(m[1]));
  const cnpj = (blocos.find((b) => /CNPJ/i.test(b)) || '').replace(/^.*CNPJ:?\s*/i, '');
  const endereco = (blocos.find((b) => !/CNPJ/i.test(b)) || '').split(',').map((s) => s.trim()).filter(Boolean).join(', ');
  const itens = [];
  const tabela = (/id="tabResult"[^>]*>([\s\S]*?)<\/table>/i.exec(html) || [])[1] || '';
  for (const linha of tabela.split(/<tr[\s>]/i).slice(1)) {
    const nome = texto((/class="txtTit"[^>]*>([\s\S]*?)<\/span>/i.exec(linha) || [])[1]);
    const codigo = texto((/\(C(?:ó|o|&oacute;)digo:?\s*([^)]*)\)/i.exec(texto(linha)) || [])[1]);
    const qtd = numero(campo(linha, /Qtde\./));
    const un = texto(campo(linha, /UN/));
    const unitario = numero(campo(linha, /Vl\. Unit\./));
    const total = numero((/class="valor"[^>]*>([\s\S]*?)<\/span>/i.exec(linha) || [])[1]);
    if (nome && (unitario || total)) itens.push({ nome, codigo, qtd, un, unitario: unitario ?? (qtd ? total / qtd : total), total });
  }
  const totalNota = numero((/Valor a pagar R\$:\s*<\/label>\s*<span[^>]*>([\s\S]*?)<\/span>/i.exec(html) || [])[1]);
  const emissao = /Emiss(?:ã|a|&atilde;)o:?\s*<\/strong>\s*(\d{2})\/(\d{2})\/(\d{4})/i.exec(html);
  return {
    loja: { nome: texto(topo[1]), cnpj, endereco },
    data: emissao ? `${emissao[3]}-${emissao[2]}-${emissao[1]}` : null,
    total: totalNota,
    itens,
  };
}

function chaveDoLink(link) {
  const p = link.searchParams.get('p') || link.searchParams.get('chNFe') || '';
  const chave = p.split('|')[0].replace(/\D/g, '');
  return chave.length === 44 ? chave : null;
}

function resposta(dados, status, origem) {
  const cab = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Origin' };
  if (ORIGENS.includes(origem)) cab['Access-Control-Allow-Origin'] = origem;
  return new Response(JSON.stringify(dados), { status, headers: cab });
}

export default {
  async fetch(pedido) {
    const origem = pedido.headers.get('Origin') || '';
    if (pedido.method === 'OPTIONS') return resposta({}, 204, origem);
    if (pedido.method !== 'GET') return resposta({ ok: false, erro: 'metodo' }, 405, origem);
    const url = new URL(pedido.url);
    let link;
    try { link = new URL(url.searchParams.get('url') || ''); } catch (_) { return resposta({ ok: false, erro: 'link_invalido' }, 400, origem); }
    if (!/^https?:$/.test(link.protocol) || !link.hostname.endsWith('.gov.br')) return resposta({ ok: false, erro: 'nao_e_nfce' }, 400, origem);
    const chave = chaveDoLink(link);
    if (!chave) return resposta({ ok: false, erro: 'nao_e_nfce' }, 400, origem);
    let html;
    try {
      const r = await fetch(link.toString(), {
        headers: { 'User-Agent': AGENTE, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'pt-BR,pt;q=0.9' },
        redirect: 'follow',
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) return resposta({ ok: false, erro: 'sefaz_' + r.status, uf: chave.slice(0, 2) }, 502, origem);
      html = await r.text();
    } catch (_) {
      return resposta({ ok: false, erro: 'sefaz_fora', uf: chave.slice(0, 2) }, 504, origem);
    }
    const nota = lerNfce(html);
    if (!nota || !nota.itens.length) {
      const motivo = /turnstile|recaptcha|captcha/i.test(html) ? 'captcha' : /TSPD|bobcmn|Request Rejected/.test(html) ? 'bloqueio' : 'formato';
      return resposta({ ok: false, erro: motivo, uf: chave.slice(0, 2) }, 422, origem);
    }
    return resposta({ ok: true, chave, ...nota }, 200, origem);
  },
};
