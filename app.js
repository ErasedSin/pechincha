'use strict';

const CHAVE = 'pechincha:v1';
const FATOR_RUA = 1.3;
const RAIO_POSTOS_KM = 25;
let NFCE_API = 'https://pechincha-nfce.erasedsin.workers.dev';
try { NFCE_API = localStorage.getItem('pechincha:api') || NFCE_API; } catch (_) { /* sem armazenamento */ }
const JSQR = { src: 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js', sri: 'sha384-b5Ya4Bq3qCyz39m2ISh+4DxjAIljdeFwK/BsXLuj9gugaNwAcj/ia15fxNZL9Nlx' };
const COMBUSTIVEIS = [
  { id: 'gasolina', nome: 'Gasolina', unidade: 'litros' },
  { id: 'etanol', nome: 'Etanol', unidade: 'litros' },
  { id: 'aditivada', nome: 'Gasolina aditivada', unidade: 'litros' },
  { id: 'diesel_s10', nome: 'Diesel S10', unidade: 'litros' },
  { id: 'diesel', nome: 'Diesel S500', unidade: 'litros' },
  { id: 'gnv', nome: 'GNV', unidade: 'm³' },
  { id: 'glp', nome: 'Gás de cozinha', unidade: 'botijões' },
];
const ESTADOS = {
  AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal',
  ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais',
  PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte',
  RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins',
};

const $ = (sel) => document.querySelector(sel);

function h(tag, attrs, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat()) {
    if (f === null || f === undefined || f === false) continue;
    el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
  return el;
}

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const reais = (v) => moeda.format(v);

const MOVIMENTO = window.matchMedia('(prefers-reduced-motion: no-preference)');
const SUAVE = 'cubic-bezier(.2, .8, .2, 1)';

function animar(el, quadros, opcoes) {
  if (!MOVIMENTO.matches || !el || !el.animate) return null;
  return el.animate(quadros, { duration: 280, easing: SUAVE, fill: 'backwards', ...opcoes });
}

function contarAte(el) {
  const m = /R\$\s?([\d.]+,\d{2})/.exec(el.textContent);
  if (!m || !MOVIMENTO.matches) return;
  const alvo = Number(m[1].replace(/\./g, '').replace(',', '.'));
  const molde = el.textContent;
  const inicio = performance.now();
  const passo = (agora) => {
    const t = Math.min(1, (agora - inicio) / 700);
    const v = alvo * (1 - Math.pow(1 - t, 3));
    el.textContent = molde.replace(m[0], reais(v));
    if (t < 1 && el.isConnected) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

function vigiarEntradas(el) {
  const chave = (filho) => (filho.querySelector('h3, .valor, .nome') || filho).textContent;
  let vistos = new Set();
  new MutationObserver(() => {
    const filhos = [...el.children];
    let ordem = 0;
    for (const filho of filhos) {
      if (vistos.has(chave(filho)) || ordem >= 12) continue;
      if (filho.classList.contains('destaque')) {
        animar(filho, [{ opacity: 0, transform: 'scale(.92) rotate(-1.5deg)' }, { opacity: 1, transform: 'scale(1.02) rotate(.3deg)', offset: .7 }, { opacity: 1, transform: 'none' }], { duration: 420 });
        for (const b of filho.querySelectorAll('b')) contarAte(b);
      } else {
        animar(filho, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { delay: ordem * 40 });
      }
      ordem++;
    }
    vistos = new Set(filhos.map(chave));
  }).observe(el, { childList: true });
}
const km = (v) => (v < 10 ? v.toFixed(1).replace('.', ',') : Math.round(v)) + ' km';

function lerNumero(texto) {
  if (typeof texto === 'number') return texto;
  const limpo = String(texto || '').replace(/[^\d,.-]/g, '');
  const n = limpo.includes(',') ? parseFloat(limpo.replace(/\./g, '').replace(',', '.')) : parseFloat(limpo);
  return Number.isFinite(n) ? n : NaN;
}

function semAcento(t) {
  return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function distanciaKm(a, b) {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLng = (b.lng - a.lng) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}

function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function diasDesde(iso) {
  return Math.floor((Date.now() - new Date(iso + 'T12:00:00').getTime()) / 86400000);
}

function dataCurta(iso) {
  if (!iso) return '';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}${a === String(new Date().getFullYear()) ? '' : '/' + a.slice(2)}`;
}

function precoTag(valor, classe) {
  const [inteiro, centavos] = valor.toFixed(2).split('.');
  return h('span', { class: 'preco-tag ' + (classe || '') }, h('small', { text: 'R$' }), inteiro + ',', h('sup', { text: centavos }));
}

function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

let avisoTimer;
function avisar(texto) {
  const el = $('#aviso');
  el.textContent = texto;
  el.getAnimations().forEach((a) => a.cancel());
  el.hidden = false;
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => {
    const saida = animar(el, [{ opacity: 1 }, { opacity: 0, transform: 'translate(-50%, 8px)' }], { duration: 180, easing: 'ease-in', fill: 'forwards' });
    if (!saida) { el.hidden = true; return; }
    avisoTimer = setTimeout(() => saida.finish(), 400);
    saida.finished.then(() => { el.hidden = true; saida.cancel(); }).catch(() => {});
  }, 3200);
}

function estadoInicial() {
  return {
    local: null,
    carro: { consumo: 10, comb: 'gasolina', precoComb: null, semCarro: false },
    combEscolhido: 'gasolina',
    litros: 40,
    mercados: [],
    produtos: [],
    precos: {},
    lista: [],
    geo: {},
    tela: 'combustivel',
  };
}

let E = estadoInicial();
try {
  const salvo = JSON.parse(localStorage.getItem(CHAVE) || 'null');
  if (salvo && typeof salvo === 'object') E = Object.assign(estadoInicial(), salvo);
} catch (_) { /* sem armazenamento: segue com o estado vazio */ }

function salvar() {
  try { localStorage.setItem(CHAVE, JSON.stringify(E)); } catch (_) { avisar('Não deu para salvar neste navegador.'); }
}

const nominatim = (() => {
  let fila = Promise.resolve();
  let ultima = 0;
  function pedir(caminho, params) {
    const url = 'https://nominatim.openstreetmap.org/' + caminho + '?' + new URLSearchParams({ format: 'jsonv2', 'accept-language': 'pt-BR', ...params });
    const vez = fila.then(async () => {
      const espera = 1100 - (Date.now() - ultima);
      if (espera > 0) await new Promise((r) => setTimeout(r, espera));
      ultima = Date.now();
      const resp = await fetch(url);
      if (!resp.ok) throw new Error('mapa ' + resp.status);
      return resp.json();
    });
    fila = vez.catch(() => {});
    return vez;
  }
  return {
    buscar: (q) => pedir('search', { q, countrycodes: 'br', limit: 5, addressdetails: 1 }),
    estruturado: (p) => pedir('search', { ...p, countrycodes: 'br', limit: 1 }),
    reverso: (lat, lng) => pedir('reverse', { lat, lon: lng, zoom: 18, addressdetails: 1 }),
  };
})();

function localDeEndereco(lat, lng, end, rotulo) {
  const a = end || {};
  const cidade = a.city || a.town || a.village || a.municipality || a.city_district || '';
  const iso = a['ISO3166-2-lvl4'] || '';
  const uf = iso.startsWith('BR-') ? iso.slice(3) : '';
  const rua = [a.road, a.house_number].filter(Boolean).join(', ');
  return { lat: +lat, lng: +lng, cidade, uf, cep: String(a.postcode || '').replace(/\D/g, ''), nome: rotulo || [rua || a.suburb, cidade].filter(Boolean).join(' · ') || 'Local escolhido' };
}

function definirLocal(local) {
  E.local = local;
  salvar();
  mostrarLocal();
  postosCarregados = null;
  renderizarTudo();
  avisar('Local definido: ' + (local.cidade || local.nome));
}

function mostrarLocal() {
  $('#localNome').textContent = E.local ? (E.local.cidade || E.local.nome) : 'Definir local';
  $('#ajLocal').textContent = E.local
    ? `Agora: ${E.local.nome}${E.local.uf ? ' (' + E.local.uf + ')' : ''}. As distâncias saem daqui.`
    : 'Ainda não sei onde você está. Use o GPS ou digite um endereço.';
}

function pegarGps() {
  return new Promise((ok, falha) => {
    if (!navigator.geolocation) return falha(new Error('Este navegador não tem GPS.'));
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => falha(new Error(e.code === 1 ? 'Você não deixou usar a localização. Libere nas configurações do navegador ou digite o endereço.' : 'Não consegui pegar o GPS. Tente de novo ou digite o endereço.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  });
}

async function usarGps() {
  avisar('Procurando você no mapa...');
  try {
    const p = await pegarGps();
    let local = { lat: p.lat, lng: p.lng, cidade: '', uf: '', nome: 'Minha localização' };
    try {
      const r = await nominatim.reverso(p.lat, p.lng);
      local = localDeEndereco(p.lat, p.lng, r.address);
    } catch (_) { /* sem nome da rua, mas a posição serve */ }
    if (!local.uf) Object.assign(local, await cidadeMaisPerto(local));
    definirLocal(local);
  } catch (e) {
    avisar(e.message);
  }
}

async function cidadeMaisPerto(ponto) {
  try {
    const indice = await carregarIndice();
    let melhor = null;
    for (const [uf, cidades] of Object.entries(indice.centros || {})) {
      for (const [cidade, c] of Object.entries(cidades)) {
        const d = distanciaKm(ponto, { lat: c[0], lng: c[1] });
        if (!melhor || d < melhor.d) melhor = { d, uf, cidade };
      }
    }
    if (melhor && melhor.d < 60) {
      const nome = melhor.d < 15 ? melhor.cidade : 'Perto de ' + melhor.cidade;
      return { uf: melhor.uf, cidade: melhor.d < 15 ? melhor.cidade : '', nome };
    }
  } catch (_) { /* sem o índice da ANP */ }
  return {};
}

let anpIndice = null;
const anpUf = {};
let postosCarregados = null;

async function carregarIndice() {
  if (!anpIndice) {
    const r = await fetch('data/combustivel/index.json');
    anpIndice = await r.json();
  }
  return anpIndice;
}

async function carregarUf(uf) {
  if (!anpUf[uf]) {
    const r = await fetch(`data/combustivel/${uf}.json`);
    if (!r.ok) throw new Error('sem dados');
    anpUf[uf] = await r.json();
  }
  return anpUf[uf];
}

function posDoPosto(p) {
  const g = E.geo[p.id] || p.g;
  if (!g) return null;
  return { lat: g[0], lng: g[1], aprox: g[2] === 0 };
}

async function postosPerto() {
  if (!E.local || !E.local.uf) return { postos: [], nota: E.local ? 'Não reconheci o estado deste local. Tente o GPS ou outro endereço.' : '' };
  const indice = await carregarIndice();
  let lista;
  try { lista = await carregarUf(E.local.uf); } catch (_) { return { postos: [], nota: 'A ANP não tem dados deste estado nesta semana.' }; }
  const cidadeN = semAcento(E.local.cidade);
  const daCidade = lista.filter((p) => semAcento(p.cidade) === cidadeN);
  const perto = [];
  for (const p of lista) {
    const pos = posDoPosto(p);
    const mesmaCidade = semAcento(p.cidade) === cidadeN;
    const dist = pos ? distanciaKm(E.local, pos) * FATOR_RUA : null;
    if (mesmaCidade || (dist !== null && dist <= RAIO_POSTOS_KM)) perto.push({ ...p, pos, dist });
  }
  let nota = '';
  if (!daCidade.length) {
    nota = `A ANP não pesquisou postos em ${E.local.cidade || 'sua cidade'} nesta semana. Mostrando os mais perto.`;
    if (!perto.length) {
      const comDist = lista.map((p) => ({ ...p, pos: posDoPosto(p) })).filter((p) => p.pos)
        .map((p) => ({ ...p, dist: distanciaKm(E.local, p.pos) * FATOR_RUA })).sort((a, b) => a.dist - b.dist).slice(0, 15);
      perto.push(...comDist);
    }
  }
  geocodificarFaltando(perto.filter((p) => !p.pos));
  return { postos: perto, nota, periodo: indice.periodo };
}

let geocodificando = false;
async function geocodificarFaltando(postos) {
  if (geocodificando || !postos.length) return;
  geocodificando = true;
  const ordem = postos.slice().sort((a, b) => Math.abs(+a.cep - +(E.local.cep || 0)) - Math.abs(+b.cep - +(E.local.cep || 0))).slice(0, 30);
  for (const p of ordem) {
    if (E.geo[p.id]) continue;
    try {
      let r = await nominatim.estruturado({ street: p.end, city: p.cidade, state: ESTADOS[E.local.uf] || '' });
      if (!r.length && p.cep) r = await nominatim.estruturado({ postalcode: p.cep.slice(0, 5) + '-' + p.cep.slice(5), city: p.cidade });
      if (r.length) {
        const pos = { lat: +r[0].lat, lng: +r[0].lon };
        if (distanciaKm(E.local, pos) < 80) {
          E.geo[p.id] = [pos.lat, pos.lng];
          salvar();
          if (E.tela === 'combustivel') renderizarCombustivel(true);
        }
      }
    } catch (_) { break; }
  }
  geocodificando = false;
}

function precoCombustivelConta(postos) {
  const manual = lerNumero(E.carro.precoComb);
  if (Number.isFinite(manual) && manual > 0) return { valor: manual, origem: 'o preço que você digitou' };
  const precos = (postos || []).map((p) => p.p[E.carro.comb]).filter(Boolean).sort((a, b) => a - b);
  if (precos.length) return { valor: precos[Math.floor(precos.length / 2)], origem: 'o preço do meio dos postos perto de você (ANP)' };
  return { valor: 6.5, origem: 'um valor padrão (defina seu local para usar o preço da sua região)' };
}

function custoViagem(distIda, precoComb) {
  if (E.carro.semCarro || distIda === null || distIda === undefined) return 0;
  const consumo = Math.max(1, +E.carro.consumo || 10);
  return (distIda * 2 / consumo) * precoComb;
}

function linkRota(pos) {
  return `https://www.google.com/maps/dir/?api=1&destination=${pos.lat.toFixed(6)},${pos.lng.toFixed(6)}`;
}

let mapas = {};
function mapaEm(id, centro, zoom) {
  if (typeof L === 'undefined') return null;
  if (mapas[id]) { mapas[id].invalidateSize(); return mapas[id]; }
  const m = L.map(id, { zoomControl: true, attributionControl: true }).setView([centro.lat, centro.lng], zoom || 13);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(m);
  m.camada = L.layerGroup().addTo(m);
  mapas[id] = m;
  return m;
}

function pino(cor, texto) {
  return L.divIcon({
    className: '',
    html: `<div class="pino${texto === 'você' ? ' pino-voce' : ''}" style="background:${cor};color:#13202b;font:800 13px/1 'Barlow Condensed',sans-serif;padding:4px 6px;border-radius:6px;border:2px solid #13202b;white-space:nowrap;transform:translate(-50%,-100%);display:inline-block">${texto}</div>`,
    iconSize: [0, 0],
  });
}

function desenharChips() {
  const caixa = $('#chipsComb');
  caixa.replaceChildren(...COMBUSTIVEIS.map((c) => h('button', {
    type: 'button', role: 'tab', 'aria-selected': String(c.id === E.combEscolhido),
    onclick: () => { E.combEscolhido = c.id; E.litros = c.id === 'glp' ? 1 : (E.litros > 5 ? E.litros : 40); salvar(); desenharChips(); renderizarCombustivel(); },
  }, c.nome)));
  const c = COMBUSTIVEIS.find((x) => x.id === E.combEscolhido);
  $('#litros').value = E.litros;
  $('#litros').nextElementSibling.textContent = c.unidade;
}

async function renderizarCombustivel(silencioso) {
  const lista = $('#listaPostos');
  const resumo = $('#combResumo');
  if (!E.local) {
    resumo.replaceChildren(h('div', { class: 'vazio' },
      h('p', { text: 'Para achar os postos mais baratos perto de você, eu preciso saber onde você está.' }),
      h('div', { class: 'botoes' },
        h('button', { class: 'btn', type: 'button', onclick: usarGps }, 'Usar meu GPS'),
        h('button', { class: 'btn-sec', type: 'button', onclick: () => irPara('ajustes', true) }, 'Digitar endereço'))));
    lista.replaceChildren();
    $('#combFonte').textContent = '';
    return;
  }
  if (!silencioso) lista.replaceChildren(h('li', { class: 'carregando', text: 'Carregando preços da ANP...' }));
  if (!postosCarregados) postosCarregados = await postosPerto();
  const { postos, nota, periodo } = postosCarregados;
  for (const p of postos) {
    if (!p.pos) {
      p.pos = posDoPosto(p);
      if (p.pos) p.dist = distanciaKm(E.local, p.pos) * FATOR_RUA;
    }
  }
  const comb = E.combEscolhido;
  const qtd = Math.max(0.1, lerNumero(E.litros) || 1);
  const precoConta = precoCombustivelConta(postos).valor;
  const comPreco = postos.filter((p) => p.p[comb]).map((p) => {
    const viagem = custoViagem(p.dist, precoConta);
    return { ...p, preco: p.p[comb], viagem, total: p.p[comb] * qtd + viagem };
  });
  $('#combFonte').textContent = periodo ? `ANP, semana ${periodo.toLowerCase()}` : '';
  if (!comPreco.length) {
    resumo.replaceChildren(h('div', { class: 'vazio' }, h('p', { text: nota || 'Nenhum posto perto de você tem preço deste combustível nesta semana.' })));
    lista.replaceChildren();
    return;
  }
  const localizados = comPreco.filter((p) => p.dist !== null && p.dist !== undefined);
  const maisPerto = localizados.slice().sort((a, b) => a.dist - b.dist)[0];
  const ordenados = comPreco.slice().sort((a, b) => {
    const ta = a.dist === null || a.dist === undefined ? Infinity : a.total;
    const tb = b.dist === null || b.dist === undefined ? Infinity : b.total;
    return ta - tb || a.preco - b.preco;
  });
  const melhor = localizados.length ? ordenados[0] : null;

  const blocos = [];
  if (nota) blocos.push(h('p', { class: 'dica', text: nota }));
  if (melhor && maisPerto) {
    const economia = maisPerto.total - melhor.total;
    const unidade = COMBUSTIVEIS.find((c) => c.id === comb).unidade;
    blocos.push(h('div', { class: 'destaque' },
      h('span', { class: 'rotulo', text: melhor === maisPerto ? 'O mais perto já é o melhor' : 'Melhor opção' }),
      h('span', { class: 'valor', text: melhor.nome }),
      h('p', { text: `${reais(melhor.preco)} por ${unidade === 'litros' ? 'litro' : unidade === 'm³' ? 'm³' : 'botijão'} · ${km(melhor.dist)} até lá` }),
      economia > 0.01
        ? h('p', {}, h('b', { text: `Economia real: ${reais(economia)}` }), ` em ${qtd} ${unidade}, já descontando ${reais(melhor.viagem)} de ida e volta. No mais perto (${maisPerto.nome}) sairia ${reais(maisPerto.total)}.`)
        : h('p', { text: `Ir mais longe não compensa: o desconto não paga a ida e a volta.` })));
  }
  const semLocal = comPreco.length - localizados.length;
  if (semLocal) {
    blocos.push(h('p', { class: 'dica', text: `${semLocal} de ${comPreco.length} postos ainda não estão no mapa, então a conta só usa os outros ${localizados.length}. Estou procurando o endereço deles; a lista se atualiza sozinha.` }));
  }
  resumo.replaceChildren(...blocos);

  lista.replaceChildren(...ordenados.slice(0, 60).map((p) => {
    const semPos = p.dist === null || p.dist === undefined;
    const economia = maisPerto && !semPos ? maisPerto.total - p.total : null;
    let pilula;
    if (semPos) pilula = h('span', { class: 'pilula neutra', text: 'achando no mapa...' });
    else if (p === maisPerto) pilula = h('span', { class: 'pilula neutra', text: 'o mais perto' });
    else if (Math.abs(economia) <= 0.01) pilula = h('span', { class: 'pilula neutra', text: 'mesmo custo' });
    else if (economia > 0.01) pilula = h('span', { class: 'pilula bom', text: `economiza ${reais(economia)}` });
    else if (p.preco < maisPerto.preco) pilula = h('span', { class: 'pilula ruim', text: 'mais barato, mas não compensa' });
    else pilula = h('span', { class: 'pilula ruim', text: `gasta ${reais(-economia)} a mais` });
    const metaPartes = [p.bandeira, p.bairro, semPos ? null : (p.pos.aprox ? '~' : '') + km(p.dist)].filter(Boolean);
    return h('li', { class: 'posto' + (p === melhor ? ' vencedor' : '') },
      h('h3', { text: p.nome }),
      h('div', { class: 'direita' }, precoTag(p.preco), pilula),
      h('div', { class: 'meta', text: metaPartes.join(' · ') }),
      h('div', { class: 'meta', text: `${p.end} · pesquisado em ${dataCurta(p.data)}` + (!semPos && !E.carro.semCarro ? ` · ida e volta ${reais(p.viagem)}` : '') }),
      !semPos ? h('div', { class: 'acoes' }, h('a', { href: linkRota(p.pos), target: '_blank', rel: 'noopener' }, 'Como chegar')) : null);
  }));

  if (!$('#mapaComb').hidden) desenharMapaComb(ordenados.filter((p) => p.pos), melhor);
  ultimoComb = { ordenados, melhor };
}

let ultimoComb = null;
function desenharMapaComb(postos, melhor) {
  const m = mapaEm('mapaComb', E.local, 13);
  if (!m) return;
  m.camada.clearLayers();
  L.circleMarker([E.local.lat, E.local.lng], { radius: 8, color: '#13202b', fillColor: '#3b82f6', fillOpacity: 1, weight: 3 }).addTo(m.camada).bindPopup('Você');
  const pontos = [[E.local.lat, E.local.lng]];
  for (const p of postos.slice(0, 40)) {
    const cor = p === melhor ? '#ffd60a' : '#ffffff';
    L.marker([p.pos.lat, p.pos.lng], { icon: pino(cor, p.preco.toFixed(2).replace('.', ',')) })
      .addTo(m.camada).bindPopup(`${escapar(p.nome)}<br>${reais(p.preco)} · ${km(p.dist)}`);
    pontos.push([p.pos.lat, p.pos.lng]);
  }
  if (pontos.length > 1) m.fitBounds(pontos, { padding: [30, 30], maxZoom: 15 });
}

function escapar(t) {
  return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function acharProduto(nome) {
  const n = semAcento(nome);
  return E.produtos.find((p) => semAcento(p.nome) === n);
}

function garantirProduto(nome) {
  const limpo = String(nome).trim().replace(/\s+/g, ' ');
  let p = acharProduto(limpo);
  if (!p) { p = { id: uid(), nome: limpo }; E.produtos.push(p); }
  return p;
}

function preco(prodId, mercId) {
  return E.precos[prodId + '|' + mercId] || null;
}

function atualizarDatalist() {
  $('#dlProdutos').replaceChildren(...E.produtos.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((p) => h('option', { value: p.nome })));
}

function distMercado(m) {
  if (!E.local || !Number.isFinite(m.lat)) return null;
  return distanciaKm(E.local, m) * FATOR_RUA;
}

const TIPOS_LOJA = {
  supermarket: 'Supermercado', wholesale: 'Atacarejo', convenience: 'Mercadinho',
  greengrocer: 'Hortifrúti', butcher: 'Açougue', bakery: 'Padaria',
};
const FILTROS_LOJA = [['mercado', 'Mercados'], ['wholesale', 'Atacarejo'], ['greengrocer', 'Hortifrúti'], ['butcher', 'Açougue'], ['bakery', 'Padaria'], ['todos', 'Todas']];
const COR_LOJA = { supermarket: '#c8102e', wholesale: '#7a1fa2', convenience: '#e8590c', greengrocer: '#11795a', butcher: '#8c2f1b', bakery: '#b7791f' };
const CHAVE_PERTO = 'pechincha:perto';
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
let perto = null;
try { perto = JSON.parse(localStorage.getItem(CHAVE_PERTO) || 'null'); } catch (_) { perto = null; }
let buscandoPerto = false;
let falhaPerto = 0;
let filtroLoja = 'mercado';
let todasLojas = false;

async function consultarOverpass(local, raio) {
  const centro = `${local.lat},${local.lng}`;
  const q = `[out:json][timeout:25];(nwr["shop"~"^(supermarket|convenience|greengrocer|butcher|bakery)$"]["name"](around:${raio},${centro});nwr["shop"="wholesale"]["name"](around:${Math.max(raio, 15000)},${centro}););out center tags 900;`;
  let erro;
  for (const url of OVERPASS) {
    try {
      const r = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: q }), signal: AbortSignal.timeout(35000) });
      if (!r.ok) throw new Error('overpass ' + r.status);
      const j = await r.json();
      if (j.remark && !j.elements.length) throw new Error('overpass ' + j.remark);
      return j.elements.map((el) => {
        const t = el.tags || {};
        const lat = el.lat ?? (el.center && el.center.lat);
        const lng = el.lon ?? (el.center && el.center.lon);
        const rua = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(', ');
        return { id: `osm-${el.type[0]}${el.id}`, nome: t.name.trim(), tipo: t.shop, marca: t.brand || '', endereco: [rua, t['addr:suburb']].filter(Boolean).join(' · '), lat, lng };
      }).filter((l) => Number.isFinite(l.lat) && Number.isFinite(l.lng) && l.nome);
    } catch (e) { erro = e; }
  }
  throw erro;
}

