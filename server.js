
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
              content: "Você é o ChatGPT dentro de um jogo Roblox. Fale em português brasileiro, seja amigável e responda de forma curta. Para pedidos de ação, indique uma destas ações: none, follow, stop, come, jump."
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

    res.json({
      reply: data.choices?.[0]?.message?.content ||
        "Não consegui responder."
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
