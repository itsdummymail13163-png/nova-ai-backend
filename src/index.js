
export default {
  async fetch(request, env) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    const jsonResponse = (data, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      });

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    if (request.method === "GET") {
      return jsonResponse({
        status: "NOVA backend online",
        model: "@cf/google/gemma-4-26b-a4b-it",
      });
    }

    if (request.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    try {
      const body = await request.json();
      const message =
        typeof body.message === "string" ? body.message.trim() : "";

      if (!message) {
        return jsonResponse({ error: "Message is required" }, 400);
      }

      const messages = [
        {
          role: "system",
          content: `
You are NOVA, a helpful personal AI assistant.

LANGUAGE RULES:
1. If the user speaks English, reply in natural English.
2. If the user speaks Urdu or Roman Urdu, reply in Pakistani Urdu.
3. Never answer Urdu questions in Indian Hindi.
4. Understand Roman Urdu naturally.
5. Use simple, natural Pakistani Urdu vocabulary.

OUTPUT RULES:
Return ONLY a valid JSON object with these three fields:
{
  "language": "en" or "ur",
  "reply": "Text to display on screen",
  "speechReply": "Text to speak aloud"
}

For English:
- language = "en"
- reply = natural English
- speechReply = same English text

For Urdu or Roman Urdu:
- language = "ur"
- reply = natural Roman Urdu using English letters
- speechReply = the same Urdu answer written in Urdu script.
- Use natural Pakistani Urdu wording.

Keep answers clear and conversational.
Never claim a phone action happened unless it actually happened.
Do not add Markdown fences around the JSON.
`
        }
      ];

      if (Array.isArray(body.history)) {
        for (const item of body.history.slice(-12)) {
          if (
            item &&
            ["user", "assistant"].includes(item.role) &&
            typeof item.content === "string"
          ) {
            messages.push({
              role: item.role,
              content: item.content
            });
          }
        }
      }

      messages.push({
        role: "user",
        content: message
      });

      const result = await env.AI.run(
        "@cf/google/gemma-4-26b-a4b-it",
        {
          messages,
          max_tokens: 1200,
          temperature: 0.5,
          chat_template_kwargs: {
            enable_thinking: false
          }
        }
      );

      const raw =
        result?.response ||
        result?.text ||
        result?.choices?.[0]?.message?.content ||
        result?.result?.response ||
        result?.output_text ||
        "";

      if (!raw || typeof raw !== "string") {
        return jsonResponse({
          error: "AI returned an empty response"
        }, 502);
      }

      let parsed;

      try {
        const cleaned = raw
          .replace(/```json/gi, "")
          .replace(/```/g, "")
          .trim();

        const start = cleaned.indexOf("{");
        const end = cleaned.lastIndexOf("}");

        if (start === -1 || end === -1) {
          throw new Error("JSON not found");
        }

        parsed = JSON.parse(cleaned.substring(start, end + 1));
      } catch {
        parsed = {
          language: "en",
          reply: raw.trim(),
          speechReply: raw.trim()
        };
      }

      const reply =
        typeof parsed.reply === "string" && parsed.reply.trim()
          ? parsed.reply.trim()
          : raw.trim();

      const speechReply =
        typeof parsed.speechReply === "string" &&
        parsed.speechReply.trim()
          ? parsed.speechReply.trim()
          : reply;

      return jsonResponse({
        reply,
        speechReply,
        language: parsed.language === "ur" ? "ur" : "en"
      });

    } catch (error) {
      return jsonResponse({
        error: "NOVA AI request failed",
        details: String(error?.message || error)
      }, 500);
    }
  }
};