function lojasPerto() {
  if (!perto || !E.local || distanciaKm(perto, E.local) > 2) return null;
  return perto.lojas.map((l) => ({ ...l, dist: distanciaKm(E.local, l) * FATOR_RUA })).sort((a, b) => a.dist - b.dist);
}

let indiceLojas = null;
async function lojasDoSite(local) {
  if (!indiceLojas) {
    const r = await fetch('data/lojas/index.json');
    if (!r.ok) throw new Error('sem índice de lojas');
    indiceLojas = await r.json();
  }
  const g = indiceLojas.grade;
  const tipos = indiceLojas.tipos;
  const raioMax = 15;
  const dLat = raioMax / 111;
  const dLng = raioMax / (111 * Math.cos(local.lat * Math.PI / 180));
  const chaves = [];
  for (let a = Math.floor((local.lat - dLat) * g); a <= Math.floor((local.lat + dLat) * g); a++) {
    for (let b = Math.floor((local.lng - dLng) * g); b <= Math.floor((local.lng + dLng) * g); b++) chaves.push(`${a}_${b}`);
  }
  const partes = await Promise.all(chaves.map((k) => fetch(`data/lojas/${k}.json`).then((r) => (r.ok ? r.json() : [])).catch(() => null)));
  if (partes.every((x) => x === null)) throw new Error('sem lojas');
  const todas = partes.flat().filter(Boolean).map(([id, nome, tipo, marca, endereco, lat, lng]) => ({ id: 'osm-' + id, nome, tipo: tipos[tipo], marca, endereco, lat, lng, d: distanciaKm(local, { lat, lng }) }));
  const raio = todas.filter((l) => l.tipo === 'supermarket' && l.d <= 3).length >= 5 ? 3 : 10;
  return todas.filter((l) => l.d <= (l.tipo === 'wholesale' ? raioMax : raio)).map(({ d, ...l }) => l);
}

