# Meu Mecânico

App (PWA) para cuidar do carro: plano de manutenção com aviso por km e por tempo, histórico de serviços com fotos de nota, abastecimentos com consumo real (km/L) e calculadora etanol × gasolina, gastos por categoria, documentos e vencimentos (IPVA, licenciamento, seguro, multas), lembretes, exportação para o Calendário do iPhone e diagnóstico OBD2 (ELM327 BLE) com histórico de códigos.

- **Sem conta e sem servidor**: os dados ficam no IndexedDB do aparelho. Backup/restauração por arquivo JSON (Mais → Backup).
- **Instalável**: no iPhone, abra no Safari → Compartilhar → *Adicionar à Tela de Início*. Funciona offline.
- **OBD2**: o Safari não tem Web Bluetooth. Abra o mesmo endereço no app **Bluefy**, leia os códigos e use *Copiar p/ app*; no app instalado, Diagnóstico → *Importar código*. O módulo OBD é o mesmo do app `docs/` deste repositório.

## Publicar na Vercel
1. Entre em vercel.com com a conta do GitHub.
2. *Add New → Project* → importe o repositório `astra-obd` (se não aparecer, clique em *Adjust GitHub App Permissions* e libere o repositório).
3. Em **Root Directory**, escolha `meu-mecanico`. O resto a Vercel detecta (Vite, `npm run build`, pasta `dist`).
4. *Deploy*. Cada push na `main` publica de novo.

## Notificações e abastecimento automático (opcional)
O servidor fica nas funções da Vercel (`api/`) e guarda só o mínimo (assinatura do push e a lista de avisos com data e título) num Redis Upstash grátis.

1. No projeto da Vercel: **Storage → Create Database → Upstash for Redis** (plano grátis) → **Connect** ao projeto.
2. **Deployments → Redeploy** para pegar as variáveis.
3. No iPhone, com o app instalado na Tela de Início: Mais → Notificações e automação → **Ativar notificações**.

O cron (`vercel.json`) roda uma vez por dia, perto das 8h de Brasília, e manda os avisos do dia; aos domingos pede o km. As chaves VAPID são geradas sozinhas no primeiro uso (ou defina `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`). Opcional: `CRON_SECRET`.

Abastecimento automático: na mesma tela há o endereço e o passo a passo do Atalho (automação **Transação/Carteira** do app Atalhos, que dispara em pagamentos com Apple Pay e chama `POST /api/inbox`).

## Desenvolvimento
```bash
npm install
npm run dev      # http://localhost:5173
npm test         # testes da lógica (vitest)
npm run build    # gera dist/
```
Pilha: React 19 + Vite + TypeScript, Dexie (IndexedDB), vite-plugin-pwa, ícones Lucide. Gráficos e componentes feitos à mão (sem biblioteca de UI).

Estrutura: `src/logic.ts` (cálculos puros: vencimentos, consumo, gastos), `src/catalog.ts` (itens de manutenção e intervalos sugeridos), `src/screens/` (telas), `src/forms/` (formulários), `src/obd/` (ELM327/Bluetooth), `src/ui/` (design system).
