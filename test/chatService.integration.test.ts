import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { connectDB, disconnectDB } from '../src/config/mongo';
import MessageModel, { MAX_MESSAGE_LENGTH, conversationIdFor } from '../src/entities/message';
import {
  ValidationError,
  getConversations,
  getMessages,
  markRead,
  sendMessage,
} from '../src/services/chatService';

const id = () => new mongoose.Types.ObjectId().toString();
const [alice, bob, carol] = [id(), id(), id()];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeAll(async () => {
  await connectDB();
  await mongoose.connection.dropDatabase();
  await MessageModel.syncIndexes();
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await disconnectDB();
});

beforeEach(async () => {
  await MessageModel.deleteMany({});
});

describe('conversationIdFor', () => {
  it('is the same whichever side sends', () => {
    expect(conversationIdFor(alice, bob)).toBe(conversationIdFor(bob, alice));
    expect(conversationIdFor(alice, bob)).not.toBe(conversationIdFor(alice, carol));
  });
});

describe('sendMessage', () => {
  it('stores a trimmed message and returns it unread', async () => {
    const msg = await sendMessage(alice, bob, '  hello  ');
    expect(msg).toMatchObject({ senderId: alice, receiverId: bob, text: 'hello', readAt: '' });
    expect(new Date(msg.createdAt).getTime()).not.toBeNaN();
  });

  it.each([
    ['an empty message', () => sendMessage(alice, bob, '   ')],
    ['a message to yourself', () => sendMessage(alice, alice, 'hi')],
    ['an invalid recipient id', () => sendMessage(alice, 'not-an-id', 'hi')],
    ['an over-long message', () => sendMessage(alice, bob, 'x'.repeat(MAX_MESSAGE_LENGTH + 1))],
  ])('rejects %s', async (_label, send) => {
    await expect(send()).rejects.toBeInstanceOf(ValidationError);
    expect(await MessageModel.countDocuments()).toBe(0);
  });
});

describe('getMessages', () => {
  it('pages backwards with a cursor, each page oldest first', async () => {
    for (let i = 1; i <= 5; i++) {
      await sendMessage(i % 2 ? alice : bob, i % 2 ? bob : alice, `m${i}`);
      await sleep(2); // distinct createdAt for a stable order
    }
    const page1 = await getMessages(alice, bob, undefined, 2);
    expect(page1.messages.map((m) => m.text)).toEqual(['m4', 'm5']);
    expect(page1.hasMore).toBe(true);

    const page2 = await getMessages(bob, alice, page1.messages[0].id, 2);
    expect(page2.messages.map((m) => m.text)).toEqual(['m2', 'm3']);

    const page3 = await getMessages(alice, bob, page2.messages[0].id, 2);
    expect(page3.messages.map((m) => m.text)).toEqual(['m1']);
    expect(page3.hasMore).toBe(false);
  });

  it('never returns messages from another conversation', async () => {
    await sendMessage(alice, carol, 'private');
    expect((await getMessages(alice, bob)).messages).toHaveLength(0);
  });

  it('does not skip or repeat messages that share a timestamp across a page boundary', async () => {
    const at = new Date('2030-01-01T10:00:00.000Z');
    const conversationId = conversationIdFor(alice, bob);
    await MessageModel.insertMany(
      Array.from({ length: 5 }, (_, i) => ({
        conversationId,
        senderId: alice,
        receiverId: bob,
        text: `same${i}`,
        createdAt: at,
        updatedAt: at,
      })),
    );
    const seen: string[] = [];
    let before: string | undefined;
    let hasMore = true;
    while (hasMore) {
      const page = await getMessages(alice, bob, before, 2);
      seen.unshift(...page.messages.map((m) => m.text));
      before = page.messages[0]?.id;
      hasMore = page.hasMore;
    }
    expect(seen).toEqual(['same0', 'same1', 'same2', 'same3', 'same4']);
  });

  it('rejects a cursor that is not a message of this conversation', async () => {
    const other = await sendMessage(alice, carol, 'elsewhere');
    await expect(getMessages(alice, bob, 'yesterday')).rejects.toBeInstanceOf(ValidationError);
    await expect(getMessages(alice, bob, other.id)).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('getConversations and markRead', () => {
  it('lists conversations newest first with unread counts, and clears them on read', async () => {
    await sendMessage(bob, alice, 'b1');
    await sendMessage(bob, alice, 'b2'); // may share b1's millisecond: _id decides
    await sleep(2);
    await sendMessage(carol, alice, 'c1');
    await sendMessage(alice, carol, 'reply'); // own messages are never unread for alice

    const before = await getConversations(alice);
    expect(before.map((c) => [c.otherUserId, c.lastMessage.text, c.unreadCount])).toEqual([
      [carol, 'reply', 1],
      [bob, 'b2', 2],
    ]);

    expect(await markRead(alice, bob)).toBe(2);
    expect(await markRead(alice, bob)).toBe(0); // idempotent

    const after = await getConversations(alice);
    expect(after.find((c) => c.otherUserId === bob)!.unreadCount).toBe(0);
    expect(after.find((c) => c.otherUserId === carol)!.unreadCount).toBe(1);

    // bob's view: alice has read his messages
    const thread = await getMessages(bob, alice);
    expect(thread.messages.every((m) => m.readAt !== '')).toBe(true);
  });
});
