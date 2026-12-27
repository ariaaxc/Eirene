import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Button } from './ui-kit';
import { confirmVoice, parseVoice, type VoiceParsedItem, type VoiceParseResponse } from '../api/voice';
import { useNavigate } from 'react-router-dom';
import { productUnit } from '../fridge/units';
import { VoiceVerificationModal } from './VoiceVerificationModal';
import './voice-recorder.css';

interface SpeechAlternative { transcript: string }
interface SpeechResult { isFinal: boolean; [index: number]: SpeechAlternative }
interface SpeechResultList { length: number; [index: number]: SpeechResult }
interface SpeechResultEvent { results: SpeechResultList }
interface SpeechErrorEvent { error: string }
interface BrowserRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionConstructor = new () => BrowserRecognition;
type SpeechWindow = Window & { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };

type RecorderState = 'idle' | 'starting' | 'listening' | 'stopping';
function errorMessage(code: string): string {
  switch (code) {
    case 'not-allowed': case 'service-not-allowed': return 'Нет доступа к микрофону или службе распознавания. Проверьте разрешения браузера.';
    case 'audio-capture': return 'Микрофон не найден или недоступен.';
    case 'no-speech': return 'Речь не обнаружена. Попробуйте ещё раз.';
    case 'network': return 'Служба распознавания недоступна. Проверьте подключение к сети.';
    case 'language-not-supported': return 'Распознавание русского языка недоступно в этом браузере.';
    case 'aborted': return '';
    default: return 'Не удалось распознать речь. Попробуйте ещё раз.';
  }
}
function joinText(...parts: string[]): string { return parts.map(part => part.trim()).filter(Boolean).join(' '); }