async function atualizarPerto(forcar) {
  if (!E.local || buscandoPerto) return;
  const fresco = perto && distanciaKm(perto, E.local) < 0.5 && Date.now() - perto.quando < 7 * 864e5;
  if (!forcar && (fresco || Date.now() - falhaPerto < 60000)) return;
  buscandoPerto = true;
  renderizarPerto();
  try {
    let lojas;
    try {
      lojas = await lojasDoSite(E.local);
    } catch (_) {
      lojas = await consultarOverpass(E.local, 3000);
      if (lojas.filter((l) => l.tipo === 'supermarket').length < 5) lojas = await consultarOverpass(E.local, 10000);
    }
    perto = { lat: E.local.lat, lng: E.local.lng, quando: Date.now(), lojas };
    try { localStorage.setItem(CHAVE_PERTO, JSON.stringify(perto)); } catch (_) { /* fica só na memória */ }
  } catch (_) {
    falhaPerto = Date.now();
  }
  buscandoPerto = false;
  renderizarMercados();
}

function passaFiltro(l) {
  if (filtroLoja === 'todos') return true;
  if (filtroLoja === 'mercado') return l.tipo === 'supermarket' || l.tipo === 'convenience' || l.tipo === 'wholesale';
  return l.tipo === filtroLoja;
}

function contarPrecos(mercId) {
  return Object.keys(E.precos).filter((k) => k.endsWith('|' + mercId)).length;
}

function garantirMercado(l) {
  let m = E.mercados.find((x) => x.id === l.id);
  if (!m) {
    m = { id: l.id, nome: l.nome, endereco: [TIPOS_LOJA[l.tipo], l.endereco].filter(Boolean).join(' · '), lat: l.lat, lng: l.lng, osm: true };
    E.mercados.push(m);
  }
  return m;
}

function anotarEm(l) {
  renderizarMercados();
  $('#precoMercado').value = l.id;
  if (mapas.mapaMerc) mapas.mapaMerc.closePopup();
  $('#cartaoPreco').scrollIntoView({ behavior: 'smooth', block: 'start' });
  setTimeout(() => $('#precoProduto').focus({ preventScroll: true }), 400);
  avisar('Anotando preços: ' + l.nome);
}

function renderizarPerto() {
  const ul = $('#listaPerto');
  const resumo = $('#pertoResumo');
  $('#chipsLojas').replaceChildren(...FILTROS_LOJA.map(([id, nome]) => h('button', {
    type: 'button', role: 'tab', 'aria-selected': String(filtroLoja === id),
    onclick: () => { filtroLoja = id; todasLojas = false; renderizarPerto(); },
  }, nome)));
  $('#btnMapaMerc').hidden = !E.local;
  if (!E.local) {
    resumo.textContent = '';
    ul.replaceChildren(h('li', { class: 'vazio' },
      h('p', { text: 'Diga onde você está e eu mostro sozinho os mercados, atacarejos, hortifrútis, açougues e padarias perto de você.' }),
      h('div', { class: 'botoes' },
        h('button', { class: 'btn', type: 'button', onclick: usarGps }, 'Usar meu GPS'),
        h('button', { class: 'btn-sec', type: 'button', onclick: () => irPara('ajustes', true) }, 'Digitar endereço'))));
    return;
  }
  const todas = lojasPerto();
  if (!todas) {
    resumo.textContent = '';
    if (!$('#mapaMerc').hidden) desenharMapaMerc([]);
    ul.replaceChildren(buscandoPerto
      ? h('li', { class: 'vazio' }, h('p', { text: 'Procurando lojas perto de você...' }))
      : h('li', { class: 'vazio' }, h('p', { text: 'Não consegui buscar as lojas agora.' }),
        h('button', { class: 'btn-sec', type: 'button', onclick: () => atualizarPerto(true) }, 'Tentar de novo')));
    return;
  }
  const filtradas = todas.filter(passaFiltro);
  resumo.textContent = filtradas.length
    ? `${filtradas.length} ${filtradas.length === 1 ? 'loja' : 'lojas'} perto de você, da mais perto para a mais longe. Toque em "Anotar preço" quando estiver numa delas.`
    : 'Não achei lojas deste tipo no mapa perto de você.';
  const mostrar = todasLojas ? filtradas : filtradas.slice(0, 12);
  ul.replaceChildren(...mostrar.map((l) => {
    const qtd = contarPrecos(l.id);
    return h('li', { class: 'posto' },
      h('h3', { text: l.nome }),
      h('div', { class: 'direita' },
        h('span', { class: 'pilula neutra', text: km(l.dist) }),
        qtd ? h('span', { class: 'pilula bom', text: `${qtd} ${qtd === 1 ? 'preço' : 'preços'}` }) : null),
      h('div', { class: 'meta', text: [TIPOS_LOJA[l.tipo], l.marca && l.marca !== l.nome ? l.marca : '', l.endereco].filter(Boolean).join(' · ') }),
      h('div', { class: 'acoes' },
        h('a', { href: '#', onclick: (ev) => { ev.preventDefault(); anotarEm(l); } }, 'Anotar preço'),
        h('a', { href: linkRota(l), target: '_blank', rel: 'noopener' }, 'Como chegar')));
  }), filtradas.length > mostrar.length
    ? h('li', {}, h('button', { class: 'btn-sec', type: 'button', style: 'width:100%', onclick: () => { todasLojas = true; renderizarPerto(); } }, `Mostrar mais ${filtradas.length - mostrar.length}`))
    : null);
  if (!$('#mapaMerc').hidden) desenharMapaMerc(filtradas);
}

