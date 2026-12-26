# PhotoKairos Free · demonstração de anúncios

O APK de demonstração mantém o pacote e a assinatura Free. Ele pode ser instalado sobre o Free anterior. A sessão de demonstração é independente, então entre novamente. A conta começa com 10 fotos em um banco novo. Para voltar ao serviço normal, gere o Free com a opção de demonstração desmarcada.

O SDK sinaliza a recompensa no aparelho. O servidor de demonstração aceita a solicitação autenticada de uma conta de teste e adiciona 10 fotos por operação distinta. Isso simula o crédito e não comprova a visualização no servidor. Nunca conecte este Worker ao banco principal. O serviço de produção mantém a rota de recompensa fechada até a implementação da verificação SSV com bloco próprio.

## 1. Criar o D1 de testes uma única vez

No PowerShell, abra a pasta worker da versão nova. Use a mesma conta Cloudflare do PhotoKairos. Se o banco de demonstração já existe, use o UUID dele e pule a criação.

```powershell
Set-Location "$HOME\PhotoKairos\worker"
npx.cmd wrangler whoami
npx.cmd wrangler d1 create photokairos-demo-db --update-config=false
```

Se o Wrangler perguntar se deve atualizar a configuração atual, recuse essa alteração. Copie o UUID do novo banco e substitua o texto entre aspas abaixo. O script recusa o UUID conhecido de produção e preserva qualquer configuração existente.

```powershell
node .\configurar-demo.mjs "UUID-DO-NOVO-BANCO"
Get-Content .\wrangler.demo.toml
```

Confira o nome photokairos-demo, a entrada src/demo.js e a associação DEMO_DB com photokairos-demo-db. Pare se algum nome divergir. Em todas as etapas seguintes use a configuração de demonstração.

## 2. Preparar o serviço de teste

Execute um comando por vez e pare em caso de erro. As duas migrações criam as tabelas apenas no banco novo.

```powershell
npx.cmd wrangler d1 migrations apply photokairos-demo-db --remote --config .\wrangler.demo.toml
npx.cmd wrangler deploy --dry-run --config .\wrangler.demo.toml
npx.cmd wrangler deploy --config .\wrangler.demo.toml
```

O serviço retorna 503 até receber os dois segredos. Na primeira configuração, informe o e-mail da conta Google de teste no prompt de DEMO_EMAIL. O segundo comando gera uma chave exclusiva sem exibi-la. Não repita a geração em atualizações normais, pois a troca encerra as sessões de demonstração.

```powershell
npx.cmd wrangler secret put DEMO_EMAIL --config .\wrangler.demo.toml
node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))" | npx.cmd wrangler secret put DEMO_SESSION_SECRET --config .\wrangler.demo.toml
curl.exe -i https://photokairos-demo.appsbyfors4k3r.workers.dev/api/health
```

Confira HTTP 200. Se o domínio informado no deploy for diferente, ajuste o endereço de demonstração em src/js/account/api.js antes de gerar o APK. Não copie os segredos para o GitHub.

## 3. Compilar e validar

No GitHub Actions, execute Gerar APK Android (Free). Marque testar_recompensas e permitir_ids_teste_apk_assinado. Deixe publicar_release desmarcado. Os dois IDs precisam ser os de demonstração do Google. Baixe o artefato com DEMO no nome.

1. Entre com a conta autorizada e confira a indicação Ambiente de teste e o saldo inicial de 10 fotos.
2. Toque em Adicionar créditos e cancele antes de assistir. O saldo deve permanecer igual.
3. Em uma pasta vazia, salve 12 cópias. Confirme as 10 primeiras e confira duas pendentes.
4. Toque em Adicionar créditos e conclua o vídeo. Toque em Processar fotos pendentes. Confira 12 arquivos únicos com o sufixo escolhido e saldo de 8 em 20.
5. Assista a mais um vídeo pelo Início. O saldo esperado é 18 em 30. Os bônus valem até a meia-noite de Brasília. Se o SDK não liberar o anúncio ou o consentimento falhar, nenhum crédito é simulado.
6. Confira os dados apenas no console de photokairos-demo-db.

```sql
SELECT quota_date, used_photos, bonus_photos, reward_count,
       10 + bonus_photos - used_photos AS saldo
FROM daily_quotas ORDER BY quota_date DESC;
SELECT quota_date, source, COUNT(*) AS eventos, SUM(bonus_photos) AS bonus
FROM reward_events GROUP BY quota_date, source;
```
