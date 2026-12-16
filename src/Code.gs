/**
 * Hub da equipe Track&Field: servidor de dados do site (https://lucasfranco-dev.github.io/hub-trackfield/).
 *
 * Responde em JSON com os links da aba "Links" desta planilha e com a consulta de produtos no
 * site da TF (GET), e guarda as vendas anotadas na lupa numa planilha própria, protegidas pela
 * senha da loja (POST). Sem ?acao, mostra a página que leva ao endereço novo do Hub.
 * Publicar em: Implantar > Nova implantação > App da Web
 *   Executar como: Eu  |  Quem pode acessar: Qualquer pessoa
 */

// Planilha "Hub Track&Field: links". Usada quando o script não está vinculado a ela.
const ID_PLANILHA = '1eSkaq6dsmBnoYOXWYdMJFE7LAEQMngrRszZE_ed4OUE';
const ABA_LINKS = 'Links';
const CHAVE_CACHE = 'links-v2';
// Edições na planilha aparecem no Hub em até 1 minuto.
const CACHE_SEGUNDOS = 60;

// Cabeçalhos aceitos (sem acento, minúsculos) para cada campo.
const COLUNAS = {
  ordem: 'ordem',
  ativo: 'ativo',
  nome: 'nome',
  categoria: 'categoria',
  descricao: 'descricao',
  url: 'url',
  produto: 'produto',
};

/**
 * Com ?acao=..., responde em JSON para o site do Hub no GitHub Pages:
 *   ?acao=links              -> { links: [...] }
 *   ?acao=produto&q=<busca>  -> { consulta, produtos: [...] }  (EAN, código TF ou nome)
 * Erros voltam como { erro: "mensagem" }. Sem acao, mostra o aviso do endereço novo.
 */
function doGet(e) {
  const acao = e && e.parameter && e.parameter.acao;
  if (acao) return responderJson_(acao, e.parameter);
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Hub Track&Field')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function responderJson_(acao, parametros) {
  let resposta;
  try {
    if (acao === 'links') resposta = { links: lerLinks_() };
    else if (acao === 'produto') resposta = buscarProduto(parametros.q);
    else throw new Error('Ação desconhecida: ' + acao);
  } catch (erro) {
    resposta = { erro: erro.message };
  }
  return json_(resposta);
}

function json_(resposta) {
  return ContentService.createTextOutput(JSON.stringify(resposta)).setMimeType(ContentService.MimeType.JSON);
}

/** Só dispara se o script estiver vinculado à planilha: limpa o cache na hora. */
function onEdit() {
  CacheService.getScriptCache().remove(CHAVE_CACHE);
}

/** Pode ser executado pelo editor para forçar a atualização. */
function limparCache() {
  CacheService.getScriptCache().remove(CHAVE_CACHE);
}

