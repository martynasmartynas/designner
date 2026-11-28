import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

export interface InlineImagePart {
  mimeType: string;
  base64Data: string;
  label?: string;
}

export function resolveGeminiApiKey(apiKeyOverride?: string | null): string | null {
  const candidate = (apiKeyOverride || process.env.GEMINI_API_KEY || "").trim();
  return candidate.length > 0 ? candidate : null;
}

export function hasGeminiKey(apiKeyOverride?: string | null): boolean {
  return resolveGeminiApiKey(apiKeyOverride) !== null;
}

function getModelName(preferred?: string): string {
  return preferred || process.env.GEMINI_MODEL || "gemini-3.8-flash";
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export async function generateStructuredJson<T>(opts: {
  prompt: string;
  systemInstruction?: string;
  images?: InlineImagePart[];
  schema?: z.ZodType<T>;
  apiKeyOverride?: string | null;
  model?: string;
}): Promise<T> {
  const apiKey = resolveGeminiApiKey(opts.apiKeyOverride);
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (opts.images?.length) {
    for (const img of opts.images.slice(0, 4)) {
      if (img.label) {
        parts.push({ text: `[Visual input: ${img.label}]` });
      }
      parts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.base64Data,
        },
      });
    }
  }
  parts.push({ text: opts.prompt });

  const response = await ai.models.generateContent({
    model: getModelName(opts.model),
    contents: [{ role: "user", parts }],
    config: {
      systemInstruction: opts.systemInstruction,
      responseMimeType: "application/json",
      temperature: 0.4,
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }

  const parsed = JSON.parse(stripJsonFences(text)) as unknown;
  if (opts.schema) {
    return opts.schema.parse(parsed);
  }
  return parsed as T;
}

export async function generateGeminiText(opts: {
  prompt: string;
  systemInstruction?: string;
  images?: InlineImagePart[];
  apiKeyOverride?: string | null;
  model?: string;
  temperature?: number;
}): Promise<string> {
  const apiKey = resolveGeminiApiKey(opts.apiKeyOverride);
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (opts.images?.length) {
    for (const img of opts.images.slice(0, 4)) {
      if (img.label) {
        parts.push({ text: `[Visual input: ${img.label}]` });
      }
      parts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.base64Data,
        },
      });
    }
  }
  parts.push({ text: opts.prompt });

  const response = await ai.models.generateContent({
    model: getModelName(opts.model),
    contents: [{ role: "user", parts }],
    config: {
      systemInstruction: opts.systemInstruction,
      temperature: opts.temperature ?? 0.5,
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error("Gemini returned empty text.");
  }
  return text.trim();
}
