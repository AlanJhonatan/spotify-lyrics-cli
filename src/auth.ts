import http from "http";
import { URL } from "url";
import crypto from "crypto";
import axios from "axios";
import { EventEmitter } from "events";
import {
  AccessToken,
  IAuthStrategy,
  SpotifyApi,
  SdkConfiguration,
} from "@spotify/web-api-ts-sdk";
import { config, tokenStore } from "./config";

const SCOPES = ["user-read-currently-playing", "user-read-playback-state"];

export const authEvents = new EventEmitter();

function generateCodeVerifier(length: number) {
  return crypto.randomBytes(length).toString("base64url").substring(0, length);
}

function generateCodeChallenge(verifier: string) {
  return crypto.createHash("sha256").update(verifier).digest("base64url");
}

class NodeTokenStrategy implements IAuthStrategy {
  private config: SdkConfiguration | null = null;

  constructor(
    private clientId: string,
    private tokens: AccessToken | null,
  ) {}

  public setConfiguration(config: SdkConfiguration): void {
    this.config = config;
  }

  public async getOrCreateAccessToken(): Promise<AccessToken> {
    if (!this.tokens) {
      this.tokens = await login();
    }

    const now = Date.now();
    const expiresAt = this.tokens.expires || 0;

    if (expiresAt > now + 60000) {
      return this.tokens;
    }

    if (!this.tokens.refresh_token) {
      this.tokens = await login();
      return this.tokens;
    }

    try {
      const response = await axios.post(
        "https://accounts.spotify.com/api/token",
        new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: this.tokens.refresh_token,
          client_id: this.clientId,
        }).toString(),
        {
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
        },
      );

      const data = response.data;
      const newTokens: AccessToken = {
        access_token: data.access_token,
        token_type: data.token_type,
        expires_in: data.expires_in,
        expires: Date.now() + data.expires_in * 1000,
        refresh_token: data.refresh_token || this.tokens.refresh_token,
      };

      this.tokens = newTokens;
      tokenStore.set(newTokens);
      return newTokens;
    } catch (error) {
      this.tokens = await login();
      return this.tokens;
    }
  }

  public async getAccessToken(): Promise<AccessToken | null> {
    return this.tokens;
  }

  public removeAccessToken(): void {
    this.tokens = null;
    tokenStore.clear();
  }
}

export async function login(): Promise<AccessToken> {
  const codeVerifier = generateCodeVerifier(64);
  const codeChallenge = generateCodeChallenge(codeVerifier);

  const authUrl = new URL("https://accounts.spotify.com/authorize");
  authUrl.search = new URLSearchParams({
    response_type: "code",
    client_id: config.clientId,
    scope: SCOPES.join(" "),
    redirect_uri: config.redirectUri,
    code_challenge_method: "S256",
    code_challenge: codeChallenge,
  }).toString();

  return new Promise((resolve, reject) => {
    const server = http
      .createServer(async (req, res) => {
        const url = new URL(req.url!, `http://${req.headers.host}`);

        if (url.pathname === "/callback") {
          const code = url.searchParams.get("code");

          if (code) {
            res.end(
              "Authentication successful! You can close this tab and return to the terminal.",
            );
            server.close();

            try {
              const response = await axios.post(
                "https://accounts.spotify.com/api/token",
                new URLSearchParams({
                  client_id: config.clientId,
                  grant_type: "authorization_code",
                  code: code,
                  redirect_uri: config.redirectUri,
                  code_verifier: codeVerifier,
                }).toString(),
                {
                  headers: {
                    "Content-Type": "application/x-www-form-urlencoded",
                  },
                },
              );

              const data = response.data;
              const tokens: AccessToken = {
                ...data,
                expires: Date.now() + data.expires_in * 1000,
              };
              tokenStore.set(tokens);
              authEvents.emit("success", true);
              resolve(tokens);
            } catch (error) {
              reject(error);
            }
          } else {
            res.end("Authentication failed.");
            server.close();
            reject(new Error("No code found in callback"));
          }
        }
      })
      .listen(config.port);

    // Notify listeners (like the App component) of the URL
    authEvents.emit("url", authUrl.toString());
  });
}

export async function getAuthenticatedSdk(): Promise<SpotifyApi> {
  const tokens = tokenStore.get();

  authEvents.emit("success", !!tokens);

  const strategy = new NodeTokenStrategy(config.clientId, tokens);
  return new SpotifyApi(strategy);
}
