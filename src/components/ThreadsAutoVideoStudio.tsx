'use client';

import {
  ArrowDownToLine,
  AudioLines,
  LoaderCircle,
  Pause,
  Play,
  Sparkles,
  Upload,
  WandSparkles,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

type SceneType = 'standard' | 'reply' | 'meme';
type BgmPreset =
  | 'lofi'
  | 'dramatic'
  | 'meme-hype'
  | 'meme-funny'
  | 'meme-chaos'
  | 'custom'
  | 'none';
type FilterStyle = 'funny' | 'deep' | 'drama';
type TargetDuration = '60-90s' | '30-45s';
type CommentSource = 'manual' | 'public';
type SourceTab = 'url' | 'manual';
type VisualMode = 'card-focus' | 'montage-stack' | 'split-reaction' | 'error-popups' | 'outro-bars';
type CommentLayoutMode = 'per-scene' | 'pinned-card' | 'pinned-inline';

const DEFAULT_MULTI_SCENES = [
  'Viết câu mở đầu cho câu chuyện của bạn.',
  'Thêm diễn biến tiếp theo ở đây.',
  'Kết thúc bằng một ý chính hoặc câu hỏi.',
];

const BASE_ABBREVIATION_MAP: Record<string, string> = {
  ko: 'không',
  k: 'không',
  kh: 'không',
  kg: 'không',
  k0: 'không',
  hok: 'không',
  hông: 'không',
  đc: 'được',
  dc: 'được',
  nt: 'nhắn tin',
  ntn: 'như thế nào',
  kb: 'kết bạn',
  z: 'vậy',
  zậy: 'vậy',
  v: 'vậy',
  r: 'rồi',
  rui: 'rồi',
  ng: 'người',
  ngta: 'người ta',
  nch: 'nói chuyện',
  nc: 'nói chuyện',
  bt: 'bình thường',
  bik: 'biết',
  cx: 'cũng',
  cũg: 'cũng',
  m: 'mình',
  mk: 'mình',
  t: 'tôi',
  b: 'bạn',
  bn: 'bạn',
  ae: 'anh em',
  ad: 'admin',
  sp: 'sản phẩm',
  ib: 'nhắn tin',
  rep: 'trả lời',
  mn: 'mọi người',
  ny: 'người yêu',
  nyc: 'người yêu cũ',
  tg: 'thời gian',
  vs: 'với',
  j: 'gì',
  s: 'sao',
  ms: 'mới',
  trc: 'trước',
  h: 'giờ',
  pg: 'phút giây',
  okela: 'ổn nhé',
  oke: 'ổn',
  ok: 'ổn',
  thg: 'thằng',
  lm: 'làm',
  đt: 'điện thoại',
  fb: 'phây búc',
  ig: 'in ta gram',
  yt: 'iu túp',
  tt: 'tíc tốc',
};

interface VoicePreset {
  id: string;
  label: string;
  voice: string;
  rate: string;
  pitch: string;
}

const VOICE_PRESETS: VoicePreset[] = [
  {
    id: 'hoaimy-normal',
    label: 'Nữ — Hoài My (Tự nhiên)',
    voice: 'vi-VN-HoaiMyNeural',
    rate: '+0%',
    pitch: '+0Hz',
  },
  {
    id: 'hoaimy-tiktok',
    label: 'Nữ TikTok — Hoài My',
    voice: 'vi-VN-HoaiMyNeural',
    rate: '+18%',
    pitch: '+4Hz',
  },
  {
    id: 'hoaimy-chill',
    label: 'Nữ tâm sự — Hoài My',
    voice: 'vi-VN-HoaiMyNeural',
    rate: '-6%',
    pitch: '-3Hz',
  },
  {
    id: 'namminh-normal',
    label: 'Nam — Nam Minh (Trầm ấm)',
    voice: 'vi-VN-NamMinhNeural',
    rate: '+0%',
    pitch: '+0Hz',
  },
  {
    id: 'namminh-story',
    label: 'Nam kể chuyện — Nam Minh',
    voice: 'vi-VN-NamMinhNeural',
    rate: '+15%',
    pitch: '-3Hz',
  },
  {
    id: 'namminh-deep',
    label: 'Nam radio đêm — Nam Minh',
    voice: 'vi-VN-NamMinhNeural',
    rate: '-5%',
    pitch: '-8Hz',
  },
  {
    id: 'jenny-en',
    label: 'Nữ tiếng Anh — Jenny (US)',
    voice: 'en-US-JennyNeural',
    rate: '+5%',
    pitch: '+0Hz',
  },
  {
    id: 'andrew-en',
    label: 'Nam tiếng Anh — Andrew (US)',
    voice: 'en-US-AndrewNeural',
    rate: '+5%',
    pitch: '+0Hz',
  },
];

interface WordTiming {
  word: string;
  start: number;
  end: number;
}

interface SceneItem {
  id: string;
  type: SceneType;
  visualMode: VisualMode;
  authorName: string;
  username: string;
  parentText: string;
  text: string;
  likes: string;
  comments: string;
  reposts: string;
  avatarBase64: string | null;
  postImgBase64: string | null;
  memeVideoUrl: string | null;
  audioBase64: string | null;
  duration: number;
  timings: WordTiming[];
}

interface ParsedThread {
  authorName: string;
  username: string;
  content: string;
  imageBase64: string | null;
  avatarBase64: string | null;
  imageWarning?: boolean;
}

interface CuratedComment {
  authorName: string;
  username: string;
  text: string;
  suggestedType: 'reply' | 'meme';
  likes: string;
  comments: string;
}

interface TimelineSlot {
  scene: SceneItem;
  sceneIndex: number;
  startTime: number;
  totalDuration: number;
}

const MAX_SCENES = 12;
const MAX_SCENE_TEXT_LENGTH = 1_200;
const AUDIO_GAP_SECONDS = 0.85;

const EMPTY_SCENE: SceneItem = {
  id: 'empty',
  type: 'standard',
  visualMode: 'card-focus',
  authorName: 'Threads',
  username: 'threads',
  parentText: '',
  text: '',
  likes: '',
  comments: '',
  reposts: '',
  avatarBase64: null,
  postImgBase64: null,
  memeVideoUrl: null,
  audioBase64: null,
  duration: 4,
  timings: [],
};

function parseCustomPairs(rawPairs: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const part of rawPairs.split(/[,;\n]+/)) {
    const separator = part.search(/[:=]/);
    if (separator < 0) continue;
    const key = part.slice(0, separator).trim().toLocaleLowerCase();
    const value = part.slice(separator + 1).trim();
    if (key && value) result[key] = value;
  }
  return result;
}

