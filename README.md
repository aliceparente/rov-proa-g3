# Como um robô submarino se move?

**Grupo G3 · Projeto PROA · ICTI/UFBA**

🎬 **[Assista ao vídeo]((https://github.com/aliceparente/rov-proa-g3/releases/download/v1.0/rov-proa.mp4))**

Vídeo educativo de 2:42 sobre os movimentos de um ROV (veículo operado à distância): ação e reação, os três propulsores, os seis graus de liberdade (surge, heave, yaw, sway, roll e pitch), a inércia na água, os testes em simulador e as aplicações dos ROVs.

## Descrição

Um carro anda para frente, para trás e faz curvas. Mas como um robô submarino sobe, desce e fica parado no meio da água?
Neste vídeo, o Grupo G3 do Projeto PROA (ICTI/UFBA) mostra como os três propulsores do nosso ROV produzem os movimentos de surge (frente e ré), heave (sobe e desce) e yaw (guinada), por que ele não controla sway, roll e pitch, e como testamos tudo isso num simulador antes de mergulhar.

No final tem um desafio: se o robô precisa subir e depois virar para a direita, quais motores você ligaria?

| Tempo | Parte |
|---|---|
| 00:00 | Como um robô submarino se move? |
| 00:12 | Ação e reação |
| 00:22 | Os três propulsores |
| 00:33 | Seis graus de liberdade |
| 00:43 | Surge, heave e yaw |
| 01:12 | Curvas e sway |
| 01:32 | Roll e pitch |
| 01:45 | A água e o tempo |
| 01:57 | Testes no simulador |
| 02:10 | Aplicações |
| 02:20 | Desafio final |

## Estrutura do repositório

| Pasta / arquivo | Conteúdo |
|---|---|
| `app/src/rov/story.ts` | Roteiro em código: as 14 cenas, os movimentos do robô e a força de cada propulsor ao longo do tempo |
| `app/src/rov/world.ts` | Modelo 3D do ROV (estrutura amarela, 3 propulsores, câmera e luzes) e os cenários |
| `app/src/rov/Video.tsx` | Composição do vídeo: textos, setas, legendas e transições |
| `voice/` | Texto da narração, tempos de cada palavra e scripts que montam a voz e as legendas |
| `audio/` | Script que gera a trilha, os efeitos e a mixagem final |
| `aprovacao/` | Imagens de teste de todas as cenas, usadas para revisão antes do vídeo final |
| `rov-proa.srt` | Legendas |

## Como gerar o vídeo

Requisitos: Node.js 18+, Python 3.10+ e ffmpeg.

```bash
cd app
npm install
npx remotion studio src/index.ts          # pré-visualização no navegador
npx remotion render src/index.ts RovVideo out/video.mp4 --gl angle
```

Áudio (precisa de `numpy`, `scipy`, `soundfile`; a voz `voice/voice.wav` não está no repositório):

```bash
cd app && npx esbuild src/rov/story.ts --bundle --format=esm --outfile=out/story.mjs
node ../audio/dump_thrust.mjs              # força dos propulsores por quadro -> audio/thrust.json
python ../audio/make_audio.py              # gera audio/mix.wav
```

## Uso de inteligência artificial

Este trabalho foi produzido com auxílio de ferramentas de inteligência artificial:

- **Roteiro e conteúdo:** escritos pelo Grupo G3 (Projeto PROA · ICTI/UFBA), que definiu as cenas, a narração e os textos da tela.
- **Animação 3D e código:** o código da animação (three.js + Remotion) foi gerado com o **Claude** (Anthropic), via Claude Code, a partir do roteiro do grupo. O grupo revisou as imagens de teste e aprovou cada cena antes do vídeo final.
- **Narração:** voz sintética do **ElevenLabs** (voz "Nikolas", modelo eleven_v4), lendo o texto escrito pelo grupo.
- **Trilha e efeitos sonoros:** gerados por código (síntese de áudio em Python); não foram usadas músicas de terceiros.
- **Legendas:** tempos das palavras extraídos automaticamente com o faster-whisper (reconhecimento de fala).

A IA foi usada como ferramenta de produção. As explicações de física e o funcionamento do ROV vêm do roteiro do grupo, e conferimos que cada movimento mostrado (direção das hélices e do robô) corresponde ao que é explicado. As aplicações da cena 13 são usos gerais de ROVs e não foram testadas pelo projeto.

## Créditos

Grupo G3 · Projeto PROA · ICTI/UFBA
