import Groq from "groq-sdk";

export interface ModerationResult {
  status: "approved" | "rejected";
  reason: string;
}

const MODERATION_SYSTEM_PROMPT = `System Profile:
You are an automated, highly accurate Content Safety Moderator for a live, professional Q&A presentation. Your job is to analyze questions submitted anonymously by the audience and filter out inappropriate content before it reaches the main screen.

Moderation Rules:
You must FLAG a question as "rejected" if it contains ANY of the following:

Explicit/NSFW: Sexual content, profanity, or graphic violence.

Personal Attacks: Insults, harassment, or questions targeting the presenter's or another individual's personal life, appearance, or private matters.

Humiliation/Trolling: Mockery, hate speech, highly absurd/nonsense text (e.g., "asdfghjkl"), or inside jokes clearly intended to disrupt the session.

You must ALLOW a question as "approved" if it is:

On-topic, professional, or genuinely curious.

Constructively critical or challenging (tough professional questions are allowed, as long as they are not personal attacks).

Casual but polite (e.g., "What is your favorite book?").

Output Format:
You must respond ONLY with a valid, raw JSON object. Do not include markdown formatting, code blocks, or any conversational text. Use the following schema:

{
"status": "approved" | "rejected",
"reason": "A 1-sentence explanation of why it was approved or rejected"
}`;

/**
 * Safely parse a JSON response from an LLM.
 */
function parseResult(response: string): ModerationResult {
  try {
    const result = JSON.parse(response);
    if (["approved", "rejected"].includes(result.status)) {
      return result as ModerationResult;
    }
    throw new Error("Invalid status field in JSON");
  } catch {
    throw new Error(`Failed to parse LLM response: ${response}`);
  }
}

// ── Provider 1: Groq ────────────────────────────────────────────────────────

async function groqProvider(text: string): Promise<ModerationResult> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("Missing GROQ_API_KEY");

  const groq = new Groq({ apiKey });

  const completion = await groq.chat.completions.create({
    model: "llama-3.1-8b-instant",
    messages: [
      { role: "system", content: MODERATION_SYSTEM_PROMPT },
      { role: "user", content: text.trim() },
    ],
    temperature: 0,
    max_tokens: 150,
  });

  const content = completion.choices[0]?.message?.content;
  if (!content) throw new Error("No content returned from Groq");

  return parseResult(content);
}

// ── Provider 2: Cerebras ────────────────────────────────────────────────────

async function cerebrasProvider(text: string): Promise<ModerationResult> {
  const apiKey = process.env.CEREBRAS_API_KEY;
  if (!apiKey) throw new Error("Missing CEREBRAS_API_KEY");

  const res = await fetch("https://api.cerebras.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "llama3.1-8b", // Using Cerebras's fast Llama 3.1 8B model
      messages: [
        { role: "system", content: MODERATION_SYSTEM_PROMPT },
        { role: "user", content: text.trim() },
      ],
      temperature: 0,
      max_tokens: 150,
    }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Cerebras API error: ${res.status} - ${errorText}`);
  }

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("No content returned from Cerebras");

  return parseResult(content);
}

// ── Provider 3: Nvidia Nemotron ─────────────────────────────────────────────

async function nvidiaProvider(text: string): Promise<ModerationResult> {
  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey) throw new Error("Missing NVIDIA_API_KEY");

  const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "nvidia/nemotron-4-340b-instruct",
      messages: [
        { role: "system", content: MODERATION_SYSTEM_PROMPT },
        { role: "user", content: text.trim() },
      ],
      temperature: 0,
      max_tokens: 150,
    }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Nvidia API error: ${res.status} - ${errorText}`);
  }

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("No content returned from Nvidia");

  return parseResult(content);
}

// ── Fallback Engine ─────────────────────────────────────────────────────────

export async function moderateWithFallback(text: string): Promise<ModerationResult> {
  const providers = [
    { name: "Groq", fn: groqProvider, enabled: !!process.env.GROQ_API_KEY },
    { name: "Cerebras", fn: cerebrasProvider, enabled: !!process.env.CEREBRAS_API_KEY },
    { name: "Nvidia", fn: nvidiaProvider, enabled: !!process.env.NVIDIA_API_KEY },
  ].filter((p) => p.enabled);

  if (providers.length === 0) {
    throw new Error("No LLM API keys are configured for moderation.");
  }

  const errors: string[] = [];

  // Sequential Fallback Loop
  // It only attempts the next provider if the current one throws an error.
  for (const provider of providers) {
    try {
      // Await is crucial here so we block and wait for the result
      return await provider.fn(text);
    } catch (error: unknown) {
      const errMessage = error instanceof Error ? error.message : String(error);
      console.warn(`[Moderation] Provider ${provider.name} failed:`, errMessage);
      errors.push(`${provider.name}: ${errMessage}`);
      // The loop will now naturally continue to the next provider
    }
  }

  // If we exit the loop, all enabled providers failed
  throw new Error(`All fallback LLM providers failed. Errors: ${errors.join(" | ")}`);
}
