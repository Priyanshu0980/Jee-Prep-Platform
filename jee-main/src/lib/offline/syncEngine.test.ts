import { beforeEach, describe, expect, it } from 'vitest';
import { clearAllLocalDataForUser, db } from './db';
import { getPendingOutboxCount, mutateLocalAndEnqueue } from './syncEngine';

describe('Offline IndexedDB & Outbox isolation', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it('queues idempotent outbox operations and collapses repeated edits to the same record', async () => {
    await mutateLocalAndEnqueue('user-a', 'tasks', 'task-1', 'upsert', {
      title: 'Solve Kinematics',
      priority: 'M',
      status: 'pending',
    });
    await mutateLocalAndEnqueue('user-a', 'tasks', 'task-1', 'upsert', {
      title: 'Solve Kinematics + Rotation',
      priority: 'H',
      status: 'pending',
    });

    const count = await getPendingOutboxCount('user-a');
    expect(count).toBe(1);

    const saved = await db.tasks.get('task-1');
    expect(saved?.title).toBe('Solve Kinematics + Rotation');
  });

  it('isolates multi-user local data and clears only the logged-out user cache', async () => {
    await mutateLocalAndEnqueue('user-a', 'tasks', 'task-a', 'upsert', {
      title: 'User A Private Task',
      priority: 'H',
      status: 'pending',
    });
    await mutateLocalAndEnqueue('user-b', 'tasks', 'task-b', 'upsert', {
      title: 'User B Private Task',
      priority: 'L',
      status: 'pending',
    });

    await clearAllLocalDataForUser('user-a');

    expect(await db.tasks.get('task-a')).toBeUndefined();
    expect(await getPendingOutboxCount('user-a')).toBe(0);

    const userBTask = await db.tasks.get('task-b');
    expect(userBTask?.title).toBe('User B Private Task');
    expect(await getPendingOutboxCount('user-b')).toBe(1);
  });
});
