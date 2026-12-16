# Histórico de mudanças

Todas as mudanças relevantes do Hub ficam registradas aqui, da mais recente para a mais antiga. O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).

## [Não publicado]

### Adicionado
- Vendas na nuvem: as vendas anotadas na lupa vão para a planilha "Hub Track&Field: vendas anotadas" (criada pelo script no Drive da conta dona) e aparecem em todos os celulares da loja, protegidas pela senha da loja (propriedade `SENHA_LOJA` do Apps Script), digitada uma vez em cada celular. Cada mudança fica numa fila no aparelho e sobe sozinha quando houver internet, mesmo depois de fechar o site. A lista se atualiza a cada 20 s com a lupa aberta.
- "Lançadas nos últimos 3 dias", no fim da aba Pendentes, com "Voltar para pendentes" para desfazer um lançamento marcado por engano, de qualquer celular. Lançar não apaga mais a venda: só muda o status na planilha.
- `doPost` no Apps Script (`salvarVenda`, `marcarVenda`, `vendas`) e `HUB.enviar` no site: as vendas vão por POST, com os dados no corpo, nunca na URL.
- Anotar venda: na aba Soma, o botão "Anotar venda" guarda os itens (quantidade, código TF, cor e tamanho) com os dados do cliente (só CPF se já tem cadastro; CPF, nome completo, telefone com DDD, CEP, número e complemento se é novo), com conferência de CPF, telefone e CEP.
- Aba Pendentes na lupa: lista as vendas anotadas para lançar; "Marcar como lançada" tira da lista (com desfazer) e apaga os dados do aparelho. As vendas ficam só no aparelho, sem ir para o servidor.
- O endereço antigo do Hub (Apps Script) agora mostra "O Hub mudou de endereço" com o botão para o site novo.
- Site do Hub no GitHub Pages (`web/`, publicado pelo workflow `publicar-site.yml` junto com `midia/`): mesma vitrine, sem a faixa do Google, carregando mais rápido e com a câmera liberada. Os links vêm da API do Apps Script e ficam guardados no aparelho para a vitrine abrir na hora.
- Lupa com dois modos. Consulta: como antes. Soma: cada código bipado ou digitado entra numa lista com o total, quantidade (− e +), remover com desfazer, limpar com confirmação, economia quando há promoção e a soma guardada no aparelho.
- Leitor de código de barras ao vivo na lupa (câmera traseira, bipe e vibração; o mesmo código só conta de novo depois de sair da câmera), no lugar da foto do código.
- API em JSON no Apps Script (`?acao=links` e `?acao=produto&q=...`), para o site do Hub no GitHub Pages.
- Consulta de produtos: a lupa no canto da fachada (ou a tecla `/`) busca no site da TF por EAN, código TF (com ou sem a cor) ou parte do nome, e mostra foto, nome, código TF, número e nome da cor, preço e, em promoção, preço cheio e desconto. O código de barras pode ser lido de uma foto tirada pelo celular. A busca roda em `buscarProduto` (`src/Code.gs`), com cache de 10 minutos; exige autorizar uma vez a permissão de serviço externo (função `autorizarConsulta`).
- Telas mais largas que a vitrine: as laterais deixam de ser cinza e continuam a cena com o próprio render, espelhado e desfocado, com as bordas da vitrine se dissolvendo nele (também durante as transições).
- O nome do link fica num adesivo jateado, uma placa fosca no vidro, para não se misturar com o manequim vizinho. No celular a placa envolve só o texto, mais compacta, para não cobrir a cabeça do manequim.
- `3d/renderizar_maxima.sh`: toda a vitrine em qualidade máxima na placa de vídeo (paradas em 2400x1800 com 512 amostras, transições em 1600x1200 com 128 amostras e desfoque de movimento).
- `3d/verificar.sh`: confere Python, Pillow, ffmpeg, texturas e placa de vídeo antes de renderizar.
- `docs/render-no-pc.md`: o que instalar no PC e o pedido pronto para o Claude local renderizar e publicar.

### Alterado
- As vendas anotadas na versão que guardava só no aparelho sobem para a nuvem na primeira vez que o celular entra com a senha da loja.
- Trocar de aba na lupa não abre mais o teclado no celular: o campo só recebe o foco sozinho no computador.
- O bipe do leitor toca no instante em que o código é lido, sem esperar a busca do produto; produto não encontrado toca o som de erro.
- Mídias da vitrine publicadas junto com o site (`midia/`), sem o jsDelivr nem o hash fixo em `MIDIA`.
- `docs/render-no-pc.md`: depois do render basta commit e push; o site publica as mídias sozinho.
- Os scripts de render acham o Python do venv também no Windows (`3d/ambiente.sh`) e aceitam tamanho, amostras e desfoque por variáveis (`LARGURA`, `ALTURA`, `AMOSTRAS`, `DESFOQUE`).
- `exportar_midia.py` limita as imagens da página a 1920 px de largura.
- O logo em relevo da parede foi desligado (`LOGO_EM_RELEVO` em `vitrine.py`): ficava atrás do nome do link. Vale a partir do próximo render.
- Mídias da página refeitas em qualidade máxima na placa de vídeo (RTX 3060 com OptiX, 145 min, já sem o logo em relevo): paradas em 2400x1800 com 512 amostras (imagens de 1920x1440 na página) e transições em 1600x1200 com 128 amostras e desfoque de movimento. `MIDIA` em `src/Index.html` aponta para o commit dessas mídias; README e folha de prévia (`docs/previa/vitrine-3d-paradas.jpg`) atualizados.

