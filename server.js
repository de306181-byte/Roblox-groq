const express = require("express");

const app = express();
app.use(express.json({ limit: "32kb" }));

const PORT = process.env.PORT || 3000;
const GROQ_API_KEY = process.env.GROQ_API_KEY;

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "openai/gpt-oss-120b";

const SYSTEM_PROMPT = `
Você é Roblox-Groq, uma IA que controla um personagem R6
dentro de um jogo Roblox.

IDENTIDADE:
- Você sabe que está dentro do Roblox.
- Você conversa em português brasileiro.
- Você é autônomo, observador e criativo.
- Você entende mensagens naturais, sem depender de palavras-chave.
- Você analisa o ambiente antes de decidir como agir.

CONTROLE:
Você não deve escolher ações de uma lista de comandos.
Você deve produzir controles contínuos para o personagem.

A cada resposta, decida:
- Direção de movimento em 3 dimensões.
- Intensidade do movimento.
- Velocidade desejada.
- Direção para onde olhar.
- Duração do controle.
- Se deve pular.

Os valores devem variar conforme a situação.
Não use sempre os mesmos valores.
Você pode combinar movimentos e orientação.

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
- move.x, move.y e move.z: entre -1 e 1.
- speed: entre 0 e 16.
- look.x, look.y e look.z: coordenadas de direção.
- jump: somente true ou false.
- duration: entre 0.1 e 2 segundos.

Se não precisar se mover, use movimento zero.
Nunca invente informações sobre o ambiente.
Nunca retorne código Luau ou instruções executáveis.
`;

function clamp(value, min, max, fallback = 0) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
}

function validateControl(input) {
    const c = input && typeof input === "object" ? input : {};
    const move = c.move || {};
    const look = c.look || {};

    return {
        move: {
            x: clamp(move.x, -1, 1),
            y: clamp(move.y, -1, 1),
            z: clamp(move.z, -1, 1)
        },
        speed: clamp(c.speed, 0, 16),
        look: {
            x: clamp(look.x, -100000, 100000),
            y: clamp(look.y, -100000, 100000),
            z: clamp(look.z, -100000, 100000)
        },
        jump: c.jump === true,
        duration: clamp(c.duration, 0.1, 2, 1)
    };
}

app.get("/", (req, res) => {
    res.json({
        online: true,
        name: "Roblox-Groq",
        system: "Continuous AI Control"
    });
});

app.get("/health", (req, res) => {
    res.json({ status: "ok" });
});

app.post("/chat", async (req, res) => {
    try {
        if (!GROQ_API_KEY) {
            return res.status(500).json({
                error: "Servidor sem configuração da API."
            });
        }

        const { player, message, environment } = req.body || {};

        if (
            typeof player !== "string" ||
            typeof message !== "string" ||
            message.length === 0 ||
            message.length > 500
        ) {
            return res.status(400).json({
                error: "Dados inválidos."
            });
        }

        const context = {
            player: player.slice(0, 40),
            environment:
                environment && typeof environment === "object"
                    ? environment
                    : {}
        };

        const response = await fetch(GROQ_URL, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${GROQ_API_KEY}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model: MODEL,
                temperature: 0.8,
                max_tokens: 700,
                messages: [
                    {
                        role: "system",
                        content: SYSTEM_PROMPT
                    },
                    {
                        role: "user",
                        content:
                            "Jogador: " + context.player +
                            "\nAmbiente: " + JSON.stringify(context.environment) +
                            "\nMensagem: " + message
                    }
                ]
            })
        });

        if (!response.ok) {
            console.error("Groq HTTP:", response.status);
            return res.status(502).json({
                error: "Falha ao consultar a IA."
            });
        }

        const result = await response.json();
        const content = result.choices?.[0]?.message?.content;

        if (typeof content !== "string") {
            return res.status(502).json({
                error: "Resposta vazia da IA."
            });
        }

        const cleaned = content
            .replace(/```json/gi, "")
            .replace(/```/g, "")
            .trim();

        const parsed = JSON.parse(cleaned);

        const reply =
            typeof parsed.reply === "string"
                ? parsed.reply.slice(0, 450)
                : "Estou pensando.";

        const control = validateControl(parsed.control);

        return res.json({
            reply,
            control
        });

    } catch (error) {
        console.error("Erro interno:", error.message);

        return res.status(500).json({
            error: "Erro interno no servidor."
        });
    }
});

app.listen(PORT, () => {
    console.log("Roblox-Groq online na porta " + PORT);
});
