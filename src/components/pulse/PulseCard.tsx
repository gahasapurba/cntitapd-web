import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, Lock, Send } from 'lucide-react';
import { fetchPulseSurveys, submitPulse, RpcError, type PulseSurvey } from '../../lib/supabase';
import { formatDeadlineWib } from '../../utils/dateUtils';
import { Button, Card, Container, Eyebrow, Notice, cn, fieldClass } from '../../ui';
import { answeredSurveys, isSurveyOpen, markAnswered } from './enps';

interface Department { id: string; name: string }

/** The currently open pulse survey (eNPS), answered anonymously. Renders nothing when none is open. */
export default function PulseCard({ departments = [] }: { departments?: Department[] }) {
  const { data } = useQuery({ queryKey: ['pulse-surveys'], queryFn: fetchPulseSurveys, staleTime: 60_000, retry: 1 });
  const survey = (data || []).find((s) => isSurveyOpen(s));
  if (!survey) return null;
  return <Container><PulseForm key={survey.id} survey={survey} departments={departments} /></Container>;
}

function PulseForm({ survey, departments }: { survey: PulseSurvey; departments: Department[] }) {
  const [score, setScore] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(() => answeredSurveys().includes(survey.id));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (score === null) { setError('Pilih skor 0–10 terlebih dahulu.'); return; }
    setBusy(true);
    setError('');
    try {
      await submitPulse(survey.id, score, comment.trim(), departmentId || null);
      markAnswered(survey.id);
      setDone(true);
    } catch (err) {
      if (err instanceof RpcError && err.code === 'ALREADY_RESPONDED') { markAnswered(survey.id); setDone(true); return; }
      setError((err as Error)?.message || 'Jawaban gagal dikirim. Periksa koneksi lalu coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card as="section" padding="lg" aria-labelledby="pulse-title" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Eyebrow className="inline-flex items-center gap-1.5"><Activity size={14} aria-hidden="true" /> Pulse survey · anonim</Eyebrow>
          <h2 id="pulse-title" className="m-0 mt-1 text-[1.3rem] font-extrabold text-ink">{survey.title}</h2>
          {survey.closesAt && <p className="m-0 mt-1 text-[0.86rem] text-muted">Dibuka sampai {formatDeadlineWib(survey.closesAt)}</p>}
        </div>
      </div>

      {done ? (
        <Notice tone="success" title="Terima kasih, jawaban Anda sudah tercatat">
          Hasil survei dibahas oleh Culture Network Team untuk program budaya berikutnya.
        </Notice>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-5">
          <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
            <legend className="mb-3 p-0 text-[1rem] font-bold leading-snug text-ink">{survey.question}</legend>
            <div role="radiogroup" aria-label="Skor 0 sampai 10" className="grid grid-cols-6 gap-1.5 sm:grid-cols-11">
              {Array.from({ length: 11 }, (_, n) => (
                <label key={n} className={cn('relative grid min-h-11 cursor-pointer place-items-center rounded-xl border text-[0.98rem] font-extrabold tabular-nums transition-colors',
                  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy',
                  score === n ? 'border-navy bg-navy text-white' : 'border-line bg-surface text-ink hover:border-line-strong')}>
                  <input type="radio" name="pulse-score" value={n} checked={score === n} onChange={() => { setScore(n); setError(''); }} className="sr-only" />
                  {n}
                </label>
              ))}
            </div>
            <div className="flex justify-between gap-3 text-[0.8rem] font-semibold text-muted" aria-hidden="true">
              <span>0 · Sangat tidak mungkin</span><span>10 · Sangat mungkin</span>
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,240px)]">
            <div>
              <label htmlFor="pulse-comment" className="mb-1.5 block text-[0.86rem] font-bold text-ink">{survey.commentPrompt || 'Komentar'} <span className="font-semibold text-muted">(opsional)</span></label>
              <textarea id="pulse-comment" rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} className={fieldClass(false, 'min-h-24 py-3')} />
            </div>
            <div>
              <label htmlFor="pulse-department" className="mb-1.5 block text-[0.86rem] font-bold text-ink">Departemen <span className="font-semibold text-muted">(opsional)</span></label>
              <select id="pulse-department" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className={fieldClass(false)}>
                <option value="">Tidak disebutkan</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
          </div>

          <p className="m-0 inline-flex items-start gap-2 text-[0.84rem] text-muted">
            <Lock size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
            <span>
              Tanpa nama, email, atau alamat IP. Hasil per departemen hanya ditampilkan bila ada minimal 5 jawaban.{' '}
              <a href="/#privasi" target="_blank" rel="noopener noreferrer" className="font-semibold text-navy-ink underline underline-offset-2">Pemberitahuan Privasi</a>
            </span>
          </p>
          {error && <p id="pulse-error" role="alert" className="m-0 text-[0.9rem] font-semibold text-loyal-ink">{error}</p>}
          <div>
            <Button type="submit" variant="gold" loading={busy} icon={<Send size={16} aria-hidden="true" />}>Kirim jawaban</Button>
          </div>
        </form>
      )}
    </Card>
  );
}
