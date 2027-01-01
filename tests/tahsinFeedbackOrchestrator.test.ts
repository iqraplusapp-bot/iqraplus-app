// Comprehensive validation suite for src/lib/tahsinFeedbackOrchestrator.ts
// Covers: correct recitation, incorrect recitation, uncertain/provisional findings,
// repeated errors (deduplication), silence, mic interruptions, Gemini API failures
// (fallback to OpenRouter text only, no fabricated voice), session cancellation,
// policy modes (silent/guided/interactive), and non-overlapping tutor requests.
import assert from 'node:assert/strict';
import type { EngineResult } from '../src/lib/tajweedEngine';
import {
  TahsinFeedbackOrchestrator,
  type NormalizedAssessmentEvent,
  type TutorAudioPlayer,
} from '../src/lib/tahsinFeedbackOrchestrator';

function makeEmptyEngineResult(): EngineResult {
  return {
    path: [],
    path_word: [],
    spans: [],
    sites: [],
    words: [],
    madd: { short_vowel_median_frames: null, items: [] },
    qalqalah: [],
    gemination: [],
    must_flag: { strict: [], balanced: [], sensitive: [], very_sensitive: [] },
    activeSiteFlags: [],
    activeMaddFlags: [],
    activeQalqalahFlags: [],
    activeGeminationFlags: [],
    activeWordFlags: [],
    activeStatuses: {},
  };
}

function makeFakeAudioPlayer(): TutorAudioPlayer & { plays: number; stops: number } {
  return {
    plays: 0,
    stops: 0,
    async play() {
      this.plays += 1;
    },
    stop() {
      this.stops += 1;
    },
  };
}

function makeEvent(overrides: Partial<NormalizedAssessmentEvent> = {}): NormalizedAssessmentEvent {
  return {
    id: overrides.id ?? 'ev_1',
    dedupeKey: overrides.dedupeKey ?? '',
    sessionId: overrides.sessionId ?? 'sess_1',
    timestampMs: overrides.timestampMs ?? 1000,
    surahNumber: overrides.surahNumber ?? 1,
    ayahNumber: overrides.ayahNumber ?? 2,
    wordIndex: overrides.wordIndex ?? 1,
    wordLabel: overrides.wordLabel ?? 'الْحَمْدُ',
    rule: overrides.rule ?? 'site',
    detailLabel: overrides.detailLabel ?? 'vowel_sub (fatha)',
    certainty: overrides.certainty ?? 'confirmed',
    isValidated: overrides.isValidated ?? true,
    priority: overrides.priority ?? 1,
    repeatCount: overrides.repeatCount ?? 1,
    exampleAudioUrls: overrides.exampleAudioUrls ?? ['https://cdn.islamic.network/quran/audio/128/ar.alafasy/2.mp3'],
    source: 'tajweedformer',
  };
}

async function flushMicrotasks(): Promise<void> {
  await new Promise((r) => setTimeout(r, 10));
}

