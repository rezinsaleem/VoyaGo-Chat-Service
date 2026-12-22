import { isValidObjectId } from 'mongoose';
import MessageModel, {
  MAX_MESSAGE_LENGTH,
  MessageDoc,
  conversationIdFor,
} from '../entities/message';

/** Thrown for bad input; the controller maps it to gRPC INVALID_ARGUMENT. */
export class ValidationError extends Error {}

export interface ChatMessageDto {
  id: string;
  senderId: string;
  receiverId: string;
  text: string;
  createdAt: string;
  readAt: string;
}

export interface ConversationDto {
  otherUserId: string;
  lastMessage: ChatMessageDto;
  unreadCount: number;
}

const DEFAULT_PAGE = 30;
const MAX_PAGE = 100;
const MAX_CONVERSATIONS = 100;

type MessageLike = Pick<MessageDoc, 'senderId' | 'receiverId' | 'text' | 'readAt' | 'createdAt'> & {
  _id: unknown;
};

export const toDto = (m: MessageLike): ChatMessageDto => ({
  id: String(m._id),
  senderId: m.senderId,
  receiverId: m.receiverId,
  text: m.text,
  createdAt: new Date(m.createdAt).toISOString(),
  readAt: m.readAt ? new Date(m.readAt).toISOString() : '',
});

function requireUserId(value: string, field: string): string {
  if (!value || !isValidObjectId(value)) throw new ValidationError(`${field} is invalid`);
  return value;
}

export async function sendMessage(senderId: string, receiverId: string, text: string) {
  requireUserId(senderId, 'senderId');
  requireUserId(receiverId, 'receiverId');
  if (senderId === receiverId) throw new ValidationError("You can't message yourself");
  const body = (text ?? '').trim();
  if (!body) throw new ValidationError('Message is empty');
  if (body.length > MAX_MESSAGE_LENGTH) {
    throw new ValidationError(`Message is longer than ${MAX_MESSAGE_LENGTH} characters`);
  }

  const message = await MessageModel.create({
    conversationId: conversationIdFor(senderId, receiverId),
    senderId,
    receiverId,
    text: body,
  });
  return toDto(message);
}

/** Newest first, with _id breaking ties between messages from the same millisecond. */
const NEWEST_FIRST = { createdAt: -1, _id: -1 } as const;

/**
 * One page of a conversation, oldest first. `before` is the id of the oldest
 * message the caller already has; the page holds the messages just before it.
 */
export async function getMessages(
  userId: string,
  otherUserId: string,
  before?: string,
  limit?: number,
) {
  requireUserId(userId, 'userId');
  requireUserId(otherUserId, 'otherUserId');
  const pageSize = Math.min(Math.max(limit || DEFAULT_PAGE, 1), MAX_PAGE);

  const filter: Record<string, unknown> = {
    conversationId: conversationIdFor(userId, otherUserId),
  };
  if (before) {
    if (!isValidObjectId(before)) throw new ValidationError('before is not a valid message id');
    const cursor = await MessageModel.findOne(
      { _id: before, conversationId: filter.conversationId },
      { createdAt: 1 },
    ).lean();
    if (!cursor) throw new ValidationError('before is not a message in this conversation');
    // Strictly older in (createdAt, _id) order: nothing is skipped or repeated.
    filter.$or = [
      { createdAt: { $lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, _id: { $lt: cursor._id } },
    ];
  }

  // Fetch one extra to know whether an older page exists.
  const docs = await MessageModel.find(filter)
    .sort(NEWEST_FIRST)
    .limit(pageSize + 1)
    .lean();
  const hasMore = docs.length > pageSize;
  return { messages: docs.slice(0, pageSize).reverse().map(toDto), hasMore };
}

/** The user's conversations with the latest message and unread count, newest first. */
export async function getConversations(userId: string): Promise<ConversationDto[]> {
  requireUserId(userId, 'userId');

  const rows = await MessageModel.aggregate<{
    lastMessage: MessageLike;
    unreadCount: number;
  }>([
    { $match: { $or: [{ senderId: userId }, { receiverId: userId }] } },
    { $sort: NEWEST_FIRST },
    {
      $group: {
        _id: '$conversationId',
        lastMessage: { $first: '$$ROOT' },
        unreadCount: {
          $sum: {
            $cond: [{ $and: [{ $eq: ['$receiverId', userId] }, { $eq: ['$readAt', null] }] }, 1, 0],
          },
        },
      },
    },
    { $sort: { 'lastMessage.createdAt': -1, 'lastMessage._id': -1 } },
    { $limit: MAX_CONVERSATIONS },
  ]);

  return rows.map(({ lastMessage, unreadCount }) => ({
    otherUserId: lastMessage.senderId === userId ? lastMessage.receiverId : lastMessage.senderId,
    lastMessage: toDto(lastMessage),
    unreadCount,
  }));
}

/** Marks every message from otherUserId to userId as read. */
export async function markRead(userId: string, otherUserId: string): Promise<number> {
  requireUserId(userId, 'userId');
  requireUserId(otherUserId, 'otherUserId');
  const result = await MessageModel.updateMany(
    { receiverId: userId, senderId: otherUserId, readAt: null },
    { $set: { readAt: new Date() } },
  );
  return result.modifiedCount;
}
