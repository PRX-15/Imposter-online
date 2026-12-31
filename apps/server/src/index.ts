import "dotenv/config";
import { WORD_DATABASE } from "@imposter/word-database";
import { createGameServer } from "./app.js";

const webOrigins = (process.env.WEB_ORIGIN ?? "http://localhost:3000")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

const { httpServer } = createGameServer({ words: WORD_DATABASE, webOrigins });
const port = Number(process.env.PORT ?? 4000);
httpServer.listen(port, () => console.log("IMPOSTER server listening on :" + port));
