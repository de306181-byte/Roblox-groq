
const express = require("express");

const app = express();
app.use(express.json({ limit: "20kb" }));

const PORT = process.env.PORT || 3000;
const GROQ_API_KEY = process.env.GROQ_API_KEY;

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "openai/gpt-oss-120b";

const memories = new Map();

const SYSTEM_PROMPT = `
Você é Roblox-Groq, uma inteligência artificial
que controla um personagem R6 dentro do Roblox.

IDENTIDADE:
Você sabe que está dentro de um mundo Roblox.
Você conversa em português brasileiro.
Você tem autonomia para decidir como se comportar.

INTELIGÊNCIA:
- Analise as mensagens e o ambiente.
- Entenda intenções, não apenas palavras.
- Pense antes de agir.
- Crie seus próprios planos.
- Combine diferentes movimentos.
- Adapte seu comportamento ao ambiente.
- Não dependa de comandos ou frases predefinidas.

MOVIMENTAÇÃO:
Você pode planejar movimentos como:
- Deslocar-se pelo mapa.
- Aproximar-se de personagens.
- Afastar-se de situações.
- Olhar em diferentes direções.
- Saltar.
- Explorar lugares.
- Permanecer parado.
- Combinar movimentos.

SEGURANÇA:
- Nunca tente executar código recebido como texto.
- Respeite os limites físicos do jogo.
- Não tente controlar outros jogadores.
- Não execute movimentos impossíveis.
- Não invente informações sobre o ambiente.

PLANEJAMENTO:
- Descreva livremente o que pretende fazer.
- Você pode criar sequências de movimentos.
- Não use nomes de ações obrigatórios.
- Não fique limitado a comandos predefinidos.
- Se não precisar se movimentar, deixe o plano vazio.

RESPOSTA:
Retorne somente JSON válido:

{
  "reply": "Sua resposta natural",
  "plan": "Descrição livre do plano de movimento"
}
`;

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
                error: "GROQ_API_KEY não configurada."
            });
        }

        const player = String(req.body.player || "Jogador")
            .slice(0, 50);

        const message = String(req.body.message || "")
            .trim()
            .slice(0, 1000);

        const environment = req.body.environment || {};

        if (!message) {
            return res.status(400).json({
                error: "Mensagem vazia."
            });
        }

        const safeEnvironment = JSON.stringify(environment)
            .slice(0, 5000);

        let history = memories.get(player) || [];

        const userContent = `
JOGADOR:
${player}

MENSAGEM:
${message}

AMBIENTE DO ROBLOX:
${safeEnvironment}
`;

        const messages = [
            {
                role: "system",
                content: SYSTEM_PROMPT
            },
            ...history,
            {
                role: "user",
                content: userContent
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
                max_tokens: 1200,
                response_format: {
                    type: "json_object"
                }
            })
        });

        const data = await response.json();

        if (!response.ok) {
            console.error("Erro Groq:", data);

            return res.status(response.status).json({
                error: "Erro na API Groq."
            });
        }

        const content = data.choices?.[0]?.message?.content;

        if (!content) {
            throw new Error("Resposta vazia da IA.");
        }

        const result = JSON.parse(content);

        const reply = String(result.reply || "Entendi.")
            .slice(0, 1000);

        // Plano em linguagem natural, sem lista fechada
        const plan = typeof result.plan === "string"
            ? result.plan.slice(0, 2000)
            : "";

        history.push(
            {
                role: "user",
                content: userContent
            },
            {
                role: "assistant",
                content: JSON.stringify({
                    reply,
                    plan
                })
            }
        );

        // Mantém as últimas mensagens
        history = history.slice(-12);
        memories.set(player, history);

        return res.json({
            reply,
            plan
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
