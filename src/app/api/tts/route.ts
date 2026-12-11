import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

const MAX_TEXT_LENGTH = 5_000;
const VOICES = new Set([
  'vi-VN-HoaiMyNeural',
  'vi-VN-NamMinhNeural',
  'en-US-JennyNeural',
  'en-US-AndrewNeural',
]);
const RATES = new Set(['+0%', '+18%', '-6%', '+15%', '-5%', '+5%']);
const PITCHES = new Set(['+0Hz', '+4Hz', '-3Hz', '-8Hz']);

function escapeXmlText(value: string) {
  return value.replace(/[<>&"']/g, (character) => {
    const entities: Record<string, string> = {
      '<': '&lt;',
      '>': '&gt;',
      '&': '&amp;',
      '"': '&quot;',
      "'": '&apos;',
    };

    return entities[character];
  });
}

export async function POST(request: Request) {
  if (Number(request.headers.get('content-length')) > 20_000) {
    return NextResponse.json({ error: 'Nội dung gửi lên quá lớn.' }, { status: 413 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, { status: 400 });
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return NextResponse.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, { status: 400 });
  }

  const { text, voice, rate, pitch } = payload as {
    text?: unknown;
    voice?: unknown;
    rate?: unknown;
    pitch?: unknown;
  };
  if (typeof text !== 'string' || !text.trim()) {
    return NextResponse.json({ error: 'Vui lòng nhập nội dung cần đọc.' }, { status: 400 });
  }

  if (text.length > MAX_TEXT_LENGTH) {
    return NextResponse.json(
      { error: `Nội dung tối đa ${MAX_TEXT_LENGTH.toLocaleString('vi-VN')} ký tự.` },
      { status: 413 }
    );
  }

  const selectedVoice = voice === undefined ? 'vi-VN-HoaiMyNeural' : voice;
  if (typeof selectedVoice !== 'string' || !VOICES.has(selectedVoice)) {
    return NextResponse.json({ error: 'Giọng đọc không được hỗ trợ.' }, { status: 400 });
  }

  const selectedRate = rate === undefined ? '+0%' : rate;
  if (typeof selectedRate !== 'string' || !RATES.has(selectedRate)) {
    return NextResponse.json({ error: 'Tốc độ giọng đọc không được hỗ trợ.' }, { status: 400 });
  }

  const selectedPitch = pitch === undefined ? '+0Hz' : pitch;
  if (typeof selectedPitch !== 'string' || !PITCHES.has(selectedPitch)) {
    return NextResponse.json({ error: 'Cao độ giọng đọc không được hỗ trợ.' }, { status: 400 });
  }

  const tts = new MsEdgeTTS({
    connectionTimeoutMs: 10_000,
    synthesisTimeoutMs: 45_000,
  });

  try {
    await tts.setMetadata(
      selectedVoice,
      OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3
    );

    const { audioStream } = tts.toStream(escapeXmlText(text.trim()), {
      rate: selectedRate,
      pitch: selectedPitch,
    });
    const audio = await new Promise<Buffer>((resolve, reject) => {
      const chunks: Uint8Array[] = [];
      let settled = false;

      audioStream.on('data', (chunk: Buffer | Uint8Array) => {
        chunks.push(new Uint8Array(chunk));
      });
      audioStream.once('end', () => {
        settled = true;
        const totalLength = chunks.reduce((total, chunk) => total + chunk.byteLength, 0);
        const result = Buffer.alloc(totalLength);
        let offset = 0;
        for (const chunk of chunks) {
          result.set(chunk, offset);
          offset += chunk.byteLength;
        }
        resolve(result);
      });
      audioStream.once('error', (error: Error) => {
        settled = true;
        reject(error);
      });
      audioStream.once('close', () => {
        if (!settled) {
          reject(new Error('The speech stream closed before completing.'));
        }
      });
    });

    if (audio.length === 0) {
      throw new Error('The speech provider returned an empty audio stream.');
    }

    return NextResponse.json({
      audioBase64: `data:audio/mpeg;base64,${audio.toString('base64')}`,
    });
  } catch (error) {
    console.error('Edge TTS synthesis failed:', error);
    return NextResponse.json(
      { error: 'Không thể tạo giọng đọc lúc này. Vui lòng thử lại sau.' },
      { status: 502 }
    );
  } finally {
    tts.close();
  }
}
