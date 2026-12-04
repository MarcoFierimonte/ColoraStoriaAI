import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import express from 'express';
import type { AuthTokenVerifier } from '../backend/src/modules/auth/index.ts';
import {
  DefaultFeedbackService,
  FeedbackError,
  InMemoryFeedbackStore,
  computeFeedbackSummary,
} from '../backend/src/modules/feedback/index.ts';
import {
  createAdminFeedbackRouter,
  createPublicFeedbackRouter,
} from '../backend/src/routes/feedbackRoutes.ts';
import {
  FEEDBACK_COMMENT_MAX_LENGTH,
  FEEDBACK_GENERAL_MAX_LENGTH,
} from '../shared/config/index.ts';
import type {
  AdminFeedbackListResponse,
  SubmitFeedbackResponse,
} from '../shared/types/index.ts';

test('DefaultFeedbackService validates payloads, strips PII/fedele extra fields, computes summary, and deletes cleanly', async () => {
  let seq = 0;
  let now = 1_700_000_000_000;
  const store = new InMemoryFeedbackStore();
  const service = new DefaultFeedbackService(
    store,
    () => {
      now += 1000;
      return now;
    },
    () => `fb-${++seq}`
  );

  // 1. post_generation with rating only + fedele context strips stray creative fields
  const r1 = await service.submitFeedback({
    source: 'post_generation',
    photoRating: 5,
    generationContext: {
      mode: 'fedele',
      themeId: 'pirati',
      ageGroup: '3-4',
    },
  });
  assert.equal(r1.id, 'fb-1');
  assert.equal(r1.photoRating, 5);
  assert.equal(r1.photoComment, null);
  assert.equal(r1.generalFeedback, null);
  assert.deepEqual(r1.generationContext, { mode: 'fedele' });

  // 2. post_generation with rating + photoComment + generalFeedback + creativa context
  const r2 = await service.submitFeedback({
    source: 'post_generation',
    photoRating: 3,
    photoComment: '  Bene i contorni  ',
    generalFeedback: '  Vorrei più temi marini  ',
    generationContext: {
      mode: 'creativa',
      themeId: 'draghi',
      ageGroup: '5-7',
    },
  });
  assert.equal(r2.photoRating, 3);
  assert.equal(r2.photoComment, 'Bene i contorni');
  assert.equal(r2.generalFeedback, 'Vorrei più temi marini');
  assert.deepEqual(r2.generationContext, {
    mode: 'creativa',
    themeId: 'draghi',
    ageGroup: '5-7',
  });

  // 3. post_generation with generalFeedback only (no rating, no photoComment)
  const r3 = await service.submitFeedback({
    source: 'post_generation',
    generalFeedback: 'Molto veloce!',
  });
  assert.equal(r3.photoRating, null);
  assert.equal(r3.generalFeedback, 'Molto veloce!');

  // 4. landing_generic ignores stray photo fields and requires generalFeedback
  const r4 = await service.submitFeedback({
    source: 'landing_generic',
    photoRating: 1,
    photoComment: 'ignored',
    generalFeedback: '  Bella landing page!  ',
    generationContext: { mode: 'creativa', themeId: 'spazio' },
  });
  assert.equal(r4.source, 'landing_generic');
  assert.equal(r4.photoRating, null);
  assert.equal(r4.photoComment, null);
  assert.equal(r4.generationContext, null);
  assert.equal(r4.generalFeedback, 'Bella landing page!');

  // Validation error cases
  await assert.rejects(
    () => service.submitFeedback({ source: 'post_generation' }),
    (err: unknown) => err instanceof FeedbackError && err.statusCode === 400
  );
  await assert.rejects(
    () => service.submitFeedback({ source: 'post_generation', photoRating: 6 }),
    (err: unknown) => err instanceof FeedbackError && err.statusCode === 400
  );
  await assert.rejects(
    () => service.submitFeedback({ source: 'post_generation', photoRating: 2.5 }),
    (err: unknown) => err instanceof FeedbackError && err.statusCode === 400
  );
  await assert.rejects(
    () =>
      service.submitFeedback({
        source: 'post_generation',
        photoComment: 'Commento senza voto',
      }),
    (err: unknown) => err instanceof FeedbackError && err.statusCode === 400
  );
  await assert.rejects(
    () =>
      service.submitFeedback({
        source: 'post_generation',
        photoRating: 4,
        photoComment: 'x'.repeat(FEEDBACK_COMMENT_MAX_LENGTH + 1),
      }),
    (err: unknown) => err instanceof FeedbackError && err.statusCode === 400
  );
  await assert.rejects(
    () =>
      service.submitFeedback({
        source: 'landing_generic',
        generalFeedback: '   ',
      }),
    (err: unknown) => err instanceof FeedbackError && err.statusCode === 400
  );
  await assert.rejects(
    () =>
      service.submitFeedback({
        source: 'landing_generic',
        generalFeedback: 'y'.repeat(FEEDBACK_GENERAL_MAX_LENGTH + 1),
      }),
    (err: unknown) => err instanceof FeedbackError && err.statusCode === 400
  );

  const list = await service.listFeedbackForAdmin();
  assert.equal(list.items.length, 4);
  assert.equal(list.items[0].id, 'fb-4'); // sorted desc by createdAtMs
  assert.deepEqual(list.summary, {
    totalCount: 4,
    postGenerationCount: 3,
    landingGenericCount: 1,
    ratedCount: 2,
    averageRating: 4,
    ratingDistribution: { 1: 0, 2: 0, 3: 1, 4: 0, 5: 1 },
    withPhotoCommentCount: 1,
    withGeneralFeedbackCount: 3,
  });

  // Standalone summary on empty array returns null averageRating
  const emptySummary = computeFeedbackSummary([]);
  assert.equal(emptySummary.averageRating, null);
  assert.equal(emptySummary.totalCount, 0);

  await service.deleteFeedback('fb-2');
  const afterDelete = await service.listFeedbackForAdmin();
  assert.equal(afterDelete.items.length, 3);

  await assert.rejects(
    () => service.deleteFeedback('fb-2'),
    (err: unknown) => err instanceof FeedbackError && err.statusCode === 404
  );
});

