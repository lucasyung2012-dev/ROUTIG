# Efeitos sonoros

**22/12/2026.** O dono do produto ouviu quatro estilos e escolheu misturar harpa, madeira e digital. Violão, não.

| Arquivo (`src/assets/sounds`) | Quando toca | Do que é feito |
|---|---|---|
| `toque` | Botões | Xilofone, uma nota curta |
| `aba` | Trocar de aba ou de tela | Seis versões curtas e baixas, para não cansar |
| `novo` | Algo entra na rota pelo + | Digital |
| `comecar` | Começar ou continuar uma parada | Harpa subindo, piano no grave |
| `pausar` | Pausar | Digital descendo |
| `feito` | Concluir parada, tarefa ou hábito | Xilofone, harpa e piano |
| `fim` | O tempo do foco acabou | Harpa e piano |
| `chama` | Primeira coisa feita no dia | Os três juntos |

- **Três versões de cada som** (`toque-1`, `toque-2`, `toque-3`…), pedido de 22/12: a mesma nunca toca duas vezes seguidas.
- Todos em ré maior: tocados em sequência, soam como a mesma música.
- Tocador: `src/services/sfx.ts`. Preferência por aparelho (`routig.sfx`): ligar, toque dos botões e volume.
- **Digital:** criado do zero (duas vozes somadas, graves por baixo e filtro), com a mesma sala dos outros.
- **Crédito obrigatório:** notas de harpa, piano e xilofone dos pacotes `tonejs-instrument-harp-wav`, `tonejs-instrument-piano-wav` e `tonejs-instrument-xylophone-wav`, licença [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), modificadas (cortadas, afinadas e misturadas). O crédito aparece em Configurações → Sons.
- Para refazer: `python3 scripts/sons.py <pasta com os pacotes baixados>` (precisa de numpy e ffmpeg).
