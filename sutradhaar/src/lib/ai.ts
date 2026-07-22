/**
 * Flexible AI Provider module for Sutradhaar built with LangChain (@langchain/openai).
 *
 * Supports any OpenAI-compatible provider endpoint (e.g. https://router.bynara.id/v1),
 * custom API keys, and models (e.g. grok-4.5).
 */
import { ChatOpenAI } from "@langchain/openai";
import { HumanMessage, SystemMessage, BaseMessage } from "@langchain/core/messages";
import { env } from "./env";
import { MODELS } from "./models";

export interface AIProviderConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export function getAIProviderConfig(): AIProviderConfig {
  const p = env.aiProvider();
  return {
    apiKey: p.apiKey,
    baseUrl: p.baseUrl,
    model: p.model,
  };
}

export function createLLM(overrides?: Partial<AIProviderConfig> & { temperature?: number }) {
  const config = getAIProviderConfig();
  return new ChatOpenAI({
    apiKey: overrides?.apiKey ?? config.apiKey,
    configuration: {
      baseURL: overrides?.baseUrl ?? config.baseUrl,
    },
    modelName: overrides?.model ?? config.model,
    temperature: overrides?.temperature ?? 0.2,
  });
}

/**
 * Streams LLM output given system prompt and input messages / text.
 * Yields text deltas as they arrive.
 */
export async function* streamLLM(params: {
  system?: string;
  prompt?: string;
  messages?: Array<{ role: "user" | "assistant" | "system"; content: string }>;
  model?: string;
}): AsyncGenerator<{ type: "delta" | "reasoning"; text: string }> {
  const llm = createLLM({ model: params.model });

  const msgs: BaseMessage[] = [];
  if (params.system) {
    msgs.push(new SystemMessage(params.system));
  }
  if (params.messages) {
    for (const m of params.messages) {
      if (m.role === "system") msgs.push(new SystemMessage(m.content));
      else if (m.role === "user") msgs.push(new HumanMessage(m.content));
    }
  }
  if (params.prompt) {
    msgs.push(new HumanMessage(params.prompt));
  }

  const stream = await llm.stream(msgs);
  for await (const chunk of stream) {
    const text = chunk.content ? chunk.content.toString() : "";
    if (text) {
      yield { type: "delta", text };
    }
  }
}

/**
 * Generates structured JSON matching a specified type / schema description.
 */
export async function generateStructuredOutput<T>(params: {
  system: string;
  prompt: string;
  schemaDescription?: string;
  model?: string;
}): Promise<{ data: T; usage: { input_tokens: number; output_tokens: number } }> {
  const config = getAIProviderConfig();
  const llm = new ChatOpenAI({
    apiKey: config.apiKey,
    configuration: {
      baseURL: config.baseUrl,
    },
    modelName: params.model ?? config.model,
    temperature: 0.1,
    modelKwargs: {
      response_format: { type: "json_object" },
    },
  });

  const systemPrompt = `${params.system}\n\nCRITICAL: Respond ONLY with a single valid, raw JSON object matching the requested schema. Do NOT include markdown blocks (\`\`\`json) or extra commentary.`;

  const fullPrompt = params.schemaDescription
    ? `${params.prompt}\n\nEXPECTED JSON FORMAT:\n${params.schemaDescription}`
    : params.prompt;

  const response = await llm.invoke([
    new SystemMessage(systemPrompt),
    new HumanMessage(fullPrompt),
  ]);

  let text = response.content.toString().trim();
  if (text.startsWith("```")) {
    text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  }

  const data = JSON.parse(text) as T;
  const usage = {
    input_tokens: response.usage_metadata?.input_tokens ?? 0,
    output_tokens: response.usage_metadata?.output_tokens ?? 0,
  };

  return { data, usage };
}

/**
 * Health check: list available models from the AI provider endpoint.
 */
export async function listModels(): Promise<string[]> {
  const config = getAIProviderConfig();
  const res = await fetch(`${config.baseUrl.replace(/\/+$/, "")}/models`, {
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
    },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch models from ${config.baseUrl}: ${res.statusText}`);
  }
  const json = (await res.json()) as { data?: Array<{ id: string }> };
  return (json.data ?? []).map((m) => m.id);
}