function desenharMapaMerc(lojas) {
  const mapa = mapaEm('mapaMerc', E.local, 14);
  if (!mapa) return;
  mapa.camada.clearLayers();
  for (const l of lojas.slice(0, 300)) {
    const balao = h('div', {},
      h('strong', { text: l.nome }), h('br'),
      h('span', { text: [TIPOS_LOJA[l.tipo], km(l.dist)].join(' · ') }), h('br'),
      h('a', { href: '#', onclick: (ev) => { ev.preventDefault(); anotarEm(l); } }, 'Anotar preço'), ' · ',
      h('a', { href: linkRota(l), target: '_blank', rel: 'noopener' }, 'Como chegar'));
    L.circleMarker([l.lat, l.lng], { radius: 8, color: '#ffffff', weight: 2, fillColor: COR_LOJA[l.tipo] || '#13202b', fillOpacity: 0.95 }).bindPopup(balao).addTo(mapa.camada);
  }
  L.marker([E.local.lat, E.local.lng], { icon: pino('#ffd60a', 'você'), zIndexOffset: 1000 }).addTo(mapa.camada);
}

function renderizarMercados() {
  const sel = $('#precoMercado');
  const atual = sel.value;
  const salvos = E.mercados.map((m) => h('option', { value: m.id, text: m.nome }));
  const proximas = (lojasPerto() || []).filter((l) => !E.mercados.some((m) => m.id === l.id)).slice(0, 200);
  const opcoes = [];
  if (salvos.length) opcoes.push(proximas.length ? h('optgroup', { label: 'Onde você já anotou' }, salvos) : salvos);
  if (proximas.length) opcoes.push(h('optgroup', { label: 'Perto de você' }, proximas.map((l) => h('option', { value: l.id, text: `${l.nome} (${km(l.dist)})` }))));
  sel.replaceChildren(...(opcoes.length ? opcoes.flat() : [h('option', { value: '', text: E.local ? (buscandoPerto ? 'Procurando lojas...' : 'Cadastre um mercado em "+ Mercado"') : 'Defina seu local primeiro' })]));
  if (atual && [...sel.options].some((o) => o.value === atual)) sel.value = atual;
  renderizarPerto();
  if (E.local && !lojasPerto()) atualizarPerto();

  const ul = $('#listaMercados');
  const faixa = temExemplo() ? [h('li', {}, faixaExemplo())] : [];
  if (!E.mercados.length) {
    ul.replaceChildren(h('li', { class: 'vazio' },
      h('p', { text: 'Você ainda não anotou preço em nenhum lugar. Escolha uma loja ali em cima e anote, ou cadastre uma que não apareceu.' }),
      h('div', { class: 'botoes' },
        h('button', { class: 'btn-sec', type: 'button', onclick: abrirNovoMercado }, 'Cadastrar outra loja'),
        h('button', { class: 'btn-sec', type: 'button', onclick: carregarExemplo }, 'Ver um exemplo'))));
  } else {
    ul.replaceChildren(...faixa, ...E.mercados.slice().sort((a, b) => (distMercado(a) ?? 1e9) - (distMercado(b) ?? 1e9)).map((m) => {
      const d = distMercado(m);
      const qtd = Object.keys(E.precos).filter((k) => k.endsWith('|' + m.id)).length;
      return h('li', { class: 'posto' },
        h('h3', { text: m.nome }),
        h('div', { class: 'direita' }, h('span', { class: 'pilula neutra', text: `${qtd} ${qtd === 1 ? 'preço' : 'preços'}` })),
        h('div', { class: 'meta', text: [m.endereco, d !== null ? km(d) : 'sem local no mapa'].filter(Boolean).join(' · ') }),
        h('div', { class: 'acoes' },
          Number.isFinite(m.lat) ? h('a', { href: linkRota(m), target: '_blank', rel: 'noopener' }, 'Como chegar') : null,
          h('a', { href: '#', onclick: (ev) => { ev.preventDefault(); abrirNovoMercado(m); } }, 'Editar')));
    }));
  }
  renderizarTabela();
  atualizarDatalist();
}

function renderizarTabela() {
  const caixa = $('#tabelaPrecos');
  const produtos = E.produtos.filter((p) => E.mercados.some((m) => preco(p.id, m.id)));
  if (!produtos.length || !E.mercados.length) {
    caixa.replaceChildren(h('p', { class: 'dica', style: 'padding:12px', text: 'Os preços que você anotar aparecem aqui, lado a lado.' }));
    return;
  }
  const mercados = E.mercados;
  const thead = h('thead', {}, h('tr', {}, h('th', { text: 'Produto' }), ...mercados.map((m) => h('th', { text: m.nome })), h('th', { text: '' })));
  const tbody = h('tbody', {}, ...produtos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((p) => {
    const valores = mercados.map((m) => preco(p.id, m.id));
    const menor = Math.min(...valores.filter(Boolean).map((v) => v.v));
    return h('tr', {},
      h('td', { text: p.nome }),
      ...valores.map((v) => v
        ? h('td', { class: v.v === menor && valores.filter(Boolean).length > 1 ? 'menor' : '' }, reais(v.v), diasDesde(v.d) > 30 ? h('span', { class: 'velho', text: `de ${dataCurta(v.d)}` }) : null)
        : h('td', { text: '—' })),
      h('td', {}, h('button', { class: 'remover', type: 'button', 'aria-label': 'Apagar ' + p.nome, title: 'Apagar produto', onclick: () => apagarProduto(p.id) }, '×')));
  }));
  caixa.replaceChildren(h('table', {}, thead, tbody));
}

function apagarProduto(id) {
  E.produtos = E.produtos.filter((p) => p.id !== id);
  for (const k of Object.keys(E.precos)) if (k.startsWith(id + '|')) delete E.precos[k];
  E.lista = E.lista.filter((i) => i.produtoId !== id);
  salvar();
  renderizarTudo();
}

