/**
 * AI Service - OpenAI-compatible client for LLM calls.
 * Supports streaming (SSE) and JSON-response modes.
 * Compatible with local kiro-proxy or OpenAI API.
 */

const dotenv = require('dotenv');
dotenv.config();

// Use built-in fetch (Node 18+) or axios fallback
const fetch = globalThis.fetch || require('node-fetch');

const LLM_BASE_URL = process.env.KIRO_GATEWAY_URL || 'http://localhost:8000/v1';
const LLM_API_KEY = process.env.KIRO_API_KEY || '';
const DEFAULT_MODEL = process.env.LLM_MODEL || 'qwen3-coder-next';
const WRITER_MODEL = process.env.WRITER_MODEL || DEFAULT_MODEL;
const REVIEWER_MODEL = process.env.REVIEWER_MODEL || DEFAULT_MODEL;
const IMAGE_PROMPT_MODEL = process.env.IMAGE_PROMPT_MODEL || DEFAULT_MODEL;
const SEO_MODEL = process.env.SEO_MODEL || DEFAULT_MODEL;

function getHeaders() {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${LLM_API_KEY}`,
    'HTTP-Referer': process.env.FRONTEND_URL || 'http://localhost:3005',
    'X-Title': 'PipelineHub',
  };
}

/**
 * Stream chat completion — calls onChunk(text) for each streamed chunk.
 * Returns the full text when done.
 */
async function chatCompletion({ systemPrompt, userPrompt, model, maxTokens = 8000, onChunk }) {
  const modelToUse = model || WRITER_MODEL;

  const body = JSON.stringify({
    model: modelToUse,
    messages: [
      ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
      { role: 'user', content: userPrompt },
    ],
    temperature: 0.8,
    max_tokens: maxTokens,
    stream: !!onChunk,
  });

  const res = await fetch(`${LLM_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: getHeaders(),
    body,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(`LLM API error ${res.status}: ${errText}`);
  }

  if (onChunk) {
    // SSE streaming
    let fullContent = '';
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop(); // keep incomplete line

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed === 'data: [DONE]') continue;
        if (trimmed.startsWith('data: ')) {
          try {
            const json = JSON.parse(trimmed.slice(6));
            const content = json.choices?.[0]?.delta?.content || '';
            if (content) {
              fullContent += content;
              onChunk(content);
            }
          } catch {
            // skip malformed SSE lines
          }
        }
      }
    }
    return fullContent;
  } else {
    // Non-streaming
    const data = await res.json();
    return data.choices?.[0]?.message?.content || '';
  }
}

/**
 * Chat completion that expects a JSON response.
 * Strips markdown code fences and extracts JSON.
 */
async function chatCompletionJSON({ systemPrompt, userPrompt, model }) {
  const modelToUse = model || REVIEWER_MODEL;

  const finalSystemPrompt =
    (systemPrompt || '') +
    '\n\nIMPORTANT: You must output ONLY valid JSON. Do not include any other text, explanations, or formatting outside the JSON block.';

  const content = await chatCompletion({
    systemPrompt: finalSystemPrompt,
    userPrompt,
    model: modelToUse,
    maxTokens: 4000,
  });

  // Strip markdown code blocks
  let cleaned = content;
  const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (jsonMatch) cleaned = jsonMatch[1];

  // Fallback: extract first { ... }
  const braceMatch = cleaned.match(/\{[\s\S]*\}/);
  if (braceMatch && !jsonMatch) cleaned = braceMatch[0];

  try {
    return JSON.parse(cleaned);
  } catch (err) {
    console.error('Failed to parse JSON response:', err.message);
    return { raw: content, error: 'Failed to parse JSON response' };
  }
}

module.exports = {
  chatCompletion,
  chatCompletionJSON,
  WRITER_MODEL,
  REVIEWER_MODEL,
  IMAGE_PROMPT_MODEL,
  SEO_MODEL,
};
