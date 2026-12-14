import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setDraftCell, setDraftOwner } from '../attendanceDraft';
import { setPersistedFilter, getPersistedFilter } from '../filterPersistence';
import { queryClient } from '../queryClient';
import {
  SESSION_SIGNIN_KEY,
  purgeSession,
  resetTakenAccountNoticeForTests,
  stashAccountNotice,
  takeAccountNotice,
} from '../sessionPurge';
import { createFakeStorage } from './fakeStorage';

let local: ReturnType<typeof createFakeStorage>;
let session: ReturnType<typeof createFakeStorage>;

beforeEach(() => {
  local = createFakeStorage();
  session = createFakeStorage();
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal('sessionStorage', session);
  queryClient.clear();
  resetTakenAccountNoticeForTests();
});

afterEach(() => {
  setDraftOwner(null);
  queryClient.clear();
  vi.unstubAllGlobals();
});

describe('purgeSession', () => {
  it('removes every browser-side copy of the signed-in person', () => {
    setDraftOwner('uid-a');
    setDraftCell('inst', 'c1', '2026-10-05', 'AM', 's1', { state: 'E', reason: 'Dentist' });
    setPersistedFilter('gradebook', 'classId', 'c1');
    session.setItem('sms_query_cache', '{"clientState":{}}');
    session.setItem(SESSION_SIGNIN_KEY, '1');
    session.setItem('sms_pending_login_institution', 'inst-a');
    session.setItem('lesson_plan_draft:uid-a:new', '{"savedAt":1,"values":{}}');
    local.setItem('sidebar-collapsed', '1'); // not personal: must survive
    queryClient.setQueryData(['users', 'inst'], [{ id: 'u1', dateOfBirth: '2010-01-01' }]);

    purgeSession();

    expect(local.dump()).toEqual({ 'sidebar-collapsed': '1' });
    expect(session.dump()).toEqual({});
    expect(getPersistedFilter('gradebook', 'classId')).toBe('');
    expect(queryClient.getQueryData(['users', 'inst'])).toBeUndefined();
  });

  it('deletes the lesson-note and offline databases but keeps the encrypted submission-file copies (S33)', () => {
    const deleteDatabase = vi.fn();
    vi.stubGlobal('indexedDB', { deleteDatabase });

    purgeSession();

    const deleted = deleteDatabase.mock.calls.map(([name]) => name);
    expect(deleted).toEqual(expect.arrayContaining(['sms_note_files', 'sms_offline']));
    expect(deleted).not.toContain('sms_submission_files');
  });

  it('never throws when storage is unavailable', () => {
    vi.stubGlobal('sessionStorage', {
      get length(): number { throw new Error('denied'); },
      key() { throw new Error('denied'); },
      getItem() { throw new Error('denied'); },
      setItem() { throw new Error('denied'); },
      removeItem() { throw new Error('denied'); },
    });
    expect(() => purgeSession()).not.toThrow();
  });
});

describe('account notice across the sign-out reload', () => {
  it('is removed from storage when read, and stays available for the page load', () => {
    stashAccountNotice('This account is inactive.');
    expect(takeAccountNotice()).toBe('This account is inactive.');
    expect(session.getItem('sms_account_notice')).toBeNull();
    // A StrictMode double-invoked initializer must see the same reason again.
    expect(takeAccountNotice()).toBe('This account is inactive.');
  });

  it('is null when nothing was stashed', () => {
    expect(takeAccountNotice()).toBeNull();
  });
});
