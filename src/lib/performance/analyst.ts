type ReportConfig = { key: string; model: string };

export function analystConfig(): ReportConfig | null {
  const key = process.env.PACELAB_OPENAI_API_KEY;
  const model = process.env.PACELAB_OPENAI_MODEL;
  if (!key || !model || !process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.PACELAB_AI_ENABLED !== 'true') return null;
  return { key, model };
}

export async function produceAnalysis(config: ReportConfig, evidence: object) {
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + config.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: config.model,
      store: false,
      max_output_tokens: 850,
      instructions: [
        'You are the pacelab workout analyst. Write a brief retrospective using only the supplied aggregate workout counts, durations, and measured distance.',
        'Explain observed training volume, sport mix, and distance coverage. Treat the seven-day window as part of the thirty-day window.',
        'When evidence is sparse, be specific about which metric could be tracked next. Do not infer fitness gains, recovery status, medical conditions, or safe training intensity.',
        'Avoid diagnosis, medical advice, or prescriptive workout progressions. Answer in plain text with short paragraphs.',
      ].join(' '),
      input: JSON.stringify(evidence),
    }),
    signal: AbortSignal.timeout(25000),
    cache: 'no-store',
  });

  if (!response.ok) throw new Error('Report provider unavailable');
  const data: {
    status?: string;
    output?: { type?: string; content?: { type?: string; text?: string }[] }[];
  } = await response.json();
  const analysis = data.output?.filter(item => item.type === 'message')
    .flatMap(item => item.content ?? [])
    .filter(content => content.type === 'output_text' && typeof content.text === 'string')
    .map(content => content.text).join('\n').trim();
  if (data.status !== 'completed' || !analysis || analysis.length > 8000) throw new Error('Report provider returned no complete analysis');
  return analysis;
}
