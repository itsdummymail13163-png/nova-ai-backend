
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
        return jsonResponse(
          { error: "Message is required" },
          400
        );
      }

      const messages = [
        {
          role: "system",
          content:
            "You are NOVA, a helpful personal AI assistant. " +
            "Understand and reply naturally in English, Urdu and Roman Urdu. " +
            "Be accurate, friendly and clear. " +
            "Never claim a device action happened unless it actually happened."
        }
      ];

      // Support conversation history from future app updates.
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
          max_tokens: 1024,
          temperature: 0.7,
          chat_template_kwargs: {
            enable_thinking: false
          }
        }
      );

      // Handle different Workers AI response formats.
      const answer =
        result?.response ||
        result?.text ||
        result?.choices?.[0]?.message?.content ||
        result?.result?.response ||
        result?.output_text ||
        "";

      if (!answer || typeof answer !== "string" || !answer.trim()) {
        return jsonResponse({
          error: "AI returned an empty response",
          details: "No readable text was found in the model response."
        }, 502);
      }

      return jsonResponse({
        reply: answer.trim()
      });

    } catch (error) {
      return jsonResponse({
        error: "NOVA AI request failed",
        details: String(error?.message || error)
      }, 500);
    }
  }
};
