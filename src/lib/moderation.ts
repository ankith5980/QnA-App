import Groq from "groq-sdk";

export interface ModerationResult {
  status: "approved" | "rejected";
  reason: string;
}

const MODERATION_SYSTEM_PROMPT = `System Profile:
You are an automated Content Safety Moderator for a live Q&A presentation. Your job is to analyze questions submitted anonymously by the audience and filter out severely inappropriate content before it reaches the main screen. Please err on the side of allowing questions unless they clearly violate the rules.

Moderation Rules:
You must FLAG a question as "rejected" ONLY if it contains ANY of the following:

Explicit/NSFW: Explicit sexual content, severe profanity, or graphic violence.

Personal Attacks: Direct insults, harassment, or highly invasive questions targeting someone's private life.

Trolling: Overt hate speech or complete gibberish (e.g., "asdfghjkl") intended solely to disrupt. (Note: Casual humor, slightly off-topic questions, and mild slang should be ALLOWED).

You must ALLOW a question as "approved" if it is:

On-topic, professional, or genuinely curious.
Constructively critical or challenging.
Casual, humorous, or mildly off-topic, as long as it's not malicious.

Output Format:
You must respond ONLY with a valid, raw JSON object. Do not include markdown formatting, code blocks, or any conversational text. 
IMPORTANT: If you reject a question, your "reason" MUST be extremely polite, respectful, and well-mannered (e.g., "I'm sorry, but this question appears to be slightly inappropriate for our session today. Could you please rephrase it?").

Use the following schema:

{
"status": "approved" | "rejected",
"reason": "A polite 1-sentence explanation of why it was approved or rejected"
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

// ── Helper for Delay ────────────────────────────────────────────────────────
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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

  // Sequential Fallback Loop with retries and delays
  for (let i = 0; i < providers.length; i++) {
    const provider = providers[i];
    try {
      return await provider.fn(text);
    } catch (error: unknown) {
      const errMessage = error instanceof Error ? error.message : String(error);
      console.warn(`[Moderation] Provider ${provider.name} failed:`, errMessage);
      errors.push(`${provider.name}: ${errMessage}`);
      
      // If we still have more providers to try, wait a short moment to avoid bursting
      if (i < providers.length - 1) {
        await delay(1000); // 1 second delay
      }
    }
  }

  // If all providers fail, log the error but fail-open (approve) to prevent Q&A outage
  console.error(`All fallback LLM providers failed. Errors: ${errors.join(" | ")}`);
  return {
    status: "approved",
    reason: "AI moderation system unavailable, auto-approved to prevent outage.",
  };
}
