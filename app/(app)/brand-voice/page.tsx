'use client';

import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { StatusLive } from '@/components/status-live';

type BrandVoiceProfile = {
  name: string;
  summary: string;
  attributes: string[];
  bannedPhrases: string[];
  proofPoints: string[];
  website: string | null;
  defaultSignature: string | null;
};

function listToText(list: string[]): string {
  return list.join('\n');
}

function textToList(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*•]\s*/, '').trim())
    .filter(Boolean);
}

export default function BrandVoicePage() {
  const [profile, setProfile] = useState<BrandVoiceProfile | null>(null);
  const [defaults, setDefaults] = useState<BrandVoiceProfile | null>(null);

  const [name, setName] = useState('');
  const [summary, setSummary] = useState('');
  const [attributesText, setAttributesText] = useState('');
  const [bannedText, setBannedText] = useState('');
  const [proofText, setProofText] = useState('');
  const [website, setWebsite] = useState('');
  const [signature, setSignature] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [resetOpen, setResetOpen] = useState(false);

  function applyProfile(p: BrandVoiceProfile) {
    setProfile(p);
    setName(p.name);
    setSummary(p.summary);
    setAttributesText(listToText(p.attributes));
    setBannedText(listToText(p.bannedPhrases));
    setProofText(listToText(p.proofPoints));
    setWebsite(p.website ?? '');
    setSignature(p.defaultSignature ?? '');
  }

  async function load() {
    setLoading(true);
    setError(null);
    const res = await fetch('/api/brand-voice');
    setLoading(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Failed to load brand voice');
      return;
    }
    const data = await res.json();
    applyProfile(data.profile);
    setDefaults(data.defaults);
  }

  useEffect(() => {
    load();
  }, []);

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus('Saving brand voice…');
    setSaving(true);

    const res = await fetch('/api/brand-voice', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name,
        summary,
        attributes: textToList(attributesText),
        bannedPhrases: textToList(bannedText),
        proofPoints: textToList(proofText),
        website: website.trim() || null,
        defaultSignature: signature.trim() || null,
      }),
    });

    setSaving(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Failed to save brand voice');
      setStatus('Failed to save brand voice');
      return;
    }

    const data = await res.json();
    applyProfile(data.profile);
    setStatus('Brand voice saved.');
  }

  async function onResetConfirm() {
    if (!defaults) return;
    setError(null);
    setStatus('Resetting brand voice to Palisson defaults…');
    setSaving(true);

    const res = await fetch('/api/brand-voice', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ...defaults,
        website: defaults.website ?? '',
        defaultSignature: defaults.defaultSignature ?? '',
      }),
    });

    setSaving(false);
    setResetOpen(false);

    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Failed to reset brand voice');
      setStatus('Failed to reset brand voice');
      return;
    }

    const data = await res.json();
    applyProfile(data.profile);
    setStatus('Brand voice reset to defaults.');
  }

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <span className="sr-only" role="status">
          Loading brand voice…
        </span>
        <div className="space-y-2">
          <div className="pal-skeleton h-3 w-24" />
          <div className="pal-skeleton h-8 w-56" />
        </div>
        <div className="pal-card p-6 space-y-4">
          <div className="pal-skeleton h-4 w-40" />
          <div className="pal-skeleton h-24 w-full" />
          <div className="pal-skeleton h-4 w-40" />
          <div className="pal-skeleton h-24 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <StatusLive message={status} />

      <header className="pal-enter flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="pal-eyebrow">Studio identity</p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--pal-ink)] mt-1">
            Brand voice
          </h1>
          <p className="pal-muted mt-1 text-sm sm:text-base">
            Structured positioning, tone, banned phrases, and proof points used by every agent.
          </p>
        </div>

        <Dialog.Root open={resetOpen} onOpenChange={(v) => !saving && setResetOpen(v)}>
          <Dialog.Trigger asChild>
            <button type="button" className="pal-btn-secondary pal-focus w-full sm:w-auto">
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Reset to Palisson defaults
            </button>
          </Dialog.Trigger>

          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />
            <Dialog.Content
              aria-describedby="reset-brand-description"
              className="pal-glass-strong pal-card fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 p-5 sm:p-6 space-y-4 border border-[var(--pal-border)]"
            >
              <Dialog.Title className="text-lg font-semibold text-[var(--pal-ink)]">
                Reset brand voice?
              </Dialog.Title>
              <Dialog.Description id="reset-brand-description" className="text-sm pal-muted">
                This replaces your current summary, tone attributes, banned phrases, and proof
                points with the built-in Palisson Tech &amp; Media defaults.
              </Dialog.Description>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                <Dialog.Close asChild>
                  <button
                    type="button"
                    disabled={saving}
                    autoFocus
                    className="pal-btn-secondary pal-focus w-full sm:w-auto"
                  >
                    Cancel
                  </button>
                </Dialog.Close>
                <button
                  type="button"
                  onClick={onResetConfirm}
                  disabled={saving}
                  className="pal-btn-primary pal-focus w-full sm:w-auto"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      Resetting…
                    </>
                  ) : (
                    'Reset to defaults'
                  )}
                </button>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </header>

      {error && (
        <p
          role="alert"
          className="text-sm text-[var(--pal-danger-text)] bg-[var(--pal-danger-bg)] border border-red-200 rounded-lg px-3 py-2"
        >
          {error}
        </p>
      )}

      <form onSubmit={onSave} aria-busy={saving} className="space-y-6">
        <section className="pal-card pal-enter p-5 sm:p-6 space-y-4">
          <h2 className="text-lg font-semibold text-[var(--pal-ink)]">
            Positioning &amp; summary
          </h2>

          <div>
            <label htmlFor="brand-name" className="block text-sm font-medium text-[var(--pal-ink)] mb-1.5">
              Studio name
            </label>
            <input
              id="brand-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              className="pal-input"
            />
          </div>

          <div>
            <label htmlFor="brand-summary" className="block text-sm font-medium text-[var(--pal-ink)] mb-1.5">
              Voice summary / positioning
            </label>
            <textarea
              id="brand-summary"
              rows={4}
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              maxLength={4000}
              className="pal-input"
            />
            <p className="text-xs pal-muted mt-1">
              Injected into Brief, Recommend, Outreach, and Research prompts as the studio&rsquo;s
              core identity.
            </p>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="pal-card pal-enter p-5 sm:p-6 space-y-3" style={{ animationDelay: '40ms' }}>
            <div>
              <h2 className="text-lg font-semibold text-[var(--pal-ink)]">Tone attributes</h2>
              <p className="text-sm pal-muted mt-1">One trait per line.</p>
            </div>
            <label htmlFor="brand-attributes" className="sr-only">
              Tone attributes
            </label>
            <textarea
              id="brand-attributes"
              rows={6}
              value={attributesText}
              onChange={(e) => setAttributesText(e.target.value)}
              placeholder={'Plainspoken and direct\nOutcome-focused\nNo hype'}
              className="pal-input"
            />
          </section>

          <section className="pal-card pal-enter p-5 sm:p-6 space-y-3" style={{ animationDelay: '80ms' }}>
            <div>
              <h2 className="text-lg font-semibold text-[var(--pal-ink)]">Banned phrases</h2>
              <p className="text-sm pal-muted mt-1">
                Words and phrases agents must avoid. One per line.
              </p>
            </div>
            <label htmlFor="brand-banned" className="sr-only">
              Banned phrases
            </label>
            <textarea
              id="brand-banned"
              rows={6}
              value={bannedText}
              onChange={(e) => setBannedText(e.target.value)}
              placeholder={'revolutionary\ngame-changing\nworld-class'}
              className="pal-input"
            />
          </section>
        </div>

        <section className="pal-card pal-enter p-5 sm:p-6 space-y-3" style={{ animationDelay: '120ms' }}>
          <div>
            <h2 className="text-lg font-semibold text-[var(--pal-ink)]">
              Proof points &amp; differentiators
            </h2>
            <p className="text-sm pal-muted mt-1">
              Facts agents may use to ground claims. One per line.
            </p>
          </div>
          <label htmlFor="brand-proof" className="sr-only">
            Proof points
          </label>
          <textarea
            id="brand-proof"
            rows={5}
            value={proofText}
            onChange={(e) => setProofText(e.target.value)}
            className="pal-input"
          />
        </section>

        <section className="pal-card pal-enter p-5 sm:p-6 space-y-4" style={{ animationDelay: '160ms' }}>
          <h2 className="text-lg font-semibold text-[var(--pal-ink)]">
            Website &amp; default signature
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="brand-website" className="block text-sm font-medium text-[var(--pal-ink)] mb-1.5">
                Website (optional)
              </label>
              <input
                id="brand-website"
                type="url"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://palisson.example"
                className="pal-input"
              />
            </div>

            <div>
              <label htmlFor="brand-signature" className="block text-sm font-medium text-[var(--pal-ink)] mb-1.5">
                Custom email signature (optional)
              </label>
              <input
                id="brand-signature"
                type="text"
                value={signature}
                onChange={(e) => setSignature(e.target.value)}
                placeholder="Leave blank for the default Palisson signature"
                className="pal-input"
              />
            </div>
          </div>
        </section>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button
            type="button"
            onClick={load}
            disabled={saving}
            className="pal-btn-secondary pal-focus w-full sm:w-auto"
          >
            Revert unsaved changes
          </button>
          <button
            type="submit"
            disabled={saving}
            className="pal-btn-primary pal-focus w-full sm:w-auto"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Saving…
              </>
            ) : (
              <>
                <Save className="w-4 h-4" aria-hidden="true" />
                Save brand voice
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}