function abrirPainel(titulo, corpo) {
  $('#painelTitulo').textContent = titulo;
  $('#painelCorpo').replaceChildren(corpo);
  const painel = $('#painel');
  const jaAberto = !painel.hidden && !fechandoPainel;
  if (fechandoPainel) { fechandoPainel = null; painel.getAnimations({ subtree: true }).forEach((a) => a.cancel()); }
  painel.hidden = false;
  if (jaAberto) return;
  animar(painel, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
  animar(painel.firstElementChild, [{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 340 });
}

let fechandoPainel = null;
function fecharPainel() {
  const painel = $('#painel');
  if (!painel.hidden && !fechandoPainel) {
    const saida = animar(painel.firstElementChild, [{ transform: 'none' }, { transform: 'translateY(100%)' }], { duration: 220, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' });
    if (saida) {
      animar(painel, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
      fechandoPainel = saida;
      setTimeout(() => { if (fechandoPainel === saida) saida.finish(); }, 400);
      saida.finished.then(() => {
        if (fechandoPainel !== saida) return;
        fechandoPainel = null;
        painel.hidden = true;
        painel.getAnimations({ subtree: true }).forEach((a) => a.cancel());
      }).catch(() => {});
    } else {
      painel.hidden = true;
    }
  }
  pararCamera();
  if (mapas.mapaMercado) { mapas.mapaMercado.remove(); delete mapas.mapaMercado; }
}

function abrirNovoMercado(existente) {
  const m = existente && existente.id ? existente : null;
  let pos = m && Number.isFinite(m.lat) ? { lat: m.lat, lng: m.lng } : null;
  const nome = h('input', { id: 'mercNome', placeholder: 'Ex.: Atacadão da Av. Brasil', value: m ? m.nome : '' });
  const endereco = h('input', { id: 'mercEnd', placeholder: 'Endereço ou bairro (opcional)', value: m ? m.endereco || '' : '' });
  const status = h('p', { class: 'dica', text: pos ? 'Local marcado no mapa.' : 'Marque onde fica: toque no mapa, use o GPS se estiver lá, ou busque o endereço.' });
  const resultados = h('ul', { class: 'resultados' });
  const mapaDiv = h('div', { id: 'mapaMercado', class: 'mapa alto' });
  let marcador = null;
  function marcar(p, texto) {
    pos = p;
    const mapa = mapas.mapaMercado;
    if (mapa) {
      if (marcador) marcador.setLatLng([p.lat, p.lng]); else marcador = L.marker([p.lat, p.lng], { icon: pino('#ffd60a', 'aqui') }).addTo(mapa);
      mapa.setView([p.lat, p.lng], Math.max(mapa.getZoom(), 16));
    }
    status.textContent = texto || 'Local marcado no mapa.';
  }
  const corpo = h('div', { class: 'tela', style: 'padding:0' },
    h('div', { class: 'grade-form' }, h('label', {}, 'Nome do mercado', nome), h('label', {}, 'Endereço', endereco)),
    h('div', { class: 'botoes' },
      h('button', { class: 'btn-sec btn-mini', type: 'button', onclick: async () => {
        try { const p = await pegarGps(); marcar(p, 'Marquei onde você está agora.'); } catch (e) { avisar(e.message); }
      } }, 'Estou no mercado (GPS)'),
      h('button', { class: 'btn-sec btn-mini', type: 'button', onclick: async () => {
        const q = [nome.value, endereco.value, E.local && E.local.cidade].filter(Boolean).join(', ');
        if (!q.trim()) { avisar('Digite o nome ou o endereço primeiro.'); return; }
        resultados.replaceChildren(h('li', { class: 'carregando', text: 'Buscando...' }));
        try {
          let r = await nominatim.buscar(q);
          if (!r.length && endereco.value) r = await nominatim.buscar([endereco.value, E.local && E.local.cidade].filter(Boolean).join(', '));
          resultados.replaceChildren(...(r.length ? r.map((x) => h('li', {}, h('button', { type: 'button', onclick: () => { marcar({ lat: +x.lat, lng: +x.lon }); resultados.replaceChildren(); } }, x.display_name))) : [h('li', { class: 'dica', text: 'Não achei. Toque no mapa onde fica o mercado.' })]));
        } catch (_) { resultados.replaceChildren(h('li', { class: 'dica', text: 'A busca de endereço não respondeu. Toque no mapa onde fica o mercado.' })); }
      } }, 'Buscar endereço')),
    resultados, mapaDiv, status,
    h('div', { class: 'botoes' },
      h('button', { class: 'btn', type: 'button', onclick: () => {
        if (!nome.value.trim()) { avisar('Dê um nome para o mercado.'); nome.focus(); return; }
        const dados = { nome: nome.value.trim(), endereco: endereco.value.trim(), lat: pos ? pos.lat : null, lng: pos ? pos.lng : null };
        if (m) Object.assign(m, dados); else E.mercados.push({ id: uid(), ...dados });
        salvar(); fecharPainel(); renderizarTudo(); avisar(m ? 'Mercado atualizado.' : 'Mercado cadastrado.');
      } }, 'Salvar mercado'),
      m ? h('button', { class: 'btn-perigo', type: 'button', onclick: () => {
        E.mercados = E.mercados.filter((x) => x.id !== m.id);
        for (const k of Object.keys(E.precos)) if (k.endsWith('|' + m.id)) delete E.precos[k];
        salvar(); fecharPainel(); renderizarTudo(); avisar('Mercado apagado.');
      } }, 'Apagar mercado') : null));
  abrirPainel(m ? 'Editar mercado' : 'Novo mercado', corpo);
  const centro = pos || E.local || { lat: -15.78, lng: -47.93 };
  setTimeout(() => {
    const mapa = mapaEm('mapaMercado', centro, pos || E.local ? 15 : 4);
    if (!mapa) { mapaDiv.replaceWith(h('p', { class: 'dica', text: 'O mapa não carregou. Use o GPS ou a busca.' })); return; }
    if (pos) marcar(pos, status.textContent);
    mapa.on('click', (ev) => marcar({ lat: ev.latlng.lat, lng: ev.latlng.lng }, 'Marquei onde você tocou.'));
  }, 50);
  nome.focus();
}

const UF_SEM_LEITURA = new Set(['SP', 'MG', 'PR', 'BA']);
const UF_CODIGO = { 11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA', 31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF' };
const PALAVRAS_VAZIAS = new Set(['ltda', 'sa', 's', 'a', 'me', 'epp', 'eireli', 'cia', 'de', 'da', 'do', 'das', 'dos', 'e', 'comercio', 'comercial', 'alimentos', 'industria', 'distribuidora', 'filial', 'mercado', 'mercados', 'supermercado', 'supermercados', 'atacadista', 'atacado', 'varejo', 'loja', 'lojas', 'brasil']);
let cameraAtual = null;

function pararCamera() {
  if (cameraAtual) {
    cameraAtual.ativo = false;
    if (cameraAtual.stream) for (const t of cameraAtual.stream.getTracks()) t.stop();
    cameraAtual = null;
  }
}

function palavras(t) {
  return semAcento(String(t || '')).toLowerCase().replace(/(\d+)\s*(kg|g|ml|l|un)\b/g, '$1$2').split(/[^a-z0-9]+/).filter(Boolean);
}

function parecidos(a, b) {
  const x = new Set(palavras(a));
  const y = new Set(palavras(b));
  if (!x.size || !y.size) return 0;
  let comum = 0;
  for (const p of x) if (y.has(p)) comum++;
  return comum / (x.size + y.size - comum);
}

function nomeBonito(t) {
  const pequenas = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'com', 'sem', 'em']);
  return String(t || '').toLowerCase()
    .replace(/(\d+(?:[.,]\d+)?)\s*(kg|g|gr|ml|l|lt|un)\b/g, (_, n, u) => `${n} ${{ gr: 'g', lt: 'L', l: 'L', un: 'un' }[u] || u}`)
    .split(' ').map((w, i) => (i > 0 && pequenas.has(w)) || /^\d/.test(w) || ['g', 'kg', 'ml', 'L', 'un'].includes(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ').replace(/\s+/g, ' ').trim();
}

function enderecoBonito(t) {
  return nomeBonito(t).replace(/,\s*([a-z]{2})$/i, (_, uf) => ', ' + uf.toUpperCase());
}

function nomeDoItem(item) {
  let nome = nomeBonito(item.nome);
  const un = String(item.un || '').toUpperCase();
  if (un === 'KG' && !/\d\s*(kg|g)\b/i.test(nome)) nome += ' (kg)';
  return nome;
}

function produtoParecido(nome) {
  let melhor = null;
  for (const p of E.produtos) {
    const nota = parecidos(nome, p.nome);
    if (nota >= 0.7 && (!melhor || nota > melhor.nota)) melhor = { p, nota };
  }
  return melhor && melhor.p;
}

function carregarJsQR() {
  if (window.jsQR) return Promise.resolve(window.jsQR);
  return new Promise((ok, falha) => {
    const sc = h('script', { src: JSQR.src, integrity: JSQR.sri, crossorigin: 'anonymous' });
    sc.onload = () => ok(window.jsQR);
    sc.onerror = () => falha(new Error('Não carreguei o leitor de QR Code. Confira a internet.'));
    document.head.append(sc);
  });
}

async function lerQrDeImagem(fonte, largura, altura) {
  if ('BarcodeDetector' in window) {
    try {
      const achados = await new window.BarcodeDetector({ formats: ['qr_code'] }).detect(fonte);
      if (achados.length) return achados[0].rawValue;
    } catch (_) { /* cai pro jsQR */ }
  }
  const jsQR = await carregarJsQR();
  const escala = Math.min(1, 1000 / Math.max(largura, altura));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(largura * escala);
  canvas.height = Math.round(altura * escala);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(fonte, 0, 0, canvas.width, canvas.height);
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const r = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
  return r ? r.data : null;
}

function abrirLeitorNota() {
  const video = h('video', { playsinline: true, muted: true, autoplay: true });
  const status = h('p', { class: 'dica', text: 'Abrindo a câmera...' });
  const foto = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true });
  const campoLink = h('input', { type: 'url', placeholder: 'Ou cole aqui o link da nota', 'aria-label': 'Link da nota' });
  foto.addEventListener('change', async () => {
    const arq = foto.files && foto.files[0];
    if (!arq) return;
    status.textContent = 'Procurando o QR Code na foto...';
    try {
      const bmp = await createImageBitmap(arq);
      const texto = await lerQrDeImagem(bmp, bmp.width, bmp.height);
      if (texto) processarNota(texto); else status.textContent = 'Não achei o QR Code nessa foto. Tente de mais perto e com luz.';
    } catch (_) { status.textContent = 'Não consegui abrir essa foto.'; }
  });
  const corpo = h('div', { class: 'tela', style: 'padding:0' },
    h('div', { class: 'camera' }, video, h('div', { class: 'mira' })),
    status,
    h('div', { class: 'botoes' },
      h('button', { class: 'btn-sec', type: 'button', onclick: () => foto.click() }, 'Tirar foto do QR'), foto),
    h('form', { class: 'form-linha', onsubmit: (ev) => { ev.preventDefault(); if (campoLink.value.trim()) processarNota(campoLink.value.trim()); } },
      campoLink, h('button', { class: 'btn', type: 'submit' }, 'Ler')),
    h('button', { class: 'btn-sec', type: 'button', onclick: () => { pararCamera(); abrirColarTexto(null, ''); } }, 'Colar o texto da nota'),
    h('p', { class: 'dica', text: 'Funciona com o cupom fiscal (NFC-e) de todo o Brasil. Em alguns estados (como SP e MG) o site da Receita não deixa o app ler sozinho; aí eu te mostro como copiar o texto da nota em 3 toques.' }));
  abrirPainel('Ler nota fiscal', corpo);
  ligarCamera(video, status);
}

async function ligarCamera(video, status) {
  pararCamera();
  const sessao = { ativo: true, stream: null };
  cameraAtual = sessao;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    status.textContent = 'Este navegador não abre a câmera aqui. Use "Tirar foto do QR".';
    return;
  }
  try {
    sessao.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  } catch (_) {
    status.textContent = 'Não tenho permissão pra usar a câmera. Libere nas configurações do navegador ou use "Tirar foto do QR".';
    return;
  }
  if (!sessao.ativo) { for (const t of sessao.stream.getTracks()) t.stop(); return; }
  video.srcObject = sessao.stream;
  try { await video.play(); } catch (_) { /* alguns navegadores tocam sozinhos */ }
  status.textContent = 'Aponte pro QR Code do cupom (fica no pé da nota).';
  const procurar = async () => {
    if (!sessao.ativo) return;
    if (video.readyState >= 2 && video.videoWidth) {
      try {
        const texto = await lerQrDeImagem(video, video.videoWidth, video.videoHeight);
        if (texto && sessao.ativo) { if (navigator.vibrate) navigator.vibrate(80); processarNota(texto); return; }
      } catch (e) { status.textContent = e.message; }
    }
    setTimeout(procurar, 250);
  };
  procurar();
}

function chaveDaNota(texto) {
  try {
    const u = new URL(texto.trim());
    if (!/^https?:$/.test(u.protocol) || !u.hostname.endsWith('.gov.br')) return null;
    const p = u.searchParams.get('p') || u.searchParams.get('chNFe') || '';
    const chave = p.split('|')[0].replace(/\D/g, '');
    return chave.length === 44 ? { chave, link: u.toString() } : null;
  } catch (_) { return null; }
}

async function processarNota(texto) {
  pararCamera();
  const achada = chaveDaNota(texto);
  if (!achada) {
    abrirPainel('Ler nota fiscal', h('div', { class: 'tela', style: 'padding:0' },
      h('p', { text: 'Esse QR Code não é de nota fiscal de consumidor (NFC-e). O certo fica no pé do cupom do mercado.' }),
      h('button', { class: 'btn', type: 'button', onclick: abrirLeitorNota }, 'Tentar de novo')));
    return;
  }
  const uf = UF_CODIGO[achada.chave.slice(0, 2)] || '';
  if (!NFCE_API || UF_SEM_LEITURA.has(uf)) {
    abrirColarTexto(achada, `O site da Receita de ${uf || 'seu estado'} não deixa o app ler a nota sozinho, mas dá pra você copiar o texto dela:`);
    return;
  }
  abrirPainel('Ler nota fiscal', h('div', { class: 'tela', style: 'padding:0' }, h('p', { class: 'carregando', text: `Lendo a nota no site da Receita${uf ? ' (' + uf + ')' : ''}...` })));
  let r;
  try {
    const resp = await fetch(NFCE_API + '?url=' + encodeURIComponent(achada.link), { signal: AbortSignal.timeout(40000) });
    r = await resp.json();
  } catch (_) {
    r = { ok: false, erro: 'sem_resposta' };
  }
  if (!r.ok) {
    const motivos = {
      captcha: `O site da Receita de ${uf || 'seu estado'} pede verificação humana, então o app não lê a nota sozinho. Mas dá pra você copiar o texto dela:`,
      bloqueio: `O site da Receita de ${uf || 'seu estado'} não deixa o app ler a nota sozinho. Mas dá pra você copiar o texto dela:`,
      formato: `Ainda não sei ler sozinho as notas de ${uf || 'seu estado'}. Tente copiando o texto dela:`,
    };
    abrirColarTexto(achada, motivos[r.erro] || 'O site da Receita não respondeu agora. Tente de novo daqui a pouco, ou copie o texto da nota:');
    return;
  }
  abrirRevisaoNota({ ...r, uf, link: achada.link });
}

function abrirColarTexto(achada, explicacao) {
  const caixa = h('textarea', { rows: 6, placeholder: 'Cole aqui o texto da nota', 'aria-label': 'Texto da nota', style: 'width:100%;font:inherit;padding:10px;border:1.5px solid var(--linha);border-radius:8px;background:var(--superficie);color:inherit' });
  const status = h('p', { class: 'dica', text: '' });
  const ler = () => {
    const nota = lerTextoNota(caixa.value);
    if (!nota) { status.textContent = 'Não achei os produtos nesse texto. Confira se copiou a página inteira da nota.'; return; }
    const chave = nota.chave || (achada && achada.chave) || '';
    abrirRevisaoNota({ ok: true, ...nota, chave, uf: UF_CODIGO[chave.slice(0, 2)] || '', link: achada && achada.link });
  };
  abrirPainel('Copiar a nota', h('div', { class: 'tela', style: 'padding:0' },
    explicacao ? h('p', { text: explicacao }) : null,
    h('ol', { class: 'passos' },
      h('li', {}, achada ? h('a', { href: achada.link, target: '_blank', rel: 'noopener' }, 'Abra a nota no site da Receita') : 'Abra a nota no site da Receita (o link do QR Code)',
        ' e, se pedir, confirme que não é robô.'),
      h('li', { text: 'Toque e segure no texto, escolha "Selecionar tudo" e depois "Copiar".' }),
      h('li', { text: 'Volte aqui e cole no quadro abaixo.' })),
    caixa,
    h('div', { class: 'botoes' },
      navigator.clipboard && navigator.clipboard.readText ? h('button', { class: 'btn-sec', type: 'button', onclick: async () => {
        try { caixa.value = await navigator.clipboard.readText(); ler(); } catch (_) { status.textContent = 'Não consegui colar sozinho. Toque e segure no quadro e escolha "Colar".'; }
      } }, 'Colar') : null,
      h('button', { class: 'btn', type: 'button', onclick: ler }, 'Ler texto')),
    status));
}

function lerTextoNota(texto) {
  const t = String(texto || '').replace(/\r/g, '');
  const num = (v) => { const n = lerNumero(v); return Number.isFinite(n) ? n : null; };
  const re = /([^\n]*?)\s*\(C(?:ó|o)digo:?\s*([^)]*)\)\s*Qtde\.?:?\s*([\d.,]+)\s*UN:?\s*([A-Za-z]+?)\s*Vl\.?\s*Unit\.?:?\s*([\d.,]+)\s*Vl\.?\s*Total\s*([\d.,]+)/gi;
  const itens = [];
  for (const m of t.matchAll(re)) {
    const nome = m[1].trim();
    if (!nome) continue;
    itens.push({ nome, codigo: m[2].trim(), qtd: num(m[3]), un: m[4].toUpperCase(), unitario: num(m[5]), total: num(m[6]) });
  }
  if (!itens.length) return null;
  const linhas = t.split('\n').map((l) => l.trim()).filter(Boolean);
  const iCnpj = linhas.findIndex((l) => /^CNPJ/i.test(l));
  const emissao = /Emiss(?:ã|a)o:?\s*(\d{2})\/(\d{2})\/(\d{4})/i.exec(t);
  const total = /Valor a pagar R\$:?\s*([\d.,]+)/i.exec(t);
  const chave = /Chave de acesso:?\s*((?:\d\s*){44})/i.exec(t);
  return {
    loja: {
      nome: iCnpj > 0 ? linhas[iCnpj - 1] : 'Loja da nota',
      cnpj: iCnpj >= 0 ? linhas[iCnpj].replace(/^CNPJ:?\s*/i, '') : '',
      endereco: iCnpj >= 0 && linhas[iCnpj + 1] ? linhas[iCnpj + 1].split(',').map((x) => x.trim()).filter(Boolean).join(', ') : '',
    },
    data: emissao ? `${emissao[3]}-${emissao[2]}-${emissao[1]}` : null,
    total: total ? num(total[1]) : null,
    chave: chave ? chave[1].replace(/\D/g, '') : '',
    itens,
  };
}

function lojasParaNota(nota) {
  const opcoes = [];
  const porCnpj = nota.loja.cnpj && E.mercados.find((m) => m.cnpj === nota.loja.cnpj);
  if (porCnpj) opcoes.push({ id: porCnpj.id, nome: porCnpj.nome, nota: 2 });
  const filtrar = (t) => palavras(t).filter((p) => !PALAVRAS_VAZIAS.has(p) && p.length > 1);
  const alvo = new Set(filtrar(nota.loja.nome));
  const candidatos = E.mercados.filter((m) => m !== porCnpj).map((m) => ({ id: m.id, nome: m.nome, dist: distMercado(m) }))
    .concat((lojasPerto() || []).filter((l) => !E.mercados.some((m) => m.id === l.id)).map((l) => ({ id: l.id, nome: l.nome, dist: l.dist, loja: l })));
  for (const c of candidatos) {
    const ps = filtrar(c.nome);
    c.nota = ps.length ? ps.filter((p) => alvo.has(p)).length / ps.length : 0;
  }
  const parecidas = candidatos.filter((c) => c.nota > 0).sort((a, b) => b.nota - a.nota || (a.dist ?? 1e9) - (b.dist ?? 1e9));
  const pertoMesmo = candidatos.filter((c) => c.nota === 0 && c.dist !== null && c.dist !== undefined && c.dist < 3).sort((a, b) => a.dist - b.dist).slice(0, 25);
  return opcoes.concat(parecidas.slice(0, 8), pertoMesmo);
}

function abrirRevisaoNota(nota) {
  const opcoes = lojasParaNota(nota);
  const novaNome = nomeBonito(nota.loja.nome).replace(/\s+(Ltda|S\/?a|Me|Epp|Eireli)\.?$/i, '');
  const sel = h('select', { 'aria-label': 'Loja da nota' },
    opcoes.map((o) => h('option', { value: o.id, text: o.dist != null ? `${o.nome} (${km(o.dist)})` : o.nome })),
    h('option', { value: '__nova', text: `Nova loja: ${novaNome}` }));
  if (!opcoes.length || opcoes[0].nota === 0) sel.value = '__nova';
  const linhas = nota.itens.map((item) => {
    const nome = nomeDoItem(item);
    const igual = produtoParecido(nome);
    const caixa = h('input', { type: 'checkbox', checked: true });
    const qtd = item.qtd != null ? `${String(item.qtd).replace('.', ',')} ${String(item.un || '').toLowerCase()}` : '';
    return { item, nome: igual ? igual.nome : nome, caixa, li: h('li', {}, h('label', {},
      caixa,
      h('span', { class: 'nome', text: nome }),
      h('span', { class: 'valor', text: reais(item.unitario) }),
      h('span', { class: 'detalhe', text: [qtd && `${qtd} na nota`, String(item.un).toUpperCase() === 'KG' ? 'preço por kg' : '', igual && igual.nome !== nome ? `junto com "${igual.nome}"` : ''].filter(Boolean).join(' · ') }))) };
  });
  const botao = h('button', { class: 'btn', type: 'button' }, `Salvar ${linhas.length} preços`);
  const contar = () => { const n = linhas.filter((l) => l.caixa.checked).length; botao.textContent = n ? `Salvar ${n} ${n === 1 ? 'preço' : 'preços'}` : 'Nada marcado'; botao.disabled = !n; };
  for (const l of linhas) l.caixa.addEventListener('change', contar);
  botao.addEventListener('click', () => salvarNota(nota, sel.value, opcoes, novaNome, linhas.filter((l) => l.caixa.checked)));
  const jaLida = (E.notas || []).includes(nota.chave);
  abrirPainel('Conferir a nota', h('div', { class: 'tela', style: 'padding:0' },
    h('div', { class: 'resumo-nota' },
      h('strong', { text: nota.loja.nome }),
      h('span', { class: 'dica', text: enderecoBonito(nota.loja.endereco) }),
      h('span', { text: [nota.data ? 'Compra de ' + dataCurta(nota.data) : '', nota.total ? 'total ' + reais(nota.total) : '', `${nota.itens.length} itens`].filter(Boolean).join(' · ') })),
    jaLida ? h('p', { class: 'faixa-exemplo', text: 'Você já leu essa nota antes. Se salvar de novo, os preços só são atualizados.' }) : null,
    h('label', {}, 'Qual loja é essa?', sel),
    h('p', { class: 'dica', text: 'Desmarque o que não quer guardar. O preço guardado é o de uma unidade (ou de 1 kg).' }),
    h('ul', { class: 'itens-nota' }, linhas.map((l) => l.li)),
    h('div', { class: 'rodape-painel' }, botao)));
  contar();
}

function salvarNota(nota, escolha, opcoes, novaNome, linhas) {
  let m;
  if (escolha === '__nova') {
    m = { id: uid(), nome: novaNome, endereco: enderecoBonito(nota.loja.endereco), lat: null, lng: null, cnpj: nota.loja.cnpj };
    E.mercados.push(m);
    nominatim.buscar(nota.loja.endereco).then((r) => {
      if (r && r[0]) { m.lat = +r[0].lat; m.lng = +r[0].lon; salvar(); renderizarTudo(); }
    }).catch(() => {});
  } else {
    const o = opcoes.find((x) => x.id === escolha);
    m = E.mercados.find((x) => x.id === escolha) || (o && o.loja ? garantirMercado(o.loja) : null);
    if (!m) { avisar('Escolha a loja de novo.'); return; }
    if (nota.loja.cnpj) m.cnpj = nota.loja.cnpj;
  }
  const data = nota.data || hoje();
  for (const l of linhas) {
    const p = garantirProduto(l.nome);
    p.exemplo = false;
    const atual = E.precos[p.id + '|' + m.id];
    if (!atual || atual.d <= data) E.precos[p.id + '|' + m.id] = { v: Math.round(l.item.unitario * 100) / 100, d: data };
  }
  E.notas = (E.notas || []).filter((c) => c !== nota.chave).concat(nota.chave).slice(-300);
  salvar();
  fecharPainel();
  renderizarTudo();
  avisar(`${linhas.length} ${linhas.length === 1 ? 'preço anotado' : 'preços anotados'} em ${m.nome}.`);
}

function renderizarLista() {
  const ul = $('#itensLista');
  ul.replaceChildren(...E.lista.map((item) => {
    const p = E.produtos.find((x) => x.id === item.produtoId);
    if (!p) return null;
    const qtd = h('input', { class: 'qtd-item', type: 'number', inputmode: 'decimal', min: '0.1', step: '0.1', value: item.qtd, 'aria-label': 'Quantidade de ' + p.nome });
    qtd.addEventListener('change', () => { item.qtd = Math.max(0.1, lerNumero(qtd.value) || 1); salvar(); renderizarComparacao(); });
    return h('li', {}, h('span', { class: 'nome', text: p.nome }), qtd,
      h('button', { class: 'remover', type: 'button', 'aria-label': 'Tirar ' + p.nome + ' da lista', onclick: () => { E.lista = E.lista.filter((i) => i !== item); salvar(); renderizarLista(); } }, '×'));
  }));
  renderizarComparacao();
}

function renderizarComparacao() {
  const caixa = $('#comparacao');
  const blocos = [];
  if (temExemplo()) blocos.push(faixaExemplo());
  if (!E.lista.length) {
    blocos.push(h('div', { class: 'vazio' },
      h('p', { text: 'Monte sua lista e eu digo em qual mercado ela sai mais barata, já contando o gasto de ida e volta.' }),
      !E.mercados.length ? h('button', { class: 'btn-sec', type: 'button', onclick: carregarExemplo }, 'Ver um exemplo') : null));
    caixa.replaceChildren(...blocos);
    return;
  }
  if (!E.mercados.length) {
    blocos.push(h('div', { class: 'vazio' }, h('p', { text: 'Anote os preços em pelo menos um mercado para comparar. Os mercados perto de você já estão na aba Mercados.' }),
      h('button', { class: 'btn', type: 'button', onclick: () => irPara('mercados') }, 'Ir para Mercados')));
    caixa.replaceChildren(...blocos);
    return;
  }
  const precoComb = precoCombustivelConta(postosCarregados && postosCarregados.postos).valor;
  const resultados = E.mercados.map((m) => {
    let total = 0;
    const faltam = [];
    for (const item of E.lista) {
      const v = preco(item.produtoId, m.id);
      if (v) total += v.v * item.qtd; else faltam.push(item);
    }
    const dist = distMercado(m);
    const viagem = custoViagem(dist, precoComb);
    return { m, total, faltam, dist, viagem, real: total + viagem };
  });
  const completos = resultados.filter((r) => !r.faltam.length).sort((a, b) => a.real - b.real);

  const porItem = new Map();
  for (const item of E.lista) {
    let melhor = null;
    for (const m of E.mercados) {
      const v = preco(item.produtoId, m.id);
      if (v && (!melhor || v.v < melhor.v)) melhor = { v: v.v, m };
    }
    if (melhor) porItem.set(item, melhor);
  }
  const semPreco = E.lista.filter((i) => !porItem.has(i));
  const mercadosDivididos = [...new Set([...porItem.values()].map((x) => x.m))];
  const totalDividido = [...porItem.entries()].reduce((s, [item, x]) => s + x.v * item.qtd, 0);
  const viagemDividida = viagemVarios(mercadosDivididos, precoComb);

  if (completos.length) {
    const melhor = completos[0];
    const maisPerto = completos.slice().sort((a, b) => (a.dist ?? 1e9) - (b.dist ?? 1e9))[0];
    const pior = completos[completos.length - 1];
    const comparado = maisPerto !== melhor ? maisPerto : pior;
    const economia = comparado.real - melhor.real;
    blocos.push(h('div', { class: 'destaque' },
      h('span', { class: 'rotulo', text: 'Compre tudo em' }),
      h('span', { class: 'valor', text: melhor.m.nome }),
      h('p', { text: `${reais(melhor.total)} de compras${melhor.viagem ? ` + ${reais(melhor.viagem)} de ida e volta` : ''} = ${reais(melhor.real)}` }),
      completos.length > 1 && economia > 0.01
        ? h('p', {}, h('b', { text: `Economia real: ${reais(economia)}` }), ` em relação ao ${comparado === maisPerto ? 'mais perto' : 'mais caro'} (${comparado.m.nome}).`)
        : null));
    if (mercadosDivididos.length > 1 && !semPreco.length) {
      const realDividido = totalDividido + viagemDividida;
      const ganho = melhor.real - realDividido;
      blocos.push(h('p', { class: 'dica' }, ganho > 0.5
        ? `Dividindo a compra entre ${mercadosDivididos.map((m) => m.nome).join(' e ')} sairia ${reais(realDividido)} (com ${reais(viagemDividida)} de deslocamento): mais ${reais(ganho)} de economia.`
        : `Dividir a compra entre ${mercadosDivididos.length} mercados não compensa: o deslocamento come a diferença.`));
    }
  } else {
    blocos.push(h('div', { class: 'vazio' }, h('p', { text: 'Nenhum mercado tem preço de todos os itens ainda. Veja abaixo o que falta anotar.' })));
  }
  if (semPreco.length) {
    blocos.push(h('p', { class: 'dica', text: 'Sem preço em nenhum mercado: ' + semPreco.map((i) => (E.produtos.find((p) => p.id === i.produtoId) || {}).nome).join(', ') + '.' }));
  }

  blocos.push(h('div', { class: 'comp' }, ...resultados.sort((a, b) => (a.faltam.length - b.faltam.length) || (a.real - b.real)).map((r) => h('div', { class: 'mercado-linha' },
    h('div', { class: 'topo-linha' }, h('h3', { text: r.m.nome }), r.faltam.length ? h('span', { class: 'pilula ruim', text: `faltam ${r.faltam.length}` }) : precoTag(r.real, 'medio')),
    h('div', { class: 'contas' },
      h('span', { text: 'Compras' + (r.faltam.length ? ' (só o que tem preço)' : '') }), h('b', { text: reais(r.total) }),
      h('span', { text: r.dist !== null ? `Ida e volta (${km(r.dist)} cada lado)` : 'Ida e volta' }),
      h('b', { text: E.carro.semCarro ? 'não conta' : r.dist !== null ? reais(r.viagem) : 'sem local no mapa' })),
    r.faltam.length ? h('p', { class: 'dica', text: 'Falta: ' + r.faltam.map((i) => (E.produtos.find((p) => p.id === i.produtoId) || {}).nome).join(', ') }) : null))));
  caixa.replaceChildren(...blocos);
}

function viagemVarios(mercados, precoComb) {
  if (E.carro.semCarro || !E.local) return 0;
  const pontos = mercados.filter((m) => Number.isFinite(m.lat));
  if (!pontos.length) return 0;
  let atual = E.local;
  let totalKm = 0;
  const resta = pontos.slice();
  while (resta.length) {
    resta.sort((a, b) => distanciaKm(atual, a) - distanciaKm(atual, b));
    const prox = resta.shift();
    totalKm += distanciaKm(atual, prox) * FATOR_RUA;
    atual = prox;
  }
  totalKm += distanciaKm(atual, E.local) * FATOR_RUA;
  return totalKm / Math.max(1, +E.carro.consumo || 10) * precoComb;
}

function temExemplo() {
  return E.mercados.some((m) => m.exemplo);
}

function faixaExemplo() {
  return h('div', { class: 'faixa-exemplo' }, h('span', { text: 'Você está vendo dados de exemplo, com preços inventados.' }),
    h('button', { class: 'btn-sec btn-mini', type: 'button', onclick: apagarExemplo }, 'Apagar exemplo'));
}

function carregarExemplo() {
  const base = E.local || { lat: -23.5505, lng: -46.6333 };
  const mercados = [
    { id: 'ex-a', nome: 'Mercado Exemplo A', endereco: 'exemplo, 1 km', lat: base.lat + 0.007, lng: base.lng + 0.004, exemplo: true },
    { id: 'ex-b', nome: 'Atacarejo Exemplo B', endereco: 'exemplo, 4 km', lat: base.lat - 0.02, lng: base.lng + 0.022, exemplo: true },
    { id: 'ex-c', nome: 'Supermercado Exemplo C', endereco: 'exemplo, 2 km', lat: base.lat + 0.004, lng: base.lng - 0.013, exemplo: true },
  ];
  const tabela = [
    ['Arroz 5 kg', 27.9, 23.49, 25.9], ['Feijão carioca 1 kg', 8.49, 6.99, 7.79], ['Óleo de soja 900 ml', 7.99, 6.89, 7.49],
    ['Café 500 g', 24.9, 21.9, 22.49], ['Leite integral 1 L', 5.49, 4.79, 5.19], ['Açúcar 2 kg', 9.9, 8.29, 8.99],
    ['Detergente 500 ml', 2.79, 2.19, 2.49], ['Papel higiênico 12 rolos', 21.9, 18.9, null],
  ];
  for (const m of mercados) if (!E.mercados.some((x) => x.id === m.id)) E.mercados.push(m);
  const data = hoje();
  for (const [nome, ...valores] of tabela) {
    const p = garantirProduto(nome);
    p.exemplo = p.exemplo || !E.lista.some((i) => i.produtoId === p.id);
    valores.forEach((v, i) => { if (v) E.precos[p.id + '|' + mercados[i].id] = { v, d: data }; });
    if (['Arroz 5 kg', 'Feijão carioca 1 kg', 'Café 500 g', 'Leite integral 1 L', 'Óleo de soja 900 ml'].includes(nome) && !E.lista.some((i) => i.produtoId === p.id)) {
      E.lista.push({ produtoId: p.id, qtd: nome.startsWith('Leite') ? 6 : 1, exemplo: true });
    }
  }
  salvar();
  renderizarTudo();
  avisar('Exemplo carregado. Os preços são inventados.');
}

function apagarExemplo() {
  const ids = new Set(E.mercados.filter((m) => m.exemplo).map((m) => m.id));
  E.mercados = E.mercados.filter((m) => !m.exemplo);
  for (const k of Object.keys(E.precos)) if (ids.has(k.split('|')[1])) delete E.precos[k];
  E.lista = E.lista.filter((i) => !i.exemplo);
  const usados = new Set(Object.keys(E.precos).map((k) => k.split('|')[0]).concat(E.lista.map((i) => i.produtoId)));
  E.produtos = E.produtos.filter((p) => !p.exemplo || usados.has(p.id));
  salvar();
  renderizarTudo();
  avisar('Exemplo apagado.');
}

function renderizarAjustes() {
  mostrarLocal();
  $('#consumo').value = E.carro.consumo;
  $('#combCarro').value = E.carro.comb;
  $('#precoComb').value = E.carro.precoComb ? String(E.carro.precoComb).replace('.', ',') : '';
  $('#semCarro').checked = !!E.carro.semCarro;
  const auto = precoCombustivelConta(postosCarregados && postosCarregados.postos);
  $('#dicaPrecoComb').textContent = `Para a conta da ida e volta estou usando ${reais(auto.valor)} por litro: ${auto.origem}.`;
}

function renderizarTudo() {
  mostrarLocal();
  desenharChips();
  if (E.tela === 'combustivel') renderizarCombustivel();
  renderizarMercados();
  renderizarLista();
  renderizarAjustes();
}

function irPara(tela, focarBusca) {
  E.tela = tela;
  salvar();
  for (const s of document.querySelectorAll('.tela')) s.hidden = s.id !== 'tela-' + tela;
  for (const b of document.querySelectorAll('.abas button')) b.classList.toggle('ativa', b.dataset.tela === tela);
  window.scrollTo(0, 0);
  animar($('#tela-' + tela), [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 240 });
  if (tela === 'combustivel') renderizarCombustivel();
  if (tela === 'ajustes') renderizarAjustes();
  if (tela === 'lista') renderizarLista();
  if (tela === 'mercados') renderizarMercados();
  if (focarBusca) { $('#formBuscaLocal').hidden = false; $('#buscaLocal').focus(); }
}

function exportar() {
  const dados = { app: 'pechincha', versao: 1, exportado: new Date().toISOString(), mercados: E.mercados, produtos: E.produtos, precos: E.precos, lista: E.lista };
  const blob = new Blob([JSON.stringify(dados, null, 1)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `pechincha-${hoje()}.json` });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

async function importar(arquivo) {
  try {
    const dados = JSON.parse(await arquivo.text());
    if (!dados || dados.app !== 'pechincha') throw new Error();
    const mapaProd = {};
    for (const p of dados.produtos || []) {
      if (!p || typeof p.nome !== 'string') continue;
      mapaProd[p.id] = garantirProduto(p.nome).id;
    }
    let novosMerc = 0;
    for (const m of dados.mercados || []) {
      if (!m || typeof m.nome !== 'string' || E.mercados.some((x) => x.id === m.id)) continue;
      E.mercados.push({ id: String(m.id), nome: m.nome.slice(0, 80), endereco: String(m.endereco || '').slice(0, 120), lat: Number.isFinite(m.lat) ? m.lat : null, lng: Number.isFinite(m.lng) ? m.lng : null });
      novosMerc++;
    }
    let novosPrecos = 0;
    for (const [k, v] of Object.entries(dados.precos || {})) {
      const [pid, mid] = k.split('|');
      if (!mapaProd[pid] || !E.mercados.some((m) => m.id === mid) || !v || !Number.isFinite(v.v) || !/^\d{4}-\d{2}-\d{2}$/.test(v.d)) continue;
      const chave = mapaProd[pid] + '|' + mid;
      if (!E.precos[chave] || E.precos[chave].d < v.d) { E.precos[chave] = { v: v.v, d: v.d }; novosPrecos++; }
    }
    salvar();
    renderizarTudo();
    avisar(`Pronto: ${novosMerc} mercados e ${novosPrecos} preços novos.`);
  } catch (_) {
    avisar('Esse arquivo não é um backup do Pechincha.');
  }
}

function ligarEventos() {
  for (const b of document.querySelectorAll('.abas button')) b.addEventListener('click', () => irPara(b.dataset.tela));
  $('#btnLocal').addEventListener('click', () => irPara('ajustes'));
  $('#btnGps').addEventListener('click', usarGps);
  $('#btnBuscarLocal').addEventListener('click', () => { $('#formBuscaLocal').hidden = false; $('#buscaLocal').focus(); });
  $('#formBuscaLocal').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const q = $('#buscaLocal').value.trim();
    if (!q) return;
    const ul = $('#resultadosLocal');
    ul.replaceChildren(h('li', { class: 'carregando', text: 'Buscando...' }));
    try {
      const r = await nominatim.buscar(q);
      ul.replaceChildren(...(r.length ? r.map((x) => h('li', {}, h('button', { type: 'button', onclick: () => {
        ul.replaceChildren(); $('#formBuscaLocal').hidden = true; definirLocal(localDeEndereco(x.lat, x.lon, x.address));
      } }, x.display_name))) : [h('li', { class: 'dica', text: 'Não achei esse endereço. Tente com a cidade junto.' })]));
    } catch (_) {
      ul.replaceChildren(h('li', { class: 'dica', text: 'A busca de endereço não respondeu agora. Tente de novo daqui a pouco ou use o GPS.' }));
    }
  });
  $('#litros').addEventListener('input', () => { E.litros = lerNumero($('#litros').value) || 1; salvar(); renderizarCombustivel(true); });
  $('#btnMapaComb').addEventListener('click', () => {
    const div = $('#mapaComb');
    div.hidden = !div.hidden;
    $('#btnMapaComb').textContent = div.hidden ? 'Ver no mapa' : 'Esconder mapa';
    if (!div.hidden && E.local && ultimoComb) desenharMapaComb(ultimoComb.ordenados.filter((p) => p.pos), ultimoComb.melhor);
  });
  $('#formPreco').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const mercId = $('#precoMercado').value;
    const valor = lerNumero($('#precoValor').value);
    if (!mercId) { abrirNovoMercado(); return; }
    if (!Number.isFinite(valor) || valor <= 0) { avisar('Digite o preço, por exemplo 5,99.'); return; }
    if (!E.mercados.some((m) => m.id === mercId)) {
      const loja = (lojasPerto() || []).find((l) => l.id === mercId);
      if (!loja) { avisar('Escolha o mercado de novo.'); return; }
      garantirMercado(loja);
    }
    const p = garantirProduto($('#precoProduto').value);
    p.exemplo = false;
    E.precos[p.id + '|' + mercId] = { v: Math.round(valor * 100) / 100, d: hoje() };
    salvar();
    $('#precoProduto').value = '';
    $('#precoValor').value = '';
    $('#precoProduto').focus();
    renderizarMercados();
    renderizarComparacao();
    avisar(`${p.nome}: ${reais(valor)} anotado.`);
  });
  $('#btnNovoMercado').addEventListener('click', () => abrirNovoMercado());
  $('#btnNota').addEventListener('click', abrirLeitorNota);
  $('#btnMapaMerc').addEventListener('click', () => {
    const div = $('#mapaMerc');
    div.hidden = !div.hidden;
    $('#btnMapaMerc').textContent = div.hidden ? 'Ver no mapa' : 'Esconder mapa';
    if (!div.hidden) renderizarPerto();
  });
  $('#formLista').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const nome = $('#listaProduto').value.trim();
    if (!nome) return;
    const p = garantirProduto(nome);
    p.exemplo = false;
    const qtd = Math.max(0.1, lerNumero($('#listaQtd').value) || 1);
    const ja = E.lista.find((i) => i.produtoId === p.id);
    if (ja) ja.qtd = qtd; else E.lista.push({ produtoId: p.id, qtd });
    salvar();
    $('#listaProduto').value = '';
    $('#listaQtd').value = 1;
    $('#listaProduto').focus();
    atualizarDatalist();
    renderizarLista();
  });
  $('#consumo').addEventListener('change', () => { E.carro.consumo = Math.max(1, lerNumero($('#consumo').value) || 10); salvar(); renderizarAjustes(); });
  $('#combCarro').addEventListener('change', () => { E.carro.comb = $('#combCarro').value; salvar(); renderizarAjustes(); });
  $('#precoComb').addEventListener('change', () => { const v = lerNumero($('#precoComb').value); E.carro.precoComb = Number.isFinite(v) && v > 0 ? v : null; salvar(); renderizarAjustes(); });
  $('#semCarro').addEventListener('change', () => { E.carro.semCarro = $('#semCarro').checked; salvar(); });
  $('#btnExportar').addEventListener('click', exportar);
  $('#importar').addEventListener('change', (ev) => { const f = ev.target.files[0]; if (f) importar(f); ev.target.value = ''; });
  $('#btnApagar').addEventListener('click', () => { $('#confirmaApagar').hidden = false; });
  $('#btnApagarNao').addEventListener('click', () => { $('#confirmaApagar').hidden = true; });
  $('#btnApagarSim').addEventListener('click', () => {
    const local = E.local; const carro = E.carro;
    E = estadoInicial(); E.local = local; E.carro = carro; E.tela = 'ajustes';
    salvar(); $('#confirmaApagar').hidden = true; renderizarTudo(); avisar('Tudo apagado.');
  });
  $('#painelFechar').addEventListener('click', fecharPainel);
  $('#painel').addEventListener('click', (ev) => { if (ev.target.id === 'painel') fecharPainel(); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !$('#painel').hidden) fecharPainel(); });
  for (const id of ['listaPostos', 'combResumo', 'listaPerto', 'listaMercados', 'itensLista', 'comparacao']) vigiarEntradas(document.getElementById(id));
  $('#cartaoApp').hidden = window.matchMedia('(display-mode: standalone)').matches || /iPhone|iPad|iPod/.test(navigator.userAgent) || document.referrer.startsWith('android-app://');
}

ligarEventos();
mostrarLocal();
desenharChips();
atualizarDatalist();
irPara(E.tela || 'combustivel');

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
