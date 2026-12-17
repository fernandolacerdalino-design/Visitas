# Visitas Técnicas – Vivir (v2)

App para registrar visitas técnicas no iPhone, inclusive sem internet: checklist, fotos com data e GPS, áudios, ações e relatório em PDF.
Os dados ficam só no aparelho. Este repositório contém apenas o código do app.

## Publicar no GitHub Pages (grátis, uma vez só)

1. Crie uma conta em github.com (se ainda não tiver).
2. Clique em **+ → New repository**. Nome: `visitas`. Marque **Public** e clique em **Create repository**.
3. Na página do repositório, clique em **uploading an existing file**.
4. Abra a pasta `app-visitas` no computador, selecione **todos os arquivos** e arraste para a página. Não arraste a pasta `app-visitas` em si.
5. Clique em **Commit changes**.
6. Vá em **Settings → Pages**. Em *Source*, escolha **Deploy from a branch**, depois **main** e **/ (root)**, e clique em **Save**.
7. Espere 1 a 2 minutos. O endereço do app aparece no topo dessa página, no formato `https://SEU-USUARIO.github.io/visitas/`.

## Instalar no iPhone

1. Abra o endereço no **Safari** (precisa ser o Safari), com internet.
2. Toque em **Compartilhar** (quadrado com seta) → **Adicionar à Tela de Início** → **Adicionar**.
3. Abra o app pelo ícone novo uma vez com internet. A partir daí ele funciona offline.
4. Na primeira foto e no primeiro áudio, aceite os pedidos de **Localização** e **Microfone**.

## Uso no dia a dia

- **Nova visita** → escolha a fazenda → checklist (OK / Atenção / Crítico, observação, 📷 foto do item, ＋ ação).
- Tudo é salvo sozinho a cada alteração. O selo no topo mostra se está online/offline e a hora do último salvamento.
- Aba **Relatório** → **Gerar PDF** → **Compartilhar** (WhatsApp, e-mail, Arquivos).
- **Exportar esta visita** gera um arquivo `.json` com dados, fotos e áudios. Envie esse arquivo no projeto "Visitas Técnicas" do Claude para transcrever os áudios e revisar o relatório.

## Backup (importante)

O iOS pode apagar dados de apps web pouco usados, e apagar o app da Tela de Início apaga as visitas.
Use **Exportar tudo** na tela inicial com frequência e salve o arquivo no OneDrive ou em Arquivos.
Para restaurar (ou passar para outro aparelho), use **Importar arquivo**.

## Atualizar o app depois

1. Substitua os arquivos alterados no repositório (Add file → Upload files).
2. Em `sw.js`, troque `visitas-v1` por `visitas-v2` (v3, v4... a cada atualização).
3. No iPhone, abra o app com internet, feche e abra de novo. As visitas salvas não são afetadas.

## Talhão automático (v2)

- O arquivo `talhoes.js` traz os talhões e perímetros das fazendas, gerado a partir do `GERAL VIVIR.kmz`.
- Ao registrar o GPS da visita ou tirar uma foto, o app identifica a fazenda e o talhão (ou "próx. talhão (x m)" quando o ponto cai fora dele).
- Se o GPS indicar outra fazenda, aparece um aviso no topo da visita, e o PDF marca a foto com [confirmar fazenda].
- Quando o KMZ mudar (talhão novo ou renomeado), envie o KMZ novo ao Claude para gerar outro `talhoes.js`.
