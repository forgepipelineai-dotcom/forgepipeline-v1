'use strict';

const OpenAI = require('openai');

/**
 * Streams a reply from GPT-4o-mini given a conversation history.
 * Calls `onChunk(text)` for each streamed text chunk.
 * Calls `onDone(fullText)` when streaming completes.
 * Returns a cancel function.
 */
async function streamReply({ history, systemPrompt, onChunk, onDone, onError }) {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history,
  ];

  let full = '';
  let cancelled = false;

  try {
    const stream = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages,
      stream: true,
      max_tokens: 120,       // keep replies short for voice
      temperature: 0.6,
    });

    for await (const chunk of stream) {
      if (cancelled) break;
      const delta = chunk.choices[0]?.delta?.content || '';
      if (delta) {
        full += delta;
        onChunk?.(delta);
      }
    }

    if (!cancelled) onDone?.(full);
  } catch (err) {
    if (!cancelled) onError?.(err);
  }

  return () => { cancelled = true; };
}

module.exports = { streamReply };
