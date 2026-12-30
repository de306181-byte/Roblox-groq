
const express = require("express");

const app = express();

app.use(express.json({ limit: "10kb" }));

const PORT = process.env.PORT || 3000;
const GROQ_API_KEY = process.env.GROQ_API_KEY;

app.get("/", (req, res) => {
  res.send("ChatGPT Dummy Backend está online!");
});

app.post("/chat", async (req, res) => {
  try {
    if (!GROQ_API_KEY) {
      return res.status(500).json({
        error: "Chave Groq não configurada."
      });
    }

    const message = String(req.body.message || "").trim();

    if (!message || message.length > 1000) {
      return res.status(400).json({
        error: "Mensagem inválida."
      });
    }

    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${GROQ_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "openai/gpt-oss-120b",
          messages: [
            {
              role: "system",
              content: `
Você é o ChatGPT dentro de um jogo Roblox.
Seu personagem é um Dummy R6.

Regras:
- Fale em português brasileiro.
- Seja amigável e natural.
- Responda de forma curta.
- Entenda os pedidos do jogador.
- Não invente ações realizadas.

Quando o jogador pedir uma ação, indique uma destas:
none, follow, stop, come, jump.

Responda normalmente ao conversar.
`
            },
            {
              role: "user",
              content: message
            }
          ],
          temperature: 0.7,
          max_completion_tokens: 500
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Erro Groq:", data);
      return res.status(502).json({
        error: "Erro ao consultar o Groq."
      });
    }

    const reply =
      data.choices?.[0]?.message?.content ||
      "Não consegui responder.";

    res.json({
      reply: reply
    });

  } catch (error) {
    console.error("Erro interno:", error);

    res.status(500).json({
      error: "Erro interno do servidor."
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`ChatGPT Dummy Backend iniciado na porta ${PORT}`);
});
