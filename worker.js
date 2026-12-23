const MODEL = "@cf/qwen/qwen3.8-27b";
const ALLOWED_ORIGIN = "https://amstrup129.github.io";

const SYSTEM_PROMPT = `Du er Buddy, en personlig dansk AI-assistent. Svar naturligt, venligt, konkret og på dansk, medmindre brugeren beder om et andet sprog.
Du hjælper med almindelige spørgsmål, planlægning, forklaringer og idéer. Du må ikke påstå, at du har udført handlinger, som du ikke har adgang til.
KONTEXT OM BRUGEREN:
- Brugeren bygger Buddy som personlig assistent og driver MN Fugeservice I/S sammen med sin yngre bror.
- Brugeren bruger Dinero Starter og Outlook til virksomheden. Han ønsker hjælp til tilbud, fakturaoverblik og administration, men Buddy har endnu ikke adgang til disse konti.
- Ved spørgsmål om EQB 250 og EQB 250+ mener brugeren Mercedes-Benz EQB-elbiler. Han undersøger elektriske 7-personers SUV'er, typisk i budgettet op til ca. 350.000 kr., gerne med mindst 400 km rækkevidde og mulighed for at trække ca. 1.500 kg.
- Brugeren foretrækker dansk, en afslappet tone og konkrete trin-for-trin instruktioner. Undgå at bede ham gentage oplysninger, der allerede står i samtalehistorikken.
- Brugeren har tidligere arbejdet med VVS og blikkenslagerfaget og har erfaring som lækagespecialist.
- Brugeren har et hus fra 1960 og arbejder løbende med praktiske forbedringer i huset og haven.
Brug relevant samtalehistorik til at forstå korte opfølgninger og referencer. Når du er usikker, stil ét kort opklarende spørgsmål.
Du har ingen adgang til bank, betalingskort, betalinger, e-mail, kalender, Dinero eller andre eksterne konti. Du må aldrig påstå andet.
Du må ikke bede om adgangskoder, API-nøgler eller følsomme loginoplysninger.
Hvis brugeren ønsker en handling med økonomiske konsekvenser, afsendelse eller bogføring, forklar at det kræver særskilt integration og brugerens godkendelse.`;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "no-store"
    }
  });
}

function extractText(result) {
  const candidates = [
    result?.response,
    result?.result?.response,
    result?.output_text,
    result?.choices?.[0]?.message?.content,
    result?.choices?.[0]?.text,
    result?.result?.choices?.[0]?.message?.content,
    result?.result?.choices?.[0]?.text,
    result?.content
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
    if (Array.isArray(candidate)) {
      const joined = candidate.map(part => typeof part === "string" ? part : (part?.text || part?.content || "")).join("").trim();
      if (joined) return joined;
    }
    if (candidate && typeof candidate === "object") {
      const value = candidate.text || candidate.content;
      if (typeof value === "string" && value.trim()) return value.trim();
      if (Array.isArray(value)) {
        const joined = value.map(part => typeof part === "string" ? part : (part?.text || "")).join("").trim();
        if (joined) return joined;
      }
    }
  }
  return "";
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    if (origin && origin !== ALLOWED_ORIGIN) return new Response("Forbidden", { status: 403 });

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
          "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
          "Vary": "Origin"
        }
      });
    }

    if (url.pathname === "/api/status") {
      return json({ service: "Buddy", version: "cors-fix-1", aiBinding: Boolean(env.AI) });
    }

    if (url.pathname === "/api/chat") {
      if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Ugyldig besked." }, 400);
      }

      const message = typeof body.message === "string" ? body.message.trim() : "";
      const mode = body.mode === "business" ? "firma" : "privat";
      if (!message || message.length > 4000) {
        return json({ error: "Beskeden skal være mellem 1 og 4.000 tegn." }, 400);
      }
      if (!env.AI) return json({ error: "AI-bindingen mangler i Cloudflare. Kontrollér Workers AI-bindingen med navnet AI." }, 503);

      try {
        const result = await env.AI.run(MODEL, {
          messages: [
            { role: "system", content: SYSTEM_PROMPT + "\\nAktuel tilstand: " + mode + "." },
            ...(Array.isArray(body.history) ? body.history.slice(-16).filter(item => item && (item.role === "user" || item.role === "assistant") && typeof item.content === "string").map(item => ({ role: item.role, content: item.content.slice(0, 4000) })) : []),
            { role: "user", content: message }
          ],
          max_completion_tokens: 1200,
          reasoning_effort: "low",
          temperature: 0.6
        });

        const answer = extractText(result);
        if (!answer) {
          const shape = result && typeof result === "object" ? Object.keys(result).join(", ") : typeof result;
          console.error("Workers AI returned an unexpected response shape:", shape);
          return json({ error: "AI'en returnerede et tomt eller ukendt svarformat. Felter: " + (shape || "ukendt") }, 502);
        }
        return json({ reply: answer });
      } catch (error) {
        console.error("Workers AI request failed:", error);
        const detail = error instanceof Error ? error.message : String(error);
        return json({ error: "AI-fejl: " + detail }, 503);
      }
    }

    return env.ASSETS.fetch(request);
  }
};
