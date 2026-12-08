# Astra OBD (web)

> Novo: **[Meu Mecânico](meu-mecanico/)**, app completo para gerenciar o carro (manutenção, consumo, gastos, documentos e este diagnóstico OBD integrado), pronto para a Vercel.

App web para ELM327 **BLE 4.0**: painel ao vivo, leitura/apagamento de códigos de erro (modos 03/07/04) e recomendações em português.

## Como usar no iPhone
1. Instale o **Bluefy – Web BLE Browser** (grátis na App Store). O Safari não tem Bluetooth para sites.
2. Abra o endereço do app dentro do Bluefy. Dica: no menu do Bluefy, adicione aos favoritos.
3. Ligue o ELM327 na tomada OBD (embaixo do volante, lado do motorista) e **ligue a ignição** (pode ligar o motor).
4. Toque em **Conectar via Bluetooth** e escolha o adaptador (costuma aparecer como `OBDII`, `IOS-Vlink`, `OBDBLE`, `V-LINK`...). **Não** pareie pelos Ajustes do iPhone.
5. A primeira conexão leva até ~20 s (o ELM327 procura o protocolo do carro).

Também funciona no Chrome/Edge do Android, Windows e Mac.

## Abas
- **Painel**: rotação, velocidade, temperatura, carga, TPS, MAP, ar de admissão, avanço, correções de combustível, sonda, bateria. Só mostra o que a ECU do seu carro suporta.
- **Diagnóstico**: lê códigos armazenados e pendentes, com descrição, causas prováveis e recomendações cruzando códigos com as leituras dos sensores. "Apagar códigos" envia o modo 04 (faça com motor desligado e ignição ligada).
- **Terminal**: envie comandos AT/OBD manualmente (ex.: `ATRV`, `ATDPN`, `0105`).

## Se não conectar na ECU
- "UNABLE TO CONNECT": confira a ignição. Astras mais antigos (antes da obrigatoriedade do OBDBr-2, ~2009/2010) podem não falar o OBD-II genérico que o ELM327 entende.
- O adaptador não aparece na lista: ele pode ser Bluetooth clássico, que o iPhone não suporta.

## Desenvolvimento
Arquivos estáticos em `docs/` (publicados pelo GitHub Pages) (sem build). Testes da lógica: `node --test test/core.test.mjs`.
Hospedagem precisa de **https** (exigência do Web Bluetooth): GitHub Pages, Netlify, Cloudflare Pages etc.
