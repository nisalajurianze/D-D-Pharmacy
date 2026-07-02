import { io } from "socket.io-client";
import { API_BASE_URL } from "./api.js";

let socket;

export function getChatSocket() {
  if (!socket) {
    socket = io(API_BASE_URL.replace(/\/api\/?$/, ""), {
      autoConnect: false,
      withCredentials: true
    });
  }
  return socket;
}
