import { status as GrpcStatus, ServerUnaryCall, sendUnaryData } from '@grpc/grpc-js';
import * as chat from '../services/chatService';
import { logger } from '../observability/logger';

/** Adapts an async handler to grpc-js, mapping errors to gRPC status codes. */
function unary<Req, Res>(handler: (req: Req) => Promise<Res>) {
  return async (call: ServerUnaryCall<Req, Res>, callback: sendUnaryData<Res>) => {
    try {
      callback(null, await handler(call.request));
    } catch (err) {
      if (err instanceof chat.ValidationError) {
        callback({ code: GrpcStatus.INVALID_ARGUMENT, message: err.message });
        return;
      }
      logger.error('Chat RPC failed:', (err as Error).message);
      callback({ code: GrpcStatus.INTERNAL, message: 'Chat service error' });
    }
  };
}

export default class ChatController {
  sendMessage = unary((req: { senderId: string; receiverId: string; text: string }) =>
    chat.sendMessage(req.senderId, req.receiverId, req.text),
  );

  getMessages = unary(
    (req: { userId: string; otherUserId: string; before: string; limit: number }) =>
      chat.getMessages(req.userId, req.otherUserId, req.before, req.limit),
  );

  getConversations = unary(async (req: { userId: string }) => ({
    conversations: await chat.getConversations(req.userId),
  }));

  markRead = unary(async (req: { userId: string; otherUserId: string }) => ({
    updated: await chat.markRead(req.userId, req.otherUserId),
  }));
}
