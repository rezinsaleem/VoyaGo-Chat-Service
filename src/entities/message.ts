import mongoose, { Document, Schema } from 'mongoose';

export const MAX_MESSAGE_LENGTH = 2000;

export interface MessageDoc extends Document {
  conversationId: string;
  senderId: string;
  receiverId: string;
  text: string;
  readAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Stable id for the conversation between two users, independent of who sent first. */
export const conversationIdFor = (a: string, b: string): string => [a, b].sort().join(':');

const MessageSchema = new Schema<MessageDoc>(
  {
    conversationId: { type: String, required: true },
    senderId: { type: String, required: true },
    receiverId: { type: String, required: true },
    text: { type: String, required: true, trim: true, maxlength: MAX_MESSAGE_LENGTH },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// History of one conversation, newest first. _id breaks createdAt ties (same
// millisecond) so the order, and so the pagination cursor, is total.
MessageSchema.index({ conversationId: 1, createdAt: -1, _id: -1 });
// Inbox: a user's conversations, and unread counts.
MessageSchema.index({ senderId: 1, createdAt: -1 });
MessageSchema.index({ receiverId: 1, createdAt: -1 });
MessageSchema.index({ receiverId: 1, senderId: 1, readAt: 1 });

export default mongoose.model<MessageDoc>('Message', MessageSchema);
