import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { resetWorld, USER, OWNER } from './helpers.js';
import { starsForPost, baseStarsForLength, priceLabel } from '../tgcloud/lib/pricing.js';
import { upsertUser, setApproved, setPremiumUntil } from '../tgcloud/lib/store.js';
import { nowSeconds } from '../tgcloud/lib/util.js';

describe('Stars pricing', () => {
  beforeEach(async () => {
    await resetWorld();
  });

  it('uses 5 / 7 / 10 Stars across length boundaries', () => {
    assert.equal(baseStarsForLength(1), 5);
    assert.equal(baseStarsForLength(500), 5);
    assert.equal(baseStarsForLength(501), 7);
    assert.equal(baseStarsForLength(1500), 7);
    assert.equal(baseStarsForLength(1501), 10);
  });

  it('lets approved, premium, and owner users post for 0 Stars', async () => {
    const user = await upsertUser(USER);
    assert.equal(starsForPost(user, 20), 5);

    await setApproved(USER.id, true);
    const approved = await upsertUser(USER);
    assert.equal(starsForPost(approved, 2000), 0);
    assert.equal(priceLabel(approved, 2000), 'FREE · Approved');

    await setApproved(USER.id, false);
    await setPremiumUntil(USER.id, nowSeconds() + 86400);
    const premium = await upsertUser(USER);
    assert.equal(starsForPost(premium, 800), 0);
    assert.equal(priceLabel(premium, 800), 'FREE · Premium');

    const owner = await upsertUser(OWNER);
    assert.equal(starsForPost(owner, 4000), 0);
    assert.equal(priceLabel(owner, 10), 'FREE · Owner');
  });
});