function expandAbbreviations(input: string, enabled: boolean, customPairsText: string) {
  if (!enabled || !input.trim()) return input;
  const dictionary = { ...BASE_ABBREVIATION_MAP, ...parseCustomPairs(customPairsText) };

  return input
    .split('\n')
    .map((line) =>
      line
        .split(/(\s+|[.,!?;:"'()[\]{}…/\\+-]+)/)
        .map((token) => {
          const replacement = dictionary[token.toLocaleLowerCase()];
          if (!replacement) return token;
          const firstCharacter = token.charAt(0);
          return firstCharacter && firstCharacter === firstCharacter.toLocaleUpperCase()
            ? replacement.charAt(0).toLocaleUpperCase() + replacement.slice(1)
            : replacement;
        })
        .join('')
    )
    .join('\n');
}

function inferVisualMode(index: number, total: number, text: string): VisualMode {
  const normalizedText = text.toLocaleLowerCase();
  if (index === total - 1 && total >= 3) return 'outro-bars';
  if (['lỗi', 'block', 'chết', 'không tải'].some((phrase) => normalizedText.includes(phrase))) {
    return 'error-popups';
  }
  if (index === 0) return 'montage-stack';
  if (index % 2 === 1) return 'split-reaction';
  return 'card-focus';
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = [];

  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
  }

  return lines.length > 0 ? lines : [''];
}

function createWordTimings(text: string, duration: number): WordTiming[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const weights = words.map((word) => Math.max(2, word.length) + (/[,.!?;:]/.test(word) ? 3 : 0));
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  let cursor = 0;

  return words.map((word, index) => {
    const wordDuration = (weights[index] / totalWeight) * duration;
    const timing = { word, start: cursor, end: cursor + wordDuration };
    cursor += wordDuration;
    return timing;
  });
}

function getAudioContextConstructor() {
  const browserWindow = window as Window & {
    webkitAudioContext?: typeof AudioContext;
  };
  const AudioContextConstructor = window.AudioContext ?? browserWindow.webkitAudioContext;
  if (!AudioContextConstructor) {
    throw new Error('Trình duyệt này không hỗ trợ phát hoặc ghép âm thanh.');
  }
  return AudioContextConstructor;
}

async function buildBackgroundAudio(
  preset: BgmPreset,
  duration: number,
  volume: number,
  audioContext: AudioContext,
  customAudio: ArrayBuffer | null
) {
  if (preset === 'none' || duration <= 0) return null;

  if (preset === 'custom') {
    if (!customAudio) {
      throw new Error('Hãy tải lên một tệp nhạc nền trước khi chọn nhạc riêng.');
    }

    const decoded = await audioContext.decodeAudioData(customAudio.slice(0));
    const frameCount = Math.ceil(duration * decoded.sampleRate);
    const output = audioContext.createBuffer(
      Math.min(2, Math.max(1, decoded.numberOfChannels)),
      frameCount,
      decoded.sampleRate
    );
    const fadeFrames = Math.min(Math.floor(decoded.sampleRate * 1.2), frameCount);

    for (let channel = 0; channel < output.numberOfChannels; channel += 1) {
      const source = decoded.getChannelData(Math.min(channel, decoded.numberOfChannels - 1));
      const target = output.getChannelData(channel);
      for (let frame = 0; frame < frameCount; frame += 1) {
        const fade = frame > frameCount - fadeFrames ? (frameCount - frame) / fadeFrames : 1;
        target[frame] = source[frame % source.length] * fade;
      }
    }

    return { buffer: output, volume };
  }

  const browserWindow = window as Window & {
    webkitOfflineAudioContext?: typeof OfflineAudioContext;
  };
  const OfflineAudioContextConstructor =
    window.OfflineAudioContext ?? browserWindow.webkitOfflineAudioContext;
  if (!OfflineAudioContextConstructor) {
    throw new Error('Trình duyệt này không hỗ trợ tạo nhạc nền tự động.');
  }

  const sampleRate = 44_100;
  const frameCount = Math.ceil(duration * sampleRate);
  const offline = new OfflineAudioContextConstructor(2, frameCount, sampleRate);
  const master = offline.createGain();
  master.gain.setValueAtTime(0.65, 0);
  master.gain.setValueAtTime(0.65, Math.max(0, duration - 1.2));
  master.gain.linearRampToValueAtTime(0.001, duration);
  master.connect(offline.destination);

  if (preset === 'meme-hype') {
    const stepDuration = 60 / 138 / 2;
    const bassNotes = [65.41, 65.41, 77.78, 87.31, 98, 87.31, 77.78, 58.27];

    for (let step = 0, start = 0; start < duration; step += 1, start += stepDuration) {
      const end = Math.min(duration, start + stepDuration * 0.9);
      const kick = offline.createOscillator();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(135, start);
      kick.frequency.exponentialRampToValueAtTime(42, start + Math.min(0.14, end - start));
      const kickGain = offline.createGain();
      kickGain.gain.setValueAtTime(0.3, start);
      kickGain.gain.exponentialRampToValueAtTime(0.001, end);
      kick.connect(kickGain);
      kickGain.connect(master);
      kick.start(start);
      kick.stop(end);

      const bass = offline.createOscillator();
      bass.type = 'sawtooth';
      bass.frequency.setValueAtTime(bassNotes[step % bassNotes.length], start);
      const bassFilter = offline.createBiquadFilter();
      bassFilter.type = 'lowpass';
      bassFilter.frequency.value = 520;
      const bassGain = offline.createGain();
      bassGain.gain.setValueAtTime(0.11, start);
      bassGain.gain.exponentialRampToValueAtTime(0.001, end);
      bass.connect(bassFilter);
      bassFilter.connect(bassGain);
      bassGain.connect(master);
      bass.start(start);
      bass.stop(end);
    }
  } else if (preset === 'meme-funny') {
    const notes = [392, 493.88, 587.33, 659.25, 587.33, 493.88, 440, 523.25];
    const stepDuration = 60 / 124 / 2;

    for (let step = 0, start = 0; start < duration; step += 1, start += stepDuration) {
      const end = Math.min(duration, start + stepDuration * 0.8);
      const oscillator = offline.createOscillator();
      oscillator.type = 'triangle';
      oscillator.frequency.setValueAtTime(notes[step % notes.length], start);
      const gain = offline.createGain();
      gain.gain.setValueAtTime(0.13, start);
      gain.gain.exponentialRampToValueAtTime(0.001, end);
      oscillator.connect(gain);
      gain.connect(master);
      oscillator.start(start);
      oscillator.stop(end);
    }
  } else if (preset === 'meme-chaos') {
    const stepDuration = 0.22;

    for (let step = 0, start = 0; start < duration; step += 1, start += stepDuration) {
      const end = Math.min(duration, start + stepDuration * 0.88);
      const frequency = step % 3 === 0 ? 190 : step % 3 === 1 ? 310 : 145;
      const oscillator = offline.createOscillator();
      oscillator.type = step % 2 === 0 ? 'sawtooth' : 'square';
      oscillator.frequency.setValueAtTime(frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.65, end);
      const gain = offline.createGain();
      gain.gain.setValueAtTime(0.1, start);
      gain.gain.exponentialRampToValueAtTime(0.001, end);
      oscillator.connect(gain);
      gain.connect(master);
      oscillator.start(start);
      oscillator.stop(end);
    }
  } else if (preset === 'lofi') {
    const chords = [
      [174.61, 220, 261.63, 329.63],
      [164.81, 196, 246.94, 293.66],
      [146.83, 174.61, 220, 261.63],
      [130.81, 164.81, 196, 261.63],
    ];
    const beat = 60 / 76;
    const bar = beat * 4;
    const filter = offline.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.connect(master);

    for (let start = 0, barIndex = 0; start < duration; start += bar, barIndex += 1) {
      const end = Math.min(duration, start + bar);
      const chord = chords[barIndex % chords.length];

      chord.forEach((frequency, index) => {
        const oscillator = offline.createOscillator();
        oscillator.type = index === 0 ? 'triangle' : 'sine';
        oscillator.frequency.value = frequency;
        const gain = offline.createGain();
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.08, Math.min(end, start + 0.18));
        gain.gain.setValueAtTime(0.06, Math.max(start + 0.2, end - 0.25));
        gain.gain.exponentialRampToValueAtTime(0.001, end);
        oscillator.connect(gain);
        gain.connect(filter);
        oscillator.start(start);
        oscillator.stop(end);
      });

      for (const offset of [0, beat * 2]) {
        const kickAt = start + offset;
        if (kickAt >= duration) continue;
        const oscillator = offline.createOscillator();
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(100, kickAt);
        oscillator.frequency.exponentialRampToValueAtTime(42, kickAt + 0.15);
        const gain = offline.createGain();
        gain.gain.setValueAtTime(0.18, kickAt);
        gain.gain.exponentialRampToValueAtTime(0.001, kickAt + 0.18);
        oscillator.connect(gain);
        gain.connect(master);
        oscillator.start(kickAt);
        oscillator.stop(Math.min(duration, kickAt + 0.2));
      }
    }
  } else {
    const progression = [
      { root: 110, notes: [110, 164.81, 220, 261.63] },
      { root: 87.31, notes: [87.31, 130.81, 174.61, 220] },
      { root: 73.42, notes: [73.42, 110, 146.83, 174.61] },
      { root: 82.41, notes: [82.41, 123.47, 164.81, 207.65] },
    ];
    const beat = 60 / 112;
    const bar = beat * 4;

    for (let start = 0, barIndex = 0; start < duration; start += bar, barIndex += 1) {
      const end = Math.min(duration, start + bar);
      const chord = progression[barIndex % progression.length];

      chord.notes.forEach((frequency) => {
        const oscillator = offline.createOscillator();
        oscillator.type = 'sawtooth';
        oscillator.frequency.value = frequency;
        const filter = offline.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 520;
        const gain = offline.createGain();
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.045, Math.min(end, start + 0.3));
        gain.gain.setValueAtTime(0.04, Math.max(start + 0.35, end - 0.2));
        gain.gain.exponentialRampToValueAtTime(0.001, end);
        oscillator.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        oscillator.start(start);
        oscillator.stop(end);
      });

      for (let step = 0; step < 8; step += 1) {
        const pulseAt = start + step * (beat / 2);
        if (pulseAt >= duration) break;
        const oscillator = offline.createOscillator();
        oscillator.type = 'triangle';
        oscillator.frequency.value = step % 2 === 0 ? chord.root * 2 : chord.root * 3;
        const gain = offline.createGain();
        gain.gain.setValueAtTime(step % 4 === 0 ? 0.08 : 0.045, pulseAt);
        gain.gain.exponentialRampToValueAtTime(0.001, pulseAt + beat * 0.38);
        oscillator.connect(gain);
        gain.connect(master);
        oscillator.start(pulseAt);
        oscillator.stop(Math.min(duration, pulseAt + beat * 0.4));
      }
    }
  }

  return { buffer: await offline.startRendering(), volume };
}

function errorFromPayload(value: unknown, fallback: string) {
  if (
    value &&
    typeof value === 'object' &&
    'error' in value &&
    typeof value.error === 'string'
  ) {
    return value.error;
  }
  return fallback;
}

function createId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatSeconds(seconds: number) {
  const roundedSeconds = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(roundedSeconds / 60);
  const remainder = roundedSeconds % 60;
  return `${minutes}:${remainder.toString().padStart(2, '0')}`;
}

function measureAudioDuration(dataUrl: string) {
  return new Promise<number>((resolve, reject) => {
    const audio = new Audio();
    const timeout = window.setTimeout(() => {
      audio.src = '';
      reject(new Error('Không đọc được thời lượng giọng đọc.'));
    }, 15_000);

    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      window.clearTimeout(timeout);
      const duration = audio.duration;
      audio.src = '';
      if (!Number.isFinite(duration) || duration <= 0) {
        reject(new Error('Tệp giọng đọc có thời lượng không hợp lệ.'));
        return;
      }
      resolve(duration);
    };
    audio.onerror = () => {
      window.clearTimeout(timeout);
      audio.src = '';
      reject(new Error('Trình duyệt không thể mở tệp giọng đọc.'));
    };
    audio.src = dataUrl;
    audio.load();
  });
}

