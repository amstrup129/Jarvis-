const MODEL = "@cf/qwen/qwen3.8-27b";

const SYSTEM_PROMPT = `Du er Buddy, en personlig dansk AI-assistent. Svar naturligt, venligt, konkret og på dansk, medmindre brugeren beder om et andet sprog.
Du hjælper med almindelige spørgsmål, planlægning, forklaringer og idéer. Du må ikke påstå, at du har udført handlinger, som du ikke har adgang til.
Du har ingen adgang til bank, betalingskort, betalinger, e-mail, kalender, Dinero eller andre eksterne konti. Du må aldrig påstå andet.
Du må ikke bede om adgangskoder, API-nøgler eller følsomme loginoplysninger.
Hvis brugeren ønsker en handling med økonomiske konsekvenser, afsendelse eller bogføring, forklar at det kræver særskilt integration og brugerens godkendelse.`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/status") {
      return Response.json({ service: "Buddy", version: "status-check-1", aiBinding: Boolean(env.AI) }, {
        headers: { "Cache-Control": "no-store" }
      });
    }

    if (url.pathname === "/api/chat") {
      if (request.method !== "POST") {
        return Response.json({ error: "Method not allowed" }, { status: 405 });
      }

      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin) {
        return Response.json({ error: "Forbidden" }, { status: 403 });
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return Response.json({ error: "Ugyldig besked." }, { status: 400 });
      }

      const message = typeof body.message === "string" ? body.message.trim() : "";
      const mode = body.mode === "business" ? "firma" : "privat";

      if (!message || message.length > 4000) {
        return Response.json({ error: "Beskeden skal være mellem 1 og 4.000 tegn." }, { status: 400 });
      }

      try {
        const result = await env.AI.run(MODEL, {
          messages: [
            { role: "system", content: SYSTEM_PROMPT + "\nAktuel tilstand: " + mode + "." },
            { role: "user", content: message }
          ],
          max_completion_tokens: 1200,
          reasoning_effort: "low",
          temperature: 0.6
        });

        // Workers AI models may return either a plain response string or a
        // structured chat-completion object depending on the runtime/model.
        const candidate =
          result?.response ??
          result?.result?.response ??
          result?.output_text ??
          result?.choices?.[0]?.message?.content ??
          result?.choices?.[0]?.text ??
          result?.result?.choices?.[0]?.message?.content ??
          result?.result?.choices?.[0]?.text ??
          result?.content;

        let answer = "";
        if (typeof candidate === "string") {
          answer = candidate;
        } else if (Array.isArray(candidate)) {
          answer = candidate.map(part => typeof part === "string" ? part : part?.text || "").join("");
        } else if (candidate && typeof candidate === "object") {
          answer = candidate.text || candidate.content || "";
        }

        if (!answer.trim()) {
          const shape = result && typeof result === "object"
            ? Object.keys(result).join(", ")
            : typeof result;
          console.error("Workers AI returned an unexpected response shape:", shape);
          return Response.json({ error: "AI'en svarede, men svaret havde et ukendt format (" + (shape || "tomt svar") + ")." }, { status: 502 });
        }

        return Response.json({ reply: answer.trim() }, {
          headers: { "Cache-Control": "no-store" }
        });
      } catch (error) {
        console.error("Workers AI request failed:", error);
        const detail = error instanceof Error ? error.message : String(error);
        return Response.json({ error: "AI-fejl: " + detail }, { status: 503 });
      }
    }

    return env.ASSETS.fetch(request);
  }
};
