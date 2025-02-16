import mongoose, { Schema, Document } from "mongoose";

export interface IChat extends Document {
  text?: string;
  image?: string;
  senderId: string;
  senderName: string;
  senderImage?: string;
  receiverId: string;
  receiverName: string;
  receiverImage?: string;
  timestamp: Date;
}

const ChatSchema: Schema = new Schema(
  {
    text: {
      type: String,
      trim: true,
    },
    image: {
      type: String,
    },
    senderId: {
      type: String,
      required: true,
    },
    senderName: {
      type: String,
      required: true,
    },
    senderImage: {
      type: String,
    },
    receiverId: {
      type: String,
      required: true,
    },
    receiverName: {
      type: String,
      required: true,
    },
    receiverImage: {
      type: String,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true, 
  }
);

export default mongoose.model<IChat>("Chat", ChatSchema);
