/**
 * Doodle can talk to either Claude (via the key broker, the default) or to a
 * cheaper OpenAI-compatible provider. Both are driven through the same tool loop.
 *
 *   STUDIO_PROVIDER   claude (default) | deepseek
 *   STUDIO_MODEL      optional model override
 *   DEEPSEEK_API_KEY  key for cheapinference / Cheaper Inference when STUDIO_PROVIDER=deepseek
 *   DEEPSEEK_BASE_URL optional override, default https://api.cheaperinference.com/v1
 */
import Anthropic from '@anthropic-ai/sdk';

export type Tool = { name: string; description: string; schema: Record<string, any> };
export type Message = { role: 'user' | 'assistant'; content: string | any[] };
export type ToolCall = { id: string; name: string; input: Record<string, any> };
export type Turn = { text: string; calls: ToolCall[]; /** input + output tokens, when the provider reports them */ tokens?: number };

export const provider = () => (process.env.STUDIO_PROVIDER === 'deepseek' ? 'deepseek' : 'claude');
/** In plain words, for the privacy page: which outside company gets what is said to Doodle. Read from the settings in use. */
export function whoAnswers(): string | undefined {
  if (!aiEnabled()) return undefined;
  if (provider() !== 'deepseek') return 'Anthropic, the company that makes Claude';
  return `${new URL(process.env.DEEPSEEK_BASE_URL || 'https://api.cheaperinference.com/v1').hostname}, an outside company that runs an AI model called DeepSeek`;
}

export const MODEL = () => process.env.STUDIO_MODEL || (provider() === 'deepseek' ? 'deepseek-v4.1-flash-1214' : 'claude-opus-5-5');

export const aiEnabled = () =>
  provider() === 'deepseek'
    ? Boolean(process.env.DEEPSEEK_API_KEY)
    : Boolean(process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_API_KEY || process.env.STUDIO_AI === '1');

let anthropic: Anthropic | null = null;

/** One assistant turn, keeping the provider's own message shape so tool calls round-trip. */
async function claudeTurn(messages: Message[], system: string, tools: Tool[], force = false, maxTokens = 4000): Promise<Turn & { raw: any[]; stop: string }> {
  anthropic ??= new Anthropic();
  const res = await anthropic.beta.messages.create({
    model: MODEL(),
    max_tokens: maxTokens,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low' },
    system,
    ...(tools.length ? { tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: { type: 'object', ...t.schema } as any, strict: true })) } : {}),
    messages: messages as Anthropic.Beta.BetaMessageParam[],
    ...(force && tools.length ? { tool_choice: { type: 'tool' as const, name: tools[0].name } } : {}),
  });
  const calls: ToolCall[] = [];
  let text = '';
  for (const block of res.content) {
    if (block.type === 'text') text += (text ? ' ' : '') + block.text.trim();
    else if (block.type === 'tool_use') calls.push({ id: block.id, name: block.name, input: block.input as Record<string, any> });
  }
  return { text, calls, tokens: (res.usage?.input_tokens ?? 0) + (res.usage?.output_tokens ?? 0), raw: res.content, stop: res.stop_reason === 'tool_use' ? 'tool_use' : res.stop_reason === 'refusal' ? 'refusal' : 'end' };
}

/** Same turn, from an OpenAI-compatible /chat/completions endpoint. */
async function deepseekTurn(messages: Message[], system: string, tools: Tool[], force = false, maxTokens = 4000): Promise<Turn & { raw: any[]; stop: string }> {
  try {
    return await oneDeepseekTurn(messages, system, tools, force, maxTokens);
  } catch (e) {
    // One retry: the provider occasionally stalls on a drawing turn. A kid waiting is better than a dead turn.
    const retry = (e as Error).name === 'TimeoutError' || [429, 502, 503, 529].includes((e as any).status);
    if (!retry) throw e;
    return oneDeepseekTurn(messages, system, tools, force, maxTokens);
  }
}

/** The request body for an OpenAI-compatible endpoint. Pure, so it is tested. */
export function deepseekBody(messages: Message[], system: string, tools: Tool[], force: boolean, maxTokens: number) {
  return {
    model: MODEL(),
    max_tokens: maxTokens,
    // Without this the model can spend the whole budget "thinking" and skip a required tool call.
    reasoning_effort: 'minimal',
    messages: [{ role: 'system', content: system }, ...messages.map(openaiMessage)],
    // No tools (the Level Forge) means no tool_choice either: servers answer 400 to it.
    // 'auto': 'required' would make every turn a tool call with no words for her (see converse).
    ...(tools.length ? {
      tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.schema, strict: true } })),
      tool_choice: force ? 'required' : 'auto',
    } : {}),
  };
}

