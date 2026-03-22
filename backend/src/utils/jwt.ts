import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export type JwtPayload = {
  sub: string;
  email: string;
  role: string;
};

const accessSignOpts: jwt.SignOptions = {
  expiresIn: env.jwtAccessExpires as jwt.SignOptions["expiresIn"],
};

const refreshSignOpts: jwt.SignOptions = {
  expiresIn: env.jwtRefreshExpires as jwt.SignOptions["expiresIn"],
};

export function signAccessToken(payload: JwtPayload): string {
  return jwt.sign(payload, env.jwtAccessSecret, accessSignOpts);
}

export function signRefreshToken(payload: JwtPayload): string {
  return jwt.sign(payload, env.jwtRefreshSecret, refreshSignOpts);
}

export function verifyAccessToken(token: string): JwtPayload {
  return jwt.verify(token, env.jwtAccessSecret) as JwtPayload;
}

export function verifyRefreshToken(token: string): JwtPayload {
  return jwt.verify(token, env.jwtRefreshSecret) as JwtPayload;
}
