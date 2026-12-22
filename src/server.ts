import path from 'path';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { env } from './config/env';
import { instrument } from './observability/grpc';
import ChatController from './controllers/chatController';
import { connectDB, disconnectDB } from './config/mongo';
import { logger } from './observability/logger';

const chatController = new ChatController();

// proto/ sits at the repo root, one level above both src/ and dist/.
const PROTO_PATH = path.resolve(__dirname, '../proto/chat.proto');

const packageDef = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const grpcObject = grpc.loadPackageDefinition(packageDef) as any;
const serviceDef = grpcObject.chat?.Chat?.service;
if (!serviceDef) {
  logger.error('Failed to load the Chat service from chat.proto');
  process.exit(1);
}

const server = new grpc.Server();

server.addService(
  serviceDef,
  instrument({
    SendMessage: chatController.sendMessage,
    GetMessages: chatController.getMessages,
    GetConversations: chatController.getConversations,
    MarkRead: chatController.markRead,
  }),
);

async function start(): Promise<void> {
  await connectDB();
  const address = `${env.GRPC_HOST}:${env.GRPC_PORT}`;
  await new Promise<void>((resolve, reject) => {
    server.bindAsync(address, grpc.ServerCredentials.createInsecure(), (err) =>
      err ? reject(err) : resolve(),
    );
  });
  logger.info(`Chat-Service gRPC server listening on ${address}`);
}

async function shutdown(signal: string): Promise<void> {
  logger.info(`${signal} received, shutting down Chat-Service`);
  setTimeout(() => process.exit(1), 10_000).unref();
  try {
    await new Promise<void>((resolve) => server.tryShutdown(() => resolve()));
    await disconnectDB();
    process.exit(0);
  } catch (err) {
    logger.error('Error during shutdown:', err);
    process.exit(1);
  }
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

start().catch((err) => {
  logger.error('Failed to start Chat-Service:', err);
  process.exit(1);
});
