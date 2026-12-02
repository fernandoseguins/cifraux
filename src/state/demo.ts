// Músicas de exemplo (letras escritas para demonstração do app).
import type { Song } from './store';

export const DEMO_SONGS: Omit<Song, 'id' | 'updatedAt'>[] = [
  {
    title: 'Exemplo — Grande é o Teu amor',
    artist: 'Música de demonstração',
    key: 'G',
    bpm: 72,
    notes: 'Exemplo para testar transposição, análise e sugestões. Apague quando quiser.',
    content: `[Intro] G  D/F#  Em  C

[Primeira Parte]
G               D/F#
  Grande é o Teu amor por nós
Em              C
  Firme é a Tua mão, Senhor
G               D/F#
  Mesmo quando a noite vem
Em          C        D
  Tua luz me guia além

[Refrão]
C          G/B        Am7
  Santo, santo, digno és
C          D           G
  Toda a terra canta a Ti
C          G/B        Am7     Em
  Santo, santo, digno és
C          D          G
  Pra sempre vou Te adorar

[Final] C  D  G`,
  },
  {
    title: 'Exemplo — Em Ti descansarei',
    artist: 'Música de demonstração',
    key: 'D',
    bpm: 68,
    notes: 'Contém alguns “erros” de propósito (G#m, F, Emm) para ver a aba Correções.',
    content: `[Intro] D  A  Bm  G

[Verso]
D                A
  Em Ti descansarei
Bm               G
  Meu coração encontra paz
D                F
  Teu amor me alcançou
Em         G#m       A
  Não há lugar melhor

[Refrão]
G        A       Bm
  Teu é o reino
G        A       D
  Tua é a glória
G        A       Bm    G
  Pra sempre cantarei
Emm      A       D
  Tu és fiel`,
  },
];