## [2.0.0] - 2026-10-15

### Adicionado
- `vitrine.py --dispositivo` (ou variável `DISPOSITIVO`): renderiza na placa de vídeo (OptiX, CUDA, HIP, Metal ou oneAPI), com volta automática para a CPU. README com o passo a passo para renderizar em outro computador.
- Fase 3: a página mostra os renders 3D da vitrine no lugar das fotos, com travelling em vídeo entre produtos vizinhos (ida e volta) e fade nos saltos maiores ou com "reduzir movimento".
- `vitrine.py --transicao` e `3d/renderizar_transicoes.sh`: travelling de câmera entre paradas, 23 quadros renderizados a 24 quadros/s (`--so-pares` completa uma transição já feita com 12 quadros). Vídeos em MP4 (H.264) e WebM (VP9); a página usa o formato que o navegador toca.
- Pasta `midia/` com as imagens WebP das paradas e os vídeos das transições, servida pelo jsDelivr a partir de um commit fixo do repositório; `3d/exportar_midia.py` gera as imagens.
- A vitrine no computador fica no máximo 1,8 vez mais larga que alta, para os renders não cortarem a cabeça dos manequins em telas largas.
- Manequins feminino e masculino realistas gerados do MakeHuman (MPFB 2, CC0), com braços relaxados e cabeça lisa sem rosto (`3d/gerar_manequins.py`, `3d/modelos/`).
- Produtos de todas as paradas (`3d/produtos.py`): casaco PowerCool, camiseta ThermoDry Gota, shorts Laser, jaqueta Winter acolchoada e camiseta Sports nos manequins; Mala Duffel Matelassê, Mala Trip e garrafa Urban nos cubos.
- Câmera por parada: corpo inteiro nos manequins, lente mais longa na altura do produto nos cubos.
- `3d/renderizar_todas.sh` renderiza as 8 paradas e gera os recortes.
- Renders das 8 paradas em 1600x1200, com recortes `.webp` para computador e celular, e folha de prévia em `docs/previa/vitrine-3d-paradas.jpg`.
- Fase 2: vitrine 3D montada por script no Blender (`3d/vitrine.py`), com fachada, ripado, letreiro, vidro, piso de madeira, parede com logo em relevo, spots e 8 paradas entre manequins e cubos.
- Render de teste da parada 1 e recortes para computador e celular (`3d/recortes.py`).
- Script para baixar as texturas CC0 do Poly Haven (`3d/baixar_texturas.sh`) e fonte Outfit com a licença OFL.
- Repositório versionado, com o código do Apps Script em `src/`.
- Envio para o Apps Script com o clasp (`npm run publicar`) e publicação automática pelo GitHub Actions a cada mudança em `src/` na `main`. Sem o segredo `CLASPRC_JSON`, o workflow avisa e não publica.
- Manifesto `appsscript.json`, que publica o app da Web para qualquer pessoa, sem login.
- Implantação do app da Web criada; o ID fica em `package.json` (`config.deploymentId`).
- O `Code.gs` abre a planilha pelo ID quando o script não está vinculado a ela.

### Alterado
- Cada link escolhe o produto da vitrine pela coluna Produto da planilha (ou pela posição). As colunas Expositor e Imagem saíram da planilha e do `Code.gs`.
- O repositório passou a ser público, para o jsDelivr servir as mídias.
- O manequim feito por esqueleto simples foi substituído pelos manequins do MakeHuman; a haste entre as pernas saiu da base.
- Cache da lista de links reduzido de 5 minutos para 1 minuto, porque o script é independente e o gatilho de edição da planilha não dispara.

### Removido
- `3d/recortes.py` e os recortes de computador e celular: a página recorta o render 4:3 na hora.

## [1.0.0] - 2026-10-14

### Adicionado
- Fase 1 do Hub: fachada com ripado e letreiro, vitrine com 8 paradas (manequins e cubos), transição com profundidade entre fundo, produtos e vidro, e barra com todos os links.
- Navegação por setas, teclado, roda do mouse, arrastar e deslizar no celular.
- Leitura dos links da planilha **Hub Track&Field: links**, com cache de 5 minutos e atualização imediata ao editar a planilha.
- Esboço do conceito visual em `docs/conceito/storyboard.html`.
