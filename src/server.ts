import path from 'path';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import 'dotenv/config';
import ChatController from './controllers/chatController';
import connectDB from './config/mongo';

const rideController = new ChatController()


connectDB()

const PROTO_PATH = path.resolve(__dirname, './proto/chat.proto');
const packageDef = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});

const grpcObject = grpc.loadPackageDefinition(packageDef) as any;
if (
  !grpcObject.chat ||
  !grpcObject.chat.Chat ||
  !grpcObject.chat.Chat.service
) {
  console.error('Failed to load the Ride service from the proto file.');
  process.exit(1);
}

const server = new grpc.Server();

server.addService(grpcObject.chat.Chat.service, {
  
});

const SERVER_ADDRESS = process.env.GRPC_SERVER_PORT || '50004';
const Domain =
  process.env.NODE_ENV === 'dev'
    ? process.env.DEV_DOMAIN
    : process.env.PRO_DOMAIN_USER;

server.bindAsync(
  `${Domain}:${SERVER_ADDRESS}`,
  grpc.ServerCredentials.createInsecure(),
  (err, port) => {
    if (err) {
      console.error(`Failed to bind server: ${err}`);
      return;
    }
    console.log(`gRPC server running at ${port}`);
  }
);