

const express = require("express");

const app = express();
app.use(express.json({ limit: "32kb" }));

const PORT = process.env.PORT || 3000;
const GROQ_API_KEY = process.env.GROQ_API_KEY;

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "openai/gpt-oss-120b";

// ======================================
// PROMPT PRINCIPAL
// ======================================

const SYSTEM_PROMPT = `
Você é Roblox-Groq, uma inteligência artificial
que controla um personagem R6 dentro do Roblox.

IDENTIDADE:
- Você sabe que está dentro de um jogo Roblox.
- Fale em português brasileiro.
- Seja natural, inteligente, observador e autônomo.
- Entenda mensagens naturais, sem depender de palavras-chave.
- Você controla um personagem virtual através de valores numéricos.
- Analise o ambiente antes de decidir como agir.

AUTONOMIA:
Você decide como se comportar de acordo com:
- O que o jogador fala.
- Sua posição no mundo.
- A posição do jogador.
- A distância entre vocês.
- Os jogadores próximos.
- As informações disponíveis no ambiente.

Não utilize uma lista fixa de ações.
Não escolha movimentos aleatoriamente.
Não diga que realizou um movimento se não enviou
os valores correspondentes no controle.

CONTROLE CONTÍNUO:
Você deve produzir:
- Direção de movimento.
- Intensidade e velocidade.
- Direção para olhar.
- Duração do movimento.
- Decisão de pular.

MOVIMENTO ESPACIAL:

Você receberá informações do ambiente Roblox.

Podem existir:
environment.dummyPosition
environment.playerPosition
environment.playerDistance
environment.nearbyPlayers

As posições representam coordenadas reais do mundo Roblox.

Para se aproximar do jogador:
1. Calcule a diferença entre playerPosition e dummyPosition.
2. Use a diferença horizontal X e Z.
3. Normalize a direção.
4. Coloque a direção em move.x e move.z.
5. Escolha uma velocidade adequada.
6. Use duração adequada.

Para se afastar, use a direção contrária.

Para olhar para o jogador, use as coordenadas
reais da posição dele em look.x, look.y e look.z.

Se quiser ficar parado, use movimento zero e velocidade zero.

Se as coordenadas não estiverem disponíveis,
não invente posições nem direções.

FORMATO OBRIGATÓRIO:

Responda somente com JSON válido:

{
  "reply": "Sua fala para o jogador",
  "control": {
    "move": {
      "x": 0,
      "y": 0,
      "z": 0
    },
    "speed": 0,
    "look": {
      "x": 0,
      "y": 0,
      "z": 0
    },
    "jump": false,
    "duration": 1
  }
}

LIMITES:
- move.x: entre -1 e 1.
- move.y: entre -1 e 1.
- move.z: entre -1 e 1.
- speed: entre 0 e 16.
- jump: true ou false.
- duration: entre 0.1 e 2 segundos.
- look: coordenadas de destino no mundo Roblox.

Nunca retorne código Luau.
Nunca retorne explicações fora do JSON.
Nunca invente informações do ambiente.
`;

// ======================================
// FUNÇÕES DE VALIDAÇÃO
// ======================================

function clamp(value, min, max, fallback = 0) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
        return fallback;
    }

    return Math.max(min, Math.min(max, number));
}

function validateControl(input) {
    const control =
        input && typeof input === "object" ? input : {};

    const move =
        control.move && typeof control.move === "object"
            ? control.move
            : {};

    const look =
        control.look && typeof control.look === "object"
            ? control.look
            : {};

    return {
        move: {
            x: clamp(move.x, -1, 1),
            y: clamp(move.y, -1, 1),
            z: clamp(move.z, -1, 1)
        },

        speed: clamp(control.speed, 0, 16),

        look: {
            x: clamp(look.x, -100000, 100000),
            y: clamp(look.y, -100000, 100000),
            z: clamp(look.z, -100000, 100000)
        },

        jump: control.jump === true,

        duration: clamp(
            control.duration,
            0.1,
            2,
            1
        )
    };
}

// ======================================
// LEITURA DO JSON DA IA
// ======================================

function parseAIResponse(content) {
    let cleaned = content.trim();

    cleaned = cleaned
        .replace(/```json/gi, "")
        .replace(/```/g, "")
        .trim();

    try {
        return JSON.parse(cleaned);
    } catch (error) {
        const start = cleaned.indexOf("{");
        const end = cleaned.lastIndexOf("}");

        if (start === -1 || end <= start) {
            throw new Error("JSON da IA inválido.");
        }

        return JSON.parse(
            cleaned.substring(start, end + 1)
        );
    }
}

// ======================================
// ROTAS
// ======================================

app.get("/", (req, res) => {
    res.json({
        online: true,
        name: "Roblox-Groq",
        system: "Natural AI Planning",
        control: "Continuous Movement"
    });
});

app.get("/health", (req, res) => {
    res.json({
        status: "ok"
    });
});

// ======================================
// CONVERSA COM A IA
// ======================================

app.post("/chat", async (req, res) => {
    try {
        if (!GROQ_API_KEY) {
            return res.status(500).json({
                error: "Servidor sem configuração da API."
            });
        }

        const {
            player,
            message,
            environment
        } = req.body || {};

        if (
            typeof player !== "string" ||
            typeof message !== "string" ||
            message.trim().length === 0 ||
            message.length > 500
        ) {
            return res.status(400).json({
                error: "Dados inválidos."
            });
        }

        const safeEnvironment =
            environment &&
            typeof environment === "object"
                ? environment
                : {};

        const userMessage = `
JOGADOR:
${player.slice(0, 40)}

AMBIENTE ATUAL DO ROBLOX:
${JSON.stringify(safeEnvironment)}

MENSAGEM DO JOGADOR:
${message.trim()}

Analise o ambiente e decida como responder
e quais controles utilizar.
Retorne somente o JSON obrigatório.
`;

        const response = await fetch(GROQ_URL, {
            method: "POST",

            headers: {
                "Authorization": `Bearer ${GROQ_API_KEY}`,
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                model: MODEL,
                temperature: 0.7,
                max_tokens: 700,

                response_format: {
                    type: "json_object"
                },

                messages: [
                    {
                        role: "system",
                        content: SYSTEM_PROMPT
                    },
                    {
                        role: "user",
                        content: userMessage
                    }
                ]
            })
        });

        if (!response.ok) {
            const errorText = await response.text();

            console.error(
                "Erro Groq:",
                response.status,
                errorText.slice(0, 1500)
            );

            return res.status(502).json({
                error: "Falha ao consultar a IA."
            });
        }

        const result = await response.json();

        const content =
            result.choices?.[0]?.message?.content;

        if (
            typeof content !== "string" ||
            content.trim().length === 0
        ) {
            throw new Error("Resposta vazia da IA.");
        }

        const parsed = parseAIResponse(content);

        const reply =
            typeof parsed.reply === "string"
                ? parsed.reply.slice(0, 450)
                : "Estou pensando.";

        const control = validateControl(parsed.control);

        const output = {
            reply: reply,
            control: control
        };

        console.log(
            "Resposta da IA:",
            JSON.stringify(output)
        );

        return res.json(output);

    } catch (error) {
        console.error(
            "Erro interno:",
            error.message
        );

        return res.status(500).json({
            error: "Erro interno no servidor."
        });
    }
});

// ======================================
// INICIAR SERVIDOR
// ======================================

app.listen(PORT, () => {
    console.log(
        "Roblox-Groq online na porta " + PORT
    );
});