async function run() {
  let passed = 0;
  const test = async (name: string, fn: () => Promise<void> | void) => {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  };

  // 1. Correct recitation
  await test('Correct recitation emits confirmed clean event with zero error highlights', async () => {
    const calls: string[] = [];
    const orch = new TahsinFeedbackOrchestrator({
      mode: 'silent',
      surahNumber: 1,
      ayahNumber: 1,
      getExampleAudioUrls: () => ['https://cdn.islamic.network/quran/audio/128/ar.alafasy/1.mp3'],
      fetchImpl: (async (url) => {
        calls.push(String(url));
        return new Response('{}', { status: 200 });
      }) as typeof fetch,
    });
    orch.startSession(1, 1, 'Al-Fatihah');
    const accepted = orch.ingestEngineResult({
      result: makeEmptyEngineResult(),
      surahNumber: 1,
      ayahNumber: 1,
    });
    assert.equal(accepted.length, 1);
    assert.equal(accepted[0].rule, 'clean');
    assert.equal(accepted[0].certainty, 'confirmed');
    assert.equal(Object.keys(orch.getSnapshot().visualHighlights).length, 0);
    assert.equal(calls.length, 0);
  });

  // 2. Incorrect recitation (priority + immediate Mushaf highlight + voice during pause)
  await test('Incorrect recitation highlights Mushaf immediately and triggers voice only in natural pause', async () => {
    const player = makeFakeAudioPlayer();
    let capturedBody: Record<string, unknown> | null = null;
    const orch = new TahsinFeedbackOrchestrator({
      mode: 'guided',
      language: 'en',
      surahNumber: 1,
      ayahNumber: 2,
      audioPlayer: player,
      getExampleAudioUrls: () => ['https://cdn.islamic.network/quran/audio/128/ar.alafasy/2.mp3'],
      fetchImpl: (async (_url, init) => {
        capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            displayText: 'Check the vowel on word 2.',
            spokenScript: 'Let us soften the vowel on word two.',
            repeatPrompt: 'Please repeat and wait for the next check.',
            audioBase64: 'UklGRg==',
            audioMimeType: 'audio/wav',
            provider: 'gemini-voice',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch,
    });

    orch.startSession(1, 2, 'Al-Fatihah');
    const badResult = makeEmptyEngineResult();
    badResult.activeMaddFlags.push({
      unitIndex: 4,
      word: 2,
      maddClass: 'fixed2',
      expected: [2],
      heardCount: 1,
      ratio: 0.5,
      isValidated: true,
    });
    badResult.activeSiteFlags.push({
      siteIndex: 1,
      word: 0,
      siteClass: 'vowel_sub',
      window: [0, 1],
      alternative: [1],
      label: 'fatha',
      fused: 3.1,
      isValidated: true,
    });

    orch.ingestEngineResult({ result: badResult, surahNumber: 1, ayahNumber: 2 });
    // Immediate highlight before pause
    const snapBeforePause = orch.getSnapshot();
    assert.equal(snapBeforePause.visualHighlights['1:2:0']?.status, 'review');
    assert.equal(snapBeforePause.visualHighlights['1:2:2']?.status, 'review');
    assert.equal(capturedBody, null, 'Must NOT call tutor while reciting');

    // Now natural pause occurs
    orch.setNaturalPause(true);
    await flushMicrotasks();

    assert.ok(capturedBody, 'Tutor should be called in natural pause');
    const sentEvents = (capturedBody as { events: { rule: string }[] }).events;
    assert.equal(sentEvents[0].rule, 'site', 'Higher-priority site event must come before madd');
    assert.equal(player.plays, 1);
    assert.equal(orch.getSnapshot().activeTutorResponse?.provider, 'gemini-voice');
    assert.ok(orch.getSnapshot().awaitingRepeatForKey);
  });

  // 3. Uncertain / provisional findings never interrupt or trigger voice
  await test('Uncertain and provisional findings show visual note only and never trigger voice', async () => {
    const player = makeFakeAudioPlayer();
    let fetchCalls = 0;
    const orch = new TahsinFeedbackOrchestrator({
      mode: 'guided',
      surahNumber: 2,
      ayahNumber: 255,
      audioPlayer: player,
      getExampleAudioUrls: () => [],
      fetchImpl: (async () => {
        fetchCalls += 1;
        return new Response('{}', { status: 200 });
      }) as typeof fetch,
    });

    orch.startSession(2, 255, 'Al-Baqarah');
    orch.ingestEvents([
      makeEvent({
        id: 'u1',
        surahNumber: 2,
        ayahNumber: 255,
        wordIndex: 3,
        rule: 'qalqalah',
        detailLabel: 'qalqalah',
        certainty: 'confirmed',
        isValidated: false, // Must be downgraded to uncertain!
      }),
      makeEvent({
        id: 'p1',
        surahNumber: 2,
        ayahNumber: 255,
        wordIndex: 4,
        rule: 'site',
        detailLabel: 'cons_sub',
        certainty: 'provisional',
        isValidated: false,
      }),
    ]);
    orch.setNaturalPause(true);
    await flushMicrotasks();

    const snap = orch.getSnapshot();
    assert.equal(snap.visualHighlights['2:255:3']?.status, 'uncertain');
    assert.equal(snap.visualHighlights['2:255:4']?.status, 'uncertain');
    assert.equal(snap.queueSize, 0);
    assert.equal(fetchCalls, 0);
    assert.equal(player.plays, 0);
  });

  // 4. Repeated errors deduplicate within cooldown
  await test('Repeated identical findings deduplicate and increment repeatCount', async () => {
    let clock = 1000;
    const orch = new TahsinFeedbackOrchestrator({
      mode: 'silent',
      surahNumber: 1,
      ayahNumber: 2,
      dedupeCooldownMs: 8000,
      now: () => clock,
      getExampleAudioUrls: () => [],
    });
    orch.startSession(1, 2);
    orch.ingestEvents([makeEvent({ id: 'r1' })]);
    clock = 2500;
    const second = orch.ingestEvents([makeEvent({ id: 'r2' })]);
    assert.equal(second.length, 0, 'Duplicate inside cooldown must be suppressed');
    const snap = orch.getSnapshot();
    assert.equal(snap.events.length, 1);
    assert.equal(snap.events[0].repeatCount, 2);
    assert.equal(snap.visualHighlights['1:2:1']?.repeatCount, 2);
  });

  // 5. Silence produces zero fabricated errors or voice calls
  await test('Silence (empty event stream) triggers no errors and no fabricated corrections', async () => {
    let fetchCalls = 0;
    const orch = new TahsinFeedbackOrchestrator({
      mode: 'guided',
      surahNumber: 1,
      ayahNumber: 3,
      getExampleAudioUrls: () => [],
      fetchImpl: (async () => {
        fetchCalls += 1;
        return new Response('{}', { status: 200 });
      }) as typeof fetch,
    });
    orch.startSession(1, 3);
    orch.ingestEvents([]);
    orch.setNaturalPause(true);
    await flushMicrotasks();

    assert.equal(orch.getSnapshot().events.length, 0);
    assert.equal(Object.keys(orch.getSnapshot().visualHighlights).length, 0);
    assert.equal(fetchCalls, 0);
  });

  // 6. Microphone interruption stops audio and preserves Mushaf highlights
  await test('Microphone interruption stops active tutor/audio and keeps highlights intact', async () => {
    const player = makeFakeAudioPlayer();
    const orch = new TahsinFeedbackOrchestrator({
      mode: 'guided',
      surahNumber: 1,
      ayahNumber: 2,
      audioPlayer: player,
      getExampleAudioUrls: () => [],
      fetchImpl: (async (_url, init) => {
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(resolve, 200);
          init?.signal?.addEventListener('abort', () => {
            clearTimeout(timer);
            reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
          });
        });
        return new Response('{}', { status: 200 });
      }) as typeof fetch,
    });
    orch.startSession(1, 2);
    orch.ingestEvents([makeEvent({ id: 'm1' })]);
    orch.setNaturalPause(true);
    orch.handleMicInterruption('Microphone disconnected');
    await flushMicrotasks();

    const snap = orch.getSnapshot();
    assert.equal(snap.status, 'paused');
    assert.equal(snap.visualHighlights['1:2:1']?.status, 'review');
    assert.ok(player.stops >= 1);
    assert.equal(snap.tutorInFlight, false);
  });

  // 7. Gemini failure falls back to existing OpenRouter text endpoint without fabricating audio
  await test('Gemini failure falls back to OpenRouter text-only without fabricating voice audio', async () => {
    const player = makeFakeAudioPlayer();
    const urls: string[] = [];
    const orch = new TahsinFeedbackOrchestrator({
      mode: 'guided',
      language: 'id',
      surahNumber: 1,
      ayahNumber: 2,
      audioPlayer: player,
      getExampleAudioUrls: () => ['https://cdn.islamic.network/quran/audio/128/ar.alafasy/2.mp3'],
      fetchImpl: (async (url) => {
        const u = String(url);
        urls.push(u);
        if (u.includes('/api/ai/tutor-voice')) {
          return new Response(JSON.stringify({ error: 'Gemini unavailable' }), { status: 503 });
        }
        return new Response(
          JSON.stringify({ explanation: 'Periksa kembali harakat pada kata ke-2.', provider: 'openrouter/free' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch,
    });
    orch.startSession(1, 2, 'Al-Fatihah');
    orch.ingestEvents([makeEvent({ id: 'f1' })]);
    orch.setNaturalPause(true);
    await flushMicrotasks();

    const snap = orch.getSnapshot();
    assert.deepEqual(urls, ['/api/ai/tutor-voice', '/api/ai/tutor']);
    assert.equal(snap.fallbackUsed, true);
    assert.equal(snap.activeTutorResponse?.provider, 'openrouter-fallback');
    assert.equal(snap.activeTutorResponse?.audioBase64, undefined, 'Must never fabricate voice');
    assert.equal(snap.activeTutorResponse?.spokenAllowed, false);
    assert.equal(player.plays, 0);
    assert.equal(snap.visualHighlights['1:2:1']?.status, 'review', 'Mushaf highlight stays intact');
  });

  // 8. Session cancellation aborts in-flight requests and ignores late responses
  await test('Session cancellation aborts in-flight calls and prevents stale state updates', async () => {
    const orch = new TahsinFeedbackOrchestrator({
      mode: 'guided',
      surahNumber: 1,
      ayahNumber: 4,
      getExampleAudioUrls: () => [],
      fetchImpl: (async (_url, init) => {
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(resolve, 60);
          init?.signal?.addEventListener('abort', () => {
            clearTimeout(timer);
            reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
          });
        });
        return new Response(JSON.stringify({ displayText: 'Should not land' }), { status: 200 });
      }) as typeof fetch,
    });
    orch.startSession(1, 4);
    orch.ingestEvents([makeEvent({ id: 'c1', surahNumber: 1, ayahNumber: 4 })]);
    orch.setNaturalPause(true);
    orch.cancel();
    await new Promise((r) => setTimeout(r, 90));

    const snap = orch.getSnapshot();
    assert.equal(snap.status, 'cancelled');
    assert.equal(snap.activeTutorResponse, null);
    assert.equal(snap.queueSize, 0);
    assert.equal(snap.tutorInFlight, false);
  });

  // 9. Interactive mode answers learner question using confirmed assessment event
  await test('Interactive mode answers learner question while keeping non-overlapping mutex', async () => {
    const orch = new TahsinFeedbackOrchestrator({
      mode: 'interactive',
      language: 'en',
      surahNumber: 1,
      ayahNumber: 2,
      getExampleAudioUrls: () => ['https://cdn.islamic.network/quran/audio/128/ar.alafasy/2.mp3'],
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            displayText: 'Keep the vowel brief and clear.',
            spokenScript: 'Keep it brief and clear.',
            repeatPrompt: 'Try again when ready.',
            provider: 'gemini-helium',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )) as typeof fetch,
    });
    orch.startSession(1, 2, 'Al-Fatihah');
    orch.ingestEvents([makeEvent({ id: 'i1' })]);
    orch.setNaturalPause(true);
    const ans = await orch.askLearnerQuestion('Why was word 2 flagged?');
    assert.ok(ans);
    assert.equal(ans?.provider, 'gemini-helium');
    assert.equal(ans?.isFallback, false);
  });

  // 10. Nabr Live Pro assessment feeds AI Coach Gemini cleanly with source='nabr'
  await test('Nabr Live mistakes and skips map cleanly to Gemini Coach with source=nabr', async () => {
    const { buildAssessmentEventsFromNabrState } = await import('../src/lib/tahsinFeedbackOrchestrator.ts');
    const capturedBodies: Array<Record<string, unknown>> = [];
    const orch = new TahsinFeedbackOrchestrator({
      mode: 'interactive',
      language: 'id',
      surahNumber: 1,
      ayahNumber: 2,
      getExampleAudioUrls: () => ['https://cdn.islamic.network/quran/audio/128/ar.alafasy/2.mp3'],
      fetchImpl: (async (_url, init) => {
        capturedBodies.push(JSON.parse(String(init?.body ?? '{}')));
        return new Response(
          JSON.stringify({
            displayText: 'Perhatikan mad pada kata tersebut sesuai catatan Nabr Live.',
            spokenScript: 'Coba panjangkan sedikit lebih tenang.',
            repeatPrompt: 'Ulangi sekali lagi ya.',
            provider: 'gemini-helium',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch,
    });

    const nabrSample = {
      sessionId: 7,
      surahNumber: 1,
      startAyah: 2,
      confirmedKeys: new Set(['1:2:1']),
      pendingKeys: new Set<string>(),
      skippedKeys: new Set(['1:2:3']),
      incorrectKeys: new Set(['1:2:2']),
      mistakesByKey: new Map(),
      mistakes: [
        {
          kind: 'tajweed' as const,
          key: '1:2:2',
          chapter: 1,
          verse: 2,
          word: 2,
          errorCode: 'madd_short',
          message: 'Mad kurang panjang',
        },
      ],
      activeKey: '1:2:2',
      position: { chapter: 1, verse: 2, word: 2 },
      lastExitCode: null,
      surahFinished: false,
      searching: false,
      resultCount: 2,
      updatedAt: Date.now(),
    };

    const mapped = buildAssessmentEventsFromNabrState({
      state: nabrSample,
      sessionId: 's_test',
      resolveWordLabel: () => 'لِلَّهِ',
      getExampleAudioUrls: () => [],
    });
    assert.equal(mapped.length, 2);
    assert.equal(mapped[0].source, 'nabr');
    assert.equal(mapped[0].rule, 'madd');
    assert.equal(mapped[0].wordIndex, 1);
    assert.equal(mapped[0].wordLabel, 'لِلَّهِ');
    assert.equal(mapped[1].siteClass, 'skipped');

    orch.startSession(1, 2, 'Al-Fatihah');
    orch.ingestNabrState({ state: nabrSample, surahName: 'Al-Fatihah', resolveWordLabel: () => 'لِلَّهِ' });
    orch.setNaturalPause(true);
    await flushMicrotasks();

    assert.equal(capturedBodies.length, 1);
    assert.equal(capturedBodies[0].source, 'nabr');
    const snap = orch.getSnapshot();
    assert.equal(snap.activeTutorResponse?.provider, 'gemini-helium');
    assert.ok(snap.activeTutorResponse?.text.includes('Nabr Live'));

    // Empty clean mid-stream state produces zero fabricated events
    const emptyEvents = buildAssessmentEventsFromNabrState({
      state: { ...nabrSample, mistakes: [], skippedKeys: new Set(), incorrectKeys: new Set() },
      sessionId: 's_test',
      getExampleAudioUrls: () => [],
    });
    assert.equal(emptyEvents.length, 0);

    // Manually ending a clean take with confirmed words emits a confirmed 'clean' event for Gemini Ustadz review
    const endedCleanEvents = buildAssessmentEventsFromNabrState({
      state: { ...nabrSample, mistakes: [], skippedKeys: new Set(), incorrectKeys: new Set() },
      sessionId: 's_test',
      getExampleAudioUrls: () => [],
      sessionEnded: true,
    });
    assert.equal(endedCleanEvents.length, 1);
    assert.equal(endedCleanEvents[0].source, 'nabr');
    assert.equal(endedCleanEvents[0].rule, 'clean');
    assert.equal(endedCleanEvents[0].certainty, 'confirmed');
  });

  // 11. Tilawa Offline mistakes map cleanly to Gemini Coach with source='tilawa'
  await test('Tilawa Offline skips provisionalDue, maps confirmed mistakes, and emits clean on session end', async () => {
    const { buildAssessmentEventsFromTilawaState } = await import('../src/lib/tahsinFeedbackOrchestrator.ts');
    const typeCheckState = (s: import('../src/lib/tilawaClient').TilawaWordHighlightState) => s;
    const baseState = typeCheckState({
      sessionId: 3,
      mode: 'memorization',
      surahNumber: 1,
      startAyah: 1,
      confirmedKeys: new Set(['1:1:1', '1:1:2']),
      pendingKeys: new Set<string>(),
      skippedKeys: new Set(['1:1:4']),
      incorrectKeys: new Set(['1:1:3']),
      ayahsRecited: new Set(['1:1']),
      mistakesByKey: new Map(),
      supportedClasses: [],
      mistakes: [
        {
          id: 'm_due',
          key: '1:1:4',
          surah: 1,
          ayah: 1,
          word: 4,
          errorClass: 'omitted_word',
          confidence: 0.72,
          isOmission: true,
          message: 'Kata terlewat',
          provisionalDue: true,
        },
        {
          id: 'm_conf',
          key: '1:1:3',
          surah: 1,
          ayah: 1,
          word: 3,
          errorClass: 'madd_natural',
          confidence: 0.94,
          isOmission: false,
          message: 'Mad terlalu pendek (1 harakat)',
          provisionalDue: false,
        },
      ],
      activeKey: '1:1:4',
      position: { surah: 1, ayah: 1, word: 4 },
      trackerState: 'locked',
      away: null,
      modelVersion: 'tilawa-v6-lite-int8@2',
      updatedAt: Date.now(),
    });

    const events = buildAssessmentEventsFromTilawaState({
      state: baseState,
      sessionId: 'tl_test',
      resolveWordLabel: () => 'ٱلرَّحْمَٰنِ',
      getExampleAudioUrls: () => [],
    });
    assert.equal(events.length, 1, 'provisionalDue mistake must be skipped; only confirmed sent to Gemini');
    assert.equal(events[0].source, 'tilawa');
    assert.equal(events[0].rule, 'madd');
    assert.equal(events[0].wordIndex, 2);
    assert.equal(events[0].wordLabel, 'ٱلرَّحْمَٰنِ');

    const cleanMid = buildAssessmentEventsFromTilawaState({
      state: { ...baseState, mistakes: [], skippedKeys: new Set(), incorrectKeys: new Set() },
      sessionId: 'tl_test',
      getExampleAudioUrls: () => [],
    });
    assert.equal(cleanMid.length, 0);

    const cleanEnd = buildAssessmentEventsFromTilawaState({
      state: { ...baseState, mistakes: [], skippedKeys: new Set(), incorrectKeys: new Set() },
      sessionId: 'tl_test',
      getExampleAudioUrls: () => [],
      sessionEnded: true,
    });
    assert.equal(cleanEnd.length, 1);
    assert.equal(cleanEnd[0].source, 'tilawa');
    assert.equal(cleanEnd[0].rule, 'clean');
    assert.equal(cleanEnd[0].certainty, 'confirmed');
  });

  console.log(`\n${passed} / ${passed} orchestrator tests passed.`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
