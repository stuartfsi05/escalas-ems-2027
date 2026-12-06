# Escalas de Folga EMS 2027 (A • B • C • D)

Calendário interativo, didático e offline (PWA) para acompanhar as **4 escalas de folga da EMS (A, B, C e D)**, otimizado para celular e computador.

## Recursos principais

- **Semana de Domingo a Sábado**: grade mensal e visão anual sempre organizadas de **Dom** a **Sáb**.
- **Filtro editável `"Minha Escala Atual"`**: padrão na **Escala B**, com edição rápida para **A, B, C ou D** salva no navegador (`localStorage`).
- **3 modos de visualização**:
  - **Minha Escala**: destaca folgas duplas (**Ter+Qua**, **Qua+Qui**, **Sáb+Dom**), folgas individuais (**Seg** ou **Sex**) e dias de trabalho (`1/4` a `4/4`).
  - **Comparar**: compara sua escala com outra escala (`A`, `C` ou `D`) e destaca folgas em comum.
  - **Todas as Escalas**: exibe todas as escalas em cada dia, incluindo as duas escalas simultâneas às quartas-feiras.
- **Feriados do Brasil em destaque (2026–2028)**: todos os feriados nacionais e pontos facultativos em destaque visual, com opção de ativar feriados regionais de **SP / Hortolândia** (`19/05` e `09/07`) e cadastrar feriados personalizados.
- **Anotações pessoais**: marque **Férias**, **Troca de Folga**, **Banco de Horas** ou **Turnos** diretamente em qualquer dia.
- **Exportação `.ics`**: baixe o calendário anual da sua escala para importar no Google Calendar ou Apple Calendar.
- **PWA Offline & Arquivo Único**: funciona offline via Service Worker (`sw.js`) quando hospedado em HTTPS/GitHub Pages, ou em arquivo único autossuficiente em [`dist/escalas-ems-2027-offline.html`](dist/escalas-ems-2027-offline.html).

## Como usar

1. **GitHub Pages (recomendado para instalar no celular):** acesse `https://stuartfsi05.github.io/escalas-ems-2027/` após ativar em **Settings → Pages → Branch `main` / `(root)`**.
2. **Arquivo único offline:** baixe [`dist/escalas-ems-2027-offline.html`](dist/escalas-ems-2027-offline.html) e abra no navegador.
3. **Computador local:** abra `index.html` diretamente no navegador.

## Scripts de desenvolvimento

```bash
npm test   # Executa os testes unitários e smoke tests (node --test)
npm run build  # Gera o bundle offline único em dist/escalas-ems-2027-offline.html
```
