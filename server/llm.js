export function llmStatus() {
  if (process.env.GROQ_API_KEY) return { enabled: true, provider: "groq" };
  if (process.env.GEMINI_API_KEY) return { enabled: true, provider: "gemini" };
  if (process.env.OPENAI_API_KEY) return { enabled: true, provider: "openai" };
  return { enabled: false, provider: "rule-based" };
}

async function postJson(url, headers, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`LLM HTTP ${res.status}: ${text.slice(0, 200)}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function completeJson(system, user) {
  const status = llmStatus();
  if (!status.enabled) return null;
  try {
    if (status.provider === "groq" || status.provider === "openai") {
      const groq = status.provider === "groq";
      const data = await postJson(
        groq
          ? "https://api.groq.com/openai/v1/chat/completions"
          : "https://api.openai.com/v1/chat/completions",
        {
          Authorization: `Bearer ${groq ? process.env.GROQ_API_KEY : process.env.OPENAI_API_KEY}`,
        },
        {
          model: groq
            ? process.env.GROQ_MODEL || "llama-3.1-8b-instant"
            : process.env.OPENAI_MODEL || "gpt-4o-mini",
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }
      );
      return JSON.parse(data.choices?.[0]?.message?.content || "null");
    }
    if (status.provider === "gemini") {
      const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`;
      const data = await postJson(url, {}, {
        generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
        contents: [{ role: "user", parts: [{ text: `${system}\n\n${user}` }] }],
      });
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      return text ? JSON.parse(text) : null;
    }
  } catch (err) {
    console.warn("LLM call failed, using template fallback:", err.message);
    return null;
  }
  return null;
}
