# O Enigma do Rio

[Jogar no GitHub Pages](https://ozraizer.github.io/teste/)

Um jogo de lógica ilustrado. O pastor precisa atravessar um rio com o lobo, a ovelha e o capim, um passageiro por vez.

- **Aventura** permite pedir dicas e desfazer travessias.
- **Contra o tempo** mede o tempo de jogo e conta as tentativas.
- **Desafio diário** alterna entre sete configurações solucionáveis e muda à meia-noite UTC.
- **História** apresenta o enigma em três cenas animadas.
- **Classificação** guarda o melhor tempo por nome e modo no navegador. Em caso de empate, leva em conta tentativas e travessias.

O site usa HTML, CSS e módulos JavaScript. Para testar localmente, execute `python3 -m http.server 8080` na raiz do projeto e abra `http://localhost:8080/`. Os atalhos `1`, `2` e `3` selecionam lobo, ovelha e capim. O menu de configurações permite controlar som, movimento e contraste.

## Arte

O cenário e os quatro personagens foram ilustrados para o jogo com geração de imagens e otimizados em WebP. Os arquivos finais estão em [assets](assets/).

- Cenário em guache, com um rio turquesa entre margens claras, pinheiros e montanhas ao pôr do sol.
- Personagens em guache sobre fundo transparente, com pastor de chapéu e manto verdes, lobo cinza-azulado, ovelha de lã creme e um feixe de capim verde.
