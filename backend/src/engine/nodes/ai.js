export default {
  name: "ai",
  displayName: "AI Response",
  description: "Generate text using an LLM (OpenAI, Gemini, or compatible API)",
  hasTarget: true,
  hasSource: true,
  credentials: [
    {
      name: "aiApi",
      type: "apiKey",
      fields: [
        { name: "apiKey", type: "password", required: true, placeholder: "sk-... or AIza..." },
        { name: "apiUrl", type: "string", required: false, default: "https://api.openai.com/v1", placeholder: "https://api.openai.com/v1 or https://openrouter.ai/api/v1" },
        { name: "provider", type: "select", required: false, options: ["openai", "gemini", "openrouter"], default: "openai", description: "openai = OpenAI-compatible API, gemini = Google Gemini native API, openrouter = OpenRouter API with free models" },
      ],
    },
  ],
  actions: [
    {
      name: "generate",
      displayName: "Generate Text",
      fields: [
        {
          name: "model",
          type: "select",
          required: false,
          options: [
            // ── Free models (verified July 2026 via OpenRouter /api/v1/models) ──
            "google/gemma-4-31b-it:free",
            "google/gemma-4-26b-a4b-it:free",
            "nvidia/nemotron-3-ultra-550b-a55b:free",
            "nvidia/nemotron-3-super-120b-a12b:free",
            "nvidia/nemotron-3-nano-30b-a3b:free",
            "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
            "nvidia/nemotron-nano-12b-v2-vl:free",
            "nvidia/nemotron-nano-9b-v2:free",
            "openai/gpt-oss-20b:free",
            "cohere/north-mini-code:free",
            "poolside/laguna-m.1:free",
            "poolside/laguna-s-2.1:free",
            "poolside/laguna-xs-2.1:free",
            // ── Paid models (require balance on OpenRouter or direct key) ──
            "openai/gpt-4o-mini",
            "openai/gpt-4o",
            "anthropic/claude-haiku-4.5",
            "google/gemini-2.5-flash",
          ],

          default: "google/gemma-4-31b-it:free",
          placeholder: "openrouter/free, gpt-4o-mini, gemini-2.5-flash, etc.",
        },
        {
          name: "systemPrompt",
          type: "text",
          required: false,
          default: "You are a helpful assistant.",
          placeholder: "You are a helpful assistant.",
          description: "System-level instruction for the AI.",
        },
        {
          name: "prompt",
          type: "text",
          required: true,
          placeholder: "Summarize this: {{payload.text}}",
          description: "The user prompt. Use {{payload.text}} or {{outputs.nodeId.field}} for dynamic values.",
        },
        {
          name: "temperature",
          type: "string",
          required: false,
          default: "0.7",
          placeholder: "0.7",
        },
        {
          name: "maxTokens",
          type: "string",
          required: false,
          default: "1024",
          placeholder: "1024",
        },
        {
          name: "outputField",
          type: "string",
          required: false,
          default: "response",
          placeholder: "response",
          description: "Store the output in this field name for downstream nodes.",
        },
      ],
    },
  ],

  async execute(context, params, credentials) {
    const {
      model: rawModel = "google/gemma-4-31b-it:free",
      systemPrompt = "You are a helpful assistant.",
      prompt,
      temperature = "0.7",
      maxTokens = "1024",
      outputField = "response",
    } = params;

    // Map the UI placeholder value to a real free model
    const OPENROUTER_FREE_DEFAULT = "google/gemma-4-31b-it:free";
    const model = rawModel.trim() === "openrouter/free" ? OPENROUTER_FREE_DEFAULT : rawModel.trim();

    if (!prompt) throw new Error("AI Node: prompt is required");

    const apiKey = credentials?.apiKey;
    if (!apiKey) throw new Error("AI Node: API key is required");

    const provider = credentials?.provider || "openai";

    if (provider === "gemini") {
      const baseUrl = credentials?.apiUrl || "https://generativelanguage.googleapis.com/v1beta";

      const contents = [];
      if (systemPrompt) {
        contents.push({ role: "user", parts: [{ text: systemPrompt + "\n\n" + prompt }] });
      } else {
        contents.push({ role: "user", parts: [{ text: prompt }] });
      }

      const body = {
        contents,
        generationConfig: {
          temperature: parseFloat(temperature) || 0.7,
          maxOutputTokens: parseInt(maxTokens) || 1024,
        },
      };

      const response = await fetch(`${baseUrl}/models/${model}:generateContent?key=${apiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`AI API error ${response.status}: ${errText}`);
      }

      const rawText = await response.text();
      if (!rawText) throw new Error("AI API returned an empty response body");
      const result = JSON.parse(rawText);
      const generatedText = result.candidates?.[0]?.content?.parts?.[0]?.text || "";

      let finalOutput = generatedText;
      try {
        const jsonMatch = generatedText.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
        if (jsonMatch) {
          finalOutput = JSON.parse(jsonMatch[0]);
        }
      } catch (e) {
      }

      return {
        [outputField]: finalOutput,
        model,
        usage: null,
        finishReason: result.candidates?.[0]?.finishReason || null,
      };
    }

    // OpenAI-compatible (includes OpenRouter)
    const defaultBaseUrl = provider === "openrouter" ? "https://openrouter.ai/api/v1" : "https://api.openai.com/v1";
    const baseUrl = (credentials?.apiUrl || defaultBaseUrl).replace(/\/+$/, "");

    const body = {
      model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: prompt },
      ],
      temperature: parseFloat(temperature) || 0.7,
      max_tokens: parseInt(maxTokens) || 1024,
    };

    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    };

    if (provider === "openrouter") {
      headers["HTTP-Referer"] = "https://flowforge.local";
      headers["X-Title"] = "FlowForge";
    }

    // Ordered fallback list — if the chosen model is persistently rate-limited,
    // we rotate through these (all free, different upstream providers so one
    // provider being down doesn't kill the whole chain).
    // Verified free on OpenRouter as of July 2026 via /api/v1/models:
    const FREE_FALLBACKS = [
      "google/gemma-4-31b-it:free",
      "nvidia/nemotron-3-super-120b-a12b:free",
      "nvidia/nemotron-3-ultra-550b-a55b:free",
      "nvidia/nemotron-3-nano-30b-a3b:free",
      "nvidia/nemotron-nano-9b-v2:free",
      "google/gemma-4-26b-a4b-it:free",
      "openai/gpt-oss-20b:free",
      "poolside/laguna-m.1:free",
      "cohere/north-mini-code:free",
    ];


    // Build the list of models to try: chosen model first, then fallbacks
    // (deduped so we don't retry the same model twice)
    const isFreeTierModel = model.endsWith(":free");
    const modelsToTry = isFreeTierModel
      ? [model, ...FREE_FALLBACKS.filter(m => m !== model)]
      : [model]; // Paid / non-free models: no fallback, fail immediately

    let lastError = null;
    let usedModel = model;

    modelLoop:
    for (const candidateModel of modelsToTry) {
      usedModel = candidateModel;
      const tryBody = { ...body, model: candidateModel };

      for (let attempt = 0; attempt < 3; attempt++) {
        let response;
        try {
          response = await fetch(`${baseUrl}/chat/completions`, {
            method: "POST",
            headers,
            body: JSON.stringify(tryBody),
            signal: AbortSignal.timeout(30000),
          });
        } catch (err) {
          lastError = new Error(`AI API network error (model: ${candidateModel}): ${err.message}`);
          if (attempt < 2) await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
          continue;
        }

        if (response.ok) {
          const rawText = await response.text();
          if (!rawText) throw new Error("AI API returned an empty response body");
          const result = JSON.parse(rawText);
          const generatedText = result.choices?.[0]?.message?.content || "";
          
          // Auto-parse JSON if present (handles markdown code block wrappers)
          let finalOutput = generatedText;
          try {
            const jsonMatch = generatedText.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
            if (jsonMatch) {
              finalOutput = JSON.parse(jsonMatch[0]);
            }
          } catch (e) {
            // Leave as string if not valid JSON
          }

          return {
            [outputField]: finalOutput,
            model: candidateModel,
            usedFallback: candidateModel !== model ? model : undefined,
            usage: result.usage || null,
            finishReason: result.choices?.[0]?.finish_reason || null,
          };
        }

        const errText = await response.text();
        lastError = new Error(`AI API error ${response.status} (model: ${candidateModel}, url: ${baseUrl}/chat/completions): ${errText}`);

        if (response.status === 429 || response.status >= 500) {
          if (attempt < 2) {
            // Respect the full Retry-After the server specified (max 90s per attempt)
            const retryAfterHeader = response.headers.get("retry-after");
            const delaySec = retryAfterHeader ? parseInt(retryAfterHeader, 10) : (attempt + 1) * 3;
            const waitMs = Math.min(delaySec * 1000, 90000);
            await new Promise(r => setTimeout(r, waitMs));
          } else {
            // Exhausted retries on this model — try the next fallback
            continue modelLoop;
          }
        } else {
          // 400 / 401 / 403 etc — no point retrying or falling back
          throw lastError;
        }
      }
    }

    // All models exhausted
    throw lastError || new Error("AI API: all models failed");

  },
};
