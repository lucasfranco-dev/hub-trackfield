// Configuração comum do site do Hub: o servidor de dados (Apps Script) e como falar com ele.
window.HUB = (function () {
  'use strict';

  // Implantação do Apps Script (a mesma de package.json, config.deploymentId).
  var API = 'https://script.google.com/macros/s/AKfycbxawbOdgqsfsxDmw7Tn0IR1l_76XcU93D5uxSl2q78mPSBlMnPn5A2DqqE8l1pIAR0bbQ/exec';

  // Pedidos sem cabeçalhos extras, para não disparar o preflight de CORS, que o Apps Script
  // não responde. Erros do servidor chegam como { erro: "mensagem", codigo }; o erro lançado
  // leva o `codigo` e, quando não houve conexão, `semRede: true`.
  function pedir(url, opcoes) {
    var controle = window.AbortController ? new AbortController() : null;
    var limite = setTimeout(function () { if (controle) controle.abort(); }, 25000);
    if (controle) opcoes.signal = controle.signal;
    return fetch(url, opcoes).then(function (r) {
      if (!r.ok) throw falha('O servidor do Hub não respondeu (erro ' + r.status + '). Tente de novo.', '', true);
      return r.json();
    }).then(function (dados) {
      if (dados && dados.erro) throw falha(dados.erro, dados.codigo || '', false);
      return dados;
    }).catch(function (e) {
      if (e && e.name === 'AbortError') throw falha('O servidor do Hub demorou para responder. Tente de novo.', '', true);
      if (e instanceof TypeError) throw falha('Sem conexão com o servidor do Hub. Verifique a internet.', '', true);
      // Página de erro do Google no lugar do JSON: falha passageira, tenta de novo depois.
      if (e instanceof SyntaxError) throw falha('O servidor do Hub respondeu com erro. Tente de novo.', '', true);
      throw e;
    }).finally(function () { clearTimeout(limite); });
  }

  function falha(mensagem, codigo, semRede) {
    var e = new Error(mensagem);
    e.codigo = codigo;
    e.semRede = semRede;
    return e;
  }

  // Leitura pública (links, produtos): GET com os parâmetros na URL.
  function api(acao, parametros) {
    var url = API + '?acao=' + encodeURIComponent(acao);
    Object.keys(parametros || {}).forEach(function (k) {
      url += '&' + encodeURIComponent(k) + '=' + encodeURIComponent(parametros[k]);
    });
    return pedir(url, {});
  }

  // Vendas: POST com o JSON no corpo (texto simples), para os dados do cliente nunca irem na URL.
  function enviar(acao, dados) {
    var corpo = JSON.stringify(Object.assign({ acao: acao }, dados || {}));
    return pedir(API, { method: 'POST', body: corpo });
  }

  return { API: API, api: api, enviar: enviar, CHAVE_LINKS: 'hub-links-v1' };
})();
