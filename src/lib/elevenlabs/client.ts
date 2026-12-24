// ForgePipeline AI — ElevenLabs ConvAI API client

const ELEVEN_API_KEY = process.env.ELEVENLABS_API_KEY ?? 'sk_f82e01656a51c167397924b84c2427fd20f71718bd52b53b';
const BASE = 'https://api.elevenlabs.io/v1';

function headers() {
  return {
    'xi-api-key': ELEVEN_API_KEY,
    'Content-Type': 'application/json',
  };
}

export interface ElevenConversation {
  conversation_id: string;
  agent_id: string;
  agent_name: string;
  status: string;
  start_time_unix_secs: number;
  call_duration_secs: number;
  termination_reason: string;
  call_successful: string;
  call_summary_title: string | null;
  transcript_summary: string | null;
  user_id?: string | null;
  direction: string;
}

export interface ElevenConversationDetail extends ElevenConversation {
  transcript: Array<{
    role: 'agent' | 'user';
    message: string;
    time_in_call_secs: number;
  }>;
  analysis: {
    transcript_summary?: string | null;
    call_summary_title?: string | null;
    call_successful?: string;
  } | null;
  metadata: {
    start_time_unix_secs: number;
    call_duration_secs: number;
  };
}

export interface ElevenConversationsResponse {
  conversations: ElevenConversation[];
  total_count?: number;
}

export async function listConversations(
  agentId: string,
  pageSize = 50,
  cursor?: string,
): Promise<ElevenConversationsResponse> {
  const params = new URLSearchParams({ agent_id: agentId, page_size: String(pageSize) });
  if (cursor) params.set('cursor', cursor);
  const res = await fetch(`${BASE}/convai/conversations?${params}`, {
    headers: headers(),
    next: { revalidate: 60 },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`ElevenLabs list failed ${res.status}: ${text}`);
  }
  return res.json() as Promise<ElevenConversationsResponse>;
}

export async function getConversation(id: string): Promise<ElevenConversationDetail> {
  const res = await fetch(`${BASE}/convai/conversations/${id}`, {
    headers: headers(),
    next: { revalidate: 300 },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`ElevenLabs get failed ${res.status}: ${text}`);
  }
  return res.json() as Promise<ElevenConversationDetail>;
}

export async function getConversationAudioUrl(id: string): Promise<string> {
  // ElevenLabs returns the audio as a presigned URL
  const res = await fetch(`${BASE}/convai/conversations/${id}/audio`, {
    headers: headers(),
    redirect: 'manual',
  });
  if (res.status === 302 || res.status === 301) {
    return res.headers.get('location') ?? '';
  }
  if (!res.ok) return '';
  // May return JSON with url field
  const data = await res.json().catch(() => null);
  return (data as { url?: string })?.url ?? '';
}

/** Derive outcome label from ElevenLabs conversation data */
export function deriveOutcome(conv: ElevenConversation): string {
  const title = (conv.call_summary_title ?? '').toLowerCase();
  const reason = (conv.termination_reason ?? '').toLowerCase();

  if (title.includes('booked') || title.includes('appointment') || title.includes('scheduled')) return 'Booked';
  if (title.includes('qualified') || title.includes('quote') || title.includes('estimate') || title.includes('price')) return 'Qualified';
  if (title.includes('spam') || title.includes('promotional') || title.includes('solicitation') || title.includes('robocall') || title.includes('automated call') || title.includes('does not accept sales')) return 'Spam';
  if (title.includes('silence') || title.includes('no user') || title.includes('silent')) return 'No Answer';
  if (reason.includes('timeout') || reason.includes('no input')) return 'No Answer';
  if (conv.call_successful === 'success' && conv.call_duration_secs > 60) return 'Qualified';
  if (conv.call_successful === 'success') return 'Connected';
  return 'Ended';
}
