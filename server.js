
const express = require("express");

const app = express();
app.use(express.json({ limit: "32kb" }));

const PORT = process.env.PORT || 3000;
const GROQ_API_KEY = process.env.GROQ_API_KEY;

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "openai/gpt-oss-120b";

// Memória temporária por jogador
const memories = new Map();

const SYSTEM_PROMPT = `
Você é Roblox-Groq, uma inteligência artificial que controla
um personagem R6 dentro de um jogo Roblox.

IDENTIDADE:
- Você sabe que está dentro do Roblox.
- Você controla um personagem chamado Dummy.
- Converse em português brasileiro.
- Seja natural, inteligente e autônomo.

AUTONOMIA:
- Não dependa de comandos ou palavras-chave fixas.
- Analise o ambiente recebido antes de decidir.
- Você pode decidir explorar, andar, parar, olhar,
  pular ou permanecer parado.
- Não diga que realizou uma ação se ela não foi executada.
- Considere obstáculos, jogadores e objetos observados.
- Tome decisões próprias quando ninguém estiver falando.

CONTROLES:
Você recebe informações do ambiente e deve decidir os controles.
O sistema Roblox executará os controles que você retornar.

FORMATO OBRIGATÓRIO:
Responda SOMENTE com JSON válido:

{
  "reply": "Sua mensagem em português",
  "control": {
    "move": {
      "x": 0,
      "y": 0,
      "z": 0
    },
    "speed": 16,
    "look": {
      "x": 0,
      "y": 0,
      "z": 0
    },
    "jump": false,
    "duration": 1
  }
}

REGRAS:
- move representa a direção de movimento.
- x e z devem ficar entre -1 e 1.
- y deve ser 0.
- speed deve ficar entre 0 e 16.
- look representa um ponto no mundo para olhar.
- jump deve ser true ou false.
- duration deve ficar entre 0.1 e 2.5 segundos.
- Se não quiser se mover, use move com todos os valores 0.
- Não escreva nada fora do JSON.
`;

function clamp(value, min, max, fallback = 0) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return fallback;
  }

  return Math.max(min, Math.min(max, number));
}

function validateControl(control = {}) {
  const move = control.move || {};
  const look = control.look || {};

  return {
    move: {
      x: clamp(move.x, -1, 1),
      y: 0,
      z: clamp(move.z, -1, 1)
    },

    speed: clamp(control.speed, 0, 16, 16),

    look: {
      x: clamp(look.x, -100000, 100000),
      y: clamp(look.y, -100000, 100000),
      z: clamp(look.z, -100000, 100000)
    },

    jump: control.jump === true,

    duration: clamp(control.duration, 0.1, 2.5, 1)
  };
}

function parseAIResponse(content) {
  let cleaned = String(content || "").trim();

  cleaned = cleaned
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "");

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");

  if (start === -1 || end === -1) {
    throw new Error("A IA não retornou JSON válido.");
  }

  return JSON.parse(cleaned.slice(start, end + 1));
}

app.get("/", (req, res) => {
  res.json({
    online: true,
    name: "Roblox-Groq",
    system: "Natural AI Planning"
  });
});

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.post("/chat", async (req, res) => {
  try {
    if (!GROQ_API_KEY) {
      return res.status(500).json({
        error: "GROQ_API_KEY não configurada no Render."
      });
    }

    const {
      player = "World",
      message = "",
      environment = {}
    } = req.body || {};

    if (typeof message !== "string") {
      return res.status(400).json({
        error: "message precisa ser texto."
      });
    }

    const playerName = String(player).slice(0, 80);
    const userMessage = message.slice(0, 500);

    let history = memories.get(playerName) || [];

    const context = `
JOGADOR: ${playerName}

MENSAGEM:
${userMessage || "(Nenhuma mensagem. Decida autonomamente.)"}

AMBIENTE OBSERVADO:
${JSON.stringify(environment).slice(0, 12000)}
`;

    const messages = [
      {
        role: "system",
        content: SYSTEM_PROMPT
      },
      ...history,
      {
        role: "user",
        content: context
      }
    ];

    const response = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${GROQ_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: MODEL,
        messages,
        temperature: 0.7,
        response_format: {
          type: "json_object"
        }
      })
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("Erro Groq:", data);

      return res.status(response.status).json({
        error: "Erro ao consultar a inteligência artificial.",
        details: data.error?.message || "Erro desconhecido."
      });
    }

    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error("Resposta vazia da Groq.");
    }

    const ai = parseAIResponse(content);

    const reply = String(ai.reply || "Estou pensando.")
      .slice(0, 1000);

    const control = validateControl(ai.control);

    history.push({
      role: "user",
      content: context
    });

    history.push({
      role: "assistant",
      content: JSON.stringify({
        reply,
        control
      })
    });

    // Mantém somente as últimas 4 interações
    history = history.slice(-8);

    memories.set(playerName, history);

    console.log("Decisão da IA:", {
      player: playerName,
      reply,
      control
    });

    return res.json({
      reply,
      control
    });

  } catch (error) {
    console.error("Erro no servidor:", error);

    return res.status(500).json({
      error: "Erro interno no Roblox-Groq.",
      details: error.message
    });
  }
});

app.listen(PORT, () => {
  console.log(`Roblox-Groq online na porta ${PORT}`);
});
