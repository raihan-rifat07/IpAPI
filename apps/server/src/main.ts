import { NAME, VERSION } from "@tracker/core";
import { startServer } from "./server";

const server = await startServer();
const feeds = server.engine.feeds().filter((f) => f.entries > 0).length;
console.log(`${NAME} ${VERSION} listening on ${server.url}`);
console.log(server.webDir ? `web ui   ${server.webDir}` : "web ui   not built, API only");
console.log(`feeds    ${feeds} loaded`);

const stop = async () => {
  await server.close();
  process.exit(0);
};
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
