import path from 'path';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { env } from './config/env';
import ChatController from './controllers/chatController';
import { connectDB, disconnectDB } from './config/mongo';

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
  console.error('Failed to load the Chat service from chat.proto');
  process.exit(1);
}

const server = new grpc.Server();

server.addService(serviceDef, {
  SendMessage: chatController.sendMessage,
  GetMessages: chatController.getMessages,
  GetConversations: chatController.getConversations,
  MarkRead: chatController.markRead,
});

async function start(): Promise<void> {
  await connectDB();
  const address = `${env.GRPC_HOST}:${env.GRPC_PORT}`;
  await new Promise<void>((resolve, reject) => {
    server.bindAsync(address, grpc.ServerCredentials.createInsecure(), (err) =>
      err ? reject(err) : resolve(),
    );
  });
  console.log(`Chat-Service gRPC server listening on ${address}`);
}

async function shutdown(signal: string): Promise<void> {
  console.log(`${signal} received, shutting down Chat-Service`);
  setTimeout(() => process.exit(1), 10_000).unref();
  try {
    await new Promise<void>((resolve) => server.tryShutdown(() => resolve()));
    await disconnectDB();
    process.exit(0);
  } catch (err) {
    console.error('Error during shutdown:', err);
    process.exit(1);
  }
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

start().catch((err) => {
  console.error('Failed to start Chat-Service:', err);
  process.exit(1);
});
