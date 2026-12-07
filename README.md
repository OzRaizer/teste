# O enigma do rio

Jogo de lógica com o pastor, o lobo, a ovelha e o capim. O placar registra o melhor tempo de cada nome ou apelido. Em caso de empate, vence quem precisou de menos tentativas.

## Jogar

Abra `index.html` em um navegador. O placar fica salvo nesse navegador.

Para compartilhar o placar entre aparelhos, execute `python3 server.py --host 0.0.0.0` em um computador da rede e abra o endereço desse computador na porta 8000. Basta ter Python 3 instalado. Os resultados são guardados no arquivo local `ranking.sqlite3`. Nomes, tempos e tentativas ficam visíveis aos jogadores que acessarem esse servidor.