test('Public and Admin feedback HTTP routes allow anonymous POST, honor honeypot, and protect admin endpoints', async () => {
  const store = new InMemoryFeedbackStore();
  const service = new DefaultFeedbackService(store);
  let adminMode = false;

  const auth: AuthTokenVerifier = {
    verifyOptionalRequest: async () => ({
      authenticated: adminMode,
      isAdmin: adminMode,
      hasAdminClaim: adminMode,
    }),
  };

  const app = express();
  app.use(express.json());
  app.use('/api/feedback', createPublicFeedbackRouter({ feedback: service }));
  app.use(
    '/api/admin/feedback',
    createAdminFeedbackRouter({ feedback: service, auth })
  );

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const port = (server.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}`;

    // 1. Anonymous POST succeeds without auth or invite cookie
    const postRes = await fetch(`${base}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'post_generation',
        photoRating: 4,
        photoComment: 'Molto carino',
        generalFeedback: 'Semplice da usare',
        generationContext: { mode: 'creativa', themeId: 'unicorni', ageGroup: '3-4' },
      }),
    });
    assert.equal(postRes.status, 201);
    const created = (await postRes.json()) as SubmitFeedbackResponse;
    assert.equal(created.ok, true);
    assert.ok(created.id);

    // 2. Honeypot returns 201 silently without writing to store
    const honeypotRes = await fetch(`${base}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'landing_generic',
        generalFeedback: 'Buy spam links',
        website: 'https://spam.example',
      }),
    });
    assert.equal(honeypotRes.status, 201);

    // 3. Non-admin gets 403 on admin GET & DELETE
    const nonAdminList = await fetch(`${base}/api/admin/feedback`);
    assert.equal(nonAdminList.status, 403);
    const nonAdminDelete = await fetch(
      `${base}/api/admin/feedback/${created.id}`,
      { method: 'DELETE' }
    );
    assert.equal(nonAdminDelete.status, 403);

    // 4. Admin can list (only 1 real item, honeypot skipped) and delete
    adminMode = true;
    const adminListRes = await fetch(`${base}/api/admin/feedback`);
    assert.equal(adminListRes.status, 200);
    const adminList = (await adminListRes.json()) as AdminFeedbackListResponse;
    assert.equal(adminList.items.length, 1);
    assert.equal(adminList.items[0].id, created.id);
    assert.equal(adminList.summary.averageRating, 4);

    const adminDeleteRes = await fetch(
      `${base}/api/admin/feedback/${created.id}`,
      { method: 'DELETE' }
    );
    assert.equal(adminDeleteRes.status, 200);

    const afterAdminListRes = await fetch(`${base}/api/admin/feedback`);
    const afterAdminList =
      (await afterAdminListRes.json()) as AdminFeedbackListResponse;
    assert.equal(afterAdminList.items.length, 0);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
