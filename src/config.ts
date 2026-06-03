import dotenv from "dotenv";
import Conf from "conf";
import { AccessToken } from "@spotify/web-api-ts-sdk";

dotenv.config();

export const config = {
  clientId: process.env.SPOTIFY_CLIENT_ID || "",
  redirectUri: process.env.REDIRECT_URI || "http://127.0.0.1:3000/callback",
  port: parseInt(process.env.PORT || "3000", 10),
};

if (!config.clientId) {
  console.error("Error: SPOTIFY_CLIENT_ID is not set in .env");
  process.exit(1);
}

const store = new Conf<{ tokens: AccessToken | null }>({
  projectName: "spotify-lyrics-cli",
});

export const tokenStore = {
  get: () => store.get("tokens"),
  set: (tokens: AccessToken) => store.set("tokens", tokens),
  clear: () => store.delete("tokens"),
};