export default function ThreadsAutoVideoStudio() {
  const [sourceTab, setSourceTab] = useState<SourceTab>('url');
  const [threadUrl, setThreadUrl] = useState('');
  const [manualScript, setManualScript] = useState(DEFAULT_MULTI_SCENES.join('\n'));
  const [expandAbbrev, setExpandAbbrev] = useState(true);
  const [customAbbrevPairs, setCustomAbbrevPairs] = useState('');
  const [rawComments, setRawComments] = useState('');
  const [commentSource, setCommentSource] = useState<CommentSource>('manual');
  const [commentLayout, setCommentLayout] = useState<CommentLayoutMode>('per-scene');
  const [captionSampleMode, setCaptionSampleMode] = useState(false);
  const [style, setStyle] = useState<FilterStyle>('funny');
  const [targetDuration, setTargetDuration] = useState<TargetDuration>('60-90s');
  const [voicePresetId, setVoicePresetId] = useState('hoaimy-normal');
  const [bgmPreset, setBgmPreset] = useState<BgmPreset>('lofi');
  const [bgmVolume, setBgmVolume] = useState(0.16);
  const [autoDucking, setAutoDucking] = useState(true);
  const [memePunchlineBoost, setMemePunchlineBoost] = useState(true);
  const [customBgmName, setCustomBgmName] = useState('');
  const customBgmDataRef = useRef<ArrayBuffer | null>(null);

  const [scenes, setScenes] = useState<SceneItem[]>([]);
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [showEditor, setShowEditor] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | null>(null);
  const [exportedVideoType, setExportedVideoType] = useState<'mp4' | 'webm' | null>(null);
  const [currentStep, setCurrentStep] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Record<string, HTMLImageElement>>({});
  const videoCacheRef = useRef<Record<string, HTMLVideoElement>>({});
  const sceneListRef = useRef(scenes);
  const activeSceneIndexRef = useRef(activeSceneIdx);
  const animationFrameRef = useRef<number | null>(null);
  const previewAudioContextRef = useRef<AudioContext | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const exportedUrlRef = useRef<string | null>(null);

  sceneListRef.current = scenes;
  activeSceneIndexRef.current = activeSceneIdx;

  const estimatedDuration = scenes.reduce(
    (total, scene) => total + scene.duration + AUDIO_GAP_SECONDS,
    0
  );

  const drawSceneFrame = useCallback((scene: SceneItem | undefined, localTime: number) => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    const width = canvas.width;
    const height = canvas.height;
    context.fillStyle = '#09090b';
    context.fillRect(0, 0, width, height);

    context.strokeStyle = 'rgba(255,255,255,0.06)';
    context.lineWidth = 1;
    const gridSize = 48;
    const offset = (localTime * 20) % gridSize;
    for (let x = -gridSize; x < width + gridSize; x += gridSize) {
      context.beginPath();
      context.moveTo(x + offset, 0);
      context.lineTo(x + offset, height);
      context.stroke();
    }
    for (let y = -gridSize; y < height + gridSize; y += gridSize) {
      context.beginPath();
      context.moveTo(0, y + offset);
      context.lineTo(width, y + offset);
      context.stroke();
    }

    if (!scene) {
      context.fillStyle = '#a1a1aa';
      context.font = '600 26px system-ui, sans-serif';
      context.textAlign = 'center';
      context.fillText('Dán link Threads để bắt đầu', width / 2, height / 2);
      return;
    }

    if (scene.visualMode === 'montage-stack') {
      for (let layer = 2; layer >= 0; layer -= 1) {
        context.fillStyle = `rgba(16, 185, 129, ${0.08 + layer * 0.04})`;
        drawRoundRect(
          context,
          width / 2 - 300 + layer * 18,
          height / 2 - 440 + layer * 20,
          600,
          880,
          30
        );
        context.fill();
      }
    } else if (scene.visualMode === 'split-reaction') {
      context.fillStyle = 'rgba(99, 102, 241, 0.12)';
      context.fillRect(0, 0, width / 2, height);
      context.fillStyle = 'rgba(236, 72, 153, 0.1)';
      context.fillRect(width / 2, 0, width / 2, height);
      context.fillStyle = 'rgba(255,255,255,0.2)';
      context.fillRect(width / 2 - 2, 0, 4, height);
    } else if (scene.visualMode === 'outro-bars') {
      context.fillStyle = 'rgba(16, 185, 129, 0.22)';
      context.fillRect(0, 0, width, 54);
      context.fillRect(0, height - 54, width, 54);
    }

    const getImage = (url: string | null) => {
      if (!url) return null;
      const cached = imageCacheRef.current[url];
      if (cached) return cached.complete && cached.naturalWidth > 0 ? cached : null;

      const image = new Image();
      image.onload = () => {
        drawSceneFrame(sceneListRef.current[activeSceneIndexRef.current], 0);
      };
      imageCacheRef.current[url] = image;
      image.src = url;
      return null;
    };

    const cardWidth = 630;
    const cardX = (width - cardWidth) / 2;
    const avatar = getImage(scene.avatarBase64);
    const postImage = getImage(scene.postImgBase64);
    const drawHeader = (x: number, y: number, name: string, username: string) => {
      const radius = 24;
      context.save();
      context.beginPath();
      context.arc(x + radius, y + radius, radius, 0, Math.PI * 2);
      context.clip();
      if (avatar) {
        context.drawImage(avatar, x, y, radius * 2, radius * 2);
      } else {
        context.fillStyle = '#18181b';
        context.fillRect(x, y, radius * 2, radius * 2);
        context.fillStyle = '#fff';
        context.font = 'bold 22px system-ui, sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(name.trim().charAt(0).toUpperCase() || 'T', x + radius, y + radius);
      }
      context.restore();

      context.textAlign = 'left';
      context.textBaseline = 'top';
      context.fillStyle = '#09090b';
      context.font = 'bold 23px system-ui, sans-serif';
      context.fillText(name, x + 60, y + 2, cardWidth - 110);
      context.fillStyle = '#71717a';
      context.font = '400 19px system-ui, sans-serif';
      context.fillText(`@${username.replace(/^@/, '')}`, x + 60, y + 28);
    };

    const drawStats = (x: number, y: number) => {
      context.fillStyle = '#52525b';
      context.font = '600 20px system-ui, sans-serif';
      context.textAlign = 'left';
      context.fillText(
        `♥ ${scene.likes || '—'}    ◉ ${scene.comments || '—'}    ↻ ${scene.reposts || '—'}`,
        x,
        y,
        cardWidth - 60
      );
    };

    const rootScene = sceneListRef.current[0];
    if (
      scene.type !== 'meme' &&
      rootScene &&
      rootScene.id !== scene.id &&
      commentLayout !== 'per-scene'
    ) {
      const rootY = 76;
      const rootHeight = 250;
      context.fillStyle = '#fff';
      drawRoundRect(context, cardX, rootY, cardWidth, rootHeight, 24);
      context.fill();
      drawHeader(cardX + 28, rootY + 18, rootScene.authorName, rootScene.username);
      context.font = '500 23px system-ui, sans-serif';
      context.fillStyle = '#18181b';
      const rootLines = wrapText(context, rootScene.text, cardWidth - 60).slice(0, 3);
      let rootTextY = rootY + 88;
      for (const line of rootLines) {
        context.fillText(line, cardX + 30, rootTextY);
        rootTextY += 31;
      }
      if (rootScene.postImgBase64) {
        const rootImage = getImage(rootScene.postImgBase64);
        if (rootImage) {
          context.save();
          drawRoundRect(context, cardX + 30, rootY + 174, 155, 58, 12);
          context.clip();
          const ratio = Math.max(155 / rootImage.width, 58 / rootImage.height);
          context.drawImage(
            rootImage,
            cardX + 30 + (155 - rootImage.width * ratio) / 2,
            rootY + 174 + (58 - rootImage.height * ratio) / 2,
            rootImage.width * ratio,
            rootImage.height * ratio
          );
          context.restore();
        }
      }

      const inline = commentLayout === 'pinned-inline';
      const replyX = cardX + (inline ? 28 : 0);
      const replyWidth = cardWidth - (inline ? 28 : 0);
      const replyY = rootY + rootHeight + 30;
      const replyHeight = 500;
      context.fillStyle = inline ? '#ecfdf5' : '#fff';
      drawRoundRect(context, replyX, replyY, replyWidth, replyHeight, 24);
      context.fill();
      if (inline) {
        context.strokeStyle = '#34d399';
        context.lineWidth = 4;
        context.beginPath();
        context.moveTo(cardX + 52, rootY + rootHeight);
        context.lineTo(cardX + 52, replyY);
        context.stroke();
      }
      drawHeader(replyX + 28, replyY + 20, scene.authorName, scene.username);
      context.font = '500 25px system-ui, sans-serif';
      context.fillStyle = '#09090b';
      const replyLines = wrapText(context, scene.text || 'Nhập nội dung cảnh này...', replyWidth - 60)
        .slice(0, 8);
      let replyTextY = replyY + 98;
      for (const line of replyLines) {
        context.fillText(line, replyX + 30, replyTextY);
        replyTextY += 36;
      }
      drawStats(replyX + 30, replyY + replyHeight - 38);
    } else if (scene.type === 'meme') {
      context.font = '500 26px system-ui, sans-serif';
      const lines = wrapText(context, scene.text || 'Bình luận phản ứng', cardWidth - 60).slice(0, 5);
      const lineHeight = 36;
      const headerHeight = 115 + lines.length * lineHeight + 44;
      const cardY = 80;

      context.fillStyle = '#fff';
      drawRoundRect(context, cardX, cardY, cardWidth, headerHeight, 24);
      context.fill();
      drawHeader(cardX + 28, cardY + 22, scene.authorName, scene.username);

      let textY = cardY + 90;
      for (const line of lines) {
        const lineWidth = context.measureText(line).width;
        context.fillStyle = '#86efac';
        drawRoundRect(context, cardX + 24, textY - 3, lineWidth + 12, 33, 6);
        context.fill();
        context.fillStyle = '#09090b';
        context.fillText(line, cardX + 30, textY);
        textY += lineHeight;
      }
      drawStats(cardX + 30, cardY + headerHeight - 34);

      const memeY = cardY + headerHeight + 24;
      const memeHeight = 430;
      context.save();
      drawRoundRect(context, cardX, memeY, cardWidth, memeHeight, 24);
      context.clip();
      context.fillStyle = '#18181b';
      context.fillRect(cardX, memeY, cardWidth, memeHeight);

      const videoUrl = scene.memeVideoUrl;
      let video = videoUrl ? videoCacheRef.current[videoUrl] : undefined;
      if (videoUrl && !video) {
        video = document.createElement('video');
        video.src = videoUrl;
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.preload = 'auto';
        videoCacheRef.current[videoUrl] = video;
        video.onloadeddata = () =>
          drawSceneFrame(sceneListRef.current[activeSceneIndexRef.current], 0);
      }

      if (video && video.readyState >= 2 && video.videoWidth > 0) {
        const ratio = Math.max(cardWidth / video.videoWidth, memeHeight / video.videoHeight);
        const drawWidth = video.videoWidth * ratio;
        const drawHeight = video.videoHeight * ratio;
        context.drawImage(
          video,
          cardX + (cardWidth - drawWidth) / 2,
          memeY + (memeHeight - drawHeight) / 2,
          drawWidth,
          drawHeight
        );
      } else if (postImage) {
        const ratio = Math.max(cardWidth / postImage.width, memeHeight / postImage.height);
        const drawWidth = postImage.width * ratio;
        const drawHeight = postImage.height * ratio;
        context.drawImage(
          postImage,
          cardX + (cardWidth - drawWidth) / 2,
          memeY + (memeHeight - drawHeight) / 2,
          drawWidth,
          drawHeight
        );
      } else {
        context.fillStyle = '#a1a1aa';
        context.font = '600 22px system-ui, sans-serif';
        context.textAlign = 'center';
        context.fillText('Tải video hoặc ảnh meme lên', width / 2, memeY + memeHeight / 2);
      }
      context.restore();
    } else {
      let cardY = 145;

      if (scene.type === 'reply' && scene.parentText.trim()) {
        context.font = '400 23px system-ui, sans-serif';
        const parentLines = wrapText(context, scene.parentText, cardWidth - 60).slice(0, 3);
        const parentHeight = 88 + parentLines.length * 32;
        context.fillStyle = '#f4f4f5';
        drawRoundRect(context, cardX, cardY, cardWidth, parentHeight, 22);
        context.fill();
        drawHeader(
          cardX + 28,
          cardY + 18,
          sceneListRef.current[0]?.authorName || 'Bài viết gốc',
          sceneListRef.current[0]?.username || 'threads'
        );
        context.fillStyle = '#3f3f46';
        let parentY = cardY + 76;
        for (const line of parentLines) {
          context.fillText(line, cardX + 30, parentY);
          parentY += 32;
        }
        context.strokeStyle = '#71717a';
        context.lineWidth = 4;
        context.beginPath();
        context.moveTo(cardX + 52, cardY + parentHeight);
        context.lineTo(cardX + 52, cardY + parentHeight + 24);
        context.stroke();
        cardY += parentHeight + 24;
      } else {
        context.font = '500 27px system-ui, sans-serif';
        const approximateLines = wrapText(context, scene.text, cardWidth - 64).slice(0, 12);
        const estimatedHeight =
          110 + approximateLines.length * 38 + (postImage ? 280 : 0) + 60;
        cardY = Math.max(105, (height - estimatedHeight) / 2 - 60);
      }

      context.font = '500 27px system-ui, sans-serif';
      const lines = wrapText(context, scene.text || 'Nhập nội dung cảnh này...', cardWidth - 64)
        .slice(0, 12);
      const lineHeight = 38;
      const imageHeight = postImage ? 270 : 0;
      const cardHeight = 104 + lines.length * lineHeight + (postImage ? imageHeight + 24 : 0) + 54;

      context.save();
      context.shadowColor = 'rgba(0,0,0,0.6)';
      context.shadowBlur = 26;
      context.fillStyle = '#fff';
      drawRoundRect(context, cardX, cardY, cardWidth, cardHeight, 26);
      context.fill();
      context.restore();
      drawHeader(cardX + 30, cardY + 22, scene.authorName, scene.username);

      let textY = cardY + 94;
      context.font = '500 27px system-ui, sans-serif';
      for (const line of lines) {
        const lineWidth = context.measureText(line).width;
        context.fillStyle = '#86efac';
        drawRoundRect(context, cardX + 26, textY - 4, lineWidth + 12, 35, 6);
        context.fill();
        context.fillStyle = '#09090b';
        context.fillText(line, cardX + 32, textY);
        textY += lineHeight;
      }

      if (postImage) {
        const imageY = textY + 10;
        const imageWidth = cardWidth - 64;
        const revealStart = Math.max(0.4, scene.duration - 0.25);
        const reveal = Math.min(1, Math.max(0, (localTime - revealStart) / 0.45));
        const scale = 1 + reveal * 0.06;
        context.save();
        drawRoundRect(context, cardX + 32, imageY, imageWidth, imageHeight, 18);
        context.clip();
        if ('filter' in context) {
          context.filter = reveal < 1 ? `blur(${((1 - reveal) * 12).toFixed(1)}px)` : 'none';
        }
        const ratio = Math.max(imageWidth / postImage.width, imageHeight / postImage.height) * scale;
        const drawWidth = postImage.width * ratio;
        const drawHeight = postImage.height * ratio;
        context.drawImage(
          postImage,
          cardX + 32 + (imageWidth - drawWidth) / 2,
          imageY + (imageHeight - drawHeight) / 2,
          drawWidth,
          drawHeight
        );
        context.restore();
      }

      drawStats(cardX + 32, cardY + cardHeight - 39);
    }

    if (scene.visualMode === 'error-popups') {
      context.fillStyle = 'rgba(127, 29, 29, 0.92)';
      drawRoundRect(context, width - 255, 74, 215, 54, 14);
      context.fill();
      context.fillStyle = '#fee2e2';
      context.font = '700 17px system-ui, sans-serif';
      context.textAlign = 'center';
      context.fillText('Thông báo minh họa', width - 147, 108);
    }

    if (scene.visualMode === 'outro-bars' && localTime >= scene.duration * 0.72) {
      context.fillStyle = 'rgba(9, 9, 11, 0.82)';
      context.fillRect(0, 0, width, 110);
      context.fillRect(0, height - 110, width, 110);
      context.fillStyle = '#a7f3d0';
      context.font = '800 24px system-ui, sans-serif';
      context.textAlign = 'center';
      context.fillText('KẾT THÚC', width / 2, height - 67);
    }

    if (captionSampleMode) {
      context.font = '900 40px system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'alphabetic';
      context.lineWidth = 8;
      context.strokeStyle = '#000';
      context.strokeText('ĐÂY LÀ CHỮ MẪU', width / 2, height - 160);
      context.fillStyle = '#facc15';
      context.fillText('ĐÂY LÀ CHỮ MẪU', width / 2, height - 160);
    } else if (scene.timings.length > 0 && localTime <= scene.duration + 0.2) {
      const activeIndex = scene.timings.findIndex(
        (timing) => localTime >= timing.start && localTime <= timing.end
      );
      const safeIndex = activeIndex < 0 ? scene.timings.length - 1 : activeIndex;
      const chunk = scene.timings.slice(Math.floor(safeIndex / 4) * 4, safeIndex + 4);
      const words = chunk.slice(0, 4);
      context.font = '900 40px system-ui, sans-serif';
      context.textAlign = 'left';
      context.textBaseline = 'alphabetic';
      const caption = words.map((item) => item.word.toUpperCase()).join(' ');
      let x = (width - context.measureText(caption).width) / 2;
      const y = height - 160;

      for (const item of words) {
        const word = `${item.word.toUpperCase()} `;
        const isCurrent = localTime >= item.start && localTime <= item.end;
        context.lineWidth = 8;
        context.strokeStyle = '#000';
        context.strokeText(word, x, y);
        context.fillStyle = isCurrent ? '#facc15' : '#fff';
        context.fillText(word, x, y);
        x += context.measureText(word).width;
      }
    }
  }, [captionSampleMode, commentLayout]);

  const activeScene = scenes[activeSceneIdx];

  const stopPreview = useCallback(() => {
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }

    const audioContext = previewAudioContextRef.current;
    previewAudioContextRef.current = null;
    if (audioContext && audioContext.state !== 'closed') {
      void audioContext.close().catch((error: unknown) => {
        console.warn('Could not close preview audio context:', error);
      });
    }
  }, []);

  useEffect(() => {
    drawSceneFrame(activeScene, 0);
  }, [activeScene, drawSceneFrame]);

  useEffect(() => {
    return () => {
      stopPreview();
      if (exportedUrlRef.current) URL.revokeObjectURL(exportedUrlRef.current);
      for (const video of Object.values(videoCacheRef.current)) {
        video.pause();
        if (video.src.startsWith('blob:')) URL.revokeObjectURL(video.src);
      }
    };
  }, [stopPreview]);

  const playMemeForScene = (scene: SceneItem | undefined) => {
    for (const video of Object.values(videoCacheRef.current)) {
      video.pause();
    }
    if (!scene?.memeVideoUrl) return;

    const video = videoCacheRef.current[scene.memeVideoUrl];
    if (!video) return;
    video.currentTime = 0;
    void video.play().catch((error: unknown) => {
      console.warn('Could not play meme video:', error);
      setErrorMessage('Không thể phát video meme trong trình duyệt này.');
    });
  };

  const updateScene = (index: number, patch: Partial<SceneItem>) => {
    setScenes((previous) =>
      previous.map((scene, sceneIndex) =>
        sceneIndex === index
          ? {
              ...scene,
              ...patch,
              ...(patch.text !== undefined ? { audioBase64: null, timings: [] } : {}),
            }
          : scene
      )
    );
  };

  const createSceneVoices = async (sceneList: SceneItem[]) => {
    const generatedScenes = [...sceneList];
    const voicePreset =
      VOICE_PRESETS.find((preset) => preset.id === voicePresetId) ?? VOICE_PRESETS[0];

    for (let index = 0; index < generatedScenes.length; index += 1) {
      const scene = generatedScenes[index];
      const speechText = expandAbbreviations(scene.text, expandAbbrev, customAbbrevPairs);
      setCurrentStep(`Đang tạo giọng đọc ${index + 1}/${generatedScenes.length}...`);
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: speechText,
          voice: voicePreset.voice,
          rate: voicePreset.rate,
          pitch: voicePreset.pitch,
        }),
      });
      const data: unknown = await response.json();
      if (!response.ok) {
        throw new Error(errorFromPayload(data, `Không tạo được giọng đọc cảnh ${index + 1}.`));
      }
      if (
        !data ||
        typeof data !== 'object' ||
        !('audioBase64' in data) ||
        typeof data.audioBase64 !== 'string'
      ) {
        throw new Error(`Giọng đọc cảnh ${index + 1} không hợp lệ.`);
      }

      const duration = await measureAudioDuration(data.audioBase64);
      generatedScenes[index] = {
        ...scene,
        text: speechText,
        audioBase64: data.audioBase64,
        duration,
        timings: createWordTimings(speechText, duration),
      };
      setScenes([...generatedScenes]);
    }

    return generatedScenes;
  };

  const scheduleAudioTimeline = async (
    audioContext: AudioContext,
    destination: AudioNode,
    readyScenes: SceneItem[]
  ) => {
    const timeline: TimelineSlot[] = [];
    const audioBuffers: AudioBuffer[] = [];
    const voiceSpans: { start: number; end: number }[] = [];
    const punchlineSpans: { start: number; end: number }[] = [];
    let cursor = 0;

    for (let index = 0; index < readyScenes.length; index += 1) {
      const scene = readyScenes[index];
      if (!scene.audioBase64) {
        throw new Error(`Chưa có giọng đọc cho cảnh ${index + 1}.`);
      }

      const response = await fetch(scene.audioBase64);
      if (!response.ok) throw new Error(`Không thể đọc âm thanh cảnh ${index + 1}.`);
      const audioBuffer = await audioContext.decodeAudioData(await response.arrayBuffer());
      audioBuffers.push(audioBuffer);
      const totalDuration = audioBuffer.duration + AUDIO_GAP_SECONDS;
      voiceSpans.push({ start: cursor, end: cursor + audioBuffer.duration });
      if (memePunchlineBoost) {
        punchlineSpans.push({
          start: cursor + audioBuffer.duration,
          end: cursor + totalDuration,
        });
      }
      timeline.push({ scene, sceneIndex: index, startTime: cursor, totalDuration });
      cursor += totalDuration;
    }

    const background =
      bgmPreset === 'none'
        ? null
        : await buildBackgroundAudio(
            bgmPreset,
            cursor,
            bgmVolume,
            audioContext,
            customBgmDataRef.current
          );
    const startTime = audioContext.currentTime + 0.15;
    let sceneStart = 0;
    audioBuffers.forEach((audioBuffer, index) => {
      const source = audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(destination);
      source.start(startTime + sceneStart);
      sceneStart += timeline[index].totalDuration;
    });

    if (background) {
      const source = audioContext.createBufferSource();
      const gain = audioContext.createGain();
      source.buffer = background.buffer;
      gain.gain.setValueAtTime(background.volume, startTime);

      const gainEvents: { time: number; value: number; transition: number }[] = [];
      if (autoDucking) {
        const duckedVolume = Math.max(0.02, background.volume * 0.35);
        for (const span of voiceSpans) {
          gainEvents.push(
            {
              time: Math.max(0, span.start - 0.1),
              value: duckedVolume,
              transition: 0.05,
            },
            {
              time: Math.min(cursor, span.end + 0.05),
              value: background.volume,
              transition: 0.08,
            }
          );
        }
      }
      if (memePunchlineBoost && bgmPreset.startsWith('meme-')) {
        const punchlineVolume = Math.min(0.85, background.volume * 1.85);
        for (const span of punchlineSpans) {
          gainEvents.push(
            { time: span.start, value: punchlineVolume, transition: 0 },
            { time: span.end, value: background.volume, transition: 0.1 }
          );
        }
      }
      gainEvents.sort((first, second) => first.time - second.time);
      for (const event of gainEvents) {
        gain.gain.setTargetAtTime(event.value, startTime + event.time, event.transition || 0.001);
      }

      source.connect(gain);
      gain.connect(destination);
      source.start(startTime);
    }

    return { timeline, duration: cursor, startTime };
  };

  const playSequence = async (
    readyScenes: SceneItem[],
    providedAudioContext?: AudioContext
  ) => {
    if (readyScenes.length === 0 || readyScenes.some((scene) => !scene.audioBase64)) {
      throw new Error('Hãy tạo lại giọng đọc cho tất cả cảnh trước khi phát xem thử.');
    }

    if (providedAudioContext && previewAudioContextRef.current === providedAudioContext) {
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    } else {
      stopPreview();
    }

    const audioContext = providedAudioContext ?? new (getAudioContextConstructor())();
    previewAudioContextRef.current = audioContext;
    await audioContext.resume();
    if (audioContext.state !== 'running') {
      throw new Error('Nhấn “Phát lại” để bắt đầu nghe thử trong trình duyệt.');
    }

    const { timeline, duration, startTime } = await scheduleAudioTimeline(
      audioContext,
      audioContext.destination,
      readyScenes
    );
    let lastSceneIndex = -1;

    const tick = () => {
      const elapsed = Math.max(0, audioContext.currentTime - startTime);
      const slot =
        timeline.find(
          (item) => elapsed >= item.startTime && elapsed < item.startTime + item.totalDuration
        ) ?? timeline[timeline.length - 1];

      if (slot) {
        if (slot.sceneIndex !== lastSceneIndex) {
          lastSceneIndex = slot.sceneIndex;
          setActiveSceneIdx(slot.sceneIndex);
          playMemeForScene(slot.scene);
        }
        drawSceneFrame(slot.scene, elapsed - slot.startTime);
      }

      if (elapsed < duration) {
        animationFrameRef.current = requestAnimationFrame(tick);
      } else {
        animationFrameRef.current = null;
        setCurrentStep('Xem thử hoàn tất. Bạn có thể xuất video bên dưới.');
      }
    };

    animationFrameRef.current = requestAnimationFrame(tick);
  };

  const handleOneClickCreate = async () => {
    setErrorMessage('');
    if (!threadUrl.trim()) {
      setErrorMessage('Hãy dán liên kết bài viết Threads trước.');
      return;
    }
    if (
      commentSource === 'manual' &&
      rawComments.trim() &&
      rawComments.trim().length < 10
    ) {
      setErrorMessage('Hãy dán ít nhất 10 ký tự bình luận hoặc để trống nếu chỉ làm bài gốc.');
      return;
    }

    stopPreview();
    if (exportedUrlRef.current) {
      URL.revokeObjectURL(exportedUrlRef.current);
      exportedUrlRef.current = null;
      setExportedVideoUrl(null);
    }
    setIsProcessing(true);
    setCurrentStep('Đang đọc bài viết từ Threads...');

    let previewContext: AudioContext | null = null;
    try {
      previewContext = new (getAudioContextConstructor())();
      previewAudioContextRef.current = previewContext;
      await previewContext.resume();
      if (previewContext.state !== 'running') {
        throw new Error('Trình duyệt chưa cho phép phát âm thanh. Hãy thử lại.');
      }

      const threadResponse = await fetch('/api/parse-thread', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: threadUrl.trim() }),
      });
      const threadData: unknown = await threadResponse.json();
      if (!threadResponse.ok) {
        throw new Error(errorFromPayload(threadData, 'Không đọc được bài viết Threads.'));
      }
      if (
        !threadData ||
        typeof threadData !== 'object' ||
        !('content' in threadData) ||
        typeof threadData.content !== 'string'
      ) {
        throw new Error('Threads trả về dữ liệu bài viết không hợp lệ.');
      }

      const parsedThread = threadData as ParsedThread;
      const mainScene: SceneItem = {
        ...EMPTY_SCENE,
        id: `post-${createId()}`,
        authorName: parsedThread.authorName || 'Tác giả Threads',
        username: parsedThread.username || 'threads.user',
        text: parsedThread.content,
        postImgBase64: parsedThread.imageBase64 || null,
        avatarBase64: parsedThread.avatarBase64 || null,
      };
      const nextScenes: SceneItem[] = [mainScene];
      let publicCommentCount: number | null = null;

      if (commentSource === 'public') {
        setCurrentStep('Đang tìm bình luận công khai trong trang Threads...');
        const commentsResponse = await fetch('/api/magic-thread', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: threadUrl.trim(),
            mainPostText: parsedThread.content,
          }),
        });
        const commentsData: unknown = await commentsResponse.json();
        if (!commentsResponse.ok) {
          throw new Error(
            errorFromPayload(commentsData, 'Không đọc được bình luận công khai từ Threads.')
          );
        }
        if (
          !commentsData ||
          typeof commentsData !== 'object' ||
          !('comments' in commentsData) ||
          !Array.isArray(commentsData.comments) ||
          !commentsData.comments.every((comment) => typeof comment === 'string')
        ) {
          throw new Error('Threads trả về danh sách bình luận không hợp lệ.');
        }

        const comments = commentsData.comments as string[];
        publicCommentCount = comments.length;
        const maxScenesForDuration = targetDuration === '60-90s' ? 12 : 6;
        for (const text of comments.slice(0, maxScenesForDuration - 1)) {
          const previousScene = nextScenes[nextScenes.length - 1];
          nextScenes.push({
            ...EMPTY_SCENE,
            id: `public-comment-${createId()}`,
            type: 'reply',
            authorName: 'Bình luận Threads',
            username: 'threads.reply',
            parentText: previousScene.text,
            text,
            likes: '—',
            comments: '—',
            reposts: '—',
          });
        }
      } else if (rawComments.trim()) {
        setCurrentStep('AI đang chọn lọc bình luận bạn đã dán...');
        const filterResponse = await fetch('/api/filter-comments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rawText: rawComments.trim(),
            mainPostText: parsedThread.content,
            style,
            targetDuration,
          }),
        });
        const filterData: unknown = await filterResponse.json();
        if (!filterResponse.ok) {
          throw new Error(errorFromPayload(filterData, 'Không lọc được bình luận.'));
        }
        if (
          !filterData ||
          typeof filterData !== 'object' ||
          !('scenes' in filterData) ||
          !Array.isArray(filterData.scenes)
        ) {
          throw new Error('AI trả về danh sách bình luận không hợp lệ.');
        }

        const comments = filterData.scenes as CuratedComment[];
        const maxScenesForDuration = targetDuration === '60-90s' ? 12 : 6;
        for (const comment of comments.slice(0, maxScenesForDuration - 1)) {
          const previousScene = nextScenes[nextScenes.length - 1];
          nextScenes.push({
            ...EMPTY_SCENE,
            id: `comment-${createId()}`,
            type: comment.suggestedType,
            authorName: comment.authorName,
            username: comment.username.replace(/^@/, ''),
            parentText: previousScene.text,
            text: comment.text,
            likes: comment.likes || '—',
            comments: comment.comments || '—',
            reposts: '—',
          });
        }
      }

      const visuallyPreparedScenes = nextScenes.map((scene, index) => ({
        ...scene,
        visualMode: inferVisualMode(index, nextScenes.length, scene.text),
      }));
      setScenes(visuallyPreparedScenes);
      setActiveSceneIdx(0);
      const generatedScenes = await createSceneVoices(visuallyPreparedScenes);

      setCurrentStep('Đang phát thử toàn bộ video...');
      await playSequence(generatedScenes, previewContext);
      const notices: string[] = [];
      if (parsedThread.imageWarning) {
        notices.push('Một số ảnh Threads không tải được; bạn có thể tự tải ảnh lên.');
      }
      if (publicCommentCount === 0) {
        notices.push('Không trích xuất được bình luận công khai; video chỉ có bài viết gốc.');
      }
      if (notices.length > 0) {
        setCurrentStep(`Video đã tạo. ${notices.join(' ')}`);
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Không thể tạo video lúc này.');
      setCurrentStep('');
      stopPreview();
    } finally {
      setIsProcessing(false);
      if (previewContext && previewContext !== previewAudioContextRef.current) {
        if (previewContext.state !== 'closed') {
          await previewContext.close().catch((error: unknown) => {
            console.warn('Could not close preview audio context:', error);
          });
        }
      }
    }
  };

  const handleGenerateCurrentVoices = async () => {
    setErrorMessage('');
    if (scenes.length === 0 || scenes.some((scene) => !scene.text.trim())) {
      setErrorMessage('Hãy nhập nội dung cho tất cả cảnh trước khi tạo giọng đọc.');
      return;
    }

    setIsProcessing(true);
    let previewContext: AudioContext | null = null;
    try {
      previewContext = new (getAudioContextConstructor())();
      previewAudioContextRef.current = previewContext;
      await previewContext.resume();
      if (previewContext.state !== 'running') {
        throw new Error('Trình duyệt chưa cho phép phát âm thanh. Hãy thử lại.');
      }

      const generatedScenes = await createSceneVoices(scenes);
      setCurrentStep('Đang phát thử toàn bộ video...');
      await playSequence(generatedScenes, previewContext);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Không thể tạo giọng đọc.');
      setCurrentStep('');
      stopPreview();
    } finally {
      setIsProcessing(false);
      if (previewContext && previewContext !== previewAudioContextRef.current) {
        if (previewContext.state !== 'closed') {
          await previewContext.close().catch((error: unknown) => {
            console.warn('Could not close preview audio context:', error);
          });
        }
      }
    }
  };

  const handleCreateManualVideo = async () => {
    setErrorMessage('');
    const scriptLines = manualScript
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const sceneLimit = targetDuration === '60-90s' ? MAX_SCENES : 6;
    if (scriptLines.length === 0) {
      setErrorMessage('Hãy nhập ít nhất một cảnh vào kịch bản.');
      return;
    }
    if (scriptLines.length > sceneLimit) {
      setErrorMessage(`Độ dài đã chọn hỗ trợ tối đa ${sceneLimit} cảnh.`);
      return;
    }
    if (scriptLines.some((line) => line.length > MAX_SCENE_TEXT_LENGTH)) {
      setErrorMessage(`Mỗi cảnh không được vượt quá ${MAX_SCENE_TEXT_LENGTH} ký tự.`);
      return;
    }

    stopPreview();
    if (exportedUrlRef.current) {
      URL.revokeObjectURL(exportedUrlRef.current);
      exportedUrlRef.current = null;
      setExportedVideoUrl(null);
    }
    setIsProcessing(true);
    let previewContext: AudioContext | null = null;
    try {
      previewContext = new (getAudioContextConstructor())();
      previewAudioContextRef.current = previewContext;
      await previewContext.resume();
      if (previewContext.state !== 'running') {
        throw new Error('Trình duyệt chưa cho phép phát âm thanh. Hãy thử lại.');
      }

      const manualScenes: SceneItem[] = scriptLines.map((text, index) => ({
        ...EMPTY_SCENE,
        id: `manual-${createId()}`,
        type: index === 0 ? 'standard' : 'reply',
        authorName: 'Kịch bản thủ công',
        username: 'ban',
        parentText: index === 0 ? '' : scriptLines[0],
        text,
        visualMode: inferVisualMode(index, scriptLines.length, text),
      }));
      setScenes(manualScenes);
      setActiveSceneIdx(0);
      const generatedScenes = await createSceneVoices(manualScenes);
      setCurrentStep('Đang phát thử toàn bộ video...');
      await playSequence(generatedScenes, previewContext);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Không thể tạo video lúc này.');
      setCurrentStep('');
      stopPreview();
    } finally {
      setIsProcessing(false);
      if (previewContext && previewContext !== previewAudioContextRef.current) {
        if (previewContext.state !== 'closed') {
          await previewContext.close().catch((error: unknown) => {
            console.warn('Could not close preview audio context:', error);
          });
        }
      }
    }
  };

  const handleExportVideo = async () => {
    setErrorMessage('');
    const readyScenes = scenes;
    const canvas = canvasRef.current;
    if (readyScenes.length === 0 || readyScenes.some((scene) => !scene.audioBase64)) {
      setErrorMessage('Hãy tạo lại giọng đọc cho tất cả cảnh trước khi xuất video.');
      return;
    }
    if (typeof MediaRecorder === 'undefined' || !canvas?.captureStream) {
      setErrorMessage('Trình duyệt này không hỗ trợ xuất video. Hãy thử Chrome hoặc Edge mới nhất.');
      return;
    }

    stopPreview();
    setIsExporting(true);
    setExportProgress(0);
    setCurrentStep('Đang ghép âm thanh và xuất video. Vui lòng giữ trang mở...');

    const streamTracks: MediaStreamTrack[] = [];
    let audioContext: AudioContext | null = null;

    try {
      audioContext = new (getAudioContextConstructor())();
      await audioContext.resume();
      const destination = audioContext.createMediaStreamDestination();
      const { timeline, duration, startTime } = await scheduleAudioTimeline(
        audioContext,
        destination,
        readyScenes
      );

      const canvasStream = canvas.captureStream(30);
      streamTracks.push(...canvasStream.getTracks(), ...destination.stream.getTracks());
      const combinedStream = new MediaStream(streamTracks);
      const mimeType = [
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm',
      ].find((candidate) => MediaRecorder.isTypeSupported(candidate));
      const recorder = new MediaRecorder(
        combinedStream,
        mimeType ? { mimeType, videoBitsPerSecond: 4_500_000 } : undefined
      );
      recorderRef.current = recorder;
      const chunks: BlobPart[] = [];

      const result = new Promise<Blob>((resolve, reject) => {
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunks.push(event.data);
        };
        recorder.onerror = () => reject(new Error('Trình duyệt gặp lỗi khi ghi video.'));
        recorder.onstop = () => {
          if (chunks.length === 0) {
            reject(new Error('Video xuất ra bị rỗng.'));
            return;
          }
          resolve(
            new Blob(chunks, {
              type: recorder.mimeType || mimeType || 'video/webm',
            })
          );
        };
      });

      recorder.start(250);
      let lastSceneIndex = -1;
      const render = () => {
        const elapsed = Math.max(0, audioContext!.currentTime - startTime);
        setExportProgress(Math.min(99, Math.round((elapsed / duration) * 100)));

        const slot =
          timeline.find(
            (item) => elapsed >= item.startTime && elapsed < item.startTime + item.totalDuration
          ) ?? timeline[timeline.length - 1];
        if (slot) {
          if (slot.sceneIndex !== lastSceneIndex) {
            lastSceneIndex = slot.sceneIndex;
            playMemeForScene(slot.scene);
          }
          drawSceneFrame(slot.scene, elapsed - slot.startTime);
        }

        if (elapsed < duration) {
          animationFrameRef.current = requestAnimationFrame(render);
        } else {
          animationFrameRef.current = null;
          for (const video of Object.values(videoCacheRef.current)) video.pause();
          if (recorder.state === 'recording') recorder.stop();
        }
      };
      drawSceneFrame(readyScenes[0], 0);
      animationFrameRef.current = requestAnimationFrame(render);
      const blob = await result;

      const url = URL.createObjectURL(blob);
      if (exportedUrlRef.current) URL.revokeObjectURL(exportedUrlRef.current);
      exportedUrlRef.current = url;
      const fileType = blob.type.includes('mp4') ? 'mp4' : 'webm';
      setExportedVideoType(fileType);
      setExportedVideoUrl(url);
      setExportProgress(100);
      setCurrentStep('Xuất video hoàn tất.');

      const download = document.createElement('a');
      download.href = url;
      download.download = `threads-auto-${Date.now()}.${fileType}`;
      download.click();
    } catch (error) {
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
      setErrorMessage(error instanceof Error ? error.message : 'Không thể xuất video.');
      setCurrentStep('');
    } finally {
      for (const track of streamTracks) track.stop();
      recorderRef.current = null;
      if (audioContext && audioContext.state !== 'closed') {
        await audioContext.close().catch((error: unknown) => {
          console.warn('Could not close export audio context:', error);
        });
      }
      setIsExporting(false);
    }
  };

  const handleCustomBgmUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('audio/')) {
      setErrorMessage('Hãy chọn một tệp âm thanh hợp lệ.');
      event.target.value = '';
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setErrorMessage('Tệp nhạc nền tối đa 25 MB.');
      event.target.value = '';
      return;
    }

    try {
      customBgmDataRef.current = await file.arrayBuffer();
      setCustomBgmName(file.name);
      setBgmPreset('custom');
      setErrorMessage('');
    } catch {
      setErrorMessage('Không đọc được tệp nhạc nền đã chọn.');
    }
  };

  const handleMemeUpload = (event: React.ChangeEvent<HTMLInputElement>, sceneIndex: number) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      setErrorMessage('Hãy chọn một tệp video hợp lệ.');
      event.target.value = '';
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      setErrorMessage('Video meme tối đa 100 MB.');
      event.target.value = '';
      return;
    }

    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.src = url;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.onloadeddata = () =>
      drawSceneFrame(sceneListRef.current[activeSceneIndexRef.current], 0);
    videoCacheRef.current[url] = video;

    const previousUrl = scenes[sceneIndex]?.memeVideoUrl;
    updateScene(sceneIndex, { memeVideoUrl: url, type: 'meme', audioBase64: null });
    if (previousUrl?.startsWith('blob:')) {
      videoCacheRef.current[previousUrl]?.pause();
      URL.revokeObjectURL(previousUrl);
      delete videoCacheRef.current[previousUrl];
    }
    setErrorMessage('');
  };

  const handleSceneImageUpload = (
    event: React.ChangeEvent<HTMLInputElement>,
    sceneIndex: number
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMessage('Hãy chọn một tệp ảnh hợp lệ.');
      event.target.value = '';
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setErrorMessage('Ảnh của mỗi cảnh tối đa 8 MB.');
      event.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => setErrorMessage('Không đọc được ảnh đã chọn.');
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setErrorMessage('Định dạng ảnh đã chọn không hợp lệ.');
        return;
      }
      const image = new Image();
      image.onerror = () => setErrorMessage('Không thể mở ảnh đã chọn.');
      image.onload = () => {
        imageCacheRef.current[reader.result as string] = image;
        updateScene(sceneIndex, { postImgBase64: reader.result as string });
        setErrorMessage('');
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
    event.target.value = '';
  };

  const handleAddScene = () => {
    if (scenes.length >= MAX_SCENES) {
      setErrorMessage(`Tối đa ${MAX_SCENES} cảnh cho mỗi video.`);
      return;
    }

    const previous = scenes[scenes.length - 1] ?? EMPTY_SCENE;
    const scene: SceneItem = {
      ...EMPTY_SCENE,
      id: `scene-${createId()}`,
      type: 'reply',
      authorName: 'Người dùng Threads',
      username: 'threads.user',
      parentText: previous.text,
    };
    setScenes((current) => [...current, scene]);
    setActiveSceneIdx(scenes.length);
    setShowEditor(true);
  };

  const handleDeleteScene = (sceneIndex: number) => {
    const removed = scenes[sceneIndex];
    if (!removed || scenes.length <= 1) return;
    if (removed.memeVideoUrl?.startsWith('blob:')) {
      videoCacheRef.current[removed.memeVideoUrl]?.pause();
      URL.revokeObjectURL(removed.memeVideoUrl);
      delete videoCacheRef.current[removed.memeVideoUrl];
    }
    const nextScenes = scenes.filter((_, index) => index !== sceneIndex);
    setScenes(nextScenes);
    setActiveSceneIdx(Math.min(sceneIndex, nextScenes.length - 1));
  };

  return (
    <main className="min-h-screen bg-zinc-950 px-3 py-5 text-white sm:px-5">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-7">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <div className="mb-4 flex items-center gap-3">
              <div className="rounded-xl bg-emerald-500/15 p-2 text-emerald-300">
                <WandSparkles size={22} />
              </div>
              <div>
                <h1 className="text-xl font-bold text-emerald-300">Threads Auto Video AI</h1>
                <p className="text-xs text-zinc-400">
                  Dùng bài viết và bình luận bạn cung cấp để dựng video dọc.
                </p>
              </div>
            </div>

            <div className="mb-3 flex gap-2">
              <button
                type="button"
                onClick={() => setSourceTab('url')}
                className={`rounded-lg px-3 py-2 text-xs font-medium ${
                  sourceTab === 'url'
                    ? 'bg-emerald-400 text-zinc-950'
                    : 'bg-zinc-800 text-zinc-300'
                }`}
              >
                Từ bài Threads
              </button>
              <button
                type="button"
                onClick={() => setSourceTab('manual')}
                className={`rounded-lg px-3 py-2 text-xs font-medium ${
                  sourceTab === 'manual'
                    ? 'bg-emerald-400 text-zinc-950'
                    : 'bg-zinc-800 text-zinc-300'
                }`}
              >
                Kịch bản thủ công
              </button>
            </div>

            {sourceTab === 'url' ? (
              <>
                <label className="mb-1 block text-xs text-zinc-300">
                  Liên kết bài viết Threads
                </label>
                <input
                  value={threadUrl}
                  onChange={(event) => setThreadUrl(event.target.value)}
                  placeholder="https://www.threads.net/@username/post/..."
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-3 text-sm outline-none focus:border-emerald-400"
                  type="url"
                  maxLength={2_000}
                />

                <label className="mb-1 mt-3 block text-xs text-zinc-300">
                  Nguồn bình luận
                  <select
                    value={commentSource}
                    onChange={(event) => setCommentSource(event.target.value as CommentSource)}
                    className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-2 text-xs"
                  >
                    <option value="manual">Tôi sẽ dán bình luận</option>
                    <option value="public">Quét bình luận công khai từ bài viết</option>
                  </select>
                </label>
                {commentSource === 'manual' ? (
                  <>
                    <label className="mb-1 block text-xs text-zinc-300">
                      Bình luận thật đã copy (tùy chọn)
                    </label>
                    <textarea
                      value={rawComments}
                      onChange={(event) => setRawComments(event.target.value)}
                      rows={4}
                      maxLength={15_000}
                      placeholder="Dán bình luận bạn đã copy từ Threads. AI chỉ chọn lọc từ nội dung này; để trống nếu chỉ muốn làm video bài gốc."
                      className="w-full resize-y rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2.5 text-xs leading-relaxed outline-none focus:border-emerald-400"
                    />
                    <p className="mt-1 text-[11px] text-zinc-500">
                      Chế độ này chỉ dùng bình luận bạn tự dán.
                    </p>
                  </>
                ) : (
                  <p className="text-[11px] text-zinc-500">
                    Chỉ dùng bình luận công khai trích xuất được từ HTML của bài viết; không tạo thêm
                    bình luận, tên người dùng hoặc số liệu tương tác.
                  </p>
                )}
              </>
            ) : (
              <>
                <label className="mb-1 block text-xs text-zinc-300">
                  Mỗi dòng là một cảnh (tối đa {targetDuration === '60-90s' ? MAX_SCENES : 6} cảnh)
                </label>
                <textarea
                  value={manualScript}
                  onChange={(event) => setManualScript(event.target.value)}
                  rows={7}
                  maxLength={MAX_SCENES * MAX_SCENE_TEXT_LENGTH}
                  placeholder="Nhập mỗi cảnh trên một dòng."
                  className="w-full resize-y rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2.5 text-xs leading-relaxed outline-none focus:border-emerald-400"
                />
              </>
            )}
            <p className="mt-1 text-[11px] text-zinc-500">
              Khi dùng AI, phần văn bản được gửi tới Gemini; nếu Threads chặn metadata, URL có thể
              được gửi tới Microlink. Văn bản giọng đọc được gửi tới dịch vụ Edge TTS.
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              Thời lượng là ước tính theo giọng đọc thực tế; video có thể ngắn hơn nếu không có đủ
              bình luận thật phù hợp.
            </p>

            <div className="mt-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
              <label className="flex items-center justify-between text-xs text-zinc-200">
                <span>Mở rộng từ viết tắt trước khi tạo giọng đọc</span>
                <input
                  type="checkbox"
                  checked={expandAbbrev}
                  onChange={(event) => setExpandAbbrev(event.target.checked)}
                  className="h-4 w-4 accent-emerald-400"
                />
              </label>
              {expandAbbrev && (
                <label className="mt-2 block text-[11px] text-zinc-400">
                  Từ viết tắt riêng (ví dụ: <code>ib=nhắn tin</code>)
                  <textarea
                    value={customAbbrevPairs}
                    onChange={(event) => setCustomAbbrevPairs(event.target.value)}
                    maxLength={1_000}
                    rows={2}
                    placeholder="ib=nhắn tin, ny=người yêu"
                    className="mt-1 w-full resize-y rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-2 text-xs text-white outline-none focus:border-emerald-400"
                  />
                </label>
              )}
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="text-xs text-zinc-300">
                Phong cách chọn lọc
                <select
                  value={style}
                  onChange={(event) => setStyle(event.target.value as FilterStyle)}
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-2 text-xs"
                >
                  <option value="funny">Hài hước / Mặn mòi</option>
                  <option value="deep">Chữa lành / Sâu sắc</option>
                  <option value="drama">Tranh luận / Drama</option>
                </select>
              </label>
              <label className="text-xs text-zinc-300">
                Độ dài mục tiêu
                <select
                  value={targetDuration}
                  onChange={(event) => setTargetDuration(event.target.value as TargetDuration)}
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-2 text-xs"
                >
                  <option value="60-90s">60–90 giây (8–12 cảnh)</option>
                  <option value="30-45s">30–45 giây (4–6 cảnh)</option>
                </select>
              </label>
              <label className="text-xs text-zinc-300">
                Giọng đọc
                <select
                  value={voicePresetId}
                  onChange={(event) => setVoicePresetId(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-2 text-xs"
                >
                  {VOICE_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="text-xs text-emerald-200">
                  Nhạc nền
                  <select
                    value={bgmPreset}
                    onChange={(event) => setBgmPreset(event.target.value as BgmPreset)}
                    className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-2 text-xs text-white"
                  >
                    <option value="meme-hype">Meme sôi động / Bass</option>
                    <option value="meme-funny">Meme vui nhộn</option>
                    <option value="meme-chaos">Meme hỗn loạn</option>
                    <option value="lofi">Lofi nhẹ nhàng</option>
                    <option value="dramatic">Kịch tính</option>
                    <option value="custom">Tệp nhạc riêng</option>
                    <option value="none">Không nhạc nền</option>
                  </select>
                </label>
                <label className="text-xs text-zinc-300">
                  Âm lượng nhạc: {Math.round(bgmVolume * 100)}%
                  <input
                    type="range"
                    min="0.05"
                    max="0.4"
                    step="0.01"
                    disabled={bgmPreset === 'none'}
                    value={bgmVolume}
                    onChange={(event) => setBgmVolume(Number(event.target.value))}
                    className="mt-3 w-full accent-emerald-400"
                  />
                </label>
              </div>
              <label className="flex items-center justify-between text-xs text-zinc-200">
                <span>Tự giảm nhạc khi có giọng đọc</span>
                <input
                  type="checkbox"
                  checked={autoDucking}
                  disabled={bgmPreset === 'none'}
                  onChange={(event) => setAutoDucking(event.target.checked)}
                  className="h-4 w-4 accent-emerald-400"
                />
              </label>
              <label className="flex items-center justify-between text-xs text-amber-200">
                <span>Tăng nhạc ở nhịp nghỉ cuối câu (meme)</span>
                <input
                  type="checkbox"
                  checked={memePunchlineBoost}
                  disabled={bgmPreset === 'none' || !bgmPreset.startsWith('meme-')}
                  onChange={(event) => setMemePunchlineBoost(event.target.checked)}
                  className="h-4 w-4 accent-amber-400"
                />
              </label>
              {bgmPreset === 'custom' && (
                <label className="mt-3 flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-zinc-700 px-3 py-2 text-xs text-zinc-300">
                  <Upload size={15} />
                  <span className="min-w-0 flex-1 truncate">
                    {customBgmName || 'Chọn nhạc nền (tối đa 25 MB)'}
                  </span>
                  <input
                    type="file"
                    accept="audio/*"
                    className="sr-only"
                    onChange={handleCustomBgmUpload}
                  />
                </label>
              )}
              {bgmPreset !== 'custom' && bgmPreset !== 'none' && (
                <p className="mt-2 flex items-center gap-1 text-[11px] text-zinc-500">
                  <AudioLines size={13} />
                  Nhạc nền được tổng hợp trong trình duyệt.
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() =>
                sourceTab === 'url' ? void handleOneClickCreate() : void handleCreateManualVideo()
              }
              disabled={
                isProcessing ||
                isExporting ||
                (sourceTab === 'url' ? !threadUrl.trim() : !manualScript.trim())
              }
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-3.5 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/10 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isProcessing ? <LoaderCircle className="animate-spin" size={18} /> : <Sparkles size={18} />}
              {isProcessing
                ? 'Đang tạo video...'
                : sourceTab === 'url'
                  ? 'Tạo video từ Threads'
                  : 'Tạo video từ kịch bản'}
            </button>
          </div>

          {(currentStep || errorMessage) && (
            <div
              role={errorMessage ? 'alert' : 'status'}
              className={`rounded-xl border px-3 py-2.5 text-xs ${
                errorMessage
                  ? 'border-rose-900 bg-rose-950/60 text-rose-200'
                  : 'border-emerald-900 bg-emerald-950/60 text-emerald-200'
              }`}
            >
              {errorMessage || currentStep}
            </div>
          )}

          {scenes.length > 0 && (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-100">
                  Kịch bản ({scenes.length}/{MAX_SCENES} cảnh) · ~{formatSeconds(estimatedDuration)}
                </h2>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handleGenerateCurrentVoices()}
                    disabled={isProcessing || isExporting || scenes.some((scene) => !scene.text.trim())}
                    className="flex items-center gap-1 text-xs font-medium text-indigo-300 disabled:opacity-50"
                  >
                    <AudioLines size={14} /> Tạo lại giọng
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void playSequence(scenes).catch((error: unknown) => {
                        setErrorMessage(
                          error instanceof Error ? error.message : 'Không thể phát xem thử.'
                        );
                      });
                    }}
                    disabled={isProcessing || isExporting}
                    className="flex items-center gap-1 text-xs font-medium text-emerald-300 disabled:opacity-50"
                  >
                    <Play size={14} /> Phát lại
                  </button>
                  <button
                    type="button"
                    onClick={handleAddScene}
                    disabled={scenes.length >= MAX_SCENES || isProcessing || isExporting}
                    className="text-xs text-zinc-300 disabled:opacity-50"
                  >
                    + Thêm cảnh
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowEditor((visible) => !visible)}
                    className="text-xs text-zinc-400 underline"
                  >
                    {showEditor ? 'Ẩn sửa' : 'Sửa chữ'}
                  </button>
                </div>
              </div>

              <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="text-[11px] text-zinc-300">
                  Bố cục bình luận
                  <select
                    value={commentLayout}
                    onChange={(event) =>
                      setCommentLayout(event.target.value as CommentLayoutMode)
                    }
                    className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-2 text-xs"
                  >
                    <option value="per-scene">Thẻ riêng từng cảnh</option>
                    <option value="pinned-card">Ghim bài gốc dạng thẻ</option>
                    <option value="pinned-inline">Ghim bài gốc dạng luồng</option>
                  </select>
                </label>
                <label className="flex items-end gap-2 pb-2 text-[11px] text-zinc-300">
                  <input
                    type="checkbox"
                    checked={captionSampleMode}
                    onChange={(event) => setCaptionSampleMode(event.target.checked)}
                    className="h-4 w-4 accent-emerald-400"
                  />
                  Xem thử kiểu phụ đề
                </label>
              </div>

              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {scenes.map((scene, index) => (
                  <article
                    key={scene.id}
                    onClick={() => setActiveSceneIdx(index)}
                    className={`rounded-xl border p-3 transition ${
                      index === activeSceneIdx
                        ? 'border-emerald-500/60 bg-zinc-800'
                        : 'border-zinc-800 bg-zinc-950'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-3 text-[11px]">
                      <span className="font-semibold text-zinc-200">
                        Cảnh {index + 1} · @{scene.username}
                      </span>
                      <div className="flex items-center gap-2 text-zinc-500">
                        <span>
                          {scene.type === 'standard'
                            ? 'Bài gốc'
                            : scene.type === 'reply'
                              ? 'Bình luận'
                              : 'Meme'}
                        </span>
                        {scenes.length > 1 && (
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              handleDeleteScene(index);
                            }}
                            className="text-rose-300"
                          >
                            Xóa
                          </button>
                        )}
                      </div>
                    </div>
                    {showEditor ? (
                      <>
                        <textarea
                          rows={2}
                          maxLength={MAX_SCENE_TEXT_LENGTH}
                          value={scene.text}
                          onClick={(event) => event.stopPropagation()}
                          onChange={(event) => updateScene(index, { text: event.target.value })}
                          className="w-full resize-y rounded-lg bg-zinc-900 p-2 text-xs text-white outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                        <label className="mt-2 block text-[11px] text-zinc-400">
                          Kiểu hình ảnh
                          <select
                            value={scene.visualMode}
                            onClick={(event) => event.stopPropagation()}
                            onChange={(event) =>
                              updateScene(index, {
                                visualMode: event.target.value as VisualMode,
                              })
                            }
                            className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs text-white"
                          >
                            <option value="card-focus">Thẻ tập trung</option>
                            <option value="montage-stack">Chồng lớp</option>
                            <option value="split-reaction">Chia đôi phản ứng</option>
                            <option value="error-popups">Thông báo bật lên</option>
                            <option value="outro-bars">Thanh kết thúc</option>
                          </select>
                        </label>
                        <label className="mt-2 flex cursor-pointer items-center gap-2 text-[11px] text-emerald-300">
                          <Upload size={13} />
                          {scene.postImgBase64 ? 'Đổi ảnh cảnh' : 'Tải ảnh cho cảnh'}
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onClick={(event) => event.stopPropagation()}
                            onChange={(event) => handleSceneImageUpload(event, index)}
                          />
                        </label>
                      </>
                    ) : (
                      <p className="line-clamp-2 text-xs text-zinc-300">{scene.text}</p>
                    )}
                    {showEditor && scene.type === 'meme' && (
                      <label className="mt-2 flex cursor-pointer items-center gap-2 text-[11px] text-amber-300">
                        <Upload size={13} />
                        {scene.memeVideoUrl ? 'Đổi video meme' : 'Tải video meme'}
                        <input
                          type="file"
                          accept="video/*"
                          className="sr-only"
                          onClick={(event) => event.stopPropagation()}
                          onChange={(event) => handleMemeUpload(event, index)}
                        />
                      </label>
                    )}
                  </article>
                ))}
              </div>

              <button
                type="button"
                onClick={handleExportVideo}
                disabled={isExporting || isProcessing || scenes.every((scene) => !scene.audioBase64)}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-300 px-4 py-3 text-sm font-bold text-zinc-950 transition hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {isExporting ? (
                  <>
                    <LoaderCircle className="animate-spin" size={17} />
                    Đang xuất video ({exportProgress}%)
                  </>
                ) : (
                  <>
                    <ArrowDownToLine size={17} />
                    Xuất và tải video
                  </>
                )}
              </button>
              {exportedVideoUrl && (
                <div className="mt-3 space-y-2">
                  <video
                    src={exportedVideoUrl}
                    controls
                    playsInline
                    className="max-h-64 w-full rounded-lg bg-black"
                  />
                  <a
                    href={exportedVideoUrl}
                    download={`threads-auto-${Date.now()}.${exportedVideoType ?? 'webm'}`}
                    className="block rounded-lg bg-white py-2 text-center text-xs font-bold text-black"
                  >
                    <span className="inline-flex items-center gap-1">
                      <ArrowDownToLine size={14} /> Tải video về máy
                    </span>
                  </a>
                  <p className="text-center text-[11px] text-zinc-500">
                    Định dạng: {exportedVideoType?.toUpperCase() ?? 'WEBM'}
                  </p>
                </div>
              )}
            </div>
          )}
        </section>

        <aside className="flex flex-col items-center gap-3 lg:sticky lg:top-5 lg:col-span-5">
          <div className="w-[min(82vw,320px)] overflow-hidden rounded-2xl border border-zinc-800 bg-black shadow-2xl">
            <canvas
              ref={canvasRef}
              width={720}
              height={1280}
              className="block aspect-[9/16] h-auto w-full object-contain"
            />
          </div>
          <p className="flex items-center gap-1 text-center text-[11px] text-zinc-500">
            {isExporting ? <Pause size={13} /> : <Play size={13} />}
            Bản xem trước video dọc 9:16
          </p>
        </aside>
      </div>
    </main>
  );
}
