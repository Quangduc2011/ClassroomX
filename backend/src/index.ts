import http from "http";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { initSocket } from "./socket.js";

const app = createApp();
const server = http.createServer(app);

initSocket(server);

server.listen(env.port, () => {
  console.log(`ClassroomX API listening on :${env.port}`);
});