async function oneDeepseekTurn(messages: Message[], system: string, tools: Tool[], force: boolean, maxTokens: number): Promise<Turn & { raw: any[]; stop: string }> {
  const base = (process.env.DEEPSEEK_BASE_URL || 'https://api.cheaperinference.com/v1').replace(/\/$/, '');
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}` },
    body: JSON.stringify(deepseekBody(messages, system, tools, force, maxTokens)),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) {
    const err: any = new Error(`Doodle API ${res.status}: ${(await res.text()).slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  const json = await res.json();
  const m = json.choices[0].message;
  const calls: ToolCall[] = (m.tool_calls ?? []).map((c: any) => {
    let input: Record<string, any> = {};
    try { input = JSON.parse(c.function.arguments || '{}'); } catch { /* a broken argument is answered as "ok" */ }
    return { id: c.id, name: c.function.name, input };
  });
  return { text: (m.content ?? '').trim(), calls, tokens: json.usage?.total_tokens, raw: [m], stop: calls.length ? 'tool_use' : 'end' };
}

function openaiMessage(m: Message) {
  if (typeof m.content === 'string' || m.role === 'assistant') return m as any;
  // Anthropic blocks -> OpenAI blocks. Today only user turns carry blocks (a drawing + text).
  return {
    role: m.role,
    content: (m.content as any[]).map((b) =>
      b.type === 'image'
        ? { type: 'image_url', image_url: { url: `data:${b.source.media_type};base64,${b.source.data}` } }
        : { type: 'text', text: b.text }),
  };
}

const toolResults = (calls: ToolCall[], results: string[]): Message => ({
  role: 'user',
  content: provider() === 'deepseek'
    ? calls.map((c, i) => ({ role: 'tool', tool_call_id: c.id, content: results[i] } as any))
    : calls.map((c, i) => ({ type: 'tool_result', tool_use_id: c.id, content: results[i] })) as any,
});

/** Append the provider's assistant message plus its tool results. */
function withResults(messages: Message[], turn: Turn & { raw: any[] }, results: string[]) {
  if (provider() === 'deepseek') {
    const m = turn.raw[0];
    messages.push({ role: 'assistant', content: m.content ?? '', ...(m.tool_calls ? { tool_calls: m.tool_calls } : {}) } as any);
    messages.push(...(toolResults(turn.calls, results).content as any[]));
  } else {
    messages.push({ role: 'assistant', content: turn.raw as any });
    messages.push(toolResults(turn.calls, results));
  }
}

/**
 * The tool loop. `run` answers one tool call; `say` collects the reply text of each round.
 * Returns 'refusal' when the model declined the turn.
 */
export async function converse(system: string, messages: Message[], tools: Tool[], run: (call: ToolCall) => string, say: (text: string) => void, maxTokens?: number) {
  let chips = false;
  for (let round = 0; round < 6; round++) {
    const turn = provider() === 'deepseek' ? await deepseekTurn(messages, system, tools, false, maxTokens) : await claudeTurn(messages, system, tools, false, maxTokens);
    if (turn.stop === 'refusal') return 'refusal';
    if (turn.text) say(turn.text);
    if (turn.stop !== 'tool_use') break;
    chips ||= turn.calls.some((c) => c.name === 'suggest_replies');
    withResults(messages, turn, turn.calls.map(run));
  }

  // She is on an iPad: if the model forgot the tap-able replies, ask for them once, forced.
  if (!chips) {
    const only = tools.filter((t) => t.name === 'suggest_replies');
    const turn = provider() === 'deepseek' ? await deepseekTurn(messages, system, only, true) : await claudeTurn(messages, system, only, true);
    turn.calls.forEach(run);
  }
  return 'ok';
}
/**
 * One plain text answer, no tools (the Level Forge uses this). Returns the text and the tokens spent
 * (0 if the provider did not say). Throws on API errors; a refusal comes back as empty text.
 */
export async function completeText(system: string, messages: Message[], maxTokens: number): Promise<{ text: string; tokens: number }> {
  const turn = provider() === 'deepseek' ? await deepseekTurn(messages, system, [], false, maxTokens) : await claudeTurn(messages, system, [], false, maxTokens);
  return { text: turn.stop === 'refusal' ? '' : turn.text, tokens: turn.tokens ?? 0 };
}