function lerLinks_() {
  const cache = CacheService.getScriptCache();
  const salvo = cache.get(CHAVE_CACHE);
  if (salvo) return JSON.parse(salvo);

  const planilha = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(ID_PLANILHA);
  const aba = planilha.getSheetByName(ABA_LINKS);
  if (!aba) throw new Error('Crie uma aba chamada "' + ABA_LINKS + '" na planilha.');

  const [cabecalho, ...linhas] = aba.getDataRange().getValues();
  const col = indexarColunas_(cabecalho);

  const links = linhas
    .map((linha) => ({
      ordem: Number(linha[col.ordem]) || 999,
      ativo: linha[col.ativo] === true || /^(sim|s|x|true)$/i.test(String(linha[col.ativo]).trim()),
      nome: texto_(linha[col.nome]),
      categoria: texto_(linha[col.categoria]),
      descricao: texto_(linha[col.descricao]),
      url: texto_(linha[col.url]),
      produto: texto_(linha[col.produto]),
    }))
    .filter((l) => l.ativo && l.nome && /^https?:\/\//i.test(l.url))
    .sort((a, b) => a.ordem - b.ordem)
    .map(({ ordem, ativo, ...link }) => link);

  cache.put(CHAVE_CACHE, JSON.stringify(links), CACHE_SEGUNDOS);
  return links;
}

function indexarColunas_(cabecalho) {
  const normalizado = cabecalho.map((c) =>
    String(c).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  );
  const col = {};
  Object.keys(COLUNAS).forEach((campo) => {
    col[campo] = normalizado.indexOf(COLUNAS[campo]);
  });
  ['nome', 'url', 'ativo'].forEach((obrigatorio) => {
    if (col[obrigatorio] === -1) {
      throw new Error('A aba "' + ABA_LINKS + '" precisa de uma coluna "' + obrigatorio + '".');
    }
  });
  return col;
}

function texto_(valor) {
  return valor === undefined || valor === null ? '' : String(valor).trim();
}


// ---------------------------------------------------------------- consulta de produtos

const SITE_TF = 'https://www.tf.com.br';
const CONSULTA_CACHE_SEGUNDOS = 600;
const CONSULTA_MAX_RESULTADOS = 12;

/**
 * Consulta de produtos da lupa do Hub (chamada pelo site com ?acao=produto&q=...).
 * Aceita EAN (só números), código TF (com ou sem a cor, ex.: TF041024 ou TF041024-0003)
 * ou parte do nome. Usa a busca do site tf.com.br, que a página não pode chamar direto
 * (o navegador bloqueia por CORS), e devolve só o que a tela mostra.
 */
function buscarProduto(consulta) {
  const termo = String(consulta || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (termo.length < 2) throw new Error('Digite pelo menos 2 caracteres.');
  const ean = /^\d{8,14}$/.test(termo) ? termo : null;

  const cache = CacheService.getScriptCache();
  const chave = 'produto:' + termo.toLowerCase();
  const salvo = cache.get(chave);
  if (salvo) return JSON.parse(salvo);

  let produtos = buscarNoSite_('/api/io/_v/api/intelligent-search/product_search/?count=' + CONSULTA_MAX_RESULTADOS +
                               '&query=' + encodeURIComponent(termo), 'products');
  if (ean) {
    // A busca do site é aproximada; para EAN vale só o produto que tem exatamente esse código.
    produtos = produtos.filter((p) => (p.items || []).some((i) => i.ean === ean));
    if (!produtos.length) {
      produtos = buscarNoSite_('/api/catalog_system/pub/products/search?fq=alternateIds_Ean:' + ean, null);
    }
  }
  const resultado = {
    consulta: termo,
    produtos: produtos.map((p) => resumirProduto_(p, ean)).filter(Boolean).slice(0, CONSULTA_MAX_RESULTADOS),
  };
  cache.put(chave, JSON.stringify(resultado), CONSULTA_CACHE_SEGUNDOS);
  return resultado;
}

function buscarNoSite_(caminho, campo) {
  const resposta = UrlFetchApp.fetch(SITE_TF + caminho, {
    muteHttpExceptions: true,
    headers: { Accept: 'application/json' },
  });
  if (resposta.getResponseCode() !== 200) {
    throw new Error('O site da TF não respondeu agora. Tente de novo em instantes.');
  }
  const dados = JSON.parse(resposta.getContentText());
  return (campo ? dados[campo] : dados) || [];
}

/** Reduz um produto do site ao que a consulta mostra. Com EAN, usa o tamanho daquele código. */
function resumirProduto_(produto, ean) {
  const itens = produto.items || [];
  const oferta = (item) => ((item.sellers || [])[0] || {}).commertialOffer || {};
  const item = ean
    ? itens.find((i) => i.ean === ean)
    : itens.find((i) => oferta(i).AvailableQuantity > 0) || itens[0];
  if (!item) return null;

  const ref = texto_(produto.productReference);
  const partes = /^(.+)-(\d{3,4})$/.exec(ref);
  const imagem = texto_(((item.images || [])[0] || {}).imageUrl)
    .replace(/(\/arquivos\/ids\/\d+)(-\d+-\d+)?\/.*/, '$1-400-559');
  const link = texto_(produto.link);
  const precos = produto.priceRange || {};
  let preco = Number(oferta(item).Price) || 0;
  let precoCheio = Number(oferta(item).ListPrice) || 0;
  if (!preco && precos.sellingPrice) {
    preco = precos.sellingPrice.lowPrice || 0;
    precoCheio = (precos.listPrice || {}).lowPrice || preco;
  }

  return {
    nome: texto_(produto.productName),
    referencia: ref,
    modelo: partes ? partes[1] : ref,
    corCodigo: partes ? partes[2] : '',
    corNome: tituloCor_(nomeDaCor_(item)),
    corHex: variacao_(item, 'COR HEX'),
    tamanho: ean ? variacao_(item, 'TAMANHO') : '',
    ean: texto_(item.ean),
    imagem: /^https:\/\/trackfield\.vtexassets\.com\//.test(imagem) ? imagem : '',
    link: /^https?:\/\//.test(link) ? link : SITE_TF + link,
    preco: preco,
    precoCheio: Math.max(precoCheio, preco),
    disponivel: itens.some((i) => oferta(i).AvailableQuantity > 0),
  };
}

// O nome do item no site é "Cor - Tamanho" (ex.: "Azul Noturno - UNICO"): a cor exata da TF.
// "CORES E ESTAMPAS" traz só a cor genérica (ex.: "AZUL") e fica como reserva.
function nomeDaCor_(item) {
  const tamanho = variacao_(item, 'TAMANHO');
  const nome = texto_(item.name);
  if (tamanho && nome.endsWith(' - ' + tamanho)) return nome.slice(0, -(' - ' + tamanho).length);
  return variacao_(item, 'CORES E ESTAMPAS') || nome;
}

function variacao_(item, nome) {
  const valor = item[nome] || ((item.variations || []).find((v) => v.name === nome) || {}).values;
  return texto_(Array.isArray(valor) ? valor[0] : valor);
}

function tituloCor_(cor) {
  return cor.toLowerCase().replace(/(^|[\s/-])(\p{L})/gu, (_, sep, letra) => sep + letra.toUpperCase());
}

/** Rode uma vez no editor do Apps Script para autorizar a consulta ao site da TF. */
function autorizarConsulta() {
  const r = buscarProduto('7909563108891');
  Logger.log('Consulta autorizada: ' + (r.produtos[0] ? r.produtos[0].nome : 'sem resultado'));
}


// ---------------------------------------------------------------- vendas anotadas
//
// As vendas anotadas na lupa ficam na planilha "Hub Track&Field: vendas anotadas", criada
// pelo próprio script no Drive da conta dona e só dela. Como o site é público, toda ação de
// vendas exige a senha da loja (propriedade SENHA_LOJA do script) e chega por POST, com os
// dados no corpo: CPF, nome e endereço nunca vão na URL. Nada disso vai para logs.

const ABA_VENDAS = 'Vendas';
const NOME_PLANILHA_VENDAS = 'Hub Track&Field: vendas anotadas';
const PROP_SENHA = 'SENHA_LOJA';
const PROP_PLANILHA_VENDAS = 'ID_PLANILHA_VENDAS';
// Vendas lançadas há menos que isso voltam na lista, para dar para desfazer em qualquer celular.
const DIAS_LANCADAS = 3;
const STATUS_PENDENTE = 'Pendente';
const STATUS_LANCADA = 'Lançada';
const CABECALHO_VENDAS = ['ID', 'Anotada em', 'Status', 'Lançada em', 'Cliente', 'CPF', 'Nome', 'Telefone',
  'CEP', 'Número', 'Complemento', 'Itens', 'Total', 'Dados'];
const V = { id: 0, criada: 1, status: 2, lancada: 3, dados: 13 };

/**
 * Ações de vendas, chamadas pelo site com POST (corpo em texto, JSON):
 *   { acao: 'vendas', senha }                        -> { vendas: [...] } pendentes e lançadas recentes
 *   { acao: 'salvarVenda', senha, venda }            -> { venda }  (mesmo id de novo não duplica)
 *   { acao: 'marcarVenda', senha, id, lancada }      -> { venda }  (lancada=false volta para pendentes)
 * Erros voltam como { erro, codigo }; codigo 'senha' ou 'sem-senha' quando a senha não confere.
 */
function doPost(e) {
  let resposta;
  try {
    let pedido;
    try { pedido = JSON.parse((e && e.postData && e.postData.contents) || ''); } catch (x) { pedido = null; }
    if (!pedido || typeof pedido !== 'object') throw new Error('Pedido inválido.');
    conferirSenha_(pedido.senha);
    if (pedido.acao === 'vendas') resposta = { vendas: listarVendas_() };
    else if (pedido.acao === 'salvarVenda') resposta = { venda: salvarVenda_(pedido.venda) };
    else if (pedido.acao === 'marcarVenda') resposta = { venda: marcarVenda_(pedido.id, pedido.lancada === true) };
    else throw new Error('Ação desconhecida.');
  } catch (erro) {
    resposta = { erro: erro.message, codigo: erro.codigo || '' };
  }
  return json_(resposta);
}

function falha_(mensagem, codigo) {
  const erro = new Error(mensagem);
  erro.codigo = codigo;
  return erro;
}

function conferirSenha_(senha) {
  const certa = PropertiesService.getScriptProperties().getProperty(PROP_SENHA);
  if (!certa) throw falha_('A senha da loja ainda não foi criada no Apps Script (propriedade SENHA_LOJA).', 'sem-senha');
  if (String(senha || '').trim() !== certa.trim()) {
    Utilities.sleep(1200);  // atrasa quem tenta adivinhar
    throw falha_('Senha da loja errada.', 'senha');
  }
}

/** Aba "Vendas" da planilha de vendas. Cria a planilha na primeira venda. */
function abaVendas_() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty(PROP_PLANILHA_VENDAS);
  if (!id) {
    const trava = LockService.getScriptLock();
    trava.waitLock(20000);
    try {
      id = props.getProperty(PROP_PLANILHA_VENDAS);
      if (!id) {
        const nova = SpreadsheetApp.create(NOME_PLANILHA_VENDAS);
        const aba = nova.getSheets()[0];
        aba.setName(ABA_VENDAS);
        aba.getRange(1, 1, 1, CABECALHO_VENDAS.length).setValues([CABECALHO_VENDAS]).setFontWeight('bold');
        aba.setFrozenRows(1);
        aba.hideColumns(V.dados + 1);
        id = nova.getId();
        props.setProperty(PROP_PLANILHA_VENDAS, id);
      }
    } finally {
      trava.releaseLock();
    }
  }
  const aba = SpreadsheetApp.openById(id).getSheetByName(ABA_VENDAS);
  if (!aba) throw new Error('A planilha de vendas perdeu a aba "' + ABA_VENDAS + '".');
  return aba;
}

function listarVendas_() {
  const aba = abaVendas_();
  const n = aba.getLastRow() - 1;
  if (n < 1) return [];
  const limite = Date.now() - DIAS_LANCADAS * 24 * 3600 * 1000;
  return aba.getRange(2, 1, n, CABECALHO_VENDAS.length).getValues()
    .map(vendaDaLinha_)
    .filter((v) => v && (v.status === 'pendente' || (v.lancadaEm && Date.parse(v.lancadaEm) >= limite)))
    .sort((a, b) => (a.criada < b.criada ? 1 : -1));
}

// A coluna Status manda: dá para lançar ou voltar uma venda direto na planilha também.
function vendaDaLinha_(linha) {
  let venda;
  try { venda = JSON.parse(linha[V.dados]); } catch (e) { return null; }
  if (!venda || !venda.id) return null;
  const lancada = String(linha[V.status]).trim().toLowerCase().indexOf('lan') === 0;
  venda.status = lancada ? 'lancada' : 'pendente';
  const quando = linha[V.lancada];
  // Lançada à mão na planilha, sem data em "Lançada em": não volta na lista de lançadas recentes.
  venda.lancadaEm = lancada && quando instanceof Date ? quando.toISOString() : '';
  return venda;
}

function linhaDaVenda_(venda) {
  const c = venda.cliente;
  const itens = venda.itens.map((i) =>
    i.qtd + '× ' + [i.modelo || i.referencia, [i.corCodigo, i.corNome].filter(Boolean).join(' '),
      i.tamanho ? 'Tam. ' + i.tamanho : ''].filter(Boolean).join(' · ') + ' (' + i.nome + ')').join('\n');
  const linha = [venda.id, new Date(venda.criada), STATUS_PENDENTE, '', c.cadastro ? 'Com cadastro' : 'Novo: cadastrar',
    c.cpf, c.nome, c.telefone, c.cep, c.numero, c.complemento, itens, venda.total, JSON.stringify(venda)];
  return linha.map(celula_);
}

// Texto que começa com = + - @ viraria fórmula na planilha.
function celula_(valor) {
  return typeof valor === 'string' && /^[=+\-@]/.test(valor) ? "'" + valor : valor;
}

function linhaDoId_(aba, id) {
  const n = aba.getLastRow() - 1;
  if (n < 1) return 0;
  const ids = aba.getRange(2, 1, n, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) return i + 2;
  return 0;
}

function salvarVenda_(bruta) {
  const venda = limparVenda_(bruta);
  const aba = abaVendas_();
  const trava = LockService.getScriptLock();
  trava.waitLock(20000);
  try {
    const existente = linhaDoId_(aba, venda.id);
    if (existente) {
      // Reenvio da mesma venda (o celular não recebeu a resposta): não duplica nem muda o status.
      return vendaDaLinha_(aba.getRange(existente, 1, 1, CABECALHO_VENDAS.length).getValues()[0]);
    }
    aba.appendRow(linhaDaVenda_(venda));
  } finally {
    trava.releaseLock();
  }
  venda.status = 'pendente';
  venda.lancadaEm = '';
  return venda;
}

function marcarVenda_(id, lancada) {
  id = String(id || '');
  const aba = abaVendas_();
  const trava = LockService.getScriptLock();
  trava.waitLock(20000);
  try {
    const linha = linhaDoId_(aba, id);
    if (!linha) throw falha_('Essa venda não está na planilha.', 'sem-venda');
    aba.getRange(linha, V.status + 1, 1, 2).setValues([[lancada ? STATUS_LANCADA : STATUS_PENDENTE, lancada ? new Date() : '']]);
    return vendaDaLinha_(aba.getRange(linha, 1, 1, CABECALHO_VENDAS.length).getValues()[0]);
  } finally {
    trava.releaseLock();
  }
}

/** Confere e limita o que o celular mandou: só os campos conhecidos, em tamanhos razoáveis. */
function limparVenda_(v) {
  if (!v || typeof v !== 'object') throw new Error('Venda inválida.');
  const txt = (x, max) => texto_(x).replace(/\s+/g, ' ').slice(0, max || 120);
  const num = (x) => Math.round((Number(x) || 0) * 100) / 100;
  const id = txt(v.id, 40);
  if (!/^[a-z0-9-]{6,40}$/.test(id)) throw new Error('Venda sem identificação.');
  const criada = Date.parse(v.criada);
  if (!criada) throw new Error('Venda sem data.');
  const c = v.cliente || {};
  const cpf = txt(c.cpf, 20);
  if (texto_(cpf).replace(/\D/g, '').length !== 11) throw new Error('CPF inválido na venda.');
  const itens = (Array.isArray(v.itens) ? v.itens : []).slice(0, 80).map((i) => ({
    qtd: Math.max(1, Math.min(999, Math.floor(Number(i.qtd) || 1))),
    nome: txt(i.nome), modelo: txt(i.modelo, 30), referencia: txt(i.referencia, 30),
    corCodigo: txt(i.corCodigo, 10), corNome: txt(i.corNome, 40), tamanho: txt(i.tamanho, 10),
    ean: /^\d{8,14}$/.test(texto_(i.ean)) ? texto_(i.ean) : '', preco: num(i.preco), precoCheio: num(i.precoCheio),
  }));
  if (!itens.length) throw new Error('Venda sem itens.');
  return {
    id: id,
    criada: new Date(criada).toISOString(),
    cliente: {
      cadastro: c.cadastro === true, cpf: cpf, nome: txt(c.nome), telefone: txt(c.telefone, 20),
      cep: txt(c.cep, 10), numero: txt(c.numero, 20), complemento: txt(c.complemento, 80),
    },
    itens: itens,
    total: num(itens.reduce((t, i) => t + i.preco * i.qtd, 0)),
  };
}

/** Rode no editor para ver o endereço da planilha de vendas (ela é criada na primeira venda). */
function planilhaDeVendas() {
  const id = PropertiesService.getScriptProperties().getProperty(PROP_PLANILHA_VENDAS);
  Logger.log(id ? 'https://docs.google.com/spreadsheets/d/' + id + '/edit' : 'Ainda não há vendas: a planilha é criada na primeira.');
}