export function VoiceRecorder() {
  const navigate = useNavigate();
  const constructor = (window as SpeechWindow).SpeechRecognition || (window as SpeechWindow).webkitSpeechRecognition;
  const supported = Boolean(constructor);
  const [state, setState] = useState<RecorderState>('idle');
  const [text, setText] = useState('');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const [parseState, setParseState] = useState<'idle' | 'loading' | 'error' | 'ready'>('idle');
  const [parseError, setParseError] = useState('');
  const [parsed, setParsed] = useState<VoiceParseResponse | null>(null);
  const [reviewed, setReviewed] = useState<VoiceParsedItem[] | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  const confirmPending = useRef(false);
  const recognitionRef = useRef<BrowserRecognition | null>(null);
  const parseControllerRef = useRef<AbortController | null>(null);
  const textRef = useRef('');

  useEffect(() => () => {
    parseControllerRef.current?.abort();
    const recognition = recognitionRef.current;
    if (recognition) {
      recognition.onstart = null; recognition.onresult = null; recognition.onerror = null; recognition.onend = null;
      try { recognition.abort(); } catch { /* The browser may have already stopped recognition. */ }
      recognitionRef.current = null;
    }
  }, []);

  const start = () => {
    if (!constructor || recognitionRef.current || parseControllerRef.current) return;
    if (!window.isSecureContext) { setError('Для доступа к микрофону откройте приложение через HTTPS или localhost.'); return; }
    const prefix = textRef.current;
    const recognition = new constructor();
    recognitionRef.current = recognition;
    recognition.lang = 'ru-RU'; recognition.continuous = true; recognition.interimResults = true;
    recognition.onstart = () => setState('listening');
    recognition.onresult = event => {
      const finals: string[] = [], partials: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result?.[0]) continue;
        (result.isFinal ? finals : partials).push(result[0].transcript);
      }
      const value = joinText(prefix, ...finals);
      textRef.current = value; setText(value); setInterim(joinText(...partials));
    };
    recognition.onerror = event => { const message = errorMessage(event.error); if (message) setError(message); };
    recognition.onend = () => { if (recognitionRef.current === recognition) { recognitionRef.current = null; setState('idle'); } };
    setError(''); setInterim(''); setParsed(null); setReviewed(null); setReviewOpen(false); setParseError(''); setParseState('idle'); setState('starting');
    try { recognition.start(); }
    catch { recognitionRef.current = null; setState('idle'); setError('Не удалось запустить микрофон. Проверьте разрешения и попробуйте ещё раз.'); }
  };
  const stop = () => {
    if (!recognitionRef.current || state !== 'listening') return;
    setState('stopping');
    try { recognitionRef.current.stop(); }
    catch {
      try { recognitionRef.current.abort(); } catch { /* Recognition has already stopped. */ }
      recognitionRef.current = null; setState('idle'); setError('Не удалось остановить запись. Попробуйте ещё раз.');
    }
  };
  const clear = () => { textRef.current = ''; setText(''); setInterim(''); setError(''); setParsed(null); setReviewed(null); setReviewOpen(false); setParseError(''); setParseState('idle'); };
  const submit = async () => {
    const value = textRef.current.trim();
    if (!value || state !== 'idle' || parseControllerRef.current) return;
    const controller = new AbortController();
    parseControllerRef.current = controller; setParseState('loading'); setParseError(''); setParsed(null); setReviewed(null); setReviewOpen(false);
    try {
      const result = await parseVoice(value, controller.signal);
      if (!controller.signal.aborted) { setParsed(result); setParseState('ready'); setReviewOpen(true); }
    } catch (err) {
      if (controller.signal.aborted || axios.isCancel(err)) return;
      const detail: unknown = axios.isAxiosError(err) ? err.response?.data?.detail : undefined;
      setParseError(typeof detail === 'string' ? detail : 'Не удалось обработать текст. Проверьте соединение и попробуйте снова.');
      setParseState('error');
    } finally { if (parseControllerRef.current === controller) parseControllerRef.current = null; }
  };
  const confirm = async (items: VoiceParsedItem[]) => {
    if (confirmPending.current) return;
    confirmPending.current = true; setConfirming(true); setConfirmError('');
    try {
      await confirmVoice(items);
      setReviewOpen(false);
      navigate('/fridge');
    } catch (err) {
      const detail: unknown = axios.isAxiosError(err) ? err.response?.data?.detail : undefined;
      setConfirmError(typeof detail === 'string' ? detail : 'Не удалось подтвердить добавление. Проверьте холодильник перед повторной попыткой.');
    } finally { confirmPending.current = false; setConfirming(false); }
  };

  return <section className="voice-recorder" aria-labelledby="voice-recorder-title">
    <div className="voice-recorder__heading"><div><p className="voice-recorder__eyebrow">ГОЛОСОВОЙ ВВОД</p><h2 id="voice-recorder-title">Расскажите о продуктах</h2><p>Нажмите на микрофон и говорите — текст появится ниже.</p></div><span className="voice-recorder__decoration" aria-hidden="true">✳</span></div>
    {supported ? <div className="voice-recorder__controls"><button type="button" className={`voice-recorder__microphone${state === 'listening' ? ' voice-recorder__microphone--active' : ''}`} aria-label={state === 'listening' ? 'Остановить запись' : 'Начать запись'} aria-pressed={state === 'listening'} disabled={state === 'starting' || state === 'stopping' || parseState === 'loading'} onClick={state === 'listening' ? stop : start}><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M9 22h6"/></svg></button><div className="voice-recorder__status" role="status">{state === 'starting' ? 'Подключаем микрофон…' : state === 'listening' ? 'Слушаем… Нажмите, чтобы остановить' : state === 'stopping' ? 'Завершаем распознавание…' : 'Нажмите, чтобы начать'}</div></div> : <p className="voice-recorder__unsupported" role="status">Распознавание речи в этом браузере недоступно. Можно ввести текст вручную.</p>}
      <label className="voice-recorder__label" htmlFor="voice-transcript">Распознанный текст</label>
      <textarea id="voice-transcript" className="voice-recorder__transcript" placeholder="Здесь появятся ваши слова" value={text} readOnly={state !== 'idle' || parseState === 'loading'} onChange={event => { textRef.current = event.target.value; setText(event.target.value); setParsed(null); setReviewed(null); setReviewOpen(false); setParseError(''); setParseState('idle'); }} rows={4} />
      {interim && <div className="voice-recorder__interim" role="status"><span>{state === 'idle' ? 'Неподтверждённый текст' : 'Распознаём'}</span><p>{interim}</p></div>}
      {error && <p className="voice-recorder__error" role="alert">{error}</p>}
      <div className="voice-recorder__footer"><span>Речь обрабатывает браузер; для распознавания может использоваться внешняя служба.</span><Button type="button" variant="ghost" size="sm" onClick={clear} disabled={state !== 'idle' || parseState === 'loading' || (!text && !interim && !error)}>Очистить</Button></div>
      {interim && state === 'idle' && <p className="voice-recorder__note">На сервер отправляется только текст в поле выше. Неподтверждённые слова можно добавить туда вручную.</p>}
      <div className="voice-recorder__submit"><Button type="button" loading={parseState === 'loading'} disabled={state !== 'idle' || !text.trim()} onClick={submit}>Распознать продукты</Button></div>
      {parseError && <p className="voice-recorder__error" role="alert">{parseError}</p>}
      {parseState === 'ready' && parsed && <section className="voice-recorder__results" aria-labelledby="voice-results-title"><h3 id="voice-results-title">Результат разбора</h3>{(reviewed ?? parsed.items).length ? <><ul>{(reviewed ?? parsed.items).map((item, index) => <li key={`${item.product_id}-${index}`}><strong>{item.name}</strong><span>{new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(item.grams)} {productUnit(item.unit)}</span></li>)}</ul><p>Проверьте названия и количество: сервер может определить их приблизительно.</p><Button type="button" variant="secondary" size="sm" onClick={() => setReviewOpen(true)}>Проверить продукты</Button></> : <p>Подходящие продукты не найдены. Попробуйте изменить текст.</p>}</section>}
      {reviewOpen && parsed && <VoiceVerificationModal items={reviewed ?? parsed.items} isSubmitting={confirming} submitError={confirmError} onClose={() => { setReviewOpen(false); setConfirmError(''); }} onConfirm={confirm} />}
  </section>;
}
