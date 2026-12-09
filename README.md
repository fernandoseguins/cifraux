# CifraUX — cifras para o culto

App web (funciona offline, no celular, tablet ou computador) para o ministério de louvor:
ver cifras, mudar o tom, montar o repertório do culto, planejar as **transições** entre as
músicas e receber **sugestões de harmonia** e **correções** da cifra.

## O que ele faz

**Músicas**
- Cole a cifra de qualquer site (acordes em cima da letra) ou em ChordPro (`[G]Santo [D]santo`).
- Detecta o tom automaticamente e reconhece notação brasileira (`7M`, `4`, `7(9)`, `º`, `m7(b5)`) e internacional.
- Transposição de ½ em ½ tom mantendo o alinhamento com a letra e escrevendo as notas corretamente para o tom (Bb em F, A# em E…).
- Capotraste: mostra as formas a tocar e indica (★) as posições com acordes abertos fáceis.
- Ver como **cifra**, **graus** (I, IV, vi…) ou **Nashville** (1, 4, 6m…) — ótimo para a banda trocar de tom na hora.
- Modo “Simplificar” (Am7(9) → Am) para quem está começando.
- Toque num acorde para ver as notas, o grau e a função no tom.
- “Salvar a cifra no novo tom” reescreve a cifra transposta.
- **Desenho dos acordes** no violão (respeitando o capo) e no teclado, ao tocar no acorde ou na aba “Acordes”.
- **Metrônomo** com o BPM da música, compassos 4/4, 3/4, 6/8 e 2/4, pulso visual, modo mudo e *tap tempo*.
- Atalhos para as partes (Intro, Refrão, Ponte…).
- Categorias (Adoração, Celebração, Ceia…) com filtro na biblioteca.
- **Compartilhar por link** (WhatsApp): quem abre o link importa a música, no tom que você está vendo.
- Imprimir / salvar PDF.

**Análise (painel ao lado da cifra)**
- **Correções:** acordes não reconhecidos (com palpite de correção), acordes fora do tom
  (com o acorde provável e botão “Trocar na cifra”), grafia (A# × Bb) e tom cadastrado diferente
  do que os acordes indicam. Cromatismos válidos são explicados em vez de marcados como erro:
  dominantes secundárias, empréstimos modais (bVII, bVI, iv menor), diminutos de passagem.
- **Harmonia:** ideias de rearmonização baseadas na própria música: ii–V–I, suspensão no V,
  dominantes secundárias, baixo caminhando/invertido, IV menor, ii no lugar do IV,
  tensões (add9, 7M, m7) e final bVI–bVII–I.
- **Campo & capo:** campo harmônico do tom (com sétimas e funções) e capotrastes sugeridos.

**Repertórios**
- Monte a ordem do culto, escolha o tom e capo de cada música e deixe observações (“refrão 2x”).
- Entre cada música aparece a **transição sugerida** (dificuldade, distância entre os tons e
  opções: dominante do novo tom, acorde pivô, ii–V–I, subida de ½/1 tom, bVI–bVII–I, nota comum/pad…),
  e um aviso quando o andamento (BPM) muda muito.
- “Copiar lista”: texto pronto para o WhatsApp.
- **Enviar repertório (link)**: a banda abre o link e recebe o repertório com todas as cifras e tons.
- **Imprimir / PDF** do repertório inteiro, uma música por página, já nos tons e capos do culto.

**Modo culto**
- Tela cheia escura, fonte grande, tela sempre acesa.
- Próxima/anterior com as setas, deslizando o dedo ou pedal Bluetooth (setas ←/→); `S` liga a rolagem automática.
- No fim de cada música mostra a próxima e a transição já no tom certo.
- Atalhos para as partes da música e metrônomo no menu ⚙.

Os dados ficam salvos no próprio aparelho. Use **Exportar/Importar backup** na tela de músicas para levar para outro aparelho.

## Experiência (v3)

- **Celular:** barra de navegação embaixo (Músicas · ▶ Culto · Repertórios); na música, a barra de tom/capo fica fixa ao rolar e a análise abre num painel que sobe da parte de baixo.
- **O que mostrar:** *Tudo*, *Só acordes* (instrumentistas) ou *Só letra* (vocal), no botão **Aa**.
- **Tons por ministro:** salve o tom de cada cantor na música; no repertório informe o ministro e use os tons dele com um toque.
- **Desfazer:** correções, troca de tom, exclusões e remoções mostram um aviso com “Desfazer”.
- **Modo culto:** toque embaixo/em cima da tela para virar a página; no fim da música o pedal (↓/PageDown) já leva para a próxima; lista rápida de músicas tocando no título; relógio; **modo páginas** em colunas lado a lado (ótimo no tablet deitado).
- **Repertório:** arraste ⋮⋮ para reordenar, busca para adicionar músicas, “▶” para começar o culto de qualquer música, duplicar repertório, resumo das transições difíceis.
- **Músicas:** cartão do próximo culto, ordenar por A–Z/editadas/tocadas.
- **Editor:** ao colar a cifra de um site, limpa linhas de interface e já pega o tom; aba de prévia.

## Rodando

```bash
npm install
npm run dev      # desenvolvimento em http://localhost:5173
npm test         # testes do núcleo musical
npm run build    # gera a versão final em dist/
```

### Publicar (GitHub Pages)

O workflow `.github/workflows/deploy.yml` publica a cada push na `main`.
Ative em **Settings → Pages → Source: GitHub Actions**. Depois é só abrir o link no celular
e “Adicionar à tela inicial” para usar como app (funciona offline depois do primeiro acesso).

## Estrutura

```
src/music/theory.ts       notas, tons, acordes, transposição e grafia
src/music/sheet.ts        leitura da cifra (texto e ChordPro) e renderização alinhada
src/music/analysis.ts     detecção de tom, graus, correções e sugestões de harmonia
src/music/transitions.ts  transições entre tons
src/pages/                telas (Músicas, Editor, Música, Repertórios, Modo culto)
src/components/           cifra, controles, painel de análise, transições
src/state/store.ts        armazenamento local + backup
```

## Banda conectada (vários celulares)

- **Banda** (menu inferior): crie uma banda e envie o código/link para a equipe, ou entre com o código de 6 letras.
- Cifras e repertórios ficam **iguais em todos os aparelhos**: o que alguém cria, edita ou apaga aparece para os outros (funciona offline e envia quando a internet volta). As músicas de exemplo não são enviadas.
- **No culto**: quem conduz abre o Modo culto, toca em 📡 → **Conduzir a banda**. Nos outros celulares aparece “Acompanhar”: a tela vai sozinha para a mesma música, no mesmo tom, e acompanha a rolagem do líder. Trocar de música manualmente solta o acompanhamento.
- Tecnologia: Firebase Firestore (regras em `firestore.rules`). Para testar localmente: `npx firebase-tools emulators:start --only firestore --project demo-cifraux` e `VITE_FIRESTORE_EMULATOR=127.0.0.1:8080 npm run dev`.

## Busca automática de cifras

Na tela **Nova cifra** (ou ao buscar uma música que não está na biblioteca), o app procura a música
no Cifra Club e no Cifras, traz a primeira versão para o editor e mostra a prévia: você confere e toca em
**Salvar**. Dá para trocar por outra versão da lista ou colar o link de uma cifra específica.

Isso usa um pequeno servidor gratuito na Cloudflare (`worker/cifra-worker.js`), porque o navegador não deixa
o app ler páginas de outros sites. Ele só lê páginas desses dois sites, uma música por vez, quando alguém pede.

**Publicar o servidor (uma vez):**
1. Crie uma conta grátis em https://dash.cloudflare.com/sign-up.
2. No painel: **Compute (Workers) → Workers & Pages → Create → Start with Hello World**. Dê o nome `cifraux-busca` e clique em **Deploy**.
3. Clique em **Edit code**, apague o código de exemplo, cole todo o conteúdo de `worker/cifra-worker.js` e clique em **Deploy**.
4. Copie o endereço do worker (algo como `https://cifraux-busca.SEU-USUARIO.workers.dev`) e coloque em
   `DEPLOYED` no arquivo `src/state/cifraApi.ts`.

Sem esse endereço, o app continua mostrando os links de busca para copiar e colar.
Para testar localmente: `VITE_CIFRA_API=https://cifraux-busca.SEU-USUARIO.workers.dev npm run dev`.